// Export guide carousel: swipeable steps with dots, auto-advancing every 3 s until touched.
function initEx(root) {
  const tr = root.querySelector(".exTrack"),
    figs = [...tr.children],
    dots = [...root.querySelectorAll(".exDots i")]
  let cur = 0,
    held = false
  const cap = root.querySelector(".exCap")
  const mark = i => {
    cur = i
    figs.forEach((f, j) => f.classList.toggle("on", j === i))
    dots.forEach((d, j) => d.classList.toggle("on", j === i))
    if (cap) cap.innerHTML = figs[i].querySelector("figcaption").innerHTML
  }
  const go = i => {
    const f = figs[i]
    tr.scrollTo({ left: f.offsetLeft - (tr.clientWidth - f.clientWidth) / 2, behavior: "smooth" })
  }
  tr.addEventListener(
    "scroll",
    () => {
      const mid = tr.scrollLeft + tr.clientWidth / 2
      let b = 0,
        bd = 1e9
      figs.forEach((f, j) => {
        const d = Math.abs(f.offsetLeft + f.clientWidth / 2 - mid)
        if (d < bd) {
          bd = d
          b = j
        }
      })
      if (b !== cur) mark(b)
    },
    { passive: true }
  )
  tr.addEventListener(
    "touchstart",
    () => {
      held = true
    },
    { passive: true }
  )
  dots.forEach(
    (d, j) =>
      (d.onclick = () => {
        held = true
        go(j)
      })
  )
  figs.forEach(
    (f, j) =>
      (f.onclick = () => {
        held = true
        go(j)
      })
  )
  const fit = () =>
    root.querySelectorAll(".exScr").forEach(x => {
      if (x.clientWidth) x.style.setProperty("--k", x.clientWidth / 390)
    })
  if (window.ResizeObserver) new ResizeObserver(fit).observe(tr)
  fit()
  mark(0)
  setInterval(() => {
    if (!held && root.offsetParent) go((cur + 1) % figs.length)
  }, 3000)
}
