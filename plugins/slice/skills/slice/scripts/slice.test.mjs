// node --test plugins/slice/skills/slice/scripts/slice.test.mjs
import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"
import { applyIds, checkPlan, desiredBoard, main, movePhase, newPlan, nextPhases, readBack, readPlan, readTrello, setMode, setPlan, trelloOps } from "./slice.mjs"

const tmp = mkdtempSync(join(tmpdir(), "slice-"))
after(() => rmSync(tmp, { recursive: true, force: true }))
let count = 0
const project = () => join(tmp, `p${++count}`)

const PHASES = [
    {
        id: "F1",
        title: "Coluna e botão escondido",
        goal: "O admin vê quem anulou cada venda.",
        layers: {
            db: [{ task: "migração 007: vendas.anulada_por (nullable)", kind: "expand", target: "vendas.anulada_por", migration: "007" }],
            api: [{ task: "GET devolve anulada_por" }],
            ui: [{ task: "coluna Anulada por na lista" }],
        },
        doneWhen: ["a lista mostra quem anulou"],
        verify: ["bun run typecheck"],
    },
    {
        id: "F2",
        title: "Operador anula no dia",
        goal: "O operador anula vendas de hoje.",
        dependsOn: ["F1"],
        due: "2026-12-20",
        layers: {
            logic: [{ task: "anularVenda devolve stock" }],
            api: [{ task: "POST anular com vendas:update" }],
            ui: [{ task: "botão Anular" }],
            permissions: [{ task: "operador: vendas:update" }],
        },
        doneWhen: ["o operador anula uma venda de hoje"],
        verify: ["à mão como operador"],
    },
    {
        id: "F3",
        title: "Remover motivo_texto",
        goal: "O campo antigo sai.",
        dependsOn: ["F2"],
        onlyLayerBecause: "limpeza depois de ninguém o usar",
        layers: { db: [{ task: "migração 008: drop vendas.motivo_texto", kind: "contract", target: "vendas.motivo_texto", migration: "008" }] },
        doneWhen: ["a coluna não existe"],
        verify: ["bun run build"],
    },
]

function planned(root, extra = {}) {
    newPlan({ root, slug: "anular", title: "Anular vendas", date: "2026-12-16" })
    return setPlan({ root, slug: "anular", input: { phases: structuredClone(PHASES), ideas: [{ title: "Nota de crédito", why: "+ histórico" }], deadlines: [{ title: "Demo", due: "2026-12-22", phases: ["F2"] }], ...extra } }).plan
}

test("check: vertical phases, dependencies, expand/contract, migrations, done with open tasks", () => {
    const has = (list, text) => assert.ok(list.some((line) => line.includes(text)), `${text}\n${list.join("\n")}`)
    assert.deepEqual(checkPlan({ phases: structuredClone(PHASES) }).problems, [])
    const bad = structuredClone(PHASES)
    bad[1].layers = { ui: [{ task: "só UI" }] }
    bad[1].dependsOn = ["F9"]
    bad[2].dependsOn = []
    bad[2].layers.db.push({ task: "x", kind: "grow" }, { task: "y", kind: "expand", migration: "7" })
    bad.push({ id: "F4", title: "t", goal: "g", doneWhen: ["d"], status: "done", layers: { db: [{ task: "a", kind: "expand", target: "t.a" }, { task: "b", kind: "contract", target: "t.a" }], ui: [{ task: "c" }] } })
    const { problems, warnings } = checkPlan({ phases: bad }, { hasTests: false, usedMigrations: new Set([8]) })
    has(problems, "F2 touches only ui")
    has(problems, "F2 depends on F9")
    has(problems, "kind must be expand, migrate, contract")
    has(problems, "migration 7 is also used by F1 db:1")
    has(problems, "migration 008 already exists in the project")
    has(problems, "F4 is done with tasks not done")
    has(problems, "F4 db:2: contract of t.a in the same phase")
    has(warnings, "F4 does not say how it is verified")
    const cycle = structuredClone(PHASES)
    cycle[0].dependsOn = ["F3"]
    has(checkPlan({ phases: cycle }).problems, "cycle")
    const early = structuredClone(PHASES)
    early.push({ id: "F4", title: "t", goal: "g", doneWhen: ["d"], verify: ["v"], onlyLayerBecause: "limpeza", layers: { db: [{ task: "drop", kind: "contract", target: "vendas.anulada_por" }] } })
    has(checkPlan({ phases: early }).problems, "F4 db:1: contract of vendas.anulada_por must come after F1")
    const tests = structuredClone(PHASES)
    tests[0].layers.tests = [{ task: "teste" }]
    has(checkPlan({ phases: tests }, { hasTests: false, usedMigrations: new Set() }).warnings, "the project has no tests")
})

