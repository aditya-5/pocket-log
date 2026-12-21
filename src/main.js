// ==MAIN START==
// (Keep the line above. Installed copies of Pocket Core check that a downloaded
// update contains it before installing, so removing it would block updates.)
//
// The script's entry point and screen flow: first-run setup, the Settings web view,
// reviews (from Siri, the clipboard or a draft) and turning approvals into rules.
// ---- Settings + learning from a backup ----
function buildFromBackup(x, previous) {
  x.noteExamples = pickNoteExamples(x.history.map(h => h.note))
  const settings = settingsFromBackup(x, previous)
  const L = previous ? loadLearning() : emptyLearning()
  if (!previous) for (const h of x.history) learnOne(L, h)
  const rules = allRules(L).filter(r => r.strong).length
  return {
    settings,
    learning: L,
    info: { used: x.used, learned: previous ? null : { entries: x.history.length, rules } }
  }
}

function learnedLists(L) {
  const all = allRules(L)
  return {
    rules: all
      .filter(r => r.strong)
      .map(r => ({
        key: r.key,
        category: r.category,
        subcategory: r.subcategory,
        account: r.account,
        n: r.n,
        catCount: r.catCount
      })),
    watching: all.filter(r => !r.strong && L.tallies[r.key].rev).map(r => ({ key: r.key, n: r.n, mixed: r.mixed }))
  }
}

// A still copy of Home, shown dimmed behind a review sheet so it really sits on top of Pocket Log.
function snapHome() {
  const d = document.documentElement.cloneNode(true)
  d.querySelectorAll("section[hidden],script,#toast,#clipBar,#sheetWrap,#pickWrap,template").forEach(e => e.remove())
  d.classList.remove("toSheet", "noAnim", "lock")
  d.classList.add("pcSnap")
  d.querySelectorAll(".a-fade,.a-push,.a-pop").forEach(e => e.classList.remove("a-fade", "a-push", "a-pop"))
  const st = document.createElement("style")
  st.textContent = "*,*::before,*::after{animation:none!important;transition:none!important}"
  d.querySelector("head").appendChild(st)
  return "<!DOCTYPE html>" + d.outerHTML
}
// Replace the page inside the open sheet without a blank frame: write the new page and start it in one go.
const SWAP_CLEAR =
  "(function(){var i=setTimeout(function(){},0);while(i>0){clearTimeout(i);clearInterval(i);i--}['pcHome','snapshot','requestExport','exportName','hideShareTip','req','pcSnap','reply'].forEach(function(k){try{delete window[k]}catch(e){window[k]=undefined}})})();"
const swapScript = (html, start) =>
  SWAP_CLEAR + "document.open();document.write(" + JSON.stringify(html) + ");document.close();" + start + ";true"
