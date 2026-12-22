// Blueprints in a project: create, check, record decisions, apply them, compare with the code,
// split into build areas and verify the build. The model and the graph are in assets/kit/plan.js
// (shared with the page); this file reads and writes the files.
// Every function takes { root, dir }: the project root and the mocks folder relative to it.
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildGraph, checkRules, DECISIONS, RULES, diffPlan, fall, fileSymbols, impact, planAreas, removedByReview, reviewText, validatePlan, verifyPlan } from "../assets/kit/plan.js"
import { projectState, readProfile } from "./project.mjs"
import { assignPhases, findSlices, phaseLines, phaseScope } from "./phases.mjs"
import { recordFromSource } from "./register.mjs"
import { buildIndex, headBlock, STATUSES, TEMPLATES } from "./kit.mjs"

const SLUG = /^[a-z0-9][a-z0-9-]*$/
const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback)
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 4) + "\n")
const escapeHtml = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

function planPaths(root, dir, slug) {
    if (!SLUG.test(slug ?? "")) throw new Error(`Invalid slug "${slug}": use lowercase letters, digits and dashes`)
    const base = join(root, dir)
    return { base, registry: join(base, "mocks.json"), json: join(base, `${slug}.plan.json`), html: join(base, `${slug}.plan.html`), file: `${slug}.plan.html`, model: `${slug}.plan.json` }
}

function loadRegistry(p) {
    const registry = readJson(p.registry, null)
    if (!registry) throw new Error(`No mocks.json in ${p.base}: run "atelier.mjs init" first`)
    registry.plans ??= []
    return registry
}

function planEntry(registry, slug) {
    const entry = registry.plans.find((plan) => plan.file === `${slug}.plan.html`)
    if (!entry) throw new Error(`Blueprint ${slug}.plan.html not found in mocks.json`)
    return entry
}

export function readPlan({ root, dir, slug }) {
    const p = planPaths(root, dir, slug)
    if (!existsSync(p.json)) throw new Error(`Missing ${p.model}`)
    return JSON.parse(readFileSync(p.json, "utf8"))
}

export function writePlanPage({ root, dir, slug, title, lang }) {
    const p = planPaths(root, dir, slug)
    const html = readFileSync(join(TEMPLATES, "plan.html"), "utf8")
        .replace("__HEAD__", () => headBlock({ root, dir }))
        .replaceAll("__LANG__", lang)
        .replaceAll("__TITLE__", escapeHtml(title))
    writeFileSync(p.html, html)
}

/**
 * A new blueprint: <slug>.plan.json (the model, written by the agent), <slug>.plan.html (the
 * page) and its entry in mocks.json. With a mock, the mock's options become the features.
 */
export function newPlan({ root, dir, slug, title, mock, date = new Date().toISOString().slice(0, 10) }) {
    const p = planPaths(root, dir, slug)
    const registry = loadRegistry(p)
    if (existsSync(p.json) || existsSync(p.html) || registry.plans.some((plan) => plan.file === p.file)) throw new Error(`Blueprint ${p.file} already exists`)
    let features = []
    if (mock) {
        const entry = registry.mocks.find((item) => item.file === `${mock}.html`)
        if (!entry) throw new Error(`Mock ${mock}.html not found in mocks.json`)
        const options = [...new Set(Object.values(entry.options ?? {}).flat())]
        features = options.map((label) => ({ id: label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), label, mockOption: label }))
    }
    const model = { title, summary: "", ...(mock ? { mock } : {}), features, screens: [], tables: [], endpoints: [], services: [], events: [], jobs: [], flows: [], files: [] }
    writeJson(p.json, model)
    writePlanPage({ root, dir, slug, title, lang: registry.lang })
    registry.plans.push({ file: p.file, model: p.model, title, date, status: "proposta", ...(mock ? { mock: `${mock}.html` } : {}), review: {} })
    writeJson(p.registry, registry)
    buildIndex({ root, dir })
    return { json: p.json, html: p.html }
}

