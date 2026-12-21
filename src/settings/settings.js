// The Home and Settings screens' page code, injected into a web view with
// settings.html. It talks to the script through window.reqQ (page to script, a queue) and
// window.reply (script to page).
function settingsUI(state) {
  const $ = id => document.getElementById(id)
  const esc = v =>
    String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
  // Before a backup is imported there are no settings: Home shows the checklist only.
  const EMPTY = () => ({
    empty: true,
    base: "",
    currencies: [],
    accounts: [],
    cats: { Expense: [], Income: [] },
    setup: {}
  })
  let S = state.settings || EMPTY(),
    R = state.rules,
    W = state.watching,
    info = state.info || {}
  window.reqQ = []
  const send = (action, data) => {
    // Queued, so two actions sent together (open a link, then save) both arrive.
    if (action === "saveSettings" && S.empty) return
    window.reqQ.push(JSON.stringify({ action, data, t: Date.now() }))
  }
  function toast(msg) {
    const t = $("toast"),
      m = typeof msg === "string" ? { title: msg } : msg
    t.className = m.kind || ""
    t.innerHTML =
      '<span class="tIc">' +
      (m.kind === "bad" ? "!" : "✓") +
      "</span><div><b>" +
      esc(m.title) +
      "</b>" +
      (m.sub ? "<small>" + esc(m.sub) + "</small>" : "") +
      "</div>"
    t.hidden = false
    t.classList.remove("in")
    void t.offsetWidth
    t.classList.add("in")
    t.onclick = () => {
      t.hidden = true
    }
    clearTimeout(toast.h)
    toast.h = setTimeout(
      () => {
        t.hidden = true
      },
      m.sub ? 5200 : 2600
    )
  }
  // Drag a toast down to put it away.
  {
    const t = $("toast")
    let ty = null
    t.addEventListener("touchstart", e => (ty = { y: e.touches[0].clientY, dy: 0 }), { passive: true })
    t.addEventListener(
      "touchmove",
      e => {
        if (!ty) return
        ty.dy = Math.max(0, e.touches[0].clientY - ty.y)
        t.style.transition = "none"
        t.style.transform = "translateY(" + ty.dy + "px)"
        t.style.opacity = String(Math.max(0.2, 1 - ty.dy / 140))
      },
      { passive: true }
    )
    t.addEventListener(
      "touchend",
      () => {
        if (!ty) return
        const away = ty.dy > 36
        ty = null
        t.style.transition = "transform .2s ease, opacity .2s ease"
        t.style.transform = away ? "translateY(120%)" : ""
        t.style.opacity = away ? "0" : ""
        setTimeout(() => {
          if (away) t.hidden = true
          t.style.transition = t.style.transform = t.style.opacity = ""
        }, 210)
      },
      { passive: true }
    )
  }
  let TAB = "settings"
  const TABS = ["settings", "prefs"]
  let CUR = null
  show.chk = Date.now()
  function show(id) {
    const from = CUR
    CUR = id
    const D = { settings: 0, prefs: 0, list: 2, item: 3, renPage: 4 },
      dp = x => D[x] ?? 1
    const anim = !from || from === id ? "" : dp(id) === dp(from) ? "a-fade" : dp(id) > dp(from) ? "a-push" : "a-pop"
    const el = $(id)
    el.classList.remove("a-fade", "a-push", "a-pop")
    if (anim) {
      void el.offsetWidth
      el.classList.add(anim)
    }
    if (TABS.includes(id)) TAB = id
    if (id === "prefs" && from && from !== "prefs" && Date.now() - show.chk > 15000) {
      show.chk = Date.now()
      send("checkUpdate")
    }
    document.querySelectorAll("section").forEach(s => {
      s.hidden = s.id !== id
    })
    $("tabbar").hidden = !TABS.includes(id)
    document.querySelectorAll("#tabbar button").forEach(b => b.classList.toggle("on", b.dataset.tab === id))
    document.querySelectorAll("[data-back]").forEach(b => {
      b.textContent = "‹ " + (TAB === "prefs" ? "Settings" : "Home")
    })
    document.body.className = $(id).classList.contains("g") ? "glass" : "mm"
    window.scrollTo(0, 0)
    if (typeof fitLock === "function") requestAnimationFrame(fitLock)
    if (id === "draftsPage") requestAnimationFrame(() => fitSee())
  }
  // Export guide: swipeable steps that play on their own until touched
  // {{include shared/export-guide.js}}
  document.querySelectorAll(".ex").forEach(initEx)
  // A drawer opened from Setup & extras goes back to it when closed.
  let backToSetup = false
  ;["pickWrap", "apWrap", "wgWrap", "limWrap", "guideWrap"].forEach(id =>
    new MutationObserver(() => {
      if (!backToSetup || !$(id).hidden || document.querySelector(".g-scrim:not([hidden])")) return
      backToSetup = false
      setTimeout(() => {
        renderSetup()
        $("setupWrap").hidden = false
      }, 120)
    }).observe($(id), { attributes: true, attributeFilter: ["hidden"] })
  )
  let homeSwapPending = false
  new MutationObserver(() => {
    if (!homeSwapPending || !$("guideWrap").hidden) return
    homeSwapPending = false
    foldSetup()
  }).observe($("guideWrap"), { attributes: true, attributeFilter: ["hidden"] })
  // Setup finished: the checklist squeezes up into one row, which lands as Setup & extras
  // with a soft green flash; the other rows and the waiting list slide in under it.
  function foldSetup() {
    const card = document.querySelector("#setupBox .setupCard"),
      drafts = $("draftsBox")
    // 3. The real layout: Setup & extras flashes, the other rows drop out from under it,
    // one after the other, then blink softly so you can see they're new.
    const land = () => {
      renderSetup()
      fitLock()
      requestAnimationFrame(fitWait)
      const acts = [...document.querySelectorAll("#setupBox .homeActs .g-row")]
      if (acts[0]) acts[0].classList.add("landed")
      acts.slice(1).forEach((r, i) => {
        r.style.setProperty("--n", i + 1)
        r.style.animationDelay = 120 + i * 220 + "ms, " + (600 + i * 220) + "ms"
        r.classList.add("dropOut")
      })
      drafts.style.animationDelay = 120 + acts.length * 220 + "ms"
      drafts.classList.add("slideIn")
      setTimeout(() => {
        acts.forEach(r => {
          r.classList.remove("landed", "dropOut")
          r.style.animationDelay = ""
        })
        drafts.classList.remove("slideIn")
        drafts.style.animationDelay = ""
      }, 3800)
    }
    if (!card) return land()
    drafts.classList.add("foldAway")
    // 1. A Setup & extras row grows in at the top of the checklist.
    const top = document.createElement("div")
    top.className = "g-list foldTop"
    top.innerHTML = actRow("foldTopRow", "setIc", "Setup & extras", "Apple Pay, widget, ChatGPT limits")
    card.style.height = card.offsetHeight + "px"
    card.classList.add("folding")
    card.prepend(top)
    const h = top.firstChild.offsetHeight
    top.style.height = "0px"
    void top.offsetHeight
    top.style.height = h + "px"
    card.style.height = card.scrollHeight + "px"
    // 2. Everything under it squeezes up into it.
    setTimeout(() => {
      ;[...card.querySelectorAll(".setupHd, .setupSub, .g-row")]
        .filter(r => !top.contains(r))
        .reverse()
        .forEach((r, i) => {
          r.style.transitionDelay = i * 40 + "ms"
          r.classList.add("squeeze")
        })
      card.style.height = h + "px"
      setTimeout(() => {
        drafts.classList.remove("foldAway")
        land()
      }, 560)
    }, 520)
  }
  function openGuide() {
    $("guideWrap").hidden = false
    // Start from the first phone each time.
    const tr = document.querySelector("#guideWrap .exTrack")
    if (tr) tr.scrollLeft = 0
  }
  // No page scrolling (or scroll bar) on Home and Settings when everything fits
  function fitLock() {
    const h = document.documentElement
    h.classList.remove("lock")
    // Home doesn't scroll, except while the All set up bar is open.
    const homeOpen = h.classList.contains("homeOpen")
    if ((CUR === "settings" && !homeOpen) || (TABS.includes(CUR) && h.scrollHeight <= innerHeight + 1))
      h.classList.add("lock")
  }
  addEventListener("resize", fitLock)
  // WebKit can keep stale row heights if the sheet resizes while opening; force a fresh layout.
  const relayout = () =>
    document.querySelectorAll("#settings .g-two").forEach(el => {
      el.style.display = "none"
      void el.offsetHeight
      el.style.display = ""
    })
  addEventListener("resize", relayout)
  setTimeout(relayout, 300)
  setTimeout(relayout, 1200)
  // iPhone-style confirmation sheet: action first, Cancel last.
  function confirmSheet(title, msg, label, onYes) {
    $("sheetTitle").textContent = title
    $("sheetMsg").textContent = msg
    $("sheetYes").textContent = label
    $("sheetWrap").hidden = false
    $("sheetYes").onclick = () => {
      $("sheetWrap").hidden = true
      onYes()
    }
  }
  $("sheetNo").onclick = () => {
    $("sheetWrap").hidden = true
  }
  $("sheetWrap").onclick = e => {
    if (e.target.id === "sheetWrap") $("sheetWrap").hidden = true
  }
  const ago = iso => {
    const d = Math.floor((Date.now() - new Date(iso)) / 864e5)
    if (!(d >= 0)) return "recently"
    if (d < 1) return "today"
    if (d < 2) return "yesterday"
    if (d < 30) return d + " days ago"
    const m = Math.floor(d / 30.4)
    if (m < 12) return m === 1 ? "a month ago" : m + " months ago"
    const y = Math.floor(m / 12)
    return y === 1 ? "a year ago" : y + " years ago"
  }
  const gRow = (main, sub, right) =>
    '<div class="g-row"><div class="g-txt">' +
    main +
    (sub ? "<small>" + sub + "</small>" : "") +
    "</div>" +
    (right ? '<span class="g-val">' + right + "</span>" : "") +
    "</div>"
  const gGroup = (label, rows) => '<div class="g-label">' + label + '</div><div class="g-list">' + rows + "</div>"
  function tree(s, used) {
    return ["Expense", "Income"]
      .map(k =>
        gGroup(
          k + " · " + s.cats[k].length,
          s.cats[k]
            .map(c => {
              const subs = c.subs
                .map(
                  x =>
                    esc(x.name) +
                    (used && used[k + "|" + c.name + "|" + x.name] === 0 ? ' <span class="pill">never used</span>' : "")
                )
                .join(" · ")
              const unused =
                used && used[k + "|" + c.name] === 0 && c.subs.every(x => used[k + "|" + c.name + "|" + x.name] === 0)
              return gRow(esc(c.name) + (unused ? ' <span class="pill">never used</span>' : ""), subs)
            })
            .join("")
        )
      )
      .join("")
  }

  // ---- Check your setup (first run and refresh) ----
  function renderCheck(s, diff) {
    $("checkBody").innerHTML =
      gGroup(
        "Currency",
        gRow("Base currency", "", esc(s.base)) +
          (s.currencies.length > 1
            ? gRow("Other currencies", "", esc(s.currencies.filter(c => c !== s.base).join(", ")))
            : "")
      ) +
      gGroup(
        "Accounts · " + s.accounts.length,
        s.accounts.map(a => gRow(esc(a.name), a.group ? esc(a.group) : "")).join("")
      ) +
      tree(s, info.used) +
      (info.learned
        ? '<div class="g-note" style="margin-top:16px">Learned from your past entries: <b>' +
          info.learned.entries +
          " entries → " +
          info.learned.rules +
          " rules</b>. Only on this phone.</div>"
        : "")
    $("checkDiff").innerHTML = diff
      ? (diff.baseChanged
          ? '<div class="g-note warn">Base currency changed: ' + esc(diff.baseChanged) + "</div>"
          : "") +
        (diff.added.length ? '<div class="g-note"><b>New</b><br>' + diff.added.map(esc).join("<br>") + "</div>" : "") +
        (diff.removed.length
          ? '<div class="g-note warn"><b>No longer in Money Manager</b><br>' +
            diff.removed.map(esc).join("<br>") +
            "</div>"
          : "") +
        (!diff.added.length && !diff.removed.length && !diff.baseChanged
          ? '<div class="g-note">No changes since your last import.</div>'
          : "")
      : ""
    // Slides up over the backup drawer; Looks right closes both.
    $("checkWrap").hidden = false
    document.querySelector("#checkWrap .checkScroll").scrollTop = 0
  }
  $("looksRight").onclick = () => {
    send("acceptImport")
    $("looksRight").disabled = true
    backToSetup = false
    $("checkWrap").hidden = true
    $("pickWrap").hidden = true
  }

  // ---- Settings home ----
  function renderSettings() {
    const k = S.cats.Expense.length + S.cats.Income.length
    $("lastUpdated").textContent = S.empty ? "Not imported yet" : "Updated " + ago(S.updated)
    $("learnSummary").textContent = "Note style · " + R.length + " working rules · " + W.length + " watching"
    $("refresh").innerHTML =
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /> <path d="M21 3v5h-5" /> <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /> <path d="M8 16H3v5" /></svg>'
    $("edit").innerHTML = ICON.gPencil
    $("version").textContent = "Version " + info.version + (info.beta ? " · Beta" : "")
    $("apOn").checked = !!S.applePayOn
    modelView()
    apView()
    renderSetup()
  }
  function apView() {
    $("apSummary").textContent = $("apOn").checked ? "On · each tap waits for review" : "Off · taps are ignored"
  }
  // ---- Setup checklist on Home ----
  // Three steps to be set up; two optional extras. Each step is ticked only by doing it
  // (S.setup, reset with the app): tapping Get, the first entry arriving, a guide's button.
  const SETUP = () => (S.setup = S.setup || {})
  const STEPS = [
    { k: "backup", t: "Import Money Manager settings", d: "Accounts and categories are in" },
    { k: "shortcut", t: "Get the Pocket Log shortcut", d: "Adds it to the Shortcuts app" },
    { k: "tried", t: "Log your first entry", d: "“Hey Siri, Pocket Log”" },
    // Extras can't be checked from here: they tick once their guide has been opened
    // ("seen"), and stay tappable. They aren't needed to be set up.
    { k: "applePay", t: "Apple Pay logging", d: "Each tap waits for review", extra: "apIc" },
    { k: "widget", t: "Home screen widget", d: "What's waiting, at a glance", extra: "wgIc" },
    { k: "limits", t: "Your ChatGPT limits", d: "Free, or with your ChatGPT plan", extra: "limIc" }
  ]
  const isDone = k => (k === "backup" ? !S.empty : !!SETUP()[k])
  let setupOpen = false,
    setupAnim = false
  function markSetup(k) {
    if (SETUP()[k]) return
    SETUP()[k] = true
    send("saveSettings", S)
    renderSetup()
  }
  const TICK =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'
  const seen = () => (SETUP().seen = SETUP().seen || {})
  // Steps unlock in order: import first, then the shortcut, then everything else.
  // After "Get the shortcut", the rows it unlocks stay locked until you're back in Pocket
  // Core, then their locks spring open once (SETUP().unlockAnim) so you see they're ready.
  let unlockNow = false
  const unlocking = k => !!SETUP().unlockAnim && k !== "backup" && k !== "shortcut"
  const isLocked = k =>
    k === "backup"
      ? false
      : k === "shortcut"
        ? !!S.empty
        : !!S.empty || !SETUP().shortcut || (unlocking(k) && !unlockNow)
  const lockSvg =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path class="shackle" d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
  const LOCK = '<span class="setupLock">' + lockSvg + "</span>"
  const OPENING = '<span class="setupLock opening">' + lockSvg + "</span>"
  const chevOr = k => (unlocking(k) && unlockNow ? OPENING : '<span class="g-chev"></span>')
  function stepRow(x) {
    const later = isLocked(x.k) ? " disabled" : ""
    if (x.extra)
      return (
        '<button class="g-row setupRow" data-setup="' +
        x.k +
        '"' +
        later +
        ">" +
        (seen()[x.k]
          ? '<span class="setupTick ok">' + TICK + "</span>"
          : '<span class="g-ic setupIc">' + ICON[x.extra] + "</span>") +
        '<div class="g-txt">' +
        esc(x.t) +
        "<small>" +
        esc(x.k === "applePay" ? (S.applePayOn ? "On · each tap waits for review" : "Off") : x.d) +
        "</small></div>" +
        (later ? LOCK : chevOr(x.k)) +
        "</button>"
      )
    const ok = isDone(x.k)
    return (
      '<button class="g-row setupRow' +
      (ok ? " ok" : "") +
      '" data-setup="' +
      x.k +
      '"' +
      (ok && x.k === "backup" ? " disabled" : later) +
      '><span class="setupTick">' +
      (ok ? TICK : "") +
      '</span><div class="g-txt">' +
      esc(x.t) +
      "<small>" +
      esc(x.d) +
      "</small></div>" +
      (ok && x.k === "backup" ? "" : later && !ok ? LOCK : ok ? '<span class="g-chev"></span>' : chevOr(x.k)) +
      "</button>"
    )
  }
  function actRow(id, ic, t, d) {
    return (
      '<button class="g-row" id="' +
      id +
      '"><span class="g-ic setupIc">' +
      ICON[ic] +
      '</span><div class="g-txt">' +
      t +
      "<small>" +
      d +
      '</small></div><span class="g-chev"></span></button>'
    )
  }
  function renderSetup() {
    const core = STEPS.filter(x => !x.extra),
      extras = STEPS.filter(x => x.extra),
      ready = core.every(x => isDone(x.k))
    // While setting up there's nothing to review yet, so the empty waiting list stays hidden.
    document.documentElement.classList.toggle("setupOn", !ready)
    // While setting up: the checklist. Once the three steps are done it folds into one
    // "All set up" bar (tap it for the steps and the optional extras), with Open Pocket
    // Log and Use another AI as rows under it.
    $("homeHero").hidden = true
    document.documentElement.classList.toggle("noBackup", !!S.empty)
    document.documentElement.classList.toggle("homeOpen", ready && setupOpen)
    const n = core.filter(x => isDone(x.k)).length
    const list = xs => '<div class="g-list setupList">' + xs.map(stepRow).join("") + "</div>"
    // Once set up, Home is one plain list; the steps and extras live in a drawer.
    $("setupList").innerHTML = list(core) + '<div class="setupSub">Optional</div>' + list(extras)
    $("setupList")
      .querySelectorAll("[data-setup]")
      .forEach(
        b =>
          (b.onclick = () => {
            $("setupWrap").hidden = true
            backToSetup = true
            setupStep(b.dataset.setup)
          })
      )
    $("setupBox").innerHTML = ready
      ? '<div class="g-list homeActs">' +
        actRow("cardSetup", "setIc", "Setup & extras", "Apple Pay, widget, ChatGPT limits") +
        actRow("cardRun", "micIc", "Open Pocket Log Shortcut", "“Hey Siri, Pocket Log”") +
        actRow("cardAi", "aiIc", "Use another AI", "ChatGPT, Claude, Gemini, Muse…") +
        "</div>"
      : '<div class="g-card setupCard"><div class="setupHd"><b>Set up Pocket Log</b><small>' +
        n +
        " of " +
        core.length +
        " done</small></div>" +
        list(core) +
        '<div class="setupSub">Optional</div>' +
        // Until Money Manager is imported the extras show blurred, as a preview, and can't be tapped.
        (isLocked("applePay")
          ? '<div class="setupLocked" aria-hidden="true" inert>' + list(extras) + "</div>"
          : list(extras)) +
        "</div>"
    $("setupBox")
      .querySelectorAll("[data-setup]")
      .forEach(b => (b.onclick = () => setupStep(b.dataset.setup)))
    if ($("cardRun")) $("cardRun").onclick = () => send("runShortcut")
    if ($("cardAi")) $("cardAi").onclick = () => ($("aiWrap").hidden = false)
    if ($("cardSetup")) $("cardSetup").onclick = () => ($("setupWrap").hidden = false)
    if ($("setupFold"))
      $("setupFold").onclick = () => {
        // Slide the steps open, or closed before redrawing without them.
        const more = document.querySelector(".setupMore")
        const redraw = () => {
          setupOpen = !setupOpen
          setupAnim = setupOpen
          renderSetup()
          setupAnim = false
          if (!setupOpen) scrollTo({ top: 0, behavior: "smooth" })
          fitLock()
        }
        if (more) {
          more.classList.remove("in")
          void more.offsetWidth
          more.classList.add("out")
          document.querySelector(".setupChev").classList.remove("open")
          setTimeout(redraw, 260)
        } else redraw()
      }
    fitWait()
  }
  // While All set up is open, a tap anywhere else on Home closes it first.
  document.addEventListener(
    "click",
    e => {
      if (!document.documentElement.classList.contains("homeOpen") || CUR !== "settings") return
      if (e.target.closest(".setupCard, .g-scrim, #tabbar")) return
      e.preventDefault()
      e.stopPropagation()
      $("setupFold").click()
    },
    true
  )
  function getShortcut() {
    send("getShortcut")
    if (!SETUP().shortcut) SETUP().unlockAnim = true
    markSetup("shortcut")
  }
  function playUnlock() {
    if (!SETUP().unlockAnim || unlockNow) return
    unlockNow = true
    renderSetup()
    setTimeout(() => {
      delete SETUP().unlockAnim
      unlockNow = false
      send("saveSettings", S)
      renderSetup()
    }, 1300)
  }
  // Back from the Shortcuts app (or opening Pocket Core again later): play it then.
  let wasHidden = false
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) wasHidden = true
    else if (wasHidden) setTimeout(playUnlock, 350)
  })
  if (SETUP().unlockAnim) setTimeout(playUnlock, 600)
  function setupStep(k) {
    if (STEPS.some(x => x.k === k && x.extra) && !seen()[k]) {
      seen()[k] = true
      send("saveSettings", S)
      setTimeout(renderSetup, 400)
    }
    if (k === "backup") {
      $("freshManual").hidden = false
      $("pickWrap").hidden = false
    } else if (k === "shortcut") getShortcut()
    else if (k === "tried") {
      // Finishing setup changes Home, so it waits until the walkthrough drawer is closed.
      if (!SETUP().tried) {
        SETUP().tried = true
        send("saveSettings", S)
        homeSwapPending = true
      }
      openGuide()
    } else if (k === "applePay") {
      // The setup guide only matters once logging is on; it slides in with the switch.
      $("apMore").classList.add("still")
      $("apMore").classList.toggle("shut", !S.applePayOn)
      $("apWrap").hidden = false
      requestAnimationFrame(() => requestAnimationFrame(() => $("apMore").classList.remove("still")))
    } else if (k === "widget") $("wgWrap").hidden = false
    else if (k === "limits") $("limWrap").hidden = false
    else if (k === "ai") $("aiWrap").hidden = false
  }
  $("runShortcut").onclick = () => send("runShortcut")
  $("apOn").onchange = () => {
    S.applePayOn = $("apOn").checked
    send("saveSettings", S)
    apView()
    $("apMore").classList.toggle("shut", !S.applePayOn)
    renderSetup()
  }
  $("apGo").onclick = () => {
    $("apWrap").hidden = true
    if (!S.applePayOn) {
      S.applePayOn = true
      $("apOn").checked = true
      apView()
      renderSetup()
    }
    // Remembered so turning the switch on later doesn't show the guide again.
    if (!SETUP().applePay) {
      SETUP().applePay = true
      send("saveSettings", S)
    }
    send("openShortcuts")
  }
  $("refresh").onclick = () => {
    $("freshManual").hidden = true
    $("pickWrap").hidden = false
  }
  // The backup drawer stays open behind the file picker and the check that follows.
  $("pickGo").onclick = () => send("refresh")
  $("pickNo").onclick = () => {
    $("pickWrap").hidden = true
  }
  // Tap outside a sheet to close it.
  for (const id of [
    "pickWrap",
    "sheetWrap",
    "apWrap",
    "wgWrap",
    "aiWrap",
    "limWrap",
    "modelWrap",
    "setupWrap",
    "guideWrap",
    "checkWrap"
  ])
    $(id).addEventListener("click", e => {
      if (e.target.id === id) $(id).hidden = true
    })
  $("pickWrap").onclick = e => {
    if (e.target.id === "pickWrap") $("pickWrap").hidden = true
  }
  $("openLearned").onclick = () => {
    renderLearned()
    show("learned")
  }
  const ST = state.stats || {}
  const num = n => Number(n || 0).toLocaleString()
  const money = () => {
    const t = ST.totals || {},
      ks = Object.keys(t)
    if (!ks.length) return "—"
    return ks
      .sort((a, b) => (b === S.base) - (a === S.base))
      .map(c => {
        try {
          return Number(t[c]).toLocaleString(undefined, { style: "currency", currency: c })
        } catch (e) {
          return c + " " + t[c]
        }
      })
      .join(" · ")
  }
  if ($("statsSummary"))
    $("statsSummary").textContent = ST.imported ? num(ST.imported) + " transactions imported" : "Nothing imported yet"
  $("openStats").onclick = () => {
    const judged = (ST.kept || 0) + (ST.corrected || 0),
      pct = judged ? Math.round((100 * ST.kept) / judged) + "%" : "—"
    const since = ST.since
      ? new Date(ST.since + "T12:00:00").toLocaleDateString(undefined, {
          day: "numeric",
          month: "short",
          year: "numeric"
        })
      : "Today"
    const grp = (t, rows) =>
      '<div class="g-label">' +
      t +
      '</div><div class="st-card">' +
      rows.map(r => '<div class="st-row"><span>' + r[0] + "</span><b>" + r[1] + "</b></div>").join("") +
      "</div>"
    $("statsBody").innerHTML =
      grp("Logging", [
        ["With Siri", num(ST.siri)],
        ["From your AI", num(ST.ai)],
        ["Transactions received", num(ST.received)]
      ]) +
      grp("Money Manager", [
        ["Files shared", num(ST.files)],
        ["Transactions imported", num(ST.imported)],
        ["Excluded", num(ST.excluded)],
        ["Total logged", money()]
      ]) +
      grp("Learning", [
        ["Kept as suggested", pct],
        ["Corrected by you", num(ST.corrected)],
        ["Working rules", num(R.length)],
        ["Watching", num(W.length)]
      ]) +
      grp("Pocket Log", [
        ["Using since", since],
        ["Drafts open", num((state.drafts || []).length)]
      ]) +
      '<p class="g-hint quiet" style="margin:12px 16px 24px">Counted on this iPhone only. Nothing is sent anywhere.</p>'
    show("stats")
  }
  $("copyPrompt").onclick = () => send("copyPrompt")
  $("pasteBatch").onclick = () => {
    $("aiWrap").hidden = true
    send("paste")
  }

  $("clipBar").onclick = e => {
    $("clipBar").hidden = true
    if (e.target.closest("#clipX")) {
      send("dismissClip")
    } else {
      document.documentElement.classList.add("toSheet")
      setTimeout(() => send("paste", "pre"), 400)
    }
  }
  $("openAbout").onclick = openGuide
  $("openIosSettings").onclick = () => send("openIosSettings")
  // AI model: Auto (ChatGPT, on-device when offline), always ChatGPT, or always on-device.
  const MODEL_NAMES = { auto: "Auto · on-device when offline", chatgpt: "ChatGPT", device: "On-device" }
  function modelView() {
    const m = (S && S.aiModel) || "auto"
    $("modelSummary").textContent = MODEL_NAMES[m]
    document.querySelectorAll("#modelWrap [data-model]").forEach(b => b.classList.toggle("on", b.dataset.model === m))
  }
  $("openModel").onclick = () => {
    modelView()
    $("modelWrap").hidden = false
  }
  document.querySelectorAll("#modelWrap [data-model]").forEach(
    b =>
      (b.onclick = () => {
        S.aiModel = b.dataset.model
        send("saveSettings", S)
        modelView()
        setTimeout(() => ($("modelWrap").hidden = true), 250)
      })
  )
  $("resetAll").onclick = () =>
    confirmSheet(
      "Reset Pocket Log?",
      "Your settings, learned rules, reviews and Pocket Log's copies of import files are deleted, and setup starts again. Money Manager isn't touched.",
      "Reset Everything",
      () => send("resetAll")
    )
  $("freshManual").onclick = () => {
    $("pickWrap").hidden = true
    send("manualSetup")
  }
  // Home lists the newest waiting reviews (three fit); the rest are one tap away.
  // Home doesn't scroll: the waiting list fills the space left and fades out at the
  // bottom when there's more (See all shows everything).
  function fitWait() {
    const w = document.querySelector("#draftsBox .homeWait"),
      bar = $("tabbar"),
      empty = document.querySelector("#draftsBox .homeEmpty")
    // "All caught up" sits in the middle of the space between the heading and the tab bar.
    if (empty && CUR === "settings") {
      empty.style.height = ""
      const room =
        (bar && !bar.hidden ? bar.getBoundingClientRect().top : innerHeight) - empty.getBoundingClientRect().top
      empty.style.height = Math.max(room, 160) + "px"
    }
    if (!w || CUR !== "settings") return
    w.style.maxHeight = ""
    w.classList.remove("more")
    if (document.documentElement.classList.contains("homeOpen")) return
    const room = (bar ? bar.getBoundingClientRect().top : innerHeight) - w.getBoundingClientRect().top - 6
    w.style.maxHeight = Math.max(room, 64) + "px"
    fadeWait(w)
  }
  // The bottom fade shows only while there's more list below.
  // The top fade shows once it's scrolled down. Home's list and the Reviews page share these.
  const fadeWait = w => {
    w.classList.toggle("more", w.scrollTop + w.clientHeight < w.scrollHeight - 2)
    w.classList.toggle("moreUp", w.scrollTop > 2)
  }
  // Reviews page: each list scrolls inside the screen, above its hint, with the same fades.
  function fitSee() {
    if (CUR !== "draftsPage") return
    ;["draftsList", "sharedList"].forEach(id => {
      const w = $(id)
      if (!w || w.closest("[hidden]")) return
      w.style.maxHeight = ""
      const hint = w.nextElementSibling,
        room = innerHeight - w.getBoundingClientRect().top - (hint ? hint.offsetHeight + 36 : 24)
      w.style.maxHeight = Math.max(room, 120) + "px"
      fadeWait(w)
    })
  }
  ;["draftsList", "sharedList"].forEach(id =>
    $(id).addEventListener("scroll", () => fadeWait($(id)), { passive: true })
  )
  addEventListener("resize", fitSee)
  // Home's review list: pulling up past its end opens See all, when some reviews aren't
  // on Home. A ring fills as you pull, like a browser's pull-to-refresh. The page itself
  // never moves.
  const PULL = 64
  const pullUp = document.createElement("div")
  pullUp.id = "pullAll"
  pullUp.className = "pullPill"
  pullUp.innerHTML =
    '<svg width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="#e5e5ea" stroke-width="2.4"/><circle class="pa" cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="56.5" stroke-dashoffset="56.5" transform="rotate(-90 12 12)"/></svg><span></span>'
  document.body.appendChild(pullUp)
  ;(() => {
    const home = $("settings")
    let y0 = 0,
      p = 0,
      on = false,
      w = null
    const atEnd = () => w.scrollTop + w.clientHeight >= w.scrollHeight - 2
    const hidden = () => Number($("draftsBox").dataset.hidden || 0)
    const paint = () => {
      const bar = $("tabbar"),
        k = Math.min(p / PULL, 1)
      pullUp.style.top = (bar && !bar.hidden ? bar.getBoundingClientRect().top : innerHeight) - 52 + "px"
      pullUp.style.opacity = Math.min(p / 20, 1)
      pullUp.style.transform = "translate(-50%, " + (1 - Math.min(p / 30, 1)) * 16 + "px)"
      pullUp.querySelector(".pa").style.strokeDashoffset = 56.5 * (1 - k)
      pullUp.classList.toggle("ready", k >= 1)
      pullUp.querySelector("span").textContent =
        k >= 1 ? "Release for all reviews" : "Pull up for " + hidden() + " more"
    }
    const reset = () => {
      pullUp.style.transition = "opacity .25s, transform .3s cubic-bezier(.2,.8,.2,1)"
      p = 0
      paint()
      on = false
    }
    home.addEventListener(
      "touchstart",
      e => {
        w = home.querySelector(".homeWait")
        on = false
        p = 0
        pullUp.style.transition = ""
        if (!w || !w.contains(e.target) || !(hidden() > 0)) w = null
        y0 = e.touches[0].clientY
      },
      { passive: true }
    )
    home.addEventListener(
      "touchmove",
      e => {
        if (!w || CUR !== "settings") return
        const y = e.touches[0].clientY
        // The list scrolls first; the pull starts once it reaches its end.
        if (!on) {
          if (!atEnd() || y >= y0) return ((y0 = Math.max(y0, y)), undefined)
          on = true
          y0 = y
        }
        e.preventDefault()
        p = Math.max(0, Math.min((y0 - y) * 0.5, PULL + 26))
        paint()
      },
      { passive: false }
    )
    // iOS cancels the touch when it takes over scrolling: put the pill away.
    home.addEventListener("touchcancel", () => on && reset())
    home.addEventListener("touchend", () => {
      if (!on) return
      const go = p >= PULL
      reset()
      if (go) show("draftsPage")
    })
  })()
  addEventListener("resize", () => fitWait())
  function waitingRow(d, home) {
    // An icon lines the text up: a grey clock while waiting, share when ready, a lock once shared
    // (a card for Apple Pay reviews still waiting).
    const ic = d.shared ? "lkIc" : d.ready ? "shIc" : d.auto ? "apIc" : "drIc"
    return (
      '<div class="g-row g-draft' +
      (d.ready && !d.shared ? " readyRow" : "") +
      '">' +
      '<span class="g-ic setupIc pendIc' +
      (d.ready && !d.shared ? " readyIc" : "") +
      '">' +
      ICON[ic] +
      "</span>" +
      '<button class="g-txt g-open" data-' +
      (home ? "home" : "draft") +
      '="' +
      esc(d.file) +
      '">' +
      esc(d.label) +
      (d.auto ? '<span class="autoTag">AUTO</span>' : "") +
      (d.fresh ? '<span class="newBadge">+' + d.fresh + "</span>" : "") +
      "<small>" +
      esc(d.detail) +
      "</small></button>" +
      (home
        ? '<span class="g-chev"></span>'
        : '<button class="g-icon-btn danger" data-deldraft="' +
          esc(d.file) +
          '" data-wasshared="' +
          (d.shared ? "1" : "") +
          '" aria-label="Delete review">' +
          ICON.trash +
          "</button>") +
      "</div>"
    )
  }
  // Home holds the newest reviews; any beyond these are only in See all.
  const HOME_MAX = 10
  let SHARED = state.shared || [],
    LAST_WAIT = []
  function renderDrafts(list) {
    requestAnimationFrame(() => fitSee())
    LAST_WAIT = list || []
    const box = $("draftsBox"),
      page = $("draftsList")
    list = list || []
    box.innerHTML =
      '<div class="g-label homeWaitHd"><span>Waiting for review' +
      (list.length ? " · " + list.length : "") +
      "</span>" +
      (list.length || SHARED.length ? '<button class="g-link" id="openDrafts">See all</button>' : "") +
      "</div>" +
      (list.length
        ? '<div class="g-list homeWait">' +
          list
            .slice(0, HOME_MAX)
            .map(d => waitingRow(d, true))
            .join("") +
          "</div>"
        : '<div class="homeEmpty"><span class="homeEmptyIc">' +
          TICK +
          "</span><b>All caught up</b><small>New entries wait here for you to check.</small></div>")
    if ($("openDrafts"))
      $("openDrafts").onclick = () => {
        seeTab(list.length ? "wait" : "shared")
        show("draftsPage")
      }
    box.dataset.hidden = Math.max(0, list.length - HOME_MAX)
    const hw = box.querySelector(".homeWait")
    if (hw) hw.addEventListener("scroll", () => fadeWait(hw), { passive: true })
    requestAnimationFrame(fitWait)
    box.querySelectorAll("[data-home]").forEach(
      b =>
        (b.onclick = () => {
          document.documentElement.classList.add("toSheet")
          setTimeout(() => send("resume", b.dataset.home), 400)
        })
    )
    page.innerHTML = list.map(d => waitingRow(d, false)).join("")
    $("draftsTitle").textContent = !list.length
      ? "Nothing waiting"
      : list.length === 1
        ? "1 review waiting"
        : list.length + " reviews waiting"
    wireDraftRows(page)
    if (!list.length && !SHARED.length && CUR === "draftsPage") show("settings")
  }
  // See all: Waiting (still to review or share) and Shared (sent to Money Manager, locked).
  function renderShared(list) {
    SHARED = list || []
    const page = $("sharedList")
    page.innerHTML = SHARED.map(d => waitingRow(d, false)).join("")
    $("sharedTitle").textContent = !SHARED.length
      ? "Nothing shared yet"
      : SHARED.length === 1
        ? "1 shared review"
        : SHARED.length + " shared reviews"
    $("sharedEmpty").hidden = SHARED.length > 0
    wireDraftRows(page)
    renderDrafts(LAST_WAIT)
  }
  function seeTab(t) {
    document.querySelectorAll("#seeSeg button").forEach(b => b.classList.toggle("on", b.dataset.tab === t))
    $("seeWait").hidden = t !== "wait"
    $("seeShared").hidden = t !== "shared"
    fitSee()
  }
  document.querySelectorAll("#seeSeg button").forEach(b => (b.onclick = () => seeTab(b.dataset.tab)))
  function wireDraftRows(page) {
    page.querySelectorAll("[data-draft]").forEach(
      b =>
        (b.onclick = () => {
          document.documentElement.classList.add("toSheet")
          setTimeout(() => send("resume", "page:" + b.dataset.draft), 400)
        })
    )
    page
      .querySelectorAll("[data-deldraft]")
      .forEach(
        b =>
          (b.onclick = () =>
            confirmSheet(
              "Delete this review?",
              b.dataset.wasshared
                ? "It's already in Money Manager; this only removes it from Pocket Log."
                : "Entries you haven't shared to Money Manager yet will be lost.",
              "Delete Review",
              () => send("deleteDraft", b.dataset.deldraft)
            ))
      )
  }
  // Five taps on the version switch between public and beta updates.
  let betaTaps = 0,
    betaTimer = 0
  $("version").onclick = () => {
    clearTimeout(betaTimer)
    betaTimer = setTimeout(() => (betaTaps = 0), 1500)
    if (++betaTaps < 5) return
    betaTaps = 0
    send("toggleBeta")
  }
  let UPD = null
  $("installUpdate").onclick = () => {
    const ch = (UPD && UPD.changes) || []
    $("updTitle").textContent = "Version " + (UPD ? UPD.version : "")
    $("updList").innerHTML = ch.length
      ? ch.map(c => "<li>" + esc(c) + "</li>").join("")
      : "<li>Improvements and fixes</li>"
    $("updWrap").hidden = false
  }
  $("updYes").onclick = () => {
    $("updWrap").hidden = true
    $("installUpdate").disabled = true
    $("installUpdate").textContent = "Updating…"
    send("installUpdate")
  }
  $("updNo").onclick = () => {
    $("updWrap").hidden = true
  }
  $("updWrap").onclick = e => {
    if (e.target.id === "updWrap") $("updWrap").hidden = true
  }
  document.querySelectorAll("[data-back]").forEach(
    b =>
      (b.onclick = () => {
        renderSettings()
        show(TAB)
      })
  )
  document.querySelectorAll("#tabbar button").forEach(
    b =>
      (b.onclick = () => {
        renderSettings()
        show(b.dataset.tab)
      })
  )
  // Drawers: drag the bar at the top (or the drawer's top edge) down to close.
  let sd = null
  document.addEventListener(
    "touchstart",
    e => {
      const sheet = e.target.closest && e.target.closest(".g-scrim > .g-sheet")
      if (!sheet) return
      const t = e.touches[0]
      if (t.clientY - sheet.getBoundingClientRect().top > 56) return
      sd = { sheet, y: t.clientY, dy: 0, t0: Date.now() }
    },
    { passive: true }
  )
  document.addEventListener(
    "touchmove",
    e => {
      if (!sd) return
      sd.dy = Math.max(0, e.touches[0].clientY - sd.y)
      sd.sheet.style.transition = "none"
      sd.sheet.style.transform = "translateY(" + sd.dy + "px)"
    },
    { passive: true }
  )
  document.addEventListener(
    "touchend",
    () => {
      if (!sd) return
      const { sheet, dy, t0 } = sd
      sd = null
      const fling = dy > 40 && dy / (Date.now() - t0) > 0.5
      if (dy > 110 || fling) {
        sheet.style.transition = "transform .22s ease-in"
        sheet.style.transform = "translateY(100%)"
        setTimeout(() => {
          sheet.parentNode.hidden = true
          sheet.style.transition = sheet.style.transform = ""
        }, 210)
      } else {
        sheet.style.transition = "transform .28s cubic-bezier(.2,1.1,.3,1)"
        sheet.style.transform = ""
        setTimeout(() => (sheet.style.transition = ""), 290)
      }
    },
    { passive: true }
  )
  // Swipe right from the left edge = back. The screen follows your finger.
  let sw = null
  const curSec = () => [...document.querySelectorAll("section")].find(x => !x.hidden)
  document.addEventListener(
    "touchstart",
    e => {
      const t = e.touches[0],
        sec = curSec(),
        b = sec && sec.querySelector("header button")
      sw = t.clientX < 28 && $("tabbar").hidden && b ? { x: t.clientX, y: t.clientY, sec, b, dx: 0, lock: null } : null
    },
    { passive: true }
  )
  document.addEventListener(
    "touchmove",
    e => {
      if (!sw) return
      const t = e.touches[0],
        dx = t.clientX - sw.x,
        dy = t.clientY - sw.y
      if (sw.lock === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) sw.lock = Math.abs(dx) > Math.abs(dy)
      if (!sw.lock) return
      sw.dx = Math.max(0, dx)
      sw.sec.style.transition = "none"
      sw.sec.style.transform = "translateX(" + sw.dx + "px)"
      sw.sec.style.boxShadow = "-8px 0 24px -12px rgba(0,0,0,.3)"
    },
    { passive: true }
  )
  document.addEventListener(
    "touchend",
    () => {
      if (!sw) return
      const { sec, b, dx, lock } = sw
      sw = null
      if (!lock) return
      const done = () => {
        sec.style.transition = sec.style.transform = sec.style.boxShadow = ""
      }
      if (dx > Math.min(110, innerWidth * 0.3)) {
        sec.style.transition = "transform .24s cubic-bezier(.2,.8,.2,1)"
        sec.style.transform = "translateX(100%)"
        setTimeout(() => {
          done()
          b.click()
        }, 230)
      } else {
        sec.style.transition = "transform .3s cubic-bezier(.2,1.1,.3,1)"
        sec.style.transform = "translateX(0)"
        setTimeout(done, 310)
      }
    },
    { passive: true }
  )

  // ---- Your AI: note style ----
  $("saveStyle").onclick = () => {
    S.ai.noteExamples = $("examples")
      .value.split("\n")
      .map(x => x.trim())
      .filter(Boolean)
      .slice(0, 12)
    send("saveSettings", S)
    renderSettings()
    renderLearned()
    toast("Note style saved")
  }

  // ---- What I've learned ----
  function renderLearned() {
    const q = ($("ruleSearch").value || "").toLowerCase()
    const list = R.filter(r => !q || r.key.includes(q) || r.category.toLowerCase().includes(q))
    $("ruleCount").textContent = R.length
    $("examples").value = (S.ai.noteExamples || []).join("\n")
    $("styleCount").textContent = (S.ai.noteExamples || []).length
    $("rules").innerHTML =
      list
        .slice(0, 400)
        .map(
          r =>
            '<div class="g-row"><div class="g-txt">' +
            esc(r.key) +
            " → " +
            esc(r.category + (r.subcategory ? " / " + r.subcategory : "")) +
            "<small>" +
            r.catCount +
            " of " +
            r.n +
            (r.account ? " · " + esc(r.account) : "") +
            '</small></div><button class="g-icon-btn danger" data-key="' +
            esc(r.key) +
            '" aria-label="Delete rule">' +
            ICON.trash +
            "</button></div>"
        )
        .join("") +
        (list.length > 400
          ? '<div class="g-row"><small>' + (list.length - 400) + " more. Search to find one.</small></div>"
          : "") || '<div class="g-row"><small>' + (q ? "No rules match." : "No rules yet.") + "</small></div>"
    $("watchCount").textContent = W.length
    $("watching").innerHTML =
      W.slice(0, 300)
        .map(
          r =>
            '<div class="g-row"><div class="g-txt">' +
            esc(r.key) +
            "<small>" +
            esc(r.mixed || "seen " + r.n + " · needs 2 matching") +
            "</small></div></div>"
        )
        .join("") || '<div class="g-row"><small>Nothing yet.</small></div>'
    document.querySelectorAll("#rules [data-key]").forEach(
      b =>
        (b.onclick = () => {
          const key = b.dataset.key
          R = R.filter(r => r.key !== key)
          send("deleteRule", key)
          renderLearned()
          toast("Rule deleted")
        })
    )
  }
  $("ruleSearch").oninput = renderLearned
  const folds = [...document.querySelectorAll("#learned .g-fold")]
  folds.forEach(d =>
    d.addEventListener("toggle", () => {
      if (d.open) {
        folds.forEach(o => {
          if (o !== d) o.open = false
        })
        setTimeout(() => d.scrollIntoView({ behavior: "smooth", block: "start" }), 60)
      }
      $("learned").classList.toggle(
        "oneOpen",
        folds.some(o => o.open)
      )
      if (d.open && d.contains($("examples"))) exFade()
    })
  )
  const exFade = () => {
    const t = $("examples")
    $("exWrap").classList.toggle("more", t.scrollHeight - t.scrollTop - t.clientHeight > 4)
  }
  $("examples").addEventListener("scroll", exFade)
  $("examples").addEventListener("input", exFade)
  $("resetLearning").onclick = () =>
    confirmSheet(
      "Reset everything learned?",
      "All working rules and watched places are removed. Your Money Manager settings stay.",
      "Reset",
      () => {
        R = []
        W = []
        send("resetLearning")
        renderLearned()
        toast("Everything learned was reset")
      }
    )

  // ---- Edit (Money Manager style: saves as you go) ----
  var ICON = {
    shIc: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
    lkIc: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="11" x="4" y="11" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    apIc: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/></svg>',
    wgIc: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>',
    limIc:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>',
    micIc:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/></svg>',
    setIc:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 5h8"/><path d="M13 12h8"/><path d="M13 19h8"/><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/></svg>',
    drIc: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21A9 9 0 1 1 17.6 4.9"/><path d="M14.2 2.6 17.9 4.8 15.6 8.4"/><path d="M20.6 9.5a9 9 0 0 1-5.1 10.8" stroke-dasharray="2.2 3"/><path d="M12 7.5V12l3 2"/></svg>',
    aiIc: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
    minus:
      '<svg width="26" height="26" viewBox="0 0 26 26"><circle cx="13" cy="13" r="12" fill="#f23d3d"/><rect x="7" y="11.6" width="12" height="2.8" rx="1.4" fill="#fff"/></svg>',
    importFile:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" /></svg>',
    oldImport:
      '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9.5 14.5L12 17l2.5-2.5"/></svg>',
    trash:
      '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 11v6" /> <path d="M14 11v6" /> <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /> <path d="M3 6h18" /> <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>',
    oldTrash:
      '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3"/></svg>',
    clock:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /> <path d="M12 6v6l4 2" /></svg>',
    oldClock:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    gPencil:
      '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /> <path d="m15 5 4 4" /></svg>',
    pencil:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M4 20l1-4.5L16 4.5a2 2 0 012.8 0l.7.7a2 2 0 010 2.8L8.5 19 4 20z"/><path d="M14.5 6l3.5 3.5"/></svg>'
  }
  const KIND_TITLE = { accounts: "Accounts", Expense: "Exp.", Income: "Income" }
  let ctx = { kind: "Expense", i: -1 }
  const persist = () => send("saveSettings", S)
  const clean = v =>
    String(v || "")
      .replace(/[|\t\n]/g, " ")
      .trim()
  const dup = (list, n, skip) => list.some((x, j) => j !== skip && x.name.toLowerCase() === n.toLowerCase())
  const tag = x => (x.verified ? "" : ' <span class="pill warn">Not in your last backup</span>')
  const items = () => (ctx.kind === "accounts" ? S.accounts : S.cats[ctx.kind])

  function renderEditor() {
    $("baseInput").textContent = S.base + " ›"
    $("countAccounts").textContent = S.accounts.length
    $("countExpense").textContent = S.cats.Expense.length
    $("countIncome").textContent = S.cats.Income.length
  }
  $("edit").onclick = () => {
    renderEditor()
    show("editor")
  }

  // Money Manager-style currency list: search, A–Z headers, "CODE - Country (symbol)".
  // {{include shared/currency-list.js}}
  $("baseBtn").onclick = () => {
    let codes = ["GBP", "USD", "EUR", "INR", "JPY", "AUD", "CAD"]
    try {
      codes = codes.concat(Intl.supportedValuesOf("currency"))
    } catch (e) {}
    curList(
      $("curBody"),
      S.base,
      c => {
        S.base = c
        if (!S.currencies.includes(c)) S.currencies.unshift(c)
        persist()
        renderEditor()
        show("editor")
        toast("Saved")
      },
      codes.concat(S.currencies)
    )
    show("curPage")
  }
  document.querySelectorAll("[data-kind]").forEach(
    b =>
      (b.onclick = () => {
        ctx = { kind: b.dataset.kind, i: -1 }
        renderList()
        show("list")
      })
  )
  $("listBack").onclick = () => {
    renderEditor()
    show("editor")
  }
  $("curBack").onclick = () => {
    renderEditor()
    show("editor")
  }

  function rowHTML(x, i, sub, pencilAction) {
    return (
      '<div class="mmrow" data-i="' +
      i +
      '"><button class="minus" data-del="' +
      i +
      '" aria-label="Delete">' +
      ICON.minus +
      "</button>" +
      '<div class="mmtext"><div class="mmname">' +
      esc(x.name) +
      (sub && sub.length ? "(" + sub.length + ")" : "") +
      tag(x) +
      "</div>" +
      (sub && sub.length
        ? '<small class="mmsub">' + sub.map(s => esc(s.name)).join(", ") + "</small>"
        : x.group
          ? '<small class="mmsub">' + esc(x.group) + "</small>"
          : "") +
      "</div>" +
      '<button class="pencil" data-edit="' +
      i +
      '" aria-label="Edit">' +
      ICON.pencil +
      '</button><button class="confirm" data-yes="' +
      i +
      '" tabindex="-1">Delete</button></div>'
    )
  }
  // Money Manager rows: tap − and the row slides left to show Delete; tap anywhere else to put it back.
  function wireRows(box, onDelete, onEdit, onOpen) {
    const disarm = except =>
      box.querySelectorAll(".mmrow.armed").forEach(r => {
        if (r !== except) r.classList.remove("armed")
      })
    box.querySelectorAll("[data-del]").forEach(
      b =>
        (b.onclick = e => {
          e.stopPropagation()
          const row = b.closest(".mmrow")
          disarm(row)
          row.classList.toggle("armed")
        })
    )
    box.querySelectorAll("[data-yes]").forEach(
      b =>
        (b.onclick = e => {
          e.stopPropagation()
          const row = b.closest(".mmrow")
          row.classList.add("gone")
          setTimeout(() => onDelete(+b.dataset.yes), 220)
        })
    )
    box.querySelectorAll("[data-edit]").forEach(
      b =>
        (b.onclick = e => {
          e.stopPropagation()
          if (box.querySelector(".mmrow.armed")) return disarm()
          onEdit(+b.dataset.edit)
        })
    )
    box.querySelectorAll(".mmrow").forEach(
      r =>
        (r.onclick = () => {
          if (Date.now() - (+r.dataset.swiped || 0) < 450) return
          if (box.querySelector(".mmrow.armed")) return disarm()
          if (onOpen) onOpen(+r.dataset.i)
        })
    )
  }
  // Tap anywhere else, or swipe the row right, to put Delete away; swipe a row left to show it.
  document.addEventListener(
    "pointerdown",
    e => {
      if (e.target.closest && e.target.closest(".mmrow")) return
      document.querySelectorAll(".mmrow.armed").forEach(r => r.classList.remove("armed"))
    },
    true
  )
  let rowSw = null
  document.addEventListener(
    "touchstart",
    e => {
      const r = e.target.closest && e.target.closest(".mmrow")
      if (!r || !r.querySelector("[data-del]")) return
      const t = e.touches[0]
      rowSw = { r, x: t.clientX, y: t.clientY }
    },
    { passive: true }
  )
  document.addEventListener(
    "touchend",
    e => {
      if (!rowSw) return
      const t = e.changedTouches[0],
        dx = t.clientX - rowSw.x,
        dy = t.clientY - rowSw.y,
        r = rowSw.r
      rowSw = null
      if (Math.abs(dx) < 40 || Math.abs(dy) > Math.abs(dx) * 0.8) return
      r.dataset.swiped = Date.now()
      if (dx < 0) {
        document.querySelectorAll(".mmrow.armed").forEach(o => {
          if (o !== r) o.classList.remove("armed")
        })
        r.classList.add("armed")
      } else r.classList.remove("armed")
    },
    { passive: true }
  )
  // Edit page (like Money Manager's): one name field, plus the parent category for a subcategory
  let renCtx = null
  function openRename(o) {
    renCtx = o
    $("renBack").textContent = "‹ " + o.backLabel
    $("renLabel").textContent = o.label
    $("renParentRow").hidden = !o.parent
    $("renParent").textContent = o.parent || ""
    $("renParentLab").textContent = o.parentLabel || "Category"
    $("renDel").hidden = !o.del
    $("renInput").value = o.value || ""
    $("renInput").placeholder = o.add ? "Name as in Money Manager" : ""
    $("renTitle").textContent = o.add ? "Add" : "Edit"
    $("renGroupRow").hidden = !o.groups
    if (o.groups)
      $("renGroup").innerHTML = o.groups
        .map(g => "<option" + (g === o.group ? " selected" : "") + ">" + esc(g) + "</option>")
        .join("")
    show("renPage")
    setTimeout(() => {
      const t = $("renInput")
      t.focus()
      t.setSelectionRange(t.value.length, t.value.length)
    }, 380)
  }
  $("renBack").onclick = () => {
    renCtx.done()
    show(renCtx.back)
  }
  $("renDel").innerHTML = ICON.trash
  $("renDel").onclick = () =>
    confirmSheet(
      "Delete " + renCtx.value + "?",
      "It's removed from Pocket Log only. Money Manager is not changed.",
      "Delete",
      () => {
        renCtx.list.splice(renCtx.i, 1)
        persist()
        renCtx.done()
        show(renCtx.back)
        toast("Deleted")
      }
    )
  $("renSave").onclick = () => {
    const n = clean($("renInput").value)
    if (!n) return toast("Enter a name")
    const g = renCtx.groups ? $("renGroup").value : null
    if (renCtx.add) {
      if (dup(renCtx.list, n)) return toast("Already there")
      renCtx.list.push(renCtx.make(n, g))
      persist()
      toast("Added. Add it in Money Manager too")
    } else if (n !== renCtx.value || (g !== null && g !== renCtx.group)) {
      if (n !== renCtx.value && dup(renCtx.list, n, renCtx.i)) return toast("Already there")
      const x = renCtx.list[renCtx.i]
      if (n !== renCtx.value) {
        x.name = n
        x.verified = false
      }
      if (g !== null) x.group = g === "Others" && !renCtx.hadOthers ? "" : g
      persist()
      toast(n !== renCtx.value ? "Saved. Make sure Money Manager uses the same name" : "Saved")
    }
    renCtx.done()
    show(renCtx.back)
  }
  $("renInput").onkeydown = e => {
    if (e.key === "Enter") $("renSave").onclick()
  }

  // List: Accounts / Exp. / Income
  const accGroups = () => {
    const g = [...new Set(S.accounts.map(x => x.group || "Others"))]
    ;["Cash", "Accounts", "Card", "Savings", "Others"].forEach(d => {
      if (!g.includes(d)) g.push(d)
    })
    return g
  }
  function renderList() {
    const acc = ctx.kind === "accounts"
    $("listTitle").textContent = KIND_TITLE[ctx.kind]
    const list = items()
    if (acc) {
      const gs = accGroups().filter(g => list.some(x => (x.group || "Others") === g))
      $("listBody").innerHTML =
        gs
          .map(
            g =>
              '<div class="mmhead">' +
              esc(g) +
              "</div>" +
              list
                .map((x, i) => [x, i])
                .filter(([x]) => (x.group || "Others") === g)
                .map(([x, i]) => rowHTML(Object.assign({}, x, { group: "" }), i, null))
                .join("")
          )
          .join("") || '<p class="hint">Nothing here yet. Tap ＋ to add.</p>'
    } else
      $("listBody").innerHTML =
        list.map((x, i) => rowHTML(x, i, x.subs)).join("") || '<p class="hint">Nothing here yet. Tap ＋ to add.</p>'
    const rename = i =>
      openRename(
        acc
          ? {
              back: "list",
              backLabel: KIND_TITLE[ctx.kind],
              label: "Name",
              groups: accGroups(),
              group: list[i].group || "Others",
              hadOthers: list.some(x => x.group === "Others"),
              value: list[i].name,
              list,
              i,
              del: true,
              done: renderList
            }
          : {
              back: "list",
              backLabel: KIND_TITLE[ctx.kind],
              label: "Category",
              value: list[i].name,
              list,
              i,
              del: true,
              done: renderList
            }
      )
    wireRows(
      $("listBody"),
      i => {
        list.splice(i, 1)
        persist()
        renderList()
      },
      rename,
      i => {
        if (acc) return rename(i)
        ctx.i = i
        renderItem()
        show("item")
      }
    )
  }
  $("listAdd").onclick = () => {
    const list = items(),
      acc = ctx.kind === "accounts"
    openRename(
      acc
        ? {
            add: true,
            back: "list",
            backLabel: KIND_TITLE[ctx.kind],
            label: "Name",
            groups: accGroups(),
            group: accGroups()[0],
            list,
            make: (n, g) => ({ name: n, group: g === "Others" ? "" : g, verified: false }),
            done: renderList
          }
        : {
            add: true,
            back: "list",
            backLabel: KIND_TITLE[ctx.kind],
            label: "Category",
            list,
            make: n => ({ name: n, verified: false, subs: [] }),
            done: renderList
          }
    )
  }

  // One category: name + subcategories
  function renderItem() {
    const c = S.cats[ctx.kind][ctx.i]
    $("itemTitle").textContent = c.name
    $("itemBack").textContent = "‹ " + KIND_TITLE[ctx.kind]
    $("subBody").innerHTML =
      c.subs.map((s, j) => rowHTML(s, j, null)).join("") || '<p class="hint">No subcategories. Tap ＋ to add one.</p>'
    wireRows(
      $("subBody"),
      j => {
        c.subs.splice(j, 1)
        persist()
        renderItem()
      },
      j =>
        openRename({
          back: "item",
          backLabel: c.name,
          label: "Subcategory",
          parent: c.name,
          value: c.subs[j].name,
          list: c.subs,
          i: j,
          done: renderItem
        })
    )
  }
  $("itemBack").onclick = () => {
    renderList()
    show("list")
  }
  $("itemRename").innerHTML = ICON.pencil
  $("itemRename").onclick = () => {
    const list = S.cats[ctx.kind]
    openRename({
      back: "item",
      backLabel: list[ctx.i].name,
      label: "Category",
      value: list[ctx.i].name,
      list,
      i: ctx.i,
      done: renderItem
    })
  }
  $("itemAdd").onclick = () => {
    const c = S.cats[ctx.kind][ctx.i]
    openRename({
      add: true,
      back: "item",
      backLabel: c.name,
      label: "Subcategory",
      parent: c.name,
      list: c.subs,
      make: n => ({ name: n, verified: false }),
      done: renderItem
    })
  }

  // ---- Replies from the script ----
  window.reply = msg => {
    if (msg.toast) {
      document.documentElement.classList.remove("toSheet")
      toast(msg.toast)
    }
    if (msg.drafts) renderDrafts(msg.drafts)
    if (msg.shared) renderShared(msg.shared)
    if (msg.clip) {
      $("clipN").textContent = msg.clip.n + (msg.clip.n === 1 ? " transaction" : " transactions") + " copied"
      $("clipBar").hidden = false
      fitLock()
    }
    if (msg.fresh) {
      S = EMPTY()
      R = []
      W = []
      renderSettings()
      renderShared([])
      renderDrafts([])
      show("settings")
    }
    if (typeof msg.beta === "boolean") {
      info.beta = msg.beta
      $("version").textContent = "Version " + info.version + (info.beta ? " · Beta" : "")
    }
    if (msg.update) {
      const u = msg.update,
        btn = $("installUpdate")
      if (u.version) {
        UPD = u
        btn.hidden = false
        btn.disabled = false
        btn.textContent = "Update"
        $("updateNote").textContent = "Version " + u.version + " is ready. Your data is kept."
      } else $("updateNote").textContent = u === "none" ? "Up to date" : "Couldn't check for updates (offline?)"
    }
    if (msg.check) {
      info = Object.assign(info, msg.info || {})
      renderCheck(msg.check, msg.diff)
      $("looksRight").disabled = false
    }
    if (msg.settings) {
      S = msg.settings
      R = msg.rules || R
      W = msg.watching || W
      info = Object.assign(info, msg.info || {})
      renderSettings()
      show(TAB)
    }
  }

  renderSettings()
  renderShared(state.shared)
  renderDrafts(state.drafts)
  // Just shared: the review shows where it was on Home for a moment, then folds away.
  if (state.gone && !state.drafts.some(d => d.file === state.gone.file)) goneRow(state.gone)
  function goneRow(g) {
    const list = document.querySelector("#draftsBox .homeWait")
    const tmp = document.createElement("div")
    tmp.innerHTML = waitingRow(Object.assign({}, g, { shared: 0, ready: true }), true)
    const row = tmp.firstChild
    row.classList.add("goneRow")
    if (list) {
      const after = [...list.querySelectorAll("[data-home]")].find(b => b.dataset.home < g.file)
      list.insertBefore(row, after ? after.closest(".g-row") : null)
    } else {
      // It was the last one: show it above "All caught up" while it folds away.
      const box = $("draftsBox"),
        hd = box.querySelector(".homeWaitHd")
      const wrap = document.createElement("div")
      wrap.className = "g-list homeWait goneWrap"
      wrap.appendChild(row)
      hd.after(wrap)
    }
    row.style.height = row.offsetHeight + "px"
    setTimeout(() => {
      row.classList.add("going")
      row.style.height = "0px"
      setTimeout(() => {
        const w = row.closest(".goneWrap")
        row.remove()
        if (w) w.remove()
        requestAnimationFrame(fitWait)
      }, 520)
    }, 650)
    setTimeout(() => toast({ title: "Shared to Money Manager", sub: "It's in See all → Shared." }), 250)
  }
  if (state.fromSheet && state.toast) setTimeout(() => toast({ title: state.toast }), 200)
  if (state.saved)
    setTimeout(() => {
      const el =
        CUR === "draftsPage"
          ? [...document.querySelectorAll("#draftsList [data-draft]")].find(b => b.dataset.draft === state.saved)
          : [...document.querySelectorAll("#draftsBox [data-home]")].find(b => b.dataset.home === state.saved) ||
            $("openDrafts")
      const row = el && (el.closest(".g-row") || el)
      if (row) {
        row.classList.remove("flash")
        void row.offsetWidth
        row.classList.add("flash")
        setTimeout(() => row.classList.remove("flash"), 3000)
      }
    }, 150)
  if (state.check) renderCheck(state.check, state.diff)
  else show("settings")
  if (!state.check && state.reopen && (state.drafts || []).length) {
    show(state.reopen)
    $(state.reopen).classList.remove("a-fade", "a-push", "a-pop")
  }
}

const SETTINGS_HTML = include("settings/settings.html")
