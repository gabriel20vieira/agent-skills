#!/usr/bin/env node
// refine: refine an idea for a change in rounds, keep every decision in a register, close when
// nothing is open. Runs in the project folder (process.cwd()) and touches only docs/refine/ and
// docs/decisions/register.{json,md}.
//
//   node refine.mjs new <slug> --title "..." [--idea "..."]
//   node refine.mjs round <slug> --file <round.json>
//   node refine.mjs answer <slug> <P1.2> (--option <id> | --text "...") [--note "..."] [--statement "..."] [--supersedes D-...]
//   node refine.mjs status <slug>
//   node refine.mjs recall <words...>
//   node refine.mjs register
//   node refine.mjs check [<slug>]
//   node refine.mjs close <slug>
//   node refine.mjs list
//   node refine.mjs page <slug> [--out <file.html>]
//   node refine.mjs serve <slug> [--port 8790]
//   node refine.mjs hints
//   node refine.mjs brief <slug> [--out <file.md>]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { renderPage } from "./page.mjs"
import { startServer } from "./serve.mjs"

export const PIECE_STATES = ["same", "change", "new", "remove"]
export const CONTRADICTION_KINDS = ["docs-code", "request-request", "request-register", "decision-decision"]
const SLUG = /^[a-z0-9][a-z0-9-]*$/
const LABEL = { same: "existe", change: "muda", new: "nova", remove: "sai" }

const today = () => new Date().toISOString().slice(0, 10)
const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback)
function writeJson(path, value) {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, JSON.stringify(value, null, 4) + "\n")
}
/** Lowercase, no accents: "Permissões" and "permissoes" match. */
const fold = (text) => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

/** docs/refine/, or docs/lapidar/ in a project that only has that one (the plugin's old name). */
function sessionsDir(root) {
    const current = join(root, "docs", "refine")
    const legacy = join(root, "docs", "lapidar")
    return existsSync(current) || !existsSync(legacy) ? current : legacy
}

export const paths = (root) => ({
    sessions: sessionsDir(root),
    register: join(root, "docs", "decisions", "register.json"),
    registerMd: join(root, "docs", "decisions", "register.md"),
})

// ---- sessions -------------------------------------------------------------------------------

/** The file of a session: docs/refine/<date>-<slug>.json (the newest when several match). */
export function sessionFile(root, slug) {
    const dir = paths(root).sessions
    const files = existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith(`-${slug}.json`) || file === `${slug}.json`).sort() : []
    if (!files.length) throw new Error(`No refine session "${slug}" in docs/refine/`)
    return join(dir, files.at(-1))
}

/** The session file as written in the register's sources: docs/<folder>/<file>. */
export const sessionRel = (root, slug) => sessionFile(root, slug).split(/[\\/]/).slice(-3).join("/")

export const readSession = (root, slug) => JSON.parse(readFileSync(sessionFile(root, slug), "utf8"))
const saveSession = (root, session) => writeJson(sessionFile(root, session.slug), session)

export function newSession({ root, slug, title, idea = "", date = today() }) {
    if (!SLUG.test(slug ?? "")) throw new Error(`Invalid slug "${slug}": use lowercase letters, digits and dashes`)
    if (!title) throw new Error("new needs --title")
    const dir = paths(root).sessions
    if (existsSync(dir) && readdirSync(dir).some((file) => file.endsWith(`-${slug}.json`))) throw new Error(`Refine session "${slug}" already exists`)
    const file = join(dir, `${date}-${slug}.json`)
    writeJson(file, { title, slug, date, idea, status: "open", rounds: [] })
    return { file }
}

const allQuestions = (session) => session.rounds.flatMap((round) => round.questions ?? [])
const allContradictions = (session) => session.rounds.flatMap((round) => round.contradictions ?? [])
const answered = (question) => Boolean(question.answer)

/** A contradiction is resolved by an answer to the question named in resolvedBy. */
export function contradictionOpen(session, contradiction) {
    if (contradiction.status === "resolved") return false
    const question = allQuestions(session).find((item) => item.id === contradiction.resolvedBy)
    return !question || !answered(question)
}

