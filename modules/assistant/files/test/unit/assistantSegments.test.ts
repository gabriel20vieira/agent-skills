import { describe, expect, it } from "vitest"
import type { AssistantSegment } from "#shared/utils/assistant"
import { applyEvent, groupSegments, nextMonthStart, normalizeChart, reviseFields, shiftMonth, THINKING_MAX_CHARS, usagePercent, wordDiff } from "#shared/utils/assistant"

const proposal = {
    id: 7,
    number: 1,
    tool: "propose_note",
    title: null,
    summary: "New note",
    fields: [],
    state: "pending" as const,
    request: { method: "POST" as const, url: "/api/notes" },
    version: 1,
    previousSummary: null,
    error: null,
}

describe("applyEvent", () => {
    it("merges consecutive deltas and records reasoning times", () => {
        const segments: AssistantSegment[] = []
        applyEvent(segments, { type: "thinking", text: "Let me " }, 10)
        applyEvent(segments, { type: "thinking", text: "check." }, 900)
        applyEvent(segments, { type: "text", text: "Hello" }, 950)
        applyEvent(segments, { type: "text", text: " there" }, 960)
        expect(segments).toEqual([
            { type: "thinking", text: "Let me check.", start: 10, end: 900 },
            { type: "text", text: "Hello there" },
        ])
    })

    it("closes the tool that finished and records proposals and charts in order", () => {
        const segments: AssistantSegment[] = []
        applyEvent(segments, { type: "tool", name: "list_notes", status: "running" }, 100)
        applyEvent(segments, { type: "tool", name: "list_notes", status: "done" }, 400)
        applyEvent(segments, { type: "proposal", proposal }, 500)
        applyEvent(segments, { type: "chart", chart: { type: "bar", title: "T", categories: [], series: [] } }, 600)
        expect(segments).toEqual([
            { type: "tool", name: "list_notes", start: 100, end: 400, done: true },
            { type: "proposal", id: 7 },
            { type: "chart", chart: { type: "bar", title: "T", categories: [], series: [] } },
        ])
    })

    it("stops storing reasoning past the cap", () => {
        const segments: AssistantSegment[] = []
        applyEvent(segments, { type: "thinking", text: "x".repeat(THINKING_MAX_CHARS - 2) }, 0)
        applyEvent(segments, { type: "text", text: "a" }, 1)
        applyEvent(segments, { type: "thinking", text: "yyyy" }, 2)
        const stored = segments.filter(segment => segment.type === "thinking").map(segment => segment.text).join("")
        expect(stored.length).toBe(THINKING_MAX_CHARS)
    })
})

describe("groupSegments", () => {
    it("puts consecutive reasoning and tools in one block and drops empty text", () => {
        const groups = groupSegments([
            { type: "thinking", text: "a", start: 0, end: 1 },
            { type: "tool", name: "list_notes", start: 1, end: 2, done: true },
            { type: "text", text: "  " },
            { type: "text", text: "Answer" },
            { type: "proposal", id: 1 },
            { type: "thinking", text: "b", start: 3, end: 4 },
        ])
        expect(groups.map(group => group.kind)).toEqual(["think", "segment", "segment", "think"])
        expect(groups[0]).toMatchObject({ kind: "think", items: [{ type: "thinking" }, { type: "tool" }] })
    })
})

describe("normalizeChart", () => {
    it("aligns series to categories and replaces bad numbers", () => {
        const chart = normalizeChart({
            type: "nope" as never,
            title: "Notes",
            categories: ["Jan", "Feb", "Mar"],
            series: [{ name: "Notes", data: [1, Number.NaN] }],
            unit: "€",
        })
        expect(chart).toEqual({ type: "column", title: "Notes", categories: ["Jan", "Feb", "Mar"], series: [{ name: "Notes", data: [1, 0, 0] }], unit: "€" })
    })
})

describe("revised proposals", () => {
    it("records a revision as a line pointing at the card", () => {
        const segments: AssistantSegment[] = []
        applyEvent(segments, { type: "proposal_revised", proposal: { ...proposal, version: 2, previousSummary: "Old" } }, 0)
        expect(segments).toEqual([{ type: "proposal", id: 7, revised: true }])
    })

    it("keeps the previous value only in the fields that changed", () => {
        const first = reviseFields(
            [{ label: "Name", value: "Candle" }, { label: "Price", value: "14", current: "10" }, { label: "Note", value: "Gift" }],
            [{ label: "Name", value: "Candle" }, { label: "Price", value: "12", current: "10" }, { label: "Stock", value: "3" }],
        )
        expect(first).toEqual([
            { label: "Name", value: "Candle" },
            { label: "Price", value: "12", current: "10", previous: "14" },
            { label: "Stock", value: "3", previous: "—" },
            { label: "Note", value: "—", previous: "Gift" },
        ])
        // A second revision compares with the last one, and forgets the field that was dropped.
        expect(reviseFields(first, [{ label: "Name", value: "Candle" }, { label: "Price", value: "12", current: "10" }, { label: "Stock", value: "3" }])).toEqual([
            { label: "Name", value: "Candle" },
            { label: "Price", value: "12", current: "10" },
            { label: "Stock", value: "3" },
        ])
    })

    it("marks the words a revision removed and added in a summary", () => {
        expect(wordDiff("Sell 1 vase at 18 € online", "Sell 1 vase at 20 € online")).toEqual([
            { text: "Sell 1 vase at ", change: "same" },
            { text: "18 ", change: "removed" },
            { text: "20 ", change: "added" },
            { text: "€ online", change: "same" },
        ])
        expect(wordDiff("same", "same")).toEqual([{ text: "same", change: "same" }])
    })
})

describe("monthly use", () => {
    it("says 100% only when the limit is reached", () => {
        expect(usagePercent(0, 20)).toBe(0)
        expect(usagePercent(19.99, 20)).toBe(99)
        expect(usagePercent(20, 20)).toBe(100)
        expect(usagePercent(25, 20)).toBe(100)
        expect(usagePercent(0, 0)).toBe(100)
    })

    it("moves between months across years", () => {
        expect(shiftMonth("2027-01", -1)).toBe("2026-12")
        expect(nextMonthStart("2026-12")).toBe("2027-01-01")
    })
})
