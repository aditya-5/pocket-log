// Reading a Money Manager backup (.mmbak, an SQLite file). extractBackup runs inside
// a hidden web view with sql.js; readBackupFile asks for the file and drives that.
// Runs inside a web view with sql.js. Takes an open Database, returns plain data.
function extractBackup(db) {
  const all = sql => {
    const res = db.exec(sql)
    if (!res.length) return []
    const { columns, values } = res[0]
    return values.map(v => Object.fromEntries(columns.map((c, i) => [c, v[i]])))
  }
  const tables = all("select name from sqlite_master where type='table'").map(r => r.name)
  const missing = ["ZASSET", "ZCATEGORY", "ZCURRENCY", "ZINOUTCOME"].filter(t => !tables.includes(t))
  if (missing.length)
    return { error: "This doesn't look like a Money Manager backup (missing " + missing.join(", ") + ")." }
  const live = v => !v || Number(v) === 0
  const name = v => String(v || "").trim()

  const currencies = all("select ZISO, ZISMAINCURRENCY, ZISDEL from ZCURRENCY").filter(c => live(c.ZISDEL))
  const base = (currencies.find(c => Number(c.ZISMAINCURRENCY) === 1) || {}).ZISO || "GBP"

  const groups = Object.fromEntries(
    all("select ZUID, ZASSETGROUPNAME from ZASSETGROUP").map(g => [g.ZUID, name(g.ZASSETGROUPNAME)])
  )
  const assets = all("select ZUID, ZNICNAME, ZGROUPUID, ZISDEL from ZASSET order by ZORDER").filter(
    a => live(a.ZISDEL) && name(a.ZNICNAME)
  )
  const accountByUid = Object.fromEntries(assets.map(a => [a.ZUID, name(a.ZNICNAME)]))
  const accounts = assets.map(a => ({ name: name(a.ZNICNAME), group: groups[a.ZGROUPUID] || "" }))

  const catRows = all("select ZUID, ZNAME, ZPUID, ZDOTYPE, ZISDEL from ZCATEGORY order by ZORDER")
  const uids = new Set(catRows.map(c => c.ZUID))
  const tree = { Income: [], Expense: [] }
  const catByUid = {}
  for (const p of catRows) {
    if (uids.has(p.ZPUID) || !live(p.ZISDEL) || !name(p.ZNAME)) continue
    const kind = Number(p.ZDOTYPE) === 0 ? "Income" : "Expense"
    const subs = catRows.filter(s => s.ZPUID === p.ZUID && live(s.ZISDEL) && name(s.ZNAME))
    tree[kind].push({ name: name(p.ZNAME), subs: subs.map(s => ({ name: name(s.ZNAME) })) })
    catByUid[p.ZUID] = { type: kind, category: name(p.ZNAME), subcategory: "" }
    for (const s of subs) catByUid[s.ZUID] = { type: kind, category: name(p.ZNAME), subcategory: name(s.ZNAME) }
  }

  // How often each category was used (to mark never-used ones).
  const used = {}
  for (const [uid, c] of Object.entries(catByUid))
    used[c.type + "|" + c.category + (c.subcategory ? "|" + c.subcategory : "")] = 0
  for (const t of all(
    "select ZCATEGORYUID, count(*) n from ZINOUTCOME where coalesce(ZISDEL,0)=0 group by ZCATEGORYUID"
  )) {
    const c = catByUid[t.ZCATEGORYUID]
    if (!c) continue
    used[c.type + "|" + c.category + (c.subcategory ? "|" + c.subcategory : "")] += t.n
    if (c.subcategory) used[c.type + "|" + c.category] += t.n
  }

  // Recent history, used only on this phone to learn your usual choices.
  const history = []
  for (const t of all(
    "select ZCONTENT, ZCATEGORYUID, ZASSETUID, ZDO_TYPE from ZINOUTCOME where coalesce(ZISDEL,0)=0 and ZDO_TYPE in ('0','1') order by ZDATE desc limit 4000"
  )) {
    const c = catByUid[t.ZCATEGORYUID],
      note = name(t.ZCONTENT)
    if (!c || !note) continue
    history.push({
      note,
      type: c.type,
      category: c.category,
      subcategory: c.subcategory,
      account: accountByUid[t.ZASSETUID] || ""
    })
  }
  return { base, currencies: currencies.map(c => c.ZISO), accounts, tree, history, used }
}

const SQLJS = "https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/"

// Ask for a backup file and read it on this phone. Returns extracted data or throws.
async function readBackupFile() {
  let paths
  try {
    paths = await DocumentPicker.open()
  } catch (e) {
    return null
  }
  if (!paths || !paths.length) return null
  const data = FileManager.local().read(paths[0])
  if (!data) throw Error("Could not read that file.")
  const b64 = data.toBase64String()
  const web = new WebView()
  await web.loadHTML(`<!doctype html><meta charset="utf-8"><script src="${SQLJS}sql-wasm.js"></script>`)
  await web.evaluateJavaScript("window.b='';true")
  for (let i = 0; i < b64.length; i += 400000)
    await web.evaluateJavaScript("window.b+=" + JSON.stringify(b64.slice(i, i + 400000)) + ";true")
  const raw = await web.evaluateJavaScript(
    `
  (async () => {
    try {
      if (typeof initSqlJs !== "function") throw new Error("Could not load the backup reader. Check your internet connection and try again.")
      const bin = atob(window.b); const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      const head = String.fromCharCode(...bytes.slice(0, 15))
      if (head.startsWith("PK")) throw new Error("This backup is zipped. Unzip it in the Files app first, then choose the .mmbak file.")
      if (head !== "SQLite format 3") throw new Error("That file isn't a Money Manager backup. Choose the .mmbak file from your email.")
      const SQL = await initSqlJs({ locateFile: f => "${SQLJS}" + f })
      const db = new SQL.Database(bytes)
      const out = (${extractBackup.toString()})(db)
      db.close()
      completion(JSON.stringify(out))
    } catch (e) { completion(JSON.stringify({ error: String(e.message || e) })) }
  })(); true`,
    true
  )
  const x = JSON.parse(raw)
  if (x.error) throw Error(x.error)
  return x
}
