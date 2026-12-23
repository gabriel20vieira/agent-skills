import { and, asc, count, desc, eq, inArray, lte, sql } from "drizzle-orm"
import type { AssistantMessageView, AssistantProposal, AssistantSegment, ProposalField, ProposalState } from "#shared/utils/assistant"
import { reviseFields } from "#shared/utils/assistant"
import { assistantConversations, assistantMessages, assistantProposals } from "../db/schema"
import type { ChatMessage, ToolCall } from "../assistant/provider"

export async function listConversations(userId: number) {
    return useDb().select({ id: assistantConversations.id, title: assistantConversations.title, updatedAt: assistantConversations.updatedAt })
        .from(assistantConversations)
        .where(eq(assistantConversations.userId, userId))
        .orderBy(desc(assistantConversations.updatedAt), desc(assistantConversations.id))
        .limit(100)
}

/** Only the owner sees a conversation; anyone else gets 404. */
export async function getOwnConversation(userId: number, id: number) {
    const [row] = await useDb().select().from(assistantConversations)
        .where(and(eq(assistantConversations.id, id), eq(assistantConversations.userId, userId))).limit(1)
    if (!row) throw fail(404, "assistant.not_found")
    return row
}

export async function createConversation(userId: number, firstMessage: string) {
    const title = firstMessage.replace(/\s+/g, " ").slice(0, 80)
    const [result] = await useDb().insert(assistantConversations).values({ userId, title }).$returningId()
    return result!.id
}

export async function deleteConversation(userId: number, id: number) {
    await getOwnConversation(userId, id)
    await useDb().delete(assistantConversations).where(eq(assistantConversations.id, id))
}

/** Stores one transcript message (provider raw blocks are never stored) and returns its id. */
export async function appendMessage(conversationId: number, message: ChatMessage): Promise<number> {
    const [result] = await useDb().insert(assistantMessages).values({
        conversationId,
        role: message.role,
        content: message.content,
        toolCalls: message.toolCalls?.length ? message.toolCalls : null,
        toolCallId: message.toolCallId ?? null,
    }).$returningId()
    await useDb().update(assistantConversations).set({ updatedAt: new Date() }).where(eq(assistantConversations.id, conversationId))
    return result!.id
}

export async function setSegments(messageId: number, segments: AssistantSegment[]) {
    await useDb().update(assistantMessages).set({ segments }).where(eq(assistantMessages.id, messageId))
}

export async function setTitle(conversationId: number, title: string) {
    await useDb().update(assistantConversations).set({ title: title.slice(0, 200) }).where(eq(assistantConversations.id, conversationId))
}

/** The transcript as the model sees it (last 40 messages). */
export async function loadTranscript(conversationId: number): Promise<ChatMessage[]> {
    const rows = await useDb().select().from(assistantMessages)
        .where(eq(assistantMessages.conversationId, conversationId))
        .orderBy(desc(assistantMessages.id)).limit(40)
    return rows.reverse().map(row => ({
        role: row.role,
        content: row.content,
        toolCalls: (row.toolCalls ?? undefined) as ToolCall[] | undefined,
        toolCallId: row.toolCallId ?? undefined,
    }))
}

/**
 * What the page shows: one entry per user message and one per assistant reply (system notes
 * are for the model). A reply recorded with segments is shown once, from its last message;
 * the text of the turn's earlier model calls is already inside those segments.
 */
export async function conversationView(userId: number, id: number) {
    const conversation = await getOwnConversation(userId, id)
    const rows = await useDb().select().from(assistantMessages)
        .where(and(eq(assistantMessages.conversationId, id), inArray(assistantMessages.role, ["user", "assistant"])))
        .orderBy(asc(assistantMessages.id))
    const messages: AssistantMessageView[] = []
    let turn: typeof rows = []
    const flush = () => {
        const recorded = turn.findLast(row => row.segments?.length)
        const shown = recorded ? [recorded] : turn.filter(row => row.content.trim())
        for (const row of shown) {
            const content = recorded ? turn.map(item => item.content).join("") : row.content
            messages.push({ id: row.id, role: "assistant", content, ...(row.segments?.length ? { segments: row.segments } : {}), createdAt: row.createdAt.toISOString() })
        }
        turn = []
    }
    for (const row of rows) {
        if (row.role === "assistant") {
            turn.push(row)
            continue
        }
        flush()
        if (row.content.trim()) messages.push({ id: row.id, role: "user", content: row.content, createdAt: row.createdAt.toISOString() })
    }
    flush()
    const proposals = await useDb().select().from(assistantProposals)
        .where(eq(assistantProposals.conversationId, id)).orderBy(asc(assistantProposals.id))
    return { id: conversation.id, title: conversation.title, messages, proposals: proposals.map((row, index) => toProposal(row, index + 1)) }
}

