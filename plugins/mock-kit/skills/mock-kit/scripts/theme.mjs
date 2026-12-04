// Design tokens for mocks: read them from a project's CSS or a JSON tokens file, write
// _kit/theme.css, and map them to Tailwind names in an `@theme inline` block.

/** Light, neutral tokens used when the project has no theme, and to fill the gaps of one. */
export const DEFAULT_TOKENS = {
    "background": "oklch(1 0 0)",
    "foreground": "oklch(0.145 0 0)",
    "card": "oklch(1 0 0)",
    "card-foreground": "oklch(0.145 0 0)",
    "popover": "oklch(1 0 0)",
    "popover-foreground": "oklch(0.145 0 0)",
    "primary": "oklch(0.205 0 0)",
    "primary-foreground": "oklch(0.985 0 0)",
    "secondary": "oklch(0.97 0 0)",
    "secondary-foreground": "oklch(0.205 0 0)",
    "muted": "oklch(0.97 0 0)",
    "muted-foreground": "oklch(0.54 0 0)",
    "accent": "oklch(0.97 0 0)",
    "accent-foreground": "oklch(0.205 0 0)",
    "destructive": "oklch(0.577 0.245 27.325)",
    "border": "oklch(0.922 0 0)",
    "input": "oklch(0.922 0 0)",
    "ring": "oklch(0.708 0 0)",
    "radius": "0.625rem",
    "font-sans": "ui-sans-serif, system-ui, sans-serif",
    "font-heading": "var(--font-sans)",
    "font-mono": "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    "destructive-foreground": "oklch(0.985 0 0)",
    "success": "oklch(0.55 0.14 150)",
    "warning": "oklch(0.75 0.15 75)",
    "chart-1": "oklch(0.646 0.222 41.116)",
    "chart-2": "oklch(0.6 0.118 184.704)",
    "chart-3": "oklch(0.398 0.07 227.392)",
    "chart-4": "oklch(0.828 0.189 84.429)",
    "chart-5": "oklch(0.769 0.188 70.08)",
    "spacing": "0.25rem",
    "tracking-normal": "0em",
    "shadow-sm": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
    "shadow-md": "0 4px 12px -2px rgb(0 0 0 / 0.08), 0 2px 4px -2px rgb(0 0 0 / 0.05)",
    "shadow-lg": "0 12px 32px -8px rgb(0 0 0 / 0.14), 0 4px 8px -4px rgb(0 0 0 / 0.06)",
    "motion-fast": "120ms",
    "motion-normal": "200ms",
    "motion-slow": "320ms",
    "motion-overlay": "260ms",
    "ease-out": "cubic-bezier(0.16, 1, 0.3, 1)",
    "ease-in": "cubic-bezier(0.7, 0, 0.84, 0)",
    "ease-in-out": "cubic-bezier(0.65, 0, 0.35, 1)",
    "ease-emphasized": "cubic-bezier(0.2, 0, 0, 1)",
}

/** Light tokens used for a theme's dark mode when it has none of its own. */
export const DEFAULT_DARK_TOKENS = {
    "background": "oklch(0.145 0 0)",
    "foreground": "oklch(0.985 0 0)",
    "card": "oklch(0.205 0 0)",
    "card-foreground": "oklch(0.985 0 0)",
    "popover": "oklch(0.205 0 0)",
    "popover-foreground": "oklch(0.985 0 0)",
    "primary": "oklch(0.922 0 0)",
    "primary-foreground": "oklch(0.205 0 0)",
    "secondary": "oklch(0.269 0 0)",
    "secondary-foreground": "oklch(0.985 0 0)",
    "muted": "oklch(0.269 0 0)",
    "muted-foreground": "oklch(0.708 0 0)",
    "accent": "oklch(0.269 0 0)",
    "accent-foreground": "oklch(0.985 0 0)",
    "destructive": "oklch(0.704 0.191 22.216)",
    "destructive-foreground": "oklch(0.145 0 0)",
    "border": "oklch(1 0 0 / 10%)",
    "input": "oklch(1 0 0 / 15%)",
    "ring": "oklch(0.556 0 0)",
}

// Animations every theme gets, timed by its motion tokens: used as animate-fade-in, animate-scale-in...
export const ANIMATIONS = {
    "fade-in": "mk-fade-in var(--motion-normal) var(--ease-out) both",
    "fade-out": "mk-fade-out var(--motion-fast) var(--ease-in) both",
    "scale-in": "mk-scale-in var(--motion-overlay) var(--ease-out) both",
    "scale-out": "mk-scale-out var(--motion-fast) var(--ease-in) both",
    "slide-up": "mk-slide-up var(--motion-normal) var(--ease-out) both",
    "slide-down": "mk-slide-down var(--motion-fast) var(--ease-in) both",
    "sheet-up": "mk-sheet-up var(--motion-overlay) var(--ease-out) both",
    "sheet-down": "mk-sheet-down var(--motion-fast) var(--ease-in) both",
}

