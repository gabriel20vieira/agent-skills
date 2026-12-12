// Themes for mocks: a registry (_kit/themes.json) and one CSS file per theme (_kit/themes/<name>.css)
// with its tokens scoped to the frame. A mock shows any of them over any variant. The project's own
// theme is "atual"; others come from presets, palettes, a brand colour, CSS or tokens files.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { contrastReport, googleFontsUrl, themeFromBrand } from "../assets/kit/color.js"
import { darkTokensFromCss, DEFAULT_DARK_TOKENS, DEFAULT_TOKENS, parseThemeFile, renderThemeFile, tokensFromCss, tokensFromJson } from "./theme.mjs"

const here = dirname(fileURLToPath(import.meta.url))
export const DATA = resolve(here, "../assets/kit/data")
export const BASE_THEME = "atual"
export const THEME_NAME = /^[a-z0-9][a-z0-9-]*$/
export const LAYOUT = {
    nav: ["side", "top"],
    density: ["compact", "normal", "comfortable"],
    content: ["narrow", "wide", "full"],
    align: ["start", "center"],
}
export const DEFAULT_LAYOUT = { nav: "side", density: "normal", content: "wide", align: "start" }
// Not colours or design tokens a theme file should carry.
const LAYOUT_ONLY = new Set(["nav", "density", "content", "align"])

const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback)
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 4) + "\n")

export function themePaths(root, dir) {
    const kit = join(root, dir, "_kit")
    return { kit, registry: join(kit, "themes.json"), dir: join(kit, "themes"), file: (name) => join(kit, "themes", `${name}.css`) }
}

