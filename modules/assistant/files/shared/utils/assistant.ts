/** What POST /api/assistant/chat streams (one JSON object per SSE `data:` line). */
export type AssistantStreamEvent
    = | { type: "conversation", id: number }
        | { type: "thinking", text: string }
        | { type: "text", text: string }
        | { type: "tool", name: string, status: "running" | "done" }
        | { type: "proposal", proposal: AssistantProposal }
        | { type: "proposal_revised", proposal: AssistantProposal }
        | { type: "chart", chart: AssistantChart }
        | { type: "title", id: number, title: string }
        | { type: "error", code: string }
        | { type: "done" }

export const PROPOSAL_STATES = ["pending", "claimed", "done", "rejected", "failed"] as const
export type ProposalState = (typeof PROPOSAL_STATES)[number]

/** One line of a card: "Price: 10 € -> 12 €". `label` is an i18n key or plain text. */
export interface ProposalField {
    label: string
    value: string
    /** What the app has today, when the proposal changes it. */
    current?: string
    /** The value before the assistant's last revision (filled in by the server). */
    previous?: string
}

/** A write the assistant suggests; the user runs it through the normal REST API. */
export interface AssistantProposal {
    id: number
    /** Position in its conversation: the "#1" the user, the page and the model all use. */
    number: number
    tool: string
    /** Short heading of the card (i18n key or text). */
    title: string | null
    summary: string
    fields: ProposalField[]
    state: ProposalState
    request: { method: "POST" | "PATCH" | "DELETE", url: string, body?: unknown }
    /** 1 when proposed; each revision by the assistant (only while pending) adds 1. */
    version: number
    /** The summary before the last revision. */
    previousSummary: string | null
    /** Error code of a change that failed, when the API gave one. */
    error: string | null
}

export const CHART_TYPES = ["column", "bar", "line", "area", "stacked", "donut", "radar", "table"] as const
export type ChartType = (typeof CHART_TYPES)[number]

/** A chart computed on the server by a chart tool. The model never supplies the numbers. */
export interface AssistantChart {
    type: ChartType
    title: string
    categories: string[]
    series: { name: string, data: number[] }[]
    /** Shown after each value, e.g. "€" or "%". */
    unit?: string
}

/**
 * One piece of an assistant reply, in the order it happened. Times are milliseconds since
 * the request started, so "Thought for N s" survives a reload.
 */
export type AssistantSegment
    = | { type: "thinking", text: string, start: number, end: number }
        | { type: "text", text: string }
        | { type: "tool", name: string, start: number, end?: number, done: boolean }
        | { type: "proposal", id: number, revised?: boolean }
        | { type: "chart", chart: AssistantChart }

export interface AssistantMessageView {
    id: number
    role: "user" | "assistant"
    content: string
    /** Assistant replies recorded with segments (older ones only have `content`). */
    segments?: AssistantSegment[]
    createdAt: string
}

/** Loop limits (spec: at most 6 model turns and 120 s per request). */
export const ASSISTANT_MAX_ITERATIONS = 6
export const ASSISTANT_TIMEOUT_MS = 120_000
/** Reasoning kept per reply; the rest is still streamed live but not stored. */
export const THINKING_MAX_CHARS = 4000
export const TITLE_TIMEOUT_MS = 15_000
export const CHART_MAX_CATEGORIES = 60
export const CHART_MAX_SERIES = 10

/** Applies one stream event to a reply's segments (live in the page, recorded on the server). */
export function applyEvent(segments: AssistantSegment[], event: AssistantStreamEvent, at: number): void {
    const last = segments.at(-1)
    if (event.type === "thinking") {
        const stored = segments.reduce((sum, segment) => sum + (segment.type === "thinking" ? segment.text.length : 0), 0)
        const text = event.text.slice(0, Math.max(0, THINKING_MAX_CHARS - stored))
        if (last?.type === "thinking") {
            last.text += text
            last.end = at
        }
        else {
            segments.push({ type: "thinking", text, start: at, end: at })
        }
    }
    else if (event.type === "text") {
        if (last?.type === "text") last.text += event.text
        else segments.push({ type: "text", text: event.text })
    }
    else if (event.type === "tool") {
        if (event.status === "running") {
            segments.push({ type: "tool", name: event.name, start: at, done: false })
            return
        }
        const open = segments.findLast(segment => segment.type === "tool" && segment.name === event.name && !segment.done)
        if (open?.type === "tool") {
            open.done = true
            open.end = at
        }
    }
    else if (event.type === "proposal") {
        segments.push({ type: "proposal", id: event.proposal.id })
    }
    else if (event.type === "proposal_revised") {
        segments.push({ type: "proposal", id: event.proposal.id, revised: true })
    }
    else if (event.type === "chart") {
        segments.push({ type: "chart", chart: event.chart })
    }
}

export type SegmentGroup
    = | { kind: "think", items: Extract<AssistantSegment, { type: "thinking" | "tool" }>[] }
        | { kind: "segment", segment: Exclude<AssistantSegment, { type: "thinking" | "tool" }> }