// ---- Settings screen ----
async function openSettings(pending) {
  let S = pending ? pending.settings : loadSettings()
  let L = pending ? pending.learning : loadLearning()
  const previous = pending ? loadSettings() : null
  const lists = learnedLists(L)
  const state = {
    stats: loadStats(),
    drafts: pending ? [] : listDrafts(),
    shared: pending ? [] : listShared(),
    settings: S,
    rules: lists.rules,
    watching: lists.watching,
    info: Object.assign({ version: VERSION, beta: onBeta(), calls: recentCalls() }, pending ? pending.info : {}),
    check: pending ? S : null,
    diff: pending && previous ? diffSettings(previous, S) : null
  }
  const web = new WebView()
  const boot = async (st, swap) => {
    const start = "(" + settingsUI.toString() + ")(" + JSON.stringify(st) + ")"
    if (swap) return web.evaluateJavaScript(swapScript(SETTINGS_HTML, start))
    await web.loadHTML(SETTINGS_HTML)
    await web.evaluateJavaScript(start + ";true")
  }
  await boot(state)
  let done = false,
    waiting = pending
  const shown = web.present(true)
  const view = shown.then(() => {
    done = true
  })
  // Reviews open inside this same sheet; "‹ Home" brings you back here.
  const savedDraft = t0 => {
    const d = listDrafts().find(d => {
      try {
        return fm.modificationDate(fm.joinPath(draftsDir, d.file)).getTime() >= t0 - 1500
      } catch (e) {
        return false
      }
    })
    return d ? d.file : ""
  }
  async function inSheet(run, pre, reopen) {
    let snap = ""
    try {
      snap = await web.evaluateJavaScript("(" + snapHome.toString() + ")()")
    } catch (e) {}
    const t0 = Date.now()
    const r = await run({ web, view: shown, snap, pre: !!pre })
    if (done || (r && r.closed)) {
      done = true
      return
    }
    const ls = learnedLists(L)
    await boot(
      {
        stats: loadStats(),
        drafts: listDrafts(),
        settings: S,
        rules: ls.rules,
        watching: ls.watching,
        info: { version: VERSION, beta: onBeta(), calls: recentCalls() },
        check: null,
        diff: null,
        tab: "settings",
        fromSheet: true,
        reopen: reopen || "",
        shared: listShared(),
        gone: (r && r.shared) || null,
        toast: savedDraft(t0) ? "Saved for later" : "",
        saved: savedDraft(t0)
      },
      true
    )
    lastReq = ""
    updateSent = false
  }
  const reply = m => (done ? null : web.evaluateJavaScript("window.reply(" + JSON.stringify(m) + ");true"))
  let lastReq = "",
    update = null,
    updateSent = false,
    clipSent = !!pending || !S
  const updateCheck = pending
    ? null
    : latestUpdate().then(v => {
        update = v
        return true
      })
  while (!done) {
    await Promise.race([view, new Promise(r => Timer.schedule(250, false, r))])
    if (done) break
    if (!clipSent) {
      clipSent = true
      try {
        const t = Pasteboard.pasteString()
        if (t && !seenClips().includes(clipFp(t))) await reply({ clip: { n: parsePacket(t, S.base).length } })
      } catch (e) {}
    }
    if (updateCheck && !updateSent && (await Promise.race([updateCheck, Promise.resolve(false)]))) {
      updateSent = true
      await reply({
        update: update
          ? { version: update.version, changes: Array.isArray(update.changes) ? update.changes.slice(0, 8) : [] }
          : update === null
            ? "none"
            : "offline"
      })
    }
    const raw = await web.evaluateJavaScript("(window.reqQ && window.reqQ.shift()) || ''")
    if (!raw || raw === lastReq) continue
    lastReq = raw
    const { action, data } = JSON.parse(raw)
    try {
      if (action === "acceptImport" && waiting) {
        writeJSON("settings.json", waiting.settings)
        writeJSON("learning.json", waiting.learning)
        S = waiting.settings
        L = waiting.learning
        waiting = null
        const l = learnedLists(L)
        await reply({
          settings: S,
          rules: l.rules,
          watching: l.watching,
          toast: { title: "Settings imported", sub: "Next: get the Pocket Log shortcut." }
        })
      } else if (action === "refresh") {
        let x
        try {
          x = await readBackupFile()
        } catch (e) {
          await reply({ toast: String(e.message || e) })
          continue
        }
        if (!x) {
          await reply({ toast: "No file chosen" })
          continue
        }
        waiting = buildFromBackup(x, S)
        await reply({ check: waiting.settings, diff: S ? diffSettings(S, waiting.settings) : null, info: waiting.info })
      } else if (action === "manualSetup") {
        S = manualSettings()
        L = emptyLearning()
        writeJSON("settings.json", S)
        writeJSON("learning.json", L)
        await reply({
          settings: S,
          rules: [],
          watching: [],
          toast: { title: "Set up later", sub: "Add accounts in Settings → Edit." }
        })
      } else if (action === "saveSettings") {
        S = data
        S.updated = S.updated || new Date().toISOString()
        writeJSON("settings.json", S)
      } else if (action === "deleteRule") {
        if (!L.ignored.includes(data)) L.ignored.push(data)
        writeJSON("learning.json", L)
      } else if (action === "resetLearning") {
        L = emptyLearning()
        writeJSON("learning.json", L)
      } else if (action === "copyPrompt") {
        Pasteboard.copyString(chatPrompt(S, L))
        await reply({ toast: { title: "Instructions copied", sub: "Paste them into your favourite AI." } })
      } else if (action === "paste") {
        const t = Pasteboard.pasteString()
        if (!t) {
          await reply({ toast: { kind: "bad", title: "Nothing to paste" } })
          continue
        }
        try {
          parsePacket(t, S.base)
        } catch (e) {
          await reply({ toast: { kind: "bad", title: "No transactions could be found" } })
          continue
        }
        markClip(t)
        await inSheet(h => startReview(t, "", S, h), data === "pre")
        L = loadLearning()
      } else if (action === "dismissClip") {
        const t = Pasteboard.pasteString()
        if (t) markClip(t)
      } else if (action === "resume") {
        const fromPage = data.startsWith("page:"),
          name = fromPage ? data.slice(5) : data
        const f = fm.joinPath(draftsDir, name)
        if (fm.fileExists(f)) {
          await inSheet(h => review(JSON.parse(fm.readString(f)), name, S, h), true, fromPage ? "draftsPage" : "")
          L = loadLearning()
        }
      } else if (action === "getShortcut") {
        Safari.open((LATEST && LATEST.shortcut) || SHORTCUT_URL)
      } else if (action === "openShortcuts") {
        Safari.open("shortcuts://")
      } else if (action === "runShortcut") {
        Safari.open("shortcuts://run-shortcut?name=" + encodeURIComponent("Pocket Log"))
      } else if (action === "openIosSettings") {
        Safari.open("App-prefs:")
      } else if (action === "deleteDraft") {
        const f = fm.joinPath(draftsDir, String(data || "").replace(/[\/]/g, ""))
        if (fm.fileExists(f)) fm.remove(f)
        await reply({ drafts: listDrafts(), shared: listShared(), toast: "Review deleted" })
      } else if (action === "resetAll") {
        for (const n of ["settings.json", "learning.json"]) if (fm.fileExists(P(n))) fm.remove(P(n))
        for (const f of fm.listContents(draftsDir)) fm.remove(fm.joinPath(draftsDir, f))
        // Old import files too, or entries logged before the reset come back as duplicates.
        if (fm.fileExists(P("Exports")))
          for (const f of fm.listContents(P("Exports"))) fm.remove(fm.joinPath(P("Exports"), f))
        S = null
        L = emptyLearning()
        await reply({ fresh: true, toast: "Pocket Log was reset" })
      } else if (action === "checkUpdate") {
        update = await latestUpdate()
        updateSent = true
        await reply({
          update: update
            ? { version: update.version, changes: Array.isArray(update.changes) ? update.changes.slice(0, 8) : [] }
            : update === null
              ? "none"
              : "offline"
        })
      } else if (action === "toggleBeta") {
        setBeta(!onBeta())
        update = await latestUpdate()
        await reply({
          beta: onBeta(),
          toast: onBeta() ? "Beta updates on" : "Beta updates off",
          update: update
            ? { version: update.version, changes: Array.isArray(update.changes) ? update.changes.slice(0, 8) : [] }
            : update === null
              ? "none"
              : "offline"
        })
      } else if (action === "installUpdate") {
        if (update) await reply({ toast: await installUpdate(update) })
      }
    } catch (e) {
      await reply({ toast: "Error: " + (e.message || e) })
    }
  }
  return loadSettings()
}