/** Problems and warnings of one blueprint (all of them without a slug). */
export function checkPlans({ root, dir, slug }) {
    const base = join(root, dir)
    const registry = readJson(join(base, "mocks.json"), { mocks: [], plans: [] })
    const problems = []
    const warnings = []
    const profile = readProfile({ root, dir })
    for (const entry of registry.plans ?? []) {
        const name = entry.file.replace(/\.plan\.html$/, "")
        if (slug && name !== slug) continue
        if (!STATUSES.includes(entry.status)) problems.push(`invalid status "${entry.status}" in ${entry.file}`)
        if (!existsSync(join(base, entry.file))) problems.push(`missing blueprint page: ${entry.file}`)
        if (!existsSync(join(base, entry.model))) {
            problems.push(`missing blueprint model: ${entry.model}`)
            continue
        }
        let plan
        try {
            plan = JSON.parse(readFileSync(join(base, entry.model), "utf8"))
        } catch (error) {
            problems.push(`${entry.model}: invalid JSON (${error.message})`)
            continue
        }
        const result = validatePlan(plan)
        problems.push(...result.problems.map((text) => `${entry.model}: ${text}`))
        warnings.push(...result.warnings.map((text) => `${entry.model}: ${text}`))
        // The project's rules, on the blueprint alone.
        const rules = checkRules(plan, profile, null, entry.review ?? {})
        problems.push(...rules.problems.map((text) => `${entry.model}: ${text}`))
        warnings.push(...rules.warnings.map((text) => `${entry.model}: ${text}`))
        if (plan.mock && !registry.mocks?.some((mock) => mock.file === `${plan.mock.replace(/\.html$/, "")}.html`)) problems.push(`${entry.model}: mock ${plan.mock} is not in mocks.json`)
        const nodes = buildGraph(plan)
        for (const id of Object.keys(entry.review ?? {})) if (!nodes.has(id)) warnings.push(`${entry.file}: decision on ${id}, which is no longer in the blueprint`)
    }
    if (slug && !(registry.plans ?? []).some((entry) => entry.file === `${slug}.plan.html`)) problems.push(`Blueprint ${slug}.plan.html not found in mocks.json`)
    return { problems, warnings }
}

export function getReview({ root, dir, slug }) {
    const p = planPaths(root, dir, slug)
    return planEntry(loadRegistry(p), slug).review ?? {}
}

/** Records one decision (keep, change with a note, remove), or clears it with action null. */
export function setDecision({ root, dir, slug, id, action, note }) {
    const p = planPaths(root, dir, slug)
    const registry = loadRegistry(p)
    const entry = planEntry(registry, slug)
    const nodes = buildGraph(readPlan({ root, dir, slug }))
    if (!nodes.has(id)) throw new Error(`${id} is not in the blueprint`)
    entry.review ??= {}
    if (action === null || action === undefined || action === "") delete entry.review[id]
    else {
        if (!DECISIONS.includes(action)) throw new Error(`Invalid decision "${action}": use ${DECISIONS.join(", ")}`)
        entry.review[id] = { action, ...(note ? { note: String(note).slice(0, 2000) } : {}) }
    }
    writeJson(p.registry, registry)
    return entry.review
}

/** The page posts the whole review: only known ids and valid decisions are kept. */
export function saveReview({ root, dir, slug, review }) {
    const p = planPaths(root, dir, slug)
    const registry = loadRegistry(p)
    const entry = planEntry(registry, slug)
    const nodes = buildGraph(readPlan({ root, dir, slug }))
    const clean = {}
    for (const [id, value] of Object.entries(review ?? {})) {
        if (!nodes.has(id) || !DECISIONS.includes(value?.action)) continue
        clean[id] = { action: value.action, ...(value.note ? { note: String(value.note).slice(0, 2000) } : {}) }
    }
    entry.review = clean
    writeJson(p.registry, registry)
    return clean
}

export function decisionsText({ root, dir, slug }) {
    return reviewText(readPlan({ root, dir, slug }), getReview({ root, dir, slug }), slug)
}

export function planImpact({ root, dir, slug, id }) {
    const plan = readPlan({ root, dir, slug })
    const nodes = buildGraph(plan)
    if (!nodes.has(id)) throw new Error(`${id} is not in the blueprint`)
    return impact(nodes, getReview({ root, dir, slug }), id)
}

// Decisions on code (symbols, files, migrations) are how it is built, not what was decided.
const RECORDED = new Set(["feature", "screen", "table", "column", "state", "sequence", "endpoint", "service", "event", "job", "flow", "role", "permission"])

/** The user's removals and changes as decisions of the project's register (docs/decisions/). */
export function recordReview({ root, dir, slug }) {
    const plan = readPlan({ root, dir, slug })
    const nodes = buildGraph(plan)
    const recorded = []
    for (const [id, value] of Object.entries(getReview({ root, dir, slug }))) {
        const node = nodes.get(id)
        if (!node || !RECORDED.has(node.type) || !(value.action === "remove" || (value.action === "change" && value.note))) continue
        const name = node.label === id.slice(id.indexOf(":") + 1) ? id : `${node.label} (${id})`
        const statement = value.action === "remove" ? `${plan.title}: fica de fora ${name}` : `${plan.title}: ${name} muda: ${value.note}`
        const decision = recordFromSource({ root, topic: [slug, node.label], statement, why: value.action === "remove" ? value.note ?? "" : "", source: `${dir}/${slug}.plan.json#${id}` })
        if (decision) recorded.push(decision)
    }
    return recorded
}

