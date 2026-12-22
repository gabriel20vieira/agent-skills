# The plan and its phases

The file given to `slice.mjs set <slug> --file <plan.json>`. Keys not given keep their value;
`phases` replaces the list. Each phase gets `status: "todo"` and `dependsOn: []` when missing.

```json
{
    "goal": "The operador cancels sales made the same day.",
    "mode": "phases",
    "ideas": [{ "title": "Credit note instead of cancelling", "why": "keeps the sale; two documents" }],
    "deadlines": [{ "title": "Demo to the client", "due": "2026-12-22", "phases": ["F2"] }],
    "phases": [
        {
            "id": "F1",
            "title": "Who cancelled, visible to the admin",
            "goal": "The admin sees who cancelled each sale.",
            "layers": {
                "db": [{ "task": "migration 007: vendas.anulada_por, anulada_em (nullable)", "kind": "expand", "target": "vendas.anulada_por", "migration": "007" }],
                "api": [{ "task": "GET /vendas returns anulada_por" }],
                "ui": [{ "task": "column 'Anulada por' in the list" }],
                "i18n": [{ "task": "pt-PT and en-US texts" }]
            },
            "doneWhen": ["the list shows who cancelled"],
            "verify": ["bun run typecheck", "bun run build"],
            "risk": "low",
            "rollback": "revert the PR; the column stays empty"
        },
        {
            "id": "F2",
            "title": "Operador cancels same-day sales",
            "goal": "The operador sees Cancel on today's sales and the sale becomes cancelled.",
            "dependsOn": ["F1"],
            "due": "2026-12-20",
            "layers": {
                "logic": [{ "task": "anularVenda(): returns stock, records who" }],
                "api": [{ "task": "POST /api/empresas/:empresaId/vendas/:id/anular with vendas:update and today's date" }],
                "ui": [{ "task": "Cancel button in list and detail, confirmation, cancelled state" }],
                "permissions": [{ "task": "operador: vendas:update" }],
                "docs": [{ "task": "docs/domain/vendas.md: same-day rule" }]
            },
            "doneWhen": ["an operador cancels today's sale and stock comes back", "yesterday's sale has no Cancel"],
            "verify": ["bun run typecheck", "bun run build", "by hand: as operador and as admin"],
            "risk": "medium: touches stock",
            "rollback": "remove the permission from operador",
            "flag": null
        }
    ]
}
```

- **layers**: `db`, `logic`, `api`, `ui`, `permissions`, `i18n`, `tests`, `docs`; only those the
  phase touches. Each task: `task`, `status` (`todo`, `doing`, `review`, `done`); db tasks also
  `kind` (`expand`, `migrate`, `contract`), `target` (`table.column`) and `migration` (number).
- **phase**: `id` (`F<n>`), `title`, `goal` (what is seen or done after it), `doneWhen`, `verify`,
  `dependsOn`, `items`, `risk`, `rollback`, `flag`, `due` (`YYYY-MM-DD`), `status`, `platform` (with
  `mode: "platforms"` and a `platforms` list), `onlyLayerBecause`.
- **items** (plans made with `--from-plan`): the blueprint ids the phase builds, such as
  `["feature:cupoes", "table:coupons", "endpoint:POST /api/orders/:id/coupon"]`. List the biggest
  piece that fits; its columns, migrations, symbols and files follow. Each id in one phase only;
  a removed piece goes in its contract phase. `atelier.mjs plan phases <blueprint>` checks them.
- **ideas** go to the Trello list Ideias, **deadlines** to Deadlines.
