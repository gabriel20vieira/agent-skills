// A blueprint built phase by phase: which piece belongs to which phase of a slice plan
// (docs/slices/<date>-<slug>.json, written by the slice plugin). Each phase lists its pieces in
// `items` (blueprint ids); what hangs from them follows: a table's columns, a feature's pieces,
// the migrations, symbols and files that build them.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { buildGraph, fall, removedByReview } from "../assets/kit/plan.js"

/** The slice plan of a blueprint: the one named, or the only one whose source is this blueprint. */
export function findSlices({ root, dir, slug, slices }) {
    const found = []
    // docs/fases/ is the folder of the slice plugin's old name.
    for (const folder of ["slices", "fases"]) {
        const base = join(root, "docs", folder)
        if (!existsSync(base)) continue
        for (const file of readdirSync(base).filter((name) => /^\d{4}-\d{2}-\d{2}-.+\.json$/.test(name)).sort()) {
            const plan = JSON.parse(readFileSync(join(base, file), "utf8"))
            if (slices ? plan.slug === slices : plan.source?.blueprint === `${dir}/${slug}.plan.json`) found.push(plan)
        }
    }
    if (!found.length) throw new Error(slices ? `No slice plan "${slices}" in docs/slices/` : `No slice plan is from ${slug}.plan.json: cut it with the slice skill (slice.mjs new <slug> --from-plan ${slug}), or name one with --slices`)
    if (found.length > 1 && !slices) throw new Error(`Several slice plans are from ${slug}.plan.json (${found.map((plan) => plan.slug).join(", ")}): name one with --slices`)
    return found.at(-1)
}

/** The phases a phase stands on, itself included, and those already done. */
export function phaseScope(phases, id) {
    const byId = new Map(phases.map((phase) => [phase.id, phase]))
    if (!byId.has(id)) throw new Error(`No phase ${id} (${phases.map((phase) => phase.id).join(", ") || "the plan has none"})`)
    const scope = new Set()
    const walk = (at) => {
        if (scope.has(at) || !byId.has(at)) return
        scope.add(at)
        for (const dep of byId.get(at).dependsOn ?? []) walk(dep)
    }
    walk(id)
    for (const phase of phases) if (phase.status === "done") walk(phase.id)
    return scope
}

/**
 * Assigns every piece that changes to a phase. Returns `of` (id -> its phases; only a file can
 * have several, one per phase that writes symbols in it), problems and warnings.
 */
