#!/usr/bin/env node
// slice: cut a task into vertical, incremental phases (database, logic, API, UI together, the app
// working after each one), keep each phase's state, and prepare the Trello board. Runs in the
// project folder (process.cwd()) and touches only docs/slices/. It never talks to Trello: it says
// what to create or change, and the agent does it through the session's Trello connector.
//
//   node slice.mjs new <slug> --title "..." [--goal "..."] [--from-refine <slug>] [--from-plan <slug>]
//   node slice.mjs set <slug> --file <plan.json>
//   node slice.mjs check [<slug>]
//   node slice.mjs status <slug>
//   node slice.mjs move <slug> <F2> <todo|doing|review|done> [--task <layer>:<n>]
//   node slice.mjs next <slug>
//   node slice.mjs md <slug>
//   node slice.mjs list
//   node slice.mjs mode [phases|platforms]
//   node slice.mjs trello-plan <slug> [--board <board.json>] [--json] [--out <file>]
//   node slice.mjs trello-apply <slug> --ids <ids.json>
//   node slice.mjs trello-read <slug> --file <cards.json> [--take trello|local]
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const LAYERS = ["db", "logic", "api", "ui", "permissions", "i18n", "tests", "docs"]
export const STATUSES = ["todo", "doing", "review", "done"]
export const DB_KINDS = ["expand", "migrate", "contract"]
const LAYER_LABEL = { db: "BD", logic: "Lógica", api: "API", ui: "UI", permissions: "Permissões", i18n: "i18n", tests: "Testes", docs: "Docs" }
const LABEL_COLOR = { db: "purple", logic: "blue", api: "sky", ui: "green", permissions: "red", i18n: "yellow", tests: "orange", docs: "black" }
export const DEFAULT_LISTS = ["Info", "Ideias", "Deadlines", "Fases", "Todo", "Doing", "Review", "Done"]
const STATUS_LIST = { todo: "Todo", doing: "Doing", review: "Review", done: "Done" }
const SLUG = /^[a-z0-9][a-z0-9-]*$/

const today = () => new Date().toISOString().slice(0, 10)
const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback)
function writeJson(path, value) {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, JSON.stringify(value, null, 4) + "\n")
}
const fold = (text) => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
const hash = (value) => createHash("sha1").update(JSON.stringify(value)).digest("hex").slice(0, 12)

/** docs/slices/, or docs/fases/ in a project that only has that one (the plugin's old name). */
function plansDir(root) {
    const current = join(root, "docs", "slices")
    const legacy = join(root, "docs", "fases")
    return existsSync(current) || !existsSync(legacy) ? current : legacy
}

export const paths = (root) => ({ dir: plansDir(root), trello: join(plansDir(root), "trello.json") })

// ---- plans ----------------------------------------------------------------------------------

export function planFile(root, slug) {
    const dir = paths(root).dir
    const files = existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith(`-${slug}.json`)).sort() : []
    if (!files.length) throw new Error(`No plan "${slug}" in docs/slices/`)
    return join(dir, files.at(-1))
}
export const readPlan = (root, slug) => JSON.parse(readFileSync(planFile(root, slug), "utf8"))
const savePlan = (root, plan) => writeJson(planFile(root, plan.slug), plan)

/** Reads a closed (or open) refine session of the refine plugin: goal, ideas, decisions, pieces. */
export function fromRefine(root, slug) {
    const folder = ["refine", "lapidar"].find((name) => existsSync(join(root, "docs", name)) && readdirSync(join(root, "docs", name)).some((file) => file.endsWith(`-${slug}.json`)))
    if (!folder) throw new Error(`--from-refine: no docs/refine/*-${slug}.json`)
    const dir = join(root, "docs", folder)
    const file = readdirSync(dir).filter((name) => name.endsWith(`-${slug}.json`)).sort().at(-1)
    const session = readJson(join(dir, file), {})
    const register = readJson(join(root, "docs", "decisions", "register.json"), { decisions: [] })
    const pieces = new Map()
    for (const round of session.rounds ?? []) for (const piece of round.pieces ?? []) pieces.set(piece.name, piece)
    return {
        goal: session.idea ?? "",
        source: { refine: `docs/${folder}/${file}` },
        decisions: register.decisions.filter((item) => item.status === "active" && item.source?.startsWith(`docs/${folder}/${file}#`)).map((item) => ({ id: item.id, statement: item.statement })),
        pieces: [...pieces.values()].map(({ name, state, want, source }) => ({ name, state, ...(want ? { want } : {}), ...(source ? { source } : {}) })),
        ideas: (session.rounds ?? []).flatMap((round) => [
            ...(round.alternatives ?? []).map((item) => ({ title: item.title, why: [item.pros && `+ ${item.pros}`, item.cons && `− ${item.cons}`].filter(Boolean).join("; ") })),
            ...(round.neighbours ?? []).map((item) => ({ title: item.item, why: item.why })),
        ]),
    }
}

