// Colour maths for themes, shared by the browser (theme panel) and Node (scripts, check):
// parse CSS colours, convert sRGB <-> OKLCH, keep colours in the sRGB gamut, WCAG 2 contrast,
// OKLCH scales and a full light/dark theme from one brand colour. No dependencies.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const round = (value, digits) => Number(value.toFixed(digits))

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

function hslToRgb(h, s, l) {
    const k = (n) => (n + h / 30) % 12
    const a = s * Math.min(l, 1 - l)
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
    return { r: f(0), g: f(8), b: f(4) }
}

const number = (text, scale = 1) => {
    const value = String(text).trim()
    if (value.endsWith("%")) return (parseFloat(value) / 100) * scale
    return parseFloat(value)
}

/** sRGB { r, g, b, a } (0..1) of a CSS colour: #hex, rgb(), hsl(), a bare HSL triplet, oklch(). Null when unknown. */
export function parseColor(input) {
    if (!input) return null
    const text = String(input).trim().toLowerCase()
    if (text === "white") return { r: 1, g: 1, b: 1, a: 1 }
    if (text === "black") return { r: 0, g: 0, b: 0, a: 1 }
    const hex = text.match(/^#([0-9a-f]{3,8})$/)
    if (hex) {
        let digits = hex[1]
        if (digits.length === 3 || digits.length === 4) digits = [...digits].map((d) => d + d).join("")
        if (digits.length !== 6 && digits.length !== 8) return null
        const at = (i) => parseInt(digits.slice(i, i + 2), 16) / 255
        return { r: at(0), g: at(2), b: at(4), a: digits.length === 8 ? at(6) : 1 }
    }
    const fn = text.match(/^([a-z]+)\(([^)]*)\)$/)
    const parts = (body) => body.replace(/,/g, " ").replace("/", " / ").split(/\s+/).filter(Boolean)
    if (fn) {
        const [name, body] = [fn[1], fn[2]]
        const items = parts(body)
        const slash = items.indexOf("/")
        const values = slash >= 0 ? items.slice(0, slash) : items
        const alpha = slash >= 0 ? number(items[slash + 1], 1) : 1
        if ((name === "rgb" || name === "rgba") && values.length >= 3) {
            return { r: number(values[0], 255) / 255, g: number(values[1], 255) / 255, b: number(values[2], 255) / 255, a: values[3] !== undefined ? number(values[3], 1) : alpha }
        }
        if ((name === "hsl" || name === "hsla") && values.length >= 3) {
            return { ...hslToRgb(parseFloat(values[0]), number(values[1], 1), number(values[2], 1)), a: values[3] !== undefined ? number(values[3], 1) : alpha }
        }
        if (name === "oklch" && values.length >= 3) {
            const l = number(values[0], 1)
            return { ...oklchToRgb({ l, c: number(values[1], 0.4), h: values[2] === "none" ? 0 : parseFloat(values[2]) }), a: alpha }
        }
        return null
    }
    const triplet = text.match(/^(-?[\d.]+)(?:deg)?\s+([\d.]+)%\s+([\d.]+)%$/)
    if (triplet) return { ...hslToRgb(parseFloat(triplet[1]), triplet[2] / 100, triplet[3] / 100), a: 1 }
    return null
}

/** OKLCH { l, c, h } of an sRGB colour. */
export function rgbToOklch({ r, g, b }) {
    const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)]
    const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
    const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
    const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    const c = Math.hypot(A, B)
    const h = c < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360
    return { l: L, c, h }
}