// ---- First run ----
// No backup: a bare start the user fills in under Settings → Edit.
function manualSettings() {
  return {
    schema: SCHEMA,
    source: "manual",
    updated: new Date().toISOString(),
    base: "GBP",
    currencies: ["GBP"],
    accounts: [{ name: "Cash", group: "", verified: false }],
    cats: {
      Expense: [{ name: "Other", verified: false, subs: [] }],
      Income: [{ name: "Other", verified: false, subs: [] }]
    },
    ai: { noteExamples: [] }
  }
}

// ---- Review ----
function freshRows(rows, base) {
  return rows.map(r =>
    Object.assign({ tag: "", gbp: "", status: "Pending" }, r, {
      currency: r.currency || base,
      orig: [r.category || "", r.subcategory || "", r.account || "", r.note || ""].join("|")
    })
  )
}
function learnApproved(L, file, rows) {
  let n = 0
  rows.forEach((r, i) => {
    const id = file + "#" + i
    if (r.status !== "Approved" || L.seen.includes(id)) return
    learnOne(L, r)
    if (r.card && r.account) L.cards[r.card] = r.account
    const t = L.tallies[merchantKey(r.note)]
    if (t) t.rev = (t.rev || 0) + 1
    L.seen.push(id)
    n++
  })
  if (L.seen.length > 3000) L.seen = L.seen.slice(-2000)
  return n
}

// {{include shared/duplicates.js}}

// Was the last prompt Pocket Core built of this kind, in the last 15 minutes? Forgets it after.
// What the shortcut last asked for (statement or pictures), if it was in the last 15 minutes.
function lastPrompt() {
  const f = P("last-prompt.json")
  if (!fm.fileExists(f)) return null
  try {
    const p = JSON.parse(fm.readString(f))
    fm.remove(f)
    return Date.now() - p.at < 15 * 60e3 ? p : null
  } catch (e) {
    return null
  }
}
// Which AI the shortcut should ask. Auto uses ChatGPT, and Apple's on-device model when
// there's no internet. Remembered for 15 minutes so the review can say how it was made.
async function pickModel() {
  const S = loadSettings() || {},
    pref = S.aiModel || "auto"
  let model = pref === "device" ? "device" : "chatgpt"
  if (pref === "auto") {
    try {
      const r = new Request("https://www.apple.com/library/test/success.html")
      r.timeoutInterval = 4
      await r.loadString()
      if (!r.response || r.response.statusCode >= 400) model = "device"
    } catch (e) {
      model = "device"
    }
  }
  fm.writeString(P("last-model.json"), JSON.stringify({ model, at: Date.now() }))
  return model
}
// True when the reply now arriving was made by the on-device model. Forgets it after.
function madeOnDevice() {
  const f = P("last-model.json")
  if (!fm.fileExists(f)) return false
  try {
    const m = JSON.parse(fm.readString(f))
    fm.remove(f)
    return m.model === "device" && Date.now() - m.at < 15 * 60e3
  } catch (e) {
    return false
  }
}
// "2 pictures · 1 entry found": said on the review when pictures gave fewer entries.
function picturesNotice(p, found) {
  if (!p || p.mode !== "receipt" || p.pictures < 2 || found >= p.pictures) return ""
  const unread = p.unreadable || 0
  return (
    p.pictures +
    " pictures · " +
    found +
    (found === 1 ? " entry" : " entries") +
    " found" +
    (unread ? " · " + unread + " couldn't be read" : ". Same purchase twice, or no payment in one?")
  )
}

// What's already logged in the last few weeks, for the duplicate guard: entries in the
// import files Pocket Core made, and in other drafts.
function recentLogged(file, base) {
  const out = [],
    since = Date.now() - 45 * 864e5
  const folder = P("Exports")
  for (const f of filesIn("Exports", ".tsv")) {
    const m = /^import-(\d{4}-\d\d-\d\d)/.exec(f)
    if (!m || Date.parse(m[1]) < since) continue
    try {
      const [head, ...lines] = fm.readString(fm.joinPath(folder, f)).trim().split("\n")
      const multi = head.split("\t").length > 9
      for (const l of lines) {
        const c = l.split("\t"),
          [mm, dd, yy] = c[0].split("/")
        const foreign = multi && c[10]
        out.push({
          date: yy + "-" + mm + "-" + dd,
          note: c[4],
          amount: foreign ? c[9] : c[5],
          currency: foreign ? c[10] : base,
          where: "imported"
        })
      }
    } catch (e) {}
  }
  for (const f of fm.listContents(draftsDir).filter(x => x.endsWith(".json") && x !== file)) {
    try {
      for (const r of JSON.parse(fm.readString(fm.joinPath(draftsDir, f))).rows || [])
        if (r.status === "Pending" && Date.parse(r.date) >= since)
          out.push({ date: r.date, note: r.note, amount: r.amount, currency: r.currency || base, where: "draft" })
    } catch (e) {}
  }
  return out
}

