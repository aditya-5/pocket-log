// Renders Pocket Core's two screens as plain web pages, with the fictional
// data in examples/, so they can be checked in any browser without an iPhone.
// Usage: node tools/preview.mjs   -> writes preview/settings.html and preview/review.html
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { load } from "./load.mjs"

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")

export function pages() {
  const pc = load()
  const S = JSON.parse(fs.readFileSync(path.join(root, "examples", "settings.example.json"), "utf8"))

  const L = pc.emptyLearning()
  for (let i = 0; i < 9; i++)
    pc.learnOne(L, { note: "Uber", category: "Transport", subcategory: "Taxi", account: "Credit Card" })
  pc.learnOne(L, { note: "Uber", category: "Other", subcategory: "" })
  for (let i = 0; i < 5; i++) pc.learnOne(L, { note: "Supermart", category: "Groceries", subcategory: "" })
  L.tallies["station kiosk"] = { n: 2, cats: { Groceries: 1, Food: 1 }, accounts: {}, notes: {}, rev: 2 }

  const reply = [
    "2026-12-20|Expense|3.40|GBP|Credit Card|Food|Coffee|Coffee @ Bean Bar|-",
    "2026-12-20|Expense|23|GBP|-|Other|-|Supermart|-",
    "2026-12-19|Expense|-|GBP|-|-|-|Uber|home",
    "2026-12-19|Expense|10|EUR|Cash|Food|Eating out|Lunch @ Cafe|-",
    "END|4"
  ].join("\n")
  const rows = pc
    .applyRules(L, pc.parsePacket(reply, "GBP"))
    .map(r => Object.assign({ tag: "", gbp: "", status: "Pending" }, r))
  const cfg = {
    accounts: pc.accountNames(S),
    expense: pc.catMap(S, "Expense"),
    income: pc.catMap(S, "Income"),
    base: S.base,
    symbol: pc.symbolFor(S.base),
    shareTip: true,
    home: true,
    // Shows the duplicate guard: Supermart £23 was already in an import file.
    logged: [{ date: "2026-12-20", amount: "23.00", currency: "GBP", note: "Supermart", where: "imported" }]
  }
  const rules = pc.allRules(L)
  const state = {
    settings: S,
    rules: rules.filter(r => r.strong),
    watching: rules.filter(r => !r.strong && L.tallies[r.key].rev),
    drafts: [{ file: "1.json", label: "2026-12-20 09:52", detail: "3 entries · 1 to review" }],
    info: {
      version: pc.VERSION,
      used: { "Expense|Health": 0, "Expense|Health|Pharmacy": 0 },
      learned: { entries: 1240, rules: 23 }
    },
    check: null,
    diff: null
  }
  // PV=new (no backup yet) or PV=done (everything set up, a long waiting list).
  if (process.env.PV === "new") Object.assign(state, { settings: null, drafts: [] })
  if (process.env.PV === "done") {
    state.settings = Object.assign({}, S, {
      setup: { shortcut: true, tried: true, seen: { applePay: true, widget: true, ai: true } }
    })
    state.drafts = Array.from({ length: 9 }, (_, i) => ({
      file: i + 1 + ".json",
      label: "Sat 20 Dec, 0" + (9 - i) + ":52",
      detail: i + 2 + " entries · 1 to review"
    }))
    state.saved = "2.json"
  }
  // PV=shared: one review ready to share, two shared, and one that was just shared.
  if (process.env.PV === "shared") {
    state.settings = Object.assign({}, S, { setup: { shortcut: true, tried: true, seen: {} } })
    state.drafts = [
      { file: "3.json", label: "Today, 19:47", detail: "3 entries · 2 to review", left: 2 },
      { file: "1.json", label: "Today, 09:12", detail: "4 entries · ready to share", ready: true }
    ]
    state.shared = [
      { file: "0.json", label: "Yesterday, 18:10", detail: "5 entries · shared 20 Dec, 18:30", shared: 1 },
      { file: "00.json", label: "Fri 19 Dec, 12:02", detail: "2 entries · shared 19 Dec, 12:05", shared: 1 }
    ]
    state.gone = { file: "2.json", label: "Today, 14:20", detail: "3 entries · ready to share" }
  }
  // PV=empty: set up, with nothing waiting for review.
  if (process.env.PV === "empty") {
    state.settings = Object.assign({}, S, { setup: { shortcut: true, tried: true, seen: {} } })
    state.drafts = []
  }

  // Same start-up calls Pocket Core makes inside Scriptable's web view.
  const run = (html, js) =>
    html.replace(
      "</body>",
      "<script>window.onerror=m=>{window.__err=m};" + js.replace(/<\/script/g, "<\\/script") + "</script></body>"
    )
  return {
    "review.html": run(
      pc.REVIEW_HTML,
      `(${pc.runUI})(${JSON.stringify(Object.assign({ i: 0, rows, newReview: true }, process.env.PV === "locked" ? { shared: Date.UTC(2026, 11, 21, 19, 47), newReview: true } : {}))},${JSON.stringify(cfg)},(${pc.tsv}),false)`
    ),
    "settings.html": run(pc.SETTINGS_HTML, `(${pc.settingsUI})(${JSON.stringify(state)})`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = path.join(root, "preview")
  fs.mkdirSync(out, { recursive: true })
  for (const [name, html] of Object.entries(pages())) fs.writeFileSync(path.join(out, name), html)
  console.log("wrote preview/review.html and preview/settings.html")
}
