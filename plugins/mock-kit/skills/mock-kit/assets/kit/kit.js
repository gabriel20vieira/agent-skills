// mock-kit runtime: createMock() mounts a mock page with the shell and the project's components.
// Versions of Vue, Tailwind and Lucide live in versions.json and reach the page through the
// head block that `mock-kit.mjs index` writes into every mock.
import { createApp, inject, reactive, watch } from "vue"
import { addFontLink, ASPECT_KEYS, ASPECTS, loadAspects, lookName, PICK_ID } from "./aspects.js"
import { applyChoice, chosenOptions, initialEnabled, normaliseOptions } from "./options.js"
import shell from "./shell/index.js"

export const STRINGS = {
    "pt-PT": {
        mock: "MOCK",
        desktop: "Computador",
        tablet: "Tablet",
        mobile: "Telemóvel",
        reset: "Repor",
        variant: "Variante",
        options: "Opções",
        close: "Fechar",
        cancel: "Cancelar",
        confirm: "Confirmar",
        state: "Estado simulado",
        stateShort: "Estado",
        search: "Pesquisar",
        matches: "resultados",
        noMatches: "Sem resultados.",
        expandAll: "Expandir tudo",
        collapseAll: "Encolher tudo",
        keys: "chaves",
        items: "itens",
        clock: "Hora simulada",
        where: "Onde",
        whereTitle: "Onde atuam as opções da variante",
        whereHere: "neste ecrã",
        whereGo: "Ir",
        whereNone: "Local não indicado",
        whereWent: "Opção",
        theme: "Tema",
        light: "Claro",
        dark: "Escuro",
        motion: "Movimento",
        motionNormal: "Normal",
        motionReduced: "Reduzido",
        tune: "Afinar",
        reduceMotion: "Reduzir movimento",
        aspects: { theme: "Tema", style: "Características", colors: "Cores" },
        aspectBar: "O que experimentar",
        fromTheme: "Do tema",
        prev: "Anterior",
        next: "Seguinte",
        clearPick: "Voltar ao do tema",
        groups: { all: "Todos", themes: "Do projeto", presets: "Presets", palettes: "Paletas", kit: "Do kit" },
        saveLook: "Guardar como tema",
        fails: "pares abaixo de AA",
        loading: "A carregar…",
    },
    "en-US": {
        mock: "MOCK",
        desktop: "Desktop",
        tablet: "Tablet",
        mobile: "Mobile",
        reset: "Reset",
        variant: "Variant",
        options: "Options",
        close: "Close",
        cancel: "Cancel",
        confirm: "Confirm",
        state: "Simulated state",
        stateShort: "State",
        search: "Search",
        matches: "matches",
        noMatches: "No matches.",
        expandAll: "Expand all",
        collapseAll: "Collapse all",
        keys: "keys",
        items: "items",
        clock: "Simulated time",
        where: "Where",
        whereTitle: "Where the options act in variant",
        whereHere: "on this screen",
        whereGo: "Go",
        whereNone: "No place given",
        whereWent: "Option",
        theme: "Theme",
        light: "Light",
        dark: "Dark",
        motion: "Motion",
        motionNormal: "Normal",
        motionReduced: "Reduced",
        tune: "Tune",
        reduceMotion: "Reduce motion",
        aspects: { theme: "Theme", style: "Characteristics", colors: "Colours" },
        aspectBar: "What to try",
        fromTheme: "Theme's own",
        prev: "Previous",
        next: "Next",
        clearPick: "Back to the theme's",
        groups: { all: "All", themes: "Project", presets: "Presets", palettes: "Palettes", kit: "Kit" },
        saveLook: "Save as theme",
        fails: "pairs below AA",
        loading: "Loading…",
    },
}

const MOCK = Symbol("mock")

export const DEVICES = ["desktop", "tablet", "mobile"]
export const DEFAULT_LAYOUT = { nav: "side", density: "normal", content: "wide", align: "start" }

/** The themes the head block lists (_kit/themes.json): [{ name, label, dark, layout, fonts, swatch }]. */
function registeredThemes() {
    try {
        return JSON.parse(document.getElementById("mock-kit-themes")?.textContent || "[]")
    } catch {
        return []
    }
}

/** Opens on the recorded choice (mocks.json) and records each change through the mock-kit server.
 * Skipped for screenshots, for URLs that force a variant, options or theme, and outside http(s). */
