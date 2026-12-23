---
name: atelier
description: Use before implementing a large feature, a new screen or flow, or a change to data, API or backend flows - show it first and decide with the user - with interactive mocks of the screens (Vue 3 + Tailwind by CDN, no build), live themes (colours, fonts, corners, motion, layout, dark mode), and a blueprint of the data, flows, API and code symbols (functions, classes, interfaces, traits...) where every piece is kept, changed or removed with its impact shown; then build it from the approved blueprint with a crew of subagents (each role on its own model, git worktrees per area) and check the code against the blueprint. Also use for any big task that splits across agents, including analysing a large body of code or docs, and to try or create themes on their own.
---

# Atelier

See the whole change before writing code, decide it with the user piece by piece, then build
exactly that. Speak to the user in their language. Read only the reference of the phase you are
in.

```
ATELIER="${CLAUDE_PLUGIN_ROOT}/skills/atelier/scripts/atelier.mjs"
CREW="${CLAUDE_PLUGIN_ROOT}/skills/atelier/scripts/worktrees.mjs"
```

(`$MOCK` in the references is the same script as `$ATELIER`.)

## Phases

| Phase | What | Read |
|---|---|---|
| 1. Brief | what is wanted, numbered decisions, which phases it needs | `references/brief.md` |
| 2. Screens | interactive mocks with variants and options; a small change inline in the chat | `references/mocks.md`, `references/inline.md` |
| 3. Theme | characteristics + colours, live | `references/theme-lab.md` |
| 4. Blueprint | data, flows, API, code symbols, as one model the user decides on | `references/plan.md`, `references/flows.md` |
| 5. Approval | the user keeps, changes or removes; you update until "yes" | `references/plan.md` |
| 6. Build | from the blueprint: the crew for several areas, this session for one | `references/crew.md` |
| 7. Check | code against the blueprint; mocks and blueprint marked implemented | `references/plan.md` |

Phases are optional and the brief says which ones the task needs:

- a new screen with backend: all of them;
- backend or data only: brief, blueprint, approval, build, check;
- a look only: brief and theme;
- a large task that splits but needs no design (a refactor, a migration): brief, then build;
- reading and analysing a large body of code or docs: `references/crew.md`, mode `analysis`.

- a small change with something to choose (a button, a badge, an empty state, a label, a
  column): alternatives drawn inline in the chat and one clickable choice, no mock page
  (`references/inline.md`).

## With the other skills

Each works alone; when they are installed, they hand over to one another:

- **Before: `refine`.** The idea still has open questions or contradictions: settle it there
  first. A closed session leaves the brief in `<mocks>/<slug>.brief.md`.
- **After approval: `slice`.** The blueprint is more than one PR's worth: cut it into phases, then
  build one phase at a time (`references/plan.md`, section 5).
- **Always: the decision register** (`docs/decisions/register.json`, shared with `refine`). Before
  proposing, `node "$ATELIER" recall <words>` for what the change touches; a decision it goes
  against is said to the user, with its date, before anything is drawn.

An AI assistant that proposes changes (a chat with something to accept or reject) has an agreed
design, for the mock, the blueprint and the build: `references/assistant.md`.

A change of one or two files with nothing to decide needs none of this: just do it.

## Where things live

Everything the user looks at is in the project's mocks folder (`docs/mocks/` unless `--dir` says
otherwise), served by `node "$ATELIER" serve` and listed in its `index.html`: mocks
(`<slug>.html`), blueprints (`<slug>.plan.html` with `<slug>.plan.json`), themes (`_kit/themes/`)
the recorded choices and decisions (`mocks.json`) and the project's profile (`project.json`:
how the project is built and checked, `references/plan.md`). Working preferences (models, limits, git
cleanup, checks before commit, docs language) are in the project's `docs/settings.md`
(`references/crew-docs.md`).

## Rules

- Nothing is built before the user says yes to what they saw. Decisions, variants and options
  are written in your message as numbered lists, never only inside a page.
- Every page is verified in the browser before it is shown, then sent with screenshots and the
  link (`references/mock-checklist.md`).
- Read what the user decided from the files (`choice <slug>`, `plan decisions <slug>`) and say it
  back in the chat before acting on it.
- What the user settles goes to the register by itself: a mock's choice and a blueprint's
  decisions when they are approved or resolved. Anything else worth remembering (a rule said in
  the chat, a choice made inline that binds later screens): `node "$ATELIER" decide --topic "a,b"
  --statement "..." --why "..."`, with `--supersedes <D-id>` when it replaces one.
- The approved blueprint is the build's specification: briefs come from it (`plan briefs`), and
  the build ends with `plan verify`. A change of mind during the build goes back to the blueprint
  first.
- Never push, open a PR or merge into the user's branch from the crew; the user decides that
  (`docs/settings.md`, `git.pushAndPr`).
