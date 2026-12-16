// node --test plugins/refine/skills/refine/scripts/atelier.test.mjs
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"
import { addRound, answerQuestion, atelierBrief, closeSession, main, newSession, profileHints } from "./refine.mjs"

const tmp = mkdtempSync(join(tmpdir(), "refine-atelier-"))
after(() => rmSync(tmp, { recursive: true, force: true }))

const PROFILE = {
    adapter: "nuxt-drizzle",
    checks: ["bun run typecheck", "bun run build"],
    tenant: { table: "empresas", column: "empresa_id", param: "empresaId" },
    permissions: { file: "server/utils/permissions.ts", guard: "assertPermission", roles: ["admin", "operador"] },
    encryption: { types: ["encrypted"], backupList: "server/utils/backup.ts#TABLES" },
    migrations: { kind: "push+sql", dir: "server/db/migrations", pattern: "NNN_<slug>.sql" },
    components: { dir: "app/components/App", prefix: "App" },
    rules: [{ id: "endpoint-permission" }, { id: "tenant-scope" }, { id: "money", text: "Valores em cêntimos, nunca float." }],
}

test("hints come from the atelier profile, and say when the project has no tests", () => {
    const hints = profileHints(PROFILE)
    const by = Object.fromEntries(hints.map((hint) => [hint.item, hint.why]))
    assert.match(by["permissões"], /server\/utils\/permissions\.ts.*admin, operador/)
    assert.match(by["âmbito por empresa"], /empresa_id.*\[empresaId\]/)
    assert.match(by["dados cifrados"], /backup\.ts#TABLES/)
    assert.match(by["migrações"], /push\+sql em server\/db\/migrations/)
    assert.match(by["testes"], /não tem testes/)
    assert.match(by["regra money"], /cêntimos/)
    assert.match(profileHints({ checks: ["npm test"] }).find((hint) => hint.item === "testes").why, /tem testes/)
    assert.deepEqual(profileHints(null), [])
})

test("hints command: from docs/mocks/project.json, or the general list without it", () => {
    const root = join(tmp, "hints")
    mkdirSync(join(root, "docs", "mocks"), { recursive: true })
    assert.match(main(["hints"], root).text, /Sem perfil do atelier/)
    writeFileSync(join(root, "docs", "mocks", "project.json"), JSON.stringify(PROFILE))
    assert.match(main(["hints"], root).text, /^- permissões: /m)
})

test("brief: decisions of this refine session and its pieces by state, for the atelier", () => {
    const root = join(tmp, "brief")
    newSession({ root, slug: "anular", title: "Anular vendas", idea: "O operador anula no dia." })
    addRound({ root, slug: "anular", round: {
        pieces: [
            { name: "vendas.anulada_por", state: "new", want: "quem anulou" },
            { name: "POST /vendas/:id/anular", state: "change", now: "só admin", want: "operador no dia", source: "anular.post.ts:14" },
            { name: "vendas.motivo_texto", state: "remove", now: "texto livre", source: "schema.ts:88" },
        ],
        forgotten: [{ item: "stock", why: "devolve os produtos" }],
        questions: [{ question: "Quem anula?", why: "permissão", topic: ["vendas"], options: [{ id: "a", label: "Operador no dia", statement: "O operador anula no próprio dia.", recommended: true }] }],
    } })
    answerQuestion({ root, slug: "anular", id: "P1.1", option: "a", note: "erros de caixa" })
    closeSession({ root, slug: "anular" })
    const text = atelierBrief(root, "anular")
    assert.match(text, /^# Brief: Anular vendas/)
    assert.match(text, /\(fechada em \d{4}-\d{2}-\d{2}\)/)
    assert.match(text, /## Decisões\n\n- D-[\d-]+: O operador anula no próprio dia\. \(porque erros de caixa\)/)
    assert.match(text, /## Novo\n\n- `vendas\.anulada_por`: quem anulou/)
    assert.match(text, /## Muda\n\n- `POST \/vendas\/:id\/anular`: operador no dia \(anular\.post\.ts:14\)/)
    assert.match(text, /## Sai\n\n- `vendas\.motivo_texto`: texto livre/)
    assert.match(text, /## Não esquecer\n\n- stock: devolve os produtos/)
    main(["brief", "anular", "--out", "docs/mocks/anular.brief.md"], root)
    assert.equal(readFileSync(join(root, "docs", "mocks", "anular.brief.md"), "utf8"), text)
})
