import { computed, createApp, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue"
import { buildGraph, fall, flatSteps, langOf, reverse, reviewText } from "./plan.js"
import mermaid from "mermaid"

mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "strict", sequence: { mirrorActors: false } })

const slug = new URLSearchParams(location.search).get("plan") ?? location.pathname.split("/").pop().replace(/\.plan\.html$/, "")
const model = await fetch(`./${slug}.plan.json`, { cache: "no-store" }).then((response) => response.json())
// The decisions live in mocks.json (plans[].review), written through the atelier server. Without
// it (a static server or a file), they stay in this browser.
const registry = await fetch("./mocks.json", { cache: "no-store" }).then((response) => (response.ok ? response.json() : null)).catch(() => null)
const savedReview = registry?.plans?.find((plan) => plan.file === `${slug}.plan.html`)?.review ?? null
document.title = `Planta · ${model.title}`

const HAS_PERMISSIONS = Boolean(model.roles?.length || model.permissions?.length)
const TABS = [{ id: "map", label: "Mapa" }, { id: "data", label: "Dados" }, { id: "flows", label: "Fluxos" }, { id: "api", label: "API" }, ...(HAS_PERMISSIONS ? [{ id: "permissions", label: "Permissões" }] : []), { id: "code", label: "Código" }]
const TYPES = { feature: "funcionalidade", screen: "ecrã", table: "tabela", column: "coluna", endpoint: "endpoint", service: "serviço", event: "evento", job: "job", flow: "fluxo", file: "ficheiro", symbol: "símbolo", role: "papel", permission: "permissão", migration: "migração", state: "estados", sequence: "numeração" }
const SCOPE = { tenant: "por empresa" }
// Symbol kinds, by what the language has: a plan writes the kind its language uses.
const KIND = {
    interface: { label: "interface", badge: "bg-sky-100 text-sky-800" },
    trait: { label: "trait", badge: "bg-fuchsia-100 text-fuchsia-800" },
    protocol: { label: "protocol", badge: "bg-sky-100 text-sky-800" },
    class: { label: "classe", badge: "bg-violet-100 text-violet-800" },
    struct: { label: "struct", badge: "bg-violet-100 text-violet-800" },
    impl: { label: "impl", badge: "bg-violet-50 text-violet-700" },
    type: { label: "tipo", badge: "bg-teal-100 text-teal-800" },
    enum: { label: "enum", badge: "bg-orange-100 text-orange-800" },
    case: { label: "caso", badge: "bg-orange-50 text-orange-700" },
    function: { label: "função", badge: "bg-emerald-100 text-emerald-800" },
    handler: { label: "handler", badge: "bg-lime-100 text-lime-800" },
    component: { label: "componente", badge: "bg-green-100 text-green-800" },
    composable: { label: "composable", badge: "bg-green-50 text-green-700" },
    const: { label: "constante", badge: "bg-slate-100 text-slate-700" },
    constructor: { label: "construtor", badge: "bg-emerald-50 text-emerald-700" },
    method: { label: "método", badge: "bg-emerald-50 text-emerald-700" },
    property: { label: "propriedade", badge: "bg-slate-50 text-slate-600" },
    prop: { label: "prop", badge: "bg-slate-50 text-slate-600" },
    emit: { label: "evento", badge: "bg-amber-50 text-amber-800" },
    slot: { label: "slot", badge: "bg-slate-50 text-slate-600" },
}
const KIND_ORDER = ["interface", "trait", "protocol", "class", "struct", "impl", "type", "enum", "function", "handler", "composable", "component", "const"]
const STATUS = {
    new: { label: "novo", badge: "bg-emerald-100 text-emerald-800", border: "border-emerald-300" },
    change: { label: "alterar", badge: "bg-amber-100 text-amber-900", border: "border-amber-300" },
    remove: { label: "remover", badge: "bg-rose-100 text-rose-800", border: "border-rose-300" },
    same: { label: "existe", badge: "bg-slate-100 text-slate-600", border: "border-slate-200" },
}
const DECISION = {
    keep: { label: "Manter", on: "border-emerald-600 bg-emerald-600 text-white", text: "text-emerald-700" },
    change: { label: "Alterar", on: "border-sky-600 bg-sky-600 text-white", text: "text-sky-700" },
    remove: { label: "Remover", on: "border-rose-600 bg-rose-600 text-white", text: "text-rose-700" },
}
const ACTION = { create: { label: "criar", badge: "bg-emerald-100 text-emerald-800" }, change: { label: "alterar", badge: "bg-amber-100 text-amber-900" }, delete: { label: "apagar", badge: "bg-rose-100 text-rose-800" } }
const METHOD = { GET: "bg-sky-100 text-sky-800", POST: "bg-emerald-100 text-emerald-800", PATCH: "bg-amber-100 text-amber-900", PUT: "bg-amber-100 text-amber-900", DELETE: "bg-rose-100 text-rose-800" }
const MAP_COLUMNS = [
    { label: "Ecrãs e jobs", types: ["screen", "job"] },
    { label: "API", types: ["endpoint"] },
    { label: "Serviços", types: ["service"] },
    { label: "Dados e eventos", types: ["table", "event"] },
]

