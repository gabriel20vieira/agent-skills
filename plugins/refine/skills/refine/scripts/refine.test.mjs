// node --test plugins/refine/skills/refine/scripts/refine.test.mjs
import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"
import { addRound, answerQuestion, checkSession, closeSession, listSessions, main, newSession, readSession } from "./refine.mjs"
import { checkRegister, readRegister, recall, recordFromSource, registerMd } from "./register.mjs"

const tmp = mkdtempSync(join(tmpdir(), "refine-"))
after(() => rmSync(tmp, { recursive: true, force: true }))
let count = 0
const project = () => join(tmp, `p${++count}`)

const ROUND = {
    summary: "Anular vendas",
    pieces: [
        { name: "POST /vendas/:id/anular", state: "change", now: "só admin", want: "operador no próprio dia", source: "server/api/vendas/[id]/anular.post.ts:12" },
        { name: "vendas.anulada_por", state: "new", want: "quem anulou" },
    ],
    contradictions: [{
        kind: "docs-code",
        a: { text: "Os docs dizem que o operador já anula", source: "docs/domain/vendas.md:20" },
        b: { text: "O código só deixa o admin", source: "server/utils/permissions.ts:30" },
        likely: "b",
        why: "o código é o que corre",
        resolvedBy: "P1.1",
    }],
    forgotten: [{ item: "stock", why: "anular devolve o stock" }],
    questions: [
        {
            question: "Quem pode anular?",
            why: "decide a permissão vendas:update do operador",
            topic: ["vendas", "anular"],
            options: [
                { id: "a", label: "Só o admin", statement: "Só o admin anula vendas." },
                { id: "b", label: "Operador no próprio dia", statement: "O operador anula vendas do próprio dia.", recommended: true },
            ],
        },
        { question: "Fica registo de quem anulou?", why: "auditoria", topic: ["vendas"], options: [{ id: "a", label: "Sim", recommended: true }, { id: "b", label: "Não" }] },
    ],
}