/** Adds a round. Ids are given here (P<n>.<i>, C<n>.<i>) unless the round brings its own. */
export function addRound({ root, slug, round, date = today() }) {
    const session = readSession(root, slug)
    if (session.status === "closed") throw new Error(`Refine session "${slug}" is closed`)
    const n = session.rounds.length + 1
    const next = {
        n,
        date,
        summary: round.summary ?? "",
        pieces: round.pieces ?? [],
        contradictions: (round.contradictions ?? []).map((item, index) => ({ id: item.id ?? `C${n}.${index + 1}`, ...item })),
        alternatives: round.alternatives ?? [],
        forgotten: round.forgotten ?? [],
        neighbours: round.neighbours ?? [],
        diagrams: round.diagrams ?? [],
        questions: (round.questions ?? []).map((item, index) => ({ id: item.id ?? `P${n}.${index + 1}`, ...item, answer: null })),
    }
    const problems = checkSession({ ...session, rounds: [...session.rounds, next] }, readRegister(root)).problems
    if (problems.length) throw new Error(`Round not added:\n${problems.map((line) => `- ${line}`).join("\n")}`)
    session.rounds.push(next)
    saveSession(root, session)
    return next
}

// ---- register -------------------------------------------------------------------------------

export const readRegister = (root) => readJson(paths(root).register, { decisions: [] })

function nextDecisionId(register, date) {
    const prefix = `D-${date}-`
    const used = register.decisions.filter((item) => item.id.startsWith(prefix)).map((item) => Number(item.id.slice(prefix.length)))
    return `${prefix}${String(Math.max(0, ...used) + 1).padStart(2, "0")}`
}

/** Records the answer to a question and turns it into a decision of the register. */
export function answerQuestion({ root, slug, id, option, text, note = "", statement, supersedes = [], via, date = today() }) {
    const session = readSession(root, slug)
    if (session.status === "closed") throw new Error(`Refine session "${slug}" is closed`)
    const question = allQuestions(session).find((item) => item.id === id)
    if (!question) throw new Error(`No question ${id} in "${slug}"`)
    const chosen = option ? (question.options ?? []).find((item) => item.id === option) : null
    if (option && !chosen) throw new Error(`${id} has no option "${option}" (${(question.options ?? []).map((item) => item.id).join(", ")})`)
    if (!option && !text) throw new Error("answer needs --option or --text")
    const register = readRegister(root)
    const replaced = [...new Set([...(chosen?.supersedes ?? []), ...supersedes])]
    for (const old of replaced) {
        const entry = register.decisions.find((item) => item.id === old)
        if (!entry) throw new Error(`--supersedes ${old}: no such decision in the register`)
    }
    // Answering again replaces the earlier answer's decision.
    const previous = question.answer?.decision ? register.decisions.find((item) => item.id === question.answer.decision) : null
    const decisionId = nextDecisionId(register, date)
    const decision = {
        id: decisionId,
        date,
        topic: question.topic ?? [],
        statement: statement ?? chosen?.statement ?? chosen?.label ?? text,
        why: note || chosen?.why || "",
        source: `${sessionRel(root, slug)}#${id}`,
        status: "active",
        ...(replaced.length || previous ? { supersedes: [...replaced, ...(previous ? [previous.id] : [])] } : {}),
    }
    for (const old of decision.supersedes ?? []) {
        const entry = register.decisions.find((item) => item.id === old)
        entry.status = "superseded"
        entry.supersededBy = decisionId
    }
    register.decisions.push(decision)
    writeJson(paths(root).register, register)
    writeRegisterMd(root, register)
    question.answer = { ...(option ? { option } : { text }), ...(note ? { note } : {}), date, decision: decisionId, ...(via ? { via, seen: false } : {}) }
    saveSession(root, session)
    return decision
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
        "> Decisões tomadas nas sessões de refine deste projeto: as ativas por tema e as que foram substituídas. Gerado por `refine.mjs register` a partir de `register.json`; não editar à mão.",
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
    mkdirSync(dirname(paths(root).registerMd), { recursive: true })
    writeFileSync(paths(root).registerMd, registerMd(register))
}