const MermaidView = {
    props: { code: String },
    template: `<div class="mermaid-box overflow-x-auto"><div ref="box"></div><pre v-if="error" class="text-xs text-rose-700">{{ error }}</pre></div>`,
    setup(props) {
        const box = ref(null)
        const error = ref("")
        let count = 0
        const draw = async () => {
            if (!box.value) return
            try {
                const { svg } = await mermaid.render(`m${Math.random().toString(36).slice(2)}${count++}`, props.code)
                box.value.innerHTML = svg
                error.value = ""
            } catch (problem) {
                error.value = String(problem?.message ?? problem) + "\n\n" + props.code
            }
        }
        onMounted(draw)
        watch(() => props.code, draw)
        return { box, error }
    },
}

const storeKey = `atelier-plan:${slug}`
async function postReview(review) {
    const response = await fetch("./_kit/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ file: `${slug}.plan.html`, review }) })
    if (!response.ok) throw new Error(`${response.status}`)
}
const app = createApp({
    components: { MermaidView },
    setup() {
        const nodes = buildGraph(model)
        const view = ref(location.hash.slice(1) || "map")
        watch(view, (value) => history.replaceState(null, "", `#${value}`))
        addEventListener("hashchange", () => { view.value = location.hash.slice(1) || "map" })
        const selected = ref(null)
        const filter = ref(null)
        const showDecisions = ref(false)
        const copied = ref(false)
        const decisions = reactive(savedReview ?? JSON.parse(localStorage.getItem(storeKey) ?? "{}"))
        // "saved" (in mocks.json), "saving", or "local" (this browser only).
        const saveState = ref(savedReview ? "saved" : "local")
        let timer = null
        watch(decisions, () => {
            clearTimeout(timer)
            saveState.value = "saving"
            timer = setTimeout(async () => {
                const review = JSON.parse(JSON.stringify(decisions))
                try {
                    await postReview(review)
                    saveState.value = "saved"
                } catch {
                    localStorage.setItem(storeKey, JSON.stringify(review))
                    saveState.value = "local"
                }
            }, 300)
        }, { deep: true })

        const removedIds = computed(() => Object.entries(decisions).filter(([, value]) => value.action === "remove").map(([id]) => id))
        const result = computed(() => fall(nodes, removedIds.value))
        const removed = computed(() => result.value.removed)
        const adjust = computed(() => result.value.adjust)

        const { dependents, referrers } = reverse(nodes)
        const referencedBy = (id) => referrers.get(id) ?? []
        const codeMode = ref("files")
        const langFilter = ref(null)
        const showSkeletons = ref(false)
        const symId = (symbol, parent) => (parent ? `symbol:${parent.name}.${symbol.name}` : `symbol:${symbol.name}`)
        const kindLabel = (kind) => KIND[kind]?.label ?? kind
        const kindBadge = (kind) => KIND[kind]?.badge ?? "bg-slate-100 text-slate-700"
        const langs = [...new Set((model.files ?? []).map(langOf))]
        const symbolGroups = computed(() => {
            const groups = new Map()
            for (const item of nodes.values()) {
                if (item.type !== "symbol" || item.item.parent) continue
                if (langFilter.value && item.item.lang !== langFilter.value) continue
                if (!groups.has(item.kind)) groups.set(item.kind, [])
                groups.get(item.kind).push(item)
            }
            const order = (kind) => (KIND_ORDER.indexOf(kind) + 1 || 99)
            return [...groups.entries()].sort((a, b) => order(a[0]) - order(b[0])).map(([kind, list]) => ({ kind, list }))
        })

        const node = (id) => nodes.get(id) ?? { id, type: "?", label: id, status: "same", item: {}, deps: new Set(), soft: new Set() }
        const current = computed(() => (selected.value ? node(selected.value) : null))
        const select = (id) => { selected.value = id }
        const decide = (id, action) => {
            decisions[id] = { action, note: decisions[id]?.note ?? "" }
        }
        const undecide = (id) => { delete decisions[id] }
        const resetAll = () => { for (const id of Object.keys(decisions)) delete decisions[id] }

        const featureLabel = (id) => model.features?.find((feature) => feature.id === id)?.label ?? id
        const reason = (id) => {
            const cause = removed.value.get(id)
            return cause ? node(cause).label : null
        }
        const uses = (item) => [...item.deps, ...item.soft].filter((id) => !(item.type === "symbol" && (id.startsWith("symbol:") || id.startsWith("feature:"))) && !(item.type === "column" && id.startsWith("feature:")))
        const usedBy = (id) => dependents.get(id) ?? []

        const impactOf = (id) => {
            const before = result.value.removed
            const next = fall(nodes, [...removedIds.value, id])
            const after = next.removed
            const toAdjust = [...next.adjust.keys()].filter((other) => !result.value.adjust.has(other))
            const extra = [...after.keys()].filter((other) => other !== id && !before.has(other))
            const byType = {}
            for (const other of extra) {
                const key = node(other).type === "symbol" ? "símbolo" : TYPES[node(other).type]
                byType[key] = (byType[key] ?? 0) + 1
            }
            const options = (model.features ?? []).filter((feature) => feature.mockOption && after.has(`feature:${feature.id}`) && !before.has(`feature:${feature.id}`)).map((feature) => `«${feature.mockOption}»`)
            return { total: extra.length, adjust: toAdjust, summary: Object.entries(byType).map(([label, count]) => `${count} ${count > 1 ? label.replace(/ão$/, "ões").replace(/([^s])$/, "$1s") : label}`).join(", "), options }
        }

        const statusCounts = computed(() => {
            const counts = {}
            for (const item of nodes.values()) if (!["feature", "column", "flow", "symbol"].includes(item.type) && item.status !== "same") counts[item.status] = (counts[item.status] ?? 0) + 1
            return counts
        })

        const dimmed = (item) => filter.value && item.feature && item.feature !== filter.value
        const nodeClass = (item) => [
            STATUS[item.status]?.border ?? "border-slate-200",
            removed.value.has(item.id) ? "opacity-40" : "",
            dimmed(item) ? "opacity-30" : "",
            selected.value === item.id ? "ring-2 ring-slate-900 ring-offset-1" : "hover:border-slate-400",
        ]
        const chip = (on) => ["rounded-full border px-2.5 py-0.5", on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 hover:bg-slate-50"]

        // Map: nodes per column and the edges between them.
        const mapNodes = (column) => [...nodes.values()].filter((item) => column.types.includes(item.type))
        const mapBox = ref(null)
        const edgePaths = ref([])
        const mapEdges = () => {
            const edges = []
            const inMap = (id) => MAP_COLUMNS.some((column) => column.types.includes(node(id).type))
            for (const item of nodes.values()) {
                if (!inMap(item.id)) continue
                for (const dep of item.deps) if (inMap(dep)) edges.push([item.id, dep])
            }
            for (const flow of model.flows ?? []) for (const step of flatSteps(flow.steps)) {
                if (step.from.startsWith("screen:") && step.to.startsWith("endpoint:")) edges.push([step.from, step.to])
            }
            const seen = new Set()
            return edges.filter(([a, b]) => !seen.has(`${a}>${b}`) && seen.add(`${a}>${b}`))
        }
        const layout = async () => {
            await nextTick()
            const box = mapBox.value
            if (!box) return
            const origin = box.getBoundingClientRect()
            const rect = (id) => box.querySelector(`[data-node="${CSS.escape(id)}"]`)?.getBoundingClientRect()
            const hot = selected.value
            edgePaths.value = mapEdges().flatMap(([from, to]) => {
                const a = rect(from)
                const b = rect(to)
                if (!a || !b) return []
                const leftToRight = a.left < b.left
                const x1 = (leftToRight ? a.right : a.left) - origin.left
                const x2 = (leftToRight ? b.left : b.right) - origin.left
                const y1 = a.top + a.height / 2 - origin.top
                const y2 = b.top + b.height / 2 - origin.top
                const bend = Math.max(40, Math.abs(x2 - x1) / 2) * (leftToRight ? 1 : -1)
                return [{
                    key: `${from}>${to}`,
                    d: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`,
                    hot: hot === from || hot === to,
                    dim: hot && hot !== from && hot !== to,
                    dead: removed.value.has(from) || removed.value.has(to),
                }]
            })
        }
        watch([view, selected, filter, () => removedIds.value.join()], layout)
        const onResize = () => layout()
        onMounted(() => { addEventListener("resize", onResize); layout() })
        onBeforeUnmount(() => removeEventListener("resize", onResize))

        // Data: the ER diagram of what stays.
        const colId = (table, column) => `column:${table.id}.${column.name}`
        const clean = (text) => String(text ?? "").replace(/[;#"]/g, "").replace(/\n/g, " ")
        const erCode = computed(() => {
            const lines = ["erDiagram"]
            const tables = (model.tables ?? []).filter((table) => !removed.value.has(`table:${table.id}`))
            const kept = new Set(tables.map((table) => table.id))
            for (const table of tables) {
                lines.push(`    ${table.id} {`)
                for (const column of table.columns ?? []) {
                    const id = colId(table, column)
                    if (removed.value.has(id) || node(id).status === "remove") continue
                    const keys = [column.pk && "PK", column.ref && "FK", column.unique && "UK"].filter(Boolean).join(", ")
                    const mark = node(id).status === "new" ? ' "novo"' : ""
                    lines.push(`        ${column.type.replace(/\(.*\)/, "")} ${column.name}${keys ? ` ${keys}` : ""}${mark}`)
                }
                lines.push("    }")
            }
            for (const table of tables) for (const column of table.columns ?? []) {
                const target = column.ref?.split(".")[0]
                if (target && kept.has(target) && !removed.value.has(colId(table, column))) lines.push(`    ${target} ||--o{ ${table.id} : "${column.name}"`)
            }
            return lines.join("\n")
        })

        // Flows: one sequence diagram each.
        const flowCode = (flow) => {
            const names = new Map()
            const alias = (id) => {
                if (!names.has(id)) names.set(id, `P${names.size}`)
                return names.get(id)
            }
            const body = []
            const walk = (steps, depth) => {
                for (const step of steps) {
                    if (step.steps) {
                        body.push(`${"    ".repeat(depth)}alt ${clean(step.alt)}`)
                        walk(step.steps, depth + 1)
                        body.push(`${"    ".repeat(depth)}end`)
                        continue
                    }
                    const arrow = step.reply ? "-->>" : "->>"
                    body.push(`${"    ".repeat(depth)}${alias(step.from)}${arrow}${alias(step.to)}: ${clean(step.label ?? " ")}`)
                }
            }
            walk(flow.steps ?? [], 1)
            const head = [...names.entries()].map(([id, short]) => {
                const item = node(id)
                const kind = ["table", "event"].includes(item.type) ? "participant" : item.type === "screen" ? "actor" : "participant"
                return `    ${kind} ${short} as ${clean(item.type === "screen" ? item.label : item.label)}`
            })
            return ["sequenceDiagram", ...head, ...body].join("\n")
        }

        // Code: files by folder.
        const fileGroups = computed(() => {
            const groups = new Map()
            for (const file of model.files ?? []) {
                const folder = file.path.split("/").slice(0, -1).join("/")
                if (!groups.has(folder)) groups.set(folder, [])
                groups.get(folder).push(file)
            }
            return [...groups.entries()].map(([folder, files]) => ({ folder, files }))
        })

        // The panel's detail rows.
        const details = (item) => {
            const it = item.item
            const rows = {
                endpoint: [["Permissão", it.permission], ["Âmbito", SCOPE[it.scope] ?? it.scope], ["Corpo", it.body], ["Resposta", it.returns], ["Erros", (it.errors ?? []).join(" · ")]],
                column: [["Tipo", it.type], ["Chave", [it.pk && "PK", it.unique && "único"].filter(Boolean).join(", ")], ["Referência", it.ref], ["Nulo", it.nullable ? "sim" : ""], ["Cifrada", it.encrypted ? (it.lookup ? `sim, procura por ${it.lookup}` : "sim") : ""]],
                table: [["Âmbito", SCOPE[it.scope] ?? it.scope], ["Colunas", (it.columns ?? []).map((column) => column.name).join(", ")], ["Índices", (it.indexes ?? []).join(", ")], ["Backup", it.backup ? "sim" : ""]],
                role: [["Descrição", it.doc]],
                permission: [["Papel", it.role], ["Recurso", it.resource], ["Ações", (it.actions ?? []).join(", ") || "nenhuma"]],
                state: [["Coluna", `${it.table}.${it.column}`], ["Valores", (it.values ?? []).join(", ")], ["Inicial", it.initial ?? it.values?.[0]], ["Transições", String((it.transitions ?? []).length)]],
                sequence: [["Formato", it.format], ["Tabela", it.table], ["Âmbito", SCOPE[it.scope] ?? it.scope], ["Reinicia", it.reset]],
                migration: [["Ficheiro", it.file], ["Para", (it.for ?? []).join(", ")], ["SQL", it.sql]],
                event: [["Tópico", it.topic]],
                job: [["Quando", it.schedule]],
                screen: [["Mock", it.mock ? `${it.mock}.html` : ""]],
                feature: [["Opção da mock", it.mockOption]],
                file: [["Ação", ACTION[it.action]?.label]],
                flow: [["Passos", String(flatSteps(it.steps).length)]],
                symbol: [["Tipo", kindLabel(it.kind)], ["Linguagem", it.lang], ["Ficheiro", it.file], ["Visibilidade", it.visibility], ["Estende", [it.extends ?? []].flat().join(", ")], ["Implementa", (it.implements ?? []).join(", ")], ["Lança", (it.throws ?? []).join(" · ")]],
            }[item.type] ?? []
            return rows.filter((row) => row[1])
        }

        // States: one state diagram per column with states; a transition whose "by" fell is dashed.
        const stateMachines = computed(() => (model.tables ?? []).flatMap((table) => (table.states ?? []).map((machine) => ({ id: `state:${table.id}.${machine.column}`, table: table.id, ...machine }))))
        const stateName = (value) => String(value).replace(/[^\w]/g, "_")
        const stateCode = (machine) => {
            const lines = ["stateDiagram-v2"]
            for (const value of machine.values ?? []) lines.push(`    state "${clean(value)}" as ${stateName(value)}`)
            lines.push(`    [*] --> ${stateName(machine.initial ?? machine.values?.[0])}`)
            for (const transition of machine.transitions ?? []) {
                const gone = transition.by && removed.value.has(transition.by)
                const by = transition.by ? node(transition.by).label : ""
                // A colon ends a state label: route parameters (:id) get a look-alike.
                const label = clean([transition.label, by, gone ? "(removido)" : ""].filter(Boolean).join(" · ")).replace(/:/g, "\uA789")
                const froms = transition.from === "*" ? (machine.values ?? []).filter((value) => value !== transition.to) : [transition.from]
                for (const from of froms) lines.push(`    ${stateName(from)} --> ${stateName(transition.to)}${label ? ` : ${label}` : ""}`)
            }
            for (const value of machine.final ?? []) lines.push(`    ${stateName(value)} --> [*]`)
            return lines.join("\n")
        }
        const sequences = model.sequences ?? []

        // Permissions: the role x resource matrix, and which endpoints check each cell.
        const roles = (model.roles ?? []).map((role) => role.id)
        for (const cell of model.permissions ?? []) if (!roles.includes(cell.role)) roles.push(cell.role)
        const resources = [...new Set([...(model.permissions ?? []).map((cell) => cell.resource), ...(model.endpoints ?? []).map((endpoint) => endpoint.permission?.split(":")[0]).filter(Boolean)])]
        const cellOf = (role, resource) => (model.permissions ?? []).find((cell) => cell.role === role && cell.resource === resource) ?? null
        const checkedBy = (resource) => (model.endpoints ?? []).filter((endpoint) => endpoint.permission?.split(":")[0] === resource && !removed.value.has(`endpoint:${endpoint.id}`))
        const migrations = model.migrations ?? []

        // Mock link: the features still standing turn their option on.
        const mockUrl = computed(() => {
            const on = (model.features ?? []).filter((feature) => feature.mockOption && !removed.value.has(`feature:${feature.id}`)).map((feature) => feature.mockOption)
            return `./${model.mock.replace(/\.html$/, "")}.html?options=${encodeURIComponent(on.join(","))}`
        })

        const decisionList = computed(() => Object.entries(decisions).map(([id, value]) => ({ id, ...value })))
        const decisionText = computed(() => reviewText(model, JSON.parse(JSON.stringify(decisions)), slug))
        const copyText = async () => {
            await navigator.clipboard.writeText(decisionText.value)
            copied.value = true
            setTimeout(() => { copied.value = false }, 1500)
        }

        return {
            model, TABS, TYPES, SCOPE, stateMachines, stateCode, sequences, roles, resources, cellOf, checkedBy, migrations, STATUS, DECISION, ACTION, METHOD, MAP_COLUMNS,
            view, selected, filter, showDecisions, copied, decisions, saveState, removed, adjust, current,
            node, select, decide, undecide, resetAll, featureLabel, reason, uses, usedBy, impactOf, statusCounts,
            nodeClass, chip, mapNodes, KIND, referencedBy, codeMode, langFilter, showSkeletons, symId, kindLabel, kindBadge, langs, symbolGroups, mapBox, edgePaths, colId, erCode, flowCode, fileGroups, details, mockUrl,
            decisionList, decisionText, copyText,
        }
    },
})
app.mount("#app")
