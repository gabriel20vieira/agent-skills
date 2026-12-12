// The mock kit inside a project: init, new mocks, components, the index and its checks.
// Every function takes { root, dir }: the project root and the mocks folder relative to it.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { darkTokensFromCss, DEFAULT_TOKENS, MOTION_CSS, renderThemeCss, themeBlock, tokensFromCss, tokensFromJson } from "./theme.mjs"
import { checkPlans } from "./plan.mjs"
import { projectComponents, readProfile } from "./project.mjs"
import { BASE_THEME, loadTheme, readThemes, themePaths, themeProblems, writeBaseTheme } from "./themes.mjs"

const here = dirname(fileURLToPath(import.meta.url))
export const ASSETS = resolve(here, "../assets/kit")
export const TEMPLATES = resolve(here, "../templates")
export const HEAD_START = "<!-- mock-kit:head:start -->"
export const HEAD_END = "<!-- mock-kit:head:end -->"
export const STATUSES = ["proposta", "aprovada", "implementada", "arquivada"]
// Index tabs: Propostas (proposals and approved mocks, the active ones) and Implementadas (implemented and archived, the closed ones).
export const TABS = { propostas: ["proposta", "aprovada"], implementadas: ["implementada", "arquivada"] }
const SLUG = /^[a-z0-9][a-z0-9-]*$/
const COMPONENT = /^[A-Z][A-Za-z0-9]*$/
const INTERACTION = /(@click|@submit|@input|@change|@keydown|@keyup|v-on:|v-model)/
// Viewport breakpoints (md:flex) follow the browser window, not the device frame: mocks use the
// frame's container variants (@md:flex) instead.
const VIEWPORT_BREAKPOINT = /(?<![@\w-])(?:sm|md|lg|xl|2xl):[\w[\]-]+/g
// Popups, modals and drawers stay inside the frame (absolute, or teleported to [data-mock-layer]):
// `fixed` or a teleport to body covers the bar and the whole page, so variants, options and
// screens can no longer be switched and the popup ignores the chosen device.
const FIXED_CLASS = /(?<![\w:-])(?:[\w@[\]-]+:)*fixed(?![\w-])/
const BODY_TELEPORT = /<teleport\b[^>]*\bto="body"/i
// Design rules: colours and motion come from the theme's tokens, so every theme applies to the mock.
const PALETTE = "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose"
const RAW_COLOUR_CLASS = new RegExp(`^(?:[\\w@[\\]-]+:)*(?:bg|text|border|ring|fill|stroke|from|via|to|outline|divide|shadow|accent|caret|decoration)-(?:(?:${PALETTE})-\\d{2,3}|\\[(?:#|rgb|hsl|oklch)[^\\]]*\\])(?:\\/\\d+)?$`)
const LITERAL_MOTION_CLASS = /^(?:[\w@[\]-]+:)*(?:duration-\d+|duration-\[[^\]]+\]|ease-\[[^\]]+\]|delay-\d+)$/
const INLINE_COLOUR = /\bstyle="[^"]*(?:^|[\s;"])(?:color|background(?:-color)?|border-color)\s*:\s*(?:#|rgb|hsl|oklch)/i
const INLINE_MOTION = /\bstyle="[^"]*(?:transition|animation)[^"]*\d(?:ms|s)\b/i

const TEXT = {
    "pt-PT": {
        variant: "Variante",
        placeholder: "Substitua este conteúdo pela mock: dados realistas e tudo clicável.",
        option: "Opção",
        optionHint: "Só aparece com esta opção ligada na barra.",
        tryIt: "Experimentar",
        clicked: "Clique",
        title: "Mocks",
        mocks: "Mocks",
        components: "Componentes",
        none: "Ainda não há mocks.",
        noComponents: "Ainda não há componentes do projeto.",
        decisions: "decisões",
        usedBy: "Usado em",
        unused: "sem uso",
        unregistered: "não registada",
        plan: "planta",
        reviewed: "decididas",
        choice: "escolha",
        status: { proposta: "proposta", aprovada: "aprovada", implementada: "implementada", arquivada: "arquivada" },
        tabs: { propostas: "Propostas", implementadas: "Implementadas" },
        emptyTab: "Nenhuma mock aqui.",
    },
    "en-US": {
        variant: "Variant",
        placeholder: "Replace this with the mock: realistic data, everything clickable.",
        option: "Option",
        optionHint: "Only shown while this option is on in the bar.",
        tryIt: "Try it",
        clicked: "Click",
        title: "Mocks",
        mocks: "Mocks",
        components: "Components",
        none: "No mocks yet.",
        noComponents: "No project components yet.",
        decisions: "decisions",
        usedBy: "Used in",
        unused: "unused",
        unregistered: "unregistered",
        plan: "blueprint",
        reviewed: "decided",
        choice: "choice",
        status: { proposta: "proposal", aprovada: "approved", implementada: "implemented", arquivada: "archived" },
        tabs: { propostas: "Proposals", implementadas: "Implemented" },
        emptyTab: "No mocks here.",
    },
}

const paths = (root, dir) => {
    const base = join(root, dir)
    return {
        base,
        kit: join(base, "_kit"),
        mocks: join(base, "mocks.json"),
        components: join(base, "_kit", "components.json"),
        versions: join(base, "_kit", "versions.json"),
        theme: join(base, "_kit", "theme.css"),
        index: join(base, "index.html"),
        shots: join(base, "_shots"),
    }
}

const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback)
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 4) + "\n")
const kebab = (name) => name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()
const escapeHtml = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const scriptJson = (value) => JSON.stringify(value).replace(/</g, "\\u003c")

