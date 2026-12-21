// The review screen's page code. Pocket Core injects runUI into a web view together
// with review.html; it edits the draft in place and only makes the import file
// when the user taps Share to Money Manager.
function runUI(s, cfg, makeFile, classic = false) {
  if (cfg.home) {
    const de = document.documentElement,
      b = document.body
    de.classList.add("sheet")
    if (cfg.snap) {
      const f = document.createElement("iframe")
      f.id = "sheetBack"
      f.setAttribute("sandbox", "")
      f.setAttribute("aria-hidden", "true")
      f.tabIndex = -1
      de.classList.add("hasBack")
      if (cfg.pre) de.classList.add("pre")
      f.srcdoc = cfg.snap
      de.insertBefore(f, b)
    }
    const cap = document.createElement("button")
    cap.id = "sheetCap"
    cap.setAttribute("aria-label", "Close review")
    cap.innerHTML = "<i></i>"
    b.insertBefore(cap, b.firstChild)
    let closing = false
    const close = () => {
      if (closing) return
      closing = true
      b.style.transition = "transform .3s cubic-bezier(.4,0,1,1)"
      b.style.transform = "translateY(100vh)"
      const sc = document.getElementById("sheetScrim")
      if (sc) {
        sc.style.transition = "opacity .3s ease"
        sc.style.opacity = "0"
      }
      setTimeout(() => {
        window.pcHome = "1"
      }, 300)
    }
    cap.onclick = close
    window.pcClose = close
    const scrim = document.createElement("div")
    scrim.id = "sheetScrim"
    de.insertBefore(scrim, b)
    scrim.addEventListener("click", close)
    scrim.addEventListener("touchend", e => {
      e.preventDefault()
      close()
    })
    let y0 = null,
      dy = 0,
      pulling = false
    b.addEventListener(
      "touchstart",
      e => {
        if (closing) return
        if (document.querySelector("#tipWrap:not([hidden]),.g-scrim:not([hidden])")) {
          y0 = null
          return
        }
        y0 = e.touches[0].clientY
        dy = 0
        pulling = false
      },
      { passive: true }
    )
    b.addEventListener(
      "touchmove",
      e => {
        if (y0 === null) return
        const d = e.touches[0].clientY - y0
        if (!pulling) {
          if (d > 6 && b.scrollTop <= 0) {
            pulling = true
            b.style.transition = "none"
          } else if (Math.abs(d) > 6) {
            y0 = null
            return
          }
        }
        if (pulling) {
          dy = Math.max(0, d)
          b.style.transform = "translateY(" + dy + "px)"
          e.preventDefault()
        }
      },
      { passive: false }
    )
    b.addEventListener("touchend", () => {
      if (!pulling) {
        y0 = null
        return
      }
      y0 = null
      pulling = false
      if (dy > 110) close()
      else {
        b.style.transition = "transform .3s cubic-bezier(.2,.9,.2,1)"
        b.style.transform = ""
      }
    })
  }

  const $ = id => document.getElementById(id),
    rows = s.rows
  const accounts = cfg.accounts,
    cats = cfg.expense,
    incomeCats = cfg.income,
    BASE = cfg.base,
    SYM = cfg.symbol
  const SYMBOLS = {
    GBP: "£",
    EUR: "€",
    USD: "$",
    INR: "₹",
    JPY: "¥",
    AUD: "A$",
    CAD: "C$",
    SGD: "S$",
    HKD: "HK$",
    NZD: "NZ$",
    KRW: "₩",
    CNY: "¥",
    ZAR: "R"
  }
  for (let r of rows) {
    if (!r.type) r.type = "Expense"
    if (r.note == null) {
      r.note = r.description || ""
      r.description = ""
    }
    r.tag = r.tag || ""
    r.gbp = r.gbp || ""
    r.currency = r.currency || BASE
  }
  const money = pence => (pence < 0 ? "−" : "") + SYM + (Math.abs(pence) / 100).toFixed(2)
  const cents = r => Math.round(Number(r.currency === BASE ? r.amount : r.gbp) * 100)
  const choicesFor = r => (r.type === "Income" ? incomeCats : cats)
  const subs = (c, r = rows[s.i]) => (Object.keys(choicesFor(r)).includes(c) ? choicesFor(r)[c] : [])
  const pending = r => r.status === "Pending",
    approved = r => r.status === "Approved"
  // Saves as you go. A change to the entries shows "Saving…" then "✓ Saved" at the top right.
  let savedRows = JSON.stringify(s.rows),
    noteTimer = 0
  const save = () => {
    window.snapshot = JSON.stringify(s)
    const now = JSON.stringify(s.rows)
    if (now === savedRows || s.shared) return
    savedRows = now
    showSaved()
  }
  function showSaved() {
    const box = $("form").hidden ? $("summary") : $("form"),
      el = box.querySelector(".saveNote")
    document.querySelectorAll(".saveNote").forEach(n => n !== el && n.classList.remove("on"))
    const bt = $("batch")
    el.style.right = !$("form").hidden && getComputedStyle(bt).visibility !== "hidden" ? bt.offsetWidth + 26 + "px" : ""
    clearTimeout(noteTimer)
    el.className = "saveNote on busy"
    el.innerHTML = '<i class="spin"></i>Saving…'
    noteTimer = setTimeout(() => {
      el.className = "saveNote on"
      el.innerHTML = '<i class="tick"></i>Saved'
      noteTimer = setTimeout(() => el.classList.remove("on"), 1800)
    }, 550)
  }
  // Shared to Money Manager: the review is locked; it can be shared again or copied to edit.
  const locked = () => !!s.shared
  function sharedOn(t) {
    const d = new Date(t)
    return (
      d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) +
      ", " +
      String(d.getHours()).padStart(2, "0") +
      ":" +
      String(d.getMinutes()).padStart(2, "0")
    )
  }
  function applyLock() {
    document.documentElement.classList.toggle("locked", locked())
    $("lockNote").hidden = $("lockLine").hidden = !locked()
    $("decisions").hidden = locked()
    $("dupBtn").hidden = !locked()
    for (const k of ["note", "description", "tag"]) $(k).readOnly = locked()
    if (locked()) {
      $("lockText").textContent = "Shared " + sharedOn(s.shared) + " · locked"
      // Nothing to fix or suggest in a review that can't change.
      $("error").textContent = ""
      $("useRule").hidden = $("dup").hidden = $("nib").hidden = true
    }
    if (!sharing) $("export").textContent = locked() ? "Share again" : "Share to Money Manager"
  }
  window.markShared = t => {
    s.shared = t
    window.snapshot = JSON.stringify(s)
    applyLock()
    if ($("form").hidden) drawList()
  }
  const dateLabel = d => {
    if (!d || isNaN(Date.parse(d))) return "Select date"
    let [y, m, day] = d.split("-")
    return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(d).getUTCDay()] + ", " + m + "/" + day + "/" + y
  }
  function issue(r) {
    if (
      !/^\d{4}-\d\d-\d\d$/.test(r.date) ||
      isNaN(Date.parse(r.date)) ||
      new Date(r.date).toISOString().slice(0, 10) !== r.date
    )
      return "Choose a valid date."
    if (!codes.includes(r.currency)) return "Select a supported currency."
    if (
      !/^\d{1,8}(\.\d{1,4})?$/.test(r.amount) ||
      Number(r.amount) <= 0 ||
      Number(roundTo(Number(r.amount), digits(r.currency))) !== Number(r.amount)
    )
      return "Check the amount and currency precision."
    if (r.currency !== BASE && (!/^\d{1,8}(\.\d{1,2})?$/.test(r.gbp) || Number(r.gbp) <= 0))
      return "Tap Amount and enter the " + BASE + " equivalent."
    if (!["Income", "Expense"].includes(r.type)) return "Choose Income or Expense."
    if (!Object.keys(choicesFor(r)).includes(r.category)) return "Choose a category."
    if (subs(r.category, r).length ? !subs(r.category, r).includes(r.subcategory) : !!r.subcategory)
      return "Choose the category again to set its subcategory."
    if (!accounts.includes(r.account)) return "Choose an account."
    if (!r.note.trim() || /[\t\r\n]/.test(r.note)) return "Enter a single-line note."
    return ""
  }
  function closePicker() {
    $("calendar").hidden = $("today").hidden = $("calc").hidden = $("world").hidden = true
    $("grid").hidden = false
    $("picker").hidden = true
    $("form").classList.remove("picking")
    $("form").style.paddingBottom = ""
    for (let k of ["category", "account", "amount", "date"]) $(k).setAttribute("aria-expanded", "false")
  }
  function changed() {
    // An excluded item stays out of bulk approval, even while being edited.
    if (rows[s.i].status !== "Skipped") rows[s.i].status = "Pending"
    $("error").textContent = ""
    save()
  }
  function displayType() {
    const r = rows[s.i]
    $("form").setAttribute("data-kind", r.type)
    for (const kind of ["Income", "Expense"]) $(kind).setAttribute("aria-pressed", String(kind === r.type))
    $("position").textContent =
      (r.type === "Unknown" ? "Transaction" : r.type) +
      (rows.length > 1 ? "  " + (ordered().indexOf(s.i) + 1) + "/" + rows.length : "")
  }
  for (const kind of ["Income", "Expense"])
    $(kind).onclick = () => {
      closePicker()
      const r = rows[s.i]
      if (r.type === kind) return
      r.type = kind
      if (!Object.keys(choicesFor(r)).includes(r.category)) r.category = ""
      r.subcategory = ""
      displayType()
      displayChoice()
      changed()
      if (!r.category) picker("category")
    }
  const UNV = cfg.unv || { acc: [], cat: [] }
  function notInBackup(x) {
    const out = []
    if (x.account && UNV.acc.includes(x.account)) out.push(x.account)
    const t = x.type === "Income" ? "Income" : "Expense"
    if (x.category && UNV.cat.includes(t + "|" + x.category)) out.push(x.category)
    if (x.subcategory && UNV.cat.includes(t + "|" + x.category + "|" + x.subcategory)) out.push(x.subcategory)
    return out
  }
  // {{include shared/duplicates.js}}
  const LOGGED = cfg.logged || []
  // Entries already in an import file or another draft, plus the rest of this review.
  function dupOf(i) {
    const r = rows[i]
    if (!r || (r.status === "Skipped" && !r.dupAuto)) return null
    const here = rows
      .map((o, j) => Object.assign({ where: "batch" }, o, { j }))
      .filter(o => o.j !== i && o.status !== "Skipped")
    return findDuplicate(r, here.concat(LOGGED))
  }
  const WHERE = { imported: "already in an import file", draft: "also in another draft", batch: "also in this review" }
  function updDup() {
    const e = document.getElementById("dup")
    if (!e || !rows[s.i]) return
    const d = dupOf(s.i)
    e.hidden = !d
    const left = rows[s.i].dupAuto && rows[s.i].status === "Skipped"
    e.textContent = d
      ? (left ? "Already logged: " : "Possible duplicate: ") +
        (d.note || "an entry") +
        ", " +
        formatAmount(d) +
        " on " +
        new Date(d.date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) +
        ", " +
        WHERE[d.where] +
        (left ? ". Left out of this import." : ". Exclude this one if it's the same payment.")
      : ""
  }
  function updNib() {
    const e = document.getElementById("nib")
    if (!e || !rows[s.i]) return
    const l = notInBackup(rows[s.i])
    e.hidden = !l.length
    e.textContent = l.length
      ? "⚠ Not in your last backup: " + l.join(", ") + ". Check it's in Money Manager, or the import will fail."
      : ""
  }
  function displayChoice() {
    setTimeout(updNib, 0)
    setTimeout(updDup, 0)
    let r = rows[s.i]
    $("category").textContent = [r.category, r.subcategory].filter(Boolean).join(" / ") || "Select category"
    $("account").textContent = r.account || "Select account"
    $("category").classList.toggle("empty", !r.category)
    $("account").classList.toggle("empty", !r.account)
  }
  function picker(key, parent) {
    document.activeElement.blur()
    let r = rows[s.i],
      account = key === "account"
    let choices = account ? accounts : parent ? subs(parent) : Object.keys(choicesFor(r))
    let selected = account ? r.account : parent ? (r.category === parent ? r.subcategory : "") : r.category
    closePicker()
    $(key).setAttribute("aria-expanded", "true")
    $("picker").hidden = false
    $("form").classList.add("picking")
    $("pickerTitle").textContent = account ? "Account" : parent || "Category"
    $("back").hidden = !parent
    $("grid").replaceChildren()
    for (let name of choices) {
      let b = document.createElement("button")
      b.textContent = name
      b.setAttribute("aria-pressed", String(name === selected))
      b.onclick = () => {
        if (!account && !parent && subs(name).length) {
          picker(key, name)
          return
        }
        let cat = parent || name,
          sub = parent ? name : ""
        if (account) {
          if (r.account !== name) {
            r.account = name
            changed()
          }
        } else if (r.category !== cat || r.subcategory !== sub) {
          r.category = cat
          r.subcategory = sub
          changed()
        }
        closePicker()
        displayChoice()
      }
      $("grid").append(b)
    }
    $("grid").scrollTop = 0
    reveal()
  }
  for (let k of ["account", "category"]) {
    $(k).onclick = () => ($(k).getAttribute("aria-expanded") === "true" ? closePicker() : picker(k))
  }
  $("back").onclick = () => picker("category")
  $("close").onclick = closePicker
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closePicker()
  })
  const pad = n => String(n).padStart(2, "0")
  const iso = d => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-")
  const now = () => new Date()
  function btn(parent, label, fn, cls = "", aria = "") {
    const b = document.createElement("button")
    b.className = cls
    b.textContent = label
    b.onclick = fn
    if (aria) b.setAttribute("aria-label", aria)
    $(parent).append(b)
    return b
  }
  function panel(name) {
    document.activeElement.blur()
    closePicker()
    $(name).setAttribute("aria-expanded", "true")
    $("form").classList.add("picking")
    $("picker").hidden = false
    $("pickerTitle").textContent = name === "date" ? "Date" : "Amount"
    $("grid").hidden = true
    $("back").hidden = true
    $("calendar").hidden = $("today").hidden = name !== "date"
    $("calc").hidden = $("world").hidden = name !== "amount"
    $("error").textContent = ""
  }
  // Show the chooser without losing the field being edited: move only as far as needed so
  // the chooser fits, and never past that field (it stays just below the top).
  function reveal() {
    const sheet = document.documentElement.classList.contains("sheet"),
      sc = sheet ? document.body : document.scrollingElement,
      field = document.querySelector(".field[aria-expanded=true]")
    if (!field) return
    const base = sheet ? document.body.getBoundingClientRect().top : 0,
      view = sheet ? document.body.clientHeight : innerHeight,
      cap = sheet ? 34 : 8,
      at = el => el.getBoundingClientRect().top - base + sc.scrollTop
    const row = field.closest(".row") || field,
      rowTop = at(row),
      pickEnd = at($("picker")) + $("picker").offsetHeight
    let target = Math.max(0, Math.min(pickEnd - view, rowTop - cap))
    if (target <= sc.scrollTop && rowTop - sc.scrollTop >= cap) return
    // Room to scroll that far, even near the end of the page.
    const short = target + view - sc.scrollHeight
    if (short > 0) $("form").style.paddingBottom = short + "px"
    sc.scrollTo({ top: target, behavior: "smooth" })
  }
  let month
  function selectDate(d) {
    let r = rows[s.i],
      v = iso(d)
    if (r.date !== v) {
      r.date = v
      changed()
    }
    $("date").textContent = dateLabel(v)
    closePicker()
    displayType()
  }
  function showMonth() {
    let y = month.getFullYear(),
      m = month.getMonth()
    $("month").textContent =
      ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m] + " " + y
    $("days").replaceChildren()
    for (let j = 0; j < 42; j++) {
      let d = new Date(y, m, j + 1 - month.getDay(), 12),
        v = iso(d)
      let b = btn("days", String(d.getDate()), () => selectDate(d), d.getMonth() !== m ? "other" : "", dateLabel(v))
      b.setAttribute("aria-pressed", String(v === rows[s.i].date))
      if (v === iso(now())) b.setAttribute("aria-current", "date")
    }
    reveal()
  }
  $("date").onclick = () => {
    if ($("date").getAttribute("aria-expanded") === "true") {
      closePicker()
      return
    }
    panel("date")
    let d = new Date(rows[s.i].date + "T12:00:00")
    if (isNaN(d)) d = now()
    month = new Date(d.getFullYear(), d.getMonth(), 1, 12)
    showMonth()
  }
  for (let [k, v] of [
    ["earlier", -1],
    ["later", 1]
  ]) {
    $(k).onclick = () => {
      month.setMonth(month.getMonth() + v)
      showMonth()
    }
  }
  $("today").onclick = () => selectDate(now())
  $("keys").replaceChildren()
  const common = [
    "GBP",
    "EUR",
    "USD",
    "INR",
    "AED",
    "EGP",
    "SAR",
    "TRY",
    "CHF",
    "CAD",
    "AUD",
    "JPY",
    "CNY",
    "SGD",
    "HKD",
    "THB",
    "QAR",
    "KWD",
    "BHD",
    "OMR",
    "ZAR",
    "NZD",
    "SEK",
    "NOK",
    "DKK",
    "PLN",
    "CZK",
    "HUF",
    "IDR",
    "MYR",
    "PKR",
    "BRL",
    "MXN",
    "KRW"
  ]
  let codes = [...new Set([BASE, ...common])]
  try {
    codes = [...new Set([BASE, ...common, ...Intl.supportedValuesOf("currency")])]
  } catch (e) {}
  const digits = c => {
    try {
      return new Intl.NumberFormat("en", {
        style: "currency",
        currency: c,
        currencyDisplay: "narrowSymbol"
      }).resolvedOptions().maximumFractionDigits
    } catch (e) {
      return 2
    }
  }
  const symbol = c => (c === BASE ? SYM.trim() : SYMBOLS[c] || c)
  const formatAmount = r => symbol(r.currency) + " " + (r.amount || "0.00")
  function refreshAmount() {
    let r = rows[s.i]
    $("amount").textContent = formatAmount(r)
    $("amount").classList.toggle("empty", !r.amount)
    if (r.currency !== BASE) $("amount").textContent += "   ·   " + (r.gbp ? money(cents(r)) : "Set " + BASE + " value")
  }
  // {{include shared/export-guide.js}}
  setTimeout(() => document.querySelectorAll(".ex").forEach(initEx), 0)
  function roundTo(x, dp) {
    let scale = 10 ** dp
    return (Math.round((x + Number.EPSILON * Math.max(1, Math.abs(x))) * scale) / scale).toFixed(dp)
  }
  // Show amounts the way Money Manager does: £23 -> 23.00
  for (const r of rows) {
    const fix = (v, c) => {
      const t = String(v == null ? "" : v)
        .trim()
        .replace(/,/g, "")
      return /^-?\d+(\.\d+)?$/.test(t) ? roundTo(Number(t), digits(c)) : v
    }
    r.amount = fix(r.amount, r.currency)
    if (r.gbp) r.gbp = fix(r.gbp, BASE)
  }
  // Standard operator precedence. No code evaluation.
  function compute(expr) {
    if (!/^\d+(?:\.\d*)?(?:[+−×÷]\d+(?:\.\d*)?)*$/.test(expr)) return null
    let parts = expr.split(/([+−×÷])/),
      total = 0,
      term = Number(parts[0])
    for (let i = 1; i < parts.length; i += 2) {
      let op = parts[i],
        v = Number(parts[i + 1])
      if (op === "×") term *= v
      if (op === "÷") {
        if (!v) return null
        term /= v
      }
      if (op === "+" || op === "−") {
        total += term
        term = op === "+" ? v : -v
      }
    }
    let result = total + term
    return Number.isFinite(result) && Math.abs(result) < 1e12 ? result : null
  }
  let code, expr, replace, fxMode, fxInput
  function fxValue() {
    if (!/^\d{1,8}(\.\d{1,10})?$/.test(fxInput) || Number(fxInput) <= 0) return ""
    if (fxMode === "paid" && !/^\d+(\.\d{1,2})?$/.test(fxInput)) return ""
    const x = compute(expr)
    if (x === null || x <= 0) return ""
    const value = fxMode === "paid" ? Number(fxInput) : Number(roundTo(x, digits(code))) * Number(fxInput)
    return value >= 0.005 && value < 1e8 ? roundTo(value, 2) : ""
  }
  function draw() {
    $("expression").textContent = expr || "0"
    $("expression").scrollLeft = $("expression").scrollWidth
    $("fx").hidden = code === BASE
    $("fxMode").textContent =
      fxMode === "paid" ? (rows[s.i].type === "Income" ? BASE + " received" : BASE + " paid") : SYM + " per " + code
    $("fxInput").placeholder = fxMode === "paid" ? BASE + " amount" : "Rate"
    $("fxInput").value = fxInput
    $("fxResult").textContent = fxMode === "rate" && fxValue() ? SYM + fxValue() : ""
    $("calcError").textContent = ""
  }
  function chooseCode(c) {
    if (code !== c) {
      fxInput = ""
      fxMode = "paid"
      code = c
    }
    $("currencies").hidden = true
    $("keyboard").hidden = false
    $("quick").replaceChildren()
    for (let cur of new Set([BASE, BASE === "EUR" ? "USD" : "EUR", code])) {
      let b = btn("quick", symbol(cur), () => chooseCode(cur), "", cur)
      b.setAttribute("aria-pressed", String(cur === code))
    }
    draw()
    reveal()
  }
  function openCalc() {
    panel("amount")
    let r = rows[s.i]
    expr = r.amount
    replace = true
    code = r.currency
    fxMode = "paid"
    fxInput = r.gbp || ""
    chooseCode(code)
  }
  $("amount").onclick = () => ($("amount").getAttribute("aria-expanded") === "true" ? closePicker() : openCalc())

  // Money Manager-style currency list: search, A–Z headers, "CODE - Country (symbol)".
  // {{include shared/currency-list.js}}
  $("world").onclick = () => {
    let ov = document.getElementById("curPage")
    if (!ov) {
      ov = document.createElement("div")
      ov.id = "curPage"
      document.body.appendChild(ov)
    }
    ov.innerHTML =
      '<header class="cl-bar"><button class="cl-back">‹ Back</button><h1>Currency Setting</h1><span></span></header><div class="cl-body"></div>'
    const shut = () => {
      ov.classList.remove("in")
      setTimeout(() => (ov.hidden = true), 260)
    }
    ov.querySelector(".cl-back").onclick = shut
    curList(
      ov.querySelector(".cl-body"),
      code,
      c => {
        shut()
        chooseCode(c)
      },
      codes
    )
    ov.hidden = false
    requestAnimationFrame(() => ov.classList.add("in"))
  }
  $("fxMode").onclick = () => {
    fxMode = fxMode === "rate" ? "paid" : "rate"
    fxInput = ""
    draw()
    $("fxInput").focus()
  }
  $("fxInput").oninput = () => {
    fxInput = $("fxInput").value.trim().replace(",", ".")
    $("fxResult").textContent = fxMode === "rate" && fxValue() ? SYM + fxValue() : ""
    $("calcError").textContent = ""
  }
  function keyPress(k) {
    let err = msg => {
      $("calcError").textContent = msg
      reveal()
    }
    if (k === "OK" || k === "=") {
      let value = compute(expr)
      if (value === null) return err("Check the calculation. Division by zero is unavailable.")
      if (k === "=") {
        if (value < 0) return err("Use a positive amount.")
        expr = roundTo(value, 10).replace(/0+$/, "").replace(/\.$/, "")
        replace = true
        draw()
        return
      }
      let amount = roundTo(value, digits(code))
      if (Number(amount) <= 0 || Number(amount) >= 1e8)
        return err("Enter an amount from one minor unit to under 100 million.")
      let gbp = code === BASE ? "" : fxValue()
      if (code !== BASE && !gbp) return err("Enter the " + BASE + " equivalent or tap ⇄ for a rate.")
      let r = rows[s.i]
      if (amount !== r.amount || code !== r.currency || gbp !== r.gbp) {
        Object.assign(r, { amount, currency: code, gbp })
        changed()
      }
      closePicker()
      refreshAmount()
      return
    }
    let old = expr
    if (k === "C") {
      expr = ""
      replace = false
    } else if (k === "⌫") {
      expr = expr.slice(0, -1)
      replace = false
    } else if (["+", "−", "×", "÷"].includes(k)) {
      if (!expr) return
      expr = expr.replace(/[+−×÷]$/, "") + k
      replace = false
    } else {
      if (replace) expr = ""
      replace = false
      let last = expr.split(/[+−×÷]/).pop()
      if (k === "." && last.includes(".")) return
      if (k === "." && !last) expr += "0"
      if (last === "0" && k !== ".") expr = expr.slice(0, -1)
      expr += k
    }
    if (expr.length > 70) {
      expr = old
      return err("Tap = before adding more terms.")
    }
    if (expr !== old && fxMode === "paid") fxInput = ""
    draw()
  }
  for (let key of [
    "+",
    "−",
    "×",
    "÷",
    "7",
    "8",
    "9",
    "=",
    "4",
    "5",
    "6",
    ".",
    "1",
    "2",
    "3",
    "⌫",
    "C",
    "0",
    "00",
    "OK"
  ]) {
    btn("keys", key, () => keyPress(key), key === "OK" ? "confirm" : "", key === "⌫" ? "Delete last digit" : key)
  }
  for (let k of ["note", "description", "tag"]) {
    $(k).onfocus = closePicker
    $(k).oninput = () => {
      rows[s.i][k] = $(k).value
      changed()
    }
  }
  $("toggleTag").onclick = () => {
    $("tagLine").hidden = false
    $("toggleTag").hidden = true
    $("tag").focus()
  }
  // Keep the original row IDs and TSV order, including when a date changes.
  function dayKey(x) {
    let d = x.date
    return /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d
      ? d
      : ""
  }
  function ordered() {
    return rows
      .map((r, i) => ({ i, day: dayKey(r) }))
      .sort((a, b) => (a.day === b.day ? a.i - b.i : a.day < b.day ? 1 : -1))
      .map(item => item.i)
  }
  function dayTitle(d) {
    if (!d) return "Check date"
    return new Date(d + "T12:00:00").toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric"
    })
  }
  const history = []
  let listOffset = 0,
    smoothTop = false
  function openRow(i) {
    listOffset = (document.documentElement.classList.contains("sheet") ? document.body.scrollTop : window.scrollY) || 0
    history.length = 0
    go(i)
  }
  function node(parent, tag, cls, text) {
    const e = document.createElement(tag)
    e.className = cls
    e.textContent = text
    parent.append(e)
    return e
  }
  function sums(list) {
    let income = 0,
      expense = 0
    for (const x of list)
      if (approved(x)) {
        if (x.type === "Income") income += cents(x)
        else expense += cents(x)
      }
    return { income, expense, net: income - expense }
  }
  function drawList() {
    const yes = rows.filter(approved),
      n = rows.filter(pending).length
    const sum = sums(yes),
      hasIncome = rows.some(r => r.type === "Income" && r.status !== "Skipped")
    $("inBox").hidden = !hasIncome
    $("incTotal").textContent = money(sum.income)
    $("expTotal").textContent = money(sum.expense)
    $("total").textContent = money(sum.net)
    $("total").setAttribute("aria-label", "Approved net " + money(sum.net))
    $("listTitle").textContent = s.sample ? "Sample transactions" : "Transactions"
    $("counts").textContent = yes.length + " approved" + (n ? " · " + n + " pending" : "")
    $("notice").hidden = !s.notice
    $("notice").textContent = s.notice || ""
    $("shareHint").textContent = ""
    $("items").replaceChildren()
    const groups = new Map()
    for (const j of ordered()) {
      const key = dayKey(rows[j])
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(j)
    }
    let lastMonth = ""
    for (const [day, indices] of groups) {
      const dayRows = indices.map(i => rows[i]),
        split = sums(dayRows)
      const h = node($("items"), "h2", "day", "")
      h.setAttribute(
        "aria-label",
        dayTitle(day) + ", approved " + money(split.income) + " income and " + money(split.expense) + " expenses"
      )
      if (day) {
        const d = new Date(day + "T12:00:00"),
          dow = d.getDay()
        node(h, "b", "dayNo", day.slice(-2))
        node(h, "span", "weekday d" + dow, ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow])
        const month = day.slice(0, 7)
        if (month !== lastMonth)
          node(h, "small", "month", d.toLocaleDateString("en-GB", { month: "short", year: "numeric" }))
        lastMonth = month
      } else node(h, "span", "invalid", "Check date")
      const figures = node(h, "span", "figures", "")
      if (dayRows.some(r => r.type === "Income" && r.status !== "Skipped"))
        node(figures, "span", "income", money(split.income))
      if (dayRows.some(r => r.type !== "Income" && r.status !== "Skipped"))
        node(figures, "span", "expense", money(split.expense))
      for (const j of indices) {
        const x = rows[j],
          b = document.createElement("button")
        const name = x.note.trim() || x.description.trim() || "Transaction " + (j + 1)
        const value =
          x.amount && Number.isFinite(Number(x.amount))
            ? x.currency === BASE
              ? money(cents(x))
              : formatAmount(x)
            : "—"
        const equivalent = x.currency !== BASE && x.gbp ? money(cents(x)) : ""
        const status = x.status === "Skipped" ? "Excluded" : x.status
        b.className = status
        b.setAttribute(
          "aria-label",
          [name, x.type, value, equivalent, x.account, x.category, x.subcategory, status, "Tap to edit"]
            .filter(Boolean)
            .join(", ")
        )
        let cat = node(b, "span", "cat", "")
        if (notInBackup(x).length) b.classList.add("nibRow")
        node(cat, "span", "", x.category || "Category")
        if (x.subcategory) node(cat, "span", "", x.subcategory)
        if (!locked() && dupOf(j))
          node(cat, "small", "dupTag", x.dupAuto && x.status === "Skipped" ? "Logged" : "Duplicate?")
        let title = node(b, "span", "merchant", "")
        const nameEl = node(title, "span", "", name)
        if (x.payId) node(nameEl, "span", "autoTag", "AUTO")
        node(title, "small", "", x.account || "Account")
        let amount = node(b, "strong", x.type === "Income" ? "income" : "expense", value)
        if (equivalent) node(amount, "small", "", equivalent)
        b.onclick = () => openRow(j)
        $("items").append(b)
      }
    }
    $("all").hidden = !n || rows.length === 1
    $("reviewActions").hidden = !n
    $("export").hidden = $("export").disabled = !!n || !yes.length
    $("empty").hidden = n > 0 || yes.length > 0
  }
  function go(i) {
    closePicker()
    s.i = i
    let r = rows[i]
    const wasForm = !$("form").hidden,
      first = go.n === undefined
    go.n = (go.n || 0) + 1
    $("form").hidden = !r
    $("summary").hidden = !!r
    if (!first) {
      const el = r ? $("form") : $("summary"),
        c = r && !wasForm ? "a-push" : !r && wasForm ? "a-pop" : r ? "a-next" : ""
      el.classList.remove("a-push", "a-pop", "a-next")
      if (c) {
        void el.offsetWidth
        el.classList.add(c)
      }
    }
    $("error").textContent = ""
    if (r) {
      displayType()
      for (let k of ["note", "description", "tag"]) $(k).value = r[k]
      $("tagLine").hidden = !r.tag
      $("toggleTag").hidden = !!r.tag
      $("date").textContent = dateLabel(r.date)
      refreshAmount()
      displayChoice()
      $("why").hidden = !r.why
      $("whyText").textContent = r.why ? "💡 " + r.why : ""
      $("useRule").hidden = !r.suggest
      if (r.suggest)
        $("useRule").textContent =
          "Use " + r.suggest.category + (r.suggest.subcategory ? " / " + r.suggest.subcategory : "")
      $("prev").hidden = false
      $("exclude").textContent = r.status === "Skipped" ? "Keep excluded" : "Exclude"
      $("yes").textContent =
        r.status === "Skipped"
          ? "Include & approve"
          : rows.some((x, j) => j !== i && pending(x))
            ? "Approve & next"
            : "Approve"
    } else drawList()
    ;(document.documentElement.classList.contains("sheet") ? document.body : window).scrollTo(
      smoothTop ? { top: 0, behavior: "smooth" } : { top: r ? 0 : listOffset }
    )
    smoothTop = false
    applyLock()
    save()
  }
  function advance(accept) {
    const r = rows[s.i]
    if (accept && issue(r)) {
      $("error").textContent = issue(r)
      return
    }
    if (accept) r.amount = roundTo(Number(r.amount), digits(r.currency))
    r.status = accept ? "Approved" : "Skipped"
    const order = ordered(),
      cut = order.indexOf(s.i) + 1
    const next = order
      .slice(cut)
      .concat(order.slice(0, cut))
      .find(i => pending(rows[i]))
    if (next !== undefined) history.push(s.i)
    go(next === undefined ? rows.length : next)
  }
  $("useRule").onclick = () => {
    const r = rows[s.i]
    if (!r.suggest) return
    r.category = r.suggest.category
    r.subcategory = r.suggest.subcategory
    delete r.suggest
    $("useRule").hidden = true
    displayChoice()
    changed()
  }
  $("yes").onclick = () => advance(true)
  $("exclude").onclick = () => advance(false)
  $("prev").onclick = () => go(rows.length)
  $("batch").onclick = () => go(rows.length)
  $("all").onclick = () => {
    let j = ordered().find(i => pending(rows[i]) && issue(rows[i]))
    if (j !== undefined) {
      openRow(j)
      $("error").textContent = issue(rows[j])
      return
    }
    rows.forEach(x => {
      if (pending(x)) {
        x.amount = roundTo(Number(x.amount), digits(x.currency))
        x.status = "Approved"
      }
    })
    smoothTop = true
    go(rows.length)
  }
  // Ask for a share once per tap. Keep the list visible on cancellation.
  let sharing = false,
    previousTime = 0
  // Money Manager lists files in the folder's on-disk order, which on iPhone (APFS) is sorted by
  // crc32c(name as UTF-32) & 0x3FFFFF. Picking a 4-character tag whose hash is tiny puts the file at the top.
  // {{include shared/first-file-name.js}}
  function exportName() {
    const t = Math.max(Date.now(), previousTime + 1)
    previousTime = t
    const d = new Date(t)
    const stamp =
      d.getFullYear() +
      "-" +
      pad(d.getMonth() + 1) +
      "-" +
      pad(d.getDate()) +
      "_" +
      pad(d.getHours()) +
      pad(d.getMinutes()) +
      pad(d.getSeconds())
    return firstFileName(stamp)
  }
  window.finishSharing = message => {
    window.requestExport = ""
    sharing = false
    $("summary").removeAttribute("inert")
    $("export").disabled = false
    $("export").textContent = locked() ? "Share again" : "Share to Money Manager"
    $("shareHint").textContent = message || ""
    applyLock()
  }
  // A one-screen tip before iOS's share menu, until "Don't show again".
  $("export").onclick = () => {
    if (sharing || rows.some(pending) || !rows.some(approved)) return
    const invalid = rows.findIndex(x => approved(x) && issue(x))
    if (invalid >= 0) {
      go(invalid)
      $("error").textContent = issue(rows[invalid])
      return
    }
    if (cfg.shareTip) {
      $("tipWrap").hidden = false
      return
    }
    doShare()
  }
  // An editable copy: same entries, saved as a new review. The shared one stays locked.
  $("dupBtn").onclick = () => {
    delete s.shared
    delete s.applePay
    delete s.fresh
    s.i = rows.length
    window.pcDup = "1"
    savedRows = JSON.stringify(s.rows)
    window.snapshot = JSON.stringify(s)
    applyLock()
    drawList()
    $("shareHint").textContent = "This is a copy. Tap an entry to change it, then share."
    ;(document.documentElement.classList.contains("sheet") ? document.body : window).scrollTo({
      top: 0,
      behavior: "smooth"
    })
  }
  $("tipGo").onclick = () => {
    $("tipWrap").hidden = true
    doShare()
  }
  $("tipWrap").onclick = e => {
    if (e.target.id === "tipWrap") $("tipWrap").hidden = true
  }
  async function doShare() {
    sharing = true
    window.exportName = exportName()
    $("summary").setAttribute("inert", "")
    $("export").disabled = true
    $("export").textContent = "Opening share sheet…"
    $("shareHint").textContent = ""
    if (typeof navigator !== "undefined" && navigator.share && navigator.canShare && typeof File === "function") {
      try {
        const data = makeFile(rows.filter(approved), BASE)
        const transfer = {
          files: [new File([data], classic ? "import.tsv" : window.exportName, { type: "text/tab-separated-values" })]
        }
        if (navigator.canShare(transfer)) {
          await navigator.share(transfer)
          window.requestExport = "archive"
          return
        }
      } catch (e) {
        if (e.name === "AbortError") {
          window.finishSharing("")
          return
        }
      }
    }
    window.requestExport = "export"
  }
  // New batches start at the newest date. Existing drafts reopen in place.
  const initial = s.newReview ? rows.length : Math.min(s.i, rows.length)
  delete s.newReview
  go(initial)
}
const REVIEW_HTML = include("review/review.html")
