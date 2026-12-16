// node --test plugins/lapidar/skills/lapidar/scripts/plugin.test.mjs
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { test } from "node:test"

const pluginRoot = resolve(import.meta.dirname, "../../..")
const repoRoot = resolve(pluginRoot, "../..")
const skillDir = join(pluginRoot, "skills", "lapidar")
const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n")
const skill = () => read(join(skillDir, "SKILL.md"))

test("marketplace lists lapidar", () => {
    const marketplace = JSON.parse(read(join(repoRoot, ".claude-plugin", "marketplace.json")))
    const entry = marketplace.plugins.find((plugin) => plugin.name === "lapidar")
    assert.ok(entry, "lapidar entry missing")
    assert.equal(entry.source, "./plugins/lapidar")
})

test("plugin manifest and license", () => {
    const manifest = JSON.parse(read(join(pluginRoot, ".claude-plugin", "plugin.json")))
    assert.equal(manifest.name, "lapidar")
    assert.equal(manifest.version, "0.1.0")
    assert.equal(manifest.license, "MIT")
    assert.ok(existsSync(join(pluginRoot, "LICENSE")))
})

test("skill frontmatter and cited files exist", () => {
    const text = skill()
    assert.match(text, /^---\nname: lapidar\ndescription: Use /)
    const cited = [...text.matchAll(/(references\/[\w-]+\.md)/g)].map((match) => match[1])
    for (const path of ["references/round.md", "references/forgotten.md", "references/decisions.md", "references/close.md"]) assert.ok(cited.includes(path), `${path} not cited`)
    for (const path of new Set(cited)) assert.ok(existsSync(join(skillDir, path)), path)
})

test("the skill keeps its rules: text by default, visuals inline, recall, close without asking", () => {
    const text = skill()
    assert.match(text, /Text in the chat is the default; the browser only when/)
    assert.match(text, /Visuals inline first/)
    assert.match(text, /Choices clickable/)
    assert.match(text, /recall/)
    assert.match(text, /without\s+asking again/)
    assert.match(text, /Never commit or push/)
    assert.match(read(join(skillDir, "references", "close.md")), /without asking for\s+permission/)
})
