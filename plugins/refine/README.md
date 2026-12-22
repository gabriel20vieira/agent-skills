# refine

Refine an idea for a change in rounds until no question, contradiction or collision is left.

For changes that are long, complex or need checking: the agent reads what the app has (code and
`docs/`), compares it with what you want, and shows each round in four blocks:

1. **What exists and what is wanted**: one row per piece (screen, rule, endpoint, table,
   permission), each `same`, `change`, `new` or `remove`, with the file it was read from.
2. **Contradictions**: docs vs code, what you said now vs an earlier round, what you ask vs a
   decision taken before, two decisions that collide. Both sides with their sources.
3. **Alternatives and forgotten pieces**: other ways to the same result, the checklist of what
   usually gets forgotten (permissions, tenant scope, migrations, empty states, audit, i18n...),
   neighbouring features.
4. **Questions**: numbered (`P2.3`), each with why it matters, options with one recommended, the
   impact of each, and a visual (drawn inline when the session can, else in text).

Text in the chat by default; short choices go through the clickable question tool. On request,
`refine.mjs serve <slug>` opens a page (a tab per round, decisions, Mermaid diagrams, clickable
answers written back to the JSON); `refine.mjs page <slug>` writes the same page as one HTML
file, for a chat artifact.

## Decision memory

Every answer becomes a decision in `docs/decisions/register.json` (with a generated
`register.md`). Nothing is deleted: a new decision supersedes the old one, which stays. Before each
round the agent recalls the decisions on the topics it touches, so it can say "on 2026-11-02 you
decided X because Y; now you ask Z — which stays?".

## Closing

When nothing is open and you confirm the final picture, the agent, without asking again: records
the decisions, fixes the docs that were wrong or out of date, writes the spec and a
`docs/changes/` entry, and says the next step (build it, or the atelier's mocks and blueprint).

## Files in the project

- `docs/refine/<date>-<slug>.json`: one per refine session (rounds, answers), kept in git.
- `docs/decisions/register.json` and `register.md`: one register per project, shared with the
  atelier, which adds what you decide on its mocks and blueprints.

## Script

`skills/refine/scripts/refine.mjs`, no dependencies, run in the project folder:
`new`, `round`, `answer`, `status`, `recall`, `register`, `check`, `close`, `list`, `page`, `serve`,
`hints`, `brief`.

## Atelier

With the atelier's project profile (`docs/mocks/project.json`), `refine.mjs hints` lists what this
project must not forget (permissions, tenant scope, encrypted fields, migrations, tests or not,
components, written rules), and `refine.mjs brief <slug>` writes the brief the atelier's mocks and
blueprint start from.

## Install

```text
claude plugin marketplace add gabriel20vieira/agent-skills
claude plugin install refine@gv-agent-skills
```

Then `/reload-plugins`. Start with "refine this: <the idea>".

### In the chat (claude.ai, the Claude app)

The skill works there too, without a project folder: it reads what you paste or upload, and hands
you the refine session and `register.json` as files at the end of each round (keep `register.json` in a
Project's knowledge so every chat remembers). Make the zip (the `refine/` folder with `SKILL.md`,
references and scripts, without tests) and upload it in the app's skills settings:

```powershell
node plugins/refine/pack-skill.mjs --out refine.zip
```