/**
 * Applies the removals: everything that fell leaves the model, and those decisions leave the
 * review. Decisions to change stay, for the agent to edit the model and then clear them. What was
 * decided goes to the register first, because the review forgets it.
 */
export function resolvePlan({ root, dir, slug }) {
    const decisions = recordReview({ root, dir, slug })
    const p = planPaths(root, dir, slug)
    const plan = readPlan({ root, dir, slug })
    const registry = loadRegistry(p)
    const entry = planEntry(registry, slug)
    const nodes = buildGraph(plan)
    const { removed, adjust } = fall(nodes, removedByReview(entry.review))
    const gone = (id) => removed.has(id)
    plan.features = (plan.features ?? []).filter((feature) => !gone(`feature:${feature.id}`))
    for (const [list, type] of Object.entries({ screens: "screen", tables: "table", endpoints: "endpoint", services: "service", events: "event", jobs: "job", flows: "flow" })) {
        plan[list] = (plan[list] ?? []).filter((item) => !gone(`${type}:${item.id}`))
        for (const item of plan[list]) if (item.uses) item.uses = item.uses.filter((id) => !gone(id))
    }
    for (const table of plan.tables) table.columns = (table.columns ?? []).filter((column) => !gone(`column:${table.id}.${column.name}`))
    const pruneSymbols = (symbols, parent) => (symbols ?? []).filter((symbol) => !gone(parent ? `symbol:${parent}.${symbol.name}` : `symbol:${symbol.name}`)).map((symbol) => {
        const next = { ...symbol }
        if (symbol.members) next.members = pruneSymbols(symbol.members, symbol.name)
        if (symbol.for) next.for = symbol.for.filter((id) => !gone(id))
        return next
    })
    plan.files = (plan.files ?? []).filter((file) => !gone(`file:${file.path}`)).map((file) => ({
        ...file,
        ...(file.implements ? { implements: file.implements.filter((id) => !gone(id)) } : {}),
        ...(file.symbols ? { symbols: pruneSymbols(file.symbols, null) } : {}),
    }))
    writeJson(p.json, plan)
    const changes = Object.entries(entry.review ?? {}).filter(([, value]) => value.action === "change").map(([id, value]) => ({ id, note: value.note ?? "" }))
    entry.review = Object.fromEntries(Object.entries(entry.review ?? {}).filter(([id, value]) => value.action !== "remove" && !gone(id)))
    writeJson(p.registry, registry)
    return { removed: [...removed.keys()], adjust: [...adjust.keys()], changes, decisions }
}

/** The project's current state through its profile's adapter (null when none applies). */
export function currentState({ root, dir = "docs/mocks" }) {
    return projectState({ root, dir })
}

export function diffWithCode({ root, dir, slug, current = currentState({ root, dir }) }) {
    if (!current) return { adapter: null, problems: [], warnings: ["no adapter recognises this project: compare the blueprint with the code by reading it"] }
    const plan = readPlan({ root, dir, slug })
    const diff = diffPlan(plan, current)
    const rules = checkRules(plan, readProfile({ root, dir }), current, getReview({ root, dir, slug }), "diff")
    return { adapter: current.adapter, problems: [...diff.problems, ...rules.problems], warnings: [...diff.warnings, ...rules.warnings] }
}

/** The blueprint against its slice plan: each phase's pieces, what no phase builds, wrong order. */
export function planPhases({ root, dir, slug, slices }) {
    const { phases = [], ...sliced } = findSlices({ root, dir, slug, slices })
    const result = assignPhases(readPlan({ root, dir, slug }), getReview({ root, dir, slug }), phases)
    return { slices: sliced.slug, phases, ...result }
}

/** The same, refusing a cut that would leave something unbuilt or built before what it needs. */
function soundPhases(ctx) {
    const result = planPhases(ctx)
    if (result.problems.length) throw new Error(`The phases of "${result.slices}" do not fit the blueprint:\n${result.problems.map((line) => `- ${line}`).join("\n")}`)
    return result
}

