// node --test plugins/mock-kit/skills/mock-kit/scripts/theme.test.mjs
import assert from "node:assert/strict"
import { test } from "node:test"
import { DEFAULT_TOKENS, darkTokensFromCss, parseThemeFile, renderThemeCss, renderThemeFile, themeBlock, tokensFromCss, tokensFromJson } from "./theme.mjs"

const css = `
/* comment with :root { --nope: 1 } */
:root {
    --background: oklch(1 0 0);
    --primary: #2563eb;
    --radius: 0.625rem;
    --font-sans: "Inter", sans-serif;
}
.dark {
    --background: oklch(0.1 0 0);
}
@media (prefers-color-scheme: dark) {
    :root { --primary: #000; }
}
@layer base {
    :root, :host { --muted: 222.2 84% 4.9%; }
}
@theme inline {
    --color-brand: var(--primary);
}
`

test("tokensFromCss reads :root, :root/:host and @theme, and skips dark blocks", () => {
    assert.deepEqual(tokensFromCss(css), {
        "background": "oklch(1 0 0)",
        "primary": "#2563eb",
        "radius": "0.625rem",
        "font-sans": "\"Inter\", sans-serif",
        "muted": "222.2 84% 4.9%",
        "color-brand": "var(--primary)",
    })
})

test("tokensFromCss keeps the :root value when @theme only points a token at itself", () => {
    const tokens = tokensFromCss(":root { --spacing: 0.25rem; --font-sans: Inter; }\n@theme inline { --spacing: var(--spacing); --font-sans: var(--font-sans); --color-primary: var(--primary); }")
    assert.equal(tokens.spacing, "0.25rem")
    assert.equal(tokens["font-sans"], "Inter")
    assert.equal(tokens["color-primary"], "var(--primary)")
})

test("tokensFromJson flattens nested design tokens and $value leaves", () => {
    const json = {
        color: { primary: { $value: "#2563eb", $type: "color" }, surface: { value: "#fff" } },
        radius: { md: "8px" },
        font: { sans: { $value: "Inter" } },
        $description: "ignored",
    }
    assert.deepEqual(tokensFromJson(json), {
        "color-primary": "#2563eb",
        "color-surface": "#fff",
        "radius-md": "8px",
        "font-sans": "Inter",
    })
})

test("themeBlock maps colours to the tokens, the shadcn radius scale and namespaced tokens", () => {
    const block = themeBlock(tokensFromCss(css))
    const inline = block.slice(block.indexOf("@theme inline {"), block.indexOf("}\n@theme {"))
    const plain = block.slice(block.indexOf("@theme {"))
    assert.match(block, /^@custom-variant dark/)
    // Colours point at the token, so a theme scoped to the frame changes them.
    assert.match(inline, /--color-background: var\(--background\);/)
    assert.match(inline, /--color-primary: var\(--primary\);/)
    assert.match(inline, /--color-muted: hsl\(var\(--muted\)\);/)
    assert.match(plain, /--color-brand: var\(--primary\);/)
    assert.match(inline, /--radius-lg: var\(--radius\);/)
    assert.match(inline, /--radius-sm: calc\(var\(--radius\) - 4px\);/)
    // Namespaced tokens go in a plain @theme: utilities read the variable at the element.
    assert.match(plain, /--font-sans: "Inter", sans-serif;/)
    assert.match(plain, /--animate-fade-in: mk-fade-in var\(--motion-normal\) var\(--ease-out\) both;/)
    assert.doesNotMatch(block, /--color-radius/)
})

test("theme files keep light and dark tokens scoped to the frame", () => {
    const css = renderThemeFile("oceano", { light: { primary: "#0ea5e9" }, dark: { primary: "#38bdf8" } }, "Oceano")
    assert.match(css, /\[data-mock-theme="oceano"\] \{\n {4}--primary: #0ea5e9;/)
    assert.match(css, /\[data-mock-theme="oceano"\]\.dark \{\n {4}--primary: #38bdf8;/)
    assert.deepEqual(parseThemeFile(css), { light: { primary: "#0ea5e9" }, dark: { primary: "#38bdf8" } })
})

test("darkTokensFromCss reads .dark blocks only", () => {
    assert.deepEqual(darkTokensFromCss(css), { background: "oklch(0.1 0 0)" })
})

test("themeBlock never writes a token that points at itself", () => {
    assert.doesNotMatch(themeBlock({ "color-primary": "var(--color-primary)" }), /--color-primary/)
})

test("renderThemeCss keeps the tokens and forces a white, light page", () => {
    const out = renderThemeCss({ primary: "#2563eb" }, "app/assets/css/main.css")
    assert.match(out, /from app\/assets\/css\/main\.css/)
    assert.match(out, /:root \{\n {4}--primary: #2563eb;\n\}/)
    assert.match(out, /background: #fff/)
    assert.match(out, /color-scheme: light/)
})

test("default tokens give the shell what it needs", () => {
    for (const name of ["background", "foreground", "primary", "primary-foreground", "muted-foreground", "border", "card", "radius"]) assert.ok(DEFAULT_TOKENS[name], name)
})
