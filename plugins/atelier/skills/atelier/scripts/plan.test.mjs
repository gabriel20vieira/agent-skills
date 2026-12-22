// node --test plugins/atelier/skills/atelier/scripts/plan.test.mjs
import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"
import { buildGraph, diffPlan, fall, impact, planAreas, reviewText, validatePlan, verifyPlan } from "../assets/kit/plan.js"
import { checkKit, init, newMock } from "./kit.mjs"
import { checkPlans, decisionsText, getReview, newPlan, planBriefs, planImpact, planPhases, readPlan, resolvePlan, saveReview, setDecision, setPlanStatus, verifyBuild } from "./plan.mjs"
import { readRegister } from "./register.mjs"

const PLAN = {
    title: "Checkout",
    mock: "checkout",
    features: [{ id: "cupoes", label: "Cupões", mockOption: "Cupões" }, { id: "envio", label: "Envio expresso", mockOption: "Envio expresso" }],
    screens: [{ id: "checkout", label: "Checkout", status: "change" }],
    tables: [
        { id: "orders", columns: [{ name: "id", type: "int", pk: true }, { name: "coupon_id", type: "int", ref: "coupons.id", status: "new", feature: "cupoes" }, { name: "discount_text", type: "text", status: "remove" }] },
        { id: "coupons", status: "new", feature: "cupoes", columns: [{ name: "id", type: "int", pk: true }, { name: "code", type: "varchar(40)", unique: true }] },
        { id: "shipping_methods", status: "new", feature: "envio", columns: [{ name: "id", type: "int", pk: true }] },
    ],
    endpoints: [
        { id: "POST /api/orders/:id/coupon", status: "new", feature: "cupoes", uses: ["service:coupons.apply"] },
        { id: "GET /api/shipping-methods", status: "new", feature: "envio", uses: ["table:shipping_methods"] },
    ],
    services: [{ id: "coupons.apply", status: "new", feature: "cupoes", uses: ["table:coupons", "table:orders"] }],
    events: [{ id: "orders.updated" }],
    jobs: [],
    flows: [{ id: "aplicar", label: "Aplicar cupão", feature: "cupoes", steps: [
        { from: "screen:checkout", to: "endpoint:POST /api/orders/:id/coupon", label: "{ code }" },
        { alt: "inválido", steps: [{ from: "endpoint:POST /api/orders/:id/coupon", to: "screen:checkout", label: "404", reply: true }] },
    ] }],
    files: [
        { path: "server/db/schema/coupons.ts", action: "create", symbols: [{ name: "coupons", kind: "const", for: ["table:coupons"] }] },
        { path: "server/services/coupons.ts", action: "create", symbols: [
            { name: "DiscountRule", kind: "interface", members: [{ name: "apply", kind: "method", signature: "apply(total: number): number" }] },
            { name: "PercentDiscount", kind: "class", implements: ["DiscountRule"], for: ["service:coupons.apply"] },
            { name: "applyCoupon", kind: "function", signature: "applyCoupon(orderId: number, code: string): Promise<Order>", steps: ["find", "apply"], calls: ["PercentDiscount", "useDb"], for: ["service:coupons.apply"] },
        ] },
        { path: "server/api/orders/[id]/coupon.post.ts", action: "create", implements: ["endpoint:POST /api/orders/:id/coupon"] },
        { path: "app/pages/checkout.vue", action: "change", symbols: [{ name: "CheckoutPage", kind: "component", status: "change", for: ["screen:checkout"], members: [{ name: "coupon", kind: "prop", status: "new", feature: "cupoes" }] }] },
        { path: "server/db/schema/shipping.ts", action: "create", feature: "envio", symbols: [{ name: "shippingMethods", kind: "const", for: ["table:shipping_methods"] }] },
        { path: "server/api/shipping-methods.get.ts", action: "create", feature: "envio", implements: ["endpoint:GET /api/shipping-methods"] },
    ],
}
const clone = () => JSON.parse(JSON.stringify(PLAN))

test("a valid blueprint has no problems", () => {
    assert.deepEqual(validatePlan(clone()), { problems: [], warnings: [] })
})

