#!/usr/bin/env node
// atelier: interactive no-build mocks (Vue 3 + Tailwind by CDN) with a growing component
// library, live themes, and blueprints of the data, flows, API and code to build.
//
//   node atelier.mjs init [--dir docs/mocks] [--lang pt-PT] [--from-css f | --from-tokens f] [--update-shell]
//   node atelier.mjs theme --from-css f | --from-tokens f        (the project's theme: "atual")
//   node atelier.mjs theme list
//   node atelier.mjs theme new <name> [--label "..."] [--preset id | --palette id | --brand "#hex" | --css f | --tokens f | --from-theme name]
//   node atelier.mjs theme presets|fonts|palettes [--search "words"]
//   node atelier.mjs theme palette --brand "#hex"
//   node atelier.mjs theme contrast <name>
//   node atelier.mjs theme apply <name>
//   node atelier.mjs theme export <name> [--format web-theme|css|tokens] [--out file]
//   node atelier.mjs new <slug> --title "..." [--variants A,B] [--options "A:X,Y;B:Y,Z"] [--themes "atual,oceano" | "*"] [--decisions "first|second"]
//   node atelier.mjs component <Name> --desc "..."
//   node atelier.mjs index | check [--strict]
//   node atelier.mjs used <slug>
//   node atelier.mjs status <slug> proposta|aprovada|implementada|arquivada
//   node atelier.mjs choice <slug> [--variant B --options "Y,Z"] [--theme name --mode light|dark --style style:id --colors palette:id ("none" clears one)]   (no flags: print the choice)
//   node atelier.mjs serve [--port 8765]
//   node atelier.mjs plan new <slug> --title "..." [--mock <mock-slug>]
//   node atelier.mjs plan check [<slug>] | current | diff <slug> | impact <slug> --id <id>
//   node atelier.mjs plan decisions <slug> [--id <id> --action keep|change|remove|none --note "..."]
//   node atelier.mjs plan resolve|briefs|verify|page <slug> | plan status <slug> --status aprovada
//   node atelier.mjs shots <slug> [--variants A] [--options "X,Y"] [--themes "a,b"] [--style style:id] [--colors palette:id] [--mode dark] [--browser path]
//
// Runs in the repo of the current folder; --dir is relative to the repo root.
import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { scale } from "../assets/kit/color.js"
import { addComponent, applyTheme, ASPECT_KEYS, buildIndex, checkKit, getChoice, init, newMock, parseOptions, renderIndex, setChoice, setStatus, used, writeTheme } from "./kit.mjs"
import { ensureLaunch, projectComponents, readProfile, writeProfile } from "./project.mjs"
import { checkPlans, currentState, decisionsText, diffWithCode, newPlan, planBriefs, planImpact, readPlan, resolvePlan, saveReview, setDecision, setPlanStatus, verifyBuild, writePlanPage } from "./plan.mjs"
import { launchEntry, startServer } from "./serve.mjs"
import { findBrowser, takeShots } from "./shots.mjs"
import { exportTheme, newTheme, readThemes, saveTheme, searchData, themeContrast } from "./themes.mjs"

const USAGE = "Usage: atelier.mjs init | theme [list|new|presets|fonts|palettes|palette|contrast|apply|export] | new <slug> --title \"...\" [--themes a,b] | component <Name> --desc \"...\" | index | check [--strict] | used <slug> | status <slug> <status> | choice <slug> [--variant B --options \"Y,Z\" --theme t --mode dark --style style:id --colors palette:id] | plan [new|check|current|diff|impact|decisions|resolve|briefs|verify|status|page] <slug> | project [detect|write|launch|components] | serve | shots <slug> [--themes a,b --style id --colors id]"
const FLAGS = new Set(["update-shell", "strict", "raw"])
const list = (value) => (value ?? "").split(",").map((item) => item.trim()).filter(Boolean)

