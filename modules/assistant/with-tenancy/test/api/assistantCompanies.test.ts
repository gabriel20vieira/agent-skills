import { afterAll, describe, expect, it } from "vitest"
import { TEST_ENV } from "./database"
import { createClient, setBaseUrl } from "./helpers"
import { startApp } from "./server"

const app = await startApp("assistant_companies")
setBaseUrl(app.baseUrl)
afterAll(() => app.stop())

describe("assistant limits per company", () => {
    const admin = createClient()
    const alice = createClient()
    const bob = createClient()
    let acme = 0
    let bolt = 0

    const usage = async (client: typeof alice) => (await client.get("/api/assistant/usage")).data
    const say = (client: typeof alice) => client.post("/api/assistant/chat", { message: "hello" })

    it("charges each company for its own people", async () => {
        await admin.post("/api/auth/setup", { code: TEST_ENV.NUXT_SETUP_CODE, name: "Admin", email: "admin@example.test", password: "admin-password-123" })
        for (const [client, name] of [[alice, "alice"], [bob, "bob"]] as const) {
            await admin.post("/api/admin/users", { email: `${name}@example.test`, name, roles: ["user"], password: `${name}-password-123` })
            await client.post("/api/auth/login", { email: `${name}@example.test`, password: `${name}-password-123` })
        }
        await admin.put("/api/admin/settings/assistant.provider", { value: "fake" })
        await admin.put("/api/admin/settings/assistant.enabled", { value: true })
        acme = (await alice.post("/api/orgs", { name: "Acme" })).data.id
        bolt = (await bob.post("/api/orgs", { name: "Bolt" })).data.id
        await say(alice)
        expect((await usage(alice)).usedEur).toBeGreaterThan(0)
        expect((await usage(bob)).usedEur).toBe(0)
    })

    it("applies a company's own limit to that company only", async () => {
        expect((await admin.put(`/api/admin/assistant/limits/${acme}`, { limitEur: 0.01 })).status).toBe(200)
        expect((await say(alice)).code).toBe("assistant.limit_reached")
        expect(await usage(alice)).toMatchObject({ limitEur: 0.01, reached: true })
        expect((await say(bob)).status).toBe(200)
        expect(await usage(bob)).toMatchObject({ limitEur: 20, reached: false })
        const overview = (await admin.get("/api/admin/assistant/usage")).data
        expect(overview).toMatchObject({ hasCompanies: true })
        expect(overview.companies.map((company: any) => [company.id, company.name, company.ownLimitEur])).toEqual([[acme, "Acme", 0.01], [bolt, "Bolt", null]])
        expect((await alice.put(`/api/admin/assistant/limits/${acme}`, { limitEur: 1000 })).status).toBe(403)
    })

    it("follows the active company of someone in two", async () => {
        await alice.post(`/api/orgs/${acme}/members`, { email: "bob@example.test", role: "member" })
        await bob.put("/api/orgs/active", { orgId: acme })
        expect((await say(bob)).code).toBe("assistant.limit_reached")
        await bob.put("/api/orgs/active", { orgId: bolt })
        expect((await say(bob)).status).toBe(200)
    })

    it("goes back to the default limit, turns a company off with 0, and keeps a deleted company's use", async () => {
        await admin.put(`/api/admin/assistant/limits/${acme}`, { limitEur: null })
        expect((await say(alice)).status).toBe(200)
        await admin.put(`/api/admin/assistant/limits/${bolt}`, { limitEur: 0 })
        expect((await say(bob)).code).toBe("assistant.limit_reached")
        const before = (await admin.get("/api/admin/assistant/usage")).data.totalEur
        await alice.delete(`/api/orgs/${acme}`)
        const after = (await admin.get("/api/admin/assistant/usage")).data
        expect(after.totalEur).toBeCloseTo(before, 5)
        expect(after.companies).toContainEqual(expect.objectContaining({ id: acme, name: null }))
    })
})
