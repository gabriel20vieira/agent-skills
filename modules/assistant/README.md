# Module: assistant

A chat assistant for a project built from `templates/nuxt-base`, with tools that respect
the permission matrix. Off by default. Providers: Ollama, Anthropic (Claude), and a fake
one for tests. Design: `docs/superpowers/specs/2026-10-17-assistant-thinking-design.md`
(and spec 2026-09-19 §15).

How it stays safe (spec §15):
- **Reads** go through the app's own REST API with the user's cookie (`ctx.api`), so the
  normal permission checks apply; tools return allow-listed fields only (`pickFields`).
- **Charts** are computed on the server by chart tools; the model never supplies numbers.
- **Tools offered** to the model are filtered by `can()` and re-checked on every call.
- **Writes** are only `propose_*` tools. They create a card; the user accepts; `claim` is
  atomic (`UPDATE ... WHERE state = 'pending' AND version = <the one on screen>`, 409 otherwise); the browser runs the normal
  REST call; `settle` re-reads the database through the tool's `verify()`; a system note
  tells the model what happened.
- **Revisions**: `revise_proposal` (part of the loop, offered with any `propose_*` tool) runs the
  card's own tool again, with its permission and validation, and updates the card in place. Only
  a pending card of the same conversation can change. If the user accepts an older version,
  nothing runs and the card shows the new values (`assistant.proposal_changed`).
- **Keys** live in the server environment (`ANTHROPIC_API_KEY`), never in settings.
- **Monthly limit per company** (20 € by default): every model call is stored with its real cost
  (`assistant_usage`: provider list price x the exchange rate setting), also titles, failed and
  stopped calls. The limit is checked before each model call (429 `assistant.limit_reached`), so a
  month only goes over by the calls already running. Only the platform's admin changes limits.
- At most 6 model calls and 120 s per turn; SSE with `X-Accel-Buffering: no`.

What the user sees:
- The model's reasoning streams live in a block that folds to "Thought for N s" (Ollama
  `think`, Anthropic adaptive thinking with `display: "summarized"`), with each tool step
  as a chip.
- Answers in Markdown (sanitised) and charts in the order they happened. Each proposal made or
  revised leaves one line in the reply that points at its card.
- The cards are in a **panel beside the conversation**, which opens and closes (remembered in a
  cookie); below `lg` it is a sheet. The button always shows how many are waiting, and a new
  card never opens a closed panel. Waiting cards come first; "Accept all" goes in order and stops
  at the first that is not done. A new message leaves waiting cards open.
- A card shows the tool's `fields` ("Price: 10 € -> 12 €"), or its `summary` when it gives none.
  After a revision, the assistant's previous values are struck through.
- Every reply is stored as ordered segments (`assistant_messages.segments`), so a reload
  shows the same reply.
- New conversations get a short title written by the model.
- Above the composer, everyone sees what their company used this month, its limit and when it
  resets; a warning from 80%, and at 100% the composer is off until next month or a higher limit.
- The admin sees every company in the settings tab: use by month, the default limit, the exchange
  rate, and a limit of its own per company (empty: the default; 0: assistant off).

The loop loads the transcript once per turn and only appends to it: Anthropic thinking
blocks are replayed only inside the request that produced them, with the exact history
they were made from.

Adds:
- `server/db/schema/assistant.ts`: conversations, messages (with `segments`), proposals, usage, limits.
- `server/assistant/`:
  - `provider.ts` (`ChatProvider`: `chat` streams thinking/text/tool calls, `complete` for titles)
  - `providers/ollama.ts` + `ollamaStream.ts`, `providers/anthropic.ts` + `anthropicMessages.ts`, `providers/fake.ts`
  - `pricing.ts` (price per model; a new model needs a row, an unknown one costs the dearest)
  - `company.ts` (who a cost is charged to; `with-tenancy/` has the version for organisations)
  - `defineTool.ts` (`defineAssistantTool` with kinds `read`, `chart`, `propose`; `pickFields`)
  - `registry.ts` (`ASSISTANT_TOOLS`)
  - `loop.ts`, `title.ts`
  - `tools/notes.ts` (reference tools: `list_notes`, `chart_notes_by_month`, `propose_note`)
- `server/services/assistantUsage.ts`, `server/api/assistant/usage.get.ts`,
  `server/api/admin/assistant/**` (use and limits).
- `server/services/assistant.ts`, `server/api/assistant/**` (chat, conversations,
  proposals claim/settle/reject).
- `shared/utils/assistant.ts` (events, segments, `applyEvent`, `groupSegments`,
  `normalizeChart`), `shared/schemas/assistant.ts`.
- `app/composables/useAssistantChat.ts`.
- `app/components/`: `AssistantThinkingBlock.vue`, `AssistantMarkdown.vue`,
  `AssistantChartCard.vue`, `AssistantProposalPanel.vue`, `AssistantProposalCard.vue`, `AssistantSettings.vue`,
  `AssistantUsageMeter.vue`, `AssistantUsageBar.vue`, `AssistantUsageSettings.vue`.
- `app/pages/assistente.vue`.
- `test/api/assistant.test.ts` (fake provider), `test/unit/assistantSegments.test.ts`,
  `test/unit/assistantProviders.test.ts`.
- i18n: `nav.assistant`, `assistant.*`, `settings.tabs.assistant`, `errors.assistant.*`.
- Dependencies: `@anthropic-ai/sdk`, `marked`, `dompurify`.

Core edits: see `skills/web-assistant/SKILL.md`.
