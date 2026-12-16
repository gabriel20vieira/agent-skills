---
name: lapidar
description: Use when the user wants to add or change something long, complex or that needs checking before it is built - "lapida isto", refine an idea, "o que há e o que muda", see alternatives, settle open questions - and to recall what was decided before about a topic. Works in rounds - what exists vs what is wanted, contradictions (docs vs code, earlier requests, the decision register), alternatives and forgotten pieces, explained numbered questions with a visual - until nothing is open; keeps every decision in docs/decisions/register.json so later requests that contradict one are caught, and on close fixes the docs and writes the spec.
---

# Lapidar

Refine an idea for a change in rounds until no question, contradiction or collision is left.
Speak to the user in their language. Text in the chat is the default; the browser only when the
user asks for it.

```
LAPIDAR="${CLAUDE_PLUGIN_ROOT}/skills/lapidar/scripts/lapidar.mjs"
```

Every command runs in the project folder. State lives in the project:
`docs/lapidar/<date>-<slug>.json` (one per lapidação, kept in git) and
`docs/decisions/register.json` with the generated `register.md` (one register per project).

## Start

1. `node "$LAPIDAR" list`: an open lapidação on this subject is resumed (`status <slug>`), not
   started again.
2. `node "$LAPIDAR" new <slug> --title "..." --idea "<the user's words>"`.
3. **Recall.** `node "$LAPIDAR" recall <topic words>` for each topic the idea touches. Every
   active decision the idea goes against becomes a contradiction of kind `request-register`
   (`references/decisions.md`).
4. **Read what exists**: `CLAUDE.md`, the docs under `docs/` that cover the subject, and the code
   it touches. When the atelier is installed and the project has `docs/mocks/project.json`,
   `atelier.mjs plan current` gives tables, endpoints and permissions. Never say what exists from
   memory: every piece has its source (`file:line`).

## Each round

Write the round (`references/round.md` has the format and a full example), save it with
`node "$LAPIDAR" round <slug> --file <round.json>` (a file in the scratchpad), and show it.
The four blocks, in this order, each left out when empty:

1. **O que há e o que se quer**: one row per piece (screen, rule, endpoint, table or column,
   permission, job): now, wanted, state (`same`, `change`, `new`, `remove`), source.
2. **Contradições**: both sides with their sources, which one looks right and why. Kinds:
   `docs-code`, `request-request`, `request-register`, `decision-decision`. Each is resolved by a
   question (`resolvedBy`), never silently.
3. **Alternativas e esquecidos**: other ways to the same result (pros, cons, cost); the
   checklist of what is usually forgotten (`references/forgotten.md`), only what applies;
   neighbouring features the change helps or breaks.
4. **Perguntas**: numbered `P<round>.<n>`, each with why it matters, options with one
   recommended (and why), the impact of each option, and a visual.

### Showing it (text by default)

- **Visuals inline first.** When the session has a tool that draws in the chat (an inline
  SVG/diagram or widget tool), draw there what a picture explains better than text: the flow
  before and after, the states, the screen as it would look, the comparison of alternatives.
  Without one, draw in text: before/after tables, one-line flows (`rascunho → emitida → paga`),
  short trees.
- **Choices clickable when they fit.** Questions with 2 to 4 short options go through the
  question tool (up to 4 questions per call, the recommended option first and marked), with the
  why in the question text. Longer questions, or with more options, go as numbered text; the
  user answers "P2.1 b, P2.3 a, o resto como recomendas" or in their own words.
- **Browser only when asked** ("mostra no browser"). Phase 2 of the plugin; until then say it is
  not available yet and keep to the chat.

### Answers

For each answer: `node "$LAPIDAR" answer <slug> <P> --option <id> [--note "<the user's reason>"]`,
or `--text "..."` for an answer in their own words; `--statement` when the decision reads better
rewritten; `--supersedes <D-id>` when it replaces a decision the option did not name. Every
answer becomes a decision in the register. An answer that opens new doubts makes questions for
the next round. "O resto como recomendas" answers each remaining question with its recommended
option.

Then the next round, with what changed since the last one at the top. Repeat until
`node "$LAPIDAR" status <slug>` shows nothing open.

## Close

When nothing is open: show the final picture (the table of pieces with the decisions, no
questions) and ask once whether it is right. Then `node "$LAPIDAR" close <slug>` and, without
asking again, `references/close.md`: decisions recorded, wrong docs fixed, spec and changes
entry written, the next step said. Never commit or push unless `docs/settings.md`
(`git.pushAndPr`) says so.

## Rules

- What exists comes from the code and the docs, with the source; when they disagree it is a
  contradiction, not a guess.
- Never drop a decision: a new one supersedes the old, which stays in the register.
- One round at a time; never ask a question whose answer is already in the register (quote the
  decision instead, and ask only if the user seems to want to change it).
- `node "$LAPIDAR" check` before each round is shown and before closing.
