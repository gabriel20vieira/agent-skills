# Project settings

> Preferências de trabalho dos agentes neste repo: branch base, limpeza de branches, merge, push e PR, checks antes de commit, língua dos docs, modelos e limites da crew do atelier.

How agents work in this repo. Same format as `templates/nuxt-base/docs/settings.md`:

- empty: not decided yet. Ask the user once, with the options listed, then write the answer
  here (and commit it with the current work).
- `ask`: ask the user every time.
- any other value: follow it without asking.

| Setting | Value | Options | What it decides |
| --- | --- | --- | --- |
| `git.baseBranch` | `main` | branch name | Branch that work starts from and PRs target. |
| `git.integrationBranch` | `main` | branch name (for example `development`), or the same as `git.baseBranch` | Where forks and crew runs are merged and the full suite runs before the PR. Here the same as the base branch: each piece of work goes to `main` through its own PR. |
| `git.deleteMergedBranches` | `yes` | `yes`, `no`, `ask` | After a branch is merged (PR or local): delete it locally and on `origin`, and remove its worktree. Never applies to unmerged commits or a worktree with uncommitted files. |
| `git.mergeMethod` | `merge` | `merge`, `squash`, `rebase`, `ask` | How PRs are merged. |
| `git.pushAndPr` | `agent` | `agent`, `user`, `ask` | Who pushes branches and opens PRs. With `user`, agents stop at a local commit. |
| `checks.beforeCommit` | `node --test skills/*/scripts/*.test.mjs plugins/*/skills/*/scripts/*.test.mjs`; `node plugins/docs-keeper/skills/docs-keeper/scripts/docs-index.mjs check`; `npm run check` in `templates/nuxt-base` when the template changed; for a module, the throwaway-project check in `CLAUDE.md` | commands | What must pass before every commit. |
| `docs.language` | `pt-PT` | `en-US`, `pt-PT`, ... | Language of specs, plans and decision docs. Code and comments stay in English. |
| `crew.models` | `developer sonnet, checker haiku, scribe opus` | `developer <model>, checker <model>, scribe <model>` (suggested as written) | atelier crew: the model each launched agent runs on. The coordinator is the chat itself, on the model the user chose; it may recommend a stronger one, never switch it. |
| `crew.limits` | | `developer N, checker N` (suggested `developer 4, checker 6`) | atelier crew: agents of each role running at once, counted by the coordinator (the chat). |

Add a row when a new recurring question comes up, rather than asking it again in every
session.
