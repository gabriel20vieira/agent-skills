import { currentMonth, usageByCompany } from "../../../services/assistantUsage"
import { usageMonthSchema } from "#shared/schemas/assistant"

/** Use and limit of every company in ?month=YYYY-MM (default: this month). */
export default defineEventHandler(async (event) => {
    assertPermission(requireUser(event), "settings", "manage")
    const month = usageMonthSchema.safeParse(getQuery(event).month)
    return usageByCompany(month.success ? month.data : currentMonth())
})