type ProposalRow = typeof assistantProposals.$inferSelect

/** What a propose_* tool returns: the card, and the REST call behind it. */
export interface ProposalDraft {
    title?: string
    summary: string
    fields?: Pick<ProposalField, "label" | "value" | "current">[]
    request: AssistantProposal["request"]
}

export function toProposal(row: ProposalRow, number: number): AssistantProposal {
    return {
        id: row.id,
        number,
        tool: row.tool,
        title: row.title,
        summary: row.summary,
        fields: row.fields ?? [],
        state: row.state,
        request: row.request,
        version: row.version,
        previousSummary: row.previousSummary,
        error: row.error,
    }
}

/** Position of a card in its conversation. Cards are only deleted with the conversation, so it never changes. */
export async function proposalNumber(row: Pick<ProposalRow, "id" | "conversationId">) {
    const [result] = await useDb().select({ total: count() }).from(assistantProposals)
        .where(and(eq(assistantProposals.conversationId, row.conversationId), lte(assistantProposals.id, row.id)))
    return result!.total
}

/** The card the model calls "#n" in this conversation. */
export async function findProposalByNumber(userId: number, conversationId: number, number: number) {
    const [row] = await useDb().select().from(assistantProposals)
        .where(and(eq(assistantProposals.conversationId, conversationId), eq(assistantProposals.userId, userId)))
        .orderBy(asc(assistantProposals.id)).limit(1).offset(number - 1)
    return row ?? null
}

export async function createProposal(input: { conversationId: number, userId: number, tool: string, args: Record<string, unknown>, draft: ProposalDraft }) {
    const { draft, ...owner } = input
    const [result] = await useDb().insert(assistantProposals).values({
        ...owner,
        title: draft.title ?? null,
        summary: draft.summary,
        fields: draft.fields ?? null,
        request: draft.request,
        state: "pending",
    }).$returningId()
    return getProposal(input.userId, result!.id)
}

/**
 * The assistant changes a card it made while the user has not acted on it. The update only
 * applies to the pending version it was computed from, so a card being accepted or already
 * handled never changes under the user. Null when it can no longer change.
 */
export async function reviseProposal(current: ProposalRow, args: Record<string, unknown>, draft: ProposalDraft) {
    const [result] = await useDb().update(assistantProposals)
        .set({
            args,
            title: draft.title ?? null,
            summary: draft.summary,
            fields: draft.fields ? reviseFields(current.fields ?? [], draft.fields) : null,
            request: draft.request,
            previousSummary: current.summary,
            version: sql`${assistantProposals.version} + 1`,
        })
        .where(and(eq(assistantProposals.id, current.id), eq(assistantProposals.state, "pending"), eq(assistantProposals.version, current.version)))
    if (result.affectedRows !== 1) return null
    realtime.publishToUser(current.userId, "assistant.proposal_updated", { id: current.id })
    return getProposal(current.userId, current.id)
}

export async function getProposal(userId: number, id: number) {
    const [row] = await useDb().select().from(assistantProposals)
        .where(and(eq(assistantProposals.id, id), eq(assistantProposals.userId, userId))).limit(1)
    if (!row) throw fail(404, "assistant.proposal_not_found")
    return row
}

/**
 * Atomic state change: only succeeds when the proposal is still in `from`, so two tabs
 * (or a double click) cannot both run it. 409 otherwise. With `version`, it must also be
 * the version the user saw: the assistant may have revised the card since.
 */
export async function transitionProposal(userId: number, id: number, from: ProposalState, to: ProposalState, extra: { version?: number, resultId?: string, error?: string } = {}) {
    const { version, ...values } = extra
    const [result] = await useDb().update(assistantProposals)
        .set({ state: to, ...values })
        .where(and(
            eq(assistantProposals.id, id),
            eq(assistantProposals.userId, userId),
            eq(assistantProposals.state, from),
            version === undefined ? undefined : eq(assistantProposals.version, version),
        ))
    if (result.affectedRows !== 1) {
        const row = await getProposal(userId, id)
        if (row.state === from) throw fail(409, "assistant.proposal_changed")
        throw fail(409, "assistant.proposal_handled")
    }
    realtime.publishToUser(userId, "assistant.proposal_updated", { id })
}
