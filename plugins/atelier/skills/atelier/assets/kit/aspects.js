// A theme is the pair of characteristics and colours:
// - characteristics ("style"): a set of fonts, corners, shadows, motion and layout, no colours;
// - colours ("colors"): a colour scheme, nothing else.
// The mock shows one of each; the pair in use is the theme. Choosing a theme picks both of its parts.
// Sources: the project's themes (_kit/themes.json, both parts), the presets (both parts), the kit's
// sets (_kit/data/styles.json, characteristics) and the palettes (colours).
// Pick ids: "theme:<name>", "preset:<id>", "style:<id>", "palette:<id>".
import { contrastReport, googleFontsUrl, themeFromBrand } from "./color.js"

export const COLOR_TOKENS = [
    "background", "foreground", "card", "card-foreground", "popover", "popover-foreground",
    "primary", "primary-foreground", "secondary", "secondary-foreground", "muted", "muted-foreground",
    "accent", "accent-foreground", "destructive", "destructive-foreground", "border", "input", "ring",
    "success", "warning", "chart-1", "chart-2", "chart-3", "chart-4", "chart-5",
]
export const STYLE_TOKENS = [
    "font-sans", "font-heading", "font-mono", "tracking-normal", "radius", "shadow-sm", "shadow-md", "shadow-lg", "spacing",
    "motion-fast", "motion-normal", "motion-slow", "motion-overlay", "ease-out", "ease-in", "ease-in-out", "ease-emphasized",
]

/** What can be picked over the theme, in the order the picks apply. */
export const ASPECTS = [
    { key: "style", tokens: STYLE_TOKENS },
    { key: "colors", tokens: COLOR_TOKENS },
]
export const ASPECT_KEYS = ASPECTS.map((aspect) => aspect.key)
export const PICK_ID = /^(?:theme|style|preset|palette):[a-z0-9][a-z0-9-]*$/

const SHADOWS = {
    none: { "shadow-sm": "none", "shadow-md": "none", "shadow-lg": "none" },
    soft: { "shadow-sm": "0 1px 2px 0 rgb(0 0 0 / 0.05)", "shadow-md": "0 4px 12px -2px rgb(0 0 0 / 0.08), 0 2px 4px -2px rgb(0 0 0 / 0.05)", "shadow-lg": "0 12px 32px -8px rgb(0 0 0 / 0.14), 0 4px 8px -4px rgb(0 0 0 / 0.06)" },
    strong: { "shadow-sm": "0 1px 3px 0 rgb(0 0 0 / 0.12)", "shadow-md": "0 8px 20px -4px rgb(0 0 0 / 0.18), 0 3px 6px -3px rgb(0 0 0 / 0.12)", "shadow-lg": "0 24px 48px -12px rgb(0 0 0 / 0.28), 0 8px 16px -8px rgb(0 0 0 / 0.14)" },
    hard: { "shadow-sm": "2px 2px 0 0 rgb(0 0 0)", "shadow-md": "4px 4px 0 0 rgb(0 0 0)", "shadow-lg": "6px 6px 0 0 rgb(0 0 0)" },
}
const DENSITY_SPACING = { compact: "0.22rem", normal: "0.25rem", comfortable: "0.28rem" }
const DEFAULT_LAYOUT = { nav: "side", density: "normal", content: "wide", align: "start" }
const NAV_WORDS = { "pt-PT": { side: "nav. lateral", top: "nav. no topo" }, "en-US": { side: "side nav", top: "top nav" } }

/** Reads a theme file's two blocks ([data-mock-theme="x"] and its .dark) into token maps. */
export function parseThemeCss(css, name) {
    const out = { light: {}, dark: {} }
    const at = new RegExp(`\\[data-mock-theme="${name.replace(/[^\w-]/g, "")}"\\](\\.dark)?\\s*\\{([^}]*)\\}`, "g")
    for (const match of String(css).matchAll(at)) {
        const target = match[1] ? out.dark : out.light
        for (const decl of match[2].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) target[decl[1]] = decl[2].trim()
    }
    return out
}

