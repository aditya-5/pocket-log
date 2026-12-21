// The duplicate guard: does an entry look like one that's already logged? Same
// currency and amount, dates at most a day apart, and (when both have a place)
// a word of the place in common. Used by the review screen; tested on its own.
function placeWords(note) {
  let t = String(note || "").toLowerCase()
  if (t.includes("@")) t = t.slice(t.lastIndexOf("@") + 1)
  return t
    .replace(/[^a-z0-9\u00c0-\u024f\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 2 && !["the", "and", "ltd", "limited", "store", "shop"].includes(w))
}
function findDuplicate(row, others) {
  const amount = Number(row.amount),
    day = Date.parse(row.date)
  if (!(amount > 0) || isNaN(day)) return null
  const mine = placeWords(row.note)
  let best = null
  for (const o of others) {
    if (o.currency !== row.currency || Math.abs(Number(o.amount) - amount) > 0.004) continue
    const gap = Math.abs(Date.parse(o.date) - day) / 864e5
    if (!(gap <= 1)) continue
    const theirs = placeWords(o.note)
    const samePlace = mine.some(w => theirs.includes(w))
    if (mine.length && theirs.length && !samePlace) continue
    const score = (samePlace ? 2 : 0) + (gap === 0 ? 1 : 0)
    if (!best || score > best.score) best = Object.assign({ score }, o)
  }
  return best
}
