# slice

Cut a task into vertical, incremental phases. Each phase changes the database, the logic, the API
and the screens together, and the app works and shows something new after every one.

## Rules of the cut

- The app works after every phase; one PR per phase.
- Database changes as expand → migrate → contract: never the contract with its expand, nor before
  the phases that stop using the old.
- Vertical: a phase with a single product layer says why.
- Nothing half done is exposed (flag or permission).
- First the main path end to end, then the cases around it, polish and cleanups last.
- Migration numbers from the project's pattern, never repeated.

`slice.mjs check` refuses what it can see in the data: missing or circular dependencies, a
contract before or with its expand, single-layer phases without a reason, repeated migration
numbers, a phase done with tasks open.

## Shown as

The phase × layer matrix and the timeline, drawn inline when the session can draw, else as a
Markdown table and `F1 → F2(F1) → F3(F2)`. The plan lives in `docs/slices/<date>-<slug>.json` with
a generated `.md`; each phase and task goes `todo → doing → review → done`.

## Trello (optional, always asked first)

Lists: Info, Ideias, Deadlines, Fases (or Plataformas, chosen once per project), Todo, Doing,
Review, Done. One card per phase with a checklist per layer and labels by layer (BD, Lógica, API,
UI, Permissões, i18n, Testes, Docs); a phase waits in Fases until its dependencies are done.

The script never talks to Trello: `trello-plan` says what will be created or changed (shown to you
before anything is written), the agent runs it through the session's Trello connector, and
`trello-apply` keeps the ids so later syncs update instead of duplicating. `trello-read` brings
back what you moved or ticked on the board and asks which side stays. Nothing is deleted.

## With refine and atelier

`new <slug> --from-refine <slug>` starts from a closed refine session (goal, decisions, pieces, ideas
left aside); `--from-plan <slug>` links an atelier blueprint: each phase names the pieces it builds, and the
atelier checks the cut, briefs its crew and verifies the code one phase at a time. The atelier's project profile gives
the migration pattern, permissions, tenant scope and the checks each phase runs.

## Script

`skills/slice/scripts/slice.mjs`, no dependencies, run in the project folder: `new`, `set`,
`check`, `status`, `move`, `next`, `md`, `list`, `mode`, `trello-plan`, `trello-apply`,
`trello-read`.

## Install

```text
claude plugin marketplace add gabriel20vieira/agent-skills
claude plugin install slice@gv-agent-skills
```

Then `/reload-plugins`. Start with "slice this: <the task>".

### In the chat (claude.ai, the Claude app)

The skill works there too: it reads what you paste or upload, hands the plan over as a file, and
uses the chat's Trello connector. Make the zip and upload it in the app's skills settings:

```powershell
node plugins/slice/pack-skill.mjs --out slice.zip
```
