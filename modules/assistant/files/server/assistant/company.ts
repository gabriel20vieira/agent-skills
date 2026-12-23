import type { H3Event } from "h3"

/**
 * The company an AI cost is charged to. Without the tenancy module the whole app is one company (id 0). Projects with tenancy replace this
 * file with `modules/assistant/with-tenancy` (see the web-assistant skill).
 */
export async function assistantCompanyId(_event: H3Event, _user: AuthUser): Promise<number> {
    return 0
}

/** Every company, for the admin's list. Empty: there is only the app. */
export async function listAssistantCompanies(): Promise<{ id: number, name: string }[]> {
    return []
}