test("set refuses a plan with problems; move, next and done follow the dependencies and tasks", () => {
    const root = project()
    newPlan({ root, slug: "x", title: "X" })
    assert.throws(() => setPlan({ root, slug: "x", input: { phases: [{ id: "F1", title: "t", goal: "g", doneWhen: ["d"], layers: { ui: [{ task: "u" }] } }] } }), /Plan not saved[\s\S]*touches only ui/)
    planned(root)
    assert.deepEqual(nextPhases(readPlan(root, "anular")).map((phase) => phase.id), ["F1"])
    assert.throws(() => movePhase({ root, slug: "anular", id: "F2", status: "doing" }), /depends on F1, not done/)
    assert.throws(() => movePhase({ root, slug: "anular", id: "F1", status: "done" }), /tasks not done: db:1, api:1, ui:1/)
    movePhase({ root, slug: "anular", id: "F1", status: "done", task: "db:1" })
    assert.equal(readPlan(root, "anular").phases[0].status, "doing", "a task moving starts the phase")
    for (const task of ["api:1", "ui:1"]) movePhase({ root, slug: "anular", id: "F1", status: "done", task })
    movePhase({ root, slug: "anular", id: "F1", status: "done" })
    assert.deepEqual(nextPhases(readPlan(root, "anular")).map((phase) => phase.id), ["F2"])
    assert.throws(() => movePhase({ root, slug: "anular", id: "F1", status: "done", task: "ui:9" }), /no task ui:9/)
})