function listFiles(dir) {
    const out = []
    if (!existsSync(dir)) return out
    for (const entry of readdirSync(dir)) {
        const path = join(dir, entry)
        if (statSync(path).isDirectory()) out.push(...listFiles(path))
        else out.push(path)
    }
    return out
}

function texts(lang) {
    return TEXT[lang] ?? TEXT["pt-PT"]
}

function loadTokens(root, { fromCss, fromTokens }) {
    if (fromCss) return { tokens: tokensFromCss(readFileSync(resolve(root, fromCss), "utf8")), source: fromCss }
    if (fromTokens) return { tokens: tokensFromJson(JSON.parse(readFileSync(resolve(root, fromTokens), "utf8"))), source: fromTokens }
    return null
}

/** Writes _kit/theme.css from a project's CSS or tokens file, filling gaps with the defaults, and
 * the same tokens as the "atual" theme (with the project's dark tokens, when its CSS has them). */
export function writeTheme({ root, dir, fromCss, fromTokens }) {
    const p = paths(root, dir)
    const loaded = loadTokens(root, { fromCss, fromTokens })
    const tokens = { ...DEFAULT_TOKENS, ...(loaded?.tokens ?? {}) }
    writeFileSync(p.theme, renderThemeCss(tokens, loaded?.source))
    const dark = fromCss ? darkTokensFromCss(readFileSync(resolve(root, fromCss), "utf8")) : {}
    writeBaseTheme({ root, dir, light: loaded?.tokens ?? {}, dark, source: loaded ? `${fromCss ? "css" : "tokens"}:${loaded.source}` : "default" })
    return loaded?.source ?? "default"
}

/** Makes a theme the mocks' base (theme.css), so mocks without a theme choice look like it. */
export function applyTheme({ root, dir, name }) {
    const p = paths(root, dir)
    const { light } = loadTheme({ root, dir, name })
    writeFileSync(p.theme, renderThemeCss({ ...DEFAULT_TOKENS, ...light }, `theme "${name}"`))
    return buildIndex({ root, dir })
}

/** Creates the kit. Never overwrites project components, registries or theme.css (unless --from-*). */
export function init({ root, dir, lang = "pt-PT", fromCss, fromTokens, updateShell = false }) {
    const p = paths(root, dir)
    const created = []
    const kept = []
    mkdirSync(join(p.kit, "components"), { recursive: true })
    for (const source of listFiles(ASSETS)) {
        const rel = relative(ASSETS, source)
        const target = join(p.kit, rel)
        const isShell = rel.startsWith("shell") || rel.startsWith("data") || ["kit.js", "options.js", "color.js", "aspects.js", "plan.js", "plan-page.js"].includes(rel)
        if (existsSync(target) && !(isShell && updateShell)) {
            kept.push(rel)
            continue
        }
        mkdirSync(dirname(target), { recursive: true })
        cpSync(source, target)
        created.push(rel)
    }
    // The shell belongs to the plugin: on update, drop shell files it no longer ships.
    const removed = []
    if (updateShell) {
        const shipped = new Set(listFiles(join(ASSETS, "shell")).map((file) => relative(ASSETS, file).replace(/\\/g, "/")))
        for (const file of listFiles(join(p.kit, "shell"))) {
            const rel = relative(p.kit, file).replace(/\\/g, "/")
            if (!shipped.has(rel)) {
                rmSync(file)
                removed.push(rel)
            }
        }
    }
    if (!existsSync(p.components)) writeJson(p.components, [])
    if (!existsSync(p.mocks)) writeJson(p.mocks, { lang, mocks: [] })
    let theme = "kept"
    if (fromCss || fromTokens || !existsSync(p.theme)) theme = writeTheme({ root, dir, fromCss, fromTokens })
    // Kits from before themes: the project's theme.css becomes the "atual" theme.
    if (!readThemes({ root, dir }).themes.some((entry) => entry.name === BASE_THEME)) {
        writeBaseTheme({ root, dir, light: tokensFromCss(readFileSync(p.theme, "utf8")), source: "theme.css" })
    }
    buildIndex({ root, dir })
    return { created, kept, removed, theme }
}

/** The generated <head> block: importmap, Tailwind, Lucide, theme.css, every theme's CSS and fonts,
 * the themes list for the bar, the motion keyframes and the @theme mapping. */
