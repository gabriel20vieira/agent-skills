// The blueprint ("planta"): one JSON model per feature with the screens, tables, endpoints,
// services, events, jobs, flows and files (with their code symbols) a change touches. The page
// draws it and records the user's decisions; the scripts validate it, compare it with the
// project's current state, split it into build areas and check the build against it.
// Shared by the browser (plan-page.js) and Node (scripts/plan.mjs): no DOM, no Node APIs.

export const STATUSES = ["new", "change", "remove", "same"]
export const DECISIONS = ["keep", "change", "remove"]
export const FILE_ACTIONS = ["create", "change", "delete"]
export const ITEM_LISTS = { screens: "screen", tables: "table", endpoints: "endpoint", services: "service", events: "event", jobs: "job", flows: "flow", roles: "role", migrations: "migration", sequences: "sequence" }
export const SCOPES = ["tenant"]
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
        // The states of a column: they fall with it; a transition's "by" only needs adjusting.
        for (const machine of table.states ?? []) {
            const columnStatus = (table.columns ?? []).find((column) => column.name === machine.column)?.status
            const status = machine.status ?? columnStatus ?? (table.status === "new" ? "new" : "same")
            const node = add(`state:${table.id}.${machine.column}`, "state", `${table.id}.${machine.column}`, { ...machine, status, feature: machine.feature ?? table.feature, table: table.id })
            node.deps.add(`table:${table.id}`)
            node.deps.add(`column:${table.id}.${machine.column}`)
            node.byIds = (machine.transitions ?? []).map((transition) => transition.by).filter(Boolean)
        }
    }
    for (const sequence of plan.sequences ?? []) {
        const node = add(`sequence:${sequence.id}`, "sequence", sequence.format ?? sequence.id, sequence)
        if (sequence.table) node.deps.add(`table:${sequence.table}`)
    }
    for (const endpoint of plan.endpoints ?? []) add(`endpoint:${endpoint.id}`, "endpoint", endpoint.id, endpoint)
    for (const service of plan.services ?? []) add(`service:${service.id}`, "service", service.id, service)
    for (const event of plan.events ?? []) add(`event:${event.id}`, "event", event.id, event)
    for (const job of plan.jobs ?? []) add(`job:${job.id}`, "job", job.id, job)
    for (const role of plan.roles ?? []) add(`role:${role.id}`, "role", role.label ?? role.id, role)
    // A cell of the permission matrix: what a role may do on a resource.
    for (const cell of plan.permissions ?? []) add(`permission:${cell.role}.${cell.resource}`, "permission", `${cell.role} · ${cell.resource}`, cell).deps.add(`role:${cell.role}`)
    // A migration is for the schema changes it carries: it falls when all of them fall.
    for (const migration of plan.migrations ?? []) {
        const node = add(`migration:${migration.id}`, "migration", migration.id, migration)
        for (const id of migration.for ?? []) node.soft.add(id)
    }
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
        for (const id of node.byIds ?? []) if (nodes.has(id)) node.refs.add(id)
        delete node.byIds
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
    for (const endpoint of plan.endpoints ?? []) {
        if (endpoint.id && !isEndpoint(endpoint.id)) warnings.push(`endpoint "${endpoint.id}" should read "METHOD /path"`)
        if (endpoint.permission && !/^[\w.-]+:\w+$/.test(endpoint.permission)) warnings.push(`endpoint:${endpoint.id} permission "${endpoint.permission}" should read "resource:action"`)
        if (endpoint.scope && !SCOPES.includes(endpoint.scope)) problems.push(`invalid scope "${endpoint.scope}" in endpoint:${endpoint.id} (${SCOPES.join(", ")})`)
    }
    for (const table of plan.tables ?? []) {
        if (table.scope && !SCOPES.includes(table.scope)) problems.push(`invalid scope "${table.scope}" in table:${table.id} (${SCOPES.join(", ")})`)
        for (const column of table.columns ?? []) {
            if (column.lookup && !(table.columns ?? []).some((other) => other.name === column.lookup)) problems.push(`column:${table.id}.${column.name} has lookup ${column.lookup}, which is not a column of ${table.id}`)
            if (column.lookup && !column.encrypted) warnings.push(`column:${table.id}.${column.name} has a lookup hash but is not encrypted`)
        }
    }
    for (const table of plan.tables ?? []) {
        for (const machine of table.states ?? []) {
            const id = `state:${table.id}.${machine.column}`
            claim(id)
            if (!(table.columns ?? []).some((column) => column.name === machine.column)) problems.push(`${id}: ${machine.column} is not a column of ${table.id}`)
            const values = machine.values ?? []
            if (!values.length) problems.push(`${id} needs values`)
            if (machine.initial && !values.includes(machine.initial)) problems.push(`${id}: initial ${machine.initial} is not one of its values`)
            for (const transition of machine.transitions ?? []) {
                for (const end of [transition.from, transition.to]) if (end !== "*" && !values.includes(end)) problems.push(`${id}: transition ${transition.from} -> ${transition.to} uses ${end}, which is not one of its values`)
            }
            const reached = new Set([machine.initial ?? values[0], ...(machine.transitions ?? []).map((transition) => transition.to)])
            for (const value of values) if (!reached.has(value)) warnings.push(`${id}: no transition reaches ${value}`)
        }
    }
    for (const sequence of plan.sequences ?? []) {
        if (sequence.table && !(plan.tables ?? []).some((table) => table.id === sequence.table)) problems.push(`sequence:${sequence.id} uses table ${sequence.table}, which is not in the blueprint`)
        if (!sequence.format) warnings.push(`sequence:${sequence.id} has no format (e.g. "VD AAAA/NNNN")`)
    }
    for (const cell of plan.permissions ?? []) {
        if (!cell.role || !cell.resource) {
            problems.push("permission without role or resource")
            continue
        }
        claim(`permission:${cell.role}.${cell.resource}`)
        if (!Array.isArray(cell.actions)) problems.push(`permission:${cell.role}.${cell.resource} needs actions (a list, empty for none)`)
        if (cell.status && !STATUSES.includes(cell.status)) problems.push(`invalid status "${cell.status}" in permission:${cell.role}.${cell.resource}`)
    }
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
        if (node.type === "symbol" || node.type === "migration") check(node.id, node.item.for, "is for")
        if (node.type === "state") check(node.id, (node.item.transitions ?? []).map((transition) => transition.by).filter(Boolean), "has a transition by")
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
    for (const migration of current?.migrations ?? []) have.add(`migration:${migration.id}`)
    for (const file of current?.files ?? []) {
        have.add(`file:${file.path}`)
        for (const { id } of fileSymbols(file)) have.add(id)
    }
    return have
}

