// Backup Probe — feasibility test for Pocket Log.
// Question: can Scriptable read a Money Manager backup (.mmbak) on the iPhone
// and find every account, category, subcategory and the base currency?
//
// Install: in Scriptable tap +, paste this whole file, name it  Backup Probe
//
// Privacy: the backup is read on your phone only. It is never uploaded.
// The only network use is downloading the open-source SQLite reader
// (sql.js, MIT licence) from the jsDelivr CDN. Nothing is written anywhere.

const SQLJS = "https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/"
const started = Date.now()

async function fail(msg) {
  const a = new Alert()
  a.title = "Backup Probe"
  a.message = msg
  a.addAction("OK")
  await a.presentAlert()
  Script.complete()
}

async function main() {
  // ---- 1. Pick the backup file ----
  let paths
  try { paths = await DocumentPicker.open() } catch (e) { return fail("No file chosen.") }
  if (!paths || !paths.length) return fail("No file chosen.")
  const fm = FileManager.local()
  const file = paths[0]
  const data = fm.read(file)
  if (!data) return fail("Could not read that file.")
  const sizeKB = Math.round(data.getBytes().length / 1024)
  const b64 = data.toBase64String()
  const pickMs = Date.now() - started

  // ---- 2. The extraction, run inside a web view with sql.js ----
  // Pure function: takes an open sql.js Database, returns plain data.
  function extract(db) {
    const all = (sql) => {
      const res = db.exec(sql)
      if (!res.length) return []
      const { columns, values } = res[0]
      return values.map(v => Object.fromEntries(columns.map((c, i) => [c, v[i]])))
    }
    const tables = all("select name from sqlite_master where type='table'").map(r => r.name)
    const need = ["ZASSET", "ZCATEGORY", "ZCURRENCY"]
    const missing = need.filter(t => !tables.includes(t))
    if (missing.length) return { error: "Unexpected backup layout. Missing tables: " + missing.join(", "), tables }

    const live = (v) => !v || Number(v) === 0
    const version = (all("select ZDATA from ZETC where ZDATAYTYPEKEY='ios_db_version'")[0] || {}).ZDATA || "unknown"

    const currencies = all("select ZISO, ZISMAINCURRENCY, ZISDEL from ZCURRENCY").filter(c => live(c.ZISDEL))
    const base = (currencies.find(c => Number(c.ZISMAINCURRENCY) === 1) || {}).ZISO || "unknown"

    const groups = Object.fromEntries(all("select ZUID, ZASSETGROUPNAME from ZASSETGROUP").map(g => [g.ZUID, g.ZASSETGROUPNAME]))
    const assetRows = all("select ZUID, ZNICNAME, ZGROUPUID, ZISDEL, ZORDER from ZASSET order by ZORDER")
    const accounts = assetRows.filter(a => live(a.ZISDEL)).map(a => ({ name: String(a.ZNICNAME || "").trim(), group: groups[a.ZGROUPUID] || "" }))
    const deletedAccounts = assetRows.length - accounts.length

    const catRows = all("select ZUID, ZNAME, ZPUID, ZDOTYPE, ZISDEL, ZORDER from ZCATEGORY order by ZORDER")
    const uids = new Set(catRows.map(c => c.ZUID))
    const used = Object.fromEntries(all("select ZCATEGORYUID u, count(*) n from ZINOUTCOME where coalesce(ZISDEL,0)=0 group by ZCATEGORYUID").map(r => [r.u, r.n]))
    const tree = { Income: [], Expense: [] }
    let unused = 0
    for (const p of catRows) {
      if (uids.has(p.ZPUID) || !live(p.ZISDEL)) continue // skip children and deleted parents
      const kind = Number(p.ZDOTYPE) === 0 ? "Income" : "Expense"
      const subs = catRows.filter(s => s.ZPUID === p.ZUID && live(s.ZISDEL))
      const node = { name: String(p.ZNAME || "").trim(), uses: used[p.ZUID] || 0, subs: subs.map(s => ({ name: String(s.ZNAME || "").trim(), uses: used[s.ZUID] || 0 })) }
      if (!node.uses && !node.subs.length) unused++
      unused += node.subs.filter(s => !s.uses).length
      tree[kind].push(node)
    }
    const txCount = (all("select count(*) n from ZINOUTCOME where coalesce(ZISDEL,0)=0")[0] || {}).n || 0
    return { version, base, currencies: currencies.map(c => c.ZISO), accounts, deletedAccounts, tree, unused, txCount }
  }

  const html = `<!doctype html><html><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
  :root{color-scheme:light dark}
  body{font:16px -apple-system,sans-serif;margin:0;padding:16px 18px 40px;max-width:560px}
  h1{font-size:22px;margin:4px 0 2px}h2{font-size:15px;text-transform:uppercase;color:#888;margin:22px 0 6px}
  .ok{color:#1a8f3a;font-weight:600}.bad{color:#d33;font-weight:600}
  ul{margin:0;padding-left:18px}li{margin:3px 0}small{color:#888}
  .sub{color:#666}.unused{color:#c77700}
  </style>
  <script src="${SQLJS}sql-wasm.js"></script></head><body><p>Reading backup…</p></body></html>`

  const web = new WebView()
  await web.loadHTML(html)

  // Send the file in chunks to stay well within message limits.
  await web.evaluateJavaScript("window.b='';true")
  const CHUNK = 400000
  for (let i = 0; i < b64.length; i += CHUNK) {
    await web.evaluateJavaScript("window.b+=" + JSON.stringify(b64.slice(i, i + CHUNK)) + ";true")
  }

  const raw = await web.evaluateJavaScript(`
  (async () => {
    try {
      if (typeof initSqlJs !== "function") throw new Error("Could not load the SQLite reader. Check your internet connection.")
      const bin = atob(window.b)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      const head = String.fromCharCode(...bytes.slice(0, 15))
      if (head.startsWith("PK")) { completion(JSON.stringify({ error: "This backup is zipped. Pocket Log will need to unzip it first (noted for the real version)." })); return }
      if (head !== "SQLite format 3") { completion(JSON.stringify({ error: "Not a Money Manager backup (unknown file format)." })); return }
      const SQL = await initSqlJs({ locateFile: f => "${SQLJS}" + f })
      const db = new SQL.Database(bytes)
      const result = (${extract.toString()})(db)
      db.close()
      completion(JSON.stringify(result))
    } catch (e) { completion(JSON.stringify({ error: String(e) })) }
  })(); true`, true)

  const r = JSON.parse(raw)
  const totalMs = Date.now() - started
  if (r.error) return fail(r.error + "\n\nFile size: " + sizeKB + " KB")

  // ---- 3. Show the report ----
  const esc = s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])
  const cats = list => list.map(c => `<li>${esc(c.name)} ${c.uses || c.subs.some(s => s.uses) ? "" : '<small class="unused">unused</small>'}${c.subs.length ? "<ul>" + c.subs.map(s => `<li class="sub">${esc(s.name)} ${s.uses ? "" : '<small class="unused">unused</small>'}</li>`).join("") + "</ul>" : ""}</li>`).join("")
  const subCount = k => r.tree[k].reduce((n, c) => n + c.subs.length, 0)
  const report = `
  <h1>Backup Probe</h1>
  <p class="ok">✓ Backup read on this iPhone</p>
  <p><small>${sizeKB} KB · database version ${esc(r.version)} · ${r.txCount} transactions · ${(totalMs / 1000).toFixed(1)} s total (picking ${(pickMs / 1000).toFixed(1)} s)</small></p>
  <h2>Base currency</h2><p>${esc(r.base)} <small>(also set up: ${esc(r.currencies.join(", "))})</small></p>
  <h2>Accounts (${r.accounts.length})</h2><ul>${r.accounts.map(a => `<li>${esc(a.name)} <small>${esc(a.group)}</small></li>`).join("")}</ul>
  <p><small>${r.deletedAccounts} deleted accounts ignored</small></p>
  <h2>Expense categories (${r.tree.Expense.length} + ${subCount("Expense")} sub)</h2><ul>${cats(r.tree.Expense)}</ul>
  <h2>Income categories (${r.tree.Income.length} + ${subCount("Income")} sub)</h2><ul>${cats(r.tree.Income)}</ul>
  <h2>Unused but included</h2><p>${r.unused} categories/subcategories you've never used are in the list ✓</p>
  <p><small>Compare these lists with Money Manager. Close with ✕ when done.</small></p>`
  await web.evaluateJavaScript("document.body.innerHTML=" + JSON.stringify(report) + ";true")
  await web.present(false)
}

try { await main() } catch (e) { await fail(String(e)) }
Script.complete()