export function headBlock({ root, dir }) {
    const p = paths(root, dir)
    const versions = readJson(p.versions, readJson(join(ASSETS, "versions.json")))
    const tokens = existsSync(p.theme) ? tokensFromCss(readFileSync(p.theme, "utf8")) : DEFAULT_TOKENS
    const themes = readThemes({ root, dir }).themes.filter((entry) => existsSync(themePaths(root, dir).file(entry.name)))
    // Map every token any theme sets, so a theme with tokens the base lacks still reaches Tailwind.
    const all = { ...DEFAULT_TOKENS }
    for (const entry of themes) Object.assign(all, loadTheme({ root, dir, name: entry.name }).light)
    Object.assign(all, tokens)
    const fonts = [...new Set(themes.flatMap((entry) => entry.fonts ?? []))]
    return [
        HEAD_START,
        `<script type="importmap">${JSON.stringify({ imports: { vue: versions.vue, ...(versions.mermaid ? { mermaid: versions.mermaid } : {}) } })}</script>`,
        `<script src="${versions.tailwind}"></script>`,
        `<script src="${versions.lucide}"></script>`,
        ...fonts.map((url) => `<link rel="stylesheet" href="${escapeHtml(url)}">`),
        `<link rel="stylesheet" href="./_kit/theme.css">`,
        ...themes.map((entry) => `<link rel="stylesheet" href="./_kit/themes/${entry.name}.css">`),
        `<script type="application/json" id="mock-kit-themes">${scriptJson(themes)}</script>`,
        `<style>\n${MOTION_CSS}\n</style>`,
        `<style type="text/tailwindcss">\n${themeBlock(all)}\n</style>`,
        HEAD_END,
    ].join("\n")
}

function withHead(html, head) {
    const start = html.indexOf(HEAD_START)
    const end = html.indexOf(HEAD_END)
    if (start >= 0 && end > start) return html.slice(0, start) + head + html.slice(end + HEAD_END.length)
    return html.replace(/<\/head>/i, `${head}\n</head>`)
}

/** "A:X,Y;B:Y,Z" -> { A: ["X", "Y"], B: ["Y", "Z"] }. Options are independent on/off choices per variant. */
export function parseOptions(text, variants) {
    const options = {}
    for (const part of (text ?? "").split(";").map((item) => item.trim()).filter(Boolean)) {
        const at = part.indexOf(":")
        const variant = (at < 0 ? "" : part.slice(0, at)).trim()
        if (!variants.includes(variant)) throw new Error(`Unknown variant "${variant}" in --options: use ${variants.join(", ")}`)
        options[variant] = part.slice(at + 1).split(",").map((item) => item.trim()).filter(Boolean)
    }
    return options
}

/** The themes a mock offers: names from themes.json, or "*" for all of them. */
export function resolveThemes({ root, dir, themes }) {
    if (!themes?.length) return []
    const known = readThemes({ root, dir }).themes.map((entry) => entry.name)
    if (themes.length === 1 && themes[0] === "*") return ["*"]
    for (const name of themes) if (!known.includes(name)) throw new Error(`Unknown theme "${name}": use ${known.join(", ") || "atelier.mjs theme new <name>"}`)
    return themes
}

/** Creates <slug>.html from the template and registers it in mocks.json. Decisions are kept in the
 * registry for the record; they are presented in the agent's message, never inside the mock.
 * With themes and no variants given (specimen), the mock is a sample page for comparing themes. */
