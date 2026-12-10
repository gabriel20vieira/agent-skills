# Flows in a blueprint

A flow is one backend path end to end, drawn as a sequence diagram: who calls whom, in order,
with the error branches. Write one per behaviour the user should see and decide on (apply a
coupon, pay, expire coupons at night), not one per endpoint.

```json
{
    "id": "aplicar-cupao",
    "label": "Aplicar cupão",
    "feature": "cupoes",
    "steps": [
        { "from": "screen:checkout", "to": "endpoint:POST /api/orders/:id/coupon", "label": "{ code }" },
        { "from": "endpoint:POST /api/orders/:id/coupon", "to": "service:coupons.apply", "label": "applyCoupon()" },
        { "from": "service:coupons.apply", "to": "table:coupons", "label": "select by code" },
        { "alt": "cupão inválido", "steps": [
            { "from": "service:coupons.apply", "to": "endpoint:POST /api/orders/:id/coupon", "label": "404 coupon.not_found", "reply": true }
        ] },
        { "from": "service:coupons.apply", "to": "table:orders", "label": "update discount" },
        { "from": "service:coupons.apply", "to": "event:orders.updated", "label": "publish" },
        { "from": "endpoint:POST /api/orders/:id/coupon", "to": "screen:checkout", "label": "Order", "reply": true }
    ]
}
```

- `from` and `to` are blueprint ids (screens, endpoints, services, tables, events, jobs). A flow
  falls when any of them falls, so removing a table also removes the flows through it.
- `reply: true` draws a return arrow. `{ "alt": "...", "steps": [...] }` is a branch (errors,
  permissions, empty results); branches can nest.
- Labels are short: the call, the query or the status. The detail lives in the symbols.
- A flow without `feature` is a change to an existing path; with one, it is new with that
  feature.
- Keep each flow under about 15 steps. Split a longer one at a natural boundary (request, job,
  event handler).