/** Consecutive reasoning and tool steps render as one collapsible block; the rest stands alone. */
export function groupSegments(segments: AssistantSegment[]): SegmentGroup[] {
    const groups: SegmentGroup[] = []
    for (const segment of segments) {
        if (segment.type === "thinking" || segment.type === "tool") {
            const last = groups.at(-1)
            if (last?.kind === "think") last.items.push(segment)
            else groups.push({ kind: "think", items: [segment] })
        }
        else if (segment.type !== "text" || segment.text.trim()) {
            groups.push({ kind: "segment", segment })
        }
    }
    return groups
}

/**
 * Cleans a chart a tool built: known type, bounded sizes, finite numbers, one value per
 * category in every series (missing values become 0).
 */
export function normalizeChart(input: AssistantChart): AssistantChart {
    const type = (CHART_TYPES as readonly string[]).includes(input.type) ? input.type : "column"
    const categories = input.categories.slice(0, CHART_MAX_CATEGORIES).map(category => String(category).slice(0, 80))
    const series = input.series.slice(0, CHART_MAX_SERIES).map(item => ({
        name: String(item.name).slice(0, 80),
        data: categories.map((_, index) => {
            const value = Number(item.data[index])
            return Number.isFinite(value) ? value : 0
        }),
    }))
    return {
        type,
        title: String(input.title).slice(0, 120),
        categories,
        series,
        ...(input.unit ? { unit: String(input.unit).slice(0, 12) } : {}),
    }
}

/** Marks, in the new fields of a revised card, the value each one had before. */
export function reviseFields(before: ProposalField[], after: ProposalField[]): ProposalField[] {
    const old = new Map(before.map(field => [field.label, field.value]))
    const kept = new Set(after.map(field => field.label))
    return [
        ...after.map(({ previous: _previous, ...field }) => {
            const value = old.get(field.label) ?? "—"
            return value === field.value ? field : { ...field, previous: value }
        }),
        ...before.filter(field => !kept.has(field.label) && field.value !== "—").map(field => ({ label: field.label, value: "—", previous: field.value })),
    ]
}

/** An error in the API's envelope, for codes that arrive outside a failed request. */
export const errorWithCode = (code: string) => ({ data: { data: { code } } })

export interface DiffPart { text: string, change: "same" | "added" | "removed" }

/**
 * What changed between two summaries, word by word (longest common subsequence), so a
 * revised card without fields can strike the old words and mark the new ones. Whitespace
 * stays attached to the word before it.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
    const a = before.match(/\S+\s*/g) ?? []
    const b = after.match(/\S+\s*/g) ?? []
    const same = (x: string, y: string) => x.trim() === y.trim()
    const table = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0))
    for (let i = a.length - 1; i >= 0; i--) {
        for (let j = b.length - 1; j >= 0; j--) {
            table[i]![j] = same(a[i]!, b[j]!) ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!)
        }
    }
    const parts: DiffPart[] = []
    const push = (text: string, change: DiffPart["change"]) => {
        const last = parts.at(-1)
        if (last?.change === change) last.text += text
        else parts.push({ text, change })
    }
    let i = 0
    let j = 0
    while (i < a.length && j < b.length) {
        if (same(a[i]!, b[j]!)) {
            push(b[j]!, "same")
            i++
            j++
        }
        else if (table[i + 1]![j]! >= table[i]![j + 1]!) {
            push(a[i++]!, "removed")
        }
        else {
            push(b[j++]!, "added")
        }
    }
    while (i < a.length) push(a[i++]!, "removed")
    while (j < b.length) push(b[j++]!, "added")
    return parts
}

/** The page warns from here on, before the limit stops the assistant. */
export const USAGE_WARNING_PERCENT = 80

/** This month's use of the user's company, as the assistant page shows it. */
export interface AssistantUsageView {
    usedEur: number
    limitEur: number
    percent: number
    reached: boolean
    /** First day of next month (YYYY-MM-DD). */
    resetsOn: string
}

export interface AssistantUsageAdmin {
    month: string
    currentMonth: string
    defaultLimitEur: number
    /** False: no tenancy module, the app is the only entry (id 0). */
    hasCompanies: boolean
    totalEur: number
    /** Name null: the app or people without a company (id 0), or a company deleted since. */
    companies: { id: number, name: string | null, usedEur: number, limitEur: number, ownLimitEur: number | null }[]
}

/** 0 to 100, rounded down so that 100 always means "reached". */
export function usagePercent(used: number, limit: number): number {
    return used >= limit ? 100 : Math.floor(used / limit * 100)
}

/** Adds `delta` months to a YYYY-MM. */
export function shiftMonth(month: string, delta: number): string {
    const [year, number] = month.split("-").map(Number)
    return new Date(Date.UTC(year!, number! - 1 + delta, 1)).toISOString().slice(0, 7)
}

export const nextMonthStart = (month: string) => `${shiftMonth(month, 1)}-01`
