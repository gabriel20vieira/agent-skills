// The blueprint ("planta"): one JSON model per feature with the screens, tables, endpoints,
// services, events, jobs, flows and files (with their code symbols) a change touches. The page
// draws it and records the user's decisions; the scripts validate it, compare it with the
// project's current state, split it into build areas and check the build against it.
// Shared by the browser (plan-page.js) and Node (scripts/plan.mjs): no DOM, no Node APIs.

export const STATUSES = ["new", "change", "remove", "same"]
export const DECISIONS = ["keep", "change", "remove"]
export const FILE_ACTIONS = ["create", "change", "delete"]
export const ITEM_LISTS = { screens: "screen", tables: "table", endpoints: "endpoint", services: "service", events: "event", jobs: "job", flows: "flow" }
export const LANGS = { ts: "TypeScript", js: "JavaScript", mjs: "JavaScript", vue: "Vue", php: "PHP", py: "Python", rs: "Rust", go: "Go", java: "Java", kt: "Kotlin", cs: "C#", rb: "Ruby", swift: "Swift", dart: "Dart", json: "JSON", sql: "SQL" }
const FILE_STATUS = { create: "new", change: "change", delete: "remove" }

export function langOf(file) {
    const ext = file.path.split(".").pop()
    return file.lang ?? LANGS[ext] ?? ext
}

export function flatSteps(steps = []) {
    return steps.flatMap((step) => (step.steps ? flatSteps(step.steps) : [step]))
}

/** The symbols of a file, members included: [{ id, symbol, parent }]. */
export function fileSymbols(file) {
    const out = []
    const walk = (symbol, parent) => {
        const id = parent ? `symbol:${parent.name}.${symbol.name}` : `symbol:${symbol.name}`
        out.push({ id, symbol, parent })
        for (const member of symbol.members ?? []) walk(member, symbol)
    }
    for (const symbol of file.symbols ?? []) walk(symbol, null)
    return out
}

/**
 * The graph. Every item is a node with:
 * - deps: what it needs; it falls when one of them falls (uses, a column's table and reference,
 *   a flow's steps, a member's parent, its feature);
 * - soft: what it is for; it falls when all of them fall (a file's symbols or implements, a
 *   symbol's "for");
 * - refs: symbols it calls or names; when one falls it only needs adjusting.
 */
export function buildGraph(plan) {
    const nodes = new Map()
    const add = (id, type, label, item, extra = {}) => {
        const node = { id, type, label, item, status: item.status ?? "same", feature: item.feature ?? null, deps: new Set(), soft: new Set(), refs: new Set(), external: [], ...extra }
        if (node.feature) node.deps.add(`feature:${node.feature}`)
        for (const dep of item.uses ?? []) node.deps.add(dep)
        nodes.set(id, node)
        return node
    }
    for (const feature of plan.features ?? []) add(`feature:${feature.id}`, "feature", feature.label ?? feature.id, { ...feature, status: feature.status ?? "new" })
    for (const screen of plan.screens ?? []) add(`screen:${screen.id}`, "screen", screen.label ?? screen.id, screen)
    for (const table of plan.tables ?? []) {
        add(`table:${table.id}`, "table", table.id, table)
        for (const column of table.columns ?? []) {
            const status = column.status ?? (table.status === "new" ? "new" : "same")
            const node = add(`column:${table.id}.${column.name}`, "column", `${table.id}.${column.name}`, { ...column, status, feature: column.feature ?? table.feature, table: table.id })
            node.deps.add(`table:${table.id}`)
            if (column.ref) node.deps.add(`table:${column.ref.split(".")[0]}`)
        }
    }
    for (const endpoint of plan.endpoints ?? []) add(`endpoint:${endpoint.id}`, "endpoint", endpoint.id, endpoint)
    for (const service of plan.services ?? []) add(`service:${service.id}`, "service", service.id, service)
    for (const event of plan.events ?? []) add(`event:${event.id}`, "event", event.id, event)
    for (const job of plan.jobs ?? []) add(`job:${job.id}`, "job", job.id, job)
    for (const flow of plan.flows ?? []) {
        const node = add(`flow:${flow.id}`, "flow", flow.label ?? flow.id, { ...flow, status: flow.status ?? (flow.feature ? "new" : "change") })
        for (const step of flatSteps(flow.steps)) for (const id of [step.from, step.to]) if (id && id !== node.id) node.deps.add(id)
    }
    for (const file of plan.files ?? []) {
        const fileStatus = FILE_STATUS[file.action] ?? "same"
        const node = add(`file:${file.path}`, "file", file.path, { ...file, status: fileStatus, lang: langOf(file), uses: [] })
        for (const { id, symbol, parent } of fileSymbols(file)) {
            const parentNode = parent ? nodes.get(`symbol:${parentName(id)}`) : null
            const status = symbol.status ?? (parentNode ? (parentNode.status === "new" ? "new" : "same") : fileStatus === "new" ? "new" : "same")
            const item = { ...symbol, status, file: file.path, lang: langOf(file), parent: parent?.name ?? null, feature: symbol.feature ?? parentNode?.feature ?? file.feature ?? null, uses: [] }
            const symbolNode = add(id, "symbol", id.slice("symbol:".length), item, { kind: symbol.kind })
            if (parentNode) symbolNode.deps.add(parentNode.id)
            for (const target of symbol.for ?? []) symbolNode.soft.add(target)
            symbolNode.refNames = [...(symbol.calls ?? []), ...[symbol.extends ?? []].flat(), ...(symbol.implements ?? []), ...(symbol.types ?? [])]
            if (!parent) node.soft.add(id)
        }
        if (!file.symbols?.length) for (const id of file.implements ?? []) node.soft.add(id)
    }
    for (const node of nodes.values()) {
        for (const id of node.deps) if (!nodes.has(id)) node.deps.delete(id)
        for (const id of node.soft) if (!nodes.has(id)) node.soft.delete(id)
        for (const name of node.refNames ?? []) {
            if (nodes.has(`symbol:${name}`)) node.refs.add(`symbol:${name}`)
            else if (!node.external.includes(name)) node.external.push(name)
        }
        delete node.refNames
    }
    return nodes
}
const parentName = (id) => id.slice("symbol:".length).split(".").slice(0, -1).join(".")

