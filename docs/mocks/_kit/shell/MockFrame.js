// MockFrame: the frame the mock lives in. Desktop (up to 1280px), tablet (768px), mobile (390px), or a
// fixed ratio such as "3:2" for a POS or kiosk screen. The frame is a container: mocks use container
// variants (@md:, @3xl:, @5xl:) so the layout follows the chosen device, not the browser window.
// The theme applies to the frame only ([data-mock-theme], .dark for dark mode, [data-mock-motion] for
// reduced motion): its background follows the theme, the page and the bar stay white. The active
// theme's layout is on the frame too (data-nav, data-density, data-content, data-align; group/frame).
// Modals, toasts and popups render in the frame's layer ([data-mock-layer]), never over the whole
// page, so the bar stays usable (variants, options, screens, themes) while one is open. The frame uses
// overflow-clip, not overflow-hidden, so `sticky` inside the layer follows the window's scroll.
import { computed, defineComponent } from "vue"
import { useMock } from "../kit.js"

export default defineComponent({
    name: "MockFrame",
    props: {
        ratio: { type: String, default: "" },
        width: { type: Number, default: 960 },
    },
    setup(props) {
        const mock = useMock()
        const style = computed(() => {
            const scheme = { colorScheme: mock.mode === "dark" ? "dark" : "light", letterSpacing: "var(--tracking-normal)" }
            if (mock.device === "mobile") return { ...scheme, width: "390px", minHeight: "780px" }
            if (mock.device === "tablet") return { ...scheme, width: "768px", minHeight: "960px" }
            if (props.ratio) {
                const [w, h] = props.ratio.split(":").map(Number)
                return { ...scheme, width: `${props.width}px`, aspectRatio: `${w} / ${h}` }
            }
            return { ...scheme, width: "100%", maxWidth: "1280px", minHeight: "640px" }
        })
        return { mock, style }
    },
    template: `
        <div class="flex justify-center">
            <div data-mock-frame class="group/frame @container relative max-w-full overflow-clip bg-background text-foreground shadow-sm ring-1 ring-slate-200 font-sans"
                :class="[mock.device === 'mobile' ? 'rounded-[2rem]' : mock.device === 'tablet' ? 'rounded-[1.5rem]' : 'rounded-xl', mock.mode === 'dark' ? 'dark' : '']"
                :style="style" :data-device="mock.device" :data-mock-theme="mock.theme || null" :data-mock-motion="mock.motion"
                :data-nav="mock.layout.nav" :data-density="mock.layout.density" :data-content="mock.layout.content" :data-align="mock.layout.align">
                <div class="contents" :key="mock.replay"><slot></slot></div>
                <div data-mock-layer class="pointer-events-none absolute inset-0 z-50"></div>
            </div>
        </div>
    `,
})
