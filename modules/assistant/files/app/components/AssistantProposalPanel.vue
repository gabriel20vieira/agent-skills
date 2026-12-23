<script setup lang="ts">
import { PanelRightCloseIcon } from "@lucide/vue"
import type { AssistantProposal } from "#shared/utils/assistant"

/**
 * The cards of the open conversation, beside it (a sheet on small screens): waiting ones
 * first, newest first.
 */
const props = defineProps<{
    proposals: AssistantProposal[]
    highlight?: number | null
    busy?: boolean
    changedId?: number | null
    /** Shows its own close button (the sheet already has one). */
    closable?: boolean
}>()
const emit = defineEmits<{ accept: [AssistantProposal], reject: [AssistantProposal], acceptAll: [], close: [] }>()
const { t } = useI18n()

const ordered = computed(() => [...props.proposals].sort((a, b) =>
    Number(b.state === "pending") - Number(a.state === "pending") || b.number - a.number))
const pending = computed(() => props.proposals.filter(proposal => proposal.state === "pending").length)

// The highlighted card comes into view, also when the sheet has just opened.
const list = ref<HTMLElement | null>(null)
watch(() => props.highlight, async (id) => {
    if (!id) return
    await nextTick()
    list.value?.querySelector(`[data-proposal="${id}"]`)?.scrollIntoView({ block: "nearest" })
}, { immediate: true })
</script>

<template>
    <div class="flex min-h-0 flex-1 flex-col">
        <div
            class="flex min-h-13 items-center gap-2 border-b px-3 py-2"
            :class="{ 'pr-12': !closable }"
        >
            <p class="flex flex-1 items-center gap-2 text-sm font-semibold">
                {{ t("assistant.proposals.title") }}
                <Badge v-if="pending">
                    {{ pending }}
                </Badge>
            </p>
            <Button
                v-if="pending > 1"
                variant="outline"
                size="sm"
                :disabled="busy"
                @click="emit('acceptAll')"
            >
                {{ t("assistant.proposals.acceptAll") }}
            </Button>
            <Button
                v-if="closable"
                variant="ghost"
                size="icon"
                class="size-8"
                :aria-label="t('assistant.proposals.close')"
                :title="t('assistant.proposals.close')"
                @click="emit('close')"
            >
                <PanelRightCloseIcon />
            </Button>
        </div>
        <div
            ref="list"
            class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3"
        >
            <p
                v-if="!proposals.length"
                class="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground"
            >
                {{ t("assistant.proposals.empty") }}
            </p>
            <AssistantProposalCard
                v-for="proposal in ordered"
                :key="proposal.id"
                :proposal="proposal"
                :highlight="highlight === proposal.id"
                :changed="changedId === proposal.id"
                :busy="busy"
                @accept="emit('accept', $event)"
                @reject="emit('reject', $event)"
            />
        </div>
    </div>
</template>