test("validation finds duplicates, unknown references, bad statuses and unbuilt items", () => {
    const plan = clone()
    plan.tables.push({ id: "coupons", columns: [] })
    plan.endpoints.push({ id: "list things", status: "new", uses: ["service:nope"] })
    plan.services[0].status = "maybe"
    plan.files[0].action = "make"
    plan.files[1].symbols.push({ name: "orphan" })
    plan.tables[0].columns.push({ name: "x_id", ref: "ghosts.id" })
    const { problems, warnings } = validatePlan(plan)
    for (const text of ["duplicate table:coupons", "invalid status \"maybe\" in service:coupons.apply", "invalid action \"make\"", "symbol:orphan has no kind", "references ghosts.id", "endpoint:list things uses service:nope"]) {
        assert.ok(problems.some((problem) => problem.includes(text)), text)
    }
    assert.ok(warnings.some((warning) => warning.includes("METHOD /path")))
    assert.ok(warnings.some((warning) => warning.includes("nothing builds endpoint:list things")))
})

test("the graph: ids, member ids, deps, soft deps and refs", () => {
    const nodes = buildGraph(clone())
    for (const id of ["feature:cupoes", "column:orders.coupon_id", "symbol:DiscountRule.apply", "symbol:CheckoutPage.coupon", "flow:aplicar", "file:app/pages/checkout.vue"]) assert.ok(nodes.has(id), id)
    assert.ok(nodes.get("column:orders.coupon_id").deps.has("table:coupons"))
    assert.ok(nodes.get("symbol:DiscountRule.apply").deps.has("symbol:DiscountRule"))
    assert.ok(nodes.get("symbol:applyCoupon").soft.has("service:coupons.apply"))
    assert.ok(nodes.get("symbol:applyCoupon").refs.has("symbol:PercentDiscount"))
    assert.deepEqual(nodes.get("symbol:applyCoupon").external, ["useDb"])
    assert.equal(nodes.get("symbol:applyCoupon").status, "new", "symbols follow a created file")
    assert.equal(nodes.get("file:app/pages/checkout.vue").item.lang, "Vue")
    assert.ok(nodes.get("flow:aplicar").deps.has("endpoint:POST /api/orders/:id/coupon"), "flow steps inside alt count")
})

test("removing a feature takes its pieces, the flows through them and the files that only built them", () => {
    const { removed, adjust } = fall(buildGraph(clone()), ["feature:cupoes"])
    for (const id of ["table:coupons", "column:orders.coupon_id", "endpoint:POST /api/orders/:id/coupon", "service:coupons.apply", "flow:aplicar", "symbol:applyCoupon", "symbol:PercentDiscount", "symbol:CheckoutPage.coupon", "file:server/db/schema/coupons.ts", "file:server/api/orders/[id]/coupon.post.ts"]) {
        assert.ok(removed.has(id), id)
        assert.equal(removed.get(id), "feature:cupoes", `${id} fell with the feature`)
    }
    for (const id of ["table:orders", "table:shipping_methods", "symbol:CheckoutPage", "file:app/pages/checkout.vue", "symbol:DiscountRule"]) assert.ok(!removed.has(id), id)
    assert.ok(!removed.has("file:server/services/coupons.ts"), "DiscountRule is for nothing, so the file stays")
})

test("removing a symbol another one calls asks for an adjustment, not a removal", () => {
    const nodes = buildGraph(clone())
    const { removed, adjust } = fall(nodes, ["symbol:DiscountRule"])
    assert.ok(removed.has("symbol:DiscountRule.apply"), "members go with their parent")
    assert.ok(!removed.has("symbol:PercentDiscount"))
    assert.deepEqual(adjust.get("symbol:PercentDiscount"), ["symbol:DiscountRule"])
    const next = impact(nodes, {}, "symbol:PercentDiscount")
    assert.ok(next.adjust.includes("symbol:applyCoupon"))
    assert.deepEqual(next.removed, [])
})