async function review(s, file, S, host) {
  delete s.fresh // opened, so its new payments have been seen
  const cfg = {
    accounts: accountNames(S),
    expense: catMap(S, "Expense"),
    income: catMap(S, "Income"),
    base: S.base,
    symbol: symbolFor(S.base),
    logged: recentLogged(file, S.base),
    shareTip: true,
    home: !!host,
    snap: (host && host.snap) || "",
    pre: !!(host && host.pre),
    unv: {
      acc: S.accounts.filter(a => !a.verified).map(a => a.name),
      cat: ["Expense", "Income"]
        .flatMap(k =>
          ((S.cats || {})[k] || []).flatMap(c =>
            [c.verified ? null : k + "|" + c.name].concat(
              (c.subs || []).filter(x => !x.verified).map(x => k + "|" + c.name + "|" + x.name)
            )
          )
        )
        .filter(Boolean)
    }
  }
  let last = JSON.stringify(s)
  fm.writeString(fm.joinPath(draftsDir, file), last)
  const web = host ? host.web : new WebView()
  const startUI =
    "(" + runUI.toString() + ")(" + JSON.stringify(s) + "," + JSON.stringify(cfg) + ",(" + tsv.toString() + "),false)"
  if (host) await web.evaluateJavaScript(swapScript(REVIEW_HTML, startUI))
  else {
    await web.loadHTML(REVIEW_HTML)
    await web.evaluateJavaScript(startUI + ";true")
  }
  let done = false,
    home = false,
    afterClose = "",
    handling = false,
    sharedNow = null
  const view = (host ? host.view : web.present(false)).then(() => {
    done = true
  })
  const call = code => web.evaluateJavaScript(code + ";true")
  async function release(msg) {
    if (!done) await call("window.finishSharing(" + JSON.stringify(msg) + ")")
  }
  // A finished share locks the review: it moves from Waiting to Shared.
  async function markShared() {
    const b = JSON.parse(last)
    b.shared = Date.now()
    last = JSON.stringify(b)
    fm.writeString(fm.joinPath(draftsDir, file), last)
    sharedNow = draftInfo(file, b)
    // Shared: the review closes by itself and Home shows it folding away.
    if (!done) await call("window.markShared(" + b.shared + ");window.pcClose&&setTimeout(window.pcClose,350)")
  }
  async function sync() {
    const [snapshot, request, filename, hideTip, goHome, dup] = JSON.parse(
      await web.evaluateJavaScript(
        'JSON.stringify([window.snapshot,window.requestExport||"",window.exportName,window.hideShareTip||"",window.pcHome==="1"?"1":"",window.pcDup||""])'
      )
    )
    if (goHome) home = true
    // Duplicate to edit: the copy is saved as a new review; the shared one stays as it was.
    if (dup) {
      let name = stamp() + ".json"
      while (fm.fileExists(fm.joinPath(draftsDir, name))) name = stamp() + "1.json"
      file = name
      sharedNow = null
      await call('window.pcDup=""')
    }
    if (hideTip && !(S.ui && S.ui.hideShareTip)) {
      S.ui = Object.assign({}, S.ui, { hideShareTip: true })
      writeJSON("settings.json", S)
    }
    if (snapshot && snapshot !== last) {
      fm.writeString(fm.joinPath(draftsDir, file), snapshot)
      last = snapshot
    }
    if (!request || handling) return
    handling = true
    const batch = JSON.parse(snapshot || last),
      accepted = batch.rows.filter(x => x.status === "Approved")
    if (!accepted.length || batch.rows.some(x => x.status === "Pending")) {
      await release("Finish reviewing the transactions first.")
      handling = false
      return
    }
    const out = tsv(accepted, S.base)
    if (!/^import-\d{4}-\d\d-\d\d_\d{6}-[a-z0-9]{3,4}\.tsv$/.test(filename)) throw Error("Invalid export name")
    const folder = P("Exports")
    if (!fm.fileExists(folder)) fm.createDirectory(folder, true)
    let dest = fm.joinPath(folder, filename),
      n = 1
    while (fm.fileExists(dest)) dest = fm.joinPath(folder, filename.slice(0, -4) + "-" + ++n + ".tsv")
    fm.writeString(dest, out)
    if (fm.readString(dest) !== out) throw Error("File verification failed")
    if (!S.statsOff)
      bumpStats(st => {
        if (st.counted.includes(file)) return
        st.counted.push(file)
        if (st.counted.length > 400) st.counted = st.counted.slice(-300)
        st.files++
        st.imported += accepted.length
        st.excluded += batch.rows.filter(x => x.status === "Excluded").length
        accepted.forEach(x => {
          const c = x.currency || S.base
          st.totals[c] = Math.round(((st.totals[c] || 0) + (parseFloat(x.amount) || 0)) * 100) / 100
          if (x.orig === undefined) return
          if (x.orig === [x.category || "", x.subcategory || "", x.account || "", x.note || ""].join("|")) st.kept++
          else st.corrected++
        })
      })
    if (request === "archive") {
      await markShared()
      await release("")
      handling = false
      return
    }
    if (done) {
      afterClose = dest
      return
    }
    try {
      const res = await ShareSheet.present([dest])
      if (res && res.completed === false) {
        await release("")
        handling = false
        return
      }
      await markShared()
    } catch (error) {
      if (/cancel|abort/i.test(String(error))) {
        await release("")
        handling = false
        return
      }
      afterClose = dest
      if (!done)
        await call(
          'document.getElementById("export").textContent="Close with × to share";document.getElementById("shareHint").textContent="iOS needs the review closed to show the share sheet."'
        )
      return
    }
    await release("")
    handling = false
  }
  while (!done && !home) {
    await Promise.race([view, new Promise(r => Timer.schedule(250, false, r))])
    if (!done) {
      try {
        await sync()
      } catch (err) {
        if (!done) throw err
      }
    }
  }
  if (!home) {
    try {
      await sync()
    } catch (e) {
      console.log(String(e))
    }
  }
  if (afterClose) {
    const res = await ShareSheet.present([afterClose])
    if (!res || res.completed !== false) await markShared()
  }
  // Learn from what you approved (your corrections included).
  const L = loadLearning()
  if (learnApproved(L, file, JSON.parse(last).rows)) writeJSON("learning.json", L)
  return { closed: done, shared: sharedNow }
}

