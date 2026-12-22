// The project's decision register: docs/decisions/register.json, the source, and register.md,
// generated from it. One register per project, written by every plugin that settles something
// with the user. The refine and atelier plugins install on their own, so each ships this same
// file: change both copies together (their plugin.test.mjs compares them).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

const today = () => new Date().toISOString().slice(0, 10)
/** Lowercase, no accents: "Permissões" and "permissoes" match. */
const fold = (text) => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

export const registerPaths = (root) => ({
    json: join(root, "docs", "decisions", "register.json"),
    md: join(root, "docs", "decisions", "register.md"),
})

export function readRegister(root) {
    const path = registerPaths(root).json
    return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : { decisions: [] }
}

function nextDecisionId(register, date) {
    const prefix = `D-${date}-`
    const used = register.decisions.filter((item) => item.id.startsWith(prefix)).map((item) => Number(item.id.slice(prefix.length)))
    return `${prefix}${String(Math.max(0, ...used) + 1).padStart(2, "0")}`
}

/** Adds a decision; the ones it supersedes stay in the register, marked. */
export function recordDecision({ root, topic = [], statement, why = "", source, supersedes = [], date = today() }) {
    if (!statement) throw new Error("a decision needs a statement")
    const register = readRegister(root)
    const replaced = [...new Set(supersedes)]
    for (const old of replaced) if (!register.decisions.some((item) => item.id === old)) throw new Error(`--supersedes ${old}: no such decision in the register`)
    const decision = { id: nextDecisionId(register, date), date, topic, statement, why, source, status: "active", ...(replaced.length ? { supersedes: replaced } : {}) }
    for (const old of replaced) Object.assign(register.decisions.find((item) => item.id === old), { status: "superseded", supersededBy: decision.id })
    register.decisions.push(decision)
    const path = registerPaths(root).json
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, JSON.stringify(register, null, 4) + "\n")
    writeRegisterMd(root, register)
    return decision
}

/**
 * Records what was decided at one source (a blueprint piece, a mock's choice). Said again the
 * same, nothing changes (null); said differently, it supersedes what that source decided before.
 */
export function recordFromSource({ root, ...decision }) {
    const before = readRegister(root).decisions.filter((item) => item.status === "active" && item.source === decision.source)
    if (before.some((item) => item.statement === decision.statement)) return null
    return recordDecision({ root, ...decision, supersedes: before.map((item) => item.id) })
}

/** Decisions about these words (topic or statement), active first, then the superseded ones. */
export function recall({ root, words }) {
    const terms = words.map(fold).filter(Boolean)
    const hit = (item) => terms.every((term) => [...(item.topic ?? []), item.statement, item.why].some((field) => fold(field).includes(term)))
    const found = readRegister(root).decisions.filter(hit)
    return { active: found.filter((item) => item.status === "active"), superseded: found.filter((item) => item.status !== "active") }
}

export function recallText(result) {
    const line = (item) => `- ${item.id} (${item.date}${item.topic?.length ? `, ${item.topic.join(", ")}` : ""}): ${item.statement}${item.why ? ` — porque ${item.why}` : ""}${item.supersededBy ? ` [substituída por ${item.supersededBy}]` : ""}\n  fonte: ${item.source}`
    if (!result.active.length && !result.superseded.length) return "(sem decisões sobre isto)"
    return [
        ...(result.active.length ? ["Ativas:", ...result.active.map(line)] : []),
        ...(result.superseded.length ? ["Substituídas:", ...result.superseded.map(line)] : []),
    ].join("\n")
}

/** docs/decisions/register.md: active decisions by topic, then the superseded ones. */
export function registerMd(register) {
    const cell = (text) => String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ")
    const active = register.decisions.filter((item) => item.status === "active")
    const old = register.decisions.filter((item) => item.status !== "active")
    const byTopic = new Map()
    for (const item of active) {
        const topic = item.topic?.[0] ?? "geral"
        if (!byTopic.has(topic)) byTopic.set(topic, [])
        byTopic.get(topic).push(item)
    }
    const lines = [
        "# Registo de decisões",
        "",
        "> Decisões tomadas neste projeto (sessões de refine, mocks e plantas): as ativas por tema e as que foram substituídas. Gerado a partir de `register.json`; não editar à mão.",
        "",
        `Updated: ${register.decisions.map((item) => item.date).sort().at(-1) ?? today()}`,
        "",
    ]
    for (const [topic, items] of [...byTopic.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        lines.push(`## ${topic}`, "", "| Id | Data | Decisão | Porquê | Fonte |", "|---|---|---|---|---|")
        for (const item of items) lines.push(`| ${item.id} | ${item.date} | ${cell(item.statement)} | ${cell(item.why)} | ${cell(item.source)} |`)
        lines.push("")
    }
    if (old.length) {
        lines.push("## Substituídas", "", "| Id | Data | Decisão | Substituída por |", "|---|---|---|---|")
        for (const item of old) lines.push(`| ${item.id} | ${item.date} | ${cell(item.statement)} | ${item.supersededBy ?? ""} |`)
        lines.push("")
    }
    if (!active.length && !old.length) lines.push("Ainda não há decisões.", "")
    return lines.join("\n")
}

export function writeRegisterMd(root, register = readRegister(root)) {
    mkdirSync(dirname(registerPaths(root).md), { recursive: true })
    writeFileSync(registerPaths(root).md, registerMd(register))
}

export function checkRegister(register) {
    const problems = []
    const ids = new Set()
    for (const item of register.decisions ?? []) {
        if (ids.has(item.id)) problems.push(`duplicate decision ${item.id}`)
        ids.add(item.id)
        if (!item.statement) problems.push(`${item.id} has no statement`)
        if (!["active", "superseded"].includes(item.status)) problems.push(`${item.id}: invalid status "${item.status}"`)
    }
    const byId = new Map()
    for (const item of register.decisions ?? []) if (!byId.has(item.id)) byId.set(item.id, item)
    for (const item of register.decisions ?? []) {
        for (const old of item.supersedes ?? []) {
            const entry = byId.get(old)
            if (!entry) problems.push(`${item.id} supersedes ${old}, which is not in the register`)
            else if (entry.status === "active") problems.push(`${old} is superseded by ${item.id} but still active`)
        }
        if (item.status === "superseded" && !byId.has(item.supersededBy)) problems.push(`${item.id} is superseded by ${item.supersededBy ?? "nothing"}, which is not in the register`)
    }
    return { problems }
}
