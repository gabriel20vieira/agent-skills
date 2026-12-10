// node --test plugins/mock-kit/skills/mock-kit/scripts/themes.test.mjs
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"
import { init } from "./kit.mjs"
import { exportTheme, loadTheme, newTheme, readData, readThemes, saveTheme, searchData, themeContrast, themePaths, themeProblems } from "./themes.mjs"

const base = mkdtempSync(join(tmpdir(), "mock-kit-themes-"))
after(() => rmSync(base, { recursive: true, force: true }))
let count = 0
const dir = "docs/mocks"

function project() {
    const root = join(base, `case-${++count}`)
    mkdirSync(root, { recursive: true })
    init({ root, dir })
    return root
}

test("the data files hold the counts the docs promise", () => {
    assert.equal(readData("presets").presets.length, 42)
    assert.equal(readData("palettes").palettes.length, 194)
    assert.equal(readData("fonts").fonts.length, 74)
    assert.equal(readData("styles").styles.length, 16)
    assert.equal(Object.keys(readData("motion").profiles).length, 3)
    for (const style of readData("styles").styles) {
        assert.ok(readData("fonts").fonts.some((pair) => pair.id === style.fonts), `${style.id}: font pair ${style.fonts}`)
        assert.ok(style.label["pt-PT"] && style.label["en-US"], style.id)
    }
})

test("init registers the project's theme as atual", () => {
    const root = project()
    assert.equal(readThemes({ root, dir }).themes[0].name, "atual")
})

test("newTheme makes a theme from a preset, a palette, a brand colour or another theme", () => {
    const root = project()
    const preset = readData("presets").presets[0]
    const fromPreset = newTheme({ root, dir, name: "p", preset: preset.id })
    assert.equal(fromPreset.source, `preset:${preset.id}`)
    assert.equal(fromPreset.dark, true)
    assert.equal(loadTheme({ root, dir, name: "p" }).light.primary, preset.light.primary)
    assert.equal(newTheme({ root, dir, name: "pal", palette: "saas-general" }).dark, true)
    assert.equal(newTheme({ root, dir, name: "marca", brand: "#0e7490" }).source, "brand:#0e7490")
    assert.equal(newTheme({ root, dir, name: "copia" }).source, "theme:atual")
    assert.throws(() => newTheme({ root, dir, name: "p", brand: "#000" }), /already exists/)
    assert.throws(() => newTheme({ root, dir, name: "Bad Name", brand: "#000" }), /Invalid theme name/)
    assert.throws(() => newTheme({ root, dir, name: "x", preset: "nope" }), /Unknown preset/)
    const file = readFileSync(themePaths(root, dir).file("marca"), "utf8")
    assert.match(file, /\[data-mock-theme="marca"\]/)
    assert.match(file, /\[data-mock-theme="marca"\]\.dark/)
})

test("saveTheme merges edits, saves as a new theme, and refuses unsafe tokens", () => {
    const root = project()
    newTheme({ root, dir, name: "marca", brand: "#0e7490" })
    saveTheme({ root, dir, name: "marca", light: { radius: "0.25rem" }, layout: { nav: "top" } })
    assert.equal(loadTheme({ root, dir, name: "marca" }).light.radius, "0.25rem")
    assert.equal(readThemes({ root, dir }).themes.find((entry) => entry.name === "marca").layout.nav, "top")
    const copy = saveTheme({ root, dir, name: "marca", saveAs: "marca-2", light: { primary: "oklch(0.5 0.1 200)" } })
    assert.equal(copy.source, "theme:marca")
    assert.equal(loadTheme({ root, dir, name: "marca-2" }).light.radius, "0.25rem")
    assert.throws(() => saveTheme({ root, dir, name: "marca", saveAs: "marca-2" }), /already exists/)
    assert.throws(() => saveTheme({ root, dir, name: "marca", light: { primary: "red; } body { color: red" } }), /Invalid value/)
    assert.throws(() => saveTheme({ root, dir, name: "marca", light: { "Bad Name": "1" } }), /Invalid token name/)
    assert.throws(() => saveTheme({ root, dir, name: "marca", light: { nav: "top" } }), /Invalid token name/)
})

test("exportTheme writes web-theme, css and tokens formats", () => {
    const root = project()
    newTheme({ root, dir, name: "marca", brand: "#0e7490" })
    const web = exportTheme({ root, dir, name: "marca" })
    assert.match(web, /:root\[data-theme="marca"\] \{/)
    assert.match(web, /:root\[data-theme="marca"\]\.dark \{/)
    const css = exportTheme({ root, dir, name: "marca", format: "css" })
    assert.match(css, /^\/\* Theme "marca"/m)
    assert.match(css, /^:root \{/m)
    assert.match(css, /^\.dark \{/m)
    const tokens = JSON.parse(exportTheme({ root, dir, name: "marca", format: "tokens" }))
    assert.ok(tokens.light.primary.$value)
    assert.ok(tokens.dark.background.$value)
    assert.equal(tokens.layout.nav, "side")
})

test("themeContrast and themeProblems report failing pairs and stray files", () => {
    const root = project()
    newTheme({ root, dir, name: "marca", brand: "#0e7490" })
    assert.ok(themeContrast({ root, dir, name: "marca" }).light.every((row) => row.level !== "fail"))
    saveTheme({ root, dir, name: "marca", light: { "muted-foreground": "#eeeeee" } })
    assert.ok(themeContrast({ root, dir, name: "marca" }).light.some((row) => row.level === "fail"))
    writeFileSync(join(themePaths(root, dir).dir, "stray.css"), "")
    const { warnings } = themeProblems({ root, dir })
    assert.ok(warnings.some((line) => line.startsWith("low contrast in theme marca (light)")), warnings.join("\n"))
    assert.ok(warnings.includes("unregistered theme file: themes/stray.css"))
})

test("searchData matches every word, in any order", () => {
    assert.ok(searchData("fonts", "luxury editorial").some((pair) => pair.id === "classic-elegant"))
    assert.equal(searchData("palettes", "zzzz-nothing").length, 0)
    assert.equal(searchData("presets").length, 42)
    assert.throws(() => searchData("colours"), /Unknown data/)
})

test("readThemes drops font links built from a token reference (older kits)", () => {
    const root = project()
    const path = themePaths(root, dir).registry
    const registry = JSON.parse(readFileSync(path, "utf8"))
    registry.themes[0].fonts = ["https://fonts.googleapis.com/css2?family=var(--font-sans):wght@400&display=swap", "https://fonts.googleapis.com/css2?family=Inter&display=swap"]
    writeFileSync(path, JSON.stringify(registry))
    assert.deepEqual(readThemes({ root, dir }).themes[0].fonts, ["https://fonts.googleapis.com/css2?family=Inter&display=swap"])
})