test("a refine session: new, round with ids, answers become decisions, close", () => {
    const root = project()
    const { file } = newSession({ root, slug: "anular-vendas", title: "Anular vendas", date: "2026-12-16" })
    assert.ok(file.endsWith(join("docs", "refine", "2026-12-16-anular-vendas.json")))
    assert.throws(() => newSession({ root, slug: "anular-vendas", title: "x" }), /already exists/)
    assert.throws(() => closeSession({ root, slug: "anular-vendas" }), /no rounds yet/)
    const round = addRound({ root, slug: "anular-vendas", round: ROUND, date: "2026-12-16" })
    assert.deepEqual(round.questions.map((item) => item.id), ["P1.1", "P1.2"])
    assert.equal(round.contradictions[0].id, "C1.1")
    assert.throws(() => closeSession({ root, slug: "anular-vendas" }), /open question P1\.1[\s\S]*unresolved contradiction C1\.1/)

    const decision = answerQuestion({ root, slug: "anular-vendas", id: "P1.1", option: "b", note: "erros de caixa corrigem-se no dia", date: "2026-12-16" })
    assert.equal(decision.id, "D-2026-12-16-01")
    assert.equal(decision.statement, "O operador anula vendas do próprio dia.")
    assert.equal(decision.why, "erros de caixa corrigem-se no dia")
    assert.equal(decision.source, "docs/refine/2026-12-16-anular-vendas.json#P1.1")
    assert.deepEqual(decision.topic, ["vendas", "anular"])
    assert.throws(() => answerQuestion({ root, slug: "anular-vendas", id: "P1.2", option: "z" }), /no option "z"/)
    answerQuestion({ root, slug: "anular-vendas", id: "P1.2", option: "a", date: "2026-12-16" })

    const { decisions } = closeSession({ root, slug: "anular-vendas", date: "2026-12-16" })
    assert.equal(decisions.length, 2)
    assert.equal(readSession(root, "anular-vendas").status, "closed")
    assert.throws(() => addRound({ root, slug: "anular-vendas", round: ROUND }), /closed/)
    assert.match(readFileSync(join(root, "docs", "decisions", "register.md"), "utf8"), /## vendas[\s\S]*O operador anula vendas do próprio dia\./)
    assert.deepEqual(listSessions(root).map((item) => [item.slug, item.status, item.open]), [["anular-vendas", "closed", 0]])
})

test("superseding: an option or --supersedes marks the old decision, never deletes it, and recall finds both", () => {
    const root = project()
    newSession({ root, slug: "a", title: "A", date: "2026-11-02" })
    addRound({ root, slug: "a", round: { questions: [{ question: "Quem anula?", why: "x", topic: ["vendas", "anular"], options: [{ id: "a", label: "Só o admin", statement: "Só o admin anula vendas.", recommended: true }] }] }, date: "2026-11-02" })
    const old = answerQuestion({ root, slug: "a", id: "P1.1", option: "a", note: "mexe no stock", date: "2026-11-02" })
    newSession({ root, slug: "b", title: "B", date: "2026-12-16" })
    addRound({ root, slug: "b", round: {
        contradictions: [{ kind: "request-register", decision: old.id, a: { text: "Pedes que o operador anule" }, b: { text: "Só o admin anula", source: old.id }, resolvedBy: "P1.1" }],
        questions: [{ question: "Fica o novo?", why: "substitui a decisão antiga", topic: ["vendas"], options: [{ id: "novo", label: "Operador também", statement: "O operador também anula.", supersedes: [old.id], recommended: true }, { id: "antigo", label: "Mantém" }] }],
    }, date: "2026-12-16" })
    const next = answerQuestion({ root, slug: "b", id: "P1.1", option: "novo", date: "2026-12-16" })
    assert.deepEqual(next.supersedes, [old.id])
    const register = readRegister(root)
    assert.equal(register.decisions.length, 2)
    assert.equal(register.decisions[0].status, "superseded")
    assert.equal(register.decisions[0].supersededBy, next.id)
    assert.deepEqual(checkRegister(register).problems, [])
    const found = recall({ root, words: ["Anul"] })
    assert.deepEqual(found.active.map((item) => item.id), [next.id])
    assert.deepEqual(found.superseded.map((item) => item.id), [old.id])
    assert.deepEqual(recall({ root, words: ["stock"] }).superseded.map((item) => item.id), [old.id], "the why is searched too")
    assert.match(registerMd(register), /## Substituídas[\s\S]*Só o admin anula vendas\. \| D-2026-12-16-01/)
    assert.throws(() => answerQuestion({ root, slug: "b", id: "P1.1", text: "x", supersedes: ["D-1999-01-01-01"] }), /no such decision/)
})

test("answering again replaces the earlier answer's decision", () => {
    const root = project()
    newSession({ root, slug: "c", title: "C" })
    addRound({ root, slug: "c", round: { questions: [{ question: "Cor?", why: "marca", topic: ["tema"], options: [{ id: "a", label: "Azul", recommended: true }, { id: "b", label: "Verde" }] }] } })
    const first = answerQuestion({ root, slug: "c", id: "P1.1", option: "a", date: "2026-12-16" })
    const second = answerQuestion({ root, slug: "c", id: "P1.1", text: "Verde escuro", date: "2026-12-16" })
    assert.deepEqual(second.supersedes, [first.id])
    assert.equal(readRegister(root).decisions.find((item) => item.id === first.id).status, "superseded")
    assert.equal(readSession(root, "c").rounds[0].questions[0].answer.decision, second.id)
})

test("check: ids, kinds, options, answers, resolvedBy and register links", () => {
    const session = {
        title: "X",
        rounds: [{
            n: 1,
            pieces: [{ name: "p", state: "maybe" }, { name: "q", state: "change" }],
            contradictions: [{ id: "C1.1", kind: "other", a: { text: "a" }, resolvedBy: "P9.9" }, { id: "C1.2", kind: "request-register", decision: "D-0", a: { text: "a" }, b: { text: "b" } }],
            questions: [
                { id: "P1.1", question: "?", options: [{ id: "a", label: "A" }, { id: "a", label: "B", supersedes: ["D-1"] }], answer: { option: "z" } },
                { id: "P1.1", question: "?", why: "w" },
            ],
        }],
    }
    const { problems, warnings } = checkSession(session)
    const has = (list, text) => assert.ok(list.some((line) => line.includes(text)), `${text}\n${list.join("\n")}`)
    has(problems, 'piece p has state "maybe"')
    has(problems, "C1.1: kind \"other\"")
    has(problems, "C1.1 needs both sides")
    has(problems, "resolved by P9.9, which is not a question")
    has(problems, "names decision D-0")
    has(problems, "P1.1: duplicate option a")
    has(problems, "supersedes D-1, which is not in the register")
    has(problems, "answered with option z")
    has(problems, "duplicate id P1.1")
    has(warnings, "piece q says what exists without a source")
    has(warnings, "P1.1 does not say why")
    has(warnings, "mark exactly one recommended option")
    has(warnings, "C1.2 has no question to resolve it")
    const register = { decisions: [{ id: "D-1", statement: "x", status: "active" }, { id: "D-2", statement: "y", status: "active", supersedes: ["D-1", "D-3"] }, { id: "D-1", statement: "", status: "gone" }] }
    const result = checkRegister(register).problems
    has(result, "duplicate decision D-1")
    has(result, "D-1 is superseded by D-2 but still active")
    has(result, "D-2 supersedes D-3")
    has(result, 'invalid status "gone"')
})

test("a round with problems is refused and nothing is written", () => {
    const root = project()
    newSession({ root, slug: "d", title: "D" })
    assert.throws(() => addRound({ root, slug: "d", round: { pieces: [{ name: "x", state: "??" }] } }), /Round not added/)
    assert.equal(readSession(root, "d").rounds.length, 0)
})

test("cli: new, round from a file, answer, status, recall, check, close, list", () => {
    const root = project()
    const run = (...argv) => main(argv, root)
    assert.match(run("new", "anular", "--title", "Anular vendas").text, /Wrote .*anular\.json/)
    writeFileSync(join(root, "round.json"), JSON.stringify(ROUND))
    assert.match(run("round", "anular", "--file", "round.json").text, /Round 1: P1\.1, P1\.2; contradictions C1\.1/)
    assert.match(run("status", "anular").text, /Perguntas abertas: P1\.1 Quem pode anular\?; P1\.2[\s\S]*Contradições por resolver: C1\.1[\s\S]*POST \/vendas\/:id\/anular: muda → operador no próprio dia/)
    assert.match(run("answer", "anular", "P1.1", "--option", "b", "--note", "no dia").text, /^D-\d{4}-\d{2}-\d{2}-01: O operador anula vendas do próprio dia\.$/)
    assert.match(run("answer", "anular", "P1.2", "--text", "Sim, com a data").text, /-02: Sim, com a data/)
    assert.match(run("recall", "vendas").text, /Ativas:\n- D-[\d-]+ \([\d-]+, vendas, anular\): O operador anula vendas do próprio dia\. — porque no dia/)
    assert.equal(run("check").code, 0)
    assert.match(run("close", "anular").text, /Closed anular: 2 decisions/)
    assert.match(run("list").text, /anular\tclosed\t1 ronda\(s\)\t0 em aberto\tAnular vendas/)
    assert.throws(() => run("answer", "anular", "P1.1"), /closed/)
    assert.throws(() => run("bogus"), /Usage: refine\.mjs/)
    assert.throws(() => run("new", "x", "--title"), /--title needs a value/)
    assert.ok(existsSync(join(root, "docs", "decisions", "register.md")))
})

test("a project from before the rename keeps its sessions in docs/lapidar/", () => {
    const root = project()
    newSession({ root, slug: "old", title: "Old", date: "2026-12-16" })
    renameSync(join(root, "docs", "refine"), join(root, "docs", "lapidar"))
    addRound({ root, slug: "old", round: { questions: [{ question: "Q?", why: "w", topic: ["t"], options: [{ id: "a", label: "A", recommended: true }] }] } })
    assert.equal(answerQuestion({ root, slug: "old", id: "P1.1", option: "a" }).source, "docs/lapidar/2026-12-16-old.json#P1.1")
    assert.ok(existsSync(join(root, "docs", "lapidar", "2026-12-16-old.json")))
    assert.ok(!existsSync(join(root, "docs", "refine")), "nothing new is written to docs/refine/ while only docs/lapidar/ exists")
})

test("a source that decides again: the same says nothing, a different one supersedes", () => {
    const root = project()
    const source = "docs/mocks/checkout.plan.json#feature:envio"
    const first = recordFromSource({ root, topic: ["checkout"], statement: "Fica de fora: Envio", source })
    assert.equal(recordFromSource({ root, topic: ["checkout"], statement: "Fica de fora: Envio", source }), null)
    const second = recordFromSource({ root, topic: ["checkout"], statement: "Envio entra", source })
    assert.deepEqual(second.supersedes, [first.id])
    assert.equal(recall({ root, words: ["envio"] }).active.length, 1)
    assert.deepEqual(checkRegister(readRegister(root)).problems, [])
})
