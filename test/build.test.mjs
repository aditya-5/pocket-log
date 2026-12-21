// The built script: it must contain what installed copies check for, and run
// end to end inside a stand-in for Scriptable.
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { build } from "../tools/build.mjs"
import { root, example } from "./helpers.mjs"

const code = build()

// A version is published on the beta channel (docs/beta/) first, and copied to docs/
// when it's released to everyone. The build must match whichever channel carries it.
const VERSION_NOW = code.match(/const VERSION = "([^"]+)"/)[1]
const readJSON = f => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"))
const channel =
  fs.existsSync(path.join(root, "docs/beta/version.json")) &&
  readJSON("docs/beta/version.json").version === VERSION_NOW &&
  readJSON("docs/version.json").version !== VERSION_NOW
    ? "docs/beta"
    : "docs"

test("the published script is up to date with src/ (run node tools/build.mjs)", () => {
  assert.equal(fs.readFileSync(path.join(root, channel, "pocket-core.js"), "utf8"), code)
})

test("the build keeps the lines installed copies need to accept it as an update", () => {
  assert.ok(code.startsWith("// Pocket Core"))
  assert.ok(code.includes("==MAIN START=="))
  assert.match(code, /const VERSION = "\d+\.\d+\.\d+"/)
})

test("the version matches its channel's version.json, and that points at its own script", () => {
  const v = readJSON(channel + "/version.json")
  assert.equal(v.version, VERSION_NOW)
  assert.equal(v.url, "https://aditya-5.github.io/pocket-log/" + (channel === "docs" ? "" : "beta/") + "pocket-core.js")
})

