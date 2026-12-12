#!/usr/bin/env node
// Git worktrees for an atelier crew run: one branch and worktree per area, merged into a run branch.
//
//   node worktrees.mjs base
//   node worktrees.mjs start <runId> <area...> [--from <branch>] [--env <file...>] [--install "<cmd>" | --no-install]
//   node worktrees.mjs merge <runId>
//   node worktrees.mjs cleanup <runId> [--keep-branches]
//   node worktrees.mjs finish <runId>
//
// Runs in the repo of the current folder and prints JSON. Branches: crew/<runId>/<area> per
// area and crew/<runId>/run for the merged result. Worktrees live next to the repo, in
// <repo>-crew/<runId>/<area> and <repo>-crew/<runId>/run. The run worktree exists from the
// start so docs and decisions can be committed on the run branch while the areas work.
// cleanup removes the worktrees and every area branch already in the run branch. finish, after
// the user merged the run branch into the current branch, deletes it locally and on origin.
// Never pushes code, never touches the user's checkout, never deletes unmerged work.
//
// base says where a run should start: git.integrationBranch of docs/settings.md, else
// git.baseBranch, else the current branch. start --from starts there (default: HEAD). --env
// copies files git ignores (the .env) into every worktree, so checks that need the database run
// there; they are never committed and go with the worktree. Without --install, the profile's
// install (docs/mocks/project.json) runs in each area worktree; --no-install skips it.
import { execFileSync, execSync } from "node:child_process"
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, statSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const ID = /^[a-z0-9][a-z0-9-]*$/
const RUN = "run"

function git(cwd, ...args) {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
}

/** Appends git's or the command's stderr to an execFileSync/execSync error. */
function withStderr(error) {
    const detail = error.stderr ? String(error.stderr).trim() : ""
    return new Error(detail ? `${error.message.split("\n")[0]}\n${detail}` : error.message)
}

function checkId(value) {
    if (typeof value !== "string" || !ID.test(value)) {
        throw new Error(`Invalid id "${value}": use lowercase letters, digits and dashes`)
    }
}

function areaBranches(repo, runId) {
    const refs = git(repo, "for-each-ref", "--format=%(refname:short)", `refs/heads/crew/${runId}/`)
    return refs.split("\n").filter(Boolean).filter((ref) => ref !== `crew/${runId}/${RUN}`).sort()
}

/** Folder that holds every crew worktree of `repo`: <parent>/<name>-crew. */
export function crewRoot(repo) {
    const path = resolve(repo)
    return join(dirname(path), `${basename(path)}-crew`)
}

/** Removes the run folder and then the crew root when they are empty. */
function isAncestor(repo, ref, target) {
    try {
        git(repo, "merge-base", "--is-ancestor", ref, target)
        return true
    } catch {
        return false
    }
}

function removeEmptyFolders(repo, runId) {
    const root = crewRoot(repo)
    for (const path of [join(root, runId), root]) {
        if (existsSync(path) && readdirSync(path).length === 0) rmdirSync(path)
    }
}

