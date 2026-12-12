// node --test plugins/atelier/skills/atelier/scripts/states.test.mjs
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"
import { buildGraph, fall, validatePlan } from "../assets/kit/plan.js"
import { addComponent, buildIndex, init, newMock } from "./kit.mjs"
import { newPlan, planBriefs } from "./plan.mjs"
import { projectComponents } from "./project.mjs"
import { exportTheme, renameTokens } from "./themes.mjs"

const tmp = mkdtempSync(join(tmpdir(), "atelier-states-"))
after(() => rmSync(tmp, { recursive: true, force: true }))

const PLAN = {
    title: "Obras",
    features: [{ id: "estados", label: "Estados" }],
    tables: [{
        id: "obras",
        columns: [{ name: "id", type: "int", pk: true }, { name: "status", type: "enum", status: "new", feature: "estados" }],
        states: [{
            column: "status",
            values: ["planned", "in_progress", "completed", "cancelled"],
            initial: "planned",
            final: ["completed", "cancelled"],
            transitions: [
                { from: "planned", to: "in_progress", by: "endpoint:PATCH /api/obras/:id/status" },
                { from: "in_progress", to: "completed", by: "endpoint:PATCH /api/obras/:id/status" },
                { from: "*", to: "cancelled", label: "anular" },
            ],
        }],
    }],
    sequences: [{ id: "obra", format: "OB AAAA/NNNN", table: "obras", scope: "tenant", reset: "yearly" }],
    endpoints: [{ id: "PATCH /api/obras/:id/status", status: "new", feature: "estados" }],
    files: [],
}
const clone = () => JSON.parse(JSON.stringify(PLAN))

test("states fall with their column; a transition's endpoint only asks for an adjustment", () => {
    assert.deepEqual(validatePlan(PLAN).problems, [])
    const nodes = buildGraph(PLAN)
    const state = nodes.get("state:obras.status")
    assert.equal(state.status, "new")
    assert.ok(state.deps.has("column:obras.status"))
    assert.ok(state.refs.has("endpoint:PATCH /api/obras/:id/status"))
    assert.ok(nodes.get("sequence:obra").deps.has("table:obras"))
    assert.ok(fall(nodes, ["feature:estados"]).removed.has("state:obras.status"))
    const { removed, adjust } = fall(nodes, ["endpoint:PATCH /api/obras/:id/status"])
    assert.ok(!removed.has("state:obras.status"))
    assert.deepEqual(adjust.get("state:obras.status"), ["endpoint:PATCH /api/obras/:id/status"])
})

test("validation of states and sequences", () => {
    const plan = clone()
    const machine = plan.tables[0].states[0]
    machine.initial = "draft"
    machine.transitions.push({ from: "planned", to: "archived" }, { from: "planned", to: "completed", by: "endpoint:GET /nope" })
    machine.values.push("paused")
    plan.tables[0].states.push({ column: "missing", values: [] })
    plan.sequences.push({ id: "x", table: "nope" })
    const { problems, warnings } = validatePlan(plan)
    const has = (list, text) => assert.ok(list.some((line) => line.includes(text)), `${text}\n${list.join("\n")}`)
    has(problems, "initial draft is not one of its values")
    has(problems, "uses archived, which is not one of its values")
    has(problems, "has a transition by endpoint:GET /nope")
    has(problems, "missing is not a column of obras")
    has(problems, "state:obras.missing needs values")
    has(problems, "sequence:x uses table nope")
    has(warnings, "no transition reaches paused")
    has(warnings, "sequence:x has no format")
})

test("project components: prefix, nested folders, the ui folder left out", () => {
    const root = join(tmp, "comp")
    for (const file of ["app/components/AppTable.vue", "app/components/App/StatCard.vue", "app/components/Other.vue", "app/components/ui/button/Button.vue"]) {
        mkdirSync(join(root, file, ".."), { recursive: true })
        writeFileSync(join(root, file), "<template><div /></template>\n")
    }
    const profile = { components: { dir: "app/components", prefix: "App", ui: "app/components/ui" } }
    assert.deepEqual(projectComponents(root, profile), [
        { name: "AppStatCard", file: "app/components/App/StatCard.vue" },
        { name: "AppTable", file: "app/components/AppTable.vue" },
    ])
    assert.equal(projectComponents(root, { components: { dir: "app/components", ui: "app/components/ui" } }).length, 3)
    assert.deepEqual(projectComponents(root, {}), [])
})

test("a mock component named like the project's points at it, and the ui brief says so", () => {
    const root = join(tmp, "brief")
    mkdirSync(join(root, "app/components"), { recursive: true })
    writeFileSync(join(root, "app/components/AppTable.vue"), "<template><table /></template>\n")
    init({ root, dir: "docs/mocks" })
    writeFileSync(join(root, "docs/mocks/project.json"), JSON.stringify({ components: { dir: "app/components", prefix: "App" }, rules: [] }))
    newMock({ root, dir: "docs/mocks", slug: "obras", title: "Obras" })
    addComponent({ root, dir: "docs/mocks", name: "AppTable", description: "Tabela" })
    addComponent({ root, dir: "docs/mocks", name: "AppStatusBadge", description: "Estado" })
    const mock = join(root, "docs/mocks/obras.html")
    writeFileSync(mock, readFileSync(mock, "utf8").replace("</mock-frame>", "<app-table></app-table><app-status-badge></app-status-badge></mock-frame>"))
    buildIndex({ root, dir: "docs/mocks" })
    const registry = JSON.parse(readFileSync(join(root, "docs/mocks/_kit/components.json"), "utf8"))
    assert.equal(registry.find((entry) => entry.name === "AppTable").project, "app/components/AppTable.vue")
    assert.equal(registry.find((entry) => entry.name === "AppStatusBadge").project, undefined)
    newPlan({ root, dir: "docs/mocks", slug: "obras-plan", title: "Obras", mock: "obras" })
    const model = join(root, "docs/mocks/obras-plan.plan.json")
    const plan = JSON.parse(readFileSync(model, "utf8"))
    plan.screens = [{ id: "obras", label: "Obras", mock: "obras", status: "new" }]
    plan.files = [{ path: "app/pages/obras.vue", action: "create", implements: ["screen:obras"] }]
    writeFileSync(model, JSON.stringify(plan))
    const ui = planBriefs({ root, dir: "docs/mocks", slug: "obras-plan" }).find((area) => area.name === "ui")
    assert.match(ui.text, /Project components the mocks use[^\n]*\n- AppTable: app\/components\/AppTable\.vue/)
    assert.match(ui.text, /New components from the mocks \(build them in app\/components with the App prefix\):\n- AppStatusBadge - Estado/)
})

test("theme export in the project's token names", () => {
    assert.deepEqual(renameTokens({ background: "#fff", foreground: "#111", ring: "#00f" }, { "--background": "--bg", foreground: "ink", "--ring": "" }), { bg: "#fff", ink: "#111" })
    const root = join(tmp, "theme")
    init({ root, dir: "docs/mocks" })
    const css = exportTheme({ root, dir: "docs/mocks", name: "atual", format: "css", map: { "--background": "--bg" } })
    assert.match(css, /--bg: /)
    assert.doesNotMatch(css, /--background: /)
})