// ---- check, status, close, list -------------------------------------------------------------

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

export function checkSession(session, register = { decisions: [] }) {
    const problems = []
    const warnings = []
    if (!session.title) problems.push("missing title")
    const seen = new Set()
    const claim = (id) => {
        if (seen.has(id)) problems.push(`duplicate id ${id}`)
        seen.add(id)
    }
    const questions = new Set(allQuestions(session).map((item) => item.id))
    const decisions = new Set((register.decisions ?? []).map((item) => item.id))
    for (const round of session.rounds ?? []) {
        for (const piece of round.pieces ?? []) {
            if (!piece.name) problems.push(`round ${round.n}: a piece without name`)
            if (!PIECE_STATES.includes(piece.state)) problems.push(`round ${round.n}: piece ${piece.name} has state "${piece.state}" (${PIECE_STATES.join(", ")})`)
            if (piece.state !== "new" && !piece.source) warnings.push(`round ${round.n}: piece ${piece.name} says what exists without a source`)
        }
        for (const diagram of round.diagrams ?? []) if (!diagram.mermaid) problems.push(`round ${round.n}: diagram "${diagram.title ?? ""}" has no mermaid`)
        for (const item of round.contradictions ?? []) {
            claim(item.id)
            if (!CONTRADICTION_KINDS.includes(item.kind)) problems.push(`${item.id}: kind "${item.kind}" (${CONTRADICTION_KINDS.join(", ")})`)
            if (!item.a?.text || !item.b?.text) problems.push(`${item.id} needs both sides (a and b, each with text)`)
            if (item.resolvedBy && !questions.has(item.resolvedBy)) problems.push(`${item.id} is resolved by ${item.resolvedBy}, which is not a question`)
            if (!item.resolvedBy && item.status !== "resolved") warnings.push(`${item.id} has no question to resolve it (resolvedBy)`)
            if (item.kind === "request-register" && item.decision && !decisions.has(item.decision)) problems.push(`${item.id} names decision ${item.decision}, which is not in the register`)
        }
        for (const question of round.questions ?? []) {
            claim(question.id)
            if (!question.question) problems.push(`${question.id} has no question`)
            if (!question.why) warnings.push(`${question.id} does not say why it matters`)
            const options = question.options ?? []
            const optionIds = new Set()
            for (const option of options) {
                if (optionIds.has(option.id)) problems.push(`${question.id}: duplicate option ${option.id}`)
                optionIds.add(option.id)
                for (const old of option.supersedes ?? []) if (!decisions.has(old)) problems.push(`${question.id} option ${option.id} supersedes ${old}, which is not in the register`)
            }
            if (options.length && options.filter((option) => option.recommended).length !== 1) warnings.push(`${question.id}: mark exactly one recommended option`)
            if (question.answer?.option && !optionIds.has(question.answer.option)) problems.push(`${question.id} is answered with option ${question.answer.option}, which it does not have`)
        }
    }
    return { problems: [...new Set(problems)], warnings: [...new Set(warnings)] }
}

export function sessionStatus(session) {
    const open = allQuestions(session).filter((item) => !answered(item))
    const contradictions = allContradictions(session).filter((item) => contradictionOpen(session, item))
    return { status: session.status, rounds: session.rounds.length, open, contradictions, answered: allQuestions(session).filter(answered) }
}

/** Answers given in the browser that the agent has not seen yet; marks them seen. */
export function takeBrowserAnswers(root, slug) {
    const session = readSession(root, slug)
    const fresh = allQuestions(session).filter((item) => item.answer?.via === "browser" && item.answer.seen === false)
    if (!fresh.length) return []
    for (const item of fresh) item.answer.seen = true
    saveSession(root, session)
    return fresh
}

