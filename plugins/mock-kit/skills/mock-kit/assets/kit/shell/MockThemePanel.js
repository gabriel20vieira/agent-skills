// MockThemePanel: "Tune" in MockBar. Edits the active theme live (colours in OKLCH with contrast,
// typography, shape, motion, layout) and saves it through the mock-kit server
// (POST /_kit/theme), or as a new theme. Edits are drafts in mock.drafts until saved; kit.js
// applies them on top of the theme files, so the frame changes as you move a slider.
import { computed, defineComponent, reactive, ref } from "vue"
import { contrast, contrastLevel, CONTRAST_PAIRS, formatOklch, googleFontsUrl, themeFromBrand, toGamut, toOklch } from "../color.js"
import { addFontLink, ASPECT_KEYS, themeParts } from "../aspects.js"
import { useMock } from "../kit.js"

const TEXT = {
    "pt-PT": {
        title: "Afinar tema",
        tabs: { colors: "Cores", type: "Tipografia", shape: "Forma", motion: "Movimento", layout: "Layout" },
        mode: "A editar o modo",
        brand: "Gerar a partir da cor da marca",
        generate: "Gerar",
        contrast: "Contraste",
        groups: { surfaces: "Superfícies", brand: "Marca", status: "Estado", charts: "Gráficos" },
        pair: "Par de fontes",
        pairNone: "Escolher par…",
        heading: "Títulos",
        body: "Texto",
        mono: "Mono",
        size: "Tamanho base",
        ratio: "Escala",
        tracking: "Espaçamento entre letras",
        radius: "Cantos",
        spacing: "Espaçamento base",
        shadows: "Sombras",
        shadowNames: { none: "Nenhuma", soft: "Suaves", strong: "Marcadas" },
        profile: "Perfil",
        durations: "Durações (ms)",
        easeOut: "Curva de entrada",
        easeIn: "Curva de saída",
        replay: "Repetir animações",
        nav: "Navegação",
        navs: { side: "Lateral", top: "Topo" },
        density: "Densidade",
        densities: { compact: "Compacta", normal: "Normal", comfortable: "Confortável" },
        content: "Largura do conteúdo",
        contents: { narrow: "Estreita", wide: "Larga", full: "Total" },
        align: "Alinhamento",
        aligns: { start: "Início", center: "Centro" },
        noData: "Os dados só carregam com o servidor do mock-kit (mock-kit.mjs serve).",
        save: "Guardar",
        saveAs: "Guardar como…",
        newName: "nome-do-tema",
        reset: "Repor",
        saved: "Tema guardado",
        savedAs: "Tema criado",
        saveFailed: "Não foi possível guardar",
        unsaved: "alterações por guardar",
        badName: "Nome: letras minúsculas, números e hífenes",
    },
    "en-US": {
        title: "Tune theme",
        tabs: { colors: "Colours", type: "Type", shape: "Shape", motion: "Motion", layout: "Layout" },
        mode: "Editing mode",
        brand: "Generate from the brand colour",
        generate: "Generate",
        contrast: "Contrast",
        groups: { surfaces: "Surfaces", brand: "Brand", status: "Status", charts: "Charts" },
        pair: "Font pair",
        pairNone: "Choose a pair…",
        heading: "Headings",
        body: "Body",
        mono: "Mono",
        size: "Base size",
        ratio: "Scale",
        tracking: "Letter spacing",
        radius: "Corners",
        spacing: "Base spacing",
        shadows: "Shadows",
        shadowNames: { none: "None", soft: "Soft", strong: "Strong" },
        profile: "Profile",
        durations: "Durations (ms)",
        easeOut: "Entrance curve",
        easeIn: "Exit curve",
        replay: "Replay animations",
        nav: "Navigation",
        navs: { side: "Side", top: "Top" },
        density: "Density",
        densities: { compact: "Compact", normal: "Normal", comfortable: "Comfortable" },
        content: "Content width",
        contents: { narrow: "Narrow", wide: "Wide", full: "Full" },
        align: "Alignment",
        aligns: { start: "Start", center: "Centre" },
        noData: "Data loads only with the mock-kit server (mock-kit.mjs serve).",
        save: "Save",
        saveAs: "Save as…",
        newName: "theme-name",
        reset: "Reset",
        saved: "Theme saved",
        savedAs: "Theme created",
        saveFailed: "Could not save",
        unsaved: "unsaved changes",
        badName: "Name: lowercase letters, digits and dashes",
    },
}

