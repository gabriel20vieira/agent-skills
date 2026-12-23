<script setup lang="ts">
import { ChevronLeftIcon, ChevronRightIcon } from "@lucide/vue"
import type { AssistantUsageAdmin } from "#shared/utils/assistant"
import { shiftMonth, usagePercent } from "#shared/utils/assistant"

// The platform admin's view of AI use: the default limit, the exchange rate, and every company
// with what it spent and a limit of its own. Companies see theirs on the assistant page.
const { t, n, locale } = useI18n()
const api = useApi()
const notify = useNotify()

type Company = AssistantUsageAdmin["companies"][number]
const month = ref<string | null>(null)
const { data, refresh } = await useAsyncData("admin:assistant-usage",
    () => api<AssistantUsageAdmin>("/api/admin/assistant/usage", { query: month.value ? { month: month.value } : {} }),
    { watch: [month] })
const { data: settings, refresh: refreshSettings } = await useAsyncData("admin:assistant-usage-settings",
    () => api<Record<string, number>>("/api/admin/settings"))

// Inputs give strings; an empty one means "use the default".
const defaults = reactive({ limit: "", rate: "" })
watch(settings, (value) => {
    defaults.limit = String(value?.["assistant.monthlyLimitEur"] ?? "")
    defaults.rate = String(value?.["assistant.usdToEur"] ?? "")
}, { immediate: true })
const own = reactive<Record<number, string>>({})
watch(data, (value) => {
    for (const company of value?.companies ?? []) own[company.id] = company.ownLimitEur === null ? "" : String(company.ownLimitEur)
}, { immediate: true })

const monthLabel = computed(() => data.value
    ? new Intl.DateTimeFormat(locale.value, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${data.value.month}-01T00:00:00Z`))
    : "")
const isCurrent = computed(() => data.value?.month === data.value?.currentMonth)

const text = (value: unknown) => String(value ?? "").trim()

async function run(action: () => Promise<unknown>) {
    try {
        await action()
        notify.success("settings.saved")
        await Promise.all([refresh(), refreshSettings()])
    }
    catch (error) {
        notify.error(error)
    }
}
// An empty field is not 0: the server refuses it.
const saveSetting = (key: string, value: unknown) => run(() =>
    api(`/api/admin/settings/${key}`, { method: "PUT", body: { value: text(value) ? Number(value) : null } }))
const saveLimit = (company: Company) => run(() =>
    api(`/api/admin/assistant/limits/${company.id}`, { method: "PUT", body: { limitEur: text(own[company.id]) ? Number(own[company.id]) : null } }))

function companyName(company: Company) {
    if (company.name) return company.name
    if (company.id) return t("assistant.usage.deletedCompany", { id: company.id })
    return t(data.value?.hasCompanies ? "assistant.usage.noCompany" : "assistant.usage.wholeApp")
}
</script>

<template>
    <Card>
        <CardHeader>
            <CardTitle>{{ t("assistant.usage.title") }}</CardTitle>
            <CardDescription>{{ t("assistant.usage.description") }}</CardDescription>
        </CardHeader>
        <CardContent class="grid gap-5">
            <div class="grid items-start gap-5 sm:grid-cols-2">
                <FormField
                    for="assistant-limit"
                    :label="t('assistant.usage.defaultLimit')"
                    :hint="t('assistant.usage.defaultLimitHint')"
                >
                    <form
                        class="flex gap-2"
                        @submit.prevent="saveSetting('assistant.monthlyLimitEur', defaults.limit)"
                    >
                        <Input
                            id="assistant-limit"
                            v-model="defaults.limit"
                            type="number"
                            min="0"
                            step="any"
                        />
                        <Button type="submit">
                            {{ t("common.save") }}
                        </Button>
                    </form>
                </FormField>
                <FormField
                    for="assistant-rate"
                    :label="t('assistant.usage.rate')"
                    :hint="t('assistant.usage.rateHint')"
                >
                    <form
                        class="flex gap-2"
                        @submit.prevent="saveSetting('assistant.usdToEur', defaults.rate)"
                    >
                        <Input
                            id="assistant-rate"
                            v-model="defaults.rate"
                            type="number"
                            min="0.01"
                            step="any"
                        />
                        <Button type="submit">
                            {{ t("common.save") }}
                        </Button>
                    </form>
                </FormField>
            </div>

            <template v-if="data">
                <div class="flex items-center gap-2 border-t pt-5">
                    <Button
                        variant="outline"
                        size="icon"
                        :aria-label="t('assistant.usage.previousMonth')"
                        @click="month = shiftMonth(data.month, -1)"
                    >
                        <ChevronLeftIcon />
                    </Button>
                    <span class="min-w-36 text-center text-sm font-medium">{{ monthLabel }}</span>
                    <Button
                        variant="outline"
                        size="icon"
                        :aria-label="t('assistant.usage.nextMonth')"
                        :disabled="isCurrent"
                        @click="month = shiftMonth(data.month, 1)"
                    >
                        <ChevronRightIcon />
                    </Button>
                    <span class="ml-auto text-sm text-muted-foreground tabular-nums">
                        {{ t("assistant.usage.total", { total: n(data.totalEur, "currency") }) }}
                    </span>
                </div>
                <ul class="divide-y rounded-lg border">
                    <li
                        v-for="company in data.companies"
                        :key="company.id"
                        class="flex flex-col gap-3 p-3 sm:flex-row sm:items-center"
                    >
                        <div class="min-w-0 flex-1 space-y-1.5">
                            <div class="flex items-baseline justify-between gap-3 text-sm">
                                <span class="truncate font-medium">{{ companyName(company) }}</span>
                                <span class="shrink-0 text-muted-foreground tabular-nums">
                                    {{ isCurrent ? t("assistant.usage.of", { used: n(company.usedEur, "currency"), limit: n(company.limitEur, "currency") }) : n(company.usedEur, "currency") }}
                                </span>
                            </div>
                            <AssistantUsageBar
                                v-if="isCurrent"
                                :percent="usagePercent(company.usedEur, company.limitEur)"
                                :label="companyName(company)"
                            />
                        </div>
                        <form
                            v-if="data.hasCompanies && isCurrent && (company.name || !company.id)"
                            class="flex shrink-0 gap-2"
                            @submit.prevent="saveLimit(company)"
                        >
                            <Input
                                v-model="own[company.id]"
                                type="number"
                                min="0"
                                step="any"
                                class="w-32"
                                :placeholder="t('assistant.usage.useDefault')"
                                :aria-label="t('assistant.usage.ownLimit', { name: companyName(company) })"
                            />
                            <Button
                                type="submit"
                                variant="outline"
                            >
                                {{ t("common.save") }}
                            </Button>
                        </form>
                    </li>
                </ul>
                <p
                    v-if="data.hasCompanies && isCurrent"
                    class="text-xs text-muted-foreground"
                >
                    {{ t("assistant.usage.ownLimitHint") }}
                </p>
            </template>
        </CardContent>
    </Card>
</template>
