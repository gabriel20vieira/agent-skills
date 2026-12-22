# Closing

Only when `refine.mjs status <slug>` shows no open question and no unresolved contradiction,
and the user said the final picture is right. Then `refine.mjs close <slug>` (it refuses while
anything is open, and regenerates `register.md`), and do the rest **without asking for
permission**: the loop already settled it with the user.

1. **Decisions.** They are in the register already (each answer). For each big one (architecture
   or a business rule), write `docs/decisions/<yyyy-mm-dd>-<slug>.md` (Context, Decision,
   Consequences, Alternatives) with the register id.
2. **Docs.** Fix every doc that the round showed wrong or that the decisions made out of date:
   the `docs-code` contradictions resolved for the code, the business rules (`docs/domain/`),
   API, data, screens. When the project uses docs-keeper (a generated docs index in
   `CLAUDE.md`), follow its layout: one topic per file, `Updated:` today, `Sources:`, then
   `docs-index.mjs index` and `check`. Write what is decided as decided, even before the code
   exists, marked "decidido em <date> (D-...), por implementar" until it is built.
3. **Spec.** The change as decided, in the project's docs language (`docs.language` in
   `docs/settings.md`): `docs/superpowers/specs/<date>-<slug>-design.md` when the project has
   that folder, else `docs/specs/`. It links the refine session file and the decision ids.
4. **Changes log.** An entry in `docs/changes/` when the project has that folder (docs-keeper's
   `docs-index.mjs change`).
5. **Next step**, in the closing message: build it, or, when the atelier is installed and the
   change has screens or data, its mocks and blueprint: `refine.mjs brief <slug> --out
   docs/mocks/<slug>.brief.md` gives the atelier's brief phase its starting point. With nothing to
   draw and more than one PR's worth of work, the slice skill: `slice.mjs new <slug> --title
   "..." --from-refine <slug>`.

In the chat (no repository), steps 1 to 4 produce files to download: the register, the fixed
docs, the spec. Say which file replaces which.

Never commit or push here unless `git.pushAndPr` in `docs/settings.md` says the agent does.
