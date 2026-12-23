import { z } from "zod"

export const assistantChatSchema = z.object({
    conversationId: z.number().int().positive().optional(),
    message: z.string().trim().min(1).max(4000),
})

/** The version on the user's screen: accepting an older one is refused. */
export const proposalClaimSchema = z.object({
    version: z.number().int().positive(),
})

export const proposalSettleSchema = z.object({
    ok: z.boolean(),
    /** Id of the record the REST call created or changed, when there is one. */
    resultId: z.union([z.number().int().positive(), z.string().max(64)]).optional(),
    error: z.string().max(200).optional(),
})

export const usageMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)

/** null: back to the default limit. 0: the company's assistant is off. */
export const companyLimitSchema = z.object({
    limitEur: z.number().min(0).max(100_000).nullable(),
})
