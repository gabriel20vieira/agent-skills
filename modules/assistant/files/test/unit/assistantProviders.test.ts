import { describe, expect, it } from "vitest"
import { costUsd } from "../../server/assistant/pricing"
import { toAnthropic, toUsages } from "../../server/assistant/providers/anthropicMessages"
import { ollamaUsage, parseOllamaLine, toOllama } from "../../server/assistant/providers/ollamaStream"
import type { ChatMessage } from "../../server/assistant/provider"

describe("toAnthropic", () => {
    it("lifts leading system messages and turns later ones into user notes", () => {
        const { system, messages } = toAnthropic([
            { role: "system", content: "Base" },
            { role: "user", content: "Hi" },
            { role: "assistant", content: "Hello" },
            { role: "system", content: "The user accepted proposal 3." },
            { role: "user", content: "Thanks" },
        ])
        expect(system).toBe("Base")
        expect(messages).toEqual([
            { role: "user", content: [{ type: "text", text: "Hi" }] },
            { role: "assistant", content: [{ type: "text", text: "Hello" }] },
            { role: "user", content: [{ type: "text", text: "Note from the app: The user accepted proposal 3." }, { type: "text", text: "Thanks" }] },
        ])
    })

    it("pairs tool results by id, closes unanswered calls and drops stray results", () => {
        const history: ChatMessage[] = [
            { role: "tool", content: "{\"orphan\":true}", toolCallId: "gone" },
            { role: "user", content: "List" },
            { role: "assistant", content: "", toolCalls: [{ id: "a", name: "list_notes", arguments: {} }, { id: "b", name: "list_notes", arguments: {} }] },
            { role: "tool", content: "[]", toolCallId: "a" },
            { role: "user", content: "Next" },
        ]
        const { messages } = toAnthropic(history)
        expect(messages).toEqual([
            { role: "user", content: [{ type: "text", text: "List" }] },
            {
                role: "assistant",
                content: [
                    { type: "tool_use", id: "a", name: "list_notes", input: {} },
                    { type: "tool_use", id: "b", name: "list_notes", input: {} },
                ],
            },
            {
                role: "user",
                content: [
                    { type: "tool_result", tool_use_id: "a", content: "[]" },
                    { type: "tool_result", tool_use_id: "b", content: "Interrupted.", is_error: true },
                    { type: "text", text: "Next" },
                ],
            },
        ])
    })

    it("replays this request's raw blocks untouched and replaces invalid tool ids", () => {
        const raw = [{ type: "thinking", thinking: "", signature: "sig" }, { type: "tool_use", id: "toolu_1", name: "list_notes", input: {} }]
        const { messages } = toAnthropic([
            { role: "user", content: "Earlier" },
            { role: "assistant", content: "", toolCalls: [{ id: "bad id!", name: "list_notes", arguments: {} }] },
            { role: "tool", content: "[]", toolCallId: "bad id!" },
            { role: "user", content: "Now" },
            { role: "assistant", content: "", toolCalls: [{ id: "toolu_1", name: "list_notes", arguments: {} }], raw },
            { role: "tool", content: "[1]", toolCallId: "toolu_1" },
        ])
        expect(messages[1]).toEqual({ role: "assistant", content: [{ type: "tool_use", id: "call_1", name: "list_notes", input: {} }] })
        expect(messages[2]).toMatchObject({ role: "user", content: [{ type: "tool_result", tool_use_id: "call_1" }, { type: "text", text: "Now" }] })
        expect(messages[3]).toEqual({ role: "assistant", content: raw })
        expect(messages[4]).toEqual({ role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_1", content: "[1]" }] })
    })
})

describe("ollama stream", () => {
    it("splits a line into reasoning, text and tool calls", () => {
        const line = JSON.stringify({ message: { thinking: "hm", content: "Hi", tool_calls: [{ function: { name: "list_notes", arguments: "{\"search\":\"a\"}" } }] } })
        expect(parseOllamaLine(line, () => "id-1")).toEqual([
            { type: "thinking", text: "hm" },
            { type: "text", text: "Hi" },
            { type: "tool_calls", calls: [{ id: "id-1", name: "list_notes", arguments: { search: "a" } }] },
        ])
    })

    it("throws the error Ollama reports", () => {
        expect(() => parseOllamaLine(JSON.stringify({ error: "model not found" }), () => "x")).toThrow("model not found")
    })

    it("never sends raw provider blocks to Ollama", () => {
        expect(toOllama([{ role: "assistant", content: "x", raw: [{ type: "thinking" }] }])).toEqual([{ role: "assistant", content: "x" }])
    })
})

describe("usage and cost", () => {
    const tokens = (input_tokens: number, output_tokens: number) => ({ input_tokens, output_tokens, cache_read_input_tokens: 0, cache_creation_input_tokens: null })

    it("prices input, output and cache at the model's rates", () => {
        expect(costUsd({ model: "claude-opus-5-5", inputTokens: 1_000_000, outputTokens: 100_000 })).toBeCloseTo(6)
        expect(costUsd({ model: "claude-opus-5-5", inputTokens: 0, outputTokens: 0, cacheReadTokens: 1_000_000, cacheWriteTokens: 1_000_000 })).toBeCloseTo(5.2)
        expect(costUsd({ model: "claude-haiku-4-5-20251001", inputTokens: 1_000_000, outputTokens: 0 })).toBeCloseTo(1)
    })

    it("uses the long-prompt price of Haiku 5.5, the dearest for an unknown model, and none for Ollama", () => {
        expect(costUsd({ model: "claude-haiku-5-5", inputTokens: 100_000, outputTokens: 0 })).toBeCloseTo(0.01)
        expect(costUsd({ model: "claude-haiku-5-5", inputTokens: 60_000, outputTokens: 0, cacheReadTokens: 60_000 })).toBeCloseTo(0.033)
        expect(costUsd({ model: "claude-next", inputTokens: 1_000_000, outputTokens: 0 })).toBeCloseTo(10)
        expect(costUsd(ollamaUsage("llama3.1", { done: true, prompt_eval_count: 500, eval_count: 50 })!)).toBe(0)
        expect(ollamaUsage("llama3.1", { message: { content: "Hi" } })).toBeNull()
    })

    it("counts every attempt of a call that fell back to another model", () => {
        expect(toUsages("claude-opus-5-5", tokens(10, 5))).toMatchObject([{ model: "claude-opus-5-5", inputTokens: 10, outputTokens: 5 }])
        const usages = toUsages("claude-opus-4-8", {
            ...tokens(412, 264),
            iterations: [
                { type: "message", model: "claude-opus-5-5", ...tokens(535, 20), cache_creation: null },
                { type: "fallback_message", model: "claude-opus-4-8", ...tokens(412, 264), cache_creation: null },
            ] as never,
        })
        expect(usages.map(usage => [usage.model, usage.inputTokens, usage.outputTokens])).toEqual([["claude-opus-5-5", 535, 20], ["claude-opus-4-8", 412, 264]])
    })
})
