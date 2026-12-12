// node --test plugins/atelier/skills/atelier/scripts/project.test.mjs
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { after, test } from "node:test"
import { currentState, detect, handlerGuards, parseUniqueIndexes, readTables } from "./adapters/nuxt-drizzle.mjs"
import { detectProfile, ensureLaunch, projectState, readProfile, settingsChecks, writeProfile } from "./project.mjs"

const root = mkdtempSync(join(tmpdir(), "atelier-project-"))
after(() => rmSync(root, { recursive: true, force: true }))
let count = 0

function project(files) {
    const dir = join(root, `case-${++count}`)
    mkdirSync(dir, { recursive: true })
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true })
        writeFileSync(join(dir, path), content)
    }
    return dir
}

// A small multi-tenant project in the style of eu-giro and eu-conto.
const SCHEMA = `import { mysqlTable, int, varchar, uniqueIndex } from "drizzle-orm/mysql-core";
import { encrypted } from "./crypto";

export const users = mysqlTable("users", {
    id: int("id").autoincrement().primaryKey(),
    name: encrypted("name").notNull(),
});

export const empresas = mysqlTable("empresas", {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 200 }).notNull(),
});

export const clientes = mysqlTable("clientes", {
    id: int("id").autoincrement().primaryKey(),
    empresaId: int("empresa_id")
        .notNull()
        .references(() => empresas.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 120 }).notNull(),
    nif: encrypted("nif"),
}, (t) => [
    uniqueIndex("clientes_empresa_slug_uq").on(t.empresaId, t.slug),
]);

export const obras = mysqlTable("obras", {
    id: int("id").autoincrement().primaryKey(),
    empresaId: int("empresa_id").notNull().references(() => empresas.id),
    clienteId: int("cliente_id").references(() => clientes.id),
});

export const produtos = mysqlTable("produtos", {
    id: int("id").autoincrement().primaryKey(),
    empresaId: int("empresa_id").notNull().references(() => empresas.id),
    meta: varchar("meta", {
        length: 20,
    }),
});
`

const TENANT_FILES = {
    "nuxt.config.ts": "export default defineNuxtConfig({})\n",
    "drizzle.config.ts": `export default defineConfig({ schema: "./server/db/schema.ts", out: "./drizzle", dialect: "mysql" })\n`,
    "bun.lock": "{}\n",
    "package-lock.json": "{}\n",
    "package.json": JSON.stringify({ scripts: { dev: "nuxt dev", build: "nuxt build", "db:push": "drizzle-kit push --force" } }),
    "server/db/schema.ts": SCHEMA,
    "server/db/migrations/001_init.sql": "SELECT 1;\n",
    "server/db/migrations/002_slugs.sql": "SELECT 1;\n",
    "scripts/migrate.ts": "// runs the SQL files\n",
    "server/utils/permissions.ts": `export type Role = "admin" | "operador";
type Resource = "clientes" | "obras";
export function assertPermission(roles: string[], resource: Resource, action: string): void {}
`,
    "server/utils/empresa.ts": `export async function assertEmpresaAccess(event, empresaId) { return empresaId }
export async function empresaScope(event, resource, action) { const empresaId = 1; return { empresaId } }
`,
    "server/utils/backup.ts": "const TABLES = [clientes]\n",
    "server/api/empresas/[empresaId]/clientes/index.get.ts": `export default defineEventHandler(async (event) => {
    const { empresaId } = await empresaScope(event, "clientes", "read");
    return [];
});
`,
    "server/api/empresas/[empresaId]/obras/[id].patch.ts": `export default defineEventHandler(async (event) => {
    const session = await requireUserSession(event);
    assertPermission(session.user.roles, "obras", "update");
});
`,
    "server/api/health.get.ts": "export default defineEventHandler(() => ({ ok: true }))\n",
    "app/components/AppTable.vue": "<template><table /></template>\n",
    "app/components/AppStatCard.vue": "<template><div /></template>\n",
    "app/components/AppSidebar.vue": "<template><nav /></template>\n",
    "app/components/ui/button/Button.vue": "<template><button /></template>\n",
}