export function newPlan({ root, slug, title, goal = "", fromRefineSlug, fromPlanSlug, date = today() }) {
    if (!SLUG.test(slug ?? "")) throw new Error(`Invalid slug "${slug}": use lowercase letters, digits and dashes`)
    if (!title) throw new Error("new needs --title")
    const dir = paths(root).dir
    if (existsSync(dir) && readdirSync(dir).some((file) => file.endsWith(`-${slug}.json`))) throw new Error(`Plan "${slug}" already exists`)
    const plan = { title, slug, date, goal, status: "open", source: {}, decisions: [], pieces: [], ideas: [], deadlines: [], phases: [] }
    if (fromRefineSlug) {
        const refine = fromRefine(root, fromRefineSlug)
        Object.assign(plan, { goal: goal || refine.goal, decisions: refine.decisions, pieces: refine.pieces, ideas: refine.ideas })
        plan.source.refine = refine.source.refine
    }
    if (fromPlanSlug) {
        const path = `docs/mocks/${fromPlanSlug}.plan.json`
        if (!existsSync(join(root, path))) throw new Error(`--from-plan: no ${path}`)
        plan.source.blueprint = path
        plan.goal ||= readJson(join(root, path), {}).summary ?? ""
    }
    const file = join(dir, `${date}-${slug}.json`)
    writeJson(file, plan)
    return { file, plan }
}

/** The project's facts the rules need: tests or not, migration numbers already used. */
export function projectFacts(root) {
    const profile = readJson(join(root, "docs", "mocks", "project.json"), null)
    const scripts = readJson(join(root, "package.json"), {}).scripts ?? {}
    const hasTests = Boolean(scripts.test) || (profile?.checks ?? []).some((command) => /\btest\b/.test(command))
    const migrationDir = profile?.migrations?.dir
    const usedMigrations = migrationDir && existsSync(join(root, migrationDir))
        ? readdirSync(join(root, migrationDir)).map((name) => name.match(/^(\d+)/)?.[1]).filter(Boolean)
        : []
    return { profile, hasTests, usedMigrations: new Set(usedMigrations.map(Number)), checks: profile?.checks ?? [] }
}

// ---- check ----------------------------------------------------------------------------------

const tasksOf = (phase) => Object.entries(phase.layers ?? {}).flatMap(([layer, tasks]) => (tasks ?? []).map((task, index) => ({ layer, index, task })))

/** Transitive dependencies of each phase; null when there is a cycle. */
function ancestors(phases) {
    const byId = new Map(phases.map((phase) => [phase.id, phase]))
    const memo = new Map()
    const visiting = new Set()
    const walk = (id) => {
        if (memo.has(id)) return memo.get(id)
        if (visiting.has(id)) return null
        visiting.add(id)
        const out = new Set()
        for (const dep of byId.get(id)?.dependsOn ?? []) {
            if (!byId.has(dep)) continue
            const above = walk(dep)
            if (!above) return null
            out.add(dep)
            for (const item of above) out.add(item)
        }
        visiting.delete(id)
        memo.set(id, out)
        return out
    }
    for (const phase of phases) if (!walk(phase.id)) return null
    return memo
}