export function newMock({ root, dir, slug, title, variants = ["A"], options = {}, decisions = [], themes = [], specimen = false, date = new Date().toISOString().slice(0, 10) }) {
    if (!SLUG.test(slug ?? "")) throw new Error(`Invalid slug "${slug}": use lowercase letters, digits and dashes`)
    const p = paths(root, dir)
    const registry = readJson(p.mocks, { lang: "pt-PT", mocks: [] })
    const file = `${slug}.html`
    if (existsSync(join(p.base, file)) || registry.mocks.some((mock) => mock.file === file)) throw new Error(`Mock ${file} already exists`)
    const themeList = resolveThemes({ root, dir, themes })
    if (specimen) {
        const html = readFileSync(join(TEMPLATES, "specimen.html"), "utf8")
            .replace("__HEAD__", () => headBlock({ root, dir }))
            .replaceAll("__LANG__", registry.lang)
            .replaceAll("__TITLE__", escapeHtml(title))
            .replace("__THEMES__", () => scriptJson(themeList.length ? themeList : ["*"]))
        writeFileSync(join(p.base, file), html)
        registry.mocks.push({ file, title, date, status: "proposta", decisions, variants: ["A"], options: {}, themes: themeList.length ? themeList : ["*"], specimen: true })
        writeJson(p.mocks, registry)
        buildIndex({ root, dir })
        return { file: join(p.base, file) }
    }
    const t = texts(registry.lang)
    const blocks = variants.map((name) => [
        `            <mock-variant name="${escapeHtml(name)}">`,
        "                <section class=\"flex flex-col gap-4 p-6\">",
        `                    <h1 class="text-xl font-semibold">${escapeHtml(title)} · ${t.variant} ${escapeHtml(name)}</h1>`,
        `                    <p class="text-muted-foreground">${t.placeholder}</p>`,
        `                    <button type="button" class="w-fit rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" @click="state.clicks++; toast('${t.clicked} ' + state.clicks)">${t.tryIt}</button>`,
        ...(options[name] ?? []).flatMap((option) => [
            `                    <mock-option name="${escapeHtml(option)}">`,
            `                        <p class="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">${t.option} ${escapeHtml(option)}: ${t.optionHint}</p>`,
            "                    </mock-option>",
        ]),
        "                </section>",
        "            </mock-variant>",
    ].join("\n"))
    const html = readFileSync(join(TEMPLATES, "mock.html"), "utf8")
        .replace("__HEAD__", () => headBlock({ root, dir }))
        .replaceAll("__LANG__", registry.lang)
        .replaceAll("__TITLE__", escapeHtml(title))
        .replace("__VARIANTS__", () => blocks.join("\n"))
        .replace("__VARIANT_LIST__", () => scriptJson(variants))
        .replace("__OPTIONS__", () => scriptJson(Object.fromEntries(Object.entries(options).map(([variant, ids]) => [variant, ids.map((id) => ({ id, where: title }))]))))
        .replace("__THEMES__", () => scriptJson(themeList))
    writeFileSync(join(p.base, file), html)
    registry.mocks.push({ file, title, date, status: "proposta", decisions, variants, options, ...(themeList.length ? { themes: themeList } : {}) })
    writeJson(p.mocks, registry)
    buildIndex({ root, dir })
    return { file: join(p.base, file) }
}

/** Creates _kit/components/<Name>.js from the template and registers it in components.json. */
export function addComponent({ root, dir, name, description = "" }) {
    if (!COMPONENT.test(name ?? "")) throw new Error(`Invalid component name "${name}": use PascalCase, letters and digits`)
    if (name.startsWith("Mock")) throw new Error(`"${name}" is reserved: names starting with Mock belong to the shell`)
    const p = paths(root, dir)
    const registry = readJson(p.components, [])
    const file = `components/${name}.js`
    const target = join(p.kit, "components", `${name}.js`)
    if (existsSync(target) || registry.some((entry) => entry.name.toLowerCase() === name.toLowerCase())) throw new Error(`Component ${name} already exists`)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, readFileSync(join(TEMPLATES, "component.js"), "utf8").replaceAll("__NAME__", name).replaceAll("__DESC__", description))
    registry.push({ name, file, description, props: ["title: String"], emits: ["select"], slots: ["default"], example: `<${kebab(name)}></${kebab(name)}>`, usedBy: [] })
    writeJson(p.components, registry)
    return { file: target }
}

/** Names of the given components that a mock uses: tags (PascalCase or kebab-case) or imports. */
/** True when markup puts something over the whole page instead of inside the frame. */
export function escapesFrame(markup) {
    if (BODY_TELEPORT.test(markup)) return true
    return [...markup.matchAll(/\bclass="([^"]*)"/g)].some((match) => match[1].split(/\s+/).some((token) => FIXED_CLASS.test(token)))
}

/** Design rules a mock or component breaks: raw colours and literal motion instead of the theme's
 * tokens (the mock would ignore the theme), and keyframes with no reduced-motion path. */
export function designWarnings(markup, file) {
    const classes = [...markup.matchAll(/\bclass="([^"]*)"/g)].flatMap((match) => match[1].split(/\s+/).filter(Boolean))
    const out = []
    const raw = [...new Set(classes.filter((token) => RAW_COLOUR_CLASS.test(token)))]
    if (raw.length || INLINE_COLOUR.test(markup)) out.push(`raw colours in ${file}: ${raw.length ? raw.slice(0, 6).join(", ") : "style=\"color: ...\""} (use theme tokens: bg-primary, text-muted-foreground, border-border...)`)
    const motion = [...new Set(classes.filter((token) => LITERAL_MOTION_CLASS.test(token)))]
    if (motion.length || INLINE_MOTION.test(markup)) out.push(`literal motion in ${file}: ${motion.length ? motion.slice(0, 6).join(", ") : "style=\"transition: ...\""} (use duration-(--motion-normal), ease-out, animate-fade-in...)`)
    if (/@keyframes\b/.test(markup) && !/prefers-reduced-motion|data-mock-motion/.test(markup)) out.push(`keyframes without reduced motion in ${file} (add a prefers-reduced-motion rule, or use the theme's animate-* classes)`)
    return out
}

export function usedComponents(html, names) {
    return names.filter((name) => {
        const tag = new RegExp(`<(${name}|${kebab(name)})[\\s>/]`)
        return tag.test(html) || html.includes(`/components/${name}.js`)
    }).sort()
}

