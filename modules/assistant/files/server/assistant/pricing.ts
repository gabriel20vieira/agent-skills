/** Tokens of one model call (or of one attempt, when a fallback model also ran). */
export interface ModelUsage {
    model: string
    inputTokens: number
    outputTokens: number
    cacheReadTokens?: number
    cacheWriteTokens?: number
    /** Runs on the project's own machine (Ollama): counted, but costs nothing. */
    selfHosted?: boolean
}

/**
 * Anthropic list prices in USD per million tokens: input, output, cache read (a 5-minute cache
 * write is 1.25x input). The API does not report prices, so a new model needs its row:
 * https://platform.claude.com/docs/en/about-claude/pricing
 */
const PRICES: Record<string, readonly [input: number, output: number, cacheRead: number]> = {
    "claude-fable-5-2": [8, 40, 0.2],
    "claude-fable-5-1": [10, 50, 0.25],
    "claude-fable-5": [10, 50, 1],
    "claude-opus-5-6": [4, 20, 0.2],
    "claude-opus-5-5": [4, 20, 0.2],
    "claude-opus-5": [5, 25, 0.5],
    "claude-opus-4-8": [5, 25, 0.5],
    "claude-opus-4-7": [5, 25, 0.5],
    "claude-opus-4-6": [5, 25, 0.5],
    "claude-opus-4-5": [5, 25, 0.5],
    "claude-sonnet-5-6": [2, 10, 0.1],
    "claude-sonnet-5-5": [2, 10, 0.1],
    "claude-sonnet-5": [2, 10, 0.2],
    "claude-sonnet-4-6": [3, 15, 0.3],
    "claude-haiku-5-5": [0.1, 0.5, 0.01],
    "claude-haiku-4-5": [1, 5, 0.1],
    // The simulated provider, priced so that tests and demos have something to count.
    "fake": [4, 20, 0.2],
}
/** Haiku 5.5 costs more when the whole prompt is over 100,000 tokens. */
const HAIKU_LONG = [0.5, 2.5, 0.05] as const
/** A model without a row: the dearest one, so the cost is never understated. */
const UNKNOWN = [10, 50, 1] as const

export function costUsd(usage: ModelUsage): number {
    if (usage.selfHosted) return 0
    const { inputTokens, outputTokens, cacheReadTokens = 0, cacheWriteTokens = 0 } = usage
    const id = usage.model.replace(/-\d{8}$/, "")
    const isLong = id === "claude-haiku-5-5" && inputTokens + cacheReadTokens + cacheWriteTokens > 100_000
    const [input, output, cacheRead] = isLong ? HAIKU_LONG : (PRICES[id] ?? UNKNOWN)
    return (inputTokens * input + outputTokens * output + cacheReadTokens * cacheRead + cacheWriteTokens * input * 1.25) / 1_000_000
}