export function assignPhases(plan, review, phases) {
    const nodes = buildGraph(plan)
    const { removed } = fall(nodes, removedByReview(review))
    const order = new Map(phases.map((phase, index) => [phase.id, index]))
    const earliest = (ids) => ids.filter(Boolean).sort((a, b) => order.get(a) - order.get(b))[0] ?? null
    const problems = []
    const warnings = []
    const of = new Map()
    const one = (id) => of.get(id)?.[0] ?? null
    for (const phase of phases) {
        for (const id of phase.items ?? []) {
            if (!nodes.has(id)) problems.push(`${phase.id} has ${id}, which is not in the blueprint`)
            else if (removed.has(id)) problems.push(`${phase.id} has ${id}, which the user removed`)
            else if (of.has(id) && !id.startsWith("file:")) problems.push(`${id} is in ${one(id)} and in ${phase.id}`)
            else of.set(id, [...(of.get(id) ?? []), phase.id])
        }
    }
    const live = [...nodes.values()].filter((node) => !removed.has(node.id) && node.type !== "feature")
    const pieces = live.filter((node) => node.type !== "file")
    const parentOf = (node) => (["column", "state"].includes(node.type) ? `table:${node.item.table}` : node.type === "symbol" && node.item.parent ? node.id.slice(0, node.id.lastIndexOf(".")) : null)
    const byFeature = (node) => (node.feature ? one(`feature:${node.feature}`) : null)
    const rules = [
        // A feature of its own wins over the parent it lives in; then what it is for.
        (node) => (parentOf(node) && nodes.get(parentOf(node))?.feature !== node.feature ? byFeature(node) : null),
        (node) => (parentOf(node) ? one(parentOf(node)) : null),
        (node) => earliest([...node.soft].map(one)),
        byFeature,
    ]
    const settle = (rule) => {
        let changed = false
        for (const node of pieces) {
            if (of.has(node.id)) continue
            const phase = rule(node)
            if (phase) {
                of.set(node.id, [phase])
                changed = true
            }
        }
        return changed
    }
    const all = (node) => rules.reduce((phase, rule) => phase ?? rule(node), null)
    while (settle(all));
    // A helper symbol goes with the first one that uses it.
    const users = (node) => earliest(pieces.filter((other) => other.refs.has(node.id)).map((other) => one(other.id)))
    while (settle((node) => (node.type === "symbol" ? users(node) : null)) || settle(all));

    const files = live.filter((node) => node.type === "file")
    for (const file of files) {
        const inside = pieces.filter((node) => node.type === "symbol" && node.item.file === file.item.path)
        if (!of.has(file.id)) {
            const built = inside.length ? inside.filter((node) => node.status !== "same").map((node) => node.id) : [...file.soft]
            const found = [...new Set(built.map(one).filter(Boolean))].sort((a, b) => order.get(a) - order.get(b))
            const phase = found.length ? found : [byFeature(file)].filter(Boolean)
            if (phase.length) of.set(file.id, phase)
        }
        // What is left in the file goes with the first phase that writes it.
        for (const node of inside) if (!of.has(node.id) && one(file.id)) of.set(node.id, [one(file.id)])
    }

    for (const node of live) {
        // Flows are pictures of the other pieces, never built themselves.
        if (node.status === "same" || of.has(node.id) || node.type === "flow") continue
        const parent = parentOf(node)
        const inFile = node.type === "symbol" && nodes.get(`file:${node.item.file}`)?.status !== "same" && !of.has(`file:${node.item.file}`)
        if ((parent && nodes.get(parent)?.status !== "same" && !of.has(parent)) || inFile) continue
        problems.push(`${node.id} (${node.status}) is in no phase`)
    }
    for (const node of live) {
        for (const phase of node.type === "file" ? [] : of.get(node.id) ?? []) {
            const scope = phaseScope(phases.map((item) => ({ ...item, status: null })), phase)
            for (const id of node.deps) {
                const at = one(id)
                if (node.type !== "flow" && node.status !== "remove" && nodes.get(id)?.status === "new" && nodes.get(id).type !== "feature" && at && !scope.has(at)) problems.push(`${node.id} (${phase}) needs ${id}, built in ${at}: move one, or make ${phase} depend on ${at}`)
            }
            for (const id of node.refs) if (nodes.get(id)?.status === "new" && one(id) && !scope.has(one(id))) warnings.push(`${node.id} (${phase}) uses ${id}, built in ${one(id)}`)
        }
        if (node.type === "migration") {
            const spans = [...new Set([...node.soft].map(one).filter(Boolean))]
            if (spans.length > 1) problems.push(`${node.id} carries changes of ${spans.join(" and ")}: one migration per phase`)
        }
    }
    return { of, problems: [...new Set(problems)], warnings: [...new Set(warnings)] }
}

const LAYER_AREA = { db: "data", logic: "api", api: "api", permissions: "api", ui: "ui", i18n: "ui" }

/** The phase's own lines for an area's brief: what it is for and its tasks. */
export function phaseLines(phase, area, areas) {
    const lines = [`Phase: ${phase.id} ${phase.title} (only this phase; the pieces of later ones stay out)`]
    if (phase.goal) lines.push(`Goal: ${phase.goal}`)
    if (phase.flag) lines.push(`Hidden behind: ${phase.flag}`)
    if (phase.doneWhen?.length) lines.push("Done when:", ...phase.doneWhen.map((item) => `- ${item}`))
    // A task with no area of its own (docs, tests, or no file there) goes to every brief.
    const tasks = Object.entries(phase.layers ?? {}).flatMap(([layer, list]) => {
        const home = LAYER_AREA[layer]
        if (home && areas.includes(home) && home !== area) return []
        return (list ?? []).filter((task) => task.status !== "done").map((task) => `- ${layer}: ${task.task}${task.kind ? ` (${task.kind})` : ""}`)
    })
    if (tasks.length) lines.push("Tasks:", ...tasks)
    return lines
}