// Reviews with entries still waiting, newest first.
function listDrafts() {
  const out = []
  for (const f of fm
    .listContents(draftsDir)
    .filter(x => x.endsWith(".json"))
    .sort()
    .reverse()) {
    try {
      const d = JSON.parse(fm.readString(fm.joinPath(draftsDir, f))),
        rows = d.rows || [],
        ap = !!d.applePay
      const info = draftInfo(f, d)
      // Waiting until it's shared: still to review, or approved and ready to share.
      if (!d.shared && (info.left || rows.some(r => r.status === "Approved"))) out.push(info)
    } catch (e) {}
    if (out.length >= 60) break
  }
  return out
}
// One review's row on Home and in See all.
function draftInfo(f, d) {
  const rows = d.rows || [],
    ap = !!d.applePay,
    left = rows.filter(r => r.status === "Pending").length
  const unit = ap ? (rows.length === 1 ? " payment" : " payments") : rows.length === 1 ? " entry" : " entries"
  return {
    file: f,
    auto: ap,
    left,
    ready: !left,
    fresh: (ap && d.fresh) || 0,
    label: ap ? "Apple Pay · " + draftLabel(f, true) : draftLabel(f),
    detail: d.shared
      ? rows.filter(r => r.status === "Approved").length + unit + " · shared " + sharedLabel(d.shared)
      : rows.length + unit + " · " + (left ? left + " to review" : "ready to share")
  }
}
// Reviews already shared to Money Manager, newest share first. They open locked.
function listShared() {
  const out = []
  for (const f of fm.listContents(draftsDir).filter(x => x.endsWith(".json"))) {
    try {
      const d = JSON.parse(fm.readString(fm.joinPath(draftsDir, f)))
      if (d.shared) out.push(Object.assign(draftInfo(f, d), { shared: d.shared }))
    } catch (e) {}
  }
  return out.sort((a, b) => b.shared - a.shared).slice(0, 60)
}
// "21 Dec, 19:47"
function sharedLabel(t) {
  const d = new Date(t)
  return (
    d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) +
    ", " +
    String(d.getHours()).padStart(2, "0") +
    ":" +
    String(d.getMinutes()).padStart(2, "0")
  )
}
// "Today, 09:52", "Yesterday, 18:10" or "Sat 20 Dec, 09:52" (day only for Apple Pay).
function draftLabel(f, dayOnly) {
  const n = f.split(".")[0]
  const d =
    n.length === 17
      ? new Date(+n.slice(0, 4), +n.slice(4, 6) - 1, +n.slice(6, 8), +n.slice(8, 10), +n.slice(10, 12))
      : new Date(Number(n))
  if (isNaN(d)) return n
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()),
    now = new Date(),
    today = new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    diff = Math.round((today - day) / 864e5)
  const name =
    diff === 0
      ? "Today"
      : diff === 1
        ? "Yesterday"
        : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
  return dayOnly
    ? name
    : name + ", " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")
}
function stamp() {
  const d = new Date(),
    p = (v, n = 2) => String(v).padStart(n, "0")
  return (
    d.getFullYear() +
    p(d.getMonth() + 1) +
    p(d.getDate()) +
    p(d.getHours()) +
    p(d.getMinutes()) +
    p(d.getSeconds()) +
    p(d.getMilliseconds(), 3)
  )
}

// A new review from the AI's reply: rules applied, and for a statement, what's already
// logged left out. Throws when the reply has no transactions.
function newDraft(packet, file, S, host) {
  const rows = freshRows(applyRules(loadLearning(), parsePacket(packet, S.base)), S.base)
  // Ticks "Log your first entry" on Home's setup checklist.
  if (!(S.setup || {}).tried) {
    S.setup = Object.assign(S.setup || {}, { tried: true })
    writeJSON("settings.json", S)
  }
  bumpStats(st => {
    st[host ? "ai" : "siri"]++
    st.received += rows.length
  })
  const lp = host ? null : lastPrompt(),
    statement = !!lp && lp.mode === "statement",
    device = !host && madeOnDevice(),
    notice = [
      device ? "Made with Apple's on-device model. Check each entry closely." : "",
      picturesNotice(lp, rows.length)
    ]
      .filter(Boolean)
      .join(" · ")
  // A statement repeats what's already imported: leave those rows out (they can be put back).
  // A match still waiting in another draft only gets the Duplicate? warning, since that
  // draft may never be shared.
  if (statement) {
    const logged = recentLogged(file, S.base).filter(x => x.where === "imported")
    for (const r of rows)
      if (findDuplicate(r, logged)) {
        r.status = "Skipped"
        r.dupAuto = true
      }
  }
  return Object.assign({ i: 0, rows, newReview: true, statement }, notice ? { notice } : {})
}

