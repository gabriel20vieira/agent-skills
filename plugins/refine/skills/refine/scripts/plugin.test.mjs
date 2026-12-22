// node --test plugins/refine/skills/refine/scripts/plugin.test.mjs
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { test } from "node:test"

const pluginRoot = resolve(import.meta.dirname, "../../..")
const repoRoot = resolve(pluginRoot, "../..")
const skillDir = join(pluginRoot, "skills", "refine")
const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n")
const skill = () => read(join(skillDir, "SKILL.md"))

test("marketplace lists refine", () => {
    const marketplace = JSON.parse(read(join(repoRoot, ".claude-plugin", "marketplace.json")))
    const entry = marketplace.plugins.find((plugin) => plugin.name === "refine")
    assert.ok(entry, "refine entry missing")
    assert.equal(entry.source, "./plugins/refine")
})

test("plugin manifest and license", () => {
    const manifest = JSON.parse(read(join(pluginRoot, ".claude-plugin", "plugin.json")))
    assert.equal(manifest.name, "refine")
    assert.equal(manifest.version, "0.2.0")
    assert.equal(manifest.license, "MIT")
    assert.ok(existsSync(join(pluginRoot, "LICENSE")))
})

test("the chat zip: refine/ with SKILL.md first, references and scripts, no tests, valid entries", async () => {
    const { skillFiles, zip } = await import("../../../pack-skill.mjs")
    const names = skillFiles().map(([name]) => name)
    assert.equal(names[0], "refine/SKILL.md")
    assert.ok(names.includes("refine/references/round.md"))
    assert.ok(names.includes("refine/scripts/refine.mjs"))
    assert.ok(names.every((name) => !name.includes("\\") && !name.endsWith(".test.mjs")))
    const { inflateRawSync } = await import("node:zlib")
    const archive = zip([["refine/a.txt", Buffer.from("olá")]])
    assert.equal(archive.readUInt32LE(0), 0x04034b50)
    const size = archive.readUInt32LE(18)
    assert.equal(inflateRawSync(archive.subarray(30 + archive.readUInt16LE(26), 30 + archive.readUInt16LE(26) + size)).toString(), "olá")
    assert.equal(archive.readUInt32LE(archive.length - 22), 0x06054b50)
})

test("skill frontmatter and cited files exist", () => {
    const text = skill()
    assert.match(text, /^---\nname: refine\ndescription: Use /)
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
    assert.match(text, /\$REFINE" serve/)
    assert.match(text, /\$REFINE" hints/)
    assert.match(text, /\$REFINE" brief/)
    assert.match(read(join(skillDir, "references", "close.md")), /without asking for\s+permission/)
})

test("register.mjs is the same file as in the atelier plugin (each installs on its own)", () => {
    const here = readFileSync(join(import.meta.dirname, "register.mjs"), "utf8")
    assert.equal(here, readFileSync(join(import.meta.dirname, "../../../../atelier/skills/atelier/scripts/register.mjs"), "utf8"))
})
