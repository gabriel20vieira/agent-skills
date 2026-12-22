# Phase: build (the crew)

Read from the atelier skill for the build phase, and for any big task that splits across agents (code or analysis). You are the coordinator: this chat, the session the user is talking to, on whatever model the user chose. You read and understand, break the problem into
tasks and pieces, say which can run at the same time, brief and launch the agents, review what
comes back, and in the end merge, verify and give the verdict. You write only text (plan,
briefs, report, verdict) and commits of work you accepted, never product code.

## Three agents and you

Each role is a function, run on the model suited to it. You launch every agent yourself; no
agent coordinates other agents, so the work never disappears into a layer you cannot see.

| Role | Who | Model | Function |
|---|---|---|---|
| coordinator | you (this chat) | the one the user chose | understand, decompose, decide what runs in parallel, brief, review, commit accepted work, merge, verdict |
| developer | `atelier:developer` | Sonnet | does one concrete piece: code with tests, or reads one slice and reports findings with citations |
| checker | `atelier:checker` | Haiku | reads, verifies and correlates: runs checks, locates code, confirms claims against sources |
| scribe | `atelier:scribe` | Opus | writes decisions and docs under `docs/`, `CLAUDE.md` if missing |

The coordinator's model is the user's choice and is never switched for them. For a large run
(several areas, a big analysis) you may recommend once, in one line, a stronger model (Opus
or Fable) with `/model`, then go on with the model the session has, whatever the answer.
The agents' models come from `crew.models` in `docs/settings.md` (`developer sonnet,
checker haiku, scribe opus`): pass the role's model as the Agent tool's `model` on every
launch; the agent files only carry the defaults. Limits come from `crew.limits` (`developer
N, checker N`; defaults 4, 6): agents of a role running at once. Developers count their own
checkers (one at a time).

Briefs follow `references/crew-brief.md`. What to read, which skills to pick and how docs are kept
is in `references/crew-docs.md`. Git worktrees are handled by `scripts/worktrees.mjs` (path below as
`$CREW`):

```
CREW="${CLAUDE_PLUGIN_ROOT}/skills/atelier/scripts/worktrees.mjs"
ATELIER="${CLAUDE_PLUGIN_ROOT}/skills/atelier/scripts/atelier.mjs"
```

## When not to use the crew

A change of one or two files with no ambiguity, or a question one file answers: do it
yourself, or launch a single developer or checker with a brief. A crew costs coordination;
spend it only when the work splits. Still record any real decision it involves (a scribe, or a
file under `docs/decisions/` yourself).

## Two modes

Decide the mode from the task before planning, and say which you chose:

- **`code`**: the result is code in the repo (a feature, a refactor, tests). Worktrees per
  area, commits on area branches, checks before anything is accepted.
- **`analysis`**: the result is understanding (research, reading, an audit, a review of a
  large codebase or body of docs). No git: the corpus is split into slices, each slice is
  read and reported with citations, every claim is verified against its source, and the
  findings are correlated into one report under `docs/`.

A task may need both: analyse first (what is there, what must change), then code. Run them
as two passes with their own plan.

## Common start

1. **Clean tree and start branch.** Run `git status --porcelain`. If anything is uncommitted,
   stop and ask the user to commit or stash it. `node "$CREW" base` says where the run should
   start: `git.integrationBranch` of `docs/settings.md` (where forks and runs are merged, e.g.
   `development`), else `git.baseBranch`, else the current branch. When it says `ask: true`
   (you are on another branch), ask the user which one before going on; the run's result is
   merged into the branch the user is on at the end.
2. **Context.** Read `CLAUDE.md`, the README and the project's specs, plans and earlier
   decisions under `docs/` (`references/crew-docs.md`). Specs and docs come first: they say what
   was already decided. Then choose the skills from this session's skills and plugins that
   matter for the task, and the docs each agent must read. Note whether `CLAUDE.md` is
   missing. Read `docs/settings.md`: for each setting the run will use (`crew.models`,
   `crew.limits`, `git.deleteMergedBranches`, `docs.language`, `checks.beforeCommit`) that is
   empty or missing, ask the user now, in one question, and have the first scribe write the
   answers there. Read the project's profile (`docs/mocks/project.json`, or
   `node "$ATELIER" project detect`): its `install`, `checks` and `rules` drive the run.
   **Tests.** Ask developers for tests (`Tests: write`) only when the project has a test
   framework (a `test` script, a test folder, test files) or the blueprint has a test piece;
   otherwise `Tests: none` and the profile's checks are the verification. Never add a test
   framework the user did not ask for.
3. **Plan.** With an approved blueprint (`references/plan.md`), the plan comes from it:
   `node "$ATELIER" plan briefs <slug>` gives one area per build area, with its files and
   every symbol (with `--phase F2` when the blueprint is built in phases: one run per phase, the
   phase in the `runId`); each brief's task is that text, plus `Read first:` the blueprint
   (`<slug>.plan.json`). Otherwise write a short plan: the mode, the tasks, which tasks can run at the same time
   (they share no files and no slice), and the pieces of each task: one developer per
   piece, a checker for a verification. Record the decisions the plan makes. Pick `runId` as
   `<yyyymmdd>-<hhmm>-<slug>` (lowercase, digits and dashes only).
4. **Record the plan.** Launch a scribe in the background with the plan, the decisions, the
   skills and docs chosen, and whether `CLAUDE.md` is missing. In `code` mode it works on
   `runPath` (step 5 below); in `analysis` mode on the repo itself, in `docs/`.

## Mode `code`

5. **Worktrees.** One area per task group that touches its own files; two areas never touch
   the same files. From anywhere in the repo:
   `node "$CREW" start <runId> <area...> --from <start branch> --env .env`.
   `--from` is the branch chosen in step 1. Without `--install` it runs the profile's `install`
   (`bun install --frozen-lockfile`, `npm ci`...) in each area; `--no-install` skips it.
   `--env` copies the project's `.env` (and any other env file git ignores) into every
   worktree, so checks that need the database run there; it refuses a file git does not
   ignore, the copies are never committed and go with the worktree at cleanup. Leave `--env`
   out when the project has no env file or the user does not want it copied.
   It prints the base commit, the run branch (`crew/<runId>/run`) and its worktree
   (`runPath`), and one worktree path and branch per area (`<repo>-crew/<runId>/<area>`, next
   to the repo); use the paths exactly as printed. It refuses a dirty tree, a reused run id
   and unsafe names, and leaves nothing behind when it fails. Each area's check commands are
   the profile's `checks` (from `checks.beforeCommit`, else the `package.json` scripts, else
   `nuxi typecheck` and the build). No agent runs a dev server in a worktree: two runs and
   the user's own server would fight over the ports. Browser checks happen in your checkout,
   after the run is merged.
6. **Launch.** For each area, one developer per piece, in the background and within
   `crew.limits`. Pieces that touch the same files run one after another; pieces on
   different files may run at the same time, even in the same worktree. Every brief carries
   `Mode: code`, the worktree path, the piece's files, `Check:` (the profile's checks),
   `Tests:`, `Model:`, `Skills:` and `Read first:`. With a blueprint, the brief's task is its
   `plan briefs` text, which carries the project rules and, for `ui`, the project's components
   to use.
7. **Monitor.** Keep your own list of the agents you launched and their state. When one
   finishes, read its report and tell the user in a line or two what it did. An agent that
   ends without a report counts as failed: look at what it left. Developers never commit:
   review the piece's diff (`git -C <worktree> diff -- <piece files>`) and its last check,
   then commit those files on the area branch (`git -C <worktree> add -- <piece files>`,
   message `<type>(<area>): <piece>`), naming the files because other developers may be
   editing others in the same worktree. Otherwise send the piece back to a new developer
   with the same brief plus your concrete corrections; after 2 send-backs stop, mark it
   unresolved and decide it yourself or ask the user. Send the decisions and results from each report to a scribe
   (one at a time; batch reports that arrive together).
8. **Merge.** When everything is done: `node "$CREW" merge <runId>`. It merges each area
   branch into `crew/<runId>/run` in the run worktree and lists `merged` and `conflicts`.
   Resolve a trivial conflict there yourself; otherwise ask the user.
9. **Final check.** Launch a checker in `check` mode on the run worktree with the project's
   full checks (`checks.full` in `docs/settings.md` when set, else the profile's `checks`, and
   the tests when the project has them). With a blueprint, also run `node "$ATELIER" plan verify <slug>`
    (with the run's `--phase`)
   in the run worktree (`--dir` relative to it): anything missing or left over is a failure.
10. **Review.** Read `git -C <runPath> diff <base>..HEAD` and judge it against the plan and the
    docs read in step 2. Decide `accepted` or `rejected`, with a one-line verdict.
11. **Record the outcome.** Launch a last scribe with the checks, the verdict and the open
    items, and wait for it.
12. **Clean up.** `node "$CREW" cleanup <runId>` removes the worktrees and deletes every
    area branch already in the run branch. With `git.deleteMergedBranches` set to `no`, run
    `cleanup <runId> --keep-branches` instead (with `ask`, ask first). It lists `kept`
    area branches (conflicts not yet merged): resolve them or ask the user, then run cleanup
    again.
13. **Report** to the user: the run branch `crew/<runId>/run`, the base commit, what each
    area did, the check result, your verdict, the docs written (and `CLAUDE.md` if created),
    and anything unresolved. Propose the next step (review the branch, merge it, open a PR).
    Do not do it.
14. **Finish.** Once the user has merged the run branch (locally or through a PR), follow
    `git.deleteMergedBranches`: with `yes`, from the branch it went into, run
    `node "$CREW" finish <runId>`. It deletes `crew/<runId>/run` locally and on `origin`,
    and refuses if it is not merged. With `ask` (or still empty), ask the user first. With
    `no`, keep it.

## Mode `analysis`

5. **Slices.** Split the corpus into slices a developer can read whole (a folder, a module,
   a set of documents, one question across the corpus). Name the questions every slice must
   answer. Findings go to `docs/analysis/<runId>/<slice>.md`; the report to
   `docs/analysis/<runId>/report.md` (or the project's own layout when it has one).
6. **Launch.** One developer per slice, in the background and within `crew.limits`. Every brief carries `Mode: analysis`,
   `Inputs:` (what to read), `Output:` (the findings file), the questions, `Model:`,
   `Skills:` and `Read first:`. Findings are claims with citations (`file:line`, a document
   and section, a URL), never summaries without a source.
7. **Monitor.** As in `code`: your own list, a line or two to the user per report, failed
   when no report, decisions to a scribe.
8. **Verify.** For each findings file, launch a checker in `verify` mode with the file and
   its inputs: it rereads the sources, marks every claim `confirmed`, `wrong` or `unsupported`,
   and lists what the slices contradict or miss between them. Send wrong and unsupported
   claims back to a developer once; drop what still fails and say so.
9. **Report.** Write `report.md` yourself from the verified findings: answers to the
   questions, the evidence (citations kept), the contradictions and gaps, and what you
   recommend. Judge it against the task and the docs read in step 2.
10. **Record the outcome.** Launch a last scribe with the decisions, the report path and the
    open items, and wait for it. The scribe commits the findings and the report on the
    current branch, as docs.
11. **Report** to the user: the report path, the main answers in a few lines, what could not
    be verified, and the next step you propose (a `code` run, more analysis, nothing).

## Rules

- Never push code, open a PR, merge into the user's branch or rebase. The user does that.
- Crew worktrees are always removed at the end. Deleting merged branches (area branches in
  step 12, the run branch in step 14, any other merged branch of the task) follows
  `git.deleteMergedBranches` in `docs/settings.md`; when it is empty, ask once and record
  the answer. Never delete a branch whose commits are not merged, or a worktree with
  uncommitted files.
- Every real decision ends up in a file under `docs/`, written by a scribe. Nothing important
  lives only in the conversation.
- A rejected run is never reverted automatically. Say what failed and what you propose.
- A piece goes back at most 2 times. Then decide it yourself or ask the user.
- Limits are a rule, not a lock: you count the agents you launched, each developer its one
  checker. Never exceed the platform cap of 20 concurrent subagents
  (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`).
- Keep reports short at every level. Never pass whole logs or whole documents up the tree:
  findings carry citations, not copies.
