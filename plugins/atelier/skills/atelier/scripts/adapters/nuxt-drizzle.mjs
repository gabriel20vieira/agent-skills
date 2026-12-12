// Adapter for Nuxt + Drizzle projects: reads the current state (tables, endpoints, logic files,
// permissions, migrations, exported symbols) in the blueprint's model, guided by the project's
// profile (scripts/project.mjs), so the blueprint can be compared with the code before the build
// and verified after it. Reads source text with patterns, not a parser.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

export const name = "nuxt-drizzle"

export function detect(root) {
    const has = (base) => ["ts", "js", "mjs"].some((ext) => existsSync(join(root, `${base}.${ext}`)))
    return has("nuxt.config") && has("drizzle.config")
}

export function walk(dir, out = []) {
    if (!existsSync(dir)) return out
    if (statSync(dir).isFile()) {
        out.push(dir)
        return out
    }
    for (const entry of readdirSync(dir)) {
        if (entry === "node_modules" || entry.startsWith(".")) continue
        const path = join(dir, entry)
        if (statSync(path).isDirectory()) walk(path, out)
        else out.push(path)
    }
    return out
}

export const rel = (root, path) => relative(root, path).replace(/\\/g, "/")
export const snake = (text) => text.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase()
export const camel = (text) => text.replace(/_(\w)/g, (_, letter) => letter.toUpperCase())

/** The text between the bracket at `open` and its match. */
function enclosed(text, open, [left, right] = ["{", "}"]) {
    let depth = 0
    for (let at = open; at < text.length; at++) {
        if (text[at] === left) depth++
        else if (text[at] === right && --depth === 0) return { body: text.slice(open + 1, at), end: at }
    }
    return { body: text.slice(open + 1), end: text.length }
}