const choiceLabel = (choice) => [choice.variant, ...choice.options].join(" + ") + (choice.theme ? ` · ${choice.theme}${Object.values(choice.picks ?? {}).map((id) => ` + ${id}`).join("")}${choice.mode === "dark" ? " (dark)" : ""}` : "")
/** The theme shown is a pair, one pick each: characteristics (style) and colours (colors). */
export const ASPECT_KEYS = ["style", "colors"]
const PICK_ID = /^(?:theme|style|preset|palette):[a-z0-9][a-z0-9-]*$/

function renderIndexHtml({ registry, components, shotsDir, loose = [] }) {
    const t = texts(registry.lang)
    const card = (mock) => {
        const slug = mock.file.replace(/\.html$/, "")
        const shot = `_shots/${slug}-${(mock.variants ?? ["A"])[0]}-desktop.png`
        const thumb = existsSync(join(shotsDir, `${slug}-${(mock.variants ?? ["A"])[0]}-desktop.png`)) ? `<img src="${escapeHtml(shot)}" alt="">` : ""
        const choice = mock.choice ? ` · ${t.choice}: ${escapeHtml(choiceLabel(mock.choice))}` : ""
        return `<li><a class="card" href="${escapeHtml(mock.file)}">${thumb}<strong>${escapeHtml(mock.title)}</strong>`
            + `<span class="meta">${escapeHtml(mock.date ?? "")} · <span class="status ${escapeHtml(mock.status)}">${escapeHtml(t.status[mock.status] ?? mock.status)}</span>`
            + ` · ${(mock.decisions ?? []).length} ${t.decisions} · ${(mock.variants ?? []).map(escapeHtml).join(" / ")}${choice}</span></a></li>`
    }
    const planCard = (plan) => `<li><a class="card" href="${escapeHtml(plan.file)}"><strong>${escapeHtml(plan.title)}</strong>`
        + `<span class="meta"><span class="status">${t.plan}</span> · ${escapeHtml(plan.date ?? "")} · <span class="status ${escapeHtml(plan.status)}">${escapeHtml(t.status[plan.status] ?? plan.status)}</span>`
        + ` · ${Object.keys(plan.review ?? {}).length} ${t.reviewed}${plan.mock ? ` · ${escapeHtml(plan.mock)}` : ""}</span></a></li>`
    const looseCards = loose.map(({ file, title }) => `<li><a class="card" href="${escapeHtml(file)}"><strong>${escapeHtml(title)}</strong>`
        + `<span class="meta">${escapeHtml(file)} · <span class="status">${t.unregistered}</span></span></a></li>`)
    // Unregistered mocks have no status yet: they count as active.
    const rows = Object.fromEntries(Object.entries(TABS).map(([tab, statuses]) => [tab, [
        ...registry.mocks.filter((mock) => statuses.includes(mock.status)).map(card),
        ...(registry.plans ?? []).filter((plan) => statuses.includes(plan.status)).map(planCard),
        ...(tab === "propostas" ? looseCards : []),
    ]]))
    const tabButtons = Object.keys(TABS).map((tab, at) => `<button type="button" role="tab" id="tab-${tab}" aria-controls="${tab}" aria-selected="${at === 0}">${t.tabs[tab]} <span class="count">${rows[tab].length}</span></button>`).join("\n")
    const tabSections = Object.keys(TABS).map((tab, at) => `<section id="${tab}" role="tabpanel" aria-labelledby="tab-${tab}" data-tab="${tab}"${at ? " hidden" : ""}>\n`
        + (rows[tab].length ? `<ul>\n${rows[tab].join("\n")}\n</ul>` : `<p class="meta">${tab === "propostas" && !registry.mocks.length ? t.none : t.emptyTab}</p>`) + "\n</section>").join("\n")
    const componentRows = components.map((entry) => `<tr><td><code>${escapeHtml(entry.name)}</code>${entry.unused ? ` <span class="status">${t.unused}</span>` : ""}${entry.project ? `<br><span class="meta">${escapeHtml(entry.project)}</span>` : ""}</td>`
        + `<td>${escapeHtml(entry.description ?? "")}</td><td>${(entry.usedBy ?? []).map((file) => `<a href="${escapeHtml(file.startsWith("components/") ? `_kit/${file}` : file)}">${escapeHtml(file)}</a>`).join(", ")}</td></tr>`)
    return `<!doctype html>
<html lang="${escapeHtml(registry.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title}</title>
<!-- Generated by atelier (atelier.mjs index); do not edit by hand. -->
<style>
body { margin: 0; background: #fff; color: #0f172a; font: 15px/1.5 ui-sans-serif, system-ui, sans-serif; color-scheme: light; }
main { max-width: 1100px; margin: 0 auto; padding: 32px 16px; }
h1 { margin: 0 0 24px; font-size: 24px; } h2 { margin: 32px 0 12px; font-size: 16px; text-transform: uppercase; letter-spacing: .05em; color: #64748b; }
ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
.card { display: flex; flex-direction: column; gap: 6px; padding: 12px; border: 1px solid #e2e8f0; border-radius: 12px; color: inherit; text-decoration: none; }
.card:hover { border-color: #94a3b8; } .card img { width: 100%; border-radius: 8px; border: 1px solid #e2e8f0; }
.meta { color: #64748b; font-size: 13px; } .status { padding: 1px 6px; border-radius: 999px; background: #f1f5f9; font-size: 12px; }
.status.aprovada { background: #dcfce7; } .status.implementada { background: #dbeafe; } .status.arquivada { background: #f1f5f9; color: #64748b; }
[role=tablist] { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 16px; padding: 4px; width: fit-content; max-width: 100%; border-radius: 10px; background: #f1f5f9; }
[role=tab] { border: 0; border-radius: 8px; padding: 6px 12px; background: none; color: #475569; font: inherit; font-size: 14px; cursor: pointer; }
[role=tab][aria-selected=true] { background: #fff; color: #0f172a; font-weight: 600; box-shadow: 0 1px 2px rgb(0 0 0 / .08); }
.count { margin-left: 4px; color: #64748b; font-size: 12px; font-weight: 400; }
table { width: 100%; border-collapse: collapse; font-size: 14px; } td { padding: 8px; border-top: 1px solid #e2e8f0; vertical-align: top; }
</style>
</head>
<body>
<main>
<h1>${t.title}</h1>
<h2>${t.mocks}</h2>
<div role="tablist" aria-label="${t.mocks}">
${tabButtons}
</div>
${tabSections}
<h2>${t.components}</h2>
${componentRows.length ? `<table>\n${componentRows.join("\n")}\n</table>` : `<p class="meta">${t.noComponents}</p>`}
</main>
<script>
// Tabs: the hash (#implementadas) opens a tab directly.
const tabs = [...document.querySelectorAll("[role=tab]")]
function show(id) {
    for (const tab of tabs) {
        const on = tab.getAttribute("aria-controls") === id
        tab.setAttribute("aria-selected", String(on))
        document.getElementById(tab.getAttribute("aria-controls")).hidden = !on
    }
}
for (const tab of tabs) tab.addEventListener("click", () => { show(tab.getAttribute("aria-controls")); history.replaceState(null, "", "#" + tab.getAttribute("aria-controls")) })
if (tabs.some((tab) => "#" + tab.getAttribute("aria-controls") === location.hash)) show(location.hash.slice(1))
</script>
</body>
</html>
`
}

