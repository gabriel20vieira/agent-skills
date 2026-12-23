import { setCompanyLimit } from "../../../../services/assistantUsage"
import { companyLimitSchema } from "#shared/schemas/assistant"

/** Only the platform's admin: a company never changes its own limit. */
export default defineEventHandler(async (event) => {
    assertPermission(requireUser(event), "settings", "manage")
    const companyId = Number(getRouterParam(event, "company"))
    if (!Number.isInteger(companyId) || companyId < 0) throw fail(404, "assistant.company_not_found")
    const { limitEur } = await readBodyWith(event, companyLimitSchema)
    await setCompanyLimit(companyId, limitEur)
    await audit(event, { action: "assistant.limit", resource: "assistant", resourceId: companyId, meta: { limitEur } })
    return { companyId, limitEur }
})