export function checkPlan(plan, facts = { hasTests: true, usedMigrations: new Set() }) {
    const problems = []
    const warnings = []
    const phases = plan.phases ?? []
    const ids = new Set()
    for (const phase of phases) {
        if (!/^F\d+$/.test(phase.id ?? "")) problems.push(`phase id "${phase.id}" must be F<n>`)
        if (ids.has(phase.id)) problems.push(`duplicate phase ${phase.id}`)
        ids.add(phase.id)
    }
    if (plan.mode === "platforms" && !(plan.platforms ?? []).length) problems.push("mode platforms needs a platforms list")
    const migrations = new Map()
    for (const phase of phases) {
        const at = phase.id
        if (!phase.title) problems.push(`${at} has no title`)
        if (!phase.goal) problems.push(`${at} has no goal (what is seen or done in the app after it)`)
        if (!(phase.doneWhen ?? []).length) problems.push(`${at} has no doneWhen`)
        if (!(phase.verify ?? []).length) warnings.push(`${at} does not say how it is verified`)
        if (!STATUSES.includes(phase.status ?? "todo")) problems.push(`${at}: status "${phase.status}" (${STATUSES.join(", ")})`)
        for (const dep of phase.dependsOn ?? []) if (!ids.has(dep)) problems.push(`${at} depends on ${dep}, which is not a phase`)
        if (plan.mode === "platforms" && phase.platform && !(plan.platforms ?? []).includes(phase.platform)) problems.push(`${at}: platform "${phase.platform}" is not in platforms`)
        // The blueprint pieces it builds: atelier's `plan phases` checks them against the blueprint.
        if (phase.items !== undefined && !(Array.isArray(phase.items) && phase.items.every((id) => typeof id === "string" && id.includes(":")))) problems.push(`${at}: items is a list of blueprint ids ("table:coupons")`)
        else if (plan.source?.blueprint && !phase.items?.length) warnings.push(`${at} names no piece of the blueprint (items): the atelier cannot build it on its own`)
        const layers = Object.keys(phase.layers ?? {}).filter((layer) => (phase.layers[layer] ?? []).length)
        for (const layer of Object.keys(phase.layers ?? {})) if (!LAYERS.includes(layer)) problems.push(`${at}: unknown layer "${layer}" (${LAYERS.join(", ")})`)
        if (!layers.length) problems.push(`${at} has no tasks`)
        const product = layers.filter((layer) => !["docs", "i18n", "tests"].includes(layer))
        if (product.length === 1 && !phase.onlyLayerBecause) problems.push(`${at} touches only ${product[0]}: a phase is vertical; say why in onlyLayerBecause, or join it to another phase`)
        if (layers.includes("tests") && !facts.hasTests) warnings.push(`${at} has tests, but the project has no tests: the check is typecheck and build`)
        for (const { layer, index, task } of tasksOf(phase)) {
            const where = `${at} ${layer}:${index + 1}`
            if (!task.task) problems.push(`${where} has no task text`)
            if (!STATUSES.includes(task.status ?? "todo")) problems.push(`${where}: status "${task.status}"`)
            if (layer === "db" && !DB_KINDS.includes(task.kind)) problems.push(`${where}: kind must be ${DB_KINDS.join(", ")}`)
            if (task.migration !== undefined) {
                const number = Number(task.migration)
                if (migrations.has(number)) problems.push(`${where}: migration ${task.migration} is also used by ${migrations.get(number)}`)
                else migrations.set(number, where)
                if (facts.usedMigrations?.has(number)) problems.push(`${where}: migration ${task.migration} already exists in the project`)
            }
        }
        if ((phase.status ?? "todo") === "done" && tasksOf(phase).some(({ task }) => (task.status ?? "todo") !== "done")) problems.push(`${at} is done with tasks not done`)
    }
    const above = ancestors(phases)
    if (!above) problems.push("the phases depend on each other in a cycle")
    else {
        // expand/contract: a contract comes in a later phase that depends on the expand of the same target.
        const expands = []
        for (const phase of phases) for (const { task } of tasksOf(phase).filter((item) => item.layer === "db")) if (task.target && task.kind !== "contract") expands.push({ phase: phase.id, target: task.target })
        for (const phase of phases) {
            for (const { index, task } of tasksOf(phase).filter((item) => item.layer === "db" && item.task.kind === "contract")) {
                const where = `${phase.id} db:${index + 1}`
                if (!task.target) {
                    warnings.push(`${where} is a contract without target: name what it removes`)
                    continue
                }
                for (const item of expands.filter((entry) => entry.target === task.target)) {
                    if (item.phase === phase.id) problems.push(`${where}: contract of ${task.target} in the same phase as its expand/migrate`)
                    else if (!above.get(phase.id).has(item.phase)) problems.push(`${where}: contract of ${task.target} must come after ${item.phase} (dependsOn)`)
                }
            }
        }
    }
    return { problems: [...new Set(problems)], warnings: [...new Set(warnings)] }
}

export function setPlan({ root, slug, input }) {
    const plan = readPlan(root, slug)
    const next = { ...plan }
    for (const key of ["goal", "mode", "platforms", "ideas", "deadlines", "phases"]) if (input[key] !== undefined) next[key] = input[key]
    next.phases = (next.phases ?? []).map((phase) => ({ status: "todo", dependsOn: [], ...phase }))
    const { problems, warnings } = checkPlan(next, projectFacts(root))
    if (problems.length) throw new Error(`Plan not saved:\n${problems.map((line) => `- ${line}`).join("\n")}`)
    savePlan(root, next)
    return { plan: next, warnings }
}

// ---- state ----------------------------------------------------------------------------------

const ready = (plan, phase) => (phase.dependsOn ?? []).every((id) => plan.phases.find((item) => item.id === id)?.status === "done")

export function nextPhases(plan) {
    return plan.phases.filter((phase) => (phase.status ?? "todo") === "todo" && ready(plan, phase))
}

export function movePhase({ root, slug, id, status, task }) {
    if (!STATUSES.includes(status)) throw new Error(`status must be ${STATUSES.join(", ")}`)
    const plan = readPlan(root, slug)
    const phase = plan.phases.find((item) => item.id === id)
    if (!phase) throw new Error(`No phase ${id}`)
    if (task) {
        const [layer, n] = task.split(":")
        const item = phase.layers?.[layer]?.[Number(n) - 1]
        if (!item) throw new Error(`${id} has no task ${task}`)
        item.status = status
        if (status !== "todo" && phase.status === "todo") phase.status = "doing"
    } else {
        if (status !== "todo" && !ready(plan, phase)) throw new Error(`${id} depends on ${phase.dependsOn.filter((dep) => plan.phases.find((item) => item.id === dep)?.status !== "done").join(", ")}, not done`)
        if (status === "done") {
            const open = tasksOf(phase).filter(({ task: item }) => (item.status ?? "todo") !== "done")
            if (open.length) throw new Error(`${id} has tasks not done: ${open.map(({ layer, index }) => `${layer}:${index + 1}`).join(", ")}`)
        }
        phase.status = status
    }
    if (plan.phases.every((item) => item.status === "done")) plan.status = "closed"
    else plan.status = "open"
    savePlan(root, plan)
    return phase
}

