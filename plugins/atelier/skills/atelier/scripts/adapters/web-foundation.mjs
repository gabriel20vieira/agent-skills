// Adapter for projects built from the web-foundation Nuxt template: the nuxt-drizzle adapter with
// the template's profile (schema folder, server/services, shared permissions), plus its realtime
// events (realtime.publish on the /_ws hub).
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import * as nuxtDrizzle from "./nuxt-drizzle.mjs"

export const name = "web-foundation"
export const { parseColumns, routeOf, exportedSymbols } = nuxtDrizzle

/** The template's layout, as a project profile (scripts/project.mjs). */
export const PROFILE = {
    adapter: "web-foundation",
    schema: ["server/db/schema"],
    dialect: "mysql",
    logic: ["server/services"],
    permissions: { file: "shared/utils/permissions.ts", guard: "assertPermission" },
    migrations: { kind: "drizzle-kit", dir: "server/db/migrations" },
    components: { dir: "app/components", ui: "app/components/ui" },
}

export function detect(root) {
    return existsSync(join(root, "nuxt.config.ts")) && existsSync(join(root, "server", "db", "schema")) && existsSync(join(root, "shared", "utils", "permissions.ts"))
}

export const readTables = (root, profile = PROFILE) => nuxtDrizzle.readTables(root, profile)
export const readEndpoints = (root, profile = PROFILE) => nuxtDrizzle.readEndpoints(root, profile)
export const readPermissions = (root, profile = PROFILE) => nuxtDrizzle.readPermissions(root, profile).resources

export function readEvents(root) {
    const events = new Set()
    for (const path of nuxtDrizzle.walk(join(root, "server")).filter((file) => file.endsWith(".ts"))) {
        const text = readFileSync(path, "utf8")
        for (const match of text.matchAll(/realtime\.publish\([^,]+,\s*(?:"([^"]+)"|`([^`]+)`)/g)) {
            const event = match[1] ?? match[2]
            // notes.${event} with announce("created") calls: list each one.
            if (event.includes("${")) {
                const prefix = event.split("${")[0]
                for (const call of text.matchAll(/announce\(\s*"(\w+)"/g)) events.add(`${prefix}${call[1]}`)
            } else events.add(event)
        }
    }
    return [...events].sort().map((id) => ({ id }))
}

/** The project's current state in the blueprint's model. */
export function currentState(root, profile = PROFILE) {
    return { ...nuxtDrizzle.currentState(root, { ...PROFILE, ...profile }), events: readEvents(root) }
}
