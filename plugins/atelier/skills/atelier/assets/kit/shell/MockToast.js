// MockToast: shows the messages sent with toast("...") or toast("...", "error" | "success"),
// at the bottom right of the frame (MockFrame's layer), not of the browser window. Colours and
// motion come from the theme (animate-slide-up in, animate-fade-out out).
import { defineComponent } from "vue"
import { useMock } from "../kit.js"

const TONES = {
    info: "bg-foreground text-background",
    success: "bg-success text-white",
    error: "bg-destructive text-white",
}

export default defineComponent({
    name: "MockToast",
    setup() {
        return { mock: useMock(), TONES }
    },
    template: `
        <teleport defer to="[data-mock-layer]">
            <div class="absolute inset-0 z-10">
                <div class="sticky top-0 flex h-screen max-h-full flex-col items-end justify-end p-4" aria-live="polite">
                    <transition-group tag="div" class="flex flex-col items-end gap-2" enter-active-class="animate-slide-up" leave-active-class="animate-fade-out">
                        <div v-for="toast in mock.toasts" :key="toast.id"
                            class="pointer-events-auto rounded-lg px-4 py-2 text-sm shadow-lg" :class="TONES[toast.tone] || TONES.info">{{ toast.message }}</div>
                    </transition-group>
                </div>
            </div>
        </teleport>
    `,
})
