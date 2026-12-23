// node --test plugins/atelier/skills/atelier/scripts/plugin.test.mjs
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { test } from "node:test"

const pluginRoot = resolve(import.meta.dirname, "../../..")
const repoRoot = resolve(pluginRoot, "../..")
const skillDir = join(pluginRoot, "skills", "atelier")
const read = (...parts) => readFileSync(join(...parts), "utf8").replace(/\r\n/g, "\n")
const ref = (name) => read(skillDir, "references", name)
const list = (value) => value.split(",").map((item) => item.trim()).filter(Boolean)

/** Reads the `key: value` lines between the leading `---` markers. */
export function frontmatter(path) {
    const text = readFileSync(path, "utf8").replace(/\r\n/g, "\n")
    const match = text.match(/^---\n([\s\S]*?)\n---\n/)
    assert.ok(match, `${path} has no frontmatter`)
    const fields = {}
    for (const line of match[1].split("\n")) {
        const at = line.indexOf(":")
        if (at > 0) fields[line.slice(0, at).trim()] = line.slice(at + 1).trim()
    }
    return fields
}

test("marketplace lists atelier instead of mock-kit and dev-crew", () => {
    const marketplace = JSON.parse(read(repoRoot, ".claude-plugin", "marketplace.json"))
    const entry = marketplace.plugins.find((plugin) => plugin.name === "atelier")
    assert.ok(entry, "atelier entry missing")
    assert.equal(entry.source, "./plugins/atelier")
    for (const name of ["mock-kit", "dev-crew"]) assert.ok(!marketplace.plugins.some((plugin) => plugin.name === name), `${name} is now part of atelier`)
    assert.equal(marketplace.plugins.find((plugin) => plugin.name === "web-foundation").source, "./")
})

test("plugin manifest", () => {
    const manifest = JSON.parse(read(pluginRoot, ".claude-plugin", "plugin.json"))
    assert.equal(manifest.name, "atelier")
    assert.equal(manifest.version, "0.6.1")
    assert.ok(manifest.author?.name)
})

test("one skill, routing by phase, and every cited file exists", () => {
    assert.deepEqual(readdirSync(join(pluginRoot, "skills")), ["atelier"])
    const text = read(skillDir, "SKILL.md")
    assert.match(text, /^---\nname: atelier\ndescription: Use /)
    for (const phase of ["Brief", "Screens", "Theme", "Blueprint", "Approval", "Build", "Check"]) assert.match(text, new RegExp(`\\| \\d\\. ${phase} \\|`), phase)
    for (const name of ["brief.md", "mocks.md", "theme-lab.md", "plan.md", "flows.md", "crew.md", "crew-docs.md", "mock-checklist.md", "inline.md", "assistant.md"]) assert.ok(text.includes(`references/${name}`), name)
    const files = [join(skillDir, "SKILL.md"), ...readdirSync(join(skillDir, "references")).map((name) => join(skillDir, "references", name))]
    for (const file of files) {
        const body = readFileSync(file, "utf8")
        for (const [, path] of body.matchAll(/(?<![\w/])((?:references\/[\w-]+\.md)|(?:scripts\/[\w/-]+\.mjs))/g)) assert.ok(existsSync(join(skillDir, path)), `${file} cites ${path}`)
        for (const [, name] of body.matchAll(/\$REF\/([\w-]+\.md)/g)) assert.ok(existsSync(join(skillDir, "references", name)), `${file} cites ${name}`)
        assert.doesNotMatch(body, /mock-kit\.mjs|skills\/mock-kit|skills\/dev-crew|dev-crew:/, `${file} still names the old plugins`)
    }
})

test("the blueprint reference covers the model, the decisions and the build", () => {
    const text = ref("plan.md")
    for (const word of ["plan new", "plan check", "plan decisions", "plan resolve", "plan briefs", "plan verify", "plan diff", "symbols", "members", "for", "calls", "feature"]) assert.ok(text.includes(word), word)
})

test("mocks stay interactive, white and shown with screenshots", () => {
    const text = ref("mocks.md")
    assert.match(text, /always white/i)
    assert.match(text, /shots <slug>/)
    assert.match(text, /clickable/)
    assert.match(text, /alert\(\)/)
    assert.match(text, /desktop, tablet and mobile/)
    assert.match(text, /--options/)
    assert.match(text, /choice <slug>/)
    assert.match(text, /@md:/)
})