/** Keyframes and the reduced-motion rule: plain CSS, in every mock's head block. */
export const MOTION_CSS = `@keyframes mk-fade-in { from { opacity: 0 } }
@keyframes mk-fade-out { to { opacity: 0 } }
@keyframes mk-scale-in { from { opacity: 0; transform: scale(0.96) } }
@keyframes mk-scale-out { to { opacity: 0; transform: scale(0.97) } }
@keyframes mk-slide-up { from { opacity: 0; transform: translateY(8px) } }
@keyframes mk-slide-down { to { opacity: 0; transform: translateY(8px) } }
@keyframes mk-sheet-up { from { transform: translateY(100%) } }
@keyframes mk-sheet-down { to { transform: translateY(100%) } }
[data-mock-motion="reduced"] { --motion-fast: 0ms; --motion-normal: 0ms; --motion-slow: 0ms; --motion-overlay: 0ms; }
[data-mock-motion="reduced"] *, [data-mock-motion="reduced"] *::before, [data-mock-motion="reduced"] *::after { animation-duration: 1ms !important; transition-duration: 1ms !important; }
@media (prefers-reduced-motion: reduce) {
    [data-mock-theme] *, [data-mock-theme] *::before, [data-mock-theme] *::after { animation-duration: 1ms !important; transition-duration: 1ms !important; }
}`

// Tokens already named the way Tailwind's theme expects them.
const NAMESPACES = ["color-", "font-", "radius-", "shadow-", "inset-shadow-", "drop-shadow-", "text-", "spacing", "breakpoint-", "container-", "ease-", "animate-", "tracking-", "leading-", "blur-", "perspective-", "aspect-"]
const COLOR_FUNCTION = /^(rgba?|hsla?|oklch|oklab|lab|lch|hwb|color|color-mix)\(/i
const HSL_TRIPLET = /^-?\d+(\.\d+)?(deg)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%(\s*\/\s*[\d.]+%?)?$/
const NAMED = new Set(["white", "black", "transparent", "currentcolor"])

function stripComments(css) {
    return css.replace(/\/\*[\s\S]*?\*\//g, "")
}

/** Top-level `prelude { body }` blocks of a stylesheet, braces balanced. */
function blocks(css) {
    const out = []
    let at = 0
    while (at < css.length) {
        const open = css.indexOf("{", at)
        if (open < 0) break
        const prelude = css.slice(at, open).split(";").pop().trim()
        let depth = 1
        let close = open + 1
        while (close < css.length && depth > 0) {
            if (css[close] === "{") depth += 1
            else if (css[close] === "}") depth -= 1
            close += 1
        }
        out.push({ prelude, body: css.slice(open + 1, close - 1) })
        at = close
    }
    return out
}

function declarations(body, into) {
    for (const part of body.split(";")) {
        const match = part.match(/^\s*--([\w-]+)\s*:\s*([\s\S]+?)\s*$/)
        // `--x: var(--x)` (common in @theme inline) only re-exports :root; it would make the token circular.
        if (match && match[2] !== `var(--${match[1]})`) into[match[1]] = match[2]
    }
}

function isRootSelector(prelude) {
    const selectors = prelude.split(",").map((item) => item.trim())
    return selectors.includes(":root") && selectors.every((item) => item === ":root" || item === ":host")
}

/** Custom properties of `:root` (or `:root, :host`) and `@theme` blocks, inside `@layer` too. Dark blocks and media queries are skipped. */
export function tokensFromCss(css) {
    const tokens = {}
    const visit = (text) => {
        for (const { prelude, body } of blocks(text)) {
            if (/^@layer\b/.test(prelude)) visit(body)
            else if (/^@theme\b/.test(prelude) || isRootSelector(prelude)) declarations(body, tokens)
        }
    }
    visit(stripComments(css))
    return tokens
}

const isDarkSelector = (prelude) => prelude.split(",").map((item) => item.trim()).some((item) => /^(:root|html)?\.dark$|^:root\[[^\]]*\]\.dark$|^\[data-theme[^\]]*\]\.dark$/.test(item))

/** Custom properties of the dark blocks (`.dark`, `:root.dark`, `html.dark`), inside `@layer` too. */
export function darkTokensFromCss(css) {
    const tokens = {}
    const visit = (text) => {
        for (const { prelude, body } of blocks(text)) {
            if (/^@layer\b/.test(prelude)) visit(body)
            else if (isDarkSelector(prelude)) declarations(body, tokens)
        }
    }
    visit(stripComments(css))
    return tokens
}

