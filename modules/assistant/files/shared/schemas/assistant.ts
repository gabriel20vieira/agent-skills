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