test("versions are pinned to exact versions in one file", () => {
    const kit = join(skillDir, "assets", "kit")
    const versions = JSON.parse(read(kit, "versions.json"))
    assert.deepEqual(Object.keys(versions).sort(), ["lucide", "mermaid", "tailwind", "vue"])
    for (const url of Object.values(versions)) assert.match(url, /^https:\/\/cdn\.jsdelivr\.net\/npm\/[@\w/.-]+@\d+\.\d+\.\d+\//)
    const shell = readdirSync(join(kit, "shell"))
    for (const file of ["kit.js", "plan.js", "plan-page.js"].map((name) => join(kit, name)).concat(shell.map((name) => join(kit, "shell", name)))) {
        assert.doesNotMatch(readFileSync(file, "utf8"), /cdn\.jsdelivr|unpkg\.com/, `${file} must not hard-code a CDN URL`)
    }
    assert.ok(!shell.includes("MockState.js"), "the simulated state lives in the bar")
    const bar = read(kit, "shell", "MockBar.js")
    assert.ok(bar.indexOf("in DEVICES") < bar.indexOf("in mock.variants"), "variants come after the device buttons")
    assert.ok(bar.indexOf("rotate-ccw") < bar.indexOf("basis-full") && bar.indexOf("basis-full") < bar.indexOf("in mock.variants"), "Reset stays in the screens row; variants get their own row")
    assert.match(bar, /mock.t.stateShort/)
    assert.match(bar, /mock\.t\.where/, "a Where panel says where each option acts")
    assert.match(bar, /v-if="name === mock\.variant && options\.length"/, "options appear only next to the selected variant")
    assert.match(bar, /<mock-json :value="mock.state"><\/mock-json>/, "the state is a searchable, collapsible JSON tree")
    assert.match(read(kit, "shell", "MockFrame.js"), /@container/)
    for (const name of ["MockBar", "MockFrame", "MockOption", "MockVariant", "MockToast", "MockModal", "MockJson", "MockStepper", "MockIcon", "MockAspectPanel", "MockThemePanel"]) assert.ok(shell.includes(`${name}.js`), name)
})

test("the theme phase drives the kit's theme tools", () => {
    const text = ref("theme-lab.md")
    assert.match(text, /skills\/atelier\/scripts\/atelier\.mjs/)
    for (const command of ["theme new", "theme contrast", "theme export", "theme apply", "--themes", "choice <slug>", "shots <slug>"]) assert.ok(text.includes(command), command)
})

test("theme data ships with its sources and licences", () => {
    const data = join(skillDir, "assets", "kit", "data")
    const notice = read(data, "NOTICE.md")
    for (const word of ["tweakcn", "ui-ux-pro-max", "Apache License", "MIT License"]) assert.ok(notice.includes(word), word)
    for (const file of ["presets.json", "palettes.json", "fonts.json", "styles.json", "motion.json"]) assert.ok(JSON.parse(read(data, file)).source, file)
})

// The crew: four roles, each pinned to its model and effort.

test("agents pin model and effort", () => {
    const expected = { developer: ["sonnet", "medium"], checker: ["haiku", "low"], scribe: ["opus", "medium"] }
    assert.deepEqual(readdirSync(join(pluginRoot, "agents")).sort(), Object.keys(expected).map((name) => `${name}.md`).sort())
    for (const [name, [model, effort]] of Object.entries(expected)) {
        const fields = frontmatter(join(pluginRoot, "agents", `${name}.md`))
        assert.equal(fields.name, name)
        assert.equal(fields.model, model, `${name} model`)
        assert.equal(fields.effort, effort, `${name} effort`)
        assert.match(fields.description, /^Use/, `${name} description`)
        assert.doesNotMatch(read(pluginRoot, "agents", `${name}.md`), /dev-crew/, `${name} still names dev-crew`)
    }
})

test("checker has no edit tools, scribe launches nobody", () => {
    assert.deepEqual(list(frontmatter(join(pluginRoot, "agents", "checker.md")).tools), ["Read", "Grep", "Glob", "Bash"])
    const scribe = list(frontmatter(join(pluginRoot, "agents", "scribe.md")).tools)
    for (const tool of ["Read", "Write", "Edit", "Bash"]) assert.ok(scribe.includes(tool), tool)
    assert.ok(!scribe.includes("Agent"))
})

test("the crew phase names every agent, reads docs before planning, and has both modes", () => {
    const text = ref("crew.md")
    for (const agent of ["atelier:developer", "atelier:checker", "atelier:scribe"]) assert.ok(text.includes(agent), agent)
    assert.match(text, /You are the coordinator: this chat/, "the chat coordinates")
    assert.match(text, /never switched for them/, "the user's model is kept")
    for (const file of ["crew.md", "crew-brief.md", "crew-docs.md"]) assert.doesNotMatch(ref(file), /atelier:coordinator|principal/i, file)
    assert.ok(text.includes("references/crew-docs.md"))
    assert.ok(text.indexOf("**Context.**") < text.indexOf("**Plan.**"), "Context step comes before Plan")
    assert.match(text, /`crew.models`/)
    assert.match(text, /`crew.limits`/)
    assert.match(text, /## Mode `code`/)
    assert.match(text, /## Mode `analysis`/)
    assert.match(text, /plan briefs/, "the build starts from the blueprint")
    assert.match(text, /plan verify/, "the build ends with the blueprint check")
})

test("agents handle both modes", () => {
    for (const name of ["developer"]) {
        const text = read(pluginRoot, "agents", `${name}.md`)
        assert.match(text, /Mode `code`/, `${name} code`)
        assert.match(text, /Mode `analysis`/, `${name} analysis`)
    }
    const checker = read(pluginRoot, "agents", "checker.md")
    for (const mode of ["check", "locate", "verify"]) assert.match(checker, new RegExp(`## Mode \`${mode}\``), mode)
})

test("briefs carry mode and model", () => {
    const text = ref("crew-brief.md")
    for (const field of ["Mode", "Model", "Inputs", "Output"]) assert.match(text, new RegExp(`^${field}: `, "m"), field)
    const docs = ref("crew-docs.md")
    assert.match(docs, /`crew.models`/)
    assert.match(docs, /`developer N, checker N`/)
})

test("the plugin has no dashboard", () => {
    const files = []
    const walk = (dir) => {
        for (const entry of readdirSync(dir)) {
            const path = join(dir, entry)
            if (statSync(path).isDirectory()) walk(path)
            else if (/\.(md|json)$/.test(path) && !path.includes(`${join("kit", "data")}`)) files.push(path)
        }
    }
    walk(pluginRoot)
    for (const path of files) assert.doesNotMatch(readFileSync(path, "utf8"), /ArtifactData|dashboard/i, `${path} mentions a dashboard`)
})

test("register.mjs is the same file as in the refine plugin (each installs on its own)", () => {
    const here = readFileSync(join(import.meta.dirname, "register.mjs"), "utf8")
    assert.equal(here, readFileSync(join(import.meta.dirname, "../../../../refine/skills/refine/scripts/register.mjs"), "utf8"))
})
