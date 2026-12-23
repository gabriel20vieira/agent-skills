import { eq, sql } from "drizzle-orm"
import type { AssistantUsageAdmin, AssistantUsageView } from "#shared/utils/assistant"
import { nextMonthStart, usagePercent } from "#shared/utils/assistant"
import { listAssistantCompanies } from "../assistant/company"
import type { ModelUsage } from "../assistant/pricing"
import { costUsd } from "../assistant/pricing"
import { assistantLimits, assistantUsage } from "../db/schema"

const MICRO = 1_000_000

/** The month being spent (YYYY-MM), in the app's time zone. */
export function currentMonth(now = new Date()): string {
    const timeZone = useRuntimeConfig().public.timezone
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(now)
    const part = (type: string) => parts.find(entry => entry.type === type)!.value
    return `${part("year")}-${part("month")}`
}

/** Stores what the model calls cost, at today's exchange rate. Never breaks the reply. */
export async function recordUsage(
    who: { companyId: number, userId: number, conversationId: number, kind: "chat" | "title" },
    usages: ModelUsage[],
) {
    if (!usages.length) return
    try {
        const rate = await getSetting("assistant.usdToEur")
        const month = currentMonth()
        await useDb().insert(assistantUsage).values(usages.map(usage => ({
            ...who,
            month,
            model: usage.model.slice(0, 100),
            inputTokens: usage.inputTokens + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0),
            outputTokens: usage.outputTokens,
            // Rounded up: many tiny calls must not add up to nothing.
            costMicroEur: Math.ceil(costUsd(usage) * rate * MICRO),
        })))
    }
    catch (error) {
        console.error("[assistant] usage not recorded", error)
    }
}

async function spent(companyId: number, month: string): Promise<number> {
    const [row] = await useDb()
        .select({ total: sql<string>`coalesce(sum(${assistantUsage.costMicroEur}), 0)` })
        .from(assistantUsage)
        .where(sql`${assistantUsage.companyId} = ${companyId} and ${assistantUsage.month} = ${month}`)
    return Number(row?.total ?? 0) / MICRO
}

async function budget(companyId: number) {
    const [usedEur, [own], fallback] = await Promise.all([
        spent(companyId, currentMonth()),
        useDb().select().from(assistantLimits).where(eq(assistantLimits.companyId, companyId)).limit(1),
        getSetting("assistant.monthlyLimitEur"),
    ])
    const limitEur = own?.monthlyLimitEur ?? fallback
    return { usedEur, limitEur, reached: usedEur >= limitEur }
}

/**
 * 429 when the company spent its month. Checked before every model call, so a month can only
 * go over by the calls already running.
 */
export async function assertWithinLimit(companyId: number) {
    if ((await budget(companyId)).reached) throw fail(429, "assistant.limit_reached")
}

/** What everyone in the company sees on the assistant page. */
export async function usageView(companyId: number): Promise<AssistantUsageView> {
    const { usedEur, limitEur, reached } = await budget(companyId)
    return {
        usedEur,
        limitEur,
        percent: usagePercent(usedEur, limitEur),
        reached,
        resetsOn: nextMonthStart(currentMonth()),
    }
}

/** Every company with its use in `month` and its limit today. */
export async function usageByCompany(month: string): Promise<AssistantUsageAdmin> {
    const [companies, rows, limits, defaultLimitEur] = await Promise.all([
        listAssistantCompanies(),
        useDb()
            .select({ companyId: assistantUsage.companyId, total: sql<string>`sum(${assistantUsage.costMicroEur})` })
            .from(assistantUsage)
            .where(eq(assistantUsage.month, month))
            .groupBy(assistantUsage.companyId),
        useDb().select().from(assistantLimits),
        getSetting("assistant.monthlyLimitEur"),
    ])
    const used = new Map(rows.map(row => [row.companyId, Number(row.total) / MICRO]))
    const own = new Map(limits.map(row => [row.companyId, row.monthlyLimitEur]))
    const names = new Map<number, string | null>(companies.map(company => [company.id, company.name]))
    // The app itself, and companies deleted since: what they spent still counts in the total.
    if (!companies.length) names.set(0, null)
    for (const id of used.keys()) if (!names.has(id)) names.set(id, null)
    return {
        month,
        currentMonth: currentMonth(),
        defaultLimitEur,
        hasCompanies: companies.length > 0,
        totalEur: [...used.values()].reduce((sum, value) => sum + value, 0),
        companies: [...names].map(([id, name]) => {
            const ownLimitEur = own.get(id) ?? null
            return { id, name, usedEur: used.get(id) ?? 0, limitEur: ownLimitEur ?? defaultLimitEur, ownLimitEur }
        }),
    }
}

/** A company's own monthly limit; null goes back to the default, 0 turns its assistant off. */
export async function setCompanyLimit(companyId: number, monthlyLimitEur: number | null) {
    if (companyId !== 0 && !(await listAssistantCompanies()).some(company => company.id === companyId)) {
        throw fail(404, "assistant.company_not_found")
    }
    if (monthlyLimitEur === null) await useDb().delete(assistantLimits).where(eq(assistantLimits.companyId, companyId))
    else await useDb().insert(assistantLimits).values({ companyId, monthlyLimitEur }).onDuplicateKeyUpdate({ set: { monthlyLimitEur } })
}