test("detects package manager, checks, schema, tenant, permissions, encryption, migrations and components", () => {
    const dir = project(TENANT_FILES)
    const profile = detectProfile(dir)
    assert.equal(profile.adapter, "nuxt-drizzle")
    assert.equal(profile.packageManager, "bun", "bun wins over a stray package-lock")
    assert.equal(profile.install, "bun install --frozen-lockfile")
    assert.deepEqual(profile.checks, ["bunx nuxi typecheck", "bun run build"])
    assert.deepEqual(profile.schema, ["server/db/schema.ts"])
    assert.equal(profile.dialect, "mysql")
    assert.deepEqual(profile.logic, ["server/utils"])
    assert.deepEqual(profile.tenant, { table: "empresas", column: "empresa_id", routeParam: "empresaId", guard: ["assertEmpresaAccess", "empresaScope"] })
    assert.deepEqual(profile.permissions, { file: "server/utils/permissions.ts", guard: "assertPermission", roles: ["admin", "operador"] })
    assert.deepEqual(profile.encryption, { types: ["encrypted"], backupList: "server/utils/backup.ts#TABLES" })
    assert.deepEqual(profile.migrations, { kind: "push+sql", dir: "server/db/migrations", pattern: "NNN_<slug>.sql", runner: "scripts/migrate.ts" })
    assert.deepEqual(profile.components, { dir: "app/components", prefix: "App", ui: "app/components/ui" })
    assert.deepEqual(profile.rules.map((rule) => rule.id), ["endpoint-permission", "tenant-scope", "unique-per-tenant", "encrypted-in-backup", "migration-for-schema"])
})

test("checks come from docs/settings.md first, without notes or dev servers", () => {
    const dir = project({
        "package.json": JSON.stringify({ scripts: { build: "nuxt build" } }),
        "docs/settings.md": "| Setting | Value |\n| --- | --- |\n| `checks.full` | `npx vue-tsc --noEmit` (`nuxt typecheck` stops early) and `npx nuxt build`; stop `nuxt dev` first | commands |\n",
    })
    assert.deepEqual(settingsChecks(dir), ["npx vue-tsc --noEmit", "npx nuxt build"])
    const single = project({ "package-lock.json": "{}", "package.json": JSON.stringify({ scripts: { typecheck: "x", lint: "y", test: "z", build: "w" } }) })
    assert.deepEqual(detectProfile(single).checks, ["npm run typecheck", "npm run lint", "npm run test", "npm run build"])
})

test("a project with no tenant, permissions or migrations gets none of them", () => {
    const dir = project({
        "nuxt.config.ts": "",
        "drizzle.config.ts": `export default { schema: './server/db/schema.ts', out: './server/db/migrations', dialect: 'mysql' }`,
        "package-lock.json": "{}",
        "package.json": "{}",
        "server/db/schema.ts": `export const expenses = mysqlTable("expenses", {\n  id: varchar("id", { length: 36 }).primaryKey(),\n  amountCents: int("amount_cents").notNull(),\n})\n`,
    })
    const profile = detectProfile(dir)
    assert.equal(profile.packageManager, "npm")
    assert.equal(profile.tenant, undefined)
    assert.equal(profile.permissions, undefined)
    assert.deepEqual(profile.migrations, { kind: "none" })
    assert.deepEqual(profile.rules, [])
    const state = projectState({ root: dir, dir: "docs/mocks" })
    assert.deepEqual(state.tables[0].columns, [{ name: "id", type: "varchar", pk: true }, { name: "amount_cents", type: "int" }], "2-space indentation")
})

test("a project that is not Nuxt + Drizzle has no adapter", () => {
    const dir = project({ "package.json": "{}" })
    assert.equal(detectProfile(dir).adapter, null)
    assert.equal(projectState({ root: dir, dir: "docs/mocks" }), null)
})

test("the written profile wins key by key and write keeps it", () => {
    const dir = project(TENANT_FILES)
    mkdirSync(join(dir, "docs", "mocks"), { recursive: true })
    writeFileSync(join(dir, "docs", "mocks", "project.json"), JSON.stringify({ checks: ["bun run check"], rules: [{ text: "Custos só para admin." }] }))
    const profile = readProfile({ root: dir, dir: "docs/mocks" })
    assert.deepEqual(profile.checks, ["bun run check"])
    assert.equal(profile.packageManager, "bun")
    const written = writeProfile({ root: dir, dir: "docs/mocks" })
    assert.equal(written.created, false)
    const saved = JSON.parse(readFileSync(written.path, "utf8"))
    assert.deepEqual(saved.checks, ["bun run check"])
    assert.deepEqual(saved.rules, [{ text: "Custos só para admin." }])
    assert.equal(saved.adapter, "nuxt-drizzle")
})

