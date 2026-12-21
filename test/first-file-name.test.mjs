import test from "node:test"
import assert from "node:assert/strict"
import { loadFile } from "./helpers.mjs"

const { apfsHash, firstFileName } = loadFile("shared/first-file-name.js", ["apfsHash", "firstFileName"])

// Straightforward bit-by-bit CRC-32C over UTF-32LE, to check the table version.
function slowHash(name) {
  let c = 0xffffffff
  for (const ch of name) {
    const cp = ch.codePointAt(0)
    for (let k = 0; k < 4; k++) {
      c ^= (cp >>> (8 * k)) & 255
      for (let b = 0; b < 8; b++) c = c & 1 ? (c >>> 1) ^ 0x82f63b78 : c >>> 1
    }
  }
  return (c >>> 0) & 0x3fffff
}

test("apfsHash matches a plain CRC-32C", () => {
  for (const n of ["import-2026-12-21_101500-ab3x.tsv", "Money Manager.mmbak", "é😀", ""])
    assert.equal(apfsHash(n), slowHash(n), n)
})

test("firstFileName picks a name that sorts first", () => {
  const name = firstFileName("2026-12-21_101500")
  assert.match(name, /^import-2026-12-21_101500-[a-z0-9]{4}\.tsv$/)
  assert.ok(apfsHash(name) < 48, "hash " + apfsHash(name))
})

test("firstFileName always finds a name that sorts first", () => {
  for (let d = 10; d < 60; d++) {
    const name = firstFileName("2026-12-" + d + "_101500")
    assert.ok(apfsHash(name) < 48, name + " hash " + apfsHash(name))
  }
})