/** Phase × layer: done/total per cell, and the phase status. */
export function matrix(plan) {
    const layers = LAYERS.filter((layer) => plan.phases.some((phase) => (phase.layers?.[layer] ?? []).length))
    const rows = plan.phases.map((phase) => ({
        id: phase.id,
        title: phase.title,
        status: phase.status ?? "todo",
        cells: Object.fromEntries(layers.map((layer) => {
            const tasks = phase.layers?.[layer] ?? []
            return [layer, tasks.length ? `${tasks.filter((task) => task.status === "done").length}/${tasks.length}` : ""]
        })),
    }))
    return { layers, rows }
}

export function statusText(plan) {
    const { layers, rows } = matrix(plan)
    const done = plan.phases.filter((phase) => phase.status === "done").length
    const lines = [`${plan.title} (${plan.slug}): ${done}/${plan.phases.length} fases feitas`]
    lines.push(`| Fase | Estado | ${layers.map((layer) => LAYER_LABEL[layer]).join(" | ")} |`)
    lines.push(`|---|---|${layers.map(() => "---").join("|")}|`)
    for (const row of rows) lines.push(`| ${row.id} ${row.title} | ${row.status} | ${layers.map((layer) => row.cells[layer] || "·").join(" | ")} |`)
    const order = plan.phases.map((phase) => `${phase.id}${phase.dependsOn?.length ? `(${phase.dependsOn.join(",")})` : ""}`).join(" → ")
    if (order) lines.push(`Ordem: ${order}`)
    const next = nextPhases(plan)
    lines.push(next.length ? `A seguir: ${next.map((phase) => `${phase.id} ${phase.title}`).join("; ")}` : "A seguir: nada pronto a começar")
    return lines.join("\n")
}