export function statusText(session, fresh = []) {
    const state = sessionStatus(session)
    const lines = [`${session.title} (${session.slug}): ${session.status === "closed" ? "fechada" : "aberta"}, ${state.rounds} ronda(s)`]
    lines.push(state.open.length ? `Perguntas abertas: ${state.open.map((item) => `${item.id} ${item.question}`).join("; ")}` : "Perguntas abertas: nenhuma")
    lines.push(state.contradictions.length ? `Contradições por resolver: ${state.contradictions.map((item) => item.id).join(", ")}` : "Contradições por resolver: nenhuma")
    const last = session.rounds.at(-1)
    if (last?.pieces?.length) lines.push("Peças (última ronda):", ...last.pieces.map((piece) => `- ${piece.name}: ${LABEL[piece.state] ?? piece.state}${piece.want ? ` → ${piece.want}` : ""}`))
    if (fresh.length) lines.push("Respostas novas do browser:", ...fresh.map((item) => `- ${item.id} → ${item.answer.option ?? `"${item.answer.text}"`}${item.answer.note ? ` (${item.answer.note})` : ""} = ${item.answer.decision}`))
    if (state.answered.length) lines.push("Respondidas:", ...state.answered.map((item) => `- ${item.id} → ${item.answer.option ?? item.answer.text} (${item.answer.decision})`))
    return lines.join("\n")
}

export function closeSession({ root, slug, date = today() }) {
    const session = readSession(root, slug)
    const state = sessionStatus(session)
    const register = readRegister(root)
    const problems = [
        ...(session.rounds.length ? [] : ["no rounds yet"]),
        ...state.open.map((item) => `open question ${item.id}`),
        ...state.contradictions.map((item) => `unresolved contradiction ${item.id}`),
        ...checkSession(session, register).problems,
        ...checkRegister(register).problems,
    ]
    if (problems.length) throw new Error(`Cannot close "${slug}":\n${problems.map((line) => `- ${line}`).join("\n")}`)
    session.status = "closed"
    session.closed = date
    saveSession(root, session)
    writeRegisterMd(root, register)
    const source = `${sessionRel(root, slug)}#`
    const decisions = register.decisions.filter((item) => item.source.startsWith(source))
    return { session, decisions }
}

export function listSessions(root) {
    const dir = paths(root).sessions
    if (!existsSync(dir)) return []
    return readdirSync(dir).filter((file) => file.endsWith(".json")).sort().map((file) => {
        const session = readJson(join(dir, file), {})
        const state = sessionStatus({ rounds: [], ...session })
        return { file, slug: session.slug, title: session.title, status: session.status, rounds: state.rounds, open: state.open.length + state.contradictions.length }
    })
}

// ---- atelier ------------------------------------------------------------------------------

/** The atelier's project profile (docs/mocks/project.json), when the project has one. */
export const readProfile = (root) => readJson(join(root, "docs", "mocks", "project.json"), null)

/** What the profile says must not be forgotten in this project: the items of forgotten.md that apply. */
export function profileHints(profile) {
    if (!profile) return []
    const hints = []
    const rules = new Set((profile.rules ?? []).map((rule) => rule.id))
    if (profile.permissions || rules.has("endpoint-permission")) hints.push({ item: "permissões", why: `cada endpoint verifica uma permissão${profile.permissions?.file ? ` (matriz em ${profile.permissions.file})` : ""}${profile.permissions?.roles?.length ? `; papéis: ${profile.permissions.roles.join(", ")}` : ""}` })
    if (profile.tenant) hints.push({ item: "âmbito por empresa", why: `dados por ${profile.tenant.table ?? "empresa"} (${profile.tenant.column ?? "coluna"})${profile.tenant.param ? `, rotas sob [${profile.tenant.param}]` : ""}; únicos por empresa` })
    if (profile.encryption) hints.push({ item: "dados cifrados", why: `campos pessoais com ${profile.encryption.types.join(", ")}${profile.encryption.backupList ? `; na lista do backup (${profile.encryption.backupList})` : ""}` })
    const kind = profile.migrations?.kind
    if (kind && kind !== "none") hints.push({ item: "migrações", why: `${kind}${profile.migrations.dir ? ` em ${profile.migrations.dir}` : ""}${profile.migrations.pattern ? ` (${profile.migrations.pattern})` : ""}` })
    const tests = (profile.checks ?? []).some((command) => /\btest\b/.test(command))
    hints.push({ item: "testes", why: tests ? "o projeto tem testes: que comportamento fica preso por um teste?" : "o projeto não tem testes: a verificação é typecheck e build, não pedir testes" })
    if (profile.components?.dir) hints.push({ item: "componentes do projeto", why: `ecrãs novos usam ${profile.components.dir}${profile.components.prefix ? ` (prefixo ${profile.components.prefix})` : ""}` })
    for (const rule of profile.rules ?? []) if (rule.text) hints.push({ item: `regra ${rule.id}`, why: rule.text })
    return hints
}