/** `theme <action>`: themes for mocks. Without an action, --from-css/--from-tokens rewrites the project's theme. */
function themeCommand(ctx, action, name, options) {
    switch (action) {
        case undefined: {
            if (!options["from-css"] && !options["from-tokens"]) throw new Error(`theme needs an action or --from-css / --from-tokens\n${USAGE}`)
            const source = writeTheme({ ...ctx, fromCss: options["from-css"], fromTokens: options["from-tokens"] })
            const result = buildIndex(ctx)
            console.log(`Theme from ${source}; ${result.written.length} files updated`)
            report(result)
            return 0
        }
        case "list": {
            for (const entry of readThemes(ctx).themes) console.log(`${entry.name}\t${entry.label}\t${entry.source}${entry.dark ? "\tdark" : ""}\t${entry.layout.nav}/${entry.layout.density}`)
            return 0
        }
        case "new": {
            const entry = newTheme({ ...ctx, name, label: options.label, preset: options.preset, palette: options.palette, brand: options.brand, css: options.css, tokens: options.tokens, theme: options["from-theme"] })
            const result = buildIndex(ctx)
            console.log(`Theme ${entry.name} (${entry.label}) from ${entry.source}${entry.dark ? ", with dark mode" : ""}; ${result.written.length} files updated`)
            report(result)
            return 0
        }
        case "presets":
        case "fonts":
        case "palettes": {
            const items = searchData(action, options.search ?? name ?? "")
            for (const item of items) {
                if (action === "presets") console.log(`${item.id}\t${item.label}\t${item.light.primary ?? ""}\t${item.light["font-sans"] ?? ""}`)
                else if (action === "fonts") console.log(`${item.id}\t${item.heading} / ${item.body}\t${item.mood}`)
                else console.log(`${item.id}\t${item.product}\t${item.light.primary}\t${item.notes}`)
            }
            console.log(`${items.length} ${action}`)
            return 0
        }
        case "palette": {
            if (!options.brand) throw new Error("theme palette needs --brand <colour>")
            for (const [step, value] of Object.entries(scale(options.brand))) console.log(`${step}\t${value}`)
            return 0
        }
        case "contrast": {
            const report = themeContrast({ ...ctx, name })
            let failing = 0
            for (const mode of ["light", "dark"]) {
                for (const row of report[mode]) {
                    if (row.level === "fail") failing += 1
                    console.log(`${mode}\t${row.fg} on ${row.bg}\t${row.ratio}:1\t${row.level}`)
                }
            }
            return failing ? 1 : 0
        }
        case "apply": {
            const result = applyTheme({ ...ctx, name })
            console.log(`Theme ${name} is now the mocks' base theme; ${result.written.length} files updated`)
            return 0
        }
        case "export": {
            const text = exportTheme({ ...ctx, name, format: options.format ?? "web-theme", map: options.raw ? null : readProfile(ctx).theme?.map ?? null })
            if (options.out) {
                writeFileSync(resolve(ctx.root, options.out), text)
                console.log(`Wrote ${resolve(ctx.root, options.out)}`)
            } else process.stdout.write(text)
            return 0
        }
        default:
            throw new Error(`Unknown theme action "${action}"\n${USAGE}`)
    }
}

/** `plan <action> <slug>`: blueprints (data, flows, API, code) and the user's decisions on them. */
function planCommand(ctx, action, slug, options) {
    const print = (value) => console.log(typeof value === "string" ? value : JSON.stringify(value, null, 4))
    switch (action) {
        case "new": {
            if (!options.title) throw new Error(`plan new needs --title\n${USAGE}`)
            const result = newPlan({ ...ctx, slug, title: options.title, mock: options.mock })
            console.log(`Blueprint ${result.json} and ${result.html}: write the model, then "plan check ${slug}"`)
            return 0
        }
        case "check": {
            const result = checkPlans({ ...ctx, slug })
            report(result)
            console.log(result.problems.length ? `${result.problems.length} problems` : "Blueprint OK")
            return result.problems.length ? 1 : 0
        }
        case "current": {
            const state = currentState(ctx)
            print(state ?? "No adapter recognises this project: read the code to describe its current state")
            return 0
        }
        case "diff": {
            const result = diffWithCode({ ...ctx, slug })
            report(result)
            console.log(result.adapter ? `Compared with the code (${result.adapter}): ${result.problems.length} problems` : "")
            return result.problems.length ? 1 : 0
        }
        case "impact": {
            if (!options.id) throw new Error(`plan impact needs --id\n${USAGE}`)
            print(planImpact({ ...ctx, slug, id: options.id }))
            return 0
        }
        case "decisions": {
            if (options.id) setDecision({ ...ctx, slug, id: options.id, action: options.action === "none" ? null : options.action, note: options.note })
            print(decisionsText({ ...ctx, slug }))
            return 0
        }
        case "resolve": {
            const result = resolvePlan({ ...ctx, slug })
            console.log(`Removed from the blueprint: ${result.removed.length}${result.removed.length ? ` (${result.removed.join(", ")})` : ""}`)
            if (result.adjust.length) console.log(`Adjust: ${result.adjust.join(", ")}`)
            for (const change of result.changes) console.log(`Change ${change.id}: ${change.note}`)
            return 0
        }
        case "briefs": {
            for (const area of planBriefs({ ...ctx, slug })) console.log(`${area.text}\n\n---\n`)
            return 0
        }
        case "verify": {
            const result = verifyBuild({ ...ctx, slug })
            if (!result.adapter) {
                console.log(result.note)
                return 0
            }
            for (const id of result.missing) console.log(`missing: ${id}`)
            for (const id of result.leftover) console.log(`leftover: ${id}`)
            report(result)
            const failed = result.missing.length + result.leftover.length + result.problems.length
            console.log(failed ? `${result.missing.length} missing, ${result.leftover.length} leftover, ${result.problems.length} rule problems` : "The code matches the blueprint")
            return failed ? 1 : 0
        }
        case "status": {
            setPlanStatus({ ...ctx, slug, status: options.status ?? options.to })
            return 0
        }
        case "page": {
            const registry = JSON.parse(readFileSync(resolve(ctx.root, ctx.dir, "mocks.json"), "utf8"))
            writePlanPage({ ...ctx, slug, title: readPlan({ ...ctx, slug }).title, lang: registry.lang })
            return 0
        }
        default:
            throw new Error(`Unknown plan action "${action}"\n${USAGE}`)
    }
}