async function startReview(packet, id, S, host) {
  const file = (id || stamp()) + ".json"
  const existing = fm.joinPath(draftsDir, file)
  if (id && fm.fileExists(existing)) return await review(JSON.parse(fm.readString(existing)), file, S, host)
  let state
  try {
    state = newDraft(packet, file, S, host)
  } catch (e) {
    await tell("Pocket Core", String(e.message || e))
    return
  }
  return await review(state, file, S, host)
}

// Long replies (bank statements) are too big to pass in a link, so the shortcut saves
// them in the background first (SAVE), then opens Pocket Core with just the id (OPEN).
function saveReply(id, packet, S) {
  const file = id + ".json"
  try {
    fm.writeString(fm.joinPath(draftsDir, file), JSON.stringify(newDraft(packet, file, S, false)))
    return "OK"
  } catch (e) {
    fm.writeString(P("last-error.txt"), statementError() || String(e.message || e))
    return "ERROR"
  }
}
// Why a statement gave nothing: was any text read from the file at all?
function statementError() {
  try {
    const p = JSON.parse(fm.readString(P("last-prompt.json")))
    if (p.mode !== "statement") return ""
    return p.chars < 40
      ? "No text could be read from that file (" +
          p.chars +
          " characters). It may be a scanned PDF: take screenshots of the statement and use Choose from Photos instead."
      : "ChatGPT found no transactions in the statement (" +
          p.chars +
          " characters read). Try a shorter statement, or screenshots."
  } catch (e) {
    return ""
  }
}
async function openSaved(id, S) {
  const f = fm.joinPath(draftsDir, id + ".json")
  if (fm.fileExists(f)) return await review(JSON.parse(fm.readString(f)), id + ".json", S)
  const err = P("last-error.txt")
  await tell("Pocket Core", fm.fileExists(err) ? fm.readString(err) : "No transactions could be found.")
  if (fm.fileExists(err)) fm.remove(err)
}

// ---- Apple Pay: the Wallet trigger calls in twice per payment, without opening anything ----
// That day's Apple Pay draft while it still has payments to review; a new one if none.
function applePayDraft(day) {
  const prefix = day.replace(/-/g, "")
  for (const f of fm
    .listContents(draftsDir)
    .filter(x => x.endsWith(".json") && x.startsWith(prefix))
    .sort()
    .reverse()) {
    try {
      const s = JSON.parse(fm.readString(fm.joinPath(draftsDir, f)))
      if (s.applePay && s.rows.some(r => r.status === "Pending")) return { file: f, s }
    } catch (e) {}
  }
  const now = stamp()
  return {
    file: (now.startsWith(prefix) ? now : prefix + now.slice(8)) + ".json",
    s: { i: 0, rows: [], newReview: true, applePay: true }
  }
}
// 1. APPLEPAY / id / amount / merchant / card: save the payment straight away (rules only), then
//    return the AI prompt. "SKIP" tells the shortcut to stop (not set up, or switched off).
function applePayIn(input) {
  const [, id, amount, merchant, card] = input.split("\n").map(x => x.trim())
  const S = loadSettings()
  if (!S || !S.applePayOn || !/^\d{17}$/.test(id || "")) return "SKIP"
  const L = loadLearning(),
    pay = applePayFacts(S, L, { id, amount, merchant, card })
  const d = applePayDraft(pay.date)
  if (!d.s.rows.some(r => r.payId === id)) {
    d.s.rows.push(freshRows([applePayRow(L, pay)], S.base)[0])
    d.s.fresh = (d.s.fresh || 0) + 1
    fm.writeString(fm.joinPath(draftsDir, d.file), JSON.stringify(d.s))
    bumpStats(st => {
      st.applePay = (st.applePay || 0) + 1
      st.received++
    })
  }
  return applePayPrompt(S, L, pay)
}
// 2. APPLEPAY-AI|id|reply: put the AI's category and note on the saved payment.
function applePayAi(id, reply) {
  const S = loadSettings()
  if (!S) return "SKIP"
  const L = loadLearning()
  for (const f of fm.listContents(draftsDir).filter(x => x.endsWith(".json"))) {
    const path = fm.joinPath(draftsDir, f)
    let s
    try {
      s = JSON.parse(fm.readString(path))
    } catch (e) {
      continue
    }
    const i = s.applePay ? s.rows.findIndex(r => r.payId === id && r.status === "Pending") : -1
    if (i < 0) continue
    const next = mergeApplePay(s.rows[i], reply, S, L)
    if (!next) return "KEPT"
    s.rows[i] = freshRows([next], S.base)[0]
    fm.writeString(path, JSON.stringify(s))
    return "OK"
  }
  return "GONE"
}