// Kits written before googleFontsUrl skipped token references hold links like "family=var(--font-sans)".
const badFontUrl = (url) => /family=var\(/.test(url)

export function readThemes({ root, dir }) {
    const registry = readJson(themePaths(root, dir).registry, { themes: [] })
    for (const entry of registry.themes ?? []) if (Array.isArray(entry.fonts)) entry.fonts = entry.fonts.filter((url) => !badFontUrl(url))
    return registry
}

function writeThemes({ root, dir }, registry) {
    const p = themePaths(root, dir)
    mkdirSync(p.kit, { recursive: true })
    writeJson(p.registry, registry)
}

export function readData(kind) {
    return readJson(join(DATA, `${kind}.json`), {})
}

function checkName(name) {
    if (!THEME_NAME.test(name ?? "")) throw new Error(`Invalid theme name "${name}": use lowercase letters, digits and dashes`)
}

const cleanLayout = (layout = {}) => Object.fromEntries(Object.entries({ ...DEFAULT_LAYOUT, ...layout }).filter(([key, value]) => LAYOUT[key]?.includes(value)))

/** The font stylesheets a theme needs: its own list, or one built from its font tokens. */
function fontsFor(light, given) {
    if (Array.isArray(given) && given.length) return given.filter((url) => /^https:\/\/fonts\.(googleapis|bunny)\.net\//.test(url))
    const url = googleFontsUrl([light["font-sans"], light["font-heading"], light["font-serif"], light["font-mono"]])
    return url ? [url] : []
}

const swatch = (light) => [light.background, light.primary, light.accent].map((value) => value ?? "")

/** { light, dark } of a theme, from its file. */
export function loadTheme({ root, dir, name }) {
    const file = themePaths(root, dir).file(name)
    if (!existsSync(file)) throw new Error(`Theme ${name} not found (${file})`)
    return parseThemeFile(readFileSync(file, "utf8"))
}

/** Writes a theme's file and registry entry. Missing tokens are filled from the defaults. */
export function writeTheme({ root, dir, name, label, source, light = {}, dark = {}, layout, fonts }) {
    checkName(name)
    const p = themePaths(root, dir)
    const registry = readThemes({ root, dir })
    const previous = registry.themes.find((entry) => entry.name === name)
    const fullLight = { ...DEFAULT_TOKENS, ...light }
    const fullDark = Object.keys(dark).length ? { ...DEFAULT_DARK_TOKENS, ...dark } : {}
    mkdirSync(p.dir, { recursive: true })
    writeFileSync(p.file(name), renderThemeFile(name, { light: fullLight, dark: fullDark }, label ?? previous?.label ?? name))
    const entry = {
        name,
        label: label ?? previous?.label ?? name,
        source: source ?? previous?.source ?? "manual",
        dark: Object.keys(fullDark).length > 0,
        fonts: fontsFor(fullLight, fonts ?? previous?.fonts),
        layout: cleanLayout(layout ?? previous?.layout),
        swatch: swatch(fullLight),
    }
    if (previous) Object.assign(previous, entry)
    else if (name === BASE_THEME) registry.themes.unshift(entry)
    else registry.themes.push(entry)
    writeThemes({ root, dir }, registry)
    return entry
}

/** The project's theme, "atual": from its CSS or tokens file (light and, when present, dark). */
export function writeBaseTheme({ root, dir, light, dark = {}, source }) {
    return writeTheme({ root, dir, name: BASE_THEME, label: "Atual", source, light, dark })
}

function fromSource(root, { preset, palette, brand, css, tokens, theme }, ctx) {
    if (preset) {
        const found = readData("presets").presets?.find((item) => item.id === preset)
        if (!found) throw new Error(`Unknown preset "${preset}": see atelier.mjs theme presets`)
        return { light: found.light, dark: found.dark, source: `preset:${preset}`, label: found.label }
    }
    if (palette) {
        const found = readData("palettes").palettes?.find((item) => item.id === palette)
        if (!found) throw new Error(`Unknown palette "${palette}": see atelier.mjs theme palettes`)
        return { light: found.light, dark: themeFromBrand(found.light.primary).dark, source: `palette:${palette}`, label: found.product }
    }
    if (brand) {
        const made = themeFromBrand(brand)
        return { ...made, source: `brand:${brand}` }
    }
    if (css) {
        const text = readFileSync(resolve(root, css), "utf8")
        return { light: tokensFromCss(text), dark: darkTokensFromCss(text), source: `css:${css}` }
    }
    if (tokens) {
        const json = JSON.parse(readFileSync(resolve(root, tokens), "utf8"))
        const split = json.light || json.dark
        return split ? { light: tokensFromJson(json.light ?? {}), dark: tokensFromJson(json.dark ?? {}), source: `tokens:${tokens}` } : { light: tokensFromJson(json), dark: {}, source: `tokens:${tokens}` }
    }
    const base = loadTheme({ ...ctx, name: theme ?? BASE_THEME })
    return { ...base, source: `theme:${theme ?? BASE_THEME}` }
}

/** A new theme from a preset, palette, brand colour, CSS or tokens file, or another theme (default: atual). */
export function newTheme({ root, dir, name, label, preset, palette, brand, css, tokens, theme, layout }) {
    checkName(name)
    if (readThemes({ root, dir }).themes.some((entry) => entry.name === name)) throw new Error(`Theme ${name} already exists`)
    const made = fromSource(root, { preset, palette, brand, css, tokens, theme }, { root, dir })
    return writeTheme({ root, dir, name, label: label ?? made.label ?? name, source: made.source, light: made.light, dark: made.dark, layout })
}

const TOKEN_NAME = /^[a-z][a-z0-9-]*$/
const SAFE_VALUE = /^[^;{}<>]*$/

function cleanTokens(tokens = {}) {
    const out = {}
    for (const [key, value] of Object.entries(tokens ?? {})) {
        if (!TOKEN_NAME.test(key) || LAYOUT_ONLY.has(key)) throw new Error(`Invalid token name "${key}"`)
        if (typeof value !== "string" || !SAFE_VALUE.test(value) || value.length > 300) throw new Error(`Invalid value for --${key}`)
        out[key] = value.trim()
    }
    return out
}

/** Saves edits from the theme panel: changed tokens merged into the theme, or a new theme (saveAs). */
export function saveTheme({ root, dir, name, saveAs, label, light, dark, layout, fonts }) {
    checkName(name)
    const target = saveAs ?? name
    checkName(target)
    const current = loadTheme({ root, dir, name })
    const entry = readThemes({ root, dir }).themes.find((item) => item.name === name)
    if (saveAs && readThemes({ root, dir }).themes.some((item) => item.name === saveAs)) throw new Error(`Theme ${saveAs} already exists`)
    const nextDark = { ...current.dark, ...cleanTokens(dark) }
    return writeTheme({
        root,
        dir,
        name: target,
        label: label ?? (saveAs ? saveAs : entry?.label),
        source: saveAs ? `theme:${name}` : entry?.source,
        light: { ...current.light, ...cleanTokens(light) },
        dark: Object.keys(dark ?? {}).length || Object.keys(current.dark).length ? nextDark : {},
        layout: layout ?? entry?.layout,
        fonts: Array.isArray(fonts) ? fonts : entry?.fonts,
    })
}

/**
 * Token names in the project's own words: map is { "--background": "--bg" } (the profile's
 * theme.map); an empty value leaves the token out; tokens not in the map keep their name.
 */
export function renameTokens(tokens, map = {}) {
    const names = Object.fromEntries(Object.entries(map).map(([from, to]) => [from.replace(/^--/, ""), to ? to.replace(/^--/, "") : null]))
    const out = {}
    for (const [key, value] of Object.entries(tokens)) {
        const target = key in names ? names[key] : key
        if (target) out[target] = value
    }
    return out
}

/** A theme in another format: web-theme (the web-foundation skill), css (:root and .dark) or tokens (JSON). */
export function exportTheme({ root, dir, name, format = "web-theme", map = null }) {
    const loaded = loadTheme({ root, dir, name })
    const light = map ? renameTokens(loaded.light, map) : loaded.light
    const dark = map ? renameTokens(loaded.dark, map) : loaded.dark
    const entry = readThemes({ root, dir }).themes.find((item) => item.name === name)
    const imports = (entry?.fonts ?? []).map((url) => `@import url("${url}");`)
    const block = (selector, tokens) => `${selector} {\n${Object.entries(tokens).map(([key, value]) => `    --${key}: ${value};`).join("\n")}\n}`
    if (format === "tokens") {
        const wrap = (tokens) => Object.fromEntries(Object.entries(tokens).map(([key, value]) => [key, { $value: value }]))
        return JSON.stringify({ $description: `Theme "${name}" exported by mock-kit`, light: wrap(light), dark: wrap(dark), layout: entry?.layout ?? DEFAULT_LAYOUT }, null, 4) + "\n"
    }
    const [lightSelector, darkSelector] = format === "css" ? [":root", ".dark"] : [`:root[data-theme="${name}"]`, `:root[data-theme="${name}"].dark`]
    const header = format === "css"
        ? `/* Theme "${name}" exported by mock-kit. */`
        : `/* Theme "${name}" exported by mock-kit for the web-theme skill (web-foundation). Motion tokens: use them as duration-(--motion-normal) ease-out. */`
    return [...imports, header, block(lightSelector, light), ...(Object.keys(dark).length ? [block(darkSelector, dark)] : [])].join("\n\n") + "\n"
}

/** Contrast of a theme's text/surface pairs, light and dark. */
export function themeContrast({ root, dir, name }) {
    const { light, dark } = loadTheme({ root, dir, name })
    return { light: contrastReport(light), dark: Object.keys(dark).length ? contrastReport(dark) : [] }
}

/** Entries of presets, fonts or palettes whose text matches the query (all words, any order). */
export function searchData(kind, query = "") {
    const key = { presets: "presets", fonts: "fonts", palettes: "palettes" }[kind]
    if (!key) throw new Error(`Unknown data "${kind}": use presets, fonts or palettes`)
    const items = readData(kind)[key] ?? []
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return items.filter((item) => {
        const text = JSON.stringify(kind === "presets" ? { id: item.id, label: item.label } : item).toLowerCase()
        return words.every((word) => text.includes(word))
    })
}

/** What is wrong with the themes: missing files, unregistered files, contrast, too many font families. */
export function themeProblems({ root, dir }) {
    const p = themePaths(root, dir)
    const warnings = []
    const problems = []
    const registry = readThemes({ root, dir })
    const names = new Set()
    for (const entry of registry.themes) {
        if (names.has(entry.name)) problems.push(`duplicate theme: ${entry.name}`)
        names.add(entry.name)
        if (!existsSync(p.file(entry.name))) {
            problems.push(`missing theme file: themes/${entry.name}.css`)
            continue
        }
        const { light, dark } = loadTheme({ root, dir, name: entry.name })
        for (const [mode, tokens] of [["light", light], ["dark", dark]]) {
            const failing = contrastReport(tokens).filter((row) => row.level === "fail")
            if (failing.length) warnings.push(`low contrast in theme ${entry.name} (${mode}): ${failing.map((row) => `${row.fg} on ${row.bg} ${row.ratio}:1`).join(", ")} (AA needs 4.5:1)`)
        }
        const families = new Set(["font-sans", "font-heading", "font-serif", "font-mono"].map((key) => light[key]).filter((value) => value && !value.startsWith("var(")).map((value) => value.split(",")[0].trim().replace(/["']/g, "").toLowerCase()))
        if (families.size > 3) warnings.push(`theme ${entry.name} uses ${families.size} font families (keep 2, plus a mono)`)
    }
    if (existsSync(p.dir)) {
        for (const file of readdirSync(p.dir).sort()) {
            if (file.endsWith(".css") && !names.has(file.replace(/\.css$/, ""))) warnings.push(`unregistered theme file: themes/${file}`)
        }
    }
    return { problems, warnings }
}