/** What index would write, and what is wrong. Writes nothing. */
function analyse({ root, dir }) {
    const p = paths(root, dir)
    const problems = []
    const warnings = []
    const registry = readJson(p.mocks, { lang: "pt-PT", mocks: [] })
    const components = readJson(p.components, [])
    const head = headBlock({ root, dir })
    const writes = new Map()

    const seenMocks = new Set()
    for (const mock of registry.mocks) {
        if (seenMocks.has(mock.file)) problems.push(`duplicate mock: ${mock.file}`)
        seenMocks.add(mock.file)
        if (!STATUSES.includes(mock.status)) problems.push(`invalid status "${mock.status}" in ${mock.file}`)
    }
    const seenNames = new Set()
    for (const entry of components) {
        const key = entry.name.toLowerCase()
        if (seenNames.has(key)) problems.push(`duplicate component name: ${key}`)
        seenNames.add(key)
        if (!existsSync(join(p.kit, entry.file))) problems.push(`missing component file: ${entry.file}`)
    }
    const registeredComponents = new Set(components.map((entry) => entry.file))
    for (const file of listFiles(join(p.kit, "components"))) {
        const rel = `components/${relative(join(p.kit, "components"), file).replace(/\\/g, "/")}`
        if (rel.endsWith(".js") && !registeredComponents.has(rel)) warnings.push(`unregistered component file: ${rel}`)
    }
    const plans = registry.plans ?? []
    for (const plan of plans) seenMocks.add(plan.file)
    const htmlFiles = existsSync(p.base) ? readdirSync(p.base).filter((file) => file.endsWith(".html") && file !== "index.html").sort() : []
    const loose = []
    for (const file of htmlFiles) {
        if (seenMocks.has(file)) continue
        warnings.push(`unregistered mock: ${file}`)
        const title = readFileSync(join(p.base, file), "utf8").match(/<title>([^<]*)<\/title>/i)?.[1]?.replace(/ · Mock$/, "").trim()
        loose.push({ file, title: title || file })
    }

    const themeReport = themeProblems({ root, dir })
    problems.push(...themeReport.problems)
    warnings.push(...themeReport.warnings)
    const themeNames = new Set(readThemes({ root, dir }).themes.map((entry) => entry.name))

    const usedBy = new Map(components.map((entry) => [entry.name, []]))
    for (const mock of registry.mocks) {
        const path = join(p.base, mock.file)
        if (!existsSync(path)) {
            problems.push(`missing mock file: ${mock.file}`)
            continue
        }
        const html = readFileSync(path, "utf8")
        const body = html.slice(html.search(/<body/i))
        if (!INTERACTION.test(body)) problems.push(`no interaction in ${mock.file} (mocks must be interactive)`)
        const optionIds = [...new Set(Object.values(mock.options ?? {}).flat())]
        const unplaced = optionIds.filter((id) => !new RegExp(`\\{[^{}]*"?id"?\\s*:\\s*"${escapeRegExp(id)}"[^{}]*\\bwhere\\b`).test(html))
        if (unplaced.length) warnings.push(`option without where in ${mock.file}: ${unplaced.join(", ")} (say where it acts: "Page > Section")`)
        if (/<mock-state[\s>/]/i.test(body)) problems.push(`mock-state in ${mock.file}: removed, the simulated state is in the bar (Estado)`)
        const viewport = [...new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap((match) => match[1].match(VIEWPORT_BREAKPOINT) ?? []))]
        if (viewport.length) warnings.push(`viewport breakpoints in ${mock.file}: ${viewport.join(", ")} (use the frame's container variants, e.g. @md:)`)
        if (escapesFrame(body)) warnings.push(`popup outside the frame in ${mock.file}: fixed or teleport to body (keep it in the frame: absolute, or <teleport defer to="[data-mock-layer]">)`)
        // The <body> tag styles the page around the frame (always white), not the mock.
        warnings.push(...designWarnings(body.slice(body.indexOf(">") + 1), mock.file))
        for (const name of mock.themes ?? []) {
            if (name !== "*" && !themeNames.has(name)) problems.push(`unknown theme "${name}" in ${mock.file} (see _kit/themes.json)`)
        }
        const next = withHead(html, head)
        if (next !== html) writes.set(path, next)
        for (const name of usedComponents(html, components.map((entry) => entry.name))) usedBy.get(name).push(mock.file)
    }
    // Blueprints: their own checks, and the same head block as the mocks.
    const planReport = checkPlans({ root, dir })
    problems.push(...planReport.problems)
    warnings.push(...planReport.warnings)
    for (const plan of plans) {
        const path = join(p.base, plan.file)
        if (!existsSync(path)) continue
        const html = readFileSync(path, "utf8")
        const next = withHead(html, head)
        if (next !== html) writes.set(path, next)
    }
    // A component used inside another component counts as used, through that component.
    for (const entry of components) {
        const source = join(p.kit, entry.file)
        if (!existsSync(source)) continue
        const others = components.map((other) => other.name).filter((name) => name !== entry.name)
        const code = readFileSync(source, "utf8")
        if (escapesFrame(code)) warnings.push(`popup outside the frame in ${entry.file}: fixed or teleport to body (keep it in the frame: absolute, or <teleport defer to="[data-mock-layer]">)`)
        warnings.push(...designWarnings(code, entry.file))
        for (const name of usedComponents(code, others)) usedBy.get(name).push(entry.file)
    }
    // A mock component named like one of the project's (AppTable) stands for it: the brief of
    // the ui area points at that file instead of asking for a new component.
    const own = new Map(projectComponents(root, readProfile({ root, dir })).map((item) => [item.name, item.file]))
    const nextComponents = components.map((entry) => {
        const used = usedBy.get(entry.name) ?? []
        const { unused, project, ...rest } = entry
        const file = project && existsSync(join(root, project)) ? project : own.get(entry.name)
        if (project && !existsSync(join(root, project))) warnings.push(`component ${entry.name}: project file ${project} not found`)
        const linked = file ? { ...rest, project: file } : rest
        return used.length ? { ...linked, usedBy: used } : { ...linked, usedBy: [], unused: true }
    })
    for (const entry of nextComponents) if (entry.unused) warnings.push(`unused component: ${entry.name}`)
    if (JSON.stringify(nextComponents) !== JSON.stringify(components)) writes.set(p.components, JSON.stringify(nextComponents, null, 4) + "\n")
    const indexHtml = renderIndexHtml({ registry, components: nextComponents, shotsDir: p.shots, loose })
    if (!existsSync(p.index) || readFileSync(p.index, "utf8") !== indexHtml) writes.set(p.index, indexHtml)
    return { problems, warnings, writes, registry, indexHtml }
}

