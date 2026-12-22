# Phase: brief

Before any page or code, a short message to the user:

1. **What** will change, in two or three lines, in the user's words where possible.
2. **Decisions** as a numbered list (Decision 1, 2, 3...): each one a real choice, with the
   options and your recommendation.
3. **Phases** this needs, and why: screens (new or changed UI; inline in the chat when it is
   one small piece, `references/inline.md`), theme (the look is open),
   blueprint (data, API, backend flows or several files to plan), build (crew when the
   blueprint has more than one area). Skip what adds nothing.
4. **What you read**: `CLAUDE.md`, the README, specs and earlier decisions under `docs/`
   (`references/crew-docs.md`), the code the change touches. Name what already exists that the
   change reuses.

   Run `node "$ATELIER" recall <words>` for each subject: a decision already taken is quoted, not
   asked again; one the request goes against is a decision for the user (keep it or replace it).

Ask only what you cannot find out. Then start the first phase without waiting for a second yes,
unless a decision blocks it.

When the change is large, record the brief and the decisions under `docs/` (a spec, in the
project's docs language) before the build.
