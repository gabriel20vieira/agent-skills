import { getProposal, proposalNumber, toProposal, transitionProposal } from "../../../../services/assistant"
import { proposalClaimSchema } from "#shared/schemas/assistant"

/**
 * Step 1 of accepting a card: pending -> claimed, atomically. 409 if it was already handled,
 * or if the assistant revised it after the version the user is looking at.
 */
export default defineEventHandler(async (event) => {
    const user = requireUser(event)
    assertPermission(user, "assistant", "read")
    const id = readIdParam(event, "assistant.proposal_not_found")
    const { version } = await readBodyWith(event, proposalClaimSchema)
    await transitionProposal(user.id, id, "pending", "claimed", { version })
    const row = await getProposal(user.id, id)
    return toProposal(row, await proposalNumber(row))
})
