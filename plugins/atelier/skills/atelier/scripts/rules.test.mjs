// node --test plugins/atelier/skills/atelier/scripts/rules.test.mjs
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { after, test } from "node:test"
import { buildGraph, checkRules, fall, validatePlan } from "../assets/kit/plan.js"
import { readBackupList, readMatrix } from "./adapters/nuxt-drizzle.mjs"

const tmp = mkdtempSync(join(tmpdir(), "atelier-rules-"))
after(() => rmSync(tmp, { recursive: true, force: true }))

const RULES = ["endpoint-permission", "tenant-scope", "encrypted-in-backup", "migration-for-schema", "unique-per-tenant"]
const PROFILE = {
    tenant: { table: "empresas", column: "empresa_id", routeParam: "empresaId", guard: ["empresaScope"] },
    encryption: { backupList: "server/utils/backup.ts#TABLES" },
    rules: [...RULES.map((id) => ({ id })), { text: "money in cents" }],
}
PROFILE.rules[0].except = ["/api/auth/**"]

const PLAN = {
    title: "Faturas",
    features: [{ id: "faturas", label: "Faturas" }],
    roles: [{ id: "admin" }, { id: "operador" }],
    permissions: [
        { role: "admin", resource: "faturas", actions: ["read", "create"], status: "new", feature: "faturas" },
        { role: "operador", resource: "faturas", actions: ["read"], status: "new", feature: "faturas" },
    ],
    tables: [
        { id: "empresas", columns: [{ name: "id", type: "int", pk: true }] },
        { id: "faturas", status: "new", feature: "faturas", scope: "tenant", backup: true, columns: [
            { name: "id", type: "int", pk: true },
            { name: "empresa_id", type: "int", ref: "empresas.id" },
            { name: "nif", type: "varchar(255)", encrypted: true, lookup: "nif_hash" },
            { name: "nif_hash", type: "char(64)" },
            { name: "numero", type: "varchar(20)" },
        ] },
    ],
    endpoints: [
        { id: "GET /api/empresas/:empresaId/faturas", status: "new", feature: "faturas", permission: "faturas:read", scope: "tenant", uses: ["table:faturas"] },
        { id: "POST /api/auth/login", status: "same" },
    ],
    migrations: [{ id: "004_faturas", file: "server/db/migrations/004_faturas.sql", status: "new", feature: "faturas", for: ["table:faturas"] }],
    files: [],
}
const clone = () => JSON.parse(JSON.stringify(PLAN))

test("roles, permissions and migrations are nodes; a migration falls with what it is for", () => {
    const nodes = buildGraph(PLAN)
    assert.ok(nodes.has("role:admin"))
    assert.ok(nodes.get("permission:operador.faturas").deps.has("role:operador"))
    assert.deepEqual([...nodes.get("migration:004_faturas").soft], ["table:faturas"])
    const { removed } = fall(nodes, ["feature:faturas"])
    assert.ok(removed.has("migration:004_faturas") && removed.has("permission:admin.faturas"))
    assert.deepEqual(validatePlan(PLAN).problems, [])
})

test("validation: scope, lookup and permission cells", () => {
    const plan = clone()
    plan.tables[1].scope = "company"
    plan.tables[1].columns[2].lookup = "missing"
    plan.permissions.push({ role: "admin", resource: "faturas", actions: ["read"] }, { role: "x", resource: "y" })
    plan.endpoints[0].permission = "faturas"
    const { problems, warnings } = validatePlan(plan)
    assert.ok(problems.some((text) => text.includes('invalid scope "company"')))
    assert.ok(problems.some((text) => text.includes("lookup missing")))
    assert.ok(problems.some((text) => text.includes("duplicate permission:admin.faturas")))
    assert.ok(problems.some((text) => text.includes("permission:x.y needs actions")))
    assert.ok(warnings.some((text) => text.includes('should read "resource:action"')))
})

test("a blueprint that follows the rules has no rule problems", () => {
    const { problems, warnings } = checkRules(PLAN, PROFILE)
    assert.deepEqual(problems, [])
    assert.deepEqual(warnings, [])
    assert.deepEqual(checkRules(PLAN, {}).problems, [])
})