// Files in a folder of Pocket Core's, or none if the folder doesn't exist yet.
function filesIn(name, ext) {
  try {
    return fm.listContents(P(name)).filter(x => x.endsWith(ext))
  } catch (e) {
    return []
  }
}

// ---- Home screen widget ----
// What's waiting (pending entries across drafts, newest first) and the expenses logged for
// today's date. Read from files only: no network, no AI.
function widgetSummary(base) {
  const today = todayISO(),
    out = { pending: 0, applePay: 0, today: 0, recent: [] }
  for (const f of fm
    .listContents(draftsDir)
    .filter(x => x.endsWith(".json"))
    .sort()
    .reverse()) {
    try {
      const d = JSON.parse(fm.readString(fm.joinPath(draftsDir, f)))
      for (const r of (d.rows || []).filter(r => r.status === "Pending")) {
        out.pending++
        if (d.applePay) out.applePay++
        if (out.recent.length < 3)
          out.recent.push({ note: r.note || "Entry", amount: r.amount, currency: r.currency || base })
      }
    } catch (e) {}
  }
  // Sharing the same review twice makes two import files: count each entry once.
  const seen = new Set()
  for (const f of filesIn("Exports", ".tsv")) {
    try {
      for (const l of fm
        .readString(fm.joinPath(P("Exports"), f))
        .trim()
        .split("\n")
        .slice(1)) {
        const c = l.split("\t"),
          [mm, dd, yy] = c[0].split("/")
        if (yy + "-" + mm + "-" + dd !== today || c[6] !== "Expense") continue
        const key = [c[1], c[4], c[5]].join("|")
        if (seen.has(key)) continue
        seen.add(key)
        out.today += Number(c[5]) || 0
      }
    } catch (e) {}
  }
  return out
}

function buildWidget(S) {
  const coral = new Color("#ff573d"),
    ink = Color.dynamic(new Color("#1c1c1e"), Color.white()),
    muted = Color.dynamic(new Color("#8e8e93"), new Color("#98989d")),
    soft = Color.dynamic(new Color("#fff1ee"), new Color("#3a2421")),
    medium = config.widgetFamily === "medium"
  const w = new ListWidget()
  w.backgroundColor = Color.dynamic(Color.white(), new Color("#1c1c1e"))
  w.url = URLScheme.forRunningScript()
  w.refreshAfterDate = new Date(Date.now() + 15 * 60e3)
  w.setPadding(14, 16, 14, 16)
  const text = (stack, t, font, color) => {
    const x = stack.addText(t)
    x.font = font
    x.textColor = color
    x.lineLimit = 1
    return x
  }
  const money = (amount, cur) => symbolFor(cur) + Number(amount || 0).toFixed(2)

  // Header: a coral mark and the name, then the numbers at the bottom.
  const head = w.addStack()
  head.centerAlignContent()
  const dot = head.addStack()
  dot.size = new Size(18, 18)
  dot.cornerRadius = 9
  dot.backgroundColor = coral
  dot.centerAlignContent()
  const glyph = dot.addImage(SFSymbol.named("square.and.pencil").image)
  glyph.imageSize = new Size(10, 10)
  glyph.tintColor = Color.white()
  head.addSpacer(6)
  text(head, "Pocket Log", Font.semiboldSystemFont(12), muted)
  head.addSpacer()
  w.addSpacer()
  const body = w.addStack()
  body.bottomAlignContent()
  const left = body.addStack()
  left.layoutVertically()

  if (!S) {
    text(left, "Open to set up", Font.mediumSystemFont(14), ink)
    return w
  }
  const sum = widgetSummary(S.base)
  if (sum.pending) {
    text(left, String(sum.pending), Font.boldRoundedSystemFont(40), ink)
    text(left, "to review", Font.mediumSystemFont(13), muted)
  } else {
    const ok = left.addImage(SFSymbol.named("checkmark.circle.fill").image)
    ok.imageSize = new Size(30, 30)
    ok.tintColor = new Color("#34c759")
    left.addSpacer(4)
    text(left, "All caught up", Font.semiboldSystemFont(14), ink)
  }
  left.addSpacer(8)
  // Footer: today's logged spend, and an Apple Pay pill when some are waiting.
  const foot = left.addStack()
  foot.centerAlignContent()
  text(foot, "Today ", Font.systemFont(12), muted)
  text(foot, money(sum.today, S.base), Font.semiboldSystemFont(12), ink)
  if (sum.applePay) {
    left.addSpacer(5)
    const pill = left.addStack()
    pill.backgroundColor = soft
    pill.cornerRadius = 8
    pill.setPadding(2, 7, 2, 7)
    text(pill, sum.applePay + " Apple Pay", Font.semiboldSystemFont(11), coral)
  }

  // Medium: the newest entries waiting, beside the count.
  if (medium && sum.recent.length) {
    body.addSpacer(18)
    const right = body.addStack()
    right.layoutVertically()
    sum.recent.forEach((r, i) => {
      if (i) right.addSpacer(8)
      const row = right.addStack()
      row.centerAlignContent()
      text(row, r.note, Font.mediumSystemFont(13), ink)
      row.addSpacer()
      text(row, r.amount ? money(r.amount, r.currency) : "—", Font.semiboldSystemFont(13), coral)
    })
  }
  return w
}

