# Rules of the cut

1. **The app works after every phase.** The project's checks pass at the end of each one and it
   can be shipped on its own.
2. **One PR per phase.** A phase too big to review at once is split.
3. **Vertical.** A phase changes the layers that together make one visible step: database,
   logic, API, screens, permissions, i18n, docs. A phase with a single product layer (db, logic,
   api, ui, permissions) needs `onlyLayerBecause` (a data migration, a cleanup, a security fix).
4. **Database: expand → migrate → contract.**
   - *expand*: add, never break: new tables, nullable columns or with a default, new indexes.
   - *migrate*: fill or move the data, switch the code to the new shape (both shapes readable
     while it happens).
   - *contract*: remove the old (column, table, code path) only in a later phase, after every
     phase that used it is done. Give contracts a `target` (`table.column`) so `check` can see the
     order.
   - Renaming is expand (new) + migrate (copy, dual write) + contract (drop old), in three phases
     or at least two.
5. **Nothing half done is exposed.** A screen or endpoint not finished sits behind a flag or a
   permission no role has yet; the phase says which (`flag`) and the phase that opens it.
6. **Order by value and risk.** First the main path end to end, even simple (it proves the shape);
   then the cases around it (errors, permissions per role, empty states); then reports,
   polish, cleanups (contracts).
7. **Migrations** follow the project's pattern (atelier profile `migrations.pattern`); a number is
   never used twice, nor one that already exists in the migrations folder.
8. **Tests** only when the project has them; otherwise `verify` is the project's checks
   (typecheck, build) plus what to try by hand.
9. **Every phase says how to undo it** (`rollback`): hide it, revert the PR, a down migration.

## Example: rename `vendas.obs` to `vendas.notas`

| Phase | db | logic / api | ui |
|---|---|---|---|
| F1 | expand: add `notas` (nullable) | write both, read `notas ?? obs` | — |
| F2 | migrate: copy `obs` to `notas` | read `notas` only | field label "Notas" |
| F3 | contract: drop `obs` (target `vendas.obs`, depends on F2) | remove dual write | — |