/** The index page as it is now (every mock in the folder), without writing anything. Served at /. */
export function renderIndex({ root, dir }) {
    return analyse({ root, dir }).indexHtml
}

/** Regenerates index.html, every mock's head block and the components' usedBy. */
export function buildIndex({ root, dir }) {
    const { problems, warnings, writes } = analyse({ root, dir })
    for (const [path, text] of writes) writeFileSync(path, text)
    return { problems, warnings, written: [...writes.keys()] }
}

/** Like index, without writing. ok is false when there are problems or anything to regenerate.
 * strict turns every warning into a problem. */
export function checkKit({ root, dir, strict = false }) {
    const { problems, warnings, writes } = analyse({ root, dir })
    const all = [...problems, ...(strict ? warnings : [])]
    for (const path of writes.keys()) {
        const name = relative(join(root, dir), path).replace(/\\/g, "/")
        if (name.endsWith(".html") && name !== "index.html") all.push(`outdated head block in ${name} (run index)`)
        else all.push(`outdated ${name} (run index)`)
    }
    return { ok: all.length === 0, problems: all, warnings: strict ? [] : warnings }
}

export function mockEntry({ root, dir, slug }) {
    const registry = readJson(paths(root, dir).mocks, { lang: "pt-PT", mocks: [] })
    const mock = registry.mocks.find((entry) => entry.file === `${slug}.html`)
    if (!mock) throw new Error(`Mock ${slug}.html not found in mocks.json`)
    return mock
}

