# Trello

Optional. Writing to a board is an action outside the project: **show what will change and wait
for a yes, every time**. A yes covers only what was shown.

## Lists (default)

| # | List | Cards |
|---|---|---|
| 1 | Info | one card: title, goal, links to the plan, refine session and blueprint, the decisions |
| 2 | Ideias | `ideas` of the plan (from the refine session's alternatives and neighbours, or said on the way) |
| 3 | Deadlines | one card per `deadlines` entry, with its due date and the phases it waits on |
| 4 | Fases (or Plataformas) | phase cards whose dependencies are not done yet; with platforms, also one card per platform with a checklist of its phases |
| 5 | Todo | phase cards ready to start |
| 6 | Doing | the phase being built |
| 7 | Review | the phase waiting for review or its PR |
| 8 | Done | finished phases |

- **Phase card:** name `F2 · <title>` (`[platform]` at the end in platform mode), description
  with goal, "Feito quando", "Verificar", dependencies, risk, undo, flag; due date from `due`;
  one checklist per layer with its tasks; labels for the layers it touches.
- **Labels:** BD (purple), Lógica (blue), API (sky), UI (green), Permissões (red), i18n (yellow),
  Testes (orange), Docs (black).
- **List 4** is chosen once per project (`slice.mjs mode phases|platforms`): ask, with "Fases"
  recommended when there is one app.

## Sync

`trello-plan` compares the plan with what was stored in `docs/slices/trello.json` (and, with
`--board`, with the board as read now: lists and labels are reused by name, case and accents
ignored). It prints a summary to show the user, or with `--json` the operations:

| op | Connector call |
|---|---|
| `board.create` | board write `create` (ask which workspace; private by default) |
| `list.create` | list write `create` on the board, `pos` as given |
| `label.create` | board write `create_label` with `name` and `color` |
| `card.create` | card write `create` on `list` with `name`, `desc`, `due` |
| `card.label` | card write `attach_label` |
| `card.update` | card write `update` (`name`, `desc`, `due`) |
| `card.move` | card write `move` to `list` |
| `checklist.create` | checklist write `create` on the card |
| `checklist.item` | checklist write `add_item`; then `update_item` with `checked: true` when `checked` |
| `checklist.item.update` | checklist write `update_item` (`text`, `checked`) |

Values like `list:Todo`, `label:UI`, `card:phase:F2`, `checklist:phase:F2/UI` are refs to things
created earlier in the same run: use the id you got for that ref. After the run, save every
ref's id: `{ "board": { "id", "url" }, "refs": { "list:Todo": "<id>", "card:phase:F2": "<id>", ... } }`
→ `slice.mjs trello-apply <slug> --ids ids.json`. The next `trello-plan` then only updates,
moves and checks.

`gone` lists cards no longer in the plan: never archive them without a yes.

## Reading back

When the user moves cards or ticks items on Trello, read the phase cards (their list name and
checklist items with state) into `{ "cards": [{ "id", "list": "<list name>", "checkItems":
[{ "id", "state": "complete" | "incomplete" }] }] }` and run `slice.mjs trello-read <slug> --file
cards.json`. It shows each difference; ask which stays, then `--take trello` (the board wins) or
`--take local` (the plan wins; the next sync moves the cards back).