export function planMd(plan) {
    const lines = [`# ${plan.title}`, "", `> Plano em fases verticais${plan.goal ? `: ${plan.goal}` : ""}. Gerado por \`slice.mjs md\` a partir do JSON; não editar à mão.`, "", `Updated: ${today()}`, ""]
    if (plan.source?.refine || plan.source?.blueprint) lines.push(`Origem: ${[plan.source.refine, plan.source.blueprint].filter(Boolean).map((path) => `\`${path}\``).join(", ")}`, "")
    lines.push("## Matriz", "", ...statusText(plan).split("\n").slice(1), "")
    for (const phase of plan.phases) {
        lines.push(`## ${phase.id} — ${phase.title} (${phase.status ?? "todo"})`, "", phase.goal ?? "", "")
        if (phase.dependsOn?.length) lines.push(`Depende de: ${phase.dependsOn.join(", ")}`, "")
        for (const [layer, tasks] of Object.entries(phase.layers ?? {})) {
            if (!tasks?.length) continue
            lines.push(`**${LAYER_LABEL[layer] ?? layer}**`, "", ...tasks.map((task) => `- [${task.status === "done" ? "x" : " "}] ${task.task}${task.kind ? ` (${task.kind})` : ""}`), "")
        }
        if (phase.items?.length) lines.push(`Peças da planta: ${phase.items.map((id) => `\`${id}\``).join(", ")}`, "")
        if (phase.doneWhen?.length) lines.push("Feito quando:", "", ...phase.doneWhen.map((item) => `- ${item}`), "")
        if (phase.verify?.length) lines.push("Verificar:", "", ...phase.verify.map((item) => `- ${item}`), "")
        const extra = [phase.risk && `Risco: ${phase.risk}`, phase.rollback && `Desfazer: ${phase.rollback}`, phase.flag && `Flag: ${phase.flag}`, phase.due && `Prazo: ${phase.due}`, phase.onlyLayerBecause && `Só uma camada porque: ${phase.onlyLayerBecause}`].filter(Boolean)
        if (extra.length) lines.push(...extra.map((item) => `- ${item}`), "")
    }
    return lines.join("\n")
}

export function listPlans(root) {
    const dir = paths(root).dir
    if (!existsSync(dir)) return []
    return readdirSync(dir).filter((file) => /^\d{4}-\d{2}-\d{2}-.+\.json$/.test(file)).sort().map((file) => {
        const plan = readJson(join(dir, file), {})
        return { slug: plan.slug, title: plan.title, status: plan.status, phases: plan.phases?.length ?? 0, done: plan.phases?.filter((phase) => phase.status === "done").length ?? 0 }
    })
}

// ---- trello ---------------------------------------------------------------------------------

export const readTrello = (root) => readJson(paths(root).trello, { mode: null, plans: {} })

/** The project's choice for list 4: phases (one app) or platforms (several apps). */
export function setMode(root, mode) {
    if (!["phases", "platforms"].includes(mode)) throw new Error("mode must be phases or platforms")
    const trello = readTrello(root)
    trello.mode = mode
    writeJson(paths(root).trello, trello)
    return trello
}

const phaseDesc = (phase) => [
    phase.goal,
    phase.doneWhen?.length ? `\n**Feito quando**\n${phase.doneWhen.map((item) => `- ${item}`).join("\n")}` : "",
    phase.verify?.length ? `\n**Verificar**\n${phase.verify.map((item) => `- ${item}`).join("\n")}` : "",
    phase.dependsOn?.length ? `\nDepende de: ${phase.dependsOn.join(", ")}` : "",
    phase.risk ? `Risco: ${phase.risk}` : "",
    phase.rollback ? `Desfazer: ${phase.rollback}` : "",
    phase.flag ? `Flag: ${phase.flag}` : "",
].filter(Boolean).join("\n")
const dueIso = (date) => (date ? `${date}T12:00:00.000Z` : undefined)

/** Where a phase card belongs: list 4 until its dependencies are done, then its status's list. */
function phaseList(plan, phase, list4) {
    const status = phase.status ?? "todo"
    if (status === "todo" && !ready(plan, phase)) return list4
    return STATUS_LIST[status]
}

/** The board as it should be: lists, labels, cards (with their list, labels and checklists). */
export function desiredBoard(plan, mode = "phases") {
    const list4 = mode === "platforms" ? "Plataformas" : "Fases"
    const lists = DEFAULT_LISTS.map((name) => (name === "Fases" ? list4 : name))
    const usedLayers = LAYERS.filter((layer) => plan.phases.some((phase) => (phase.layers?.[layer] ?? []).length))
    const labels = usedLayers.map((layer) => ({ name: LAYER_LABEL[layer], color: LABEL_COLOR[layer] }))
    const cards = []
    cards.push({
        key: "info",
        list: "Info",
        name: plan.title,
        desc: [plan.goal, (plan.source?.refine ?? plan.source?.lapidar) && `Refine: ${plan.source.refine ?? plan.source.lapidar}`, plan.source?.blueprint && `Planta: ${plan.source.blueprint}`, plan.decisions?.length ? `\n**Decisões**\n${plan.decisions.map((item) => `- ${item.id}: ${item.statement}`).join("\n")}` : "", `\nPlano: docs/slices/${plan.date}-${plan.slug}.json`].filter(Boolean).join("\n"),
    })
    for (const [index, idea] of (plan.ideas ?? []).entries()) cards.push({ key: `idea:${index + 1}`, list: "Ideias", name: idea.title, desc: idea.why ?? "" })
    for (const deadline of plan.deadlines ?? []) cards.push({ key: `deadline:${deadline.due}:${fold(deadline.title)}`, list: "Deadlines", name: deadline.title, desc: deadline.phases?.length ? `Fases: ${deadline.phases.join(", ")}` : "", due: dueIso(deadline.due) })
    if (mode === "platforms") {
        for (const platform of plan.platforms ?? []) {
            const phases = plan.phases.filter((phase) => phase.platform === platform)
            cards.push({ key: `platform:${fold(platform)}`, list: list4, name: platform, desc: "", checklists: [{ name: "Fases", items: phases.map((phase) => ({ text: `${phase.id} ${phase.title}`, checked: phase.status === "done" })) }] })
        }
    }
    for (const phase of plan.phases) {
        cards.push({
            key: `phase:${phase.id}`,
            list: phaseList(plan, phase, list4),
            name: `${phase.id} · ${phase.title}${mode === "platforms" && phase.platform ? ` [${phase.platform}]` : ""}`,
            desc: phaseDesc(phase),
            due: dueIso(phase.due),
            labels: usedLayers.filter((layer) => (phase.layers?.[layer] ?? []).length).map((layer) => LAYER_LABEL[layer]),
            checklists: Object.entries(phase.layers ?? {}).filter(([, tasks]) => tasks?.length).map(([layer, tasks]) => ({ name: LAYER_LABEL[layer] ?? layer, items: tasks.map((task) => ({ text: task.task, checked: task.status === "done" })) })),
        })
    }
    return { mode, lists, labels, cards }
}

/**
 * The operations that bring the board to the plan, given what was stored before (trello.json) and
 * optionally the board as read now (--board: { lists: [{id,name}], labels: [{id,name}] }).
 * Lists and labels are reused by name; nothing is ever deleted. Refs: "list:<name>", "label:<name>",
 * "card:<key>", "checklist:<key>/<name>", "item:<key>/<name>/<n>".
 */
export function trelloOps({ plan, stored = {}, board = null, mode = "phases" }) {
    const want = desiredBoard(plan, mode)
    const lists = { ...(stored.lists ?? {}) }
    const labels = { ...(stored.labels ?? {}) }
    for (const item of board?.lists ?? []) for (const name of want.lists) if (fold(item.name) === fold(name) && !lists[name]) lists[name] = item.id
    for (const item of board?.labels ?? []) for (const label of want.labels) if (fold(item.name) === fold(label.name) && !labels[label.name]) labels[label.name] = item.id
    const ops = []
    if (!stored.board?.id && !board?.id) ops.push({ op: "board.create", name: plan.title, ref: "board" })
    for (const [index, name] of want.lists.entries()) if (!lists[name]) ops.push({ op: "list.create", name, pos: index + 1, ref: `list:${name}` })
    for (const label of want.labels) if (!labels[label.name]) ops.push({ op: "label.create", name: label.name, color: label.color, ref: `label:${label.name}` })
    const cards = stored.cards ?? {}
    for (const card of want.cards) {
        const content = { name: card.name, desc: card.desc, due: card.due ?? null }
        const known = cards[card.key]
        if (!known) {
            ops.push({ op: "card.create", ref: `card:${card.key}`, list: lists[card.list] ?? `list:${card.list}`, listName: card.list, name: card.name, desc: card.desc, ...(card.due ? { due: card.due } : {}) })
            for (const label of card.labels ?? []) ops.push({ op: "card.label", card: `card:${card.key}`, label: labels[label] ?? `label:${label}`, labelName: label })
            for (const checklist of card.checklists ?? []) {
                ops.push({ op: "checklist.create", card: `card:${card.key}`, name: checklist.name, ref: `checklist:${card.key}/${checklist.name}` })
                for (const [n, item] of checklist.items.entries()) ops.push({ op: "checklist.item", checklist: `checklist:${card.key}/${checklist.name}`, text: item.text, ...(item.checked ? { checked: true } : {}), ref: `item:${card.key}/${checklist.name}/${n + 1}` })
            }
            continue
        }
        if (known.hash !== hash(content)) ops.push({ op: "card.update", card: known.id, key: card.key, name: card.name, desc: card.desc, ...(card.due ? { due: card.due } : {}) })
        if (known.list !== card.list) ops.push({ op: "card.move", card: known.id, key: card.key, list: lists[card.list] ?? `list:${card.list}`, listName: card.list, from: known.list })
        for (const checklist of card.checklists ?? []) {
            const storedList = known.checklists?.[checklist.name]
            if (!storedList) {
                ops.push({ op: "checklist.create", card: known.id, name: checklist.name, ref: `checklist:${card.key}/${checklist.name}` })
                for (const [n, item] of checklist.items.entries()) ops.push({ op: "checklist.item", checklist: `checklist:${card.key}/${checklist.name}`, text: item.text, ...(item.checked ? { checked: true } : {}), ref: `item:${card.key}/${checklist.name}/${n + 1}` })
                continue
            }
            for (const [n, item] of checklist.items.entries()) {
                const storedItem = storedList.items?.[n]
                if (!storedItem) ops.push({ op: "checklist.item", checklist: storedList.id, text: item.text, ...(item.checked ? { checked: true } : {}), ref: `item:${card.key}/${checklist.name}/${n + 1}` })
                else if (Boolean(storedItem.checked) !== Boolean(item.checked) || storedItem.text !== item.text) ops.push({ op: "checklist.item.update", checklist: storedList.id, item: storedItem.id, key: `${card.key}/${checklist.name}/${n + 1}`, text: item.text, checked: Boolean(item.checked) })
            }
        }
    }
    const wantedKeys = new Set(want.cards.map((card) => card.key))
    const gone = Object.entries(cards).filter(([key]) => !wantedKeys.has(key)).map(([key, value]) => ({ op: "card.archive?", card: value.id, key, note: "no longer in the plan: archive only if the user says so" }))
    return { mode, want, ops, gone, resolved: { lists, labels } }
}

export function opsText(result) {
    if (!result.ops.length && !result.gone.length) return "O quadro já está igual ao plano."
    const count = (op) => result.ops.filter((item) => item.op === op).length
    const lines = []
    const board = result.ops.find((item) => item.op === "board.create")
    if (board) lines.push(`Quadro novo: «${board.name}»`)
    const lists = result.ops.filter((item) => item.op === "list.create").map((item) => item.name)
    if (lists.length) lines.push(`Listas a criar: ${lists.join(", ")}`)
    const reused = Object.keys(result.resolved.lists)
    if (reused.length) lines.push(`Listas que já existem: ${reused.join(", ")}`)
    const labels = result.ops.filter((item) => item.op === "label.create").map((item) => item.name)
    if (labels.length) lines.push(`Etiquetas a criar: ${labels.join(", ")}`)
    for (const op of result.ops.filter((item) => item.op === "card.create")) lines.push(`+ cartão em ${op.listName}: ${op.name}${op.due ? ` (prazo ${op.due.slice(0, 10)})` : ""}`)
    for (const op of result.ops.filter((item) => item.op === "card.update")) lines.push(`~ cartão atualizado: ${op.name}`)
    for (const op of result.ops.filter((item) => item.op === "card.move")) lines.push(`→ ${op.key}: ${op.from} → ${op.listName}`)
    const items = count("checklist.item") + count("checklist.item.update")
    if (count("checklist.create") || items) lines.push(`Checklists: ${count("checklist.create")} novas, ${items} itens a criar ou marcar`)
    for (const item of result.gone) lines.push(`? ${item.key} já não está no plano: arquivar só se disseres`)
    return lines.join("\n")
}

/** Records the ids the connector returned, by the refs of trello-plan, so later syncs update. */
export function applyIds({ root, slug, ids }) {
    const plan = readPlan(root, slug)
    const trello = readTrello(root)
    const mode = trello.mode ?? "phases"
    const stored = trello.plans[slug] ?? { lists: {}, labels: {}, cards: {} }
    const want = desiredBoard(plan, mode)
    if (ids.board) stored.board = { ...(stored.board ?? {}), ...(typeof ids.board === "string" ? { id: ids.board } : ids.board) }
    for (const [ref, id] of Object.entries(ids.refs ?? {})) {
        const [kind, rest] = [ref.slice(0, ref.indexOf(":")), ref.slice(ref.indexOf(":") + 1)]
        if (kind === "list") stored.lists[rest] = id
        else if (kind === "label") stored.labels[rest] = id
        else if (kind === "card") stored.cards[rest] = { ...(stored.cards[rest] ?? {}), id }
        else if (kind === "checklist") {
            const [key, name] = rest.split("/")
            const card = (stored.cards[key] ??= {})
            card.checklists ??= {}
            card.checklists[name] = { ...(card.checklists[name] ?? {}), id, items: card.checklists[name]?.items ?? [] }
        } else if (kind === "item") {
            const [key, name, n] = rest.split("/")
            const checklist = stored.cards[key]?.checklists?.[name]
            if (!checklist) throw new Error(`${ref}: its checklist has no id yet`)
            checklist.items[Number(n) - 1] = { ...(checklist.items[Number(n) - 1] ?? {}), id }
        } else throw new Error(`Unknown ref "${ref}"`)
    }
    // What the board now shows: the plan's content, list and checklist states.
    for (const card of want.cards) {
        const entry = stored.cards[card.key]
        if (!entry?.id) continue
        entry.list = card.list
        entry.hash = hash({ name: card.name, desc: card.desc, due: card.due ?? null })
        for (const checklist of card.checklists ?? []) {
            const storedList = entry.checklists?.[checklist.name]
            if (!storedList) continue
            checklist.items.forEach((item, n) => {
                if (storedList.items[n]?.id) storedList.items[n] = { ...storedList.items[n], text: item.text, checked: Boolean(item.checked) }
            })
        }
    }
    trello.mode = mode
    trello.plans[slug] = stored
    writeJson(paths(root).trello, trello)
    return stored
}

/**
 * The board read back (cards: [{ id, list: <list name>, checkItems: [{ id, state }] }]) against
 * the plan: phase cards whose list says another status, checklist items checked or unchecked.
 * take "trello" writes the board's state into the plan; "local" keeps the plan (the next
 * trello-plan moves the cards back); none only reports.
 */
export function readBack({ root, slug, cards, take }) {
    const plan = readPlan(root, slug)
    const trello = readTrello(root)
    const stored = trello.plans[slug]
    if (!stored) throw new Error(`"${slug}" has no board yet (trello-apply first)`)
    const byId = new Map(Object.entries(stored.cards).map(([key, value]) => [value.id, { key, ...value }]))
    const statusOf = Object.fromEntries(Object.entries(STATUS_LIST).map(([status, list]) => [fold(list), status]))
    const diffs = []
    for (const card of cards) {
        const known = byId.get(card.id)
        if (!known?.key.startsWith("phase:")) continue
        const phase = plan.phases.find((item) => item.id === known.key.slice(6))
        if (!phase) continue
        const boardStatus = statusOf[fold(card.list)] ?? "todo"
        if (boardStatus !== (phase.status ?? "todo") && !(boardStatus === "todo" && (phase.status ?? "todo") === "todo")) diffs.push({ kind: "phase", phase: phase.id, plan: phase.status ?? "todo", board: boardStatus, list: card.list })
        for (const [name, checklist] of Object.entries(known.checklists ?? {})) {
            const layer = Object.keys(LAYER_LABEL).find((key) => LAYER_LABEL[key] === name) ?? name
            checklist.items.forEach((item, n) => {
                const read = (card.checkItems ?? []).find((entry) => entry.id === item.id)
                if (!read) return
                const checked = read.state === "complete" || read.state === "COMPLETE" || read.checked === true
                const task = phase.layers?.[layer]?.[n]
                if (task && checked !== (task.status === "done")) diffs.push({ kind: "task", phase: phase.id, task: `${layer}:${n + 1}`, plan: task.status ?? "todo", board: checked ? "done" : "todo" })
            })
        }
    }
    if (take === "trello") {
        for (const diff of diffs) {
            const phase = plan.phases.find((item) => item.id === diff.phase)
            if (diff.kind === "phase") phase.status = diff.board
            else {
                const [layer, n] = diff.task.split(":")
                phase.layers[layer][Number(n) - 1].status = diff.board
            }
        }
        savePlan(root, plan)
    }
    return diffs
}

// ---- cli ------------------------------------------------------------------------------------

const USAGE = "Usage: slice.mjs new <slug> --title \"...\" [--goal \"...\"] [--from-refine <slug>] [--from-plan <slug>] | set <slug> --file <plan.json> | check [<slug>] | status <slug> | move <slug> <F2> <todo|doing|review|done> [--task <layer>:<n>] | next <slug> | md <slug> | list | mode [phases|platforms] | trello-plan <slug> [--board <board.json>] [--json] [--out <file>] | trello-apply <slug> --ids <ids.json> | trello-read <slug> --file <cards.json> [--take trello|local]"

function parse(argv) {
    const words = []
    const options = {}
    for (let index = 0; index < argv.length; index++) {
        const word = argv[index]
        if (!word.startsWith("--")) {
            words.push(word)
            continue
        }
        const key = word.slice(2)
        if (key === "json") {
            options.json = true
            continue
        }
        const value = argv[index + 1]
        if (value === undefined || value.startsWith("--")) throw new Error(`--${key} needs a value\n${USAGE}`)
        options[key] = value
        index++
    }
    return { words, options }
}

export function main(argv, root = process.cwd()) {
    const { words, options } = parse(argv)
    const [command, ...rest] = words
    const out = []
    const print = (text) => out.push(text)
    const fileArg = (name) => {
        if (!options[name]) throw new Error(`${command} needs --${name}\n${USAGE}`)
        return JSON.parse(readFileSync(resolve(root, options[name]), "utf8"))
    }
    let code = 0
    switch (command) {
        case "new": {
            const { file } = newPlan({ root, slug: rest[0], title: options.title, goal: options.goal, fromRefineSlug: options["from-refine"] ?? options["from-lapidar"], fromPlanSlug: options["from-plan"] })
            print(`Wrote ${file}`)
            break
        }
        case "set": {
            const { plan, warnings } = setPlan({ root, slug: rest[0], input: fileArg("file") })
            print(`Saved ${plan.phases.length} phases`)
            for (const line of warnings) print(`warning: ${line}`)
            break
        }
        case "check": {
            const facts = projectFacts(root)
            const slugs = rest[0] ? [rest[0]] : listPlans(root).map((item) => item.slug)
            let problems = 0
            for (const slug of slugs) {
                const result = checkPlan(readPlan(root, slug), facts)
                problems += result.problems.length
                for (const line of result.problems) print(`problem: ${slug}: ${line}`)
                for (const line of result.warnings) print(`warning: ${slug}: ${line}`)
            }
            print(problems ? `${problems} problems` : "Slice OK")
            code = problems ? 1 : 0
            break
        }
        case "status":
            print(statusText(readPlan(root, rest[0])))
            break
        case "move": {
            const phase = movePhase({ root, slug: rest[0], id: rest[1], status: rest[2], task: options.task })
            print(`${phase.id}: ${phase.status}${options.task ? ` (${options.task} → ${rest[2]})` : ""}`)
            break
        }
        case "next": {
            const next = nextPhases(readPlan(root, rest[0]))
            print(next.length ? next.map((phase) => `${phase.id} ${phase.title}`).join("\n") : "Nada pronto a começar")
            break
        }
        case "md": {
            const plan = readPlan(root, rest[0])
            const file = planFile(root, rest[0]).replace(/\.json$/, ".md")
            writeFileSync(file, planMd(plan))
            print(`Wrote ${file}`)
            break
        }
        case "list":
            for (const item of listPlans(root)) print(`${item.slug}\t${item.status}\t${item.done}/${item.phases} fases\t${item.title}`)
            break
        case "mode": {
            if (!rest[0]) {
                print(readTrello(root).mode ?? "(not chosen yet: ask the user, phases when there is one app)")
                break
            }
            print(`List 4: ${setMode(root, rest[0]).mode === "platforms" ? "Plataformas" : "Fases"}`)
            break
        }
        case "trello-plan": {
            const trello = readTrello(root)
            if (!trello.mode) throw new Error("Choose list 4 first: slice.mjs mode phases|platforms (ask the user)")
            const result = trelloOps({ plan: readPlan(root, rest[0]), stored: trello.plans[rest[0]] ?? {}, board: options.board ? fileArg("board") : null, mode: trello.mode })
            const payload = { mode: result.mode, ops: result.ops, gone: result.gone, resolved: result.resolved }
            if (options.out) writeJson(resolve(root, options.out), payload)
            print(options.json ? JSON.stringify(payload, null, 4) : opsText(result))
            break
        }
        case "trello-apply": {
            const stored = applyIds({ root, slug: rest[0], ids: fileArg("ids") })
            print(`Board ids saved: ${Object.keys(stored.lists).length} lists, ${Object.keys(stored.labels).length} labels, ${Object.keys(stored.cards).length} cards`)
            break
        }
        case "trello-read": {
            const take = options.take
            if (take && !["trello", "local"].includes(take)) throw new Error("--take must be trello or local")
            const diffs = readBack({ root, slug: rest[0], cards: fileArg("file").cards ?? [], take })
            if (!diffs.length) print("O quadro e o plano estão iguais.")
            for (const diff of diffs) print(diff.kind === "phase" ? `${diff.phase}: plano ${diff.plan}, quadro ${diff.board} (lista ${diff.list})` : `${diff.phase} ${diff.task}: plano ${diff.plan}, quadro ${diff.board}`)
            if (diffs.length) print(take === "trello" ? "Plano atualizado com o estado do quadro." : take === "local" ? "Fica o plano: o próximo trello-plan volta a mover os cartões." : "Diferenças por decidir: --take trello ou --take local.")
            break
        }
        default:
            throw new Error(USAGE)
    }
    return { code, text: out.join("\n") }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    try {
        const { code, text } = main(process.argv.slice(2))
        if (text) console.log(text)
        process.exit(code)
    } catch (error) {
        console.error(error.message)
        process.exit(1)
    }
}
