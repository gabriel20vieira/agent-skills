// The lapidação page: one self-contained HTML file with the data inside, so it works served by
// `lapidar.mjs serve` (answers go back to the JSON) and as a plain file or a chat artifact
// (answers are collected into a text to paste in the chat). Vue 3, Tailwind and Mermaid by CDN.

export const CDN = {
    vue: "https://cdn.jsdelivr.net/npm/vue@3.5.44/dist/vue.esm-browser.prod.js",
    tailwind: "https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.3.3/dist/index.global.js",
    mermaid: "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs",
}

/** JSON that is safe inside a <script> element. */
export const embedJson = (value) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")

const escapeHtml = (text) => String(text ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char])

/** live: the page posts answers to the server; otherwise it builds a text to paste in the chat. */
export function renderPage({ session, register = { decisions: [] }, live = false }) {
    const data = { session, register, live }
    return `<!doctype html>
<html lang="pt">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(session.title)} — lapidar</title>
<script src="${CDN.tailwind}"></script>
<style>[v-cloak]{display:none}</style>
</head>
<body class="bg-white text-slate-800 antialiased">
<script type="application/json" id="lapidar-data">${embedJson(data)}</script>
<div id="app" v-cloak class="mx-auto max-w-5xl p-6">
    <header class="mb-6">
        <div class="flex flex-wrap items-center gap-3">
            <h1 class="text-2xl font-semibold">{{ s.title }}</h1>
            <span class="rounded-full px-2 py-0.5 text-xs" :class="s.status === 'closed' ? 'bg-slate-200' : 'bg-emerald-100 text-emerald-800'">{{ s.status === 'closed' ? 'fechada' : 'aberta' }}</span>
            <span class="text-sm text-slate-500">{{ openCount }} em aberto</span>
        </div>
        <p v-if="s.idea" class="mt-2 text-slate-600">{{ s.idea }}</p>
        <p v-if="!live" class="mt-2 text-xs text-slate-500">Página sem servidor: as respostas ficam na caixa em baixo, para colar no chat.</p>
        <p v-if="error" class="mt-2 rounded bg-red-50 p-2 text-sm text-red-700">{{ error }}</p>
    </header>
    <nav class="mb-6 flex flex-wrap gap-2 border-b">
        <button v-for="r in s.rounds" :key="r.n" @click="tab = 'r' + r.n" class="-mb-px border-b-2 px-3 py-2 text-sm" :class="tab === 'r' + r.n ? 'border-slate-900 font-medium' : 'border-transparent text-slate-500'">Ronda {{ r.n }}</button>
        <button @click="tab = 'decisions'" class="-mb-px border-b-2 px-3 py-2 text-sm" :class="tab === 'decisions' ? 'border-slate-900 font-medium' : 'border-transparent text-slate-500'">Decisões ({{ active.length }})</button>
    </nav>

    <section v-for="r in s.rounds" :key="r.n" v-show="tab === 'r' + r.n" class="space-y-8">
        <p v-if="r.summary" class="text-slate-600">{{ r.summary }}</p>

        <div v-if="r.pieces.length">
            <h2 class="mb-2 text-lg font-semibold">O que há e o que se quer</h2>
            <div class="overflow-x-auto"><table class="w-full text-sm">
                <thead><tr class="border-b text-left text-slate-500"><th class="py-2 pr-3">Peça</th><th class="pr-3">Hoje</th><th class="pr-3">Pretendido</th><th class="pr-3">Estado</th><th>Fonte</th></tr></thead>
                <tbody><tr v-for="p in r.pieces" :key="p.name" class="border-b align-top">
                    <td class="py-2 pr-3 font-mono text-xs">{{ p.name }}</td><td class="pr-3">{{ p.now || '—' }}</td><td class="pr-3">{{ p.want || '—' }}</td>
                    <td class="pr-3"><span class="rounded px-1.5 py-0.5 text-xs" :class="stateClass[p.state]">{{ stateLabel[p.state] || p.state }}</span></td>
                    <td class="font-mono text-xs text-slate-500">{{ p.source || '' }}</td>
                </tr></tbody>
            </table></div>
        </div>

        <div v-if="r.diagrams && r.diagrams.length" class="grid gap-4 md:grid-cols-2">
            <figure v-for="(d, i) in r.diagrams" :key="i" class="rounded-lg border p-3">
                <figcaption class="mb-2 text-sm font-medium">{{ d.title }}</figcaption>
                <pre class="mermaid">{{ d.mermaid }}</pre>
            </figure>
        </div>

        <div v-if="r.contradictions.length">
            <h2 class="mb-2 text-lg font-semibold">Contradições</h2>
            <div v-for="c in r.contradictions" :key="c.id" class="mb-3 rounded-lg border p-3" :class="cOpen(c) ? 'border-amber-300 bg-amber-50/40' : 'opacity-70'">
                <div class="mb-2 flex items-center gap-2 text-sm"><b>{{ c.id }}</b><span class="text-slate-500">{{ kindLabel[c.kind] || c.kind }}</span><span v-if="!cOpen(c)" class="text-emerald-700">resolvida</span><span v-else-if="c.resolvedBy" class="text-slate-500">resolve-se em {{ c.resolvedBy }}</span></div>
                <div class="grid gap-2 md:grid-cols-2">
                    <div v-for="side in ['a', 'b']" :key="side" class="rounded border bg-white p-2 text-sm" :class="c.likely === side ? 'border-emerald-400' : ''">
                        <div>{{ c[side].text }}</div>
                        <div v-if="c[side].source" class="mt-1 font-mono text-xs text-slate-500">{{ c[side].source }}</div>
                        <div v-if="c.likely === side" class="mt-1 text-xs text-emerald-700">parece certo<span v-if="c.why">: {{ c.why }}</span></div>
                    </div>
                </div>
            </div>
        </div>

        <div v-if="r.alternatives.length || r.forgotten.length || r.neighbours.length" class="grid gap-4 md:grid-cols-3">
            <div v-if="r.alternatives.length"><h2 class="mb-2 font-semibold">Alternativas</h2>
                <div v-for="a in r.alternatives" :key="a.title" class="mb-2 rounded border p-2 text-sm"><b>{{ a.title }}</b><div v-if="a.pros" class="text-emerald-700">+ {{ a.pros }}</div><div v-if="a.cons" class="text-red-700">− {{ a.cons }}</div><div v-if="a.cost" class="text-slate-500">custo: {{ a.cost }}</div></div></div>
            <div v-if="r.forgotten.length"><h2 class="mb-2 font-semibold">Esquecidos</h2>
                <ul class="space-y-1 text-sm"><li v-for="f in r.forgotten" :key="f.item"><b>{{ f.item }}</b>: {{ f.why }}</li></ul></div>
            <div v-if="r.neighbours.length"><h2 class="mb-2 font-semibold">Vizinhos</h2>
                <ul class="space-y-1 text-sm"><li v-for="f in r.neighbours" :key="f.item"><b>{{ f.item }}</b>: {{ f.why }}</li></ul></div>
        </div>

        <div v-if="r.questions.length">
            <h2 class="mb-2 text-lg font-semibold">Perguntas</h2>
            <div v-for="q in r.questions" :key="q.id" class="mb-4 rounded-lg border p-4">
                <div class="flex flex-wrap items-baseline gap-2"><b>{{ q.id }}</b><span class="font-medium">{{ q.question }}</span><span v-if="q.answer" class="text-sm text-emerald-700">respondida: {{ q.answer.option || q.answer.text }} ({{ q.answer.decision }})</span></div>
                <p v-if="q.why" class="mt-1 text-sm text-slate-600"><b>Porquê:</b> {{ q.why }}</p>
                <pre v-if="q.mermaid" class="mermaid my-3">{{ q.mermaid }}</pre>
                <pre v-else-if="q.visual" class="my-3 overflow-x-auto rounded bg-slate-50 p-3 text-xs">{{ q.visual }}</pre>
                <div class="mt-2 space-y-2">
                    <label v-for="o in q.options || []" :key="o.id" class="flex cursor-pointer gap-2 rounded border p-2 text-sm" :class="pick[q.id] === o.id ? 'border-slate-900 bg-slate-50' : ''">
                        <input type="radio" :name="q.id" :value="o.id" v-model="pick[q.id]" :disabled="closed" class="mt-1">
                        <span><b>{{ o.id }})</b> {{ o.label }} <span v-if="o.recommended" class="ml-1 rounded bg-emerald-100 px-1.5 text-xs text-emerald-800">recomendado</span>
                            <span v-if="o.why" class="block text-slate-500">{{ o.why }}</span>
                            <span v-if="o.impact" class="block text-slate-500">Impacto: {{ o.impact }}</span>
                            <span v-if="o.supersedes && o.supersedes.length" class="block text-amber-700">Substitui {{ o.supersedes.join(', ') }}</span></span>
                    </label>
                </div>
                <div v-if="!closed" class="mt-2 flex flex-wrap gap-2">
                    <input v-model="text[q.id]" placeholder="Resposta própria (em vez de uma opção)" class="min-w-60 flex-1 rounded border px-2 py-1 text-sm">
                    <input v-model="note[q.id]" placeholder="Nota / porquê" class="min-w-60 flex-1 rounded border px-2 py-1 text-sm">
                    <button @click="answer(q)" :disabled="!pick[q.id] && !text[q.id]" class="rounded bg-slate-900 px-3 py-1 text-sm text-white disabled:opacity-40">{{ q.answer ? 'Mudar resposta' : 'Responder' }}</button>
                </div>
            </div>
        </div>
    </section>

    <section v-show="tab === 'decisions'">
        <p v-if="!register.decisions.length" class="text-slate-500">Ainda não há decisões.</p>
        <div v-for="(items, topic) in byTopic" :key="topic" class="mb-6">
            <h2 class="mb-2 font-semibold">{{ topic }}</h2>
            <div v-for="d in items" :key="d.id" class="mb-2 rounded border p-2 text-sm"><b>{{ d.id }}</b> <span class="text-slate-500">{{ d.date }}</span> — {{ d.statement }}<div v-if="d.why" class="text-slate-500">porque {{ d.why }}</div><div v-if="d.supersedes" class="text-amber-700">substitui {{ d.supersedes.join(', ') }}</div></div>
        </div>
        <div v-if="superseded.length"><h2 class="mb-2 font-semibold">Substituídas</h2>
            <div v-for="d in superseded" :key="d.id" class="mb-2 rounded border p-2 text-sm text-slate-500 line-through decoration-slate-300"><b>{{ d.id }}</b> {{ d.date }} — {{ d.statement }} <span class="no-underline">(por {{ d.supersededBy }})</span></div></div>
    </section>

    <aside v-if="!live && pasted.length" class="sticky bottom-0 mt-8 rounded-t-lg border bg-white p-3 shadow-lg">
        <div class="mb-1 flex items-center justify-between text-sm"><b>Cola no chat</b><button @click="copy" class="rounded border px-2 py-0.5 text-xs">{{ copied ? 'Copiado' : 'Copiar' }}</button></div>
        <pre class="whitespace-pre-wrap text-sm">{{ pasted.join('\\n') }}</pre>
    </aside>
</div>
<script type="module">
import { createApp } from "${CDN.vue}"
let mermaid
const initial = JSON.parse(document.getElementById("lapidar-data").textContent)
createApp({
    data() {
        const last = initial.session.rounds.at(-1)
        return { s: initial.session, register: initial.register, live: initial.live, tab: last ? "r" + last.n : "decisions", pick: {}, text: {}, note: {}, pasted: [], copied: false, error: "",
            stateLabel: { same: "existe", change: "muda", new: "nova", remove: "sai" },
            stateClass: { same: "bg-slate-100", change: "bg-amber-100 text-amber-800", new: "bg-emerald-100 text-emerald-800", remove: "bg-red-100 text-red-800" },
            kindLabel: { "docs-code": "docs × código", "request-request": "pedido × pedido", "request-register": "pedido × registo", "decision-decision": "decisão × decisão" } }
    },
    computed: {
        closed() { return this.s.status === "closed" },
        questions() { return this.s.rounds.flatMap((r) => r.questions) },
        openCount() { return this.questions.filter((q) => !q.answer).length + this.s.rounds.flatMap((r) => r.contradictions).filter(this.cOpen).length },
        active() { return this.register.decisions.filter((d) => d.status === "active") },
        superseded() { return this.register.decisions.filter((d) => d.status !== "active") },
        byTopic() { const out = {}; for (const d of this.active) (out[d.topic?.[0] || "geral"] ??= []).push(d); return out },
    },
    methods: {
        cOpen(c) { if (c.status === "resolved") return false; const q = this.questions.find((item) => item.id === c.resolvedBy); return !q || !q.answer },
        async answer(q) {
            const body = { id: q.id, ...(this.text[q.id] ? { text: this.text[q.id] } : { option: this.pick[q.id] }), ...(this.note[q.id] ? { note: this.note[q.id] } : {}) }
            if (!this.live) {
                this.pasted = this.pasted.filter((line) => !line.startsWith(q.id + " "))
                this.pasted.push(q.id + " " + (body.text ? '"' + body.text + '"' : body.option) + (body.note ? " — " + body.note : ""))
                return
            }
            this.error = ""
            const res = await fetch("/_lapidar/answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
            if (!res.ok) { this.error = await res.text(); return }
            const state = await res.json()
            this.s = state.session
            this.register = state.register
            this.$nextTick(drawDiagrams)
        },
        async copy() { await navigator.clipboard.writeText(this.pasted.join("\\n")); this.copied = true; setTimeout(() => (this.copied = false), 1500) },
    },
    // v-cloak hides #app until mount() returns: draw after that.
    mounted() { setTimeout(drawDiagrams) },
    updated() { drawDiagrams() },
}).mount("#app")
async function drawDiagrams() {
    const nodes = [...document.querySelectorAll("pre.mermaid:not([data-processed])")].filter((node) => node.offsetParent !== null)
    if (!nodes.length) return
    mermaid ??= (await import("${CDN.mermaid}")).default
    mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "strict" })
    try { await mermaid.run({ nodes }) } catch (error) { console.warn(error) }
}
</script>
</body>
</html>
`
}
