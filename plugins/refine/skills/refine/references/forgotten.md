# What is usually forgotten

Go through the list for each round's pieces and keep only what applies to this project and this
change. Each item kept goes into `forgotten` with why it matters here, and becomes a question
when it needs a decision.

| Item | Ask yourself |
|---|---|
| Permissions and roles | Who may do it? Is there a matrix entry for it, and does the route check it? |
| Tenant scope | Does the data belong to one company or organisation? Is the route under its parameter and the query scoped? |
| Data migrations | Does the schema change? Is there a migration, and what happens to the rows that already exist? |
| Encrypted data | Is a new field personal or sensitive (NIF, phone, address)? Encrypted, searchable by a hash, in the backup? |
| States and transitions | Does it add a state or a transition? Who makes it, can it go back, what is final? |
| Numbering | Does it create documents with a number? Per company, per year, gaps allowed? |
| Empty, loading and error states | What does the screen show with no data, while loading, on each error? |
| Audit and history | Must it record who did it and when? |
| Realtime | Must other open tabs or users see it at once? |
| i18n | Every new text through the project's i18n, in each language it has. |
| Money and dates | Amounts in cents, rounding, time zone, "same day" by which clock? |
| Stock, totals, reports | Does it change a total or a report that someone reads (cash of the day, stock value)? |
| Exports and backups | Does it appear in exports, the backup, imports? |
| Mobile and accessibility | Does it work on a small screen and by keyboard? |
| Tests | Only when the project has tests: which behaviour must a test pin? |
| Documentation | Which docs describe this and must change on close? |
| Rollback | If it goes wrong in production, how is it undone? |

With the atelier installed and a project profile (`docs/mocks/project.json`), its `rules`
(endpoint permission, tenant scope, encrypted in backup, migration for schema, unique per tenant)
are checked here too.
