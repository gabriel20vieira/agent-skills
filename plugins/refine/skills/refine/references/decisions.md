# The decision register

One per project: `docs/decisions/register.json`, the source, and `docs/decisions/register.md`,
generated from it (`refine.mjs register`; `answer` and `close` regenerate it). Never edit the
Markdown by hand. The atelier writes to the same register what the user decides on its mocks and
blueprints (`source` such as `docs/mocks/checkout.plan.json#feature:envio`).

```json
{
    "decisions": [{
        "id": "D-2026-12-16-03",
        "date": "2026-12-16",
        "topic": ["vendas", "anular", "permissões"],
        "statement": "The operador cancels sales made the same day.",
        "why": "cash errors are fixed on the day",
        "source": "docs/refine/2026-12-16-anular-vendas.json#P2.1",
        "status": "active",
        "supersedes": ["D-2026-11-02-07"]
    }]
}
```

- Every answer becomes a decision (`refine.mjs answer`). Answering a question again supersedes
  the decision of the earlier answer.
- A decision is never deleted. When one changes, the old one gets `status: "superseded"` and
  `supersededBy`, and the new one lists it in `supersedes`.
- Topics are short words the user would use (`vendas`, `stock`, `permissões`), so `recall` finds
  them; accents and case do not matter.

## Recalling

At the start and before each round, `refine.mjs recall <words>` for every topic the round
touches. It prints the active decisions and the superseded ones, each with date, statement, why
and source.

- An active decision the request goes against is a contradiction of kind `request-register`,
  with `"decision": "<id>"`, resolved by a question whose new option has
  `"supersedes": ["<id>"]`. Say it plainly:

  > Em 2026-11-02 (D-2026-11-02-07, vendas) ficou decidido «só o admin anula vendas», porque «a
  > anulação mexe no stock e na faturação». Agora pedes que o operador também anule. Fica o novo
  > (substitui a D-2026-11-02-07) ou mantém-se o antigo?

- A question already answered by an active decision is not asked again: quote the decision.
- A superseded decision that comes back ("afinal como era antes") is a new decision that
  supersedes the current one, with the same statement as the old.

## Big decisions

A decision that changes the architecture or a business rule also gets the docs-keeper file on
close: `docs/decisions/<yyyy-mm-dd>-<slug>.md` with Context, Decision, Consequences and
Alternatives, linking the register id.
