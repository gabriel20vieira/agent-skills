// The local server of a refine session page, on 127.0.0.1 only. GET / renders the page from the JSON
// on each request; GET /_refine/state returns the state; POST /_refine/answer records an
// answer. Only same-origin JSON posts are accepted, so another site cannot write to the project.
import { createServer } from "node:http"

const MAX_BODY = 32 * 1024

function send(res, status, body, type = "text/plain; charset=utf-8") {
    res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" })
    res.end(body)
}

/** state(): { session, register }; render(): page HTML; answer(body): new state. */
export function startServer({ state, render, answer, port = 8790, host = "127.0.0.1" }) {
    const server = createServer((req, res) => {
        const path = (req.url ?? "/").split(/[?#]/)[0]
        try {
            if (path === "/" || path === "/index.html") {
                if (req.method !== "GET") return send(res, 405, "Method not allowed")
                return send(res, 200, render(), "text/html; charset=utf-8")
            }
            if (path === "/_refine/state") {
                if (req.method !== "GET") return send(res, 405, "Method not allowed")
                return send(res, 200, JSON.stringify(state()), "application/json; charset=utf-8")
            }
            if (path !== "/_refine/answer") return send(res, 404, "Not found")
        } catch (error) {
            return send(res, 500, String(error?.message ?? error))
        }
        if (req.method !== "POST") return send(res, 405, "Method not allowed")
        const origin = req.headers.origin
        if (origin && origin !== `http://${req.headers.host}`) return send(res, 403, "Forbidden")
        if (!String(req.headers["content-type"] ?? "").startsWith("application/json")) return send(res, 415, "JSON only")
        let body = ""
        let tooBig = false
        req.on("data", (chunk) => {
            if (tooBig) return
            body += chunk
            if (body.length > MAX_BODY) tooBig = true
        })
        req.on("end", () => {
            if (tooBig) return send(res, 413, "Too large")
            let value
            try {
                value = JSON.parse(body)
            } catch {
                return send(res, 400, "Invalid JSON")
            }
            if (!value || typeof value !== "object" || Array.isArray(value)) return send(res, 400, "Invalid body")
            try {
                send(res, 200, JSON.stringify(answer(value)), "application/json; charset=utf-8")
            } catch (error) {
                send(res, 400, String(error?.message ?? error))
            }
        })
    })
    return new Promise((resolvePromise, reject) => {
        server.once("error", reject)
        server.listen(port, host, () => {
            const actual = server.address().port
            resolvePromise({ server, port: actual, url: `http://${host}:${actual}/` })
        })
    })
}