/** What falls with these ids: removed (id -> the decided id it fell with, null for those decided)
 * and adjust (id -> the ids it used that fell). */
export function fall(nodes, ids) {
    const removed = new Map(ids.filter((id) => nodes.has(id)).map((id) => [id, null]))
    let changed = true
    while (changed) {
        changed = false
        for (const node of nodes.values()) {
            if (removed.has(node.id)) continue
            const hard = [...node.deps].find((id) => removed.has(id))
            const soft = !hard && node.soft.size && [...node.soft].every((id) => removed.has(id)) ? [...node.soft][0] : null
            const cause = hard ?? soft
            if (cause) {
                removed.set(node.id, removed.get(cause) ?? cause)
                changed = true
            }
        }
    }
    const adjust = new Map()
    for (const node of nodes.values()) {
        if (removed.has(node.id)) continue
        const gone = [...new Set([...node.soft, ...node.refs].filter((id) => removed.has(id)))]
        if (gone.length) adjust.set(node.id, gone)
    }
    return { removed, adjust }
}

/** Who depends on each node (deps and soft) and who references it (refs). */
export function reverse(nodes) {
    const dependents = new Map()
    const referrers = new Map()
    const push = (map, key, value) => {
        if (!map.has(key)) map.set(key, [])
        map.get(key).push(value)
    }
    for (const node of nodes.values()) {
        for (const id of [...node.deps, ...node.soft]) push(dependents, id, node.id)
        for (const id of node.refs) push(referrers, id, node.id)
    }
    return { dependents, referrers }
}

/** The ids the user decided to remove. */
export const removedByReview = (review = {}) => Object.entries(review).filter(([, value]) => value?.action === "remove").map(([id]) => id)

/** What removing one more id would take with it, given what is already removed. */
export function impact(nodes, review, id) {
    const before = fall(nodes, removedByReview(review))
    const after = fall(nodes, [...removedByReview(review), id])
    return {
        removed: [...after.removed.keys()].filter((other) => other !== id && !before.removed.has(other)),
        adjust: [...after.adjust.keys()].filter((other) => !before.adjust.has(other)),
    }
}

const isEndpoint = (id) => /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) \S+$/.test(id)

