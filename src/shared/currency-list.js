// Money Manager-style currency picker: search box, A-Z headers, current one ticked.
function curList(box, current, pick, list) {
  const rn = (() => {
      try {
        return new Intl.DisplayNames(["en"], { type: "region" })
      } catch (e) {
        return null
      }
    })(),
    cn = (() => {
      try {
        return new Intl.DisplayNames(["en"], { type: "currency" })
      } catch (e) {
        return null
      }
    })()
  const SPECIAL = {
    EUR: "Euro",
    XAF: "Central Africa",
    XOF: "West Africa",
    XCD: "East Caribbean",
    XPF: "CFP Franc",
    BTC: "Bitcoin"
  }
  const nameOf = c => {
    if (SPECIAL[c]) return SPECIAL[c]
    let n = ""
    try {
      n = rn && rn.of(c.slice(0, 2))
    } catch (e) {}
    if (!n || n === c.slice(0, 2)) {
      try {
        n = cn && cn.of(c)
      } catch (e) {}
    }
    return n || c
  }
  const symOf = c => {
    try {
      const p = new Intl.NumberFormat("en", { style: "currency", currency: c, currencyDisplay: "narrowSymbol" })
        .formatToParts(1)
        .find(x => x.type === "currency")
      return p ? p.value : c
    } catch (e) {
      return c
    }
  }
  const ACTIVE = new Set(
    "AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HRK HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL".split(
      " "
    )
  )
  const all = [...new Set(list)]
    .filter(c => /^[A-Z]{3}$/.test(c) && (ACTIVE.has(c) || c === current))
    .sort()
    .map(c => ({ c, label: c + " - " + nameOf(c) + " (" + symOf(c) + ")" }))
  box.innerHTML =
    '<div class="cl-top"><div class="cl-search"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7.5"/><path d="m20.5 20.5-4-4"/></svg><input type="search" placeholder="" autocomplete="off" aria-label="Search currencies"></div></div><div class="cl-list"></div>'
  const inp = box.querySelector("input"),
    out = box.querySelector(".cl-list")
  const draw = () => {
    const q = inp.value.trim().toLowerCase()
    let html = "",
      last = ""
    for (const x of all) {
      if (q && !x.label.toLowerCase().includes(q)) continue
      if (x.c[0] !== last) {
        last = x.c[0]
        html += '<div class="cl-head">' + last + "</div>"
      }
      html +=
        '<button class="cl-row' +
        (x.c === current ? " on" : "") +
        '" data-c="' +
        x.c +
        '">' +
        x.label.replace(/&/g, "&amp;").replace(/</g, "&lt;") +
        "</button>"
    }
    out.innerHTML = html || '<div class="cl-empty">No matches</div>'
  }
  inp.oninput = draw
  draw()
  out.onclick = e => {
    const b = e.target.closest("[data-c]")
    if (b) pick(b.dataset.c)
  }
  setTimeout(() => {
    const on = out.querySelector(".on")
    if (on) on.scrollIntoView({ block: "center" })
  }, 30)
}
