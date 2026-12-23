import { assistantCompanyId } from "../../assistant/company"
import { usageView } from "../../services/assistantUsage"

/** This month's use and limit of the user's company. */
export default defineEventHandler(async (event) => {
    const user = requireUser(event)
    assertPermission(user, "assistant", "read")
    return usageView(await assistantCompanyId(event, user))
})