/** Problems (the page or the build would be wrong) and warnings (worth a look) in a blueprint. */
export function validatePlan(plan) {
    const problems = []
    const warnings = []
    if (!plan || typeof plan !== "object") return { problems: ["the blueprint is not a JSON object"], warnings }
    if (!plan.title) problems.push("missing title")
    const seen = new Set()
    const claim = (id) => {
        if (seen.has(id)) problems.push(`duplicate ${id}`)
        seen.add(id)
    }
    for (const feature of plan.features ?? []) claim(`feature:${feature.id}`)
    for (const [list, type] of Object.entries(ITEM_LISTS)) {
        for (const item of plan[list] ?? []) {
            if (!item.id) {
                problems.push(`${type} without id`)
                continue
            }
            claim(`${type}:${item.id}`)
            if (item.status && !STATUSES.includes(item.status)) problems.push(`invalid status "${item.status}" in ${type}:${item.id}`)
        }
    }
    for (const table of plan.tables ?? []) {
        for (const column of table.columns ?? []) {
            claim(`column:${table.id}.${column.name}`)
            if (column.status && !STATUSES.includes(column.status)) problems.push(`invalid status "${column.status}" in column:${table.id}.${column.name}`)
            if (column.ref && !(plan.tables ?? []).some((other) => other.id === column.ref.split(".")[0])) problems.push(`column:${table.id}.${column.name} references ${column.ref}, which is not in the blueprint`)
        }
    }
    for (const endpoint of plan.endpoints ?? []) if (endpoint.id && !isEndpoint(endpoint.id)) warnings.push(`endpoint "${endpoint.id}" should read "METHOD /path"`)
    for (const file of plan.files ?? []) {
        if (!file.path) {
            problems.push("file without path")
            continue
        }
        claim(`file:${file.path}`)
        if (!FILE_ACTIONS.includes(file.action)) problems.push(`invalid action "${file.action}" in file:${file.path} (create, change or delete)`)
        if (file.action !== "delete" && !file.symbols?.length && !file.skeleton && !file.implements?.length) warnings.push(`file:${file.path} shows nothing: add its symbols (or implements)`)
        for (const { id, symbol } of fileSymbols(file)) {
            claim(id)
            if (!symbol.kind) problems.push(`${id} has no kind`)
            if (symbol.status && !STATUSES.includes(symbol.status)) problems.push(`invalid status "${symbol.status}" in ${id}`)
        }
    }
    const nodes = buildGraph(plan)
    const known = (id) => nodes.has(id)
    const check = (owner, ids, what) => {
        for (const id of ids ?? []) if (!known(id)) problems.push(`${owner} ${what} ${id}, which is not in the blueprint`)
    }
    for (const node of nodes.values()) {
        if (node.feature && !known(`feature:${node.feature}`)) problems.push(`${node.id} belongs to feature ${node.feature}, which is not in the blueprint`)
        if (["endpoint", "service", "job"].includes(node.type)) check(node.id, node.item.uses, "uses")
        if (node.type === "file") check(node.id, node.item.implements, "implements")
        if (node.type === "symbol") check(node.id, node.item.for, "is for")
        if (node.type === "flow") check(node.id, flatSteps(node.item.steps).flatMap((step) => [step.from, step.to]).filter(Boolean), "has a step with")
    }
    // Something new must be built by some file.
    const built = new Set()
    for (const node of nodes.values()) if (node.type === "file" || node.type === "symbol") for (const id of [...node.soft, ...(node.item.implements ?? [])]) built.add(id)
    for (const file of plan.files ?? []) for (const id of file.implements ?? []) built.add(id)
    for (const node of nodes.values()) {
        if (!["table", "endpoint", "service", "job", "screen"].includes(node.type) || node.status !== "new") continue
        if (!built.has(node.id)) warnings.push(`nothing builds ${node.id}: list it in a file's implements or a symbol's for`)
    }
    return { problems: [...new Set(problems)], warnings: [...new Set(warnings)] }
}

/** Ids present in a current-state model. */
function presentIds(current) {
    const have = new Set()
    for (const table of current?.tables ?? []) {
        have.add(`table:${table.id}`)
        for (const column of table.columns ?? []) have.add(`column:${table.id}.${column.name}`)
    }
    for (const endpoint of current?.endpoints ?? []) have.add(`endpoint:${endpoint.id}`)
    for (const event of current?.events ?? []) have.add(`event:${event.id}`)
    for (const file of current?.files ?? []) {
        have.add(`file:${file.path}`)
        for (const { id } of fileSymbols(file)) have.add(id)
    }
    return have
}

/** The nodes an adapter can see in code: tables, columns, endpoints, events, files, and the
 * exported top-level symbols of files it read (not handlers, components or private symbols). */
