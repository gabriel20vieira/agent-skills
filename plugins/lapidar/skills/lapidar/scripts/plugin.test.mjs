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

test("the chat zip: lapidar/ with SKILL.md first, references and scripts, no tests, valid entries", async () => {
    const { skillFiles, zip } = await import("../../../pack-skill.mjs")
    const names = skillFiles().map(([name]) => name)
    assert.equal(names[0], "lapidar/SKILL.md")
    assert.ok(names.includes("lapidar/references/round.md"))
    assert.ok(names.includes("lapidar/scripts/lapidar.mjs"))
    assert.ok(names.every((name) => !name.includes("\\") && !name.endsWith(".test.mjs")))
    const { inflateRawSync } = await import("node:zlib")
    const archive = zip([["lapidar/a.txt", Buffer.from("olá")]])
    assert.equal(archive.readUInt32LE(0), 0x04034b50)
    const size = archive.readUInt32LE(18)
    assert.equal(inflateRawSync(archive.subarray(30 + 13, 30 + 13 + size)).toString(), "olá")
    assert.equal(archive.readUInt32LE(archive.length - 22), 0x06054b50)
})

test("skill frontmatter and cited files exist", () => {
    const text = skill()
    assert.match(text, /^---\nname: lapidar\ndescription: Use /)
    assert.ok(text.match(/^description: (.*)$/m)[1].length <= 1024, "the Claude app caps the description at 1024 characters")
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
    assert.match(text, /\*\*Chat \(claude\.ai/)
    assert.match(text, /\$LAPIDAR" serve/)
    assert.match(text, /\$LAPIDAR" hints/)
    assert.match(text, /\$LAPIDAR" brief/)
    assert.match(read(join(skillDir, "references", "close.md")), /without asking for\s+permission/)
})