const GROUPS = {
    surfaces: ["background", "foreground", "card", "card-foreground", "popover", "popover-foreground", "muted", "muted-foreground", "border", "input", "ring"],
    brand: ["primary", "primary-foreground", "secondary", "secondary-foreground", "accent", "accent-foreground"],
    status: ["destructive", "destructive-foreground", "success", "warning"],
    charts: ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"],
}
const SHADOWS = {
    none: { "shadow-sm": "none", "shadow-md": "none", "shadow-lg": "none" },
    soft: { "shadow-sm": "0 1px 2px 0 rgb(0 0 0 / 0.05)", "shadow-md": "0 4px 12px -2px rgb(0 0 0 / 0.08), 0 2px 4px -2px rgb(0 0 0 / 0.05)", "shadow-lg": "0 12px 32px -8px rgb(0 0 0 / 0.14), 0 4px 8px -4px rgb(0 0 0 / 0.06)" },
    strong: { "shadow-sm": "0 1px 3px 0 rgb(0 0 0 / 0.12)", "shadow-md": "0 8px 20px -4px rgb(0 0 0 / 0.18), 0 3px 6px -3px rgb(0 0 0 / 0.12)", "shadow-lg": "0 24px 48px -12px rgb(0 0 0 / 0.28), 0 8px 16px -8px rgb(0 0 0 / 0.14)" },
}
const DENSITY_SPACING = { compact: "0.22rem", normal: "0.25rem", comfortable: "0.28rem" }
const TEXT_STEPS = { "text-xs": -2, "text-sm": -1, "text-base": 0, "text-lg": 1, "text-xl": 2, "text-2xl": 3, "text-3xl": 4, "text-4xl": 5 }
const DURATIONS = ["motion-fast", "motion-normal", "motion-slow", "motion-overlay"]
const NAME = /^[a-z0-9][a-z0-9-]*$/

const cache = {}
async function loadData(kind) {
    if (!cache[kind]) cache[kind] = fetch(`./_kit/data/${kind}.json`).then((res) => (res.ok ? res.json() : null)).catch(() => null)
    return cache[kind]
}

const quote = (family) => (/[\s\d]/.test(family) ? `"${family}"` : family)

