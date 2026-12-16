// node --test plugins/lapidar/skills/lapidar/scripts/page.test.mjs
import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"
import { addRound, main, newSession, readSession, serveSession } from "./lapidar.mjs"
import { embedJson, renderPage } from "./page.mjs"

const tmp = mkdtempSync(join(tmpdir(), "lapidar-page-"))
after(() => rmSync(tmp, { recursive: true, force: true }))

const ROUND = {
    diagrams: [{ title: "Antes e depois", mermaid: "flowchart LR\n  a --> b" }],
    questions: [{ question: "Quem anula?", why: "permissão", topic: ["vendas"], options: [{ id: "a", label: "Admin", recommended: true }, { id: "b", label: "Operador" }] }],
}

function project(name) {
    const root = join(tmp, name)
    newSession({ root, slug: "x", title: "Anular </script><b>vendas</b>" })
    addRound({ root, slug: "x", round: ROUND })
    return root
}

test("the page embeds the data safely and knows whether it is served", () => {
    const root = project("embed")
    const session = readSession(root, "x")
    const html = renderPage({ session })
    assert.ok(!html.includes("</script><b>"), "a title cannot close the script element")
    assert.match(html, /<title>Anular &lt;\/script&gt;&lt;b&gt;vendas&lt;\/b&gt; — lapidar<\/title>/)
    const data = JSON.parse(html.match(/<script type="application\/json" id="lapidar-data">(.*?)<\/script>/s)[1])
    assert.equal(data.session.title, session.title)
    assert.equal(data.live, false)
    assert.equal(JSON.parse(renderPage({ session, live: true }).match(/id="lapidar-data">(.*?)<\/script>/s)[1]).live, true)
    assert.equal(embedJson("\u2028<"), '"\\u2028\\u003c"')
    assert.match(html, /cdn\.jsdelivr\.net\/npm\/vue@[\d.]+\//)
    assert.match(html, /cdn\.jsdelivr\.net\/npm\/mermaid@[\d.]+\//)
})

test("page writes a file next to the JSON, or where --out says", () => {
    const root = project("file")
    assert.match(main(["page", "x"], root).text, /Wrote .*-x\.html$/)
    main(["page", "x", "--out", "out/x.html"], root)
    assert.ok(existsSync(join(root, "out", "x.html")))
    assert.match(readFileSync(join(root, "out", "x.html"), "utf8"), /Antes e depois/)
})

test("a round's diagram needs its mermaid", () => {
    const root = project("diagram")
    assert.throws(() => addRound({ root, slug: "x", round: { diagrams: [{ title: "vazio" }] } }), /diagram "vazio" has no mermaid/)
})

test("serve: page, state, answers from the browser, same origin and JSON only", async () => {
    const root = project("serve")
    const { server, url } = await serveSession({ root, slug: "x", port: 0 })
    try {
        const page = await fetch(url)
        assert.equal(page.status, 200)
        assert.match(await page.text(), /"live":true/)
        assert.equal((await (await fetch(`${url}_lapidar/state`)).json()).session.slug, "x")
        const post = (body, headers = {}) => fetch(`${url}_lapidar/answer`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body })
        assert.equal((await post('{"id":"P1.1","option":"b"}', { origin: "http://evil.example" })).status, 403)
        assert.equal((await fetch(`${url}_lapidar/answer`, { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })).status, 415)
        assert.equal((await post("not json")).status, 400)
        assert.equal((await post('{"id":"P1.1","option":"z"}')).status, 400)
        assert.equal((await post('{"id":"P1.1","option":{"x":1}}')).status, 400)
        assert.equal((await fetch(`${url}_lapidar/answer`)).status, 405)
        assert.equal((await fetch(`${url}../docs/lapidar`)).status, 404)
        const ok = await post('{"id":"P1.1","option":"b","note":"no dia"}', { origin: url.replace(/\/$/, "") })
        assert.equal(ok.status, 200)
        const state = await ok.json()
        assert.equal(state.session.rounds[0].questions[0].answer.via, "browser")
        assert.equal(state.register.decisions.length, 1)
    } finally {
        server.close()
    }
    assert.match(main(["status", "x"], root).text, /Respostas novas do browser:\n- P1\.1 → b \(no dia\) = D-/)
    assert.doesNotMatch(main(["status", "x"], root).text, /Respostas novas/, "shown once")
})