/** The nodes an adapter can see in code: tables, columns, endpoints, events, files, and the
 * exported top-level symbols of files it read (not handlers, components or private symbols). */
const KINDS_IN_STATE = { table: "tables", column: "tables", endpoint: "endpoints", event: "events", migration: "migrations", file: "files", symbol: "files" }
function comparable(node, have, current) {
    if (!current?.[KINDS_IN_STATE[node.type]]) return false
    if (["table", "column", "endpoint", "event", "migration", "file"].includes(node.type)) return true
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

// Project rules (the profile's `rules`): what each one asks, for briefs and the page.
export const RULES = {
    "endpoint-permission": "every endpoint checks a permission (resource:action) of the matrix",
    "tenant-scope": "every endpoint under the tenant's route parameter, and every table with the tenant column, is scoped to the tenant",
    "encrypted-in-backup": "a table with encrypted columns is in the backup list; encrypted values are summed, sorted and searched in code (or through a lookup hash)",
    "migration-for-schema": "every schema change has its migration; a migration already applied is never edited",
    "unique-per-tenant": "a unique code or slug of a tenant table is unique per tenant (an index with the tenant column)",
}

/** A path glob ("/api/auth/**", "/api/admin/*") as a test on endpoint paths. */
function globTest(glob) {
    const source = glob.split("**").map((part) => part.split("*").map((piece) => piece.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")).join(".*")
    return (path) => new RegExp(`^${source}$`).test(path)
}

/**
 * The profile's rules on a blueprint. Without `current`, on the blueprint alone (plan check);
 * with it, also against the code: `phase` "diff" before the build, "verify" after it.
 */
export function checkRules(plan, profile = {}, current = null, review = {}, phase = "check") {
    const problems = []
    const warnings = []
    const rules = new Map((profile.rules ?? []).filter((rule) => rule.id).map((rule) => [rule.id, rule]))
    if (!rules.size) return { problems, warnings }
    const nodes = buildGraph(plan)
    const { removed } = fall(nodes, removedByReview(review))
    const alive = (id) => !removed.has(id) && nodes.get(id)?.status !== "remove"
    const touched = (id) => alive(id) && ["new", "change"].includes(nodes.get(id).status)
    const except = (rule) => (rule.except ?? []).map(globTest)
    const path = (endpoint) => endpoint.id.split(" ")[1] ?? ""
    const inCode = (endpoint) => current?.endpoints?.find((entry) => entry.id === endpoint.id)
    const say = (list, id, text) => list.push(`rule ${id}: ${text}`)

    if (rules.has("endpoint-permission")) {
        const skip = except(rules.get("endpoint-permission"))
        for (const endpoint of plan.endpoints ?? []) {
            const id = `endpoint:${endpoint.id}`
            if (!alive(id) || skip.some((test) => test(path(endpoint)))) continue
            if (touched(id) && !endpoint.permission) say(problems, "endpoint-permission", `${id} has no permission`)
            const code = inCode(endpoint)
            if (code && endpoint.permission && code.permission !== endpoint.permission) say(problems, "endpoint-permission", `${id} checks ${code.permission ?? "no permission"} in the code, the blueprint says ${endpoint.permission}`)
            const resource = endpoint.permission?.split(":")[0]
            const known = new Set([...(current?.resources ?? []), ...(plan.permissions ?? []).map((cell) => cell.resource)])
            if (resource && current?.resources && !known.has(resource)) say(warnings, "endpoint-permission", `${id} uses resource ${resource}, which is not in the permission matrix: add its cells to permissions`)
        }
    }

    const tenant = profile.tenant
    if (rules.has("tenant-scope") && tenant) {
        const skip = except(rules.get("tenant-scope"))
        for (const endpoint of plan.endpoints ?? []) {
            const id = `endpoint:${endpoint.id}`
            if (!alive(id) || skip.some((test) => test(path(endpoint)))) continue
            const routed = tenant.routeParam && path(endpoint).includes(`/:${tenant.routeParam}`)
            if (touched(id) && routed && endpoint.scope !== "tenant") say(problems, "tenant-scope", `${id} is under :${tenant.routeParam}: mark scope "tenant" and check it with ${(tenant.guard ?? []).join(" or ") || "the tenant guard"}`)
            const code = inCode(endpoint)
            if (code && endpoint.scope === "tenant" && code.scope !== "tenant") say(problems, "tenant-scope", `${id} does not check the tenant in the code`)
        }
        for (const table of plan.tables ?? []) {
            const id = `table:${table.id}`
            if (!touched(id) || table.id === tenant.table) continue
            const hasColumn = (table.columns ?? []).some((column) => column.name === tenant.column && alive(`column:${table.id}.${column.name}`))
            if (hasColumn && table.scope !== "tenant") say(problems, "tenant-scope", `${id} has ${tenant.column}: mark scope "tenant"`)
            if (!hasColumn && table.scope === "tenant") say(problems, "tenant-scope", `${id} is scoped to the tenant but has no ${tenant.column} column`)
            if (!hasColumn && !table.scope && table.status === "new") say(warnings, "tenant-scope", `${id} is new and has no ${tenant.column}: is it really shared by every ${tenant.table.replace(/s$/, "")}?`)
        }
    }

    if (rules.has("encrypted-in-backup")) {
        const list = profile.encryption?.backupList ?? "the backup list"
        for (const table of plan.tables ?? []) {
            if (!alive(`table:${table.id}`)) continue
            const encrypted = (table.columns ?? []).filter((column) => column.encrypted && alive(`column:${table.id}.${column.name}`))
            if (!encrypted.length) continue
            const fresh = encrypted.filter((column) => nodes.get(`column:${table.id}.${column.name}`).status === "new")
            if (fresh.length && table.backup !== true) say(problems, "encrypted-in-backup", `table:${table.id} has encrypted columns: mark backup: true and add it to ${list}`)
            for (const column of fresh) if (!column.lookup) say(warnings, "encrypted-in-backup", `column:${table.id}.${column.name} is encrypted: sums, sorting and search happen in code; add a lookup hash to find rows by it`)
            const backup = current?.backup
            if (backup && table.backup && !backup.some((name) => name === table.id || name === table.id.replace(/_(\w)/g, (_, letter) => letter.toUpperCase()))) say(problems, "encrypted-in-backup", `table:${table.id} is not in ${list}`)
        }
    }

    if (rules.has("migration-for-schema")) {
        const migrations = (plan.migrations ?? []).filter((migration) => alive(`migration:${migration.id}`))
        const covered = new Set(migrations.flatMap((migration) => migration.for ?? []))
        for (const node of nodes.values()) {
            if (!["table", "column"].includes(node.type) || removed.has(node.id) || node.status === "same") continue
            const table = node.type === "column" ? `table:${node.item.table}` : node.id
            if (!covered.has(node.id) && !covered.has(table)) say(problems, "migration-for-schema", `${node.id} is ${node.status} but no migration is for it`)
        }
        const applied = new Set((current?.migrations ?? []).map((migration) => migration.id))
        for (const migration of migrations) {
            if (migration.status === "change" && (!current || applied.has(migration.id))) say(problems, "migration-for-schema", `migration:${migration.id} is already applied: never edit it, add a new one`)
            if (migration.status === "new" && applied.has(migration.id) && phase === "diff") say(warnings, "migration-for-schema", `migration:${migration.id} is new but a file with that name exists`)
        }
    }

    if (rules.has("unique-per-tenant") && tenant) {
        for (const table of plan.tables ?? []) {
            if (table.scope !== "tenant" || !touched(`table:${table.id}`)) continue
            for (const column of table.columns ?? []) if (column.unique && touched(`column:${table.id}.${column.name}`)) say(warnings, "unique-per-tenant", `column:${table.id}.${column.name} is unique across tenants: use a unique index with ${tenant.column}`)
        }
    }
    return { problems: [...new Set(problems)], warnings: [...new Set(warnings)] }
}
