// node --test plugins/mock-kit/skills/mock-kit/scripts/aspects.test.mjs
import assert from "node:assert/strict"
import { test } from "node:test"
import { ASPECT_KEYS, lookName, parseThemeCss, PICK_ID, pickTokens, themeParts } from "../assets/kit/aspects.js"

const css = `[data-mock-theme="terra"] { --primary: #a0522d; --radius: 0.25rem; --font-sans: Inter, sans-serif; }
[data-mock-theme="terra"].dark { --primary: #e0a080; --background: #1a1410; }
[data-mock-theme="other"] { --primary: red; }`

test("a theme is a pair: characteristics and colours", () => {
    assert.deepEqual(ASPECT_KEYS, ["style", "colors"])
    for (const id of ["theme:atual", "preset:claude", "style:editorial", "palette:saas-general"]) assert.match(id, PICK_ID)
    for (const id of ["font:x", "theme:", "theme:Bad", "theme:a b"]) assert.doesNotMatch(id, PICK_ID)
})

test("parseThemeCss reads only the named theme's light and dark blocks", () => {
    const tokens = parseThemeCss(css, "terra")
    assert.deepEqual(tokens.light, { "primary": "#a0522d", "radius": "0.25rem", "font-sans": "Inter, sans-serif" })
    assert.deepEqual(tokens.dark, { primary: "#e0a080", background: "#1a1410" })
})

test("pickTokens keeps the tokens of one part", () => {
    const { light } = parseThemeCss(css, "terra")
    assert.deepEqual(pickTokens("colors", light), { primary: "#a0522d" })
    assert.deepEqual(pickTokens("style", light), { "radius": "0.25rem", "font-sans": "Inter, sans-serif" })
    assert.deepEqual(pickTokens("colors", null), {})
    assert.deepEqual(pickTokens("nope", light), {})
})

test("themeParts splits a project theme into its characteristics, colours and the pair", () => {
    const parts = themeParts({ name: "terra", label: "Terra", fonts: [], layout: { nav: "top" } }, css)
    assert.equal(parts.style.id, "theme:terra")
    assert.equal(parts.colors.id, "theme:terra")
    assert.equal(parts.theme.style, "theme:terra")
    assert.equal(parts.theme.colors, "theme:terra")
    assert.equal(parts.style.light.radius, "0.25rem")
    assert.equal(parts.style.layout.nav, "top")
    assert.equal(parts.colors.light.primary, "#a0522d")
    assert.equal(parts.colors.dark.background, "#1a1410")
    assert.ok(!("primary" in parts.style.light), "characteristics carry no colours")
})

test("lookName names a whole theme by its label and a mix as A + B", () => {
    const terra = { id: "theme:terra", label: "Terra" }
    assert.equal(lookName(terra, terra), "Terra")
    assert.equal(lookName(terra, { id: "palette:x", label: "Marca" }), "Terra + Marca")
    assert.equal(lookName(null, terra), "Terra")
})
