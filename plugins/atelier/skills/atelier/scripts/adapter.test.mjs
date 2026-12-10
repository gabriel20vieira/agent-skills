// node --test plugins/atelier/skills/atelier/scripts/adapter.test.mjs
// The web-foundation adapter against the real template in this repo.
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { after, test } from "node:test"
import { diffPlan } from "../assets/kit/plan.js"
import { currentState, detect, exportedSymbols, parseColumns, routeOf } from "./adapters/web-foundation.mjs"

const template = resolve(import.meta.dirname, "../../../../../templates/nuxt-base")
const state = currentState(template)

test("detects the template and nothing else", () => {
    assert.equal(detect(template), true)
    const empty = mkdtempSync(join(tmpdir(), "atelier-adapter-"))
    after(() => rmSync(empty, { recursive: true, force: true }))
    assert.equal(detect(empty), false)
})

test("file routes become METHOD /path", () => {
    assert.equal(routeOf("server/api/notes/index.get.ts"), "GET /api/notes")
    assert.equal(routeOf("server/api/notes/[id].patch.ts"), "PATCH /api/notes/:id")
    assert.equal(routeOf("server/api/invites/[token]/accept.post.ts"), "POST /api/invites/:token/accept")
    assert.equal(routeOf("server/routes/sitemap.xml.get.ts"), "GET /sitemap.xml")
    assert.equal(routeOf("server/utils/db.ts"), null)
})

test("columns: names, types, keys, references and nullability", () => {
    const columns = parseColumns(`
    id: int("id").autoincrement().primaryKey(),
    code: varchar("code", { length: 40 }).notNull().unique(),
    orderId: int("order_id").references(() => orders.id, { onDelete: "cascade" }),
    note: text(),
`, { orders: "orders" })
    assert.deepEqual(columns, [
        { name: "id", type: "int", pk: true },
        { name: "code", type: "varchar", unique: true },
        { name: "order_id", type: "int", nullable: true, ref: "orders.id" },
        { name: "note", type: "text", nullable: true },
    ])
})

test("exported symbols by kind, handlers apart", () => {
    const symbols = exportedSymbols(`export interface A {}
export type B = string
export async function c() {}
export class D {}
export abstract class E {}
export enum F { X }
export const g = 1
export default defineEventHandler(async () => {})
export const h = defineEventHandler(() => 1)`)
    assert.deepEqual(symbols.map((symbol) => `${symbol.kind} ${symbol.name}`), ["interface A", "type B", "function c", "class D", "class E", "enum F", "const g", "handler h"])
})

test("reads the template's tables, endpoints, services, events, resources and symbols", () => {
    const notes = state.tables.find((table) => table.id === "notes")
    assert.ok(notes, "notes table")
    assert.deepEqual(notes.columns.find((column) => column.name === "author_id"), { name: "author_id", type: "int", nullable: true, ref: "users.id" })
    assert.ok(notes.columns.find((column) => column.name === "id").pk)
    for (const id of ["users", "sessions", "settings"]) assert.ok(state.tables.some((table) => table.id === id), id)
    for (const id of ["GET /api/notes", "POST /api/notes", "GET /api/notes/:id", "PATCH /api/notes/:id", "DELETE /api/notes/:id", "GET /api/health"]) assert.ok(state.endpoints.some((endpoint) => endpoint.id === id), id)
    assert.ok(state.services.some((service) => service.id === "notes"))
    for (const id of ["notes.created", "notes.updated", "notes.deleted", "users.created"]) assert.ok(state.events.some((event) => event.id === id), id)
    assert.ok(state.resources.includes("notes"))
    const service = state.files.find((file) => file.path === "server/services/notes.ts")
    for (const name of ["listNotes", "getNote", "createNote", "updateNote", "deleteNote"]) assert.ok(service.symbols.some((symbol) => symbol.name === name && symbol.kind === "function"), name)
    assert.ok(state.files.some((file) => file.path.endsWith(".vue") && file.symbols.some((symbol) => symbol.kind === "component")))
})

test("a blueprint for a new resource diffs cleanly against the template", () => {
    const plan = {
        title: "Tags",
        features: [],
        tables: [{ id: "notes", columns: [{ name: "id" }, { name: "title" }] }, { id: "tags", status: "new", columns: [{ name: "id" }, { name: "note_id", ref: "notes.id" }] }],
        endpoints: [{ id: "GET /api/notes" }, { id: "GET /api/tags", status: "new" }],
        events: [{ id: "notes.updated" }],
        files: [{ path: "server/services/notes.ts", action: "change", symbols: [{ name: "listNotes", kind: "function", status: "change" }, { name: "tagNote", kind: "function", status: "new" }] }],
    }
    assert.deepEqual(diffPlan(plan, state), { problems: [], warnings: [] })
    plan.tables[1].status = "same"
    plan.files[0].symbols[0].status = "new"
    const result = diffPlan(plan, state)
    assert.ok(result.problems.includes("table:tags is marked same but does not exist"))
    assert.ok(result.warnings.includes("symbol:listNotes is marked new but already exists"))
})