/** A brief for the atelier from a closed (or settled) refine session: what, decisions, pieces. */
export function atelierBrief(root, slug) {
    const session = readSession(root, slug)
    const rel = sessionRel(root, slug)
    const decisions = readRegister(root).decisions.filter((item) => item.status === "active" && item.source.startsWith(`${rel}#`))
    const pieces = new Map()
    for (const round of session.rounds) for (const piece of round.pieces ?? []) pieces.set(piece.name, piece)
    const groups = { new: "Novo", change: "Muda", remove: "Sai", same: "Fica igual" }
    const lines = [`# Brief: ${session.title}`, "", `Da sessão de refine \`${rel}\`${session.status === "closed" ? ` (fechada em ${session.closed})` : " (ainda aberta)"}.`, ""]
    if (session.idea) lines.push("## O que se pretende", "", session.idea, "")
    if (decisions.length) lines.push("## Decisões", "", ...decisions.map((item) => `- ${item.id}: ${item.statement}${item.why ? ` (porque ${item.why})` : ""}`), "")
    for (const [state, label] of Object.entries(groups)) {
        const list = [...pieces.values()].filter((piece) => piece.state === state)
        if (list.length) lines.push(`## ${label}`, "", ...list.map((piece) => `- \`${piece.name}\`${piece.want && state !== "same" ? `: ${piece.want}` : piece.now ? `: ${piece.now}` : ""}${piece.source ? ` (${piece.source})` : ""}`), "")
    }
    const forgotten = session.rounds.flatMap((round) => round.forgotten ?? [])
    if (forgotten.length) lines.push("## Não esquecer", "", ...forgotten.map((item) => `- ${item.item}: ${item.why}`), "")
    return lines.join("\n")
}

// ---- cli ------------------------------------------------------------------------------------

const USAGE = "Usage: refine.mjs hints | brief <slug> [--out <file.md>] | page <slug> [--out <file.html>] | serve <slug> [--port 8790] | new <slug> --title \"...\" [--idea \"...\"] | round <slug> --file <round.json> | answer <slug> <P1.2> (--option <id> | --text \"...\") [--note \"...\"] [--statement \"...\"] [--supersedes D-...] | status <slug> | recall <words...> | register | check [<slug>] | close <slug> | list"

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
        const value = argv[index + 1]
        if (value === undefined || value.startsWith("--")) throw new Error(`--${key} needs a value\n${USAGE}`)
        options[key] = options[key] ? [options[key], value].flat() : value
        index++
    }
    return { words, options }
}