/** Flattens a design-tokens JSON (plain values, or W3C/Style Dictionary `$value`/`value` leaves). */
export function tokensFromJson(json) {
    const tokens = {}
    const walk = (node, path) => {
        if (node === null || node === undefined) return
        if (typeof node !== "object") {
            if (path.length) tokens[path.join("-")] = String(node)
            return
        }
        if ("$value" in node || ("value" in node && typeof node.value !== "object")) {
            tokens[path.join("-")] = String(node.$value ?? node.value)
            return
        }
        for (const [key, value] of Object.entries(node)) {
            if (!key.startsWith("$")) walk(value, [...path, key])
        }
    }
    walk(json, [])
    return tokens
}

function colourValue(value, tokens, depth = 0) {
    const plain = value.trim()
    if (/^#[0-9a-f]{3,8}$/i.test(plain) || COLOR_FUNCTION.test(plain) || NAMED.has(plain.toLowerCase())) return plain
    if (HSL_TRIPLET.test(plain)) return `hsl(${plain})`
    const ref = plain.match(/^var\(--([\w-]+)\)$/)
    if (ref && depth < 5 && tokens[ref[1]] !== undefined) return colourValue(tokens[ref[1]], tokens, depth + 1) ? plain : null
    return null
}

/** The Tailwind mapping of the tokens (bg-primary, rounded-lg, font-sans, ease-out, animate-fade-in).
 * Colours and radii go in `@theme inline` (they point at the token: var(--primary)). Tokens already
 * in a Tailwind namespace (font-, shadow-, ease-, spacing, text-...) go in a plain `@theme`, so the
 * utilities read the variable at the element and a theme scoped to the frame can change them.
 * `.dark` on the frame turns on the dark: variant. */
export function themeBlock(tokens) {
    const inline = new Map()
    const plain = new Map()
    for (const [name, value] of Object.entries(tokens)) {
        if (NAMESPACES.some((prefix) => name.startsWith(prefix))) {
            plain.set(name, value)
        } else if (name === "radius") {
            inline.set("radius-sm", "calc(var(--radius) - 4px)")
            inline.set("radius-md", "calc(var(--radius) - 2px)")
            inline.set("radius-lg", "var(--radius)")
            inline.set("radius-xl", "calc(var(--radius) + 4px)")
        } else {
            // Point at the token, not its value, so a theme on the frame can change it. A bare HSL
            // triplet (shadcn v3) needs hsl() around it.
            const colour = colourValue(value, tokens)
            if (colour) inline.set(`color-${name}`, HSL_TRIPLET.test(value.trim()) ? `hsl(var(--${name}))` : `var(--${name})`)
        }
    }
    for (const [name, value] of Object.entries(ANIMATIONS)) plain.set(`animate-${name}`, value)
    const lines = (map) => [...map].filter(([name, value]) => value.trim() !== `var(--${name})`).map(([name, value]) => `    --${name}: ${value};`)
    return [
        "@custom-variant dark (&:where(.dark, .dark *));",
        `@theme inline {\n${lines(inline).join("\n")}\n}`,
        `@theme {\n${lines(plain).join("\n")}\n}`,
    ].join("\n")
}

/** The CSS of one theme: its tokens scoped to the frame ([data-mock-theme="name"]), light and dark. */
export function renderThemeFile(name, { light = {}, dark = {} }, label = name) {
    const block = (selector, tokens) => `${selector} {\n${Object.entries(tokens).map(([key, value]) => `    --${key}: ${value};`).join("\n")}\n}`
    const parts = [`/* mock-kit theme "${name}" (${label}). Change it in the mock's theme panel or with mock-kit.mjs theme. */`, block(`[data-mock-theme="${name}"]`, light)]
    if (Object.keys(dark).length) parts.push(block(`[data-mock-theme="${name}"].dark`, dark))
    return parts.join("\n\n") + "\n"
}

/** { light, dark } tokens of a theme file written by renderThemeFile. */
export function parseThemeFile(css) {
    const light = {}
    const dark = {}
    for (const { prelude, body } of blocks(stripComments(css))) {
        if (!/\[data-mock-theme=/.test(prelude)) continue
        declarations(body, /\.dark\s*$/.test(prelude) ? dark : light)
    }
    return { light, dark }
}

/** The project's _kit/theme.css: its tokens on :root, and a page that is always white and light. */
export function renderThemeCss(tokens, source = "mock-kit defaults") {
    const lines = Object.entries(tokens).map(([name, value]) => `    --${name}: ${value};`)
    return [
        `/* Generated by mock-kit from ${source}. Mocks are always white and light. */`,
        `:root {\n${lines.join("\n")}\n}`,
        "",
        "html,\nbody {\n    background: #fff;\n    color-scheme: light;\n}",
        "",
    ].join("\n")
}
