<script setup lang="ts">
import { USAGE_WARNING_PERCENT } from "#shared/utils/assistant"

defineProps<{ percent: number, label: string }>()
</script>

<template>
    <div
        class="h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="percent"
        :aria-label="label"
    >
        <div
            class="h-full rounded-full"
            :class="percent >= 100 ? 'bg-destructive' : percent >= USAGE_WARNING_PERCENT ? 'bg-amber-500' : 'bg-primary'"
            :style="{ width: `${percent}%` }"
        />
    </div>
</template>