/** Keeps the tokens of a map that belong to an aspect. */
export function pickTokens(key, tokens) {
    const allowed = new Set(ASPECTS.find((aspect) => aspect.key === key)?.tokens ?? [])
    return Object.fromEntries(Object.entries(tokens ?? {}).filter(([name, value]) => allowed.has(name) && value))
}

/** Adds a stylesheet link for web fonts once. */
export function addFontLink(url) {
    if (!url || document.querySelector(`link[data-mock-font="${CSS.escape(url)}"]`)) return
    const link = document.createElement("link")
    link.rel = "stylesheet"
    link.href = url
    link.dataset.mockFont = url
    document.head.appendChild(link)
}

function darkFrom(light) {
    try {
        return light.primary ? pickTokens("colors", themeFromBrand(light.primary).dark) : {}
    } catch {
        return {}
    }
}

function colorItem(id, label, group, light, dark, notes = "") {
    const lightColors = pickTokens("colors", light)
    const own = pickTokens("colors", dark)
    const darkColors = Object.keys(own).length ? own : darkFrom(lightColors)
    const enough = lightColors.background && lightColors.foreground && lightColors.primary
    return {
        id, label, group, notes,
        light: lightColors,
        dark: Object.keys(darkColors).length ? darkColors : null,
        swatch: ["background", "primary", "secondary", "accent", "foreground"].map((token) => lightColors[token] ?? "transparent"),
        fails: enough ? contrastReport(lightColors).filter((row) => row.level === "fail").length : null,
    }
}