test("decisions as text name what fell and what to adjust", () => {
    const text = reviewText(clone(), { "feature:envio": { action: "remove" }, "table:coupons": { action: "change", note: "add expires_at" }, "symbol:DiscountRule": { action: "keep" } }, "checkout")
    assert.match(text, /^plan decisions checkout/)
    assert.match(text, /- remover feature:envio\n {4}cai também: .*table:shipping_methods/)
    assert.match(text, /- alterar table:coupons: add expires_at/)
    assert.match(text, /- manter symbol:DiscountRule/)
    assert.equal(reviewText(clone(), {}, "x"), "plan decisions x\n(sem decisões)")
})

test("areas come from the path, a file's own area wins, removed files are left out", () => {
    const plan = clone()
    plan.files[5].area = "envio"
    const areas = Object.fromEntries(planAreas(plan).map((area) => [area.name, area.files.map((file) => file.path)]))
    assert.deepEqual(areas.data, ["server/db/schema/coupons.ts", "server/db/schema/shipping.ts"])
    assert.deepEqual(areas.api, ["server/services/coupons.ts", "server/api/orders/[id]/coupon.post.ts"])
    assert.deepEqual(areas.ui, ["app/pages/checkout.vue"])
    assert.deepEqual(areas.envio, ["server/api/shipping-methods.get.ts"])
    assert.ok(!planAreas(plan, { "feature:envio": { action: "remove" } }).some((area) => area.name === "envio"))
    plan.files[5].area = "partilhado"
    assert.ok(planAreas(plan).some((area) => area.name === "shared" && area.files.some((file) => file.path === "server/api/shipping-methods.get.ts")), "older area names still work")
})

test("diff and verify against a current state", () => {
    const current = {
        tables: [{ id: "orders", columns: [{ name: "id" }, { name: "discount_text" }] }],
        endpoints: [],
        files: [{ path: "app/pages/checkout.vue", symbols: [{ name: "CheckoutPage", kind: "component" }] }],
    }
    assert.deepEqual(diffPlan(clone(), current), { problems: [], warnings: [] })
    const wrong = diffPlan(clone(), { tables: [{ id: "coupons", columns: [] }], files: [] })
    assert.ok(wrong.problems.includes("table:orders is marked same but does not exist"))
    assert.ok(wrong.warnings.includes("table:coupons is marked new but already exists"))
    const before = verifyPlan(clone(), current)
    assert.ok(before.missing.includes("table:coupons"))
    assert.ok(before.missing.includes("file:server/services/coupons.ts"))
    assert.ok(before.leftover.includes("column:orders.discount_text"))
    assert.ok(before.missing.includes("table:shipping_methods"))
    const built = {
        tables: [{ id: "orders", columns: [{ name: "id" }, { name: "coupon_id" }] }, { id: "coupons", columns: [{ name: "id" }, { name: "code" }] }],
        endpoints: [{ id: "POST /api/orders/:id/coupon" }],
        files: [
            { path: "server/db/schema/coupons.ts", symbols: [{ name: "coupons", kind: "const" }] },
            { path: "server/services/coupons.ts", symbols: [{ name: "DiscountRule" }, { name: "PercentDiscount" }, { name: "applyCoupon" }] },
            { path: "server/api/orders/[id]/coupon.post.ts", symbols: [] },
            { path: "app/pages/checkout.vue", symbols: [] },
        ],
    }
    assert.deepEqual(verifyPlan(clone(), built, { "feature:envio": { action: "remove" } }), { missing: [], leftover: [] })
})

// Files: a project folder with the kit, a mock and a blueprint.

const root = mkdtempSync(join(tmpdir(), "atelier-plan-"))
after(() => rmSync(root, { recursive: true, force: true }))
const ctx = { root, dir: "docs/mocks" }

