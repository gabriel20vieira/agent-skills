import { char, double, foreignKey, index, int, json, mediumtext, mysqlTable, timestamp, varchar } from "drizzle-orm/mysql-core"
import type { AssistantProposal, AssistantSegment, ProposalField, ProposalState } from "#shared/utils/assistant"
import { users } from "./users"

// Foreign keys are named by hand: the generated names exceed MySQL's 64-character limit.

export const assistantConversations = mysqlTable("assistant_conversations", {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
}, table => [
    index("assistant_conversations_user_idx").on(table.userId, table.updatedAt),
    foreignKey({ name: "assistant_conversations_user_fk", columns: [table.userId], foreignColumns: [users.id] }).onDelete("cascade"),
])

/** The model-facing transcript: user, assistant (with tool calls), tool results, system notes. */
export const assistantMessages = mysqlTable("assistant_messages", {
    id: int("id").autoincrement().primaryKey(),
    conversationId: int("conversation_id").notNull(),
    role: varchar("role", { length: 16 }).$type<"user" | "assistant" | "tool" | "system">().notNull(),
    content: mediumtext("content").notNull(),
    toolCalls: json("tool_calls").$type<{ id: string, name: string, arguments: Record<string, unknown> }[]>(),
    toolCallId: varchar("tool_call_id", { length: 64 }),
    /** The reply as the page shows it (reasoning, tools, cards, charts), on the turn's last assistant message. */
    segments: json("segments").$type<AssistantSegment[]>(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
}, table => [
    index("assistant_messages_conversation_idx").on(table.conversationId, table.id),
    foreignKey({ name: "assistant_messages_conversation_fk", columns: [table.conversationId], foreignColumns: [assistantConversations.id] }).onDelete("cascade"),
])

export const assistantProposals = mysqlTable("assistant_proposals", {
    id: int("id").autoincrement().primaryKey(),
    conversationId: int("conversation_id").notNull(),
    userId: int("user_id").notNull(),
    tool: varchar("tool", { length: 64 }).notNull(),
    args: json("args").$type<Record<string, unknown>>().notNull(),
    title: varchar("title", { length: 120 }),
    summary: varchar("summary", { length: 500 }).notNull(),
    fields: json("fields").$type<ProposalField[]>(),
    /** 1 when proposed; +1 each time the assistant revises it while still pending. */
    version: int("version").notNull().default(1),
    /** The summary before the last revision, to show what changed. */
    previousSummary: varchar("previous_summary", { length: 500 }),
    request: json("request").$type<AssistantProposal["request"]>().notNull(),
    state: varchar("state", { length: 16 }).$type<ProposalState>().notNull().default("pending"),
    resultId: varchar("result_id", { length: 64 }),
    /** Error code of a change that failed. */
    error: varchar("error", { length: 200 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
}, table => [
    index("assistant_proposals_conversation_idx").on(table.conversationId),
    foreignKey({ name: "assistant_proposals_conversation_fk", columns: [table.conversationId], foreignColumns: [assistantConversations.id] }).onDelete("cascade"),
    foreignKey({ name: "assistant_proposals_user_fk", columns: [table.userId], foreignColumns: [users.id] }).onDelete("cascade"),
])

/**
 * What each model call cost, per company and month. No foreign keys: deleting a conversation,
 * a person or a company must not give the month's money back.
 */
export const assistantUsage = mysqlTable("assistant_usage", {
    id: int("id").autoincrement().primaryKey(),
    /** 0: the app itself (no tenancy module, or a person without a company). */
    companyId: int("company_id").notNull(),
    userId: int("user_id").notNull(),
    conversationId: int("conversation_id").notNull(),
    kind: varchar("kind", { length: 16 }).$type<"chat" | "title">().notNull(),
    /** YYYY-MM in the app's time zone. */
    month: char("month", { length: 7 }).notNull(),
    model: varchar("model", { length: 100 }).notNull(),
    inputTokens: int("input_tokens").notNull(),
    outputTokens: int("output_tokens").notNull(),
    /** Millionths of a euro, at the exchange rate of that day. */
    costMicroEur: int("cost_micro_eur").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
}, table => [
    index("assistant_usage_company_idx").on(table.companyId, table.month),
    index("assistant_usage_month_idx").on(table.month),
])

/** Companies with a limit of their own; the others use the setting assistant.monthlyLimitEur. */
export const assistantLimits = mysqlTable("assistant_limits", {
    companyId: int("company_id").primaryKey(),
    monthlyLimitEur: double("monthly_limit_eur").notNull(),
})