const quote = (family) => (/[\s\d]/.test(family) && !/^["']/.test(family) ? `"${family}"` : family)
const firstFamily = (stack) => String(stack ?? "").split(",")[0].trim().replace(/^["']|["']$/g, "")

/** A complete characteristics set: every style token and a layout, so switching sets is exact.
 * tokens (a theme's own) win over the named parts. */
function styleItem({ id, label, group, notes = "", heading, body, mono, urls, radius, shadows, motion, tracking = "0em", layout, words, tokens = {} }) {
    const full = { ...DEFAULT_LAYOUT, ...(layout ?? {}) }
    const light = pickTokens("style", {
        "font-heading": heading,
        "font-sans": body,
        "font-mono": mono ?? "ui-monospace, monospace",
        "tracking-normal": tracking,
        radius,
        ...SHADOWS[shadows] ?? SHADOWS.soft,
        spacing: DENSITY_SPACING[full.density] ?? DENSITY_SPACING.normal,
        ...motion,
        ...pickTokens("style", tokens),
    })
    if (/^var\(--font-sans\)$/.test(String(light["font-heading"]).trim())) light["font-heading"] = light["font-sans"]
    heading = light["font-heading"]
    body = light["font-sans"]
    const headingName = firstFamily(heading)
    const bodyName = firstFamily(body)
    return {
        id, label, group, notes, light, dark: null, layout: full,
        fonts: urls.filter(Boolean),
        preview: { heading, body },
        summary: [headingName === bodyName ? headingName : `${headingName} / ${bodyName}`, light.radius, words[full.nav]].join(" · "),
    }
}

/** The two parts of a project theme, from its registry entry and its CSS file: { style, colors, theme }. */
export function themeParts(entry, css, lang = "pt-PT") {
    const tokens = parseThemeCss(css, entry.name)
    const id = `theme:${entry.name}`
    const style = styleItem({
        id, label: entry.label, group: "themes", heading: "ui-sans-serif, system-ui, sans-serif", body: "ui-sans-serif, system-ui, sans-serif",
        urls: entry.fonts ?? [], radius: "0.625rem", shadows: "soft", motion: {}, layout: entry.layout, words: NAV_WORDS[lang] ?? NAV_WORDS["pt-PT"], tokens: tokens.light,
    })
    const colors = colorItem(id, entry.label, "themes", tokens.light, tokens.dark)
    return { style, colors, theme: { id, label: entry.label, group: "themes", style: id, colors: id, swatch: colors.swatch, preview: style.preview, light: style.light, fonts: style.fonts, summary: style.summary } }
}

/** The name of the pair in use: a theme's label when both parts come from it, else "A + B". */
export function lookName(style, colors) {
    if (style && colors && style.id === colors.id) return style.label
    return [style?.label, colors?.label].filter(Boolean).join(" + ")
}

let loading = null
/** Everything the page can pick: { style: [...], colors: [...], theme: [...] } (theme: the pairs,
 * project themes and presets). themes: registry entries; lang picks the kit's labels. */
export function loadAspects(themes = [], lang = "pt-PT") {
    if (loading) return loading
    const json = (kind) => fetch(`./_kit/data/${kind}.json`).then((res) => (res.ok ? res.json() : null)).catch(() => null)
    const themeCss = (entry) => fetch(`./_kit/themes/${entry.name}.css`).then((res) => (res.ok ? res.text() : "")).catch(() => "")
    loading = Promise.all([json("styles"), json("presets"), json("palettes"), json("fonts"), json("motion"), Promise.all(themes.map(themeCss))]).then(([styles, presets, palettes, fonts, motion, css]) => {
        const words = NAV_WORDS[lang] ?? NAV_WORDS["pt-PT"]
        const local = (text) => text?.[lang] ?? text?.["pt-PT"] ?? ""
        const profile = (id) => motion?.profiles?.find((entry) => entry.id === id)?.tokens ?? motion?.profiles?.find((entry) => entry.id === "normal")?.tokens ?? {}
        const out = { style: [], colors: [], theme: [] }
        themes.forEach((entry, at) => {
            const parts = themeParts(entry, css[at], lang)
            out.style.push(parts.style)
            out.colors.push(parts.colors)
            out.theme.push(parts.theme)
        })
        for (const set of styles?.styles ?? []) {
            const pair = fonts?.fonts?.find((entry) => entry.id === set.fonts)
            if (!pair) continue
            const serif = /serif/i.test(pair.category.split("+")[0]) && !/sans/i.test(pair.category.split("+")[0]) ? "serif" : "sans-serif"
            out.style.push(styleItem({
                id: `style:${set.id}`, label: local(set.label), group: "kit", notes: local(set.use),
                heading: `${quote(pair.heading)}, ${serif}`, body: `${quote(pair.body)}, sans-serif`, urls: [pair.url],
                radius: set.radius, shadows: set.shadows, motion: profile(set.motion), tracking: set.tracking, layout: set.layout, words,
            }))
        }
        for (const item of presets?.presets ?? []) {
            const sans = item.light["font-sans"]
            const style = styleItem({
                id: `preset:${item.id}`, label: item.label, group: "presets",
                heading: sans ?? "ui-sans-serif, system-ui, sans-serif", body: sans ?? "ui-sans-serif, system-ui, sans-serif", mono: item.light["font-mono"],
                urls: [googleFontsUrl([sans, item.light["font-mono"]])], radius: item.light.radius ?? "0.5rem", shadows: "soft", motion: profile("normal"), words,
            })
            const colors = colorItem(`preset:${item.id}`, item.label, "presets", item.light, item.dark)
            out.style.push(style)
            out.colors.push(colors)
            out.theme.push({ id: style.id, label: item.label, group: "presets", style: style.id, colors: colors.id, swatch: colors.swatch, preview: style.preview, fonts: style.fonts, light: style.light, summary: style.summary })
        }
        for (const item of palettes?.palettes ?? []) out.colors.push(colorItem(`palette:${item.id}`, item.product, "palettes", item.light, null, item.notes))
        return out
    })
    return loading
}
