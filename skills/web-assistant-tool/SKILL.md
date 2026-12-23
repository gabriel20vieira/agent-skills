---
name: web-assistant-tool
description: Use when the assistant module of a web-foundation Nuxt project needs a new capability - a read tool that looks up data, a chart tool that draws a chart from server-side numbers, or a propose_* tool that suggests a create/update/delete for the user to accept.
---

# Add an assistant tool

Tools live in `server/assistant/tools/<resource>.ts` and are listed in
`server/assistant/registry.ts`. `server/assistant/tools/notes.ts` is the model for the
three kinds. The resource's REST API must exist first (`web-crud-resource`): tools never touch
the database.

## Read tool

```ts
export const listProducts = defineAssistantTool({
    kind: "read",
    name: "list_products",
    description: "List products (id, name, price). Use it for questions about products or prices.",
    parameters: z.object({ search: z.string().max(100).optional().describe("Name contains") }),
    permission: ["products", "read"],
    async run(ctx, args) {
        const rows = await ctx.api<Product[]>("/api/products", { query: { search: args.search } })
        return pickFields(rows.slice(0, 50), ["id", "name", "price"] as const)
    },
})
```

- `ctx.api` calls the app's REST API as the signed-in user; permission and org scoping
  (tenancy) apply automatically.
- Return only the fields the answer needs (`pickFields`), and cap list sizes: every
  token goes to the model.
- `description` says *when* to use it. `.describe()` each parameter.

## Chart tool

```ts
export const chartSalesByMonth = defineAssistantTool({
    kind: "chart",
    name: "chart_sales_by_month",
    description: "Show a chart of sales per month. Use it when the user asks for a chart or trend of sales.",
    parameters: z.object({
        months: z.number().int().min(1).max(24).default(12),
        type: z.enum(["column", "line", "area", "table"]).default("line"),
    }),
    permission: ["sales", "read"],
    async run(ctx, args) {
        const rows = await ctx.api<{ month: string, total: number }[]>("/api/sales/monthly", { query: { months: args.months } })
        return { type: args.type, title: "Sales per month", unit: "€", categories: rows.map(row => row.month), series: [{ name: "Sales", data: rows.map(row => row.total) }] }
    },
})
```

- The server computes every number through `ctx.api`; the model never supplies data for a
  chart. It only learns that a chart was shown and its size.
- Types: `column`, `bar`, `line`, `area`, `stacked`, `donut`, `radar`, `table`. Several
  series give grouped or stacked charts; `donut` uses the first series.
- The loop cleans the result with `normalizeChart` (at most 60 categories and 10 series, one
  finite number per category).

## Propose tool (writes)

```ts
export const proposeProductPrice = defineAssistantTool({
    kind: "propose",
    name: "propose_product_price",
    description: "Propose changing a product's price. The user sees a card and decides.",
    parameters: z.object({ id: z.number().int().positive(), price: z.number().positive() }),
    permission: ["products", "update"],
    async propose(ctx, args) {
        const product = await ctx.api<Product>(`/api/products/${args.id}`)
        return {
            title: "assistant.cards.price.title",
            summary: `Change the price of "${product.name}" from ${product.price} to ${args.price}`,
            fields: [
                { label: "assistant.cards.price.product", value: product.name },
                { label: "assistant.cards.price.price", value: `${args.price} €`, current: `${product.price} €` },
            ],
            request: { method: "PATCH", url: `/api/products/${args.id}`, body: { price: args.price } },
        }
    },
    async verify(ctx, args) {
        const product = await ctx.api<Product>(`/api/products/${args.id}`).catch(() => null)
        return product?.price === args.price
    },
})
```

- Name starts with `propose_` (enforced).
- `propose` reads what it needs to show the user exactly what will change, and returns the
  exact REST call the browser will make.
- `fields` are the lines of the card: `value` is the new value and `current` what the app has
  today (only when it changes something). `label` and `title` are i18n keys (or plain text). Give
  them whenever there is more than one value; without them the card shows only `summary`.
- `summary` is always needed: one clear, specific sentence, also used in the notes to the model.
- Revising is free: `revise_proposal` calls `propose` again with the complete new arguments, so
  keep it free of side effects and the labels the same from one call to the next.
- `request.url` is one of the app's own `/api/...` routes, never an external URL.
- `verify` re-reads the database through the API and returns `true` only if the change
  is really there. For creates, use the `resultId` argument (the id the REST call
  returned); for deletes, check the record is gone (404).
- `permission` is the permission the REST call itself needs.

## Register and test

1. Add the tool to `ASSISTANT_TOOLS` in `server/assistant/registry.ts`, and its step label to
   `assistant.tools.<name>` in `i18n/locales/pt-PT.json` and `en-US.json` (shown in the
   reasoning block; the tool name is the fallback).
   Add the card's texts under `assistant.cards.<name>` in both files.
2. In `test/api/assistant.test.ts`, extend the fake provider trigger (in
   `server/assistant/providers/fake.ts`, e.g. `"propose price: <id> <price>"`) and assert:
   the tool is offered only to roles with the permission, a chart tool emits a `chart` event
   with the expected numbers, a propose creates a pending card and writes nothing, claim + REST + settle ends in `done`, and a settle the database
   does not confirm ends in `failed`.
3. `npm run check && npm run test:api`.
