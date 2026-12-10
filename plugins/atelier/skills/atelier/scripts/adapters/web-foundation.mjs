// Adapter for projects built from the web-foundation Nuxt template: reads the current state
// (tables, endpoints, services, realtime events, exported symbols) in the blueprint's model, so
// the blueprint can be compared with the code before the build and verified after it.
// Reads source text with patterns, not a parser: good for the template's conventions.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

export const name = "web-foundation"

export function detect(root) {
    return existsSync(join(root, "nuxt.config.ts")) && existsSync(join(root, "server", "db", "schema")) && existsSync(join(root, "shared", "utils", "permissions.ts"))
}

function walk(dir, out = []) {
    if (!existsSync(dir)) return out
    for (const entry of readdirSync(dir)) {
        if (entry === "node_modules" || entry.startsWith(".")) continue
        const path = join(dir, entry)
        if (statSync(path).isDirectory()) walk(path, out)
        else out.push(path)
    }
    return out
}

const rel = (root, path) => relative(root, path).replace(/\\/g, "/")
const snake = (text) => text.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase()

/** The body between the brace at `open` and its match. */
function block(text, open) {
    let depth = 0
    for (let at = open; at < text.length; at++) {
        if (text[at] === "{") depth++
        else if (text[at] === "}" && --depth === 0) return text.slice(open + 1, at)
    }
    return text.slice(open + 1)
}

/** Columns of a mysqlTable("name", { ... }) body: key, column name, type, pk, unique, reference. */
export function parseColumns(body, variables = {}) {
    const columns = []
    const pattern = /^\s{4}(\w+):\s*(\w+)\(\s*(?:"([^"]+)")?([^\n]*)$/gm
    for (const match of body.matchAll(pattern)) {
        const [, key, type, column, rest] = match
        const ref = rest.match(/references\(\(\)\s*=>\s*(\w+)\.(\w+)/)
        columns.push({
            name: column ?? snake(key),
            type,
            ...(/primaryKey\(\)/.test(rest) ? { pk: true } : {}),
            ...(/\.unique\(\)/.test(rest) ? { unique: true } : {}),
            ...(/\.notNull\(\)|primaryKey\(\)/.test(rest) ? {} : { nullable: true }),
            ...(ref ? { ref: `${variables[ref[1]] ?? ref[1]}.${snake(ref[2])}` } : {}),
        })
    }
    return columns
}

export function readTables(root) {
    const files = walk(join(root, "server", "db", "schema")).filter((path) => path.endsWith(".ts"))
    const found = []
    const variables = {}
    for (const path of files) {
        const text = readFileSync(path, "utf8")
        for (const match of text.matchAll(/export const (\w+)\s*=\s*mysqlTable\(\s*"([^"]+)"\s*,\s*\{/g)) {
            variables[match[1]] = match[2]
            found.push({ id: match[2], file: rel(root, path), text, open: match.index + match[0].length - 1 })
        }
    }
    return found.map(({ id, file, text, open }) => ({ id, file, columns: parseColumns(block(text, open), variables) }))
}

const METHODS = ["get", "post", "put", "patch", "delete"]

/** Nitro file routes: server/api/notes/[id].patch.ts is PATCH /api/notes/:id. */
export function routeOf(path) {
    const match = path.match(/^server\/(api|routes)\/(.+?)(?:\.(get|post|put|patch|delete))?\.ts$/)
    if (!match) return null
    const [, base, route, method] = match
    const segments = route.split("/").filter((segment) => segment !== "index").map((segment) => segment.replace(/^\[\.\.\.(\w+)\]$/, "**").replace(/^\[(\w+)\]$/, ":$1"))
    const url = `${base === "api" ? "/api" : ""}/${segments.join("/")}`.replace(/\/$/, "") || "/"
    return `${(method ?? "all").toUpperCase()} ${url}`
}

export function readEndpoints(root) {
    return walk(join(root, "server", "api")).concat(walk(join(root, "server", "routes")))
        .map((path) => rel(root, path))
        .filter((path) => path.endsWith(".ts"))
        .map((path) => ({ id: routeOf(path), file: path }))
        .filter((entry) => entry.id && METHODS.includes(entry.id.split(" ")[0].toLowerCase()))
}

/** Top-level exported symbols: functions, classes, interfaces, types, enums, constants. */
export function exportedSymbols(text) {
    const symbols = []
    const pattern = /^export\s+(?:default\s+)?(?:declare\s+)?(async\s+function|function|abstract\s+class|class|interface|type|enum|const|let)\s+(\w+)/gm
    for (const match of text.matchAll(pattern)) {
        const word = match[1].replace(/^(async|abstract)\s+/, "")
        const kind = { let: "const" }[word] ?? word
        const line = text.slice(match.index, text.indexOf("\n", match.index) >>> 0)
        const isHandler = kind === "const" && /=\s*define(?:Event|Nitro|Cached)\w*\(/.test(line)
        symbols.push({ name: match[2], kind: isHandler ? "handler" : kind })
    }
    return symbols
}

export function readEvents(root) {
    const events = new Set()
    for (const path of walk(join(root, "server")).filter((file) => file.endsWith(".ts"))) {
        const text = readFileSync(path, "utf8")
        for (const match of text.matchAll(/realtime\.publish\([^,]+,\s*(?:"([^"]+)"|`([^`]+)`)/g)) {
            const event = match[1] ?? match[2]
            // notes.${event} with announce("created") calls: list each one.
            if (event.includes("${")) {
                const prefix = event.split("${")[0]
                for (const call of text.matchAll(/announce\(\s*"(\w+)"/g)) events.add(`${prefix}${call[1]}`)
            } else events.add(event)
        }
    }
    return [...events].sort().map((id) => ({ id }))
}

export function readPermissions(root) {
    const path = join(root, "shared", "utils", "permissions.ts")
    if (!existsSync(path)) return []
    const text = readFileSync(path, "utf8")
    const resources = text.match(/RESOURCES\s*=\s*\[([^\]]*)\]/)?.[1] ?? ""
    return [...resources.matchAll(/"([^"]+)"/g)].map((match) => match[1])
}

const SOURCE_DIRS = ["server", "shared", "app"]

export function readFiles(root) {
    const files = []
    for (const base of SOURCE_DIRS) {
        for (const path of walk(join(root, base))) {
            if (!/\.(ts|vue|mjs|js)$/.test(path) || /\.(test|spec)\./.test(path)) continue
            const text = readFileSync(path, "utf8")
            const script = path.endsWith(".vue") ? (text.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? "") : text
            const symbols = exportedSymbols(script)
            if (path.endsWith(".vue")) symbols.push({ name: path.split(/[\\/]/).pop().replace(/\.vue$/, ""), kind: "component" })
            files.push({ path: rel(root, path), symbols })
        }
    }
    return files
}

/** The project's current state in the blueprint's model. */
export function currentState(root) {
    return {
        tables: readTables(root),
        endpoints: readEndpoints(root),
        services: walk(join(root, "server", "services")).filter((path) => path.endsWith(".ts")).map((path) => ({ id: rel(root, path).replace(/^server\/services\//, "").replace(/\.ts$/, ""), file: rel(root, path) })),
        events: readEvents(root),
        resources: readPermissions(root),
        files: readFiles(root),
    }
}
