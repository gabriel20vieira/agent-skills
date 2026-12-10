// MockAspectPanel: the list for "Characteristics", "Colours" or "Theme" in MockBar. The theme shown
// is the pair of characteristics (fonts, corners, shadows, motion, layout) and colours: a row of the
// first two lists changes that part only; a theme row (a project theme or a preset) sets both.
// Search, groups (project, kit, presets, palettes), "AA only" for colours, ↑/↓ to step through.
// Rows preview fonts, corners and colours.
import { computed, defineComponent, ref, watch } from "vue"
import { addFontLink } from "../aspects.js"
import { useMock } from "../kit.js"

const TEXT = {
    "pt-PT": { aaOnly: "Só AA", hint: "↑ ↓ para percorrer", sample: "Aa", body: "Texto de exemplo" },
    "en-US": { aaOnly: "AA only", hint: "↑ ↓ to step through", sample: "Aa", body: "Sample text" },
}

export default defineComponent({
    name: "MockAspectPanel",
    setup() {
        const mock = useMock()
        const t = TEXT[mock.lang] ?? TEXT["pt-PT"]
        const group = ref("all")
        const query = ref("")
        const aaOnly = ref(false)
        const key = computed(() => mock.aspect)
        watch(key, () => {
            group.value = "all"
            query.value = ""
        })
        const items = computed(() => mock.lists[key.value] ?? [])
        const groups = computed(() => ["all", ...new Set(items.value.map((entry) => entry.group))])
        const count = (name) => (name === "all" ? items.value.length : items.value.filter((entry) => entry.group === name).length)
        const list = computed(() => {
            const words = query.value.toLowerCase().split(/\s+/).filter(Boolean)
            return items.value.filter((entry) => (group.value === "all" || entry.group === group.value)
                && (!aaOnly.value || key.value !== "colors" || entry.fails === 0)
                && words.every((word) => `${entry.label} ${entry.id} ${entry.notes} ${entry.summary ?? ""}`.toLowerCase().includes(word)))
        })
        const pick = (id) => (key.value === "theme" ? mock.setLook(id) : mock.setPick(key.value, id))
        const chosen = (entry) => (key.value === "theme" ? mock.picks.style === entry.style && mock.picks.colors === entry.colors : mock.picks[key.value] === entry.id)
        /** Fonts load when a row is hovered or picked, not all at once. */
        const preload = (entry) => {
            for (const url of entry.fonts ?? []) addFontLink(url)
        }
        const onKey = (event) => {
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
            event.preventDefault()
            mock.cyclePick(key.value, event.key === "ArrowDown" ? 1 : -1, list.value)
            requestAnimationFrame(() => document.querySelector("[data-mock-pick-row][aria-pressed='true']")?.scrollIntoView({ block: "nearest" }))
        }
        return { mock, t, key, group, query, aaOnly, groups, count, list, pick, chosen, preload, onKey }
    },
    template: `
        <div class="absolute right-4 top-full z-50 mt-1 flex max-h-[calc(100vh-7rem)] w-[min(26rem,calc(100vw-2rem))] flex-col rounded-xl bg-white text-left text-xs text-slate-700 shadow-lg ring-1 ring-slate-200" @keydown="onKey">
            <div class="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
                <span class="font-semibold text-slate-900">{{ mock.t.aspects[key] }} <span class="font-normal text-slate-400">· {{ mock.lookName() }}</span></span>
                <button type="button" class="rounded-md p-1 text-slate-500 hover:text-slate-900" :aria-label="mock.t.close" @click="mock.panel = null"><mock-icon name="x" :size="14"></mock-icon></button>
            </div>
            <div class="flex flex-col gap-2 border-b border-slate-200 px-3 py-2">
                <input v-model="query" type="search" :placeholder="mock.t.search" class="w-full rounded-md px-2 py-1 ring-1 ring-slate-200">
                <div class="flex flex-wrap items-center gap-1">
                    <button v-for="name in groups" :key="name" type="button" class="rounded-md px-2 py-1" :class="group === name ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'"
                        @click="group = name">{{ mock.t.groups[name] ?? name }} <span class="opacity-60">{{ count(name) }}</span></button>
                    <label v-if="key === 'colors'" class="ml-auto flex items-center gap-1"><input v-model="aaOnly" type="checkbox">{{ t.aaOnly }}</label>
                </div>
            </div>
            <ul class="min-h-0 flex-1 overflow-y-auto py-1">
                <li v-if="!mock.listsReady" class="px-3 py-2 text-slate-400">{{ mock.t.loading }}</li>
                <li v-for="entry in list" :key="entry.id">
                    <button type="button" data-mock-pick-row :aria-pressed="chosen(entry) ? 'true' : 'false'" class="flex w-full items-center gap-2 px-3 py-1.5"
                        :class="chosen(entry) ? 'bg-slate-100 font-semibold text-slate-900' : 'hover:bg-slate-50'" :title="entry.notes" @mouseenter="preload(entry)" @focus="preload(entry)" @click="pick(entry.id)">
                        <span v-if="key !== 'style'" class="flex shrink-0 overflow-hidden rounded ring-1 ring-black/10"><span v-for="(colour, at) in entry.swatch" :key="at" class="block size-4" :style="{ background: colour }"></span></span>
                        <span v-if="key !== 'colors'" class="flex w-14 shrink-0 items-center gap-1.5">
                            <span class="text-base leading-none text-slate-900" :style="{ fontFamily: entry.preview?.heading }">{{ t.sample }}</span>
                            <span class="size-4 border border-slate-400 bg-white" :style="{ borderRadius: entry.light.radius, boxShadow: entry.light['shadow-sm'] }"></span>
                        </span>
                        <span class="min-w-0 flex-1 truncate text-left">{{ entry.label }}
                            <span v-if="key !== 'colors'" class="font-normal text-slate-400" :style="{ fontFamily: entry.preview?.body }"> · {{ entry.summary }}</span>
                        </span>
                        <mock-icon v-if="key === 'colors' && entry.dark" name="moon" :size="11" class="text-slate-400"></mock-icon>
                        <span v-if="key === 'colors' && entry.fails" class="shrink-0 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-700" :title="entry.fails + ' ' + mock.t.fails">{{ entry.fails }}</span>
                        <span class="shrink-0 text-[10px] uppercase tracking-wide text-slate-400">{{ mock.t.groups[entry.group] ?? entry.group }}</span>
                    </button>
                </li>
                <li v-if="mock.listsReady && !list.length" class="px-3 py-2 text-slate-400">{{ mock.t.noMatches }}</li>
            </ul>
            <p class="border-t border-slate-200 px-3 py-1.5 text-slate-400">{{ list.length }} · {{ t.hint }}</p>
        </div>
    `,
})
