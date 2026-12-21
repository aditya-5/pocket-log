// The built script: it must contain what installed copies check for, and run
// end to end inside a stand-in for Scriptable.
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { build } from "../tools/build.mjs"
import { root, example } from "./helpers.mjs"

const code = build()

test("docs/pocket-core.js is up to date with src/ (run node tools/build.mjs)", () => {
  assert.equal(fs.readFileSync(path.join(root, "docs", "pocket-core.js"), "utf8"), code)
})

test("the build keeps the lines installed copies need to accept it as an update", () => {
  assert.ok(code.startsWith("// Pocket Core"))
  assert.ok(code.includes("==MAIN START=="))
  assert.match(code, /const VERSION = "\d+\.\d+\.\d+"/)
})

test("the version matches docs/version.json", () => {
  const v = JSON.parse(fs.readFileSync(path.join(root, "docs", "version.json"), "utf8"))
  assert.equal(code.match(/const VERSION = "([^"]+)"/)[1], v.version)
})

// Minimal Scriptable: an in-memory file system and the calls used on the Shortcut path.
async function runScript({ input, settings, inApp = false }) {
  const files = new Map(),
    dirs = new Set()
  const fm = {
    documentsDirectory: () => "/docs",
    joinPath: (a, b) => a + "/" + b,
    fileExists: p => files.has(p) || dirs.has(p),
    isDirectory: p => dirs.has(p),
    createDirectory: p => dirs.add(p),
    readString: p => files.get(p),
    writeString: (p, s) => files.set(p, s),
    listContents: d => [...files.keys()].filter(f => f.startsWith(d + "/")).map(f => f.slice(d.length + 1)),
    remove: p => files.delete(p)
  }
  if (settings) files.set("/docs/Pocket Core/settings.json", JSON.stringify(settings))
  let output = null
  const env = {
    FileManager: { local: () => fm, iCloud: () => fm },
    args: { queryParameters: {}, shortcutParameter: input, plainTexts: [] },
    config: { runsInApp: inApp },
    module: { filename: "/docs/Pocket Core.js" },
    Script: { setShortcutOutput: v => (output = v), complete: () => {} },
    Alert: class { addAction() {} async presentAlert() { return 0 } },
    console
  }
  const AsyncFunction = (async () => {}).constructor
  await new AsyncFunction(...Object.keys(env), code)(...Object.values(env))
  return output
}

test("a Siri prompt request returns the prompt with the user's setup", async () => {
  const S = example()
  const out = await runScript({ input: "PROMPT:voice\nCoffee 3.40 at Pret", settings: S })
  assert.match(out, /^Extract all money transactions/)
  assert.match(out, /Transcript:\nCoffee 3\.40 at Pret$/)
  assert.ok(out.includes(S.accounts[0].name))
})

test("a photo prompt request returns the picture prompt", async () => {
  const out = await runScript({ input: "PROMPT:receipt\nTESCO TOTAL 12.40", settings: example() })
  assert.match(out, /Picture text:\nTESCO TOTAL 12\.40$/)
})

test("before setup, the shortcut is told to set up first", async () => {
  assert.equal(await runScript({ input: "PROMPT:voice\nCoffee" }), "SETUP")
  assert.equal(await runScript({ input: "PL1|20261221101500123|2026-12-21|Expense|3|GBP|-|-|-|x|-" }), "SETUP")
})
