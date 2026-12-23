<script setup lang="ts">
import type { AssistantUsageView } from "#shared/utils/assistant"
import { USAGE_WARNING_PERCENT } from "#shared/utils/assistant"

// What the company spent on AI this month and its limit, always in view above the composer.
const props = defineProps<{ usage: AssistantUsageView }>()
const { t, n, d } = useI18n()

const warning = computed(() => props.usage.percent >= USAGE_WARNING_PERCENT)
// Midday, so the date is the same in every time zone.
const resetsOn = computed(() => d(new Date(`${props.usage.resetsOn}T12:00:00Z`), "short"))
</script>

<template>
    <div class="mx-auto w-full max-w-3xl space-y-1.5">
        <Alert
            v-if="usage.reached"
            variant="destructive"
        >
            <AlertDescription>{{ t(usage.limitEur ? "assistant.usage.reached" : "assistant.usage.off", { date: resetsOn }) }}</AlertDescription>
        </Alert>
        <div class="flex flex-wrap items-center justify-between gap-x-4 text-xs text-muted-foreground tabular-nums">
            <span>{{ t("assistant.usage.month", { used: n(usage.usedEur, "currency"), limit: n(usage.limitEur, "currency") }) }}</span>
            <span>{{ t("assistant.usage.resets", { date: resetsOn }) }}</span>
        </div>
        <AssistantUsageBar
            :percent="usage.percent"
            :label="t('assistant.usage.label')"
        />
        <p
            v-if="warning && !usage.reached"
            class="text-xs font-medium"
        >
            {{ t("assistant.usage.warning", { percent: usage.percent }) }}
        </p>
    </div>
</template>