export function main(argv, root = process.cwd()) {
    const { words, options } = parse(argv)
    const [command, ...rest] = words
    const out = []
    const print = (text) => out.push(text)
    let code = 0
    switch (command) {
        case "new": {
            const { file } = newSession({ root, slug: rest[0], title: options.title, idea: options.idea })
            print(`Wrote ${file}`)
            break
        }
        case "round": {
            if (!options.file) throw new Error(`round needs --file\n${USAGE}`)
            const round = addRound({ root, slug: rest[0], round: JSON.parse(readFileSync(resolve(root, options.file), "utf8")) })
            print(`Round ${round.n}: ${round.questions.map((item) => item.id).join(", ") || "no questions"}${round.contradictions.length ? `; contradictions ${round.contradictions.map((item) => item.id).join(", ")}` : ""}`)
            break
        }
        case "answer": {
            const decision = answerQuestion({ root, slug: rest[0], id: rest[1], option: options.option, text: options.text, note: options.note, statement: options.statement, supersedes: [options.supersedes ?? []].flat() })
            print(`${decision.id}: ${decision.statement}${decision.supersedes ? ` (substitui ${decision.supersedes.join(", ")})` : ""}`)
            break
        }
        case "status": {
            const fresh = takeBrowserAnswers(root, rest[0])
            print(statusText(readSession(root, rest[0]), fresh))
            break
        }
        case "hints": {
            const profile = readProfile(root)
            if (!profile) {
                print("Sem perfil do atelier (docs/mocks/project.json): usa a lista geral de references/forgotten.md.")
                break
            }
            for (const hint of profileHints(profile)) print(`- ${hint.item}: ${hint.why}`)
            break
        }
        case "brief": {
            const text = atelierBrief(root, rest[0])
            if (!options.out) {
                print(text)
                break
            }
            const out = resolve(root, options.out)
            mkdirSync(dirname(out), { recursive: true })
            writeFileSync(out, text)
            print(`Wrote ${out}`)
            break
        }
        case "page": {
            const html = renderPage({ session: readSession(root, rest[0]), register: readRegister(root) })
            const out = resolve(root, options.out ?? sessionFile(root, rest[0]).replace(/\.json$/, ".html"))
            mkdirSync(dirname(out), { recursive: true })
            writeFileSync(out, html)
            print(`Wrote ${out}`)
            break
        }
        case "recall":
            if (!rest.length) throw new Error(`recall needs words\n${USAGE}`)
            print(recallText(recall({ root, words: rest })))
            break
        case "register":
            writeRegisterMd(root)
            print(`Wrote ${paths(root).registerMd}`)
            break
        case "check": {
            const register = readRegister(root)
            const problems = [...checkRegister(register).problems.map((line) => `register: ${line}`)]
            const warnings = []
            const slugs = rest[0] ? [rest[0]] : listSessions(root).map((item) => item.slug)
            for (const slug of slugs) {
                const result = checkSession(readSession(root, slug), register)
                problems.push(...result.problems.map((line) => `${slug}: ${line}`))
                warnings.push(...result.warnings.map((line) => `${slug}: ${line}`))
            }
            for (const line of problems) print(`problem: ${line}`)
            for (const line of warnings) print(`warning: ${line}`)
            print(problems.length ? `${problems.length} problems` : "Refine OK")
            code = problems.length ? 1 : 0
            break
        }
        case "close": {
            const { decisions } = closeSession({ root, slug: rest[0] })
            print(`Closed ${rest[0]}: ${decisions.length} decisions in docs/decisions/register.json`)
            break
        }
        case "list":
            for (const item of listSessions(root)) print(`${item.slug}\t${item.status}\t${item.rounds} ronda(s)\t${item.open} em aberto\t${item.title}`)
            break
        default:
            throw new Error(USAGE)
    }
    return { code, text: out.join("\n") }
}

/** Serves the page of a refine session; answers in the browser are recorded like `answer`. */
export function serveSession({ root, slug, port = 8790 }) {
    readSession(root, slug)
    const state = () => ({ session: readSession(root, slug), register: readRegister(root) })
    return startServer({
        port,
        state,
        render: () => renderPage({ ...state(), live: true }),
        answer: (body) => {
            const allowed = { id: body.id, option: body.option, text: body.text, note: body.note }
            for (const [key, value] of Object.entries(allowed)) if (value !== undefined && typeof value !== "string") throw new Error(`${key} must be text`)
            answerQuestion({ root, slug, ...allowed, via: "browser" })
            return state()
        },
    })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const argv = process.argv.slice(2)
    if (argv[0] === "serve") {
        const { words, options } = parse(argv)
        serveSession({ root: process.cwd(), slug: words[1], port: Number(options.port ?? 8790) })
            .then(({ url }) => console.log(`Refine session "${words[1]}" at ${url} (Ctrl+C to stop)`))
            .catch((error) => {
                console.error(error.message)
                process.exit(1)
            })
    } else try {
        const { code, text } = main(argv)
        if (text) console.log(text)
        process.exit(code)
    } catch (error) {
        console.error(error.message)
        process.exit(1)
    }
}
