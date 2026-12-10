// MockModal: a modal for mocks, used instead of alert() and confirm().
//   <mock-modal v-model:open="state.confirmOpen" title="Delete?" @confirm="...">Text</mock-modal>
// Without a footer slot it shows Cancel and Confirm; `confirm-text` and `tone` change the main button.
// It opens inside the frame (MockFrame's layer), not over the page: the bar stays usable to switch
// variant, option or screen. Centred dialog from @md: up, full-width bottom sheet below (mobile).
import { defineComponent, onBeforeUnmount, watch } from "vue"
import { useMock } from "../kit.js"

export default defineComponent({
    name: "MockModal",
    props: {
        open: { type: Boolean, default: false },
        title: { type: String, default: "" },
        confirmText: { type: String, default: "" },
        tone: { type: String, default: "primary" },
    },
    emits: ["update:open", "confirm", "cancel"],
    setup(props, { emit }) {
        const mock = useMock()
        const close = () => {
            emit("update:open", false)
            emit("cancel")
        }
        const confirm = () => {
            emit("confirm")
            emit("update:open", false)
        }
        const onKey = (event) => {
            if (event.key === "Escape" && props.open) close()
        }
        watch(() => props.open, (open) => {
            if (open) window.addEventListener("keydown", onKey)
            else window.removeEventListener("keydown", onKey)
        }, { immediate: true })
        onBeforeUnmount(() => window.removeEventListener("keydown", onKey))
        return { mock, close, confirm }
    },
    template: `
        <teleport defer to="[data-mock-layer]">
            <transition enter-active-class="animate-fade-in" leave-active-class="animate-fade-out">
            <div v-if="open" class="pointer-events-auto absolute inset-0 bg-black/40" @click.self="close">
                <div class="pointer-events-none sticky top-0 flex h-screen max-h-full items-end justify-center @md:items-center @md:p-4">
                <div role="dialog" aria-modal="true" class="pointer-events-auto max-h-full w-full animate-sheet-up overflow-y-auto rounded-t-2xl border border-border bg-popover p-6 text-popover-foreground shadow-lg font-sans @md:max-w-md @md:animate-scale-in @md:rounded-xl">
                    <div class="mb-3 flex items-start justify-between gap-4">
                        <h2 class="font-heading text-lg font-semibold">{{ title }}</h2>
                        <button type="button" class="text-muted-foreground transition-colors duration-(--motion-fast) hover:text-foreground" :aria-label="mock.t.close" @click="close">
                            <mock-icon name="x" :size="18"></mock-icon>
                        </button>
                    </div>
                    <div class="text-sm text-muted-foreground"><slot></slot></div>
                    <div class="mt-6 flex justify-end gap-2">
                        <slot name="footer" :close="close" :confirm="confirm">
                            <button type="button" class="rounded-md border border-border px-4 py-2 text-sm transition-colors duration-(--motion-fast) hover:bg-muted" @click="close">{{ mock.t.cancel }}</button>
                            <button type="button" class="rounded-md px-4 py-2 text-sm font-medium transition-opacity duration-(--motion-fast) hover:opacity-90"
                                :class="tone === 'destructive' ? 'bg-destructive text-white' : 'bg-primary text-primary-foreground'"
                                @click="confirm">{{ confirmText || mock.t.confirm }}</button>
                        </slot>
                    </div>
                </div>
                </div>
            </div>
            </transition>
        </teleport>
    `,
})
