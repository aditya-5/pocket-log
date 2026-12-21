// The duplicate guard.
import test from "node:test"
import assert from "node:assert/strict"
import { loadFile } from "./helpers.mjs"

const { findDuplicate } = loadFile("shared/duplicates.js", ["findDuplicate"])
const row = { date: "2026-12-21", amount: "3.40", currency: "GBP", note: "Coffee @ Pret" }

test("same amount, same day, same place is a duplicate", () => {
  const d = findDuplicate(row, [
    { date: "2026-12-21", amount: "3.4", currency: "GBP", note: "PRET A MANGER", where: "draft" }
  ])
  assert.equal(d.where, "draft")
})

test("a day apart still counts (Apple Pay vs a late Siri entry)", () => {
  assert.ok(
    findDuplicate(row, [{ date: "2026-12-22", amount: "3.40", currency: "GBP", note: "Pret", where: "imported" }])
  )
})

test("different place, amount, currency or week is not a duplicate", () => {
  const others = [
    { date: "2026-12-21", amount: "3.40", currency: "GBP", note: "Tesco" },
    { date: "2026-12-21", amount: "3.50", currency: "GBP", note: "Pret" },
    { date: "2026-12-21", amount: "3.40", currency: "EUR", note: "Pret" },
    { date: "2026-12-25", amount: "3.40", currency: "GBP", note: "Pret" }
  ]
  assert.equal(findDuplicate(row, others), null)
})

test("with no place on one side, the same amount on the same day is flagged", () => {
  assert.ok(
    findDuplicate({ ...row, note: "" }, [{ date: "2026-12-21", amount: "3.40", currency: "GBP", note: "Pret" }])
  )
})

test("the closest match wins", () => {
  const d = findDuplicate(row, [
    { date: "2026-12-22", amount: "3.40", currency: "GBP", note: "", where: "imported" },
    { date: "2026-12-21", amount: "3.40", currency: "GBP", note: "Pret Waterloo", where: "batch" }
  ])
  assert.equal(d.where, "batch")
})
