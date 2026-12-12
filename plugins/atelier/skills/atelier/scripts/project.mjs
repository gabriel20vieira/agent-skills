// The project's profile (<mocks dir>/project.json): what the atelier needs to know about a project
// to read it and build in it - adapter, package manager and checks, schema, logic folders, tenant
// scope, permissions, encrypted columns, migrations, components, ports and rules. Detected from the
// project's files; the written file wins over detection, and the user may edit it.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import * as nuxtDrizzle from "./adapters/nuxt-drizzle.mjs"
import * as webFoundation from "./adapters/web-foundation.mjs"

export const ADAPTERS = { "web-foundation": webFoundation, "nuxt-drizzle": nuxtDrizzle }
const ATELIER = resolve(dirname(fileURLToPath(import.meta.url)), "atelier.mjs")

const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback)
const writeJson = (path, value) => {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, JSON.stringify(value, null, 4) + "\n")
}
const read = (root, path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : "")
const isDir = (path) => existsSync(path) && statSync(path).isDirectory()
const sourceFiles = (root, base) => nuxtDrizzle.walk(join(root, base)).filter((path) => /\.(ts|js|mjs)$/.test(path))

const MANAGERS = [
    ["bun", ["bun.lock", "bun.lockb"], "bun install --frozen-lockfile", "bun run", "bunx"],
    ["pnpm", ["pnpm-lock.yaml"], "pnpm install --frozen-lockfile", "pnpm run", "pnpm exec"],
    ["yarn", ["yarn.lock"], "yarn install --frozen-lockfile", "yarn run", "yarn"],
    ["npm", ["package-lock.json"], "npm ci", "npm run", "npx"],
]

/** Package manager from the lockfile (bun before the others when a project has two). */
export function detectManager(root) {
    const found = MANAGERS.find(([, locks]) => locks.some((lock) => existsSync(join(root, lock)))) ?? MANAGERS.at(-1)
    const [name, , install, run, exec] = found
    return { name, install, run, exec }
}

const SERVER = /\b(dev|serve|start|preview)$/
const RUNNER = /^(npx|npm|bunx?|pnpm|yarn|node|nuxi|nuxt|vue-tsc|tsc|composer|php|python3?|cargo|go|make|\.\/)\b/

