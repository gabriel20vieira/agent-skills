import type { H3Event } from "h3"
import { asc } from "drizzle-orm"
import { organizations } from "../db/schema"
import { listMyOrganizations } from "../services/organizations"

/**
 * The company an AI cost is charged to: the active organisation, by the same rule as the switcher (the cookie, if still a member;
 * else the first). People in no organisation share the limit of company 0.
 */
export async function assistantCompanyId(event: H3Event, user: AuthUser): Promise<number> {
    const mine = await listMyOrganizations(user.id)
    const wanted = activeOrgId(event)
    return (mine.find(org => org.id === wanted) ?? mine[0])?.id ?? 0
}

/** Every company, for the admin's list. */
export async function listAssistantCompanies(): Promise<{ id: number, name: string }[]> {
    return useDb().select({ id: organizations.id, name: organizations.name }).from(organizations).orderBy(asc(organizations.name))
}
