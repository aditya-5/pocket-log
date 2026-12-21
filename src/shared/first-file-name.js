// Money Manager's Backup screen doesn't list files by date. It lists them in the
// order of APFS's directory hash: ascending crc32c(name as UTF-32LE, starting at
// 0xFFFFFFFF, no final xor) & 0x3FFFFF. Choosing a random 4-character tag that
// makes the hash tiny puts the new import file first in that list.
const CRC32C = (() => {
  const t = []
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0x82f63b78 : c >>> 1
    t.push(c >>> 0)
  }
  return t
})()
function apfsHash(name) {
  let c = 0xffffffff
  for (const ch of name) {
    let cp = ch.codePointAt(0)
    for (let k = 0; k < 4; k++) {
      c = CRC32C[(c ^ cp) & 255] ^ (c >>> 8)
      cp >>>= 8
    }
  }
  return (c >>> 0) & 0x3fffff
}
// import-<stamp>-<tag>.tsv with the smallest hash found (almost always under 48,
// which sorts before anything Money Manager writes itself).
function firstFileName(stamp, random = Math.random) {
  // Walk every 4-character tag once, from a random start, so a low-hash name is always
  // found (random guessing missed now and then).
  const A = "abcdefghijklmnopqrstuvwxyz0123456789",
    N = 36 ** 4,
    start = (random() * N) | 0
  let best = "",
    bestH = 1e9
  for (let i = 0; i < N; i++) {
    let v = (start + i) % N,
      tag = ""
    for (let k = 0; k < 4; k++) {
      tag += A[v % 36]
      v = (v / 36) | 0
    }
    const n = "import-" + stamp + "-" + tag + ".tsv",
      h = apfsHash(n)
    if (h < bestH) {
      bestH = h
      best = n
      if (h < 48) break
    }
  }
  return best
}