export default defineComponent({
    name: "MockThemePanel",
    setup() {
        const mock = useMock()
        const t = TEXT[mock.lang] ?? TEXT["pt-PT"]
        const tab = ref("colors")
        const open = ref(null)
        const brand = ref("")
        const saveName = ref("")
        const savingAs = ref(false)
        const data = reactive({ fonts: null, motion: null, failed: false })
        const typeScale = reactive({ base: 16, ratio: 1.2 })
        // Re-read the frame's values after each edit, mode or theme change.
        const tick = ref(0)
        for (const kind of ["fonts", "motion"]) {
            loadData(kind).then((value) => {
                data[kind] = value
                if (!value) data.failed = true
            })
        }

        const draft = () => {
            if (!mock.drafts[mock.theme]) mock.drafts[mock.theme] = { light: {}, dark: {}, fonts: null }
            return mock.drafts[mock.theme]
        }
        const frame = () => document.querySelector("[data-mock-frame]")
        /** The token's current value on the frame (draft, theme file or base). */
        const value = (token) => {
            void tick.value
            void JSON.stringify(mock.drafts)
            void mock.mode
            void mock.theme
            const el = frame()
            return el ? getComputedStyle(el).getPropertyValue(`--${token}`).trim() : ""
        }
        const set = (token, next, mode = mock.mode) => {
            draft()[mode === "dark" ? "dark" : "light"][token] = next
            tick.value += 1
        }
        /** Non-colour tokens live in the light block (dark only overrides colours). */
        const setShared = (token, next) => set(token, next, "light")
        const setMany = (tokens, mode) => {
            for (const [token, next] of Object.entries(tokens)) set(token, next, mode)
        }
        const dirty = computed(() => {
            const entry = mock.drafts[mock.theme]
            return Boolean(!mock.isProjectTheme() || entry && (Object.keys(entry.light).length || Object.keys(entry.dark).length || entry.fonts || entry.layout))
        })

        const lch = (token) => toOklch(value(token)) ?? { l: 0.5, c: 0, h: 0 }
        /** The token as a colour the panel (outside the frame) can paint. */
        const swatch = (token) => {
            const parsed = toOklch(value(token))
            return parsed ? formatOklch(parsed) : "transparent"
        }
        const setChannel = (token, channel, raw) => {
            const current = lch(token)
            set(token, formatOklch(toGamut({ ...current, [channel]: Number(raw) })))
        }
        const pairs = computed(() => CONTRAST_PAIRS.map(([fg, bg]) => {
            const ratio = contrast(value(fg), value(bg))
            return { fg, bg, ratio: ratio === null ? "?" : ratio.toFixed(2), level: contrastLevel(ratio) }
        }))
        const generate = () => {
            try {
                const made = themeFromBrand(brand.value)
                setMany(made.light, "light")
                if (mock.activeTheme()?.dark) setMany(made.dark, "dark")
            } catch (error) {
                mock.toast(String(error.message), "error")
            }
        }

        const choosePair = (id) => {
            const pair = data.fonts?.fonts?.find((item) => item.id === id)
            if (!pair) return
            const serif = (name, category) => (/serif/i.test(category ?? "") && !/sans/i.test((category ?? "").split("+")[0]) ? "serif" : "sans-serif")
            setShared("font-heading", `${quote(pair.heading)}, ${serif(pair.heading, pair.category)}`)
            setShared("font-sans", `${quote(pair.body)}, sans-serif`)
            addFontLink(pair.url)
            draft().fonts = [pair.url]
        }
        const setFamily = (token, text) => {
            setShared(token, text)
            const url = googleFontsUrl([value("font-sans"), value("font-heading"), value("font-mono")])
            if (url) {
                addFontLink(url)
                draft().fonts = [url]
            }
        }
        const applyScale = () => {
            for (const [token, step] of Object.entries(TEXT_STEPS)) setShared(token, `${(typeScale.base * typeScale.ratio ** step / 16).toFixed(3)}rem`)
        }
        const remValue = (token, fallback) => parseFloat(value(token)) || fallback
        const msValue = (token) => parseFloat(value(token)) || 0
        const setShadows = (kind) => {
            for (const [token, next] of Object.entries(SHADOWS[kind])) setShared(token, next)
        }
        const applyProfile = (profile) => {
            for (const [token, next] of Object.entries(profile.tokens)) setShared(token, next)
            mock.replay += 1
        }
        const setLayout = (key, next) => {
            mock.layout[key] = next
            draft().layout = true
            if (key === "density") setShared("spacing", DENSITY_SPACING[next])
        }

        const reset = () => {
            delete mock.drafts[mock.theme]
            mock.setTheme(mock.theme)
            tick.value += 1
        }
        /** Reloads a theme's stylesheet after the server rewrote it. */
        const refreshTheme = (name) => {
            const link = document.querySelector(`link[href*="_kit/themes/${name}.css"]`)
            if (link) link.href = `./_kit/themes/${name}.css?v=${Date.now()}`
            else {
                const added = document.createElement("link")
                added.rel = "stylesheet"
                added.href = `./_kit/themes/${name}.css?v=${Date.now()}`
                // The live style (unsaved edits) sits in <body>, after every head link, so it still wins.
                document.head.appendChild(added)
            }
        }
        const save = async (asNew) => {
            const name = mock.theme
            if (asNew && !NAME.test(saveName.value)) return mock.toast(t.badName, "error")
            const entry = mock.drafts[name] ?? { light: {}, dark: {} }
            // The aspects picked in the bar are saved into the theme, under the panel's edits.
            const picks = ASPECT_KEYS.map((key) => mock.pickOf(key)).filter(Boolean)
            const light = Object.assign({}, ...picks.map((item) => item.light), entry.light)
            const dark = Object.assign({}, ...picks.map((item) => item.dark ?? {}), entry.dark)
            const fonts = entry.fonts ?? mock.pickOf("style")?.fonts
            const body = { name, light, dark, layout: { ...mock.layout }, ...(fonts?.length ? { fonts } : {}), ...(asNew ? { saveAs: saveName.value } : {}) }
            try {
                const res = await fetch("./_kit/theme", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
                if (!res.ok) throw new Error(await res.text())
                const saved = await res.json()
                refreshTheme(saved.name)
                const known = mock.themeList.find((item) => item.name === saved.name)
                if (known) Object.assign(known, saved)
                else mock.themeList.push(saved)
                // The saved theme's two parts join the lists (or replace its old ones), and the bar shows it.
                const css = await fetch(`./_kit/themes/${saved.name}.css?v=${Date.now()}`).then((res) => res.text())
                const parts = themeParts(saved, css, mock.lang)
                for (const key of ["style", "colors", "theme"]) {
                    const at = mock.lists[key].findIndex((item) => item.id === parts[key].id)
                    if (at >= 0) mock.lists[key].splice(at, 1, parts[key])
                    else mock.lists[key].unshift(parts[key])
                }
                // The file now holds the edits: drop the draft once the new stylesheet has loaded.
                setTimeout(() => {
                    delete mock.drafts[name]
                    mock.setLook(`theme:${saved.name}`)
                    tick.value += 1
                }, 400)
                savingAs.value = false
                saveName.value = ""
                mock.toast(asNew ? `${t.savedAs}: ${saved.label}` : t.saved, "success")
            } catch (error) {
                mock.toast(`${t.saveFailed}: ${String(error.message ?? error).slice(0, 120)}`, "error")
            }
        }

        return {
            mock, t, tab, open, brand, saveName, savingAs, data, typeScale, GROUPS, DURATIONS, SHADOWS, TEXT_STEPS,
            value, set, setShared, lch, swatch, setChannel, pairs, generate, choosePair, setFamily, applyScale, remValue, msValue, setShadows,
            applyProfile, setLayout, reset, save, dirty,
        }
    },
    template: `
        <div class="absolute right-4 top-full z-50 mt-1 flex max-h-[calc(100vh-7rem)] w-[min(27rem,calc(100vw-2rem))] flex-col rounded-xl bg-white text-left text-xs text-slate-700 shadow-lg ring-1 ring-slate-200">
            <div class="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
                <span class="font-semibold text-slate-900">{{ t.title }}: {{ mock.lookName() }}<span v-if="dirty" class="ml-1 font-normal text-amber-600">· {{ t.unsaved }}</span></span>
                <button type="button" class="rounded-md p-1 text-slate-500 hover:text-slate-900" :aria-label="mock.t.close" @click="mock.panel = null"><mock-icon name="x" :size="14"></mock-icon></button>
            </div>
            <div class="flex flex-wrap gap-1 border-b border-slate-200 px-3 py-2" role="tablist">
                <button v-for="(label, key) in t.tabs" :key="key" type="button" role="tab" :aria-selected="tab === key ? 'true' : 'false'"
                    class="rounded-md px-2 py-1" :class="tab === key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'" @click="tab = key">{{ label }}</button>
            </div>
            <div class="min-h-0 flex-1 overflow-y-auto px-3 py-3">
                <template v-if="tab === 'colors'">
                    <p class="mb-2 text-slate-500">{{ t.mode }}: <strong class="text-slate-900">{{ mock.mode === 'dark' ? mock.t.dark : mock.t.light }}</strong></p>
                    <div class="mb-3 flex items-center gap-2">
                        <input v-model="brand" type="text" placeholder="#2563eb" :aria-label="t.brand" class="min-w-0 flex-1 rounded-md px-2 py-1 font-mono ring-1 ring-slate-200">
                        <button type="button" class="rounded-md bg-slate-900 px-2 py-1 text-white disabled:opacity-40" :disabled="!brand" @click="generate">{{ t.generate }}</button>
                    </div>
                    <p class="-mt-2 mb-3 text-slate-400">{{ t.brand }}</p>
                    <details class="mb-3 rounded-lg ring-1 ring-slate-200" open>
                        <summary class="cursor-pointer px-2 py-1.5 font-medium text-slate-900">{{ t.contrast }}</summary>
                        <ul class="divide-y divide-slate-100">
                            <li v-for="row in pairs" :key="row.fg + row.bg" class="flex items-center justify-between gap-2 px-2 py-1">
                                <span class="truncate">{{ row.fg }} / {{ row.bg }}</span>
                                <span class="shrink-0 tabular-nums"><span class="mr-1">{{ row.ratio }}:1</span>
                                    <span class="rounded px-1.5 py-0.5 font-semibold" :class="row.level === 'fail' ? 'bg-red-100 text-red-700' : row.level === 'AAA' ? 'bg-emerald-100 text-emerald-700' : 'bg-sky-100 text-sky-700'">{{ row.level }}</span></span>
                            </li>
                        </ul>
                    </details>
                    <div v-for="(tokens, group) in GROUPS" :key="group" class="mb-3">
                        <p class="mb-1 font-semibold uppercase tracking-wide text-slate-400">{{ t.groups[group] }}</p>
                        <div v-for="token in tokens" :key="token" class="rounded-md" :class="open === token ? 'bg-slate-50 ring-1 ring-slate-200' : ''">
                            <button type="button" class="flex w-full items-center gap-2 rounded-md px-1 py-1 hover:bg-slate-50" @click="open = open === token ? null : token">
                                <span class="size-5 shrink-0 rounded ring-1 ring-black/10" :style="{ background: swatch(token) }" data-mock-swatch></span>
                                <span class="flex-1 text-left text-slate-900">{{ token }}</span>
                                <span class="truncate font-mono text-[11px] text-slate-500">{{ value(token) }}</span>
                            </button>
                            <div v-if="open === token" class="grid gap-1 px-2 pb-2">
                                <label v-for="channel in ['l', 'c', 'h']" :key="channel" class="flex items-center gap-2">
                                    <span class="w-3 font-mono uppercase">{{ channel }}</span>
                                    <input type="range" class="flex-1" :min="0" :max="channel === 'l' ? 1 : channel === 'c' ? 0.37 : 360" :step="channel === 'l' ? 0.005 : channel === 'c' ? 0.002 : 1"
                                        :value="lch(token)[channel]" @input="setChannel(token, channel, $event.target.value)">
                                    <span class="w-12 text-right font-mono tabular-nums">{{ lch(token)[channel].toFixed(channel === 'h' ? 0 : 3) }}</span>
                                </label>
                                <input type="text" class="rounded-md px-2 py-1 font-mono ring-1 ring-slate-200" :value="value(token)" @change="set(token, $event.target.value)">
                            </div>
                        </div>
                    </div>
                </template>

                <template v-else-if="tab === 'type'">
                    <label class="mb-3 block">
                        <span class="mb-1 block font-medium text-slate-900">{{ t.pair }}</span>
                        <select class="w-full rounded-md px-2 py-1 ring-1 ring-slate-200" @change="choosePair($event.target.value)">
                            <option value="">{{ t.pairNone }}</option>
                            <option v-for="pair in data.fonts?.fonts ?? []" :key="pair.id" :value="pair.id">{{ pair.name }}: {{ pair.heading }} / {{ pair.body }}</option>
                        </select>
                    </label>
                    <p v-if="data.failed && !data.fonts" class="mb-3 text-amber-700">{{ t.noData }}</p>
                    <label v-for="[token, label] in [['font-heading', t.heading], ['font-sans', t.body], ['font-mono', t.mono]]" :key="token" class="mb-2 block">
                        <span class="mb-1 block font-medium text-slate-900">{{ label }}</span>
                        <input type="text" class="w-full rounded-md px-2 py-1 font-mono ring-1 ring-slate-200" :value="value(token)" @change="setFamily(token, $event.target.value)">
                    </label>
                    <div class="mb-3 grid grid-cols-2 gap-2">
                        <label><span class="mb-1 block font-medium text-slate-900">{{ t.size }}</span>
                            <select v-model.number="typeScale.base" class="w-full rounded-md px-2 py-1 ring-1 ring-slate-200" @change="applyScale"><option v-for="size in [14, 15, 16, 17, 18]" :key="size" :value="size">{{ size }}px</option></select></label>
                        <label><span class="mb-1 block font-medium text-slate-900">{{ t.ratio }}</span>
                            <select v-model.number="typeScale.ratio" class="w-full rounded-md px-2 py-1 ring-1 ring-slate-200" @change="applyScale"><option v-for="ratio in [1.125, 1.2, 1.25, 1.333]" :key="ratio" :value="ratio">{{ ratio }}</option></select></label>
                    </div>
                    <label class="block"><span class="mb-1 block font-medium text-slate-900">{{ t.tracking }}: {{ value('tracking-normal') || '0em' }}</span>
                        <input type="range" class="w-full" min="-0.03" max="0.06" step="0.005" :value="parseFloat(value('tracking-normal')) || 0" @input="setShared('tracking-normal', $event.target.value + 'em')"></label>
                </template>

                <template v-else-if="tab === 'shape'">
                    <label class="mb-3 block"><span class="mb-1 block font-medium text-slate-900">{{ t.radius }}: {{ value('radius') }}</span>
                        <input type="range" class="w-full" min="0" max="1.5" step="0.05" :value="remValue('radius', 0.625)" @input="setShared('radius', $event.target.value + 'rem')"></label>
                    <label class="mb-3 block"><span class="mb-1 block font-medium text-slate-900">{{ t.spacing }}: {{ value('spacing') }}</span>
                        <input type="range" class="w-full" min="0.2" max="0.32" step="0.005" :value="remValue('spacing', 0.25)" @input="setShared('spacing', $event.target.value + 'rem')"></label>
                    <p class="mb-1 font-medium text-slate-900">{{ t.shadows }}</p>
                    <div class="flex gap-1">
                        <button v-for="(label, kind) in t.shadowNames" :key="kind" type="button" class="flex-1 rounded-md px-2 py-1 ring-1 ring-slate-200 hover:bg-slate-100" @click="setShadows(kind)">{{ label }}</button>
                    </div>
                </template>

                <template v-else-if="tab === 'motion'">
                    <p class="mb-1 font-medium text-slate-900">{{ t.profile }}</p>
                    <div class="mb-1 flex gap-1">
                        <button v-for="profile in data.motion?.profiles ?? []" :key="profile.id" type="button" class="flex-1 rounded-md px-2 py-1 ring-1 ring-slate-200 hover:bg-slate-100"
                            :title="profile.use[mock.lang] ?? profile.use['pt-PT']" @click="applyProfile(profile)">{{ profile.label[mock.lang] ?? profile.label['pt-PT'] }}</button>
                    </div>
                    <p v-if="data.failed && !data.motion" class="mb-3 text-amber-700">{{ t.noData }}</p>
                    <p class="mb-1 mt-3 font-medium text-slate-900">{{ t.durations }}</p>
                    <label v-for="token in DURATIONS" :key="token" class="mb-1 flex items-center gap-2">
                        <span class="w-24 shrink-0">{{ token }}</span>
                        <input type="range" class="flex-1" min="0" max="800" step="10" :value="msValue(token)" @input="setShared(token, $event.target.value + 'ms')">
                        <span class="w-12 text-right font-mono tabular-nums">{{ msValue(token) }}</span>
                    </label>
                    <div v-if="data.motion" class="mt-1 rounded-md bg-slate-50 p-2 text-slate-500">
                        <p v-for="row in data.motion.durations" :key="row.token">{{ row.token }}: {{ row.use[mock.lang] ?? row.use['pt-PT'] }} ({{ row.range }})</p>
                    </div>
                    <label v-for="[token, label] in [['ease-out', t.easeOut], ['ease-in', t.easeIn]]" :key="token" class="mt-3 block">
                        <span class="mb-1 block font-medium text-slate-900">{{ label }}</span>
                        <select class="w-full rounded-md px-2 py-1 ring-1 ring-slate-200" :value="value(token)" @change="setShared(token, $event.target.value)">
                            <option v-if="!(data.motion?.easings ?? []).some((easing) => easing.value === value(token))" :value="value(token)">{{ value(token) }}</option>
                            <option v-for="easing in data.motion?.easings ?? []" :key="easing.id" :value="easing.value">{{ easing.id }}: {{ easing.use[mock.lang] ?? easing.use['pt-PT'] }}</option>
                        </select>
                    </label>
                    <button type="button" class="mt-3 flex w-full items-center justify-center gap-1 rounded-md bg-slate-900 px-2 py-1.5 text-white" @click="mock.replay += 1"><mock-icon name="play" :size="12"></mock-icon>{{ t.replay }}</button>
                </template>

                <template v-else-if="tab === 'layout'">
                    <div v-for="[key, label, options] in [['nav', t.nav, t.navs], ['density', t.density, t.densities], ['content', t.content, t.contents], ['align', t.align, t.aligns]]" :key="key" class="mb-3">
                        <p class="mb-1 font-medium text-slate-900">{{ label }}</p>
                        <div class="flex gap-1">
                            <button v-for="(text, option) in options" :key="option" type="button" class="flex-1 rounded-md px-2 py-1 ring-1 ring-slate-200"
                                :class="mock.layout[key] === option ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'" @click="setLayout(key, option)">{{ text }}</button>
                        </div>
                    </div>
                </template>

            </div>
            <div class="flex flex-wrap items-center gap-2 border-t border-slate-200 px-3 py-2">
                <template v-if="savingAs">
                    <input v-model="saveName" type="text" :placeholder="t.newName" class="min-w-0 flex-1 rounded-md px-2 py-1 font-mono ring-1 ring-slate-200" @keydown.enter="save(true)">
                    <button type="button" class="rounded-md bg-slate-900 px-2 py-1 text-white" @click="save(true)">{{ t.save }}</button>
                    <button type="button" class="rounded-md px-2 py-1 ring-1 ring-slate-200" @click="savingAs = false">{{ mock.t.cancel }}</button>
                </template>
                <template v-else>
                    <button type="button" class="rounded-md px-2 py-1 ring-1 ring-slate-200 hover:bg-slate-100" @click="reset">{{ t.reset }}</button>
                    <button type="button" class="ml-auto rounded-md px-2 py-1 ring-1 ring-slate-200 hover:bg-slate-100" @click="savingAs = true">{{ mock.t.saveLook }}</button>
                    <button v-if="mock.isProjectTheme()" type="button" class="rounded-md bg-slate-900 px-3 py-1 text-white" @click="save(false)">{{ t.save }} {{ mock.activeTheme()?.label }}</button>
                </template>
            </div>
        </div>
    `,
})