// Minimal Scriptable: an in-memory file system and the calls used on the Shortcut path.
async function runScript({ input, settings, inApp = false, files: start, widget = false }) {
  const files = start || new Map(),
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
    remove: p => files.delete(p),
    move: (a, b) => (files.set(b, files.get(a)), files.delete(a))
  }
  if (settings) files.set("/docs/Pocket Core/settings.json", JSON.stringify(settings))
  let output = null
  globalThis.__files = files
  const env = {
    FileManager: { local: () => fm, iCloud: () => fm },
    args: { queryParameters: {}, shortcutParameter: input, plainTexts: [] },
    config: { runsInApp: inApp, runsInWidget: widget, widgetFamily: "small" },
    module: { filename: "/docs/Pocket Core.js" },
    Script: { setShortcutOutput: v => (output = v), setWidget: w => (output = w), complete: () => {} },
    ListWidget: class {
      constructor() {
        this.texts = []
        const all = this.texts
        // Stacks share the widget's text list, so a test can read everything shown.
        this.addStack = () => {
          const st = new Proxy(
            {
              addText: t => (all.push({ text: t }), all[all.length - 1]),
              addStack: () => this.addStack(),
              addImage: () => ({})
            },
            { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true }
          )
          return st
        }
      }
      addText(t) {
        const x = { text: t }
        this.texts.push(x)
        return x
      }
      addSpacer() {}
      setPadding() {}
    },
    SFSymbol: { named: () => ({ image: {} }) },
    Size: class {},
    Color: Object.assign(class {}, { dynamic: () => ({}), white: () => ({}) }),
    Font: new Proxy({}, { get: () => () => ({}) }),
    URLScheme: { forRunningScript: () => "scriptable:///run/Pocket%20Core" },
    Alert: class {
      addAction() {}
      async presentAlert() {
        return 0
      }
    },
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

test("Apple Pay: a payment is saved to a draft at once, then the AI's answer is added", async () => {
  const files = new Map()
  const S = example()
  const prompt = await runScript({
    input: "APPLEPAY\n20261221140700123\n£3.40\nSumUp *Cafe Roma\nNorthbank Visa",
    settings: S,
    files
  })
  assert.match(prompt, /amount 3\.40, currency GBP/)
  const draftPath = [...files.keys()].find(f => f.includes("/Drafts/"))
  let d = JSON.parse(files.get(draftPath))
  assert.equal(d.applePay, true)
  assert.equal(d.rows.length, 1)
  assert.equal(d.rows[0].note, "Cafe Roma")
  assert.equal(d.rows[0].status, "Pending")

  const again = await runScript({
    input: "APPLEPAY\n20261221140700123\n£3.40\nSumUp *Cafe Roma\nNorthbank Visa",
    files
  })
  assert.match(again, /amount 3\.40/)
  assert.equal(JSON.parse(files.get(draftPath)).rows.length, 1, "the same payment isn't added twice")

  const ok = await runScript({
    input: "APPLEPAY-AI|20261221140700123|2026-12-21|Expense|3.40|GBP|-|Food|Coffee|Coffee @ Cafe Roma|-\nEND|1",
    files
  })
  assert.equal(ok, "OK")
  d = JSON.parse(files.get(draftPath))
  assert.equal(d.rows[0].category, "Food")
  assert.equal(d.rows[0].note, "Coffee @ Cafe Roma")
})

test("Apple Pay: switched off in Settings, or not set up, the shortcut is told to stop", async () => {
  const S = example()
  S.applePayOn = false
  assert.equal(await runScript({ input: "APPLEPAY\n20261221140700123\n£3.40\nX\nY", settings: S }), "SKIP")
  assert.equal(await runScript({ input: "APPLEPAY\n20261221140700123\n£3.40\nX\nY" }), "SKIP")
})

test("Apple Pay: payments on the same day share one draft; the next day starts another", async () => {
  const files = new Map()
  const S = example()
  const pay = (id, amt) => runScript({ input: `APPLEPAY\n${id}\n${amt}\nShop\nCard`, settings: S, files })
  await pay("20261221090000000", "£1.00")
  await pay("20261221180000000", "£2.00")
  await pay("20261222090000000", "£3.00")
  const drafts = [...files.keys()].filter(f => f.includes("/Drafts/")).sort()
  assert.equal(drafts.length, 2)
  assert.deepEqual(
    JSON.parse(files.get(drafts[0])).rows.map(r => r.amount),
    ["1.00", "2.00"]
  )
  assert.match(drafts[1], /\/20261222/)
})

test("Apple Pay: new payments are counted until the draft is opened", async () => {
  const files = new Map()
  const S = example()
  for (const id of ["20261221090000000", "20261221100000000"])
    await runScript({ input: `APPLEPAY\n${id}\n£1.00\nShop\nCard`, settings: S, files })
  const draft = [...files.keys()].find(f => f.includes("/Drafts/"))
  assert.equal(JSON.parse(files.get(draft)).fresh, 2)
})

test("a statement prompt request returns the statement prompt and remembers it", async () => {
  const files = new Map()
  const out = await runScript({ input: "PROMPT:statement\n01/12 TESCO 12.30", settings: example(), files })
  assert.match(out, /^Extract every completed transaction from one or more bank or card statements/)
  assert.match(out, /Statement text:\n01\/12 TESCO 12\.30$/)
  assert.equal(JSON.parse(files.get("/docs/Pocket Core/last-prompt.json")).mode, "statement")
})

test("a long reply is saved in the background (SAVE) and opened by id later", async () => {
  const files = new Map()
  const S = example()
  const reply = "2026-12-01|Expense|12.30|GBP|-|-|-|Tesco|-\nEND|1"
  assert.equal(await runScript({ input: "SAVE|20261221100000000|" + reply, settings: S, files }), "OK")
  const draft = JSON.parse(files.get("/docs/Pocket Core/Drafts/20261221100000000.json"))
  assert.equal(draft.rows[0].amount, "12.30")
  assert.equal(await runScript({ input: "SAVE|20261221100000001|nothing useful", settings: S, files }), "ERROR")
  assert.equal(files.get("/docs/Pocket Core/last-error.txt"), "No transactions could be found.")
})

test("an empty statement explains that no text was read from the file", async () => {
  const files = new Map()
  const S = example()
  await runScript({ input: "PROMPT:statement\n", settings: S, files })
  assert.equal(await runScript({ input: "SAVE|20261221100000002|CHECK", settings: S, files }), "ERROR")
  assert.match(files.get("/docs/Pocket Core/last-error.txt"), /^No text could be read from that file \(0 characters\)/)
})

test("a statement row waiting in another draft is flagged, not left out", async () => {
  const files = new Map()
  const S = example()
  files.set(
    "/docs/Pocket Core/Drafts/20261220100000000.json",
    JSON.stringify({
      rows: [
        {
          status: "Pending",
          date: "2026-11-13",
          note: "Studio refund",
          amount: "156.50",
          currency: "GBP",
          type: "Income"
        }
      ]
    })
  )
  await runScript({ input: "PROMPT:statement\n13/11 SP 33MMSTUDIO 156.50", settings: S, files })
  const reply = "2026-11-13|Income|156.50|GBP|-|-|-|Studio refund|-\nEND|1"
  assert.equal(await runScript({ input: "SAVE|20261221100000004|" + reply, settings: S, files }), "OK")
  const draft = JSON.parse(files.get("/docs/Pocket Core/Drafts/20261221100000004.json"))
  assert.equal(draft.rows[0].status, "Pending")
  assert.ok(!draft.rows[0].dupAuto)
})

test("the first entry ticks Log your first entry on the setup checklist", async () => {
  const files = new Map()
  const reply = "2026-12-01|Expense|3.40|GBP|-|-|-|Coffee|-\nEND|1"
  assert.equal(await runScript({ input: "SAVE|20261221100000005|" + reply, settings: example(), files }), "OK")
  assert.equal(JSON.parse(files.get("/docs/Pocket Core/settings.json")).setup.tried, true)
})

test("two pictures that give one entry say so on the review", async () => {
  const files = new Map()
  const S = example()
  const out = await runScript({
    input: "PROMPT:receipt\nPOST OFFICE 340.00\n---NEXT RECEIPT---\n[Unreadable picture]",
    settings: S,
    files
  })
  assert.match(out, /never tell you what a payment was for/)
  const reply = "2026-05-07|Expense|340.00|GBP|-|-|-|LB Newham|-\nEND|1"
  assert.equal(await runScript({ input: "SAVE|20261221100000003|" + reply, settings: S, files }), "OK")
  const draft = JSON.parse(files.get("/docs/Pocket Core/Drafts/20261221100000003.json"))
  assert.equal(draft.notice, "2 pictures · 1 entry found · 1 couldn't be read")
})

test("the widget shows entries to review and today's logged spend", async () => {
  const files = new Map()
  const S = example()
  const now = new Date(),
    pad = n => String(n).padStart(2, "0")
  const us = pad(now.getMonth() + 1) + "/" + pad(now.getDate()) + "/" + now.getFullYear()
  files.set(
    "/docs/Pocket Core/Exports/import-2026-12-21.tsv",
    "Date\tAccount\tCategory\tSubcategory\tNote\tAmount\tIncome/Expense\tTag\tDescription\n" +
      us +
      "\tCash\tFood\t\tCoffee\t3.40\tExpense\t\t\n" +
      us +
      "\tCash\tSalary\t\tPay\t900.00\tIncome\t\t\n"
  )
  files.set(
    "/docs/Pocket Core/Drafts/20261221100000000.json",
    JSON.stringify({ applePay: true, rows: [{ status: "Pending" }, { status: "Pending" }, { status: "Approved" }] })
  )
  // The same review shared twice: counted once.
  files.set(
    "/docs/Pocket Core/Exports/import-2026-12-21-b.tsv",
    files.get("/docs/Pocket Core/Exports/import-2026-12-21.tsv")
  )
  const w = await runScript({ input: "", settings: S, files, widget: true })
  const texts = w.texts.map(t => t.text)
  assert.deepEqual(texts.slice(0, 3), ["Pocket Log", "2", "to review"], JSON.stringify(texts))
  assert.ok(texts.includes("£3.40") && texts.includes("2 Apple Pay"), JSON.stringify(texts))
  assert.equal(w.url, "scriptable:///run/Pocket%20Core")
})