/** Backticked commands in the `checks.beforeCommit` (or `checks.full`) row of docs/settings.md. */
export function settingsChecks(root) {
    const lines = read(root, "docs/settings.md").split(/\r?\n/)
    for (const key of ["checks.beforeCommit", "checks.full"]) {
        // Prose in parentheses is a note, not a command; a command starts with a runner.
        const value = (lines.find((line) => line.startsWith(`| \`${key}\` |`))?.split("|")[2] ?? "").replace(/\([^)]*\)/g, "")
        const commands = [...value.matchAll(/`([^`]+)`/g)].map((match) => match[1]).filter((command) => RUNNER.test(command) && !SERVER.test(command))
        if (commands.length) return commands
    }
    return []
}

/** Check commands: docs/settings.md first, then package.json scripts, then nuxi typecheck. */
export function detectChecks(root, manager) {
    const fromSettings = settingsChecks(root)
    if (fromSettings.length) return fromSettings
    const scripts = readJson(join(root, "package.json"), {}).scripts ?? {}
    const checks = []
    if (scripts.typecheck) checks.push(`${manager.run} typecheck`)
    else if (scripts.check) checks.push(`${manager.run} check`)
    else checks.push(`${manager.exec} nuxi typecheck`)
    for (const name of ["lint", "test"]) if (scripts[name]) checks.push(`${manager.run} ${name}`)
    if (scripts.build && !scripts.check) checks.push(`${manager.run} build`)
    return checks
}

function drizzleConfig(root) {
    const text = ["ts", "js", "mjs"].map((ext) => read(root, `drizzle.config.${ext}`)).find(Boolean) ?? ""
    const field = (name) => text.match(new RegExp(`${name}\\s*:\\s*(\\[[^\\]]*\\]|["'\`][^"'\`]+["'\`])`))?.[1] ?? ""
    const schema = [...field("schema").matchAll(/["'`]\.?\/?([^"'`]+)["'`]/g)].map((match) => match[1].replace(/\/\*.*$/, "").replace(/\/$/, ""))
    const dialect = field("dialect").replace(/["'`]/g, "") || null
    const out = field("out").replace(/["'`]/g, "").replace(/^\.\//, "").replace(/\/$/, "") || null
    return { schema, dialect, out }
}

/** Column builders used in the schema whose name says they encrypt (encrypted, encryptedText...). */
function encryptedTypes(root, schema) {
    const types = new Set()
    for (const path of schema.flatMap((entry) => sourceFiles(root, entry))) {
        for (const match of readFileSync(path, "utf8").matchAll(/^[ \t]+\w+:\s*(\w*[Ee]ncrypt\w*)\(/gm)) types.add(match[1])
    }
    return [...types].sort()
}

/** The table most other tables point to through the same `<x>_id` column (not users). */
function detectTenant(root, tables, logic) {
    const counts = new Map()
    for (const table of tables) {
        for (const column of table.columns) {
            const target = column.ref?.split(".")[0]
            if (!target || target === table.id || /^users?$/.test(target) || !column.name.endsWith("_id")) continue
            const key = `${target}|${column.name}`
            counts.set(key, (counts.get(key) ?? 0) + 1)
        }
    }
    const [best, count] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? []
    if (!best || count < 3) return null
    const [table, column] = best.split("|")
    const param = nuxtDrizzle.camel(column)
    const routed = nuxtDrizzle.walk(join(root, "server", "api")).some((path) => path.includes(`[${param}]`))
    const guards = new Set()
    for (const path of logic.flatMap((base) => sourceFiles(root, base))) {
        const text = readFileSync(path, "utf8")
        if (!text.includes(param)) continue
        for (const match of text.matchAll(/^export\s+(?:async\s+)?function\s+(\w*(?:Scope|Access))\b/gm)) guards.add(match[1])
    }
    return { table, column, ...(routed ? { routeParam: param } : {}), ...(guards.size ? { guard: [...guards].sort() } : {}) }
}

function detectPermissions(root) {
    const candidates = ["server/utils/permissions.ts", "shared/utils/permissions.ts"]
        .concat(["server/utils", "shared/utils"].flatMap((base) => sourceFiles(root, base).map((path) => nuxtDrizzle.rel(root, path))))
    const file = [...new Set(candidates)].find((path) => /export\s+function\s+assertPermission\b/.test(read(root, path)))
    if (!file) return null
    const { roles } = nuxtDrizzle.readPermissions(root, { permissions: { file } })
    return { file, guard: "assertPermission", ...(roles.length ? { roles } : {}) }
}

function detectBackupList(root) {
    for (const path of sourceFiles(root, "server/utils")) {
        if (/\bconst\s+TABLES\b/.test(readFileSync(path, "utf8"))) return `${nuxtDrizzle.rel(root, path)}#TABLES`
    }
    return null
}

function detectMigrations(root, out) {
    const scripts = JSON.stringify(readJson(join(root, "package.json"), {}).scripts ?? {})
    for (const dir of ["server/db/migrations", "migrations", out].filter(Boolean)) {
        if (!isDir(join(root, dir))) continue
        const files = readdirSync(join(root, dir))
        if (files.some((file) => /^\d+_.+\.sql$/.test(file)) && !existsSync(join(root, dir, "meta"))) {
            const runner = ["scripts/migrate.ts", "scripts/migrate.mjs", "scripts/migrate.js"].find((path) => existsSync(join(root, path)))
            return { kind: /drizzle-kit push/.test(scripts) ? "push+sql" : "sql", dir, pattern: "NNN_<slug>.sql", ...(runner ? { runner } : {}) }
        }
        if (existsSync(join(root, dir, "meta", "_journal.json"))) return { kind: "drizzle-kit", dir }
    }
    return { kind: /drizzle-kit push/.test(scripts) ? "push" : "none" }
}

function detectComponents(root) {
    const dir = "app/components"
    if (!isDir(join(root, dir))) return null
    const names = readdirSync(join(root, dir)).filter((file) => file.endsWith(".vue"))
    const prefixes = new Map()
    for (const file of names) {
        const prefix = file.match(/^([A-Z][a-z]+)[A-Z]/)?.[1]
        if (prefix) prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1)
    }
    const [prefix, count] = [...prefixes.entries()].sort((a, b) => b[1] - a[1])[0] ?? []
    return { dir, ...(count >= 3 ? { prefix } : {}), ...(isDir(join(root, dir, "ui")) ? { ui: `${dir}/ui` } : {}) }
}

/**
 * The project's own components ({ name, file }): .vue files under components.dir, outside the
 * ui folder, starting with the prefix when there is one. Nested folders add their names, as Nuxt
 * does (components/app/Table.vue is AppTable).
 */
export function projectComponents(root, profile = {}) {
    const { dir, prefix, ui } = profile.components ?? {}
    if (!dir || !isDir(join(root, dir))) return []
    const out = []
    const walk = (folder, parts) => {
        for (const entry of readdirSync(folder, { withFileTypes: true })) {
            const full = join(folder, entry.name)
            const rel = relative(root, full).replace(/\\/g, "/")
            if (entry.isDirectory()) {
                if (ui && rel === ui) continue
                walk(full, [...parts, entry.name])
            } else if (entry.name.endsWith(".vue")) {
                const pascal = (word) => word.replace(/(^|[-_])(\w)/g, (_, __, letter) => letter.toUpperCase())
                const own = pascal(entry.name.replace(/\.vue$/, ""))
                const head = parts.map(pascal).join("")
                const name = own.startsWith(head) ? own : head + own
                if (!prefix || name.startsWith(prefix)) out.push({ name, file: rel })
            }
        }
    }
    walk(join(root, dir), [])
    return out.sort((a, b) => a.name.localeCompare(b.name))
}

function launchPorts(root) {
    const configurations = readJson(join(root, ".claude", "launch.json"), {}).configurations ?? []
    const port = (name) => configurations.find((entry) => entry.name === name)?.port
    return { app: port("app") ?? 3000, mocks: port("mocks") ?? 8765 }
}

/** Everything the atelier can tell about the project from its files. */
/**
 * Route areas (/api/<segment>/**) where no endpoint checks a permission today (sign-in, the
 * user's own account, public pages): the endpoint-permission rule leaves them out.
 */
function openAreas(root, profile) {
    const bySegment = new Map()
    for (const endpoint of nuxtDrizzle.readEndpoints(root, profile)) {
        const segment = endpoint.id.split(" ")[1].split("/").slice(0, 3).join("/")
        if (!bySegment.has(segment)) bySegment.set(segment, [])
        bySegment.get(segment).push(endpoint)
    }
    const except = [...bySegment.entries()].filter(([, list]) => list.every((endpoint) => !endpoint.permission)).map(([segment]) => `${segment}/**`).sort()
    return except.length ? { except } : {}
}

export function detectProfile(root) {
    const manager = detectManager(root)
    const base = {
        packageManager: manager.name,
        install: manager.install,
        checks: detectChecks(root, manager),
    }
    if (webFoundation.detect(root)) {
        return { ...webFoundation.PROFILE, ...base, ports: launchPorts(root), rules: [{ id: "endpoint-permission" }] }
    }
    if (!nuxtDrizzle.detect(root)) return { adapter: null, ...base, ports: launchPorts(root), rules: [] }
    const config = drizzleConfig(root)
    const schema = config.schema.length ? config.schema : ["server/db/schema"]
    const logic = ["server/services", "server/utils"].filter((dir) => isDir(join(root, dir)))
    const encryption = encryptedTypes(root, schema)
    const tables = nuxtDrizzle.readTables(root, { schema, encryption: { types: encryption } })
    const tenant = detectTenant(root, tables, logic)
    const permissions = detectPermissions(root)
    const backupList = detectBackupList(root)
    const migrations = detectMigrations(root, config.out)
    const components = detectComponents(root)
    const rules = [
        ...(permissions ? [{ id: "endpoint-permission", ...openAreas(root, { schema, logic, tenant, permissions }) }] : []),
        ...(tenant ? [{ id: "tenant-scope" }, { id: "unique-per-tenant" }] : []),
        ...(encryption.length && backupList ? [{ id: "encrypted-in-backup" }] : []),
        ...(migrations.kind.includes("sql") ? [{ id: "migration-for-schema" }] : []),
    ]
    return {
        adapter: "nuxt-drizzle",
        ...base,
        schema,
        dialect: config.dialect,
        logic,
        ...(tenant ? { tenant } : {}),
        ...(permissions ? { permissions } : {}),
        ...(encryption.length ? { encryption: { types: encryption, ...(backupList ? { backupList } : {}) } } : {}),
        migrations,
        ...(components ? { components } : {}),
        ports: launchPorts(root),
        rules,
    }
}

export const profilePath = (root, dir) => join(root, dir, "project.json")

/** The written profile over the detected one: what the user wrote wins, key by key. */
export function readProfile({ root, dir }) {
    const written = readJson(profilePath(root, dir), null)
    return written ? { ...detectProfile(root), ...written } : detectProfile(root)
}

/** Write the profile: detection for what is missing, keeping every key already written. */
export function writeProfile({ root, dir }) {
    const path = profilePath(root, dir)
    const written = readJson(path, {})
    const profile = { ...detectProfile(root), ...written }
    writeJson(path, profile)
    return { path, profile, created: Object.keys(written).length === 0 }
}

/** The project's current state through its profile's adapter (null when none applies). */
export function projectState({ root, dir }) {
    const profile = readProfile({ root, dir })
    const adapter = ADAPTERS[profile.adapter]
    return adapter ? { adapter: profile.adapter, ...adapter.currentState(root, profile) } : null
}

/** Add the `mocks` and `app` entries to .claude/launch.json when missing; others stay as they are. */
export function ensureLaunch({ root, dir, profile = readProfile({ root, dir }) }) {
    const path = join(root, ".claude", "launch.json")
    const launch = readJson(path, { version: "0.0.1", configurations: [] })
    launch.configurations ??= []
    const added = []
    const has = (name) => launch.configurations.some((entry) => entry.name === name)
    if (!has("mocks")) {
        const port = profile.ports?.mocks ?? 8765
        launch.configurations.push({ name: "mocks", runtimeExecutable: "node", runtimeArgs: [ATELIER, "serve", "--dir", dir, "--port", String(port)], port })
        added.push("mocks")
    }
    if (!has("app") && existsSync(join(root, "package.json"))) {
        const [command, ...args] = `${detectManager(root).run} dev`.split(" ")
        launch.configurations.push({ name: "app", runtimeExecutable: command, runtimeArgs: args, port: profile.ports?.app ?? 3000 })
        added.push("app")
    }
    if (added.length) writeJson(path, launch)
    return { path, added }
}