/** Columns of a table body: key, column name, type, pk, unique, nullable, reference, encrypted. */
export function parseColumns(body, variables = {}, encryptedTypes = []) {
    const columns = []
    const pattern = /^([ \t]+)(\w+):\s*(\w+)\(\s*(?:["'`]([^"'`]+)["'`])?([^\n]*)$/gm
    const matches = [...body.matchAll(pattern)]
    // Only the table's own keys: the shallowest indentation, not keys of nested objects.
    const indent = Math.min(...matches.map((match) => match[1].length))
    const own = matches.filter((candidate) => candidate[1].length === indent)
    for (const [at, match] of own.entries()) {
        // A column's chain may go on over the next lines, up to the next key.
        const until = own[at + 1]?.index ?? body.length
        const [, , key, type, column] = match
        const rest = body.slice(match.index + match[0].length - match[5].length, until)
        const ref = rest.match(/references\(\(\)\s*=>\s*(\w+)\.(\w+)/)
        columns.push({
            name: column ?? snake(key),
            type,
            ...(/primaryKey\(\)/.test(rest) ? { pk: true } : {}),
            ...(/\.unique\(\)/.test(rest) ? { unique: true } : {}),
            ...(/\.notNull\(\)|primaryKey\(\)/.test(rest) ? {} : { nullable: true }),
            ...(ref ? { ref: `${variables[ref[1]] ?? ref[1]}.${snake(ref[2])}` } : {}),
            ...(encryptedTypes.includes(type) ? { encrypted: true } : {}),
        })
    }
    return columns
}

/** Unique indexes from a table's third argument: uniqueIndex("name").on(t.a, t.b). */
export function parseUniqueIndexes(extra, keyToColumn = {}) {
    const indexes = []
    for (const match of extra.matchAll(/uniqueIndex\(\s*["'`]([^"'`]+)["'`]\s*\)\s*\.on\(([^)]*)\)/g)) {
        const columns = [...match[2].matchAll(/\w+\.(\w+)/g)].map((key) => keyToColumn[key[1]] ?? snake(key[1]))
        indexes.push({ name: match[1], columns, unique: true })
    }
    return indexes
}

const TABLE = /export const (\w+)\s*=\s*(?:mysqlTable|pgTable|sqliteTable)\(\s*["'`]([^"'`]+)["'`]\s*,\s*\{/g

export function readTables(root, profile = {}) {
    const files = (profile.schema ?? []).flatMap((path) => walk(join(root, path))).filter((path) => /\.(ts|js|mjs)$/.test(path))
    const found = []
    const variables = {}
    for (const path of files) {
        const text = readFileSync(path, "utf8")
        for (const match of text.matchAll(TABLE)) {
            variables[match[1]] = match[2]
            found.push({ id: match[2], file: rel(root, path), text, call: text.indexOf("(", match.index), open: match.index + match[0].length - 1 })
        }
    }
    const encryptedTypes = profile.encryption?.types ?? []
    const tenant = profile.tenant?.column
    return found.map(({ id, file, text, call, open }) => {
        const { body, end } = enclosed(text, open)
        const columns = parseColumns(body, variables, encryptedTypes)
        const keyToColumn = Object.fromEntries([...body.matchAll(/^[ \t]+(\w+):\s*\w+\(\s*["'`]([^"'`]+)["'`]/gm)].map((match) => [match[1], match[2]]))
        // The optional third argument: from the columns' closing brace to the end of the call.
        const callEnd = enclosed(text, call, ["(", ")"]).end
        const indexes = parseUniqueIndexes(text.slice(end + 1, callEnd), keyToColumn)
        const scoped = tenant && id !== profile.tenant?.table && columns.some((column) => column.name === tenant)
        return { id, file, columns, ...(indexes.length ? { indexes } : {}), ...(scoped ? { scope: "tenant" } : {}) }
    })
}

const METHODS = ["get", "post", "put", "patch", "delete"]

/** Nitro file routes: server/api/notes/[id].patch.ts is PATCH /api/notes/:id. */
export function routeOf(path) {
    const match = path.match(/^server\/(api|routes)\/(.+?)(?:\.(get|post|put|patch|delete))?\.(ts|js|mjs)$/)
    if (!match) return null
    const [, base, route, method] = match
    const segments = route.split("/").filter((segment) => segment !== "index").map((segment) => segment.replace(/^\[\.\.\.(\w+)\]$/, "**").replace(/^\[(\w+)\]$/, ":$1"))
    const url = `${base === "api" ? "/api" : ""}/${segments.join("/")}`.replace(/\/$/, "") || "/"
    return `${(method ?? "all").toUpperCase()} ${url}`
}

/** Permission ("resource:action") and tenant scope a handler checks, from its guard calls. */
export function handlerGuards(text, profile = {}) {
    const guards = [profile.permissions?.guard ?? "assertPermission", ...(profile.tenant?.guard ?? [])]
    const names = guards.map((guard) => guard.replace(/\W/g, "")).filter(Boolean).join("|")
    const call = new RegExp(`\\b(${names})\\([^"'\`)]*["'\`]([\\w.-]+)["'\`]\\s*,\\s*["'\`](\\w+)["'\`]`)
    const match = text.match(call)
    const tenantGuards = profile.tenant?.guard ?? []
    const scoped = tenantGuards.some((guard) => new RegExp(`\\b${guard}\\(`).test(text))
    return { ...(match ? { permission: `${match[2]}:${match[3]}` } : {}), ...(scoped ? { scope: "tenant" } : {}) }
}

export function readEndpoints(root, profile = {}) {
    const param = profile.tenant?.routeParam
    return walk(join(root, "server", "api")).concat(walk(join(root, "server", "routes")))
        .map((path) => ({ path, file: rel(root, path) }))
        .filter(({ file }) => /\.(ts|js|mjs)$/.test(file))
        .map(({ path, file }) => {
            const id = routeOf(file)
            if (!id || !METHODS.includes(id.split(" ")[0].toLowerCase())) return null
            const guards = handlerGuards(readFileSync(path, "utf8"), profile)
            if (param && id.includes(`/:${param}`)) guards.scope = "tenant"
            return { id, file, ...guards }
        })
        .filter(Boolean)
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

/** Logic files (services, utils) as `services`: one per file, id is its path inside the folder. */
export function readLogic(root, profile = {}) {
    return (profile.logic ?? []).flatMap((base) => walk(join(root, base))
        .filter((path) => /\.(ts|js|mjs)$/.test(path) && !/\.(test|spec)\./.test(path))
        .map((path) => ({ id: rel(root, path).slice(base.length + 1).replace(/\.(ts|js|mjs)$/, ""), file: rel(root, path) })))
}

/** Words of a string-literal union: type Role = "admin" | "operador". */
function unionWords(text, typeName) {
    const match = text.match(new RegExp(`type\\s+${typeName}\\s*=([^;]+?)(;|\\n\\s*\\n|\\nexport|\\nconst|\\ntype)`))
    return match ? [...match[1].matchAll(/["'`]([^"'`]+)["'`]/g)].map((word) => word[1]) : []
}

/** Resources and roles of the permission matrix file. */
export function readPermissions(root, profile = {}) {
    const file = profile.permissions?.file
    if (!file || !existsSync(join(root, file))) return { resources: [], roles: [], matrix: [] }
    const text = readFileSync(join(root, file), "utf8")
    const listed = (name) => [...(text.match(new RegExp(`${name}\\s*=\\s*\\[([^\\]]*)\\]`))?.[1] ?? "").matchAll(/["'`]([^"'`]+)["'`]/g)].map((match) => match[1])
    const resources = listed("RESOURCES").length ? listed("RESOURCES") : unionWords(text, "Resource")
    const roles = listed("ROLES").length ? listed("ROLES") : unionWords(text, "Role")
    return { resources, roles, matrix: readMatrix(text, roles) }
}

/** The role x resource cells of a matrix object: { admin: { notes: CRUD, users: ["read"] } }. */
export function readMatrix(text, roles) {
    // Named action lists: const CRUD: Action[] = ["read", ...]
    const named = new Map()
    for (const match of text.matchAll(/const\s+(\w+)\s*(?::[^=]+)?=\s*\[([^\]]*)\]/g)) named.set(match[1], [...match[2].matchAll(/["'`](\w+)["'`]/g)].map((word) => word[1]))
    const cells = []
    for (const role of roles) {
        const at = text.search(new RegExp(`\\n\\s*["'\`]?${role}["'\`]?\\s*:\\s*\\{`))
        if (at < 0) continue
        const { body } = enclosed(text, text.indexOf("{", at))
        for (const match of body.matchAll(/^\s*["'`]?([\w.-]+)["'`]?\s*:\s*(\[[^\]]*\]|\w+)/gm)) {
            const actions = match[2].startsWith("[") ? [...match[2].matchAll(/["'`](\w+)["'`]/g)].map((word) => word[1]) : named.get(match[2])
            if (actions) cells.push({ role, resource: match[1], actions })
        }
    }
    return cells
}

/** Table variables in the backup list (profile.encryption.backupList, "file#NAME"). */
export function readBackupList(root, profile = {}) {
    const [file, name = "TABLES"] = (profile.encryption?.backupList ?? "").split("#")
    if (!file || !existsSync(join(root, file))) return null
    const text = readFileSync(join(root, file), "utf8")
    const at = text.search(new RegExp(`\\b${name}\\b[^=]*=\\s*\\[`))
    if (at < 0) return null
    const { body } = enclosed(text, text.indexOf("[", text.indexOf("=", at)), ["[", "]"])
    return [...body.matchAll(/(?:\w+\.)?(\w+)\s*(?:,|$)/g)].map((match) => match[1])
}

/** Migration files in the profile's folder, in order. */
export function readMigrations(root, profile = {}) {
    const dir = profile.migrations?.dir
    if (!dir || !existsSync(join(root, dir))) return []
    return readdirSync(join(root, dir)).filter((file) => file.endsWith(".sql")).sort()
        .map((file) => ({ id: file.replace(/\.sql$/, ""), file: `${dir}/${file}` }))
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
export function currentState(root, profile = {}) {
    const { resources, roles, matrix } = readPermissions(root, profile)
    const backup = readBackupList(root, profile)
    return {
        tables: readTables(root, profile),
        endpoints: readEndpoints(root, profile),
        services: readLogic(root, profile),
        resources,
        roles,
        permissions: matrix,
        ...(backup ? { backup } : {}),
        migrations: readMigrations(root, profile),
        files: readFiles(root),
    }
}
