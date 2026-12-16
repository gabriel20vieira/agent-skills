---
name: fatiar
description: Use when a task should be cut into incremental phases before or while it is built - "fatia isto", "divide em fases", "plano incremental", "o que vai em cada fase", and to track those phases or put them on a Trello board. Cuts the work into vertical phases where each one changes database, logic, API and UI together and leaves the app working (expand/contract migrations, nothing half-done exposed, value and risk first, one PR per phase), keeps each phase's state in docs/fases/, draws the phase × layer matrix, and only after asking creates or syncs a Trello board (Info, Ideias, Deadlines, Fases or Plataformas, Todo, Doing, Review, Done).
---

# Fatiar

Cut a task into vertical, incremental phases: each phase changes the database, the logic, the
API and the screens together, and the app works and shows something new after every one. Speak
to the user in their language.

The script is `scripts/fatiar.mjs` in this skill's folder (Node, no dependencies):

```
FATIAR="${CLAUDE_PLUGIN_ROOT}/skills/fatiar/scripts/fatiar.mjs"   # Claude Code plugin
```

## Where it runs

- **Claude Code (a project folder):** commands run in the project folder; the plan lives in
  `docs/fases/<date>-<slug>.json` with the generated `.md`, and the Trello link in
  `docs/fases/trello.json`. What exists is read from the code and `docs/`.
- **Chat (claude.ai, the Claude app; the skill uploaded as a zip):** no project folder. Work in a
  folder of your own and run the script there when Node is available (else keep the same JSON
  by hand, `references/phase.md`); what exists comes from what the user pastes or uploads; at
  every change hand the plan JSON over as a file to download. Trello works the same through the
  chat's Trello connector.

## 1. Gather

1. `node "$FATIAR" list`: an open plan for this task is continued, not started again.
2. What there is to cut, in this order of preference:
   - a closed lapidação (lapidar plugin): `new <slug> --title "..." --from-lapidar <slug>` takes
     its goal, decisions, pieces and the ideas left aside;
   - an atelier blueprint: `--from-plan <slug>` links `docs/mocks/<slug>.plan.json`; read its
     tables, endpoints, services, screens and symbols marked new, changed or removed;
   - the user's words: `new <slug> --title "..." --goal "..."`.
3. Read what exists (code, `docs/`) and, when present, the atelier's profile
   (`docs/mocks/project.json`): migration pattern and folder, permissions, tenant scope,
   components, and the project's checks (they are each phase's `verify`; tests only when the
   project has them).

## 2. Cut

Write the phases (`references/phase.md`: format and a full example) following
`references/rules.md`:

- every phase leaves the app working and shippable, sized for one PR;
- database changes as expand → migrate → contract, never the contract with its expand nor before
  the phases that stop using the old;
- vertical: a phase that touches one product layer only says why (`onlyLayerBecause`);
- what is half done stays hidden behind a flag or a permission;
- first the main path end to end, even simple; then the cases around it; polish last.

Save with `node "$FATIAR" set <slug> --file <plan.json>` (a file in the scratchpad): it refuses a
plan that breaks the rules. `node "$FATIAR" check <slug>` lists problems and warnings.

## 3. Show and agree

- **The phase × layer matrix** (what each phase does in each layer) and **the timeline** with
  dependencies and deadlines. Draw them inline when the session has a tool that draws in the
  chat (an SVG/diagram or widget tool); otherwise the text of `node "$FATIAR" status <slug>`
  (a Markdown table and `F1 → F2(F1) → F3(F2)`).
- Then ask: join, split, reorder, change a phase's "done when". Choices with 2 to 4 short options
  go through the question tool, the recommended option first.
- After every change: `set` again, `md <slug>` to regenerate the `.md`.

## 4. Trello (optional, always ask first)

Only when the user wants the plan on Trello, or after asking "Pôr o plano num quadro do
Trello?". `references/trello.md` has the lists, cards, labels and the sync. In short:

1. **List 4:** `node "$FATIAR" mode` — when not chosen, ask once ("Fases", recommended with one
   app, or "Plataformas") and save it with `mode phases|platforms`.
2. **Read the board** when the user names one (the connector's board read and list read), into a
   `board.json` (`{ "id", "lists": [{id, name}], "labels": [{id, name}] }`).
3. `node "$FATIAR" trello-plan <slug> [--board board.json]` prints what will be created or
   changed. **Show it to the user and wait for a yes.** Nothing is written before.
4. With the yes: `trello-plan --json --out ops.json` and run the ops in order through the Trello
   connector; collect the id of every op that has a `ref` into
   `{ "board": {id, url}, "refs": { "<ref>": "<id>" } }` and save them with
   `node "$FATIAR" trello-apply <slug> --ids ids.json`.
5. Every later sync shows its own changes and asks again. Nothing is deleted: a card no longer in
   the plan is listed, and archived only on a yes.
6. **Reading back:** read the phase cards (list and checklist items), write `cards.json`, and run
   `node "$FATIAR" trello-read <slug> --file cards.json`. Differences are shown; ask which stays
   (`--take trello` or `--take local`).

Without a Trello connector in the session, say so and keep the plan in the project.

## 5. While building

- `node "$FATIAR" next <slug>`: the phases ready to start (dependencies done).
- `node "$FATIAR" move <slug> <F2> doing|review|done [--task <layer>:<n>]`; `done` is refused
  while a task is open, and a phase cannot start before its dependencies.
- When the board is linked, offer the sync after each move (showing the change first).
- Each phase ends with its `verify` run and the project's checks green.

## Rules

- Never write to Trello without showing what changes and getting a yes for that change.
- Never delete on Trello; archive only on a yes.
- A phase that would break data or leave a screen half done is split or hidden, never shipped as is.
- Never commit or push unless `docs/settings.md` (`git.pushAndPr`) says so.