export function parseArgs(argv) {
    const positional = []
    const options = {}
    for (let at = 0; at < argv.length; at += 1) {
        const arg = argv[at]
        if (!arg.startsWith("--")) {
            positional.push(arg)
            continue
        }
        const key = arg.slice(2)
        if (FLAGS.has(key)) options[key] = true
        else if (at + 1 >= argv.length || argv[at + 1].startsWith("--")) throw new Error(`--${key} needs a value\n${USAGE}`)
        else options[key] = argv[++at]
    }
    return { positional, options }
}

function projectRoot() {
    try {
        return execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
    } catch {
        return process.cwd()
    }
}

function report({ problems = [], warnings = [] }) {
    for (const line of problems) console.log(`problem: ${line}`)
    for (const line of warnings) console.log(`warning: ${line}`)
}

async function main(argv) {
    const { positional, options } = parseArgs(argv)
    const [command, first, second] = positional
    const root = projectRoot()
    const dir = options.dir ?? "docs/mocks"
    const ctx = { root, dir }
    switch (command) {
        case "init": {
            const result = init({ ...ctx, lang: options.lang, fromCss: options["from-css"], fromTokens: options["from-tokens"], updateShell: options["update-shell"] })
            console.log(`Kit in ${resolve(root, dir)}: ${result.created.length} files created, ${result.kept.length} kept, ${result.removed.length} removed, theme ${result.theme}`)
            const profile = writeProfile(ctx)
            console.log(`${profile.created ? "Wrote" : "Kept"} the project profile ${profile.path} (adapter ${profile.profile.adapter ?? "none"}): review it`)
            const launch = ensureLaunch(ctx)
            if (launch.added.length) console.log(`Added ${launch.added.join(" and ")} to ${launch.path}`)
            return 0
        }
        case "project": {
            if (first === "write") {
                const result = writeProfile(ctx)
                console.log(`${result.created ? "Wrote" : "Updated"} ${result.path}`)
                return 0
            }
            if (first === "launch") {
                const result = ensureLaunch(ctx)
                console.log(result.added.length ? `Added ${result.added.join(" and ")} to ${result.path}` : `${result.path} already has mocks and app`)
                return 0
            }
            if (first === "components") {
                for (const item of projectComponents(ctx.root, readProfile(ctx))) console.log(`${item.name}\t${item.file}`)
                return 0
            }
            if (first && first !== "detect") throw new Error(`Unknown project action "${first}"\n${USAGE}`)
            console.log(JSON.stringify(readProfile(ctx), null, 4))
            return 0
        }
        case "theme":
            return themeCommand(ctx, first, second, options)
        case "plan":
            return planCommand(ctx, first, second, options)
        case "new": {
            if (!options.title) throw new Error(`new needs --title\n${USAGE}`)
            const variants = (options.variants ?? "A").split(",").map((item) => item.trim()).filter(Boolean)
            const decisions = options.decisions ? options.decisions.split("|").map((item) => item.trim()).filter(Boolean) : []
            const themes = list(options.themes)
            // Themes without variants: a sample page to compare themes on.
            const specimen = themes.length > 0 && !options.variants && !options.options
            const { file } = newMock({ ...ctx, slug: first, title: options.title, variants, options: parseOptions(options.options, variants), decisions, themes, specimen })
            console.log(`Created ${file}`)
            return 0
        }
        case "component": {
            const { file } = addComponent({ ...ctx, name: first, description: options.desc ?? "" })
            console.log(`Created ${file}`)
            return 0
        }
        case "index": {
            const result = buildIndex(ctx)
            console.log(`${result.written.length} files updated`)
            report(result)
            return result.problems.length ? 1 : 0
        }
        case "check": {
            const result = checkKit({ ...ctx, strict: Boolean(options.strict) })
            report(result)
            console.log(result.ok ? "Mocks are consistent" : "Run: node atelier.mjs index, then fix the problems above")
            return result.ok ? 0 : 1
        }
        case "used": {
            const names = used({ ...ctx, slug: first })
            console.log(names.length ? names.join("\n") : "none")
            return 0
        }
        case "status": {
            const mock = setStatus({ ...ctx, slug: first, status: second })
            console.log(`${mock.file}: ${mock.status}`)
            return 0
        }
        case "choice": {
            let choice
            if (options.variant || options.theme || ASPECT_KEYS.some((key) => options[key])) {
                const current = getChoice({ ...ctx, slug: first })
                choice = setChoice({
                    ...ctx,
                    slug: first,
                    variant: options.variant ?? current.variant,
                    options: options.options !== undefined ? list(options.options) : options.variant ? [] : current.options,
                    theme: options.theme ?? current.theme,
                    mode: options.mode ?? (options.theme ? "light" : current.mode),
                    // A new theme starts with no picks; otherwise each --<aspect> changes one ("none" clears it).
                    picks: Object.fromEntries(ASPECT_KEYS.map((key) => [key, options[key] === "none" ? null : options[key] ?? (options.theme ? null : current.picks?.[key] ?? null)])),
                    source: "chat",
                })
            } else choice = getChoice({ ...ctx, slug: first })
            console.log(JSON.stringify(choice))
            return 0
        }
        case "serve": {
            const port = Number(options.port ?? 8765)
            const saveChoice = ({ file, variant, options: chosen, theme, mode, picks }) => {
                if (typeof file !== "string" || !/^[a-z0-9][a-z0-9-]*\.html$/.test(file)) throw new Error("Invalid file")
                if (!Array.isArray(chosen) || !chosen.every((item) => typeof item === "string")) throw new Error("Invalid options")
                return setChoice({ ...ctx, slug: file.replace(/\.html$/, ""), variant, options: chosen, theme: theme || undefined, mode: mode || undefined, picks: picks ?? {} })
            }
            // The theme panel saves a theme (or a copy), then the head blocks are rewritten.
            const saveThemeEdits = ({ name, saveAs, label, light, dark, layout, fonts }) => {
                if (label !== undefined && (typeof label !== "string" || label.length > 60)) throw new Error("Invalid label")
                if (fonts !== undefined && (!Array.isArray(fonts) || !fonts.every((url) => typeof url === "string"))) throw new Error("Invalid fonts")
                const entry = saveTheme({ ...ctx, name, saveAs: saveAs || undefined, label, light, dark, layout, fonts })
                buildIndex(ctx)
                return entry
            }
            // The blueprint page saves the whole review: unknown ids and invalid decisions are dropped.
            const saveReviewEdits = ({ file, review }) => {
                if (typeof file !== "string" || !/^[a-z0-9][a-z0-9-]*\.plan\.html$/.test(file)) throw new Error("Invalid file")
                if (!review || typeof review !== "object" || Array.isArray(review)) throw new Error("Invalid review")
                return saveReview({ ...ctx, slug: file.replace(/\.plan\.html$/, ""), review })
            }
            const { url } = await startServer({ root: resolve(root, dir), port, renderIndex: () => renderIndex(ctx), saveChoice, saveTheme: saveThemeEdits, saveReview: saveReviewEdits })
            console.log(`Serving ${resolve(root, dir)} at ${url}`)
            console.log("For .claude/launch.json:")
            console.log(JSON.stringify(launchEntry({ script: fileURLToPath(import.meta.url), dir, port }), null, 4))
            return null
        }
        case "shots": {
            const files = await takeShots({
                ...ctx,
                slug: first,
                browser: options.browser ?? findBrowser(),
                variants: options.variants ? list(options.variants) : null,
                options: options.options === undefined ? null : list(options.options),
                themes: options.themes ? list(options.themes) : null,
                mode: options.mode ?? null,
                picks: { style: options.style ?? null, colors: options.colors ?? null },
            })
            for (const file of files) console.log(file)
            buildIndex(ctx)
            return 0
        }
        default:
            console.error(USAGE)
            return 2
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main(process.argv.slice(2)).then((code) => {
        if (code !== null) process.exitCode = code
    }, (error) => {
        console.error(error.message)
        process.exitCode = 1
    })
}