function rememberChoice(mock, params) {
    if (mock.shot || !location.protocol.startsWith("http") || !mock.file.endsWith(".html")) return
    const forced = params.has("variant") || params.has("options") || params.has("theme") || ASPECT_KEYS.some((key) => params.has(key))
    const record = () => {
        let timer = null
        watch(() => [mock.variant, ...mock.chosenOptions(), mock.theme, mock.mode, JSON.stringify(mock.picks)].join("|"), () => {
            clearTimeout(timer)
            timer = setTimeout(() => {
                const theme = mock.themesOn ? { theme: mock.theme, mode: mock.mode, picks: mock.chosenPicks() } : {}
                const body = JSON.stringify({ file: mock.file, variant: mock.variant, options: mock.chosenOptions(), ...theme })
                fetch("./_kit/choice", { method: "POST", headers: { "content-type": "application/json" }, body }).catch(() => {})
            }, 300)
        })
    }
    if (forced) return record()
    fetch("./mocks.json", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((registry) => {
            const choice = registry?.mocks?.find((entry) => entry.file === mock.file)?.choice
            if (choice && mock.variants.includes(choice.variant)) {
                mock.variant = choice.variant
                applyChoice(mock.enabled, mock.optionsOf, choice)
            }
            if (choice?.theme && mock.themeList.some((entry) => entry.name === choice.theme)) {
                mock.theme = choice.theme
                mock.mode = choice.mode === "dark" && mock.activeTheme()?.dark ? "dark" : "light"
                if (!choice.picks) mock.setLook(`theme:${choice.theme}`)
            }
            // The aspect lists may still be loading: the load drops unknown picks and dark mode if
            // neither the theme nor the colours have one.
            if (choice?.picks && mock.themesOn) {
                for (const key of ASPECT_KEYS) if (PICK_ID.test(choice.picks[key] ?? "")) mock.setPick(key, choice.picks[key])
                if (choice.mode === "dark") mock.wantDark()
            }
        })
        .catch(() => {})
        .finally(record)
}

/** The mock context: variant, options, device, simulated state, toasts and texts. */
export function useMock() {
    return inject(MOCK)
}

/**
 * Mounts the mock on #app.
 * - variants: ["A", "B"]; the first is active unless ?variant= says otherwise.
 * - options: { A: ["X", { id: "Y", where: "Orders > Detail > Payment", go: (state) => { state.page = "detail" } }],
 *   B: [{ id: "Y", default: false, where: "Orders > List" }] }: independent on/off choices per
 *   variant, each variant with its own state, shown next to the selected variant in MockBar; use
 *   option("X") or <mock-option name="X">. where says where the option acts (the bar's "Where"
 *   panel lists it); go takes the mock there. ?options=X,Y turns exactly those on (screenshots).
 * - state: () => ({ ... }); available as `state` in templates, restored by "Reset".
 * - components: the project's components used by this mock.
 * - clock: "09:00" to start the simulated clock shown in MockBar.
 * - themes: ["atual", "oceano"] (names from _kit/themes.json) or ["*"] for all: themes to compare over
 *   every variant, with light/dark, reduced motion and the theme panel ("Tune") in MockBar.
 *   ?theme=oceano&mode=dark&motion=reduced open on those. Without themes the frame uses "atual".
 *   mock.layout ({ nav, density, content, align }) is the active theme's layout, for the mock to follow.
 *   A theme is the pair of characteristics (fonts, corners, shadows, motion, layout) and colours:
 *   the bar picks one of each (‹ › or the list), or a whole theme (a project theme or a preset) to
 *   set both. ?style=style:editorial&colors=palette:x open on that pair.
 * The variant and options shown are the mock's choice: served by `mock-kit.mjs serve`, the page
 * opens on the recorded choice and records every change in mocks.json (`mock-kit.mjs choice`).
 * - anything else (data, computed, methods, setup) goes to the root component.
 */
export function createMock(config = {}) {
    const { variants = ["A"], options = {}, themes = [], state: initial = () => ({}), components = {}, clock = null, setup, ...root } = config
    const params = new URLSearchParams(location.search)
    const lang = document.documentElement.lang in STRINGS ? document.documentElement.lang : "pt-PT"
    const known = registeredThemes()
    const themeList = themes.includes("*") ? known : themes.map((name) => known.find((entry) => entry.name === name)).filter(Boolean)
    const fallbackTheme = known.find((entry) => entry.name === "atual") ?? known[0] ?? null
    const firstTheme = themeList.find((entry) => entry.name === params.get("theme")) ?? themeList[0] ?? fallbackTheme
    const mock = reactive({
        themesOn: themeList.length > 0,
        themeList: themeList.length ? themeList : fallbackTheme ? [fallbackTheme] : [],
        theme: firstTheme?.name ?? null,
        mode: params.get("mode") === "dark" && (firstTheme?.dark || params.has("colors")) ? "dark" : "light",
        motion: params.get("motion") === "reduced" ? "reduced" : "normal",
        layout: { ...DEFAULT_LAYOUT, ...(firstTheme?.layout ?? {}) },
        // Unsaved edits from the theme panel, per theme: { light: {}, dark: {}, fonts: [] }.
        drafts: {},
        replay: 0,
        // The theme shown is the pair of characteristics (style) and colours: one pick each, by id
        // ("theme:x", "preset:x", "style:x", "palette:x"). It starts on the first theme's own parts.
        picks: Object.fromEntries(ASPECT_KEYS.map((key) => [key, PICK_ID.test(params.get(key) ?? "") ? params.get(key) : firstTheme ? `theme:${firstTheme.name}` : null])),
        // What can be picked: style and colors items, and the themes (pairs) for "Theme".
        lists: { ...Object.fromEntries(ASPECT_KEYS.map((key) => [key, []])), theme: [] },
        listsReady: false,
        // The list open in the bar's panel: "style", "colors" or "theme".
        aspect: "style",
        variants,
        variant: variants.includes(params.get("variant")) ? params.get("variant") : variants[0],
        device: DEVICES.includes(params.get("device")) ? params.get("device") : "desktop",
        shot: params.has("shot"),
        clock,
        file: decodeURIComponent(location.pathname.split("/").pop() || ""),
        panel: null,
        here: {},
        state: initial(),
        toasts: [],
        t: STRINGS[lang],
        lang,
    })
    mock.optionsOf = Object.fromEntries(variants.map((name) => [name, normaliseOptions(options[name])]))
    const forced = params.has("options") ? new Set(params.get("options").split(",").filter(Boolean)) : null
    mock.enabled = initialEnabled(mock.optionsOf, forced)
    /** Whether an option is on for the active variant. */
    mock.option = (id) => Boolean(mock.enabled[mock.variant]?.[id])
    /** Turns an option of the active variant on or off. */
    mock.toggleOption = (id) => {
        if (id in (mock.enabled[mock.variant] ?? {})) mock.enabled[mock.variant][id] = !mock.enabled[mock.variant][id]
    }
    /** The options on for the active variant, in their declared order. */
    mock.chosenOptions = () => chosenOptions(mock.optionsOf, mock.enabled, mock.variant)
    /** Takes the mock to where an option acts (its go), and says so. */
    mock.goTo = (option) => {
        option.go?.(mock.state, mock)
        mock.panel = null
        mock.toast(`${mock.t.whereWent} ${option.label}: ${option.where.join(" › ")}`)
    }
    /** The registry entry of the theme shown. */
    mock.activeTheme = () => mock.themeList.find((entry) => entry.name === mock.theme) ?? null
    /** The item picked for an aspect, or null for the theme's own. */
    mock.pickOf = (key) => (mock.picks[key] ? mock.lists[key].find((entry) => entry.id === mock.picks[key]) ?? null : null)
    /** The aspects picked over the theme: { colors: "preset:x", ... } (only the ones set). */
    mock.chosenPicks = () => Object.fromEntries(Object.entries(mock.picks).filter(([, id]) => id))
    /** Whether dark mode is available: the theme or the picked colours have one. */
    mock.hasDark = () => Boolean(mock.pickOf("colors") ? mock.pickOf("colors").dark : mock.activeTheme()?.dark)
    /** The name of the theme shown: a theme's label when both parts are its own, else "A + B". */
    mock.lookName = () => lookName(mock.pickOf("style"), mock.pickOf("colors")) || mock.activeTheme()?.label || ""
    /** Whether the pair shown is exactly a project theme (its own characteristics and colours). */
    mock.isProjectTheme = () => mock.picks.style === `theme:${mock.theme}` && mock.picks.colors === `theme:${mock.theme}`
    const themeLayout = () => ({ ...DEFAULT_LAYOUT, ...(mock.activeTheme()?.layout ?? {}) })
    /** Shows a theme: its layout comes with it (unless a layout is picked), dark only if available. */
    mock.setTheme = (name) => mock.setLook(`theme:${name}`)
    /** Shows a theme (a pair from lists.theme: a project theme or a preset): both of its parts. A
     * project theme also becomes the base the panel's edits and "Save" go to. */
    mock.setLook = (id) => {
        if (id.startsWith("theme:") && mock.themeList.some((entry) => entry.name === id.slice(6))) mock.theme = id.slice(6)
        const look = mock.lists.theme.find((entry) => entry.id === id)
        mock.setPick("style", look?.style ?? id)
        mock.setPick("colors", look?.colors ?? id)
    }
    /** Picks an item for an aspect (null: back to the theme's own). */
    mock.setPick = (key, id) => {
        mock.picks[key] = id || `theme:${mock.theme}`
        const item = mock.pickOf(key)
        if (key === "style") {
            mock.layout = item?.layout ? { ...item.layout } : themeLayout()
            for (const url of item?.fonts ?? []) addFontLink(url)
        }
        if (mock.listsReady && !mock.hasDark()) mock.mode = "light"
    }
    /** Steps through an aspect's items (step 1 or -1), the theme's own included. */
    mock.cyclePick = (key, step, list = mock.lists[key]) => {
        const ids = list.map((entry) => entry.id)
        if (!ids.length) return
        const at = ids.indexOf(key === "theme" ? (mock.picks.style === mock.picks.colors ? mock.picks.style : null) : mock.picks[key])
        const next = ids[(at + step + ids.length) % ids.length]
        if (key === "theme") mock.setLook(next)
        else mock.setPick(key, next)
    }
    // The theme panel's unsaved edits, applied live: after the theme files, so they win.
    const live = document.createElement("style")
    live.id = "mock-kit-live"
    document.body.appendChild(live)
    const block = (selector, tokens) => `${selector} {\n${Object.entries(tokens ?? {}).map(([key, value]) => `  --${key}: ${value};`).join("\n")}\n}`
    // Strength: theme file ([data-mock-theme], one attribute) < aspect picks (two attributes) < panel
    // drafts (:not(#id) adds an id's weight), so the panel's edits always show over the picks.
    watch(() => [JSON.stringify(mock.drafts), JSON.stringify(mock.picks), mock.listsReady], () => {
        const picks = ASPECTS.map(({ key }) => mock.pickOf(key)).filter(Boolean)
        const light = Object.assign({}, ...picks.map((item) => item.light))
        const dark = Object.assign({}, ...picks.map((item) => item.dark ?? {}))
        const over = picks.length ? [block("[data-mock-frame][data-mock-frame]", light), block("[data-mock-frame][data-mock-frame].dark", dark)] : []
        live.textContent = [...over, ...Object.entries(mock.drafts).map(([name, draft]) => [
            block(`[data-mock-theme="${name}"]:not(#mock-kit-none)`, draft.light),
            block(`[data-mock-theme="${name}"].dark:not(#mock-kit-none)`, draft.dark),
        ].join("\n"))].join("\n")
    })
    if (mock.themesOn) {
        loadAspects(registeredThemes(), lang).catch((error) => {
            console.error(error)
            return {}
        }).then((lists) => {
            for (const key of [...ASPECT_KEYS, "theme"]) mock.lists[key] = lists[key] ?? []
            mock.listsReady = true
            for (const key of ASPECT_KEYS) mock.setPick(key, mock.pickOf(key) ? mock.picks[key] : null)
            mock.mode = params.get("mode") === "dark" || wantDark ? (mock.hasDark() ? "dark" : "light") : mock.mode
            if (!mock.hasDark()) mock.mode = "light"
        })
    }
    let wantDark = false
    mock.wantDark = () => { wantDark = true }
    rememberChoice(mock, params)
    let nextToast = 1
    mock.toast = (message, tone = "info") => {
        const id = nextToast++
        mock.toasts.push({ id, message, tone })
        setTimeout(() => {
            const at = mock.toasts.findIndex((toast) => toast.id === id)
            if (at >= 0) mock.toasts.splice(at, 1)
        }, 3000)
    }
    mock.reset = () => {
        const fresh = initial()
        for (const key of Object.keys(mock.state)) delete mock.state[key]
        Object.assign(mock.state, fresh)
        mock.toasts.splice(0)
        mock.clock = clock
    }
    const app = createApp({
        ...root,
        setup(props, context) {
            const extra = setup ? setup(props, context) ?? {} : {}
            return { mock, state: mock.state, toast: mock.toast, option: mock.option, ...extra }
        },
    })
    app.provide(MOCK, mock)
    for (const [name, component] of Object.entries({ ...shell, ...components })) app.component(name, component)
    app.config.errorHandler = (error) => {
        console.error(error)
        mock.toast(String(error?.message ?? error), "error")
    }
    app.mount("#app")
    return app
}
