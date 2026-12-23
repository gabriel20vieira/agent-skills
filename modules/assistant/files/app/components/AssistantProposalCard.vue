<script setup lang="ts">
import { ArrowRightIcon, CheckIcon, LoaderCircleIcon, XIcon } from "@lucide/vue"
import type { AssistantProposal } from "#shared/utils/assistant"
import { wordDiff } from "#shared/utils/assistant"

/**
 * One change the assistant proposed, in the proposals panel. Shows the tool's fields
 * ("Price: 10 € -> 12 €"), or its summary when it gives none. A revised card strikes what
 * the assistant had before.
 */
const props = defineProps<{
    proposal: AssistantProposal
    highlight?: boolean
    busy?: boolean
    /** Accepting was refused because the assistant had revised it. */
    changed?: boolean
}>()
const emit = defineEmits<{ accept: [AssistantProposal], reject: [AssistantProposal] }>()
const { t, te } = useI18n()
const errorMessage = useErrorMessage()

const variant = computed(() => ({
    pending: "outline",
    claimed: "secondary",
    done: "default",
    rejected: "secondary",
    failed: "destructive",
} as const)[props.proposal.state])
const pending = computed(() => props.proposal.state === "pending")
const text = (keyOrText: string) => te(keyOrText) ? t(keyOrText) : keyOrText

const parts = computed(() => pending.value && props.proposal.previousSummary
    ? wordDiff(props.proposal.previousSummary, props.proposal.summary)
    : [{ text: props.proposal.summary, change: "same" as const }])
</script>

<template>
    <Card
        :data-proposal="proposal.id"
        class="shrink-0 gap-2 py-3 transition-shadow"
        :class="{ 'border-primary ring-2 ring-primary/30': highlight, 'opacity-60': proposal.state === 'rejected' }"
    >
        <CardContent class="flex flex-col gap-2 px-3">
            <div class="flex items-start justify-between gap-2">
                <p class="min-w-0 text-sm font-medium break-words">
                    <span class="text-muted-foreground">#{{ proposal.number }}</span>
                    {{ text(proposal.title ?? "assistant.proposal.label") }}
                </p>
                <Badge
                    :variant="variant"
                    class="shrink-0"
                >
                    <LoaderCircleIcon
                        v-if="proposal.state === 'claimed'"
                        class="animate-spin"
                    />
                    {{ t(`assistant.proposal.states.${proposal.state}`) }}
                </Badge>
            </div>
            <p
                v-if="pending && proposal.version > 1"
                class="w-fit rounded bg-primary/10 px-1.5 py-0.5 text-xs"
            >
                {{ t("assistant.proposal.revised", { n: proposal.version }) }}
            </p>
            <dl
                v-if="proposal.fields.length"
                class="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs"
            >
                <template
                    v-for="field in proposal.fields"
                    :key="field.label"
                >
                    <dt class="text-muted-foreground">
                        {{ text(field.label) }}
                    </dt>
                    <dd class="flex min-w-0 flex-wrap items-center gap-x-1.5">
                        <template v-if="field.current !== undefined">
                            <span class="text-muted-foreground">{{ field.current }}</span>
                            <ArrowRightIcon class="size-3 shrink-0 text-muted-foreground" />
                        </template>
                        <del
                            v-if="pending && field.previous !== undefined"
                            class="min-w-0 break-words text-muted-foreground"
                        >{{ field.previous }}</del>
                        <span class="min-w-0 font-medium break-words">{{ field.value }}</span>
                    </dd>
                </template>
            </dl>
            <p
                v-else
                class="text-sm break-words"
            >
                <template
                    v-for="(part, index) in parts"
                    :key="index"
                >
                    <del
                        v-if="part.change === 'removed'"
                        class="whitespace-pre-wrap text-muted-foreground"
                    >{{ part.text }}</del>
                    <ins
                        v-else-if="part.change === 'added'"
                        class="font-medium whitespace-pre-wrap no-underline"
                    >{{ part.text }}</ins>
                    <span
                        v-else
                        class="whitespace-pre-wrap"
                    >{{ part.text }}</span>
                </template>
            </p>
            <p
                v-if="pending && changed"
                role="alert"
                class="rounded-md border border-warning/50 px-2 py-1.5 text-xs"
            >
                {{ t("assistant.proposal.changed") }}
            </p>
            <p
                v-if="proposal.state === 'failed'"
                class="text-xs text-danger"
            >
                {{ proposal.error ? errorMessage(errorWithCode(proposal.error)) : t("assistant.proposal.failed") }}
            </p>
            <div
                v-if="pending"
                class="flex gap-2 pt-1"
            >
                <Button
                    size="sm"
                    class="flex-1"
                    :disabled="busy"
                    @click="emit('accept', proposal)"
                >
                    <CheckIcon /> {{ t("assistant.proposal.accept") }}
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    :disabled="busy"
                    @click="emit('reject', proposal)"
                >
                    <XIcon /> {{ t("assistant.proposal.reject") }}
                </Button>
            </div>
        </CardContent>
    </Card>
</template>
