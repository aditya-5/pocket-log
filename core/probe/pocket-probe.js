// Pocket Probe — feasibility test for Pocket Log.
// Answers one question: can a shortcut (and Siri) run a Scriptable script
// silently, share files with the app, and get a value back?
//
// Install: in Scriptable tap +, paste this whole file, name the script exactly
//   Pocket Probe
// It touches nothing except its own folder "Pocket Probe". It never reads
// Money Manager data, LedgerSix files or your shortcuts' storage.

const started = Date.now()
const FOLDER = "Pocket Probe"

// ---- Where are we running? ----
const where = config.runsWithSiri ? "Siri"
  : config.runsInApp ? "App"
  : config.runsInActionExtension ? "Share sheet"
  : config.runsInWidget ? "Widget"
  : "Shortcuts (background)"

// ---- What did the shortcut send us? ----
const input = args.shortcutParameter ?? (args.plainTexts || [])[0] ?? ""
const inputText = typeof input === "string" ? input : JSON.stringify(input)

// ---- File test: can the background run see what the app wrote? ----
function fileTest(label, makeFM) {
  try {
    const fm = makeFM()
    const dir = fm.joinPath(fm.documentsDirectory(), FOLDER)
    if (!fm.fileExists(dir)) fm.createDirectory(dir, true)
    const file = fm.joinPath(dir, "state.json")
    if (fm.isFileStoredIniCloud && fm.isFileStoredIniCloud(file) && !fm.isFileDownloaded(file)) {
      // iCloud may need a download first; a background run may not wait for it.
      return `${label}: file not downloaded yet`
    }
    let state = { runs: {} }
    if (fm.fileExists(file)) state = JSON.parse(fm.readString(file))
    const appSeen = state.runs["App"] || 0
    state.runs[where] = (state.runs[where] || 0) + 1
    state.last = { where, at: new Date().toISOString() }
    fm.writeString(file, JSON.stringify(state))
    const verified = JSON.parse(fm.readString(file)).runs[where] === state.runs[where]
    return `${label}: OK (app runs seen: ${appSeen}, ${where} runs: ${state.runs[where]}${verified ? "" : ", WRITE NOT VERIFIED"})`
  } catch (e) {
    return `${label}: FAILED (${String(e).slice(0, 80)})`
  }
}
const localResult = fileTest("Local files", () => FileManager.local())
const icloudResult = fileTest("iCloud files", () => FileManager.iCloud())

// ---- Work test: build a realistic prompt from fake settings ----
// Mimics what Pocket Core will do: settings + learned rules -> prompt text.
const fakeRules = []
for (let i = 0; i < 2000; i++) fakeRules.push({ key: "merchant" + i, category: "Category " + (i % 40), count: i % 9 })
const words = inputText.toLowerCase().split(/\W+/)
const matched = fakeRules.filter(r => words.includes(r.key)).slice(0, 10)
const prompt = [
  "Extract transactions from the transcript.",
  "Accounts: Cash, Card, Savings.",
  "Rules: " + (matched.length ? matched.map(r => r.key + " = " + r.category).join("; ") : "none matched"),
  "Transcript: " + (inputText || "(none sent)")
].join("\n")

// ---- Report ----
const ms = Date.now() - started
const report = [
  "POCKET PROBE",
  "Ran from: " + where,
  "Input received: " + (inputText ? `"${inputText.slice(0, 60)}"` : "nothing"),
  localResult,
  icloudResult,
  `Built a ${prompt.length}-character prompt from 2000 fake rules`,
  "Time: " + ms + " ms"
].join("\n")

if (config.runsInApp) {
  const a = new Alert()
  a.title = "Pocket Probe"
  a.message = report + "\n\nNow run the Money Probe shortcut and Siri tests."
  a.addAction("OK")
  await a.presentAlert()
}

Script.setShortcutOutput(report)
Script.complete()
