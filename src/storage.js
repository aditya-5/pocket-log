// Everything Pocket Core keeps on the phone: settings, learned rules, drafts and
// usage counts, as JSON files in Scriptable's "Pocket Core" folder. Also the two
// native pop-ups (ask, tell) the rest of the script uses.
const fm = FileManager.local()
const dir = fm.joinPath(fm.documentsDirectory(), "Pocket Core")
const draftsDir = fm.joinPath(dir, "Drafts")
for (const d of [dir, draftsDir]) if (!fm.fileExists(d)) fm.createDirectory(d, true)
const P = n => fm.joinPath(dir, n)
const readJSON = (n, fallback) => {
  try {
    return fm.fileExists(P(n)) ? JSON.parse(fm.readString(P(n))) : fallback
  } catch (e) {
    return fallback
  }
}
// Usage counters for the Stats screen (on this phone only).
function loadStats() {
  return Object.assign(
    {
      since: "",
      siri: 0,
      ai: 0,
      received: 0,
      files: 0,
      imported: 0,
      excluded: 0,
      kept: 0,
      corrected: 0,
      totals: {},
      counted: []
    },
    readJSON("stats.json", {})
  )
}
function bumpStats(f) {
  try {
    const s = loadStats()
    if (!s.since) s.since = new Date().toISOString().slice(0, 10)
    f(s)
    writeJSON("stats.json", s)
  } catch (e) {
    console.log("stats: " + e)
  }
}
function writeJSON(n, v) {
  const s = JSON.stringify(v)
  fm.writeString(P(n + ".tmp"), s)
  if (fm.readString(P(n + ".tmp")) !== s) throw Error("Could not save " + n)
  if (fm.fileExists(P(n))) fm.remove(P(n))
  fm.move(P(n + ".tmp"), P(n))
}
// Apple Pay logging is switched on in Settings. Before that switch existed it was on unless
// turned off, so anyone who has already logged Apple Pay payments keeps it on.
const loadSettings = () => {
  const S = readJSON("settings.json", null)
  if (S && S.applePayOn === undefined) {
    S.applePayOn = !S.applePayOff && (loadStats().applePay || 0) > 0
    delete S.applePayOff
  }
  return S
}
// Clipboard batches already offered or reviewed, so the same AI reply is never offered twice.
const clipFp = t => {
  const s = String(t).replace(/\s+/g, " ").trim()
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
  return h.toString(36) + "-" + s.length
}
const seenClips = () => readJSON("clips.json", [])
function markClip(t) {
  const a = seenClips(),
    f = clipFp(t)
  if (!a.includes(f)) {
    a.push(f)
    writeJSON("clips.json", a.slice(-100))
  }
}
const loadLearning = () => {
  const L = readJSON("learning.json", null) || emptyLearning()
  L.seen = L.seen || []
  L.cards = L.cards || {}
  return L
}
const todayISO = () => {
  const d = new Date()
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-")
}

async function ask(title, choices, msg = "") {
  const a = new Alert()
  a.title = title
  a.message = msg
  choices.forEach(x => a.addAction(x))
  a.addCancelAction("Cancel")
  return await a.presentSheet()
}
async function tell(title, msg) {
  const a = new Alert()
  a.title = title
  a.message = msg
  a.addAction("OK")
  await a.presentAlert()
}