// Beta only: the last few times Pocket Core was called, shown in Settings to trace problems.
function logCall(input) {
  if (!onBeta()) return
  try {
    const f = P("calls.json"),
      list = fm.fileExists(f) ? JSON.parse(fm.readString(f)) : []
    const d = new Date(),
      t = [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, "0")).join(":")
    const what = input
      ? input.replace(/\s+/g, " ").slice(0, 28) + (input.length > 28 ? " (" + input.length + ")" : "")
      : "(empty) q=" + JSON.stringify(Object.keys(args.queryParameters || {})) + " url=" + String(args.url || "").length
    list.unshift(t + (config.runsInApp ? " app " : " bg ") + what)
    fm.writeString(f, JSON.stringify(list.slice(0, 8)))
  } catch (e) {}
}
function recentCalls() {
  try {
    return onBeta() && fm.fileExists(P("calls.json")) ? JSON.parse(fm.readString(P("calls.json"))) : []
  } catch (e) {
    return []
  }
}
// ---- Entry point ----
async function main() {
  if (config.runsInWidget) {
    Script.setWidget(buildWidget(loadSettings()))
    Script.complete()
    return
  }
  const raw = args.queryParameters.data || args.shortcutParameter || (args.plainTexts || [])[0] || ""
  const input = typeof raw === "string" ? raw : JSON.stringify(raw)
  logCall(input)

  // 1. Silent call from a shortcut: build the AI prompt and hand it back.
  // "PROMPT:voice+" also picks the AI model in the same call (Settings → AI model): the prompt
  // then starts with "@device" when Apple's on-device model should answer. One call instead of
  // two, because a second Pocket Core call straight after the first never returns.
  const pm = /^PROMPT:(voice|receipt|statement)(\+?)\s*\n?([\s\S]*)$/i.exec(input)
  if (pm) {
    const S = loadSettings()
    if (!S) {
      Script.setShortcutOutput("SETUP")
      Script.complete()
      return
    }
    const L = loadLearning(),
      text = pm[3].trim()
    const mode = pm[1].toLowerCase()
    // The reply comes back separately (PL1), so remember what was asked for.
    if (mode === "statement")
      fm.writeString(P("last-prompt.json"), JSON.stringify({ mode, at: Date.now(), chars: text.length }))
    if (mode === "receipt") {
      const pics = text.split("---NEXT RECEIPT---").map(t => t.trim())
      fm.writeString(
        P("last-prompt.json"),
        JSON.stringify({
          mode,
          at: Date.now(),
          pictures: pics.length,
          unreadable: pics.filter(t => t === "[Unreadable picture]" || !t).length
        })
      )
    }
    const prompt =
      mode === "voice"
        ? voicePrompt(S, L, text, todayISO())
        : mode === "statement"
          ? statementPrompt(S, L, text, todayISO())
          : receiptPrompt(S, L, text, todayISO())
    const device = pm[2] === "+" && (await pickModel()) === "device"
    Script.setShortcutOutput((device ? "@device\n" : "") + prompt)
    Script.complete()
    return
  }

  // 0. The shortcut asks which AI to use: "chatgpt" or "device" (Apple's on-device model).
  if (input.length < 60 && /MODEL\?/.test(input)) {
    Script.setShortcutOutput(await pickModel())
    Script.complete()
    return
  }

  const sv = /^SAVE\|(\d{17})\|([\s\S]*)$/.exec(input)
  if (sv) {
    const S = loadSettings()
    Script.setShortcutOutput(S ? saveReply(sv[1], sv[2], S) : "SETUP")
    Script.complete()
    return
  }

  if (/^APPLEPAY\n/.test(input) || /^APPLEPAY-AI\|/.test(input)) {
    const m = /^APPLEPAY-AI\|(\d{17})\|([\s\S]*)$/.exec(input)
    Script.setShortcutOutput(m ? applePayAi(m[1], m[2]) : applePayIn(input))
    Script.complete()
    return
  }

  let S = loadSettings()
  if (!S) {
    // Not set up yet: Home's checklist starts with importing the backup.
    if (config.runsInApp) return await openSettings()
    Script.setShortcutOutput("SETUP")
    Script.complete()
    return
  }

  // 2. The AI's batch, opened from a shortcut: PL1|<17-digit id>|<batch>  (LV6 also accepted)
  const om = /^OPEN\|(\d{17})$/.exec(input.trim())
  if (om) return await openSaved(om[1], S)
  const bm = /^(?:PL1|LV6)\|(?:(\d{17})\|)?([\s\S]*)$/.exec(input)
  if (bm) return await startReview(bm[2], bm[1], S)
  if (/^\s*\d{4}-\d\d-\d\d\|/.test(input)) return await startReview(input, "", S)

  // 3. Opened by hand: the home page. A shortcut can't show it, so say what arrived instead
  //    of opening a screen nobody sees.
  if (!config.runsInApp) {
    fm.writeString(P("last-unknown.txt"), new Date().toISOString() + "\n" + typeof raw + "\n" + input.slice(0, 500))
    Script.setShortcutOutput("UNKNOWN")
    Script.complete()
    return
  }
  await openSettings()
}

try {
  await main()
} catch (e) {
  if (config.runsInApp) {
    const a = new Alert()
    a.title = "Pocket Core"
    a.message = String(e.message || e)
    a.addAction("Close")
    await a.presentAlert()
  } else {
    Script.setShortcutOutput("ERROR: " + (e.message || e))
    Script.complete()
  }
}