/** Components a registered mock uses. */
export function used({ root, dir, slug }) {
    const p = paths(root, dir)
    const mock = mockEntry({ root, dir, slug })
    const names = readJson(p.components, []).map((entry) => entry.name)
    return usedComponents(readFileSync(join(p.base, mock.file), "utf8"), names)
}

/** The themes a registered mock offers, "*" expanded. Empty: only the project's theme. */
function mockThemes({ root, dir }, mock) {
    const themes = mock.themes ?? []
    return themes.includes("*") ? readThemes({ root, dir }).themes.map((entry) => entry.name) : themes
}

/** The variant, options and theme to implement: the one recorded (from the mock bar or from the chat),
 * or, when nothing was recorded, the first variant with all its options and the first theme. */
export function getChoice({ root, dir, slug }) {
    const mock = mockEntry({ root, dir, slug })
    const themes = mockThemes({ root, dir }, mock)
    const theme = (choice) => (themes.length ? { theme: choice?.theme ?? themes[0], mode: choice?.mode ?? "light", ...(Object.keys(choice?.picks ?? {}).length ? { picks: { ...choice.picks } } : {}) } : {})
    if (mock.choice) return { variant: mock.choice.variant, options: [...mock.choice.options], ...theme(mock.choice), source: mock.choice.source ?? "mock" }
    const variant = (mock.variants ?? ["A"])[0]
    return { variant, options: [...(mock.options?.[variant] ?? [])], ...theme(null), source: "default" }
}

/** Records the chosen variant, options, theme and aspect picks over it (picks: { style: "style:x",
 * colors: "palette:y" }, one of each). source: "mock" (the bar) or "chat" (the user said it). */
export function setChoice({ root, dir, slug, variant, options = [], theme, mode, picks = {}, source = "mock" }) {
    const p = paths(root, dir)
    const registry = readJson(p.mocks, { lang: "pt-PT", mocks: [] })
    const mock = registry.mocks.find((entry) => entry.file === `${slug}.html`)
    if (!mock) throw new Error(`Mock ${slug}.html not found in mocks.json`)
    const variants = mock.variants ?? ["A"]
    if (!variants.includes(variant)) throw new Error(`Unknown variant "${variant}": use ${variants.join(", ")}`)
    const known = mock.options?.[variant]
    for (const option of options) {
        if (known && !known.includes(option)) throw new Error(`Unknown option "${option}" for variant ${variant}: use ${known.join(", ") || "none"}`)
    }
    const themes = mockThemes({ root, dir }, mock)
    if (theme !== undefined && theme !== null && !themes.includes(theme)) throw new Error(`Unknown theme "${theme}" for ${mock.file}: use ${themes.join(", ") || "none (add themes to the mock)"}`)
    if (mode !== undefined && mode !== null && !["light", "dark"].includes(mode)) throw new Error(`Invalid mode "${mode}": use light or dark`)
    if (picks === null || typeof picks !== "object" || Array.isArray(picks)) throw new Error("Invalid picks")
    const chosen = {}
    for (const [key, id] of Object.entries(picks)) {
        if (!ASPECT_KEYS.includes(key)) throw new Error(`Unknown aspect "${key}": use ${ASPECT_KEYS.join(", ")}`)
        if (id === null || id === undefined || id === "") continue
        if (typeof id !== "string" || !PICK_ID.test(id)) throw new Error(`Invalid ${key} pick "${id}": use theme:<name>, style:<id>, preset:<id> or palette:<id>`)
        chosen[key] = id
    }
    const themePart = theme ? { theme, mode: mode ?? "light", ...(Object.keys(chosen).length ? { picks: chosen } : {}) } : {}
    mock.choice = source === "mock" ? { variant, options: [...options], ...themePart } : { variant, options: [...options], ...themePart, source }
    writeJson(p.mocks, registry)
    return getChoice({ root, dir, slug })
}

export function setStatus({ root, dir, slug, status }) {
    if (!STATUSES.includes(status)) throw new Error(`Invalid status "${status}": use ${STATUSES.join(", ")}`)
    const p = paths(root, dir)
    const registry = readJson(p.mocks, { lang: "pt-PT", mocks: [] })
    const mock = registry.mocks.find((entry) => entry.file === `${slug}.html`)
    if (!mock) throw new Error(`Mock ${slug}.html not found in mocks.json`)
    mock.status = status
    writeJson(p.mocks, registry)
    buildIndex({ root, dir })
    return mock
}
