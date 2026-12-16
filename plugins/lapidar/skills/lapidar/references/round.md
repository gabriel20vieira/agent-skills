# A round

The file given to `lapidar.mjs round <slug> --file <round.json>`. Ids are added by the script
(`P<round>.<n>`, `C<round>.<n>`) when the file has none; `resolvedBy` may name the ids the
script will give (the first question of round 2 is `P2.1`).

```json
{
    "summary": "What changed since the last round, in one line",
    "diagrams": [
        { "title": "Sale states (after)", "mermaid": "stateDiagram-v2\n  [*] --> emitida\n  emitida --> anulada: operador (same day)" }
    ],
    "pieces": [
        { "name": "POST /api/empresas/:empresaId/vendas/:id/anular", "state": "change", "now": "only admin", "want": "operador on the same day", "source": "server/api/empresas/[empresaId]/vendas/[id]/anular.post.ts:14" },
        { "name": "vendas.anulada_por", "state": "new", "want": "who cancelled it" }
    ],
    "contradictions": [{
        "kind": "docs-code",
        "a": { "text": "docs say the operador can already cancel", "source": "docs/domain/vendas.md:22" },
        "b": { "text": "the matrix gives vendas:update to admin only", "source": "server/utils/permissions.ts:31" },
        "likely": "b",
        "why": "the code is what runs; the doc was written before the change of 2026-10",
        "resolvedBy": "P1.1"
    }],
    "alternatives": [
        { "title": "A credit note instead of cancelling", "pros": "keeps the sale", "cons": "two documents", "cost": "medium" }
    ],
    "forgotten": [{ "item": "stock", "why": "cancelling must return the products to stock" }],
    "neighbours": [{ "item": "daily cash report", "why": "a cancelled sale must leave the day's total" }],
    "questions": [{
        "question": "Who can cancel a sale?",
        "why": "decides the operador's vendas:update permission and whether the route checks the date",
        "topic": ["vendas", "anular", "permissões"],
        "visual": "now:   admin ──anular──▶ venda\nwant:  admin ──anular──▶ venda\n       operador ──anular (mesmo dia)──▶ venda",
        "options": [
            { "id": "a", "label": "Admin only", "statement": "Only the admin cancels sales.", "impact": "nothing changes" },
            { "id": "b", "label": "Operador on the same day", "statement": "The operador cancels sales made the same day.", "impact": "new permission check by date; docs/domain/vendas.md stays right", "why": "cash errors are fixed on the day", "recommended": true }
        ]
    }]
}
```

- **pieces**: `state` is `same` (exists, stays), `change`, `new` or `remove`. `source` is where
  what exists was read (`file:line`); a `new` piece has none.
- **contradictions**: `kind` is `docs-code`, `request-request` (against an earlier round),
  `request-register` (against a decision of the register: add `"decision": "D-..."`) or
  `decision-decision`. `likely` (`a` or `b`) and `why` say which side looks right.
- **diagrams**: optional, Mermaid sources the browser page draws (flows, states, before/after);
  in the chat draw them inline or as text.
- **questions**: `topic` goes to the decision and to `recall`. `mermaid` (optional) is the
  question's diagram for the browser page, next to the text `visual`. One option is `recommended`, with
  its `why`. `statement` is the decision as it will read in the register (else the label).
  `supersedes` on an option names the decisions it replaces when chosen. `visual` is the text
  version of the picture; draw it inline when the session can.

## In the chat (text)

```
## Ronda 2 — anular vendas
Desde a ronda 1: o operador pode anular; falta decidir o stock e o relatório do dia.

### O que há e o que se quer
| Peça | Hoje | Pretendido | Estado | Fonte |
|---|---|---|---|---|
| POST …/vendas/:id/anular | só admin | operador no próprio dia | muda | anular.post.ts:14 |
| vendas.anulada_por | — | quem anulou | nova | — |

### Contradições
- C2.1 docs × código: `docs/domain/vendas.md:22` diz X; `permissions.ts:31` faz Y.
  Parece certo o código (o doc é anterior a 2026-10). Resolve-se em P2.1.

### Alternativas e esquecidos
- Nota de crédito em vez de anular: mantém a venda; dois documentos; custo médio.
- Esquecido: stock (anular devolve os produtos).

### Perguntas
P2.1 Quem pode anular?
  Porquê: decide a permissão do operador e se a rota verifica a data.
  a) Só o admin — nada muda.
  b) Operador no próprio dia (recomendado: erros de caixa corrigem-se no dia) — verificação por data.
```

When a question tool is available and the options are short, P2.1 goes there instead (label
"b) Operador no próprio dia (recomendado)", description with the impact), and the visual is drawn
inline.