/** With a phase: only what it and the phases before it build is expected. */
export function verifyBuild({ root, dir, slug, phase, slices, current = currentState({ root, dir }) }) {
    if (!current) return { adapter: null, missing: [], leftover: [], problems: [], note: "no adapter recognises this project: verify by reading the code" }
    const plan = readPlan({ root, dir, slug })
    const review = getReview({ root, dir, slug })
    const profile = readProfile({ root, dir })
    const all = verifyPlan(plan, current, review)
    if (!phase) {
        const rules = checkRules(plan, profile, current, review, "verify")
        return { adapter: current.adapter, ...all, problems: rules.problems, warnings: rules.warnings }
    }
    const { of, phases } = soundPhases({ root, dir, slug, slices })
    const scope = phaseScope(phases, phase)
    const nodes = buildGraph(plan)
    const later = (id) => of.has(id) && !of.get(id).some((at) => scope.has(at))
    // To the rules, what a later phase creates is not there yet.
    const upTo = { ...review, ...Object.fromEntries([...nodes.values()].filter((node) => node.status === "new" && later(node.id)).map((node) => [node.id, { action: "remove" }])) }
    const rules = checkRules(plan, profile, current, upTo, "verify")
    const early = verifyPlan(plan, current, upTo).leftover.filter((id) => nodes.get(id).status === "new" && later(id))
    return {
        adapter: current.adapter,
        missing: all.missing.filter((id) => !(nodes.get(id).status === "new" && later(id))),
        leftover: all.leftover.filter((id) => !(nodes.get(id).status === "remove" && later(id))),
        problems: rules.problems,
        warnings: [...rules.warnings, ...early.map((id) => `${id} is already in the code, but it belongs to ${of.get(id).join(", ")}`)],
    }
}

const signatureLine = (symbol, depth) => `${"  ".repeat(depth)}- ${symbol.kind} \`${symbol.signature ?? symbol.name}\`${symbol.status && symbol.status !== "new" ? ` (${symbol.status})` : ""}${symbol.doc ? ` - ${symbol.doc}` : ""}`

function symbolLines(symbols, depth = 1) {
    const lines = []
    for (const symbol of symbols ?? []) {
        lines.push(signatureLine(symbol, depth))
        for (const [at, step] of (symbol.steps ?? []).entries()) lines.push(`${"  ".repeat(depth + 1)}${at + 1}. ${step}`)
        if (symbol.throws?.length) lines.push(`${"  ".repeat(depth + 1)}throws: ${symbol.throws.join(", ")}`)
        lines.push(...symbolLines(symbol.members, depth + 1))
    }
    return lines
}

/**
 * One brief body per build area, from the blueprint after the user's removals: the files with
 * their symbols, and the items they build. The crew's brief format (crew-brief.md) wraps it.
 * With a phase of the slice plan, only that phase's pieces.
 */
