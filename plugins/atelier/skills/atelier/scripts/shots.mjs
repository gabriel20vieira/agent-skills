// Screenshots of a mock with the machine's Chrome, Edge or Chromium in headless mode: every
// variant (and, when asked, every theme), on desktop, tablet and mobile, into <dir>/_shots/.
import { execFile } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, win32 } from "node:path"
import { promisify } from "node:util"
import { startServer } from "./serve.mjs"

const run = promisify(execFile)
// Mobile is wider than the 390px frame: headless Chrome on Windows keeps windows at least ~500px
// wide and crops a narrower screenshot, which cuts the frame. 520px shows it whole, centred.
export const SIZES = { desktop: [1280, 900], tablet: [860, 1180], mobile: [520, 932] }
export const DEVICES = ["desktop", "tablet", "mobile"]

/** The browser to use: MOCK_KIT_BROWSER, then the usual install paths. Null when none is found. */
export function findBrowser({ env = process.env, platform = process.platform, exists = existsSync } = {}) {
    if (env.MOCK_KIT_BROWSER) return env.MOCK_KIT_BROWSER
    const candidates = []
    if (platform === "win32") {
        const roots = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean)
        for (const base of roots) candidates.push(win32.join(base, "Google", "Chrome", "Application", "chrome.exe"))
        for (const base of roots) candidates.push(win32.join(base, "Microsoft", "Edge", "Application", "msedge.exe"))
    } else if (platform === "darwin") {
        candidates.push(
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
        )
    } else {
        candidates.push("/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium", "/usr/bin/microsoft-edge")
    }
    return candidates.find((path) => exists(path)) ?? null
}

const fileSafe = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")

/** One shot per variant, theme and device. With options (a list, even empty), exactly those are on.
 * themes: null (the mock's default) or names; mode: "dark" for the themes' dark mode; picks:
 * { style, colors } to show a pair other than the theme's own (ids as in `choice`). */
export function shotPlan({ slug, variants = ["A"], devices = DEVICES, options = null, themes = null, mode = null, picks = {} }) {
    const suffix = options ? (options.length ? `-${options.map(fileSafe).join("+")}` : "-no-options") : ""
    const optionQuery = options ? `&options=${encodeURIComponent(options.join(","))}` : ""
    const modeSuffix = mode === "dark" ? "-dark" : ""
    const modeQuery = mode ? `&mode=${mode}` : ""
    const chosen = Object.entries(picks ?? {}).filter(([, id]) => id)
    const pickSuffix = chosen.map(([, id]) => `-${fileSafe(id)}`).join("")
    const pickQuery = chosen.map(([key, id]) => `&${key}=${encodeURIComponent(id)}`).join("")
    return variants.flatMap((variant) => (themes ?? [null]).flatMap((theme) => devices.map((device) => ({
        variant,
        theme,
        device,
        file: `${slug}-${variant}${suffix}${theme ? `-${fileSafe(theme)}` : ""}${pickSuffix}${modeSuffix}-${device}.png`,
        query: `?variant=${encodeURIComponent(variant)}&device=${device}&shot=1${optionQuery}${theme ? `&theme=${encodeURIComponent(theme)}` : ""}${pickQuery}${modeQuery}`,
        size: SIZES[device],
    }))))
}

export function browserArgs({ url, file, size, profileDir }) {
    return [
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--no-first-run",
        "--no-default-browser-check",
        "--force-device-scale-factor=1",
        `--window-size=${size[0]},${size[1]}`,
        "--virtual-time-budget=8000",
        `--user-data-dir=${profileDir}`,
        `--screenshot=${file}`,
        url,
    ]
}

/** Serves the mocks folder on a free port and captures every shot of one mock. Returns the PNG paths.
 * variants limits the variants; options turns exactly those options on. */
export async function takeShots({ root, dir, slug, browser = findBrowser(), variants = null, options = null, themes = null, mode = null, picks = {} }) {
    if (!browser) throw new Error("No Chrome, Edge or Chromium found: set MOCK_KIT_BROWSER or pass --browser <path>")
    const base = join(root, dir)
    const registry = JSON.parse(readFileSync(join(base, "mocks.json"), "utf8"))
    const mock = registry.mocks.find((entry) => entry.file === `${slug}.html`)
    if (!mock) throw new Error(`Mock ${slug}.html not found in mocks.json`)
    const outDir = join(base, "_shots")
    mkdirSync(outDir, { recursive: true })
    const profileDir = mkdtempSync(join(tmpdir(), "mock-kit-browser-"))
    const { server, url } = await startServer({ root: base, port: 0 })
    const files = []
    try {
        for (const shot of shotPlan({ slug, variants: variants ?? mock.variants ?? ["A"], options, themes, mode, picks })) {
            const file = join(outDir, shot.file)
            rmSync(file, { force: true })
            await run(browser, browserArgs({ url: `${url}${mock.file}${shot.query}`, file, size: shot.size, profileDir }), { timeout: 90000 })
            if (!existsSync(file)) throw new Error(`The browser did not write ${file}`)
            files.push(file)
        }
    } finally {
        server.close()
        rmSync(profileDir, { recursive: true, force: true })
    }
    return files
}