/** sRGB of an OKLCH colour, not clamped (values outside 0..1 are out of gamut). */
export function oklchToRgb({ l, c, h }) {
    const A = c * Math.cos((h * Math.PI) / 180)
    const B = c * Math.sin((h * Math.PI) / 180)
    const l_ = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3
    const m_ = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3
    const s_ = (l - 0.0894841775 * A - 1.291485548 * B) ** 3
    return {
        r: toGamma(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
        g: toGamma(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
        b: toGamma(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
    }
}

export function inGamut(rgb, epsilon = 1e-4) {
    return [rgb.r, rgb.g, rgb.b].every((value) => Number.isFinite(value) && value >= -epsilon && value <= 1 + epsilon)
}

/** The largest chroma at this lightness and hue that stays in sRGB. */
export function maxChroma(l, h) {
    let low = 0
    let high = 0.4
    for (let step = 0; step < 24; step++) {
        const mid = (low + high) / 2
        if (inGamut(oklchToRgb({ l, c: mid, h }))) low = mid
        else high = mid
    }
    return low
}

/** The same colour with chroma reduced until it is in sRGB. */
export function toGamut({ l, c, h }) {
    const L = clamp(l, 0, 1)
    return { l: L, c: Math.min(Math.max(c, 0), maxChroma(L, h)), h }
}

export function formatOklch({ l, c, h }) {
    const C = round(c, 3)
    return `oklch(${round(l, 3)} ${C} ${C === 0 ? 0 : round(h, 1)})`
}

export function toHex(rgb) {
    const part = (value) => Math.round(clamp(value, 0, 1) * 255).toString(16).padStart(2, "0")
    return `#${part(rgb.r)}${part(rgb.g)}${part(rgb.b)}`
}

/** OKLCH of any CSS colour (null when it cannot be read). */
export function toOklch(input) {
    const rgb = parseColor(input)
    return rgb ? rgbToOklch(rgb) : null
}

export function luminance({ r, g, b }) {
    const [lr, lg, lb] = [r, g, b].map((value) => toLinear(clamp(value, 0, 1)))
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

/** WCAG 2 contrast ratio of two CSS colours (1 to 21), or null when one cannot be read. */
export function contrast(foreground, background) {
    const fg = typeof foreground === "string" ? parseColor(foreground) : foreground
    const bg = typeof background === "string" ? parseColor(background) : background
    if (!fg || !bg) return null
    const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x)
    return (a + 0.05) / (b + 0.05)
}

export function contrastLevel(ratio, large = false) {
    if (ratio === null) return "?"
    if (ratio >= (large ? 4.5 : 7)) return "AAA"
    if (ratio >= (large ? 3 : 4.5)) return "AA"
    return "fail"
}

// Text on surface pairs every theme must keep readable.
export const CONTRAST_PAIRS = [
    ["foreground", "background"],
    ["card-foreground", "card"],
    ["popover-foreground", "popover"],
    ["primary-foreground", "primary"],
    ["secondary-foreground", "secondary"],
    ["muted-foreground", "background"],
    ["muted-foreground", "muted"],
    ["accent-foreground", "accent"],
    ["destructive-foreground", "destructive"],
]

/** Follows var(--x) references inside a token set. */
export function resolveToken(tokens, name, depth = 0) {
    const value = tokens[name]
    if (value === undefined || depth > 6) return undefined
    const ref = String(value).trim().match(/^var\(--([\w-]+)\)$/)
    return ref ? resolveToken(tokens, ref[1], depth + 1) : value
}

/** Contrast of every text/surface pair present in the tokens. */
export function contrastReport(tokens) {
    const rows = []
    for (const [fg, bg] of CONTRAST_PAIRS) {
        const a = resolveToken(tokens, fg)
        const b = resolveToken(tokens, bg)
        if (a === undefined || b === undefined) continue
        const ratio = contrast(a, b)
        rows.push({ fg, bg, ratio: ratio === null ? null : round(ratio, 2), level: contrastLevel(ratio) })
    }
    return rows
}

export const SCALE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]

/** An OKLCH scale (50..950) from one colour: lightness spread from 0.97 to 0.22, chroma kept at the
 * same share of what the gamut allows at each step (softer at both ends), hue unchanged. */
export function scale(brand) {
    const base = toOklch(brand)
    if (!base) throw new Error(`Cannot read colour "${brand}"`)
    const share = base.c / Math.max(maxChroma(base.l, base.h), 1e-4)
    const out = {}
    SCALE_STEPS.forEach((step, at) => {
        const l = 0.97 - (at * (0.97 - 0.22)) / (SCALE_STEPS.length - 1)
        const ends = at === 0 ? 0.35 : at === SCALE_STEPS.length - 1 ? 0.7 : at === 1 ? 0.6 : 1
        out[step] = formatOklch(toGamut({ l, c: maxChroma(l, base.h) * Math.min(share, 1) * ends, h: base.h }))
    })
    return out
}

/** Moves a colour's lightness until it has at least `min` contrast against `against`. */
export function ensureContrast(color, against, min = 4.5) {
    let current = toGamut(color)
    const bg = parseColor(against)
    const target = luminance(bg) > 0.18 ? -1 : 1
    for (let step = 0; step < 100; step++) {
        const ratio = contrast(oklchToRgb(current), bg)
        if (ratio >= min) break
        const l = clamp(current.l + target * 0.01, 0, 1)
        if (l === current.l) break
        current = toGamut({ ...current, l })
    }
    return current
}

const ok = (l, c, h) => formatOklch(toGamut({ l, c, h }))

/** A full shadcn-style light and dark theme from one brand colour, with readable text pairs. */
export function themeFromBrand(brand) {
    const base = toOklch(brand)
    if (!base) throw new Error(`Cannot read colour "${brand}"`)
    const { h } = base
    const c = Math.max(base.c, 0.02)
    const white = "oklch(0.99 0 0)"
    const lightPrimary = ensureContrast({ l: Math.min(base.l, 0.62), c, h }, white, 4.5)
    const charts = [0, 60, 150, 210, 300].map((shift) => ok(0.65, Math.min(c, 0.16), (h + shift) % 360))
    const light = {
        "background": ok(0.99, 0.004, h),
        "foreground": ok(0.18, 0.02, h),
        "card": "oklch(1 0 0)",
        "card-foreground": ok(0.18, 0.02, h),
        "popover": "oklch(1 0 0)",
        "popover-foreground": ok(0.18, 0.02, h),
        "primary": formatOklch(lightPrimary),
        "primary-foreground": white,
        "secondary": ok(0.955, 0.015, h),
        "secondary-foreground": ok(0.26, 0.03, h),
        "muted": ok(0.96, 0.008, h),
        "muted-foreground": formatOklch(ensureContrast({ l: 0.52, c: 0.02, h }, ok(0.96, 0.008, h), 4.5)),
        "accent": ok(0.94, Math.min(c, 0.05), h),
        "accent-foreground": ok(0.3, Math.min(c, 0.08), h),
        "destructive": ok(0.56, 0.22, 27),
        "destructive-foreground": white,
        "border": ok(0.91, 0.01, h),
        "input": ok(0.91, 0.01, h),
        "ring": formatOklch(lightPrimary),
        "success": ok(0.55, 0.14, 150),
        "warning": ok(0.75, 0.15, 75),
        ...Object.fromEntries(charts.map((value, at) => [`chart-${at + 1}`, value])),
    }
    const darkBackground = ok(0.16, 0.012, h)
    const darkPrimary = ensureContrast({ l: Math.max(base.l, 0.7), c, h }, darkBackground, 4.5)
    const dark = {
        "background": darkBackground,
        "foreground": ok(0.97, 0.005, h),
        "card": ok(0.2, 0.014, h),
        "card-foreground": ok(0.97, 0.005, h),
        "popover": ok(0.2, 0.014, h),
        "popover-foreground": ok(0.97, 0.005, h),
        "primary": formatOklch(darkPrimary),
        "primary-foreground": formatOklch(ensureContrast({ l: 0.18, c: 0.02, h }, formatOklch(darkPrimary), 4.5)),
        "secondary": ok(0.27, 0.02, h),
        "secondary-foreground": ok(0.96, 0.005, h),
        "muted": ok(0.25, 0.015, h),
        "muted-foreground": ok(0.72, 0.02, h),
        "accent": ok(0.3, Math.min(c, 0.05), h),
        "accent-foreground": ok(0.95, 0.02, h),
        "destructive": ok(0.65, 0.2, 25),
        "destructive-foreground": ok(0.16, 0.02, 25),
        "border": ok(0.3, 0.015, h),
        "input": ok(0.32, 0.015, h),
        "ring": formatOklch(darkPrimary),
        "success": ok(0.7, 0.14, 150),
        "warning": ok(0.8, 0.15, 75),
        ...Object.fromEntries(charts.map((value, at) => [`chart-${at + 1}`, value])),
    }
    return { light, dark }
}

/** A Google Fonts stylesheet URL for the given families, skipping system and generic ones. */
export function googleFontsUrl(families) {
    const generic = new Set(["serif", "sans-serif", "monospace", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "cursive", "fantasy", "georgia", "arial", "helvetica", "times new roman", "courier new", "segoe ui", "menlo", "monaco", "consolas", "-apple-system", "blinkmacsystemfont"])
    const names = []
    for (const stack of families) {
        const first = String(stack ?? "").split(",")[0].trim().replace(/^["']|["']$/g, "")
        if (first && !first.startsWith("var(") && !generic.has(first.toLowerCase()) && !names.includes(first)) names.push(first)
    }
    if (!names.length) return null
    return `https://fonts.googleapis.com/css2?${names.map((name) => `family=${name.replace(/ /g, "+")}:wght@400;500;600;700`).join("&")}&display=swap`
}