test("rules on the blueprint alone", () => {
    const plan = clone()
    delete plan.endpoints[0].permission
    delete plan.endpoints[0].scope
    delete plan.tables[1].scope
    delete plan.tables[1].backup
    delete plan.tables[1].columns[2].lookup
    plan.tables[1].columns[4].unique = true
    plan.tables[1].scope = undefined
    plan.migrations = []
    plan.endpoints.push({ id: "POST /api/auth/logout", status: "new" })
    const { problems, warnings } = checkRules(plan, PROFILE)
    const has = (list, text) => assert.ok(list.some((line) => line.includes(text)), `${text}\n${list.join("\n")}`)
    has(problems, "endpoint-permission: endpoint:GET /api/empresas/:empresaId/faturas has no permission")
    has(problems, "tenant-scope: endpoint:GET /api/empresas/:empresaId/faturas is under :empresaId")
    has(problems, "tenant-scope: table:faturas has empresa_id")
    has(problems, "encrypted-in-backup: table:faturas has encrypted columns")
    has(warnings, "column:faturas.nif is encrypted")
    has(problems, "migration-for-schema: table:faturas is new but no migration is for it")
    assert.ok(!problems.some((line) => line.includes("/api/auth/logout")), "auth is an exception")
    const scoped = clone()
    scoped.tables[1].columns[4].unique = true
    has(checkRules(scoped, PROFILE).warnings, "unique-per-tenant: column:faturas.numero")
})

test("removed pieces are not checked, and an applied migration is never edited", () => {
    const plan = clone()
    delete plan.endpoints[0].permission
    assert.deepEqual(checkRules(plan, PROFILE, null, { "feature:faturas": { action: "remove" } }).problems, [])
    plan.migrations[0].status = "change"
    const current = { endpoints: [], migrations: [{ id: "004_faturas" }] }
    assert.ok(checkRules(clone(), PROFILE, current, {}, "diff").warnings.some((line) => line.includes("a file with that name exists")))
    assert.ok(checkRules(plan, PROFILE, current).problems.some((line) => line.includes("never edit it")))
})

test("rules against the code: permission, scope and backup list", () => {
    const current = {
        endpoints: [{ id: "GET /api/empresas/:empresaId/faturas", permission: "faturas:create", scope: null }],
        resources: ["empresas"],
        migrations: [{ id: "004_faturas" }],
        backup: ["users", "empresas"],
    }
    const { problems, warnings } = checkRules(PLAN, PROFILE, current, {}, "verify")
    const has = (list, text) => assert.ok(list.some((line) => line.includes(text)), `${text}\n${list.join("\n")}`)
    has(problems, "checks faturas:create in the code, the blueprint says faturas:read")
    has(problems, "does not check the tenant in the code")
    has(problems, "table:faturas is not in server/utils/backup.ts#TABLES")
    assert.ok(!warnings.some((line) => line.includes("not in the permission matrix")), "the blueprint adds the resource")
    current.backup.push("faturas")
    current.endpoints[0] = { ...current.endpoints[0], permission: "faturas:read", scope: "tenant" }
    assert.deepEqual(checkRules(PLAN, PROFILE, current, {}, "verify").problems, [])
})

test("the adapter reads the permission matrix and the backup list", () => {
    const text = `export type Role = "admin" | "operador"
const CRUD: Action[] = ["read", "create", "update", "delete"]
const NONE: Action[] = []
const permissions: Record<Role, Record<Resource, Action[]>> = {
    admin: {
        produtos: CRUD,
        custos: ["read"],
    },
    operador: {
        produtos: ["read", "create"],
        custos: NONE,
    },
}`
    assert.deepEqual(readMatrix(text, ["admin", "operador"]), [
        { role: "admin", resource: "produtos", actions: ["read", "create", "update", "delete"] },
        { role: "admin", resource: "custos", actions: ["read"] },
        { role: "operador", resource: "produtos", actions: ["read", "create"] },
        { role: "operador", resource: "custos", actions: [] },
    ])
    const file = join(tmp, "server/utils/backup.ts")
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, "const TABLES: MySqlTable[] = [\n    schema.users,\n    schema.userEmpresas,\n]\n")
    assert.deepEqual(readBackupList(tmp, PROFILE), ["users", "userEmpresas"])
    assert.equal(readBackupList(tmp, {}), null)
})