export function planBriefs({ root, dir, slug, phase, slices }) {
    const plan = readPlan({ root, dir, slug })
    const review = getReview({ root, dir, slug })
    const nodes = buildGraph(plan)
    const { removed } = fall(nodes, removedByReview(review))
    const profile = readProfile({ root, dir })
    const cut = phase ? soundPhases({ root, dir, slug, slices }) : null
    if (cut) phaseScope(cut.phases, phase)
    const now = (id) => !cut || Boolean(cut.of.get(id)?.includes(phase))
    const areas = planAreas(plan, review).map(({ name, files }) => ({ name, files: files.filter((file) => now(`file:${file.path}`)) })).filter(({ files }) => files.length)
    return areas.map(({ name, files }) => {
        const own = files.flatMap((file) => [...(file.implements ?? []), ...fileSymbols(file).filter((entry) => now(entry.id)).flatMap(({ symbol }) => symbol.for ?? [])])
        // A table built earlier comes back in the phase that adds columns to it.
        const columns = cut && name === "data" ? [...nodes.values()].filter((node) => ["column", "state"].includes(node.type) && node.status !== "same" && now(node.id) && !now(`table:${node.item.table}`)).map((node) => node.id) : []
        const built = [...new Set([...own.filter((id) => now(id) || nodes.get(id)?.status === "same"), ...columns])].filter((id) => !removed.has(id))
        const lines = [`Area: ${name}`, `Blueprint: ${slug}.plan.json (${plan.title})`, ...(cut ? phaseLines(cut.phases.find((item) => item.id === phase), name, areas.map((area) => area.name)) : []), "", "Items (new unless marked):"]
        for (const id of built) {
            const node = nodes.get(id)
            if (!node) continue
            const item = node.item
            const detail = node.type === "table" ? ` - ${(item.columns ?? []).filter((column) => !removed.has(`column:${item.id}.${column.name}`) && (now(`column:${item.id}.${column.name}`) || nodes.get(`column:${item.id}.${column.name}`).status === "same")).map((column) => `${column.name} ${column.type ?? ""}`.trim()).join(", ")}`
                : node.type === "column" ? ` - ${item.type ?? ""}`
                : node.type === "endpoint" ? `${item.permission ? ` - permission ${item.permission}` : ""}${item.scope ? ` - scope ${item.scope}` : ""}${item.auth ? ` - auth ${item.auth}` : ""}${item.body ? ` - body ${item.body}` : ""}${item.returns ? ` - returns ${item.returns}` : ""}`
                    : node.type === "state" ? ` - ${(item.values ?? []).join(" | ")}; ${(item.transitions ?? []).map((transition) => `${transition.from} -> ${transition.to}${transition.by ? ` by ${transition.by}` : ""}`).join(", ")}`
                    : node.type === "sequence" ? ` - ${item.format ?? ""}${item.table ? ` in ${item.table}` : ""}${item.scope ? ` per ${item.scope}` : ""}${item.reset ? `, reset ${item.reset}` : ""}`
                    : node.type === "migration" ? `${item.file ? ` - ${item.file}` : ""}${item.for?.length ? ` - for ${item.for.join(", ")}` : ""}`
                    : item.doc ? ` - ${item.doc}` : ""
            lines.push(`- ${id}${node.status !== "new" ? ` (${node.status})` : ""}${detail}`)
        }
        lines.push("", "Files:")
        for (const file of files) {
            // A file created in an earlier phase is changed in this one.
            const action = cut && file.action === "create" && cut.of.get(`file:${file.path}`)[0] !== phase ? "change" : file.action
            lines.push(`- ${action} \`${file.path}\`${file.note ? ` - ${file.note}` : ""}`)
            // A parent stays when only some of its members are of this phase.
            const shown = (symbol, id) => now(id) || (symbol.members ?? []).some((member) => shown(member, `symbol:${symbol.name}.${member.name}`))
            const keep = (symbols, parent) => (symbols ?? []).filter((symbol) => !removed.has(parent ? `symbol:${parent}.${symbol.name}` : `symbol:${symbol.name}`) && shown(symbol, parent ? `symbol:${parent}.${symbol.name}` : `symbol:${symbol.name}`)).map((symbol) => ({ ...symbol, members: keep(symbol.members, symbol.name) }))
            lines.push(...symbolLines(keep(file.symbols, null)))
        }
        const changes = Object.entries(review).filter(([id, value]) => value.action === "change" && files.some((file) => id === `file:${file.path}` || fileSymbols(file).some((entry) => entry.id === id)))
        if (changes.length) lines.push("", "User changes to apply:", ...changes.map(([id, value]) => `- ${id}: ${value.note ?? ""}`))
        if (name === "ui") {
            // The components the blueprint's mocks use: the project's own, and the new ones.
            const mocks = new Set([plan.mock, ...(plan.screens ?? []).map((screen) => screen.mock)].filter(Boolean).map((mock) => `${mock.replace(/\.html$/, "")}.html`))
            const used = readJson(join(root, dir, "_kit", "components.json"), []).filter((entry) => (entry.usedBy ?? []).some((file) => mocks.has(file)))
            const mine = used.filter((entry) => entry.project)
            const fresh = used.filter((entry) => !entry.project)
            if (mine.length) lines.push("", "Project components the mocks use (use these, do not copy them):", ...mine.map((entry) => `- ${entry.name}: ${entry.project}`))
            if (fresh.length) lines.push("", `New components from the mocks (build them in ${profile.components?.dir ?? "the components folder"}${profile.components?.prefix ? ` with the ${profile.components.prefix} prefix` : ""}):`, ...fresh.map((entry) => `- ${entry.name}${entry.description ? ` - ${entry.description}` : ""} (mock: _kit/${entry.file})`))
        }
        const rules = (profile.rules ?? []).map((rule) => (rule.id ? `- ${rule.id}: ${RULES[rule.id] ?? ""}${rule.except?.length ? ` (except ${rule.except.join(", ")})` : ""}` : `- ${rule.text}`))
        if (rules.length) lines.push("", "Project rules:", ...rules)
        return { name, files: files.map((file) => file.path), text: lines.join("\n") }
    })
}

export function setPlanStatus({ root, dir, slug, status }) {
    if (!STATUSES.includes(status)) throw new Error(`Invalid status "${status}": use ${STATUSES.join(", ")}`)
    const p = planPaths(root, dir, slug)
    const registry = loadRegistry(p)
    planEntry(registry, slug).status = status
    writeJson(p.registry, registry)
    buildIndex({ root, dir })
    return status === "aprovada" ? recordReview({ root, dir, slug }) : []
}
