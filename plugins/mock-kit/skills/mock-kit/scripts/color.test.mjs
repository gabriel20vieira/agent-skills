// node --test plugins/mock-kit/skills/mock-kit/scripts/color.test.mjs
import assert from "node:assert/strict"
import { test } from "node:test"
import { contrast, contrastReport, googleFontsUrl, parseColor, scale, SCALE_STEPS, themeFromBrand, toHex, toOklch } from "../assets/kit/color.js"

test("parseColor reads hex, rgb, hsl and oklch, and refuses the rest", () => {
    assert.deepEqual(toHex(parseColor("#fff")), "#ffffff")
    assert.equal(toHex(parseColor("#2563EB")), "#2563eb")
    assert.equal(toHex(parseColor("rgb(37 99 235)")), "#2563eb")
    assert.equal(toHex(parseColor("oklch(1 0 0)")), "#ffffff")
    assert.equal(parseColor("not a colour"), null)
})

test("toOklch round-trips a colour within a rounding step", () => {
    const back = toHex(parseColor(`oklch(${toOklch("#0e7490").l} ${toOklch("#0e7490").c} ${toOklch("#0e7490").h})`))
    assert.equal(back, "#0e7490")
})

test("contrast gives the WCAG ratio", () => {
    assert.equal(Math.round(contrast("#000000", "#ffffff")), 21)
    assert.equal(Math.round(contrast("#ffffff", "#ffffff")), 1)
    assert.equal(contrast("bogus", "#fff"), null)
})

test("contrastReport follows var() and marks failures", () => {
    const rows = contrastReport({ background: "#ffffff", foreground: "#111111", card: "var(--background)", "card-foreground": "#eeeeee" })
    assert.equal(rows.find((row) => row.fg === "foreground").level, "AAA")
    assert.equal(rows.find((row) => row.fg === "card-foreground").level, "fail")
})

test("themeFromBrand builds light and dark sets whose text pairs pass AA", () => {
    for (const brand of ["#0e7490", "#facc15", "#7c3aed", "#e11d48"]) {
        const { light, dark } = themeFromBrand(brand)
        for (const tokens of [light, dark]) {
            for (const row of contrastReport(tokens)) assert.ok(row.ratio >= 4.5, `${brand} ${row.fg}/${row.bg} ${row.ratio}`)
            for (const at of [1, 2, 3, 4, 5]) assert.ok(tokens[`chart-${at}`])
        }
    }
    assert.throws(() => themeFromBrand("nope"), /Cannot read colour/)
})

test("scale gives eleven steps from light to dark", () => {
    const steps = scale("#0e7490")
    assert.deepEqual(Object.keys(steps).map(Number), SCALE_STEPS)
    assert.ok(toOklch(steps[50]).l > toOklch(steps[950]).l)
})

test("googleFontsUrl skips system fonts and joins the rest once", () => {
    assert.equal(googleFontsUrl(["ui-sans-serif, system-ui", "Georgia, serif"]), null)
    assert.equal(googleFontsUrl(["var(--font-sans)", "ui-sans-serif, system-ui"]), null, "a token reference is not a font")
    const url = googleFontsUrl(["\"Playfair Display\", serif", "Inter, sans-serif", "Inter"])
    assert.equal(url, "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap")
})
