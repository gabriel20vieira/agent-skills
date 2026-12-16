#!/usr/bin/env node
// Packs the lapidar skill as a zip for the Claude app (claude.ai skills settings): the folder
// lapidar/ with SKILL.md, references/ and the scripts, without tests, forward-slash paths.
// No dependencies.
//
//   node plugins/lapidar/pack-skill.mjs [--out lapidar.zip]
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { crc32, deflateRawSync } from "node:zlib"

const skillDir = resolve(import.meta.dirname, "skills", "lapidar")

/** The files that go in the zip, as [path inside the zip, absolute path]. */
export function skillFiles(dir = skillDir) {
    const out = []
    const walk = (folder) => {
        for (const name of readdirSync(folder).sort()) {
            const path = join(folder, name)
            if (statSync(path).isDirectory()) walk(path)
            else if (!name.endsWith(".test.mjs")) out.push([`lapidar/${relative(dir, path).split(/[\\/]/).join("/")}`, path])
        }
    }
    walk(dir)
    return out
}

/** A plain zip (deflate) of [name, Buffer] entries. */
export function zip(entries) {
    const locals = []
    const centrals = []
    let offset = 0
    for (const [name, data] of entries) {
        const nameBytes = Buffer.from(name, "utf8")
        const packed = deflateRawSync(data)
        const crc = crc32(data)
        const local = Buffer.alloc(30)
        local.writeUInt32LE(0x04034b50, 0)
        local.writeUInt16LE(20, 4)
        local.writeUInt16LE(0x0800, 6) // UTF-8 names
        local.writeUInt16LE(8, 8) // deflate
        local.writeUInt32LE(crc, 14)
        local.writeUInt32LE(packed.length, 18)
        local.writeUInt32LE(data.length, 22)
        local.writeUInt16LE(nameBytes.length, 26)
        const central = Buffer.alloc(46)
        central.writeUInt32LE(0x02014b50, 0)
        central.writeUInt16LE(20, 4)
        central.writeUInt16LE(20, 6)
        central.writeUInt16LE(0x0800, 8)
        central.writeUInt16LE(8, 10)
        central.writeUInt32LE(crc, 16)
        central.writeUInt32LE(packed.length, 20)
        central.writeUInt32LE(data.length, 24)
        central.writeUInt16LE(nameBytes.length, 28)
        central.writeUInt32LE(offset, 42)
        locals.push(local, nameBytes, packed)
        centrals.push(central, nameBytes)
        offset += local.length + nameBytes.length + packed.length
    }
    const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(entries.length, 8)
    end.writeUInt16LE(entries.length, 10)
    end.writeUInt32LE(centralSize, 12)
    end.writeUInt32LE(offset, 16)
    return Buffer.concat([...locals, ...centrals, end])
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const index = process.argv.indexOf("--out")
    const out = resolve(index > 0 ? process.argv[index + 1] : "lapidar.zip")
    const files = skillFiles()
    writeFileSync(out, zip(files.map(([name, path]) => [name, readFileSync(path)])))
    console.log(`Wrote ${out} (${files.length} files)`)
}