/** A setting's value in docs/settings.md (the first `code` in its row), or "". */
function setting(repo, key) {
    const path = join(repo, "docs", "settings.md")
    if (!existsSync(path)) return ""
    const row = readFileSync(path, "utf8").split(/\r?\n/).find((line) => line.startsWith(`| \`${key}\` |`))
    return row?.split("|")[2]?.match(/`([^`]+)`/)?.[1] ?? row?.split("|")[2]?.trim() ?? ""
}

const hasBranch = (repo, name) => name !== "" && git(repo, "for-each-ref", `refs/heads/${name}`) !== ""

/** Where a run should start: the integration branch, else the base branch, else the current one. */
export function runBase({ repo }) {
    const current = git(repo, "branch", "--show-current")
    const integration = setting(repo, "git.integrationBranch")
    const base = setting(repo, "git.baseBranch")
    const from = [integration, base].find((name) => hasBranch(repo, name)) ?? current
    return { current, integration: integration || null, base: base || null, from, ask: from !== current }
}

/** The install command of the project's profile, if it has one. */
export function profileInstall(repo) {
    const path = join(repo, "docs", "mocks", "project.json")
    if (!existsSync(path)) return undefined
    try {
        return JSON.parse(readFileSync(path, "utf8")).install || undefined
    } catch {
        return undefined
    }
}

/** Env files must exist and be ignored by git, so a commit in a worktree can never take them. */
function checkEnv(repo, files) {
    for (const file of files) {
        if (!existsSync(join(repo, file)) || !statSync(join(repo, file)).isFile()) throw new Error(`--env ${file}: not a file in ${repo}`)
        try {
            git(repo, "check-ignore", "-q", file)
        } catch {
            throw new Error(`--env ${file}: git does not ignore it, so it could be committed; add it to .gitignore first`)
        }
    }
}

function copyEnv(repo, files, path) {
    for (const file of files) {
        mkdirSync(dirname(join(path, file)), { recursive: true })
        copyFileSync(join(repo, file), join(path, file))
    }
}

export function startRun({ repo, runId, areas, install, from = "HEAD", env = [] }) {
    checkId(runId)
    if (!Array.isArray(areas) || areas.length === 0) throw new Error("At least one area is required")
    for (const area of areas) {
        checkId(area)
        if (area === RUN) throw new Error(`Area name "${RUN}" is reserved`)
    }
    if (git(repo, "status", "--porcelain") !== "") {
        throw new Error(`Uncommitted changes in ${repo}: commit or stash them before starting a run`)
    }
    if (git(repo, "for-each-ref", `refs/heads/crew/${runId}/`) !== "") {
        throw new Error(`Run ${runId} already exists`)
    }
    checkEnv(repo, env)
    let base
    try {
        base = git(repo, "rev-parse", "--verify", "-q", `${from}^{commit}`)
    } catch {
        throw new Error(`--from ${from}: no such branch or commit`)
    }
    const runBranch = `crew/${runId}/${RUN}`
    const runPath = join(crewRoot(repo), runId, RUN)
    const worktrees = []
    let runOpen = false
    try {
        git(repo, "branch", runBranch, base)
        git(repo, "worktree", "add", "-q", runPath, runBranch)
        runOpen = true
        copyEnv(repo, env, runPath)
        for (const area of areas) {
            const branch = `crew/${runId}/${area}`
            const path = join(crewRoot(repo), runId, area)
            git(repo, "worktree", "add", "-q", "-b", branch, path, base)
            worktrees.push({ area, branch, path })
            copyEnv(repo, env, path)
            if (install) execSync(install, { cwd: path, stdio: "pipe" })
        }
    } catch (error) {
        // Roll back so the same run id can be retried: nothing of this call survives.
        for (const path of [...(runOpen ? [runPath] : []), ...worktrees.map((tree) => tree.path)]) {
            try { git(repo, "worktree", "remove", "--force", path) } catch {}
        }
        for (const branch of [runBranch, ...worktrees.map((tree) => tree.branch)]) {
            try { git(repo, "branch", "-D", branch) } catch {}
        }
        removeEmptyFolders(repo, runId)
        throw withStderr(error)
    }
    return { base, from, runBranch, runPath, worktrees, env, install: install ?? null }
}

export function mergeRun({ repo, runId }) {
    checkId(runId)
    const runBranch = `crew/${runId}/${RUN}`
    if (git(repo, "for-each-ref", `refs/heads/${runBranch}`) === "") throw new Error(`Run ${runId} not found`)
    const path = join(crewRoot(repo), runId, RUN)
    if (!existsSync(path)) git(repo, "worktree", "add", "-q", path, runBranch)
    const dirty = git(path, "status", "--porcelain")
    if (dirty !== "") throw new Error(`Run worktree ${path} has uncommitted changes: commit or discard them first\n${dirty}`)
    const merged = []
    const conflicts = []
    for (const branch of areaBranches(repo, runId)) {
        const area = branch.slice(`crew/${runId}/`.length)
        try {
            git(path, "merge", "--no-ff", "-m", `merge ${branch}`, branch)
            merged.push(area)
        } catch (error) {
            let merging = true
            try { git(path, "rev-parse", "-q", "--verify", "MERGE_HEAD") } catch { merging = false }
            if (!merging) throw withStderr(error)
            git(path, "merge", "--abort")
            conflicts.push(area)
        }
    }
    return { path, merged, conflicts }
}

export function cleanupRun({ repo, runId, keepBranches = false }) {
    checkId(runId)
    const folder = join(crewRoot(repo), runId)
    const paths = [join(folder, RUN)]
    for (const branch of areaBranches(repo, runId)) paths.push(join(folder, branch.slice(`crew/${runId}/`.length)))
    const removed = []
    for (const path of paths) {
        if (!existsSync(path)) continue
        git(repo, "worktree", "remove", "--force", path)
        removed.push(path)
    }
    // Drops the records of worktrees whose folder was deleted by hand.
    git(repo, "worktree", "prune")
    removeEmptyFolders(repo, runId)
    const deleted = []
    const kept = []
    const runBranch = `crew/${runId}/${RUN}`
    const hasRun = git(repo, "for-each-ref", `refs/heads/${runBranch}`) !== ""
    for (const branch of areaBranches(repo, runId)) {
        if (keepBranches || !hasRun || !isAncestor(repo, branch, runBranch)) {
            kept.push(branch)
            continue
        }
        git(repo, "branch", "-D", branch)
        deleted.push(branch)
    }
    return { removed, deleted, kept }
}

export function finishRun({ repo, runId }) {
    checkId(runId)
    const runBranch = `crew/${runId}/${RUN}`
    if (git(repo, "for-each-ref", `refs/heads/${runBranch}`) === "") throw new Error(`Run ${runId} not found`)
    if (existsSync(join(crewRoot(repo), runId)) || areaBranches(repo, runId).length > 0) {
        throw new Error(`Run ${runId} still has worktrees or area branches: run cleanup ${runId} first`)
    }
    const current = git(repo, "branch", "--show-current")
    if (!isAncestor(repo, runBranch, "HEAD")) throw new Error(`${runBranch} is not merged into ${current || "HEAD"}`)
    git(repo, "branch", "-D", runBranch)
    const remote = []
    let remotes = ""
    try { remotes = git(repo, "remote") } catch { remotes = "" }
    if (remotes.split("\n").includes("origin") && git(repo, "ls-remote", "--heads", "origin", runBranch) !== "") {
        git(repo, "push", "-q", "origin", "--delete", runBranch)
        remote.push(runBranch)
    }
    return { deleted: [runBranch], remote }
}

function main(argv) {
    const [command, runId, ...rest] = argv
    const usage = "Usage: worktrees.mjs base | start <runId> <area...> [--from <branch>] [--env <file...>] [--install \"<cmd>\" | --no-install] | merge <runId> | cleanup <runId> [--keep-branches] | finish <runId>"
    const repo = resolve(git(process.cwd(), "rev-parse", "--show-toplevel"))
    if (command === "base") return runBase({ repo })
    if (command === "start") {
        const areas = []
        const env = []
        let install
        let from = "HEAD"
        let noInstall = false
        for (let index = 0; index < rest.length; index++) {
            const word = rest[index]
            if (word === "--install") {
                install = rest[++index]
                if (!install || install.startsWith("--")) throw new Error(`--install needs a command\n${usage}`)
            } else if (word === "--from") {
                from = rest[++index]
                if (!from || from.startsWith("--")) throw new Error(`--from needs a branch\n${usage}`)
            } else if (word === "--env") {
                while (index + 1 < rest.length && !rest[index + 1].startsWith("--")) env.push(rest[++index])
                if (!env.length) throw new Error(`--env needs at least one file\n${usage}`)
            } else if (word === "--no-install") noInstall = true
            else areas.push(word)
        }
        return startRun({ repo, runId, areas, install: noInstall ? undefined : install ?? profileInstall(repo), from, env })
    }
    if (command === "merge") return mergeRun({ repo, runId })
    if (command === "cleanup") return cleanupRun({ repo, runId, keepBranches: rest.includes("--keep-branches") })
    if (command === "finish") return finishRun({ repo, runId })
    throw new Error(usage)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    try {
        console.log(JSON.stringify(main(process.argv.slice(2)), null, 4))
    } catch (error) {
        console.error(error.message)
        process.exit(1)
    }
}