test("status, md and list show the phase × layer matrix", () => {
    const root = project()
    planned(root)
    const status = main(["status", "anular"], root).text
    assert.match(status, /\| Fase \| Estado \| BD \| Lógica \| API \| UI \| Permissões \|/)
    assert.match(status, /\| F1 Coluna e botão escondido \| todo \| 0\/1 \| · \| 0\/1 \| 0\/1 \| · \|/)
    assert.match(status, /Ordem: F1 → F2\(F1\) → F3\(F2\)/)
    assert.match(status, /A seguir: F1 Coluna/)
    main(["md", "anular"], root)
    const md = readFileSync(join(root, "docs", "slices", "2026-12-16-anular.md"), "utf8")
    assert.match(md, /^# Anular vendas/)
    assert.match(md, /## F3 — Remover motivo_texto \(todo\)[\s\S]*Só uma camada porque: limpeza/)
    assert.match(md, /- \[ \] migração 007: vendas\.anulada_por \(nullable\) \(expand\)/)
    assert.match(main(["list"], root).text, /anular\topen\t0\/3 fases\tAnular vendas/)
})

test("--from-refine takes the goal, decisions, pieces and ideas of a refine session", () => {
    const root = project()
    mkdirSync(join(root, "docs", "refine"), { recursive: true })
    mkdirSync(join(root, "docs", "decisions"), { recursive: true })
    writeFileSync(join(root, "docs", "refine", "2026-12-16-anular.json"), JSON.stringify({ idea: "Operador anula no dia", rounds: [{ pieces: [{ name: "vendas.anulada_por", state: "new", want: "quem" }], alternatives: [{ title: "Nota de crédito", pros: "histórico", cons: "dois docs" }], neighbours: [{ item: "caixa", why: "total do dia" }] }] }))
    writeFileSync(join(root, "docs", "decisions", "register.json"), JSON.stringify({ decisions: [{ id: "D-1", statement: "Operador anula no dia.", status: "active", source: "docs/refine/2026-12-16-anular.json#P1.1" }, { id: "D-0", statement: "velha", status: "superseded", source: "docs/refine/2026-12-16-anular.json#P1.1" }] }))
    const { plan } = newPlan({ root, slug: "anular", title: "Anular", fromRefineSlug: "anular" })
    assert.equal(plan.goal, "Operador anula no dia")
    assert.equal(plan.source.refine, "docs/refine/2026-12-16-anular.json")
    assert.deepEqual(plan.decisions, [{ id: "D-1", statement: "Operador anula no dia." }])
    assert.deepEqual(plan.pieces, [{ name: "vendas.anulada_por", state: "new", want: "quem" }])
    assert.deepEqual(plan.ideas.map((idea) => idea.title), ["Nota de crédito", "caixa"])
    assert.throws(() => newPlan({ root, slug: "y", title: "Y", fromRefineSlug: "nada" }), /no docs\/refine/)
    assert.throws(() => newPlan({ root, slug: "z", title: "Z", fromPlanSlug: "nada" }), /no docs\/mocks\/nada\.plan\.json/)
})

test("trello-plan: the default lists, labels by layer, a card per phase with a checklist per layer, list 4 until ready", () => {
    const plan = planned(project())
    const board = desiredBoard(plan, "phases")
    assert.deepEqual(board.lists, ["Info", "Ideias", "Deadlines", "Fases", "Todo", "Doing", "Review", "Done"])
    assert.deepEqual(board.labels.map((label) => label.name), ["BD", "Lógica", "API", "UI", "Permissões"])
    const card = (key) => board.cards.find((item) => item.key === key)
    assert.equal(card("phase:F1").list, "Todo")
    assert.equal(card("phase:F2").list, "Fases", "waits in list 4 until F1 is done")
    assert.deepEqual(card("phase:F2").labels, ["Lógica", "API", "UI", "Permissões"])
    assert.deepEqual(card("phase:F2").checklists.map((list) => list.name), ["Lógica", "API", "UI", "Permissões"])
    assert.equal(card("phase:F2").due, "2026-12-20T12:00:00.000Z")
    assert.match(card("phase:F2").desc, /\*\*Feito quando\*\*\n- o operador anula/)
    assert.equal(card("idea:1").list, "Ideias")
    assert.equal(card("deadline:2026-12-22:demo").due, "2026-12-22T12:00:00.000Z")
    assert.equal(card("info").name, "Anular vendas")
    const platforms = desiredBoard({ ...plan, platforms: ["Web", "Mobile"], phases: plan.phases.map((phase) => ({ ...phase, platform: "Web" })) }, "platforms")
    assert.equal(platforms.lists[3], "Plataformas")
    assert.deepEqual(platforms.cards.find((item) => item.key === "platform:web").checklists[0].items.map((item) => item.text), ["F1 Coluna e botão escondido", "F2 Operador anula no dia", "F3 Remover motivo_texto"])
    assert.match(platforms.cards.find((item) => item.key === "phase:F1").name, /\[Web\]$/)
})

test("trello: reuse lists by name, ids applied, a second plan only moves and checks, read back the board", () => {
    const root = project()
    planned(root)
    assert.throws(() => main(["trello-plan", "anular"], root), /Choose list 4 first/)
    setMode(root, "phases")
    const first = trelloOps({ plan: readPlan(root, "anular"), board: { id: "B", lists: [{ id: "L-todo", name: "todo" }, { id: "L-x", name: "Outra" }], labels: [{ id: "G-ui", name: "ui" }] } })
    assert.ok(!first.ops.some((op) => op.op === "board.create"), "an existing board is used")
    assert.ok(!first.ops.some((op) => op.op === "list.create" && op.name === "Todo"), "Todo exists (case does not matter)")
    assert.equal(first.ops.filter((op) => op.op === "list.create").length, 7)
    assert.ok(!first.ops.some((op) => op.op === "label.create" && op.name === "UI"))
    assert.equal(first.ops.find((op) => op.ref === "card:phase:F1").list, "L-todo")
    assert.match(main(["trello-plan", "anular"], root).text, /Quadro novo: «Anular vendas»[\s\S]*Listas a criar: Info, Ideias, Deadlines, Fases, Todo, Doing, Review, Done[\s\S]*\+ cartão em Fases: F2 · Operador anula no dia \(prazo 2026-12-20\)/)

    // The agent ran the ops through the connector and got ids back.
    const ops = trelloOps({ plan: readPlan(root, "anular") }).ops
    const refs = Object.fromEntries(ops.filter((op) => op.ref && op.ref !== "board").map((op, index) => [op.ref, `id-${index}`]))
    writeFileSync(join(root, "ids.json"), JSON.stringify({ board: { id: "B1", url: "https://trello.com/b/x" }, refs }))
    assert.match(main(["trello-apply", "anular", "--ids", "ids.json"], root).text, /8 lists, 5 labels, 6 cards/)
    assert.equal(main(["trello-plan", "anular"], root).text, "O quadro já está igual ao plano.")

    for (const task of ["db:1", "api:1", "ui:1"]) movePhase({ root, slug: "anular", id: "F1", status: "done", task })
    movePhase({ root, slug: "anular", id: "F1", status: "done" })
    const second = trelloOps({ plan: readPlan(root, "anular"), stored: readTrello(root).plans.anular })
    assert.deepEqual(second.ops.filter((op) => op.op === "card.move").map((op) => `${op.key}:${op.from}>${op.listName}`), ["phase:F1:Todo>Done", "phase:F2:Fases>Todo"])
    assert.equal(second.ops.filter((op) => op.op === "checklist.item.update" && op.checked).length, 3)
    assert.ok(!second.ops.some((op) => op.op.endsWith("create")), "nothing is created twice")

    const stored = readTrello(root).plans.anular
    const f2 = stored.cards["phase:F2"]
    writeFileSync(join(root, "cards.json"), JSON.stringify({ cards: [{ id: f2.id, list: "Doing", checkItems: [{ id: f2.checklists["Lógica"].items[0].id, state: "complete" }] }] }))
    assert.match(main(["trello-read", "anular", "--file", "cards.json"], root).text, /F2: plano todo, quadro doing \(lista Doing\)\nF2 logic:1: plano todo, quadro done\nDiferenças por decidir/)
    assert.equal(readPlan(root, "anular").phases[1].status, "todo", "nothing changes without --take")
    main(["trello-read", "anular", "--file", "cards.json", "--take", "trello"], root)
    const f2now = readPlan(root, "anular").phases[1]
    assert.equal(f2now.status, "doing")
    assert.equal(f2now.layers.logic[0].status, "done")

    const smaller = readPlan(root, "anular")
    smaller.phases = smaller.phases.slice(0, 2)
    const gone = trelloOps({ plan: smaller, stored: readTrello(root).plans.anular })
    assert.deepEqual(gone.gone.map((item) => item.key), ["phase:F3"])
    assert.ok(!gone.ops.some((op) => op.op.includes("archive")), "archiving is never an op by itself")
})

test("cli: usage and mode", () => {
    const root = project()
    assert.throws(() => main(["bogus"], root), /Usage: slice\.mjs/)
    assert.match(main(["mode"], root).text, /not chosen yet/)
    assert.equal(main(["mode", "platforms"], root).text, "List 4: Plataformas")
    assert.throws(() => main(["mode", "x"], root), /phases or platforms/)
})

test("phases of a blueprint name its pieces", () => {
    const root = project()
    mkdirSync(join(root, "docs", "mocks"), { recursive: true })
    writeFileSync(join(root, "docs", "mocks", "vendas.plan.json"), JSON.stringify({ title: "Vendas", summary: "Anular no dia" }))
    const { plan } = newPlan({ root, slug: "vendas", title: "Vendas", fromPlanSlug: "vendas" })
    assert.equal(plan.goal, "Anular no dia")
    const { warnings } = setPlan({ root, slug: "vendas", input: { phases: [{ ...PHASES[0], items: ["column:vendas.anulada_por"] }, PHASES[1]] } })
    assert.ok(!warnings.some((line) => line.startsWith("F1 names no piece")))
    assert.ok(warnings.some((line) => line.startsWith("F2 names no piece")))
    assert.throws(() => setPlan({ root, slug: "vendas", input: { phases: [{ ...PHASES[0], items: "vendas" }] } }), /items is a list/)
})

test("a project from before the rename keeps docs/fases/ and docs/lapidar/", () => {
    const root = project()
    planned(root)
    renameSync(join(root, "docs", "slices"), join(root, "docs", "fases"))
    assert.match(main(["status", "anular"], root).text, /0\/3 fases feitas/)
    movePhase({ root, slug: "anular", id: "F1", status: "done", task: "db:1" })
    assert.ok(!existsSync(join(root, "docs", "slices")))
    mkdirSync(join(root, "docs", "lapidar"), { recursive: true })
    writeFileSync(join(root, "docs", "lapidar", "2026-12-16-velha.json"), JSON.stringify({ idea: "ideia", rounds: [] }))
    assert.equal(main(["new", "velha", "--title", "V", "--from-lapidar", "velha"], root).code, 0)
    assert.equal(readPlan(root, "velha").source.refine, "docs/lapidar/2026-12-16-velha.json")
})