const KINDS_IN_STATE = { table: "tables", column: "tables", endpoint: "endpoints", event: "events", file: "files", symbol: "files" }
function comparable(node, have, current) {
    if (!current?.[KINDS_IN_STATE[node.type]]) return false
    if (["table", "column", "endpoint", "event", "file"].includes(node.type)) return true
    if (node.type !== "symbol" || node.item.parent || node.item.visibility) return false
    if (["handler", "component"].includes(node.kind)) return false
    return have.has(`file:${node.item.file}`)
}

/** The blueprint against the project's current state (same model, from an adapter or an analysis). */
export function diffPlan(plan, current) {
    const problems = []
    const warnings = []
    const have = presentIds(current)
    for (const node of buildGraph(plan).values()) {
        if (!comparable(node, have, current)) continue
        const exists = have.has(node.id)
        if (node.status === "new" && exists) warnings.push(`${node.id} is marked new but already exists`)
        if (node.status !== "new" && !exists) problems.push(`${node.id} is marked ${node.status} but does not exist`)
    }
    return { problems, warnings }
}

/** After the build: what the blueprint (minus what the user removed) expects and is missing, and
 * what should be gone and is still there. */
export function verifyPlan(plan, current, review = {}) {
    const nodes = buildGraph(plan)
    const { removed } = fall(nodes, removedByReview(review))
    const have = presentIds(current)
    const missing = []
    const leftover = []
    for (const node of nodes.values()) {
        if (!comparable(node, have, current) && !(current?.files && node.type === "symbol" && node.status === "new" && !node.item.parent && !node.item.visibility && !["handler", "component"].includes(node.kind))) continue
        const gone = node.status === "remove" || removed.has(node.id)
        if (gone && have.has(node.id)) leftover.push(node.id)
        if (!gone && !have.has(node.id)) missing.push(node.id)
    }
    return { missing, leftover }
}

const AREA_RULES = [
    ["data", /(^|\/)(db|database|migrations?|schema|prisma|drizzle)(\/|$)|\.sql$/],
    ["ui", /(^|\/)(app\/(pages|components|layouts|composables)|pages|components|resources\/(views|js)|src\/(ui|views|components))(\/|$)|\.(vue|svelte|tsx|jsx|blade\.php)$|(^|\/)i18n\//],
    ["api", /(^|\/)(server|api|routes|app\/(Http|Actions|Models|Console|Jobs|Events|Listeners|Policies)|src\/(api|server|services))(\/|$)/],
]

// Area names of earlier blueprints.
const AREA_ALIASES = { dados: "data", partilhado: "shared" }

/** Build areas: a file's own `area`, else by its path (data, api, ui, shared). No file is in two. */
export function planAreas(plan, review = {}) {
    const nodes = buildGraph(plan)
    const { removed } = fall(nodes, removedByReview(review))
    const areas = new Map()
    for (const file of plan.files ?? []) {
        if (removed.has(`file:${file.path}`)) continue
        const own = file.area && (AREA_ALIASES[file.area] ?? file.area)
        const area = own ?? AREA_RULES.find(([, rule]) => rule.test(file.path))?.[0] ?? "shared"
        if (!areas.has(area)) areas.set(area, [])
        areas.get(area).push(file)
    }
    return [...areas.entries()].map(([name, files]) => ({ name, files }))
}

const DECISION_WORDS = { keep: "manter", change: "alterar", remove: "remover" }

/** The user's decisions as text for the chat: what they decided, what fell with it, what to adjust. */
export function reviewText(plan, review = {}, slug = "") {
    const nodes = buildGraph(plan)
    const { removed, adjust } = fall(nodes, removedByReview(review))
    const lines = [`plan decisions ${slug}`.trim()]
    for (const [id, value] of Object.entries(review)) {
        if (!value?.action) continue
        const word = DECISION_WORDS[value.action] ?? value.action
        if (value.action === "remove") {
            const fell = [...removed.entries()].filter(([, cause]) => cause === id).map(([other]) => other)
            lines.push(`- ${word} ${id}${fell.length ? `\n    cai também: ${fell.join(", ")}` : ""}`)
        } else {
            lines.push(`- ${word} ${id}${value.note ? `: ${value.note}` : ""}`)
        }
    }
    if (adjust.size) lines.push(`ajustar: ${[...adjust.entries()].map(([id, gone]) => `${id} (sem ${gone.join(", ")})`).join("; ")}`)
    if (lines.length === 1) lines.push("(sem decisões)")
    return lines.join("\n")
}
