// node --test plugins/slice/skills/slice/scripts/plugin.test.mjs
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { test } from "node:test"

const pluginRoot = resolve(import.meta.dirname, "../../..")
const repoRoot = resolve(pluginRoot, "../..")
const skillDir = join(pluginRoot, "skills", "slice")
const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n")
const skill = () => read(join(skillDir, "SKILL.md"))

test("marketplace lists slice", () => {
    const marketplace = JSON.parse(read(join(repoRoot, ".claude-plugin", "marketplace.json")))
    const entry = marketplace.plugins.find((plugin) => plugin.name === "slice")
    assert.ok(entry, "slice entry missing")
    assert.equal(entry.source, "./plugins/slice")
})

test("plugin manifest and license", () => {
    const manifest = JSON.parse(read(join(pluginRoot, ".claude-plugin", "plugin.json")))
    assert.equal(manifest.name, "slice")
    assert.equal(manifest.version, "0.2.0")
    assert.equal(manifest.license, "MIT")
    assert.ok(existsSync(join(pluginRoot, "LICENSE")))
})

test("skill frontmatter, size and cited files", () => {
    const text = skill()
    assert.match(text, /^---\nname: slice\ndescription: Use /)
    assert.ok(text.match(/^description: (.*)$/m)[1].length <= 1024, "the Claude app caps the description at 1024 characters")
    const cited = [...text.matchAll(/(references\/[\w-]+\.md)/g)].map((match) => match[1])
    for (const path of ["references/rules.md", "references/phase.md", "references/trello.md"]) assert.ok(cited.includes(path), `${path} not cited`)
    for (const path of new Set(cited)) assert.ok(existsSync(join(skillDir, path)), path)
})

test("the skill keeps its rules: ask before Trello, never delete, chat mode, inline visuals", () => {
    const text = skill()
    assert.match(text, /Show it to the user and wait for a yes/)
    assert.match(text, /Never write to Trello without showing what changes/)
    assert.match(text, /Never delete on Trello/)
    assert.match(text, /\*\*Chat \(claude\.ai/)
    assert.match(text, /Draw them inline/)
    assert.match(text, /expand → migrate → contract/)
    assert.match(text, /Never commit or push/)
    assert.match(read(join(skillDir, "references", "trello.md")), /Info[\s\S]*Ideias[\s\S]*Deadlines[\s\S]*Fases \(or Plataformas\)[\s\S]*Todo[\s\S]*Doing[\s\S]*Review[\s\S]*Done/)
})

test("the chat zip: slice/ with SKILL.md first, references and the script, no tests", async () => {
    const { skillFiles } = await import("../../../pack-skill.mjs")
    const names = skillFiles().map(([name]) => name)
    assert.equal(names[0], "slice/SKILL.md")
    assert.ok(names.includes("slice/references/trello.md"))
    assert.ok(names.includes("slice/scripts/slice.mjs"))
    assert.ok(names.every((name) => !name.includes("\\") && !name.endsWith(".test.mjs")))
})