test("plan new writes the model, the page and the registry entry, with the mock's options as features", () => {
    init(ctx)
    newMock({ ...ctx, slug: "checkout", title: "Checkout", variants: ["A"], options: { A: ["Cupões", "Envio expresso"] } })
    newPlan({ ...ctx, slug: "checkout", title: "Checkout", mock: "checkout", date: "2026-12-10" })
    const model = readPlan({ ...ctx, slug: "checkout" })
    assert.deepEqual(model.features, [{ id: "cupoes", label: "Cupões", mockOption: "Cupões" }, { id: "envio-expresso", label: "Envio expresso", mockOption: "Envio expresso" }])
    const page = readFileSync(join(root, "docs/mocks/checkout.plan.html"), "utf8")
    assert.match(page, /mock-kit:head:start/)
    assert.match(page, /"mermaid":"https:\/\/cdn\.jsdelivr\.net\/npm\/mermaid@/)
    assert.match(page, /\.\/_kit\/plan-page\.js/)
    assert.ok(existsSync(join(root, "docs/mocks/_kit/plan.js")) && existsSync(join(root, "docs/mocks/_kit/plan-page.js")))
    const registry = JSON.parse(readFileSync(join(root, "docs/mocks/mocks.json"), "utf8"))
    assert.deepEqual(registry.plans, [{ file: "checkout.plan.html", model: "checkout.plan.json", title: "Checkout", date: "2026-12-10", status: "proposta", mock: "checkout.html", review: {} }])
    const index = readFileSync(join(root, "docs/mocks/index.html"), "utf8")
    assert.match(index, /href="checkout\.plan\.html"/)
    assert.throws(() => newPlan({ ...ctx, slug: "checkout", title: "Again" }), /already exists/)
    assert.throws(() => newPlan({ ...ctx, slug: "Bad Slug", title: "x" }), /Invalid slug/)
})

test("check reports a broken model through plan check and the kit check", () => {
    const model = { ...clone(), mock: "checkout" }
    writeFileSync(join(root, "docs/mocks/checkout.plan.json"), JSON.stringify(model))
    assert.deepEqual(checkPlans({ ...ctx, slug: "checkout" }).problems, [])
    model.services[0].uses.push("table:ghosts")
    writeFileSync(join(root, "docs/mocks/checkout.plan.json"), JSON.stringify(model))
    assert.ok(checkPlans({ ...ctx, slug: "checkout" }).problems.some((text) => text.includes("table:ghosts")))
    assert.ok(checkKit(ctx).problems.some((text) => text.includes("table:ghosts")), "the kit check includes the blueprints")
    writeFileSync(join(root, "docs/mocks/checkout.plan.json"), JSON.stringify({ ...clone(), mock: "checkout" }))
    assert.ok(checkPlans({ ...ctx, slug: "nope" }).problems.some((text) => text.includes("not found")))
})

test("decisions: set, save from the page (unknown ids dropped), read as text, impact", () => {
    setDecision({ ...ctx, slug: "checkout", id: "table:coupons", action: "change", note: "add expires_at" })
    assert.deepEqual(getReview({ ...ctx, slug: "checkout" }), { "table:coupons": { action: "change", note: "add expires_at" } })
    assert.throws(() => setDecision({ ...ctx, slug: "checkout", id: "table:nope", action: "remove" }), /not in the blueprint/)
    assert.throws(() => setDecision({ ...ctx, slug: "checkout", id: "table:coupons", action: "drop" }), /Invalid decision/)
    const saved = saveReview({ ...ctx, slug: "checkout", review: { "feature:envio": { action: "remove" }, "table:coupons": { action: "change", note: "add expires_at" }, "table:ghost": { action: "remove" }, "table:orders": { action: "explode" } } })
    assert.deepEqual(Object.keys(saved), ["feature:envio", "table:coupons"])
    assert.match(decisionsText({ ...ctx, slug: "checkout" }), /cai também: .*shipping/)
    assert.ok(planImpact({ ...ctx, slug: "checkout", id: "table:coupons" }).removed.includes("service:coupons.apply"))
    setDecision({ ...ctx, slug: "checkout", id: "table:coupons", action: null })
    assert.deepEqual(Object.keys(getReview({ ...ctx, slug: "checkout" })), ["feature:envio"])
})

test("briefs follow the areas and leave out what the user removed", () => {
    setDecision({ ...ctx, slug: "checkout", id: "symbol:CheckoutPage", action: "change", note: "show the discount" })
    const briefs = planBriefs({ ...ctx, slug: "checkout" })
    assert.deepEqual(briefs.map((brief) => brief.name).sort(), ["api", "data", "ui"])
    const api = briefs.find((brief) => brief.name === "api").text
    assert.match(api, /function `applyCoupon\(orderId: number, code: string\): Promise<Order>`/)
    assert.match(api, /\n {4}1\. find/)
    assert.match(api, /method `apply\(total: number\): number`/)
    assert.doesNotMatch(api, /shipping/)
    assert.match(briefs.find((brief) => brief.name === "ui").text, /symbol:CheckoutPage: show the discount/)
})

test("resolve takes the removals out of the model and keeps the changes to make", () => {
    const result = resolvePlan({ ...ctx, slug: "checkout" })
    assert.ok(result.removed.includes("table:shipping_methods"))
    assert.deepEqual(result.changes, [{ id: "symbol:CheckoutPage", note: "show the discount" }])
    assert.deepEqual(result.decisions.map((item) => [item.statement, item.source]), [["Checkout: fica de fora Envio expresso (feature:envio)", "docs/mocks/checkout.plan.json#feature:envio"]], "the review forgets it, the register does not; code symbols are not recorded")
    assert.deepEqual(resolvePlan({ ...ctx, slug: "checkout" }).decisions, [])
    assert.equal(readRegister(root).decisions.length, 1)
    const model = readPlan({ ...ctx, slug: "checkout" })
    assert.deepEqual(model.features.map((feature) => feature.id), ["cupoes"])
    assert.ok(!model.tables.some((table) => table.id === "shipping_methods"))
    assert.ok(!model.files.some((file) => file.path.includes("shipping")))
    assert.deepEqual(validatePlan(model).problems, [])
    assert.deepEqual(Object.keys(getReview({ ...ctx, slug: "checkout" })), ["symbol:CheckoutPage"])
    setPlanStatus({ ...ctx, slug: "checkout", status: "aprovada" })
    assert.throws(() => setPlanStatus({ ...ctx, slug: "checkout", status: "done" }), /Invalid status/)
})

// Phases: the same blueprint cut by a slice plan.

const PHASES = [
    { id: "F1", title: "Envio", goal: "Choose the shipping", status: "todo", dependsOn: [], items: ["feature:envio"], doneWhen: ["methods listed"], layers: { db: [{ task: "create shipping_methods", kind: "expand" }], api: [{ task: "list the methods" }], docs: [{ task: "describe shipping" }] } },
    { id: "F2", title: "Cupões", goal: "Use a coupon", status: "todo", dependsOn: ["F1"], items: ["feature:cupoes", "screen:checkout"], layers: { ui: [{ task: "coupon field" }] } },
    { id: "F3", title: "Limpeza", goal: "Old field gone", status: "todo", dependsOn: ["F2"], items: ["column:orders.discount_text"], layers: { db: [{ task: "drop discount_text", kind: "contract" }] } },
]
function phased(phases = PHASES) {
    writeFileSync(join(root, "docs/mocks/checkout.plan.json"), JSON.stringify(clone()))
    setDecision({ ...ctx, slug: "checkout", id: "symbol:CheckoutPage", action: null })
    mkdirSync(join(root, "docs/slices"), { recursive: true })
    writeFileSync(join(root, "docs/slices/2026-12-22-loja.json"), JSON.stringify({ slug: "loja", source: { blueprint: "docs/mocks/checkout.plan.json" }, phases }))
}

test("phases: every piece follows the one it hangs from, helpers follow who uses them", () => {
    phased()
    const { slices, of, problems } = planPhases({ ...ctx, slug: "checkout" })
    assert.equal(slices, "loja")
    assert.deepEqual(problems, [])
    for (const [id, phase] of Object.entries({
        "table:shipping_methods": "F1", "column:shipping_methods.id": "F1", "file:server/api/shipping-methods.get.ts": "F1",
        "column:orders.coupon_id": "F2", "symbol:applyCoupon": "F2", "symbol:DiscountRule": "F2", "symbol:DiscountRule.apply": "F2", "file:app/pages/checkout.vue": "F2",
        "column:orders.discount_text": "F3",
    })) assert.deepEqual(of.get(id), [phase], id)
})

test("phases that leave something out, or build it before what it needs, are refused", () => {
    phased([{ ...PHASES[0], items: ["feature:envio", "service:coupons.apply", "table:ghost"] }, { ...PHASES[1], items: ["feature:cupoes"] }])
    const { problems } = planPhases({ ...ctx, slug: "checkout" })
    for (const text of ["table:ghost, which is not in the blueprint", "service:coupons.apply (F1) needs table:coupons, built in F2", "column:orders.discount_text (remove) is in no phase", "screen:checkout (change) is in no phase"]) assert.ok(problems.some((line) => line.includes(text)), text)
    assert.throws(() => planBriefs({ ...ctx, slug: "checkout", phase: "F1" }), /do not fit the blueprint/)
    assert.throws(() => planPhases({ ...ctx, slug: "checkout", slices: "other" }), /No slice plan "other"/)
})

test("briefs of a phase carry only its pieces, its goal and its tasks", () => {
    phased()
    const briefs = planBriefs({ ...ctx, slug: "checkout", phase: "F1" })
    assert.deepEqual(briefs.map((brief) => brief.name).sort(), ["api", "data"])
    const all = briefs.map((brief) => brief.text).join("\n")
    assert.match(all, /Phase: F1 Envio/)
    assert.match(all, /Done when:\n- methods listed/)
    assert.doesNotMatch(all, /coupon/)
    const data = briefs.find((brief) => brief.name === "data").text
    assert.match(data, /- db: create shipping_methods \(expand\)/)
    assert.doesNotMatch(data, /list the methods/)
    assert.match(data, /- docs: describe shipping/, "a task with no area goes to every brief")
    assert.throws(() => planBriefs({ ...ctx, slug: "checkout", phase: "F9" }), /No phase F9/)
    assert.equal(planBriefs({ ...ctx, slug: "checkout" }).length, 3, "without a phase, the whole blueprint")
})

test("a file written in two phases is created in the first and changed in the second", () => {
    const plan = clone()
    plan.files[1].symbols.push({ name: "listShipping", kind: "function", for: ["endpoint:GET /api/shipping-methods"] })
    phased()
    writeFileSync(join(root, "docs/mocks/checkout.plan.json"), JSON.stringify(plan))
    const api = (phase) => planBriefs({ ...ctx, slug: "checkout", phase }).find((brief) => brief.name === "api").text
    assert.match(api("F1"), /- create `server\/services\/coupons\.ts`\n {2}- function `listShipping`/)
    assert.doesNotMatch(api("F1"), /applyCoupon/)
    assert.match(api("F2"), /- change `server\/services\/coupons\.ts`/)
    assert.doesNotMatch(api("F2"), /listShipping/)
})

test("verify up to a phase: later pieces are not missing, later removals are not left over", () => {
    phased()
    const current = {
        adapter: "test",
        tables: [{ id: "orders", columns: [{ name: "id" }, { name: "discount_text" }] }, { id: "shipping_methods", columns: [{ name: "id" }] }],
        endpoints: [{ id: "GET /api/shipping-methods" }],
        files: [{ path: "server/db/schema/shipping.ts", symbols: [{ name: "shippingMethods" }] }, { path: "server/api/shipping-methods.get.ts", symbols: [] }, { path: "app/pages/checkout.vue", symbols: [] }],
    }
    const verify = (phase) => verifyBuild({ ...ctx, slug: "checkout", phase, current })
    assert.deepEqual([verify("F1").missing, verify("F1").leftover, verify("F1").warnings], [[], [], []])
    assert.ok(verify("F2").missing.includes("table:coupons"))
    assert.deepEqual(verify("F2").leftover, [])
    assert.deepEqual(verify("F3").leftover, ["column:orders.discount_text"])
    current.tables.push({ id: "coupons", columns: [] })
    assert.ok(verify("F1").warnings.some((line) => line.includes("table:coupons is already in the code, but it belongs to F2")))
})