test("launch.json gets mocks and app once, other entries untouched", () => {
    const dir = project({ ...TENANT_FILES, ".claude/launch.json": JSON.stringify({ version: "0.0.1", configurations: [{ name: "db", port: 5006 }] }) })
    const first = ensureLaunch({ root: dir, dir: "docs/mocks" })
    assert.deepEqual(first.added, ["mocks", "app"])
    const launch = JSON.parse(readFileSync(first.path, "utf8"))
    assert.deepEqual(launch.configurations.map((entry) => entry.name), ["db", "mocks", "app"])
    const mocks = launch.configurations[1]
    assert.equal(mocks.runtimeExecutable, "node")
    assert.equal(resolve(mocks.runtimeArgs[0]), resolve(import.meta.dirname, "atelier.mjs"))
    assert.deepEqual(mocks.runtimeArgs.slice(1), ["serve", "--dir", "docs/mocks", "--port", "8765"])
    assert.deepEqual(launch.configurations[2], { name: "app", runtimeExecutable: "bun", runtimeArgs: ["run", "dev"], port: 3000 })
    assert.deepEqual(ensureLaunch({ root: dir, dir: "docs/mocks" }).added, [])
})

// The nuxt-drizzle adapter on the same project.

test("nuxt-drizzle reads tenant scope, encrypted columns, unique indexes, guards and migrations", () => {
    const dir = project(TENANT_FILES)
    assert.equal(detect(dir), true)
    const profile = detectProfile(dir)
    const state = currentState(dir, profile)
    const clientes = state.tables.find((table) => table.id === "clientes")
    assert.equal(clientes.scope, "tenant")
    assert.deepEqual(clientes.columns.find((column) => column.name === "empresa_id"), { name: "empresa_id", type: "int", ref: "empresas.id" }, "chain over several lines")
    assert.deepEqual(clientes.columns.find((column) => column.name === "nif"), { name: "nif", type: "encrypted", nullable: true, encrypted: true })
    assert.deepEqual(clientes.indexes, [{ name: "clientes_empresa_slug_uq", columns: ["empresa_id", "slug"], unique: true }])
    assert.equal(state.tables.find((table) => table.id === "empresas").scope, undefined, "the tenant table itself")
    assert.deepEqual(state.tables.find((table) => table.id === "produtos").columns.map((column) => column.name), ["id", "empresa_id", "meta"], "keys of nested objects are not columns")
    const endpoint = (id) => state.endpoints.find((entry) => entry.id === id)
    assert.deepEqual(endpoint("GET /api/empresas/:empresaId/clientes"), { id: "GET /api/empresas/:empresaId/clientes", file: "server/api/empresas/[empresaId]/clientes/index.get.ts", permission: "clientes:read", scope: "tenant" })
    assert.equal(endpoint("PATCH /api/empresas/:empresaId/obras/:id").permission, "obras:update")
    assert.deepEqual(endpoint("GET /api/health"), { id: "GET /api/health", file: "server/api/health.get.ts" })
    assert.deepEqual(state.resources, ["clientes", "obras"])
    assert.deepEqual(state.roles, ["admin", "operador"])
    assert.deepEqual(state.migrations.map((migration) => migration.id), ["001_init", "002_slugs"])
    assert.ok(state.services.some((service) => service.id === "empresa" && service.file === "server/utils/empresa.ts"))
})

test("guards and indexes on their own", () => {
    assert.deepEqual(handlerGuards(`await empresaScope(event, "vendas", "create")`, { tenant: { guard: ["empresaScope"] } }), { permission: "vendas:create", scope: "tenant" })
    assert.deepEqual(handlerGuards(`assertPermission(user.roles, 'notes', 'delete')`), { permission: "notes:delete" })
    assert.deepEqual(handlerGuards("return 1"), {})
    assert.deepEqual(parseUniqueIndexes(`(t) => [uniqueIndex("a").on(t.empresaId, t.code), index("b").on(t.x)]`, { empresaId: "empresa_id" }), [{ name: "a", columns: ["empresa_id", "code"], unique: true }])
    const dir = project({ "server/db/schema/a.ts": `export const a = pgTable("a", {\n    id: serial("id").primaryKey(),\n})\n` })
    assert.deepEqual(readTables(dir, { schema: ["server/db/schema"] }).map((table) => table.id), ["a"], "schema folder and Postgres")
})
