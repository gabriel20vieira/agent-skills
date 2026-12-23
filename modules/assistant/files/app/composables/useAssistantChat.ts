import type { AssistantMessageView, AssistantProposal, AssistantSegment, AssistantStreamEvent } from "#shared/utils/assistant"
import { applyEvent, errorWithCode } from "#shared/utils/assistant"

/** One bubble in the page: a user message, or an assistant reply made of segments. */
export interface ChatEntry {
    key: string
    role: "user" | "assistant"
    content: string
    segments: AssistantSegment[]
    /** Live only: while the reply streams, and the wall-clock time it was sent. */
    streaming?: boolean
    sentAt?: number
}

interface ConversationView {
    id: number
    title: string
    messages: AssistantMessageView[]
    proposals: AssistantProposal[]
}

/** Reads a server-sent-events body and yields each `data:` payload as JSON. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<AssistantStreamEvent> {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buffer = ""
    for (;;) {
        const { value, done } = await reader.read()
        if (done) return
        buffer += decoder.decode(value, { stream: true })
        let end: number
        while ((end = buffer.indexOf("\n\n")) >= 0) {
            const block = buffer.slice(0, end)
            buffer = buffer.slice(end + 2)
            const data = block.split("\n").filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n")
            if (data) yield JSON.parse(data) as AssistantStreamEvent
        }
    }
}

/**
 * One assistant conversation: send messages (streamed as reasoning, text, tool steps,
 * proposal cards and charts), and accept or reject the cards. Accepting = claim (of the
 * version on screen) -> the normal REST call -> settle.
 */
export function useAssistantChat(options: { onTitle?: (id: number, title: string) => void } = {}) {
    const api = useApi()
    const errorMessage = useErrorMessage()

    const conversationId = ref<number | null>(null)
    const entries = ref<ChatEntry[]>([])
    const proposals = ref<Record<number, AssistantProposal>>({})
    const streaming = ref(false)
    /** The card whose acceptance was refused because the assistant had revised it. */
    const changedId = ref<number | null>(null)
    const error = ref("")
    let controller: AbortController | null = null

    function reset() {
        controller?.abort()
        conversationId.value = null
        entries.value = []
        proposals.value = {}
        changedId.value = null
        error.value = ""
    }

    async function load(id: number) {
        reset()
        const view = await api<ConversationView>(`/api/assistant/conversations/${id}`)
        conversationId.value = view.id
        entries.value = view.messages.map(message => ({
            key: `m${message.id}`,
            role: message.role,
            content: message.content,
            segments: message.segments ?? (message.role === "assistant" ? [{ type: "text", text: message.content }] : []),
        }))
        proposals.value = byId(view.proposals)
    }

    const byId = (list: AssistantProposal[]) => Object.fromEntries(list.map(proposal => [proposal.id, proposal]))

    async function refreshProposals() {
        const id = conversationId.value
        if (!id) return
        const view = await api<ConversationView>(`/api/assistant/conversations/${id}`)
        if (conversationId.value === id) proposals.value = byId(view.proposals)
    }

    async function send(text: string) {
        if (streaming.value || !text.trim()) return
        error.value = ""
        streaming.value = true
        entries.value.push({ key: `u${Date.now()}`, role: "user", content: text, segments: [] })
        const reply = reactive<ChatEntry>({ key: `a${Date.now()}`, role: "assistant", content: "", segments: [], streaming: true, sentAt: Date.now() })
        entries.value.push(reply)
        controller = new AbortController()
        try {
            const response = await fetch("/api/assistant/chat", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ conversationId: conversationId.value ?? undefined, message: text }),
                signal: controller.signal,
            })
            if (!response.ok || !response.body) {
                const body = await response.json().catch(() => null)
                throw { data: body, statusCode: response.status }
            }
            for await (const event of readEvents(response.body)) {
                if (event.type === "conversation") conversationId.value = event.id
                else if (event.type === "proposal" || event.type === "proposal_revised") proposals.value[event.proposal.id] = event.proposal
                else if (event.type === "title") options.onTitle?.(event.id, event.title)
                else if (event.type === "error") error.value = errorMessage(errorWithCode(event.code))
                applyEvent(reply.segments, event, Date.now() - reply.sentAt!)
                if (event.type === "text") reply.content += event.text
            }
        }
        catch (caught) {
            if ((caught as Error)?.name !== "AbortError") error.value = errorMessage(caught)
        }
        finally {
            reply.streaming = false
            if (!reply.segments.length) entries.value = entries.value.filter(entry => entry.key !== reply.key)
            streaming.value = false
            controller = null
        }
    }

    function stop() {
        controller?.abort()
    }

    function update(proposal: AssistantProposal, state: AssistantProposal["state"], error: string | null = null) {
        proposals.value[proposal.id] = { ...proposal, state, error }
    }

    /** Runs a card. "changed": nothing was done, the card now shows the assistant's newer version. */
    async function accept(proposal: AssistantProposal): Promise<"done" | "failed" | "changed"> {
        changedId.value = null
        let claimed: AssistantProposal
        try {
            claimed = await api<AssistantProposal>(`/api/assistant/proposals/${proposal.id}/claim`, { method: "POST", body: { version: proposal.version } })
        }
        catch (caught) {
            await refreshProposals().catch(() => {})
            if (extractApiError(caught).code !== "assistant.proposal_changed") throw caught
            changedId.value = proposal.id
            return "changed"
        }
        update(claimed, "claimed")
        let result: { ok: boolean, resultId?: number | string, error?: string }
        try {
            const response = await api<{ id?: number | string } | null>(claimed.request.url, {
                method: claimed.request.method,
                body: claimed.request.body as Record<string, unknown> | undefined,
            })
            result = { ok: true, resultId: response?.id }
        }
        catch (caught) {
            result = { ok: false, error: extractApiError(caught).code }
        }
        const settled = await api<{ state: "done" | "failed" }>(`/api/assistant/proposals/${proposal.id}/settle`, { method: "POST", body: result })
        update(claimed, settled.state, result.error ?? null)
        return settled.state
    }

    /** Accepts the cards waiting right now, in the order they were made; stops at the first that is not done. */
    async function acceptAll() {
        const waiting = Object.values(proposals.value).filter(proposal => proposal.state === "pending").sort((a, b) => a.number - b.number)
        let done = 0
        for (const proposal of waiting) {
            if (await accept(proposal) !== "done") return { done, total: waiting.length, stoppedAt: proposal }
            done++
        }
        return { done, total: waiting.length, stoppedAt: null }
    }

    async function reject(proposal: AssistantProposal) {
        try {
            await api(`/api/assistant/proposals/${proposal.id}/reject`, { method: "POST" })
        }
        catch (caught) {
            await refreshProposals().catch(() => {})
            throw caught
        }
        update(proposals.value[proposal.id] ?? proposal, "rejected")
    }

    return { conversationId, entries, proposals, changedId, streaming, error, reset, load, send, stop, accept, acceptAll, reject }
}
