---
name: refine
description: Use when the user wants to add or change something long, complex or that needs checking before it is built - "refine this", "lapida isto", refine an idea, "o que há e o que muda", see alternatives, settle open questions - and to recall what was decided before about a topic. Works in rounds - what exists vs what is wanted, contradictions (docs vs code, earlier requests, the decision register), alternatives and forgotten pieces, explained numbered questions with a visual - until nothing is open; keeps every decision in docs/decisions/register.json so later requests that contradict one are caught, and on close fixes the docs and writes the spec.
---

# Refine

Refine an idea for a change in rounds until no question, contradiction or collision is left.
Speak to the user in their language. Text in the chat is the default; the browser only when the
user asks for it.

The script is `scripts/refine.mjs` in this skill's folder (Node, no dependencies):

```
REFINE="${CLAUDE_PLUGIN_ROOT}/skills/refine/scripts/refine.mjs"   # Claude Code plugin
```

## Where it runs

- **Claude Code (a project folder):** every command runs in the project folder. State lives in
  the project: `docs/refine/<date>-<slug>.json` (one per refine session, kept in git) and
  `docs/decisions/register.json` with the generated `register.md` (one register per project).
  What exists is read from the code and `docs/`.
- **Chat (claude.ai, the Claude app; the skill uploaded as a zip):** there is no project folder.
  - What exists comes from what the user pastes or uploads (files, docs, screenshots) or a
    connected repository; say which pieces you could not check, and ask for them in the round.
  - State: work in a folder of your own (`docs/refine/`, `docs/decisions/` inside it) and run
    the script there when Node is available; otherwise keep the same JSON by hand, in the formats
    of `references/round.md` and `references/decisions.md`.
  - Memory across chats: at the end of every round, hand the user the refine session JSON and
    `register.json` as files to download. When they start again, ask for them (or read them from
    the Project's knowledge, where the user can keep `register.json` so every chat has it).
  - The browser page becomes an artifact: `node "$REFINE" page <slug> --out <file>.html` and
    show that file (answers made there are collected into a text the user pastes back in the
    chat). Without Node, draw the round as an inline visual or widget yourself.
  - On close, the fixed docs and the spec are files to download, not edits to a repository.

## Start

1. `node "$REFINE" list`: an open refine session on this subject is resumed (`status <slug>`), not
   started again.
2. `node "$REFINE" new <slug> --title "..." --idea "<the user's words>"`.
3. **Recall.** `node "$REFINE" recall <topic words>` for each topic the idea touches. Every
   active decision the idea goes against becomes a contradiction of kind `request-register`
   (`references/decisions.md`). The register also holds what was decided on the atelier's mocks and
   blueprints (`source` under `docs/mocks/`).
4. **Read what exists**: `CLAUDE.md`, the docs under `docs/` that cover the subject, and the code
   it touches. Never say what exists from memory: every piece has its source (`file:line`).
5. **The project's own checklist.** `node "$REFINE" hints`: when the project has the atelier's
   profile (`docs/mocks/project.json`), it says what must not be forgotten here (permissions and
   roles, tenant scope, encrypted fields, migrations, whether there are tests, project
   components, written rules). With the atelier installed, `atelier.mjs plan current` also gives
   the tables, endpoints and permissions as they are.

## Each round

Write the round (`references/round.md` has the format and a full example), save it with
`node "$REFINE" round <slug> --file <round.json>` (a file in the scratchpad), and show it.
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
- **Browser only when asked** ("mostra no browser", "abre o refine"):
  `node "$REFINE" serve <slug> [--port 8790]` in the background (Claude Code: through the
  project's `.claude/launch.json` or the browser pane) and give the URL. The page has a tab per
  round and one for decisions, the diagrams drawn (a round's `diagrams` and a question's
  `mermaid`), and answers clickable; they are written to the JSON and the register like
  `answer`. Before the next round, `node "$REFINE" status <slug>` lists the answers given in
  the browser since the last look. Keep a short text summary of each round in the chat too.

### Answers

For each answer: `node "$REFINE" answer <slug> <P> --option <id> [--note "<the user's reason>"]`,
or `--text "..."` for an answer in their own words; `--statement` when the decision reads better
rewritten; `--supersedes <D-id>` when it replaces a decision the option did not name. Every
answer becomes a decision in the register. An answer that opens new doubts makes questions for
the next round. "O resto como recomendas" answers each remaining question with its recommended
option.

Then the next round, with what changed since the last one at the top. Repeat until
`node "$REFINE" status <slug>` shows nothing open.

## Close

When nothing is open: show the final picture (the table of pieces with the decisions, no
questions) and ask once whether it is right. Then `node "$REFINE" close <slug>` and, without
asking again, `references/close.md`: decisions recorded, wrong docs fixed, spec and changes
entry written, the next step said. Never commit or push unless `docs/settings.md`
(`git.pushAndPr`) says so.

**Hand over** (say which one, and go on when the user agrees):

- screens, data, API or flows to see first, and the atelier is installed: its mocks and blueprint;
- nothing to draw, but more than one PR's worth of work, and the slice skill is installed: cut it
  into phases (`slice.mjs new <slug> --title "..." --from-refine <slug>`);
- small and clear: build it.

For the atelier, `node "$REFINE" brief <slug> --out docs/mocks/<slug>.brief.md` writes the brief it
starts from (the decisions, the pieces by state, what not to forget).

## Rules

- What exists comes from the code and the docs, with the source; when they disagree it is a
  contradiction, not a guess.
- Never drop a decision: a new one supersedes the old, which stays in the register.
- One round at a time; never ask a question whose answer is already in the register (quote the
  decision instead, and ask only if the user seems to want to change it).
- `node "$REFINE" check` before each round is shown and before closing.
