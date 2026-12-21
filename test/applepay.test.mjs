// Apple Pay: turning a Wallet payment into a row, with and without the AI.
import test from "node:test"
import assert from "node:assert/strict"
import { load } from "../tools/load.mjs"
import { example } from "./helpers.mjs"

const pc = load()

test("walletAmount reads Wallet's amount text in any format", () => {
  const cases = [
    ["£1.00", "GBP", { amount: "1.00", currency: "GBP" }],
    ["£1,234.50", "GBP", { amount: "1234.50", currency: "GBP" }],
    ["€12,50", "GBP", { amount: "12.50", currency: "EUR" }],
    ["1.234,56 €", "GBP", { amount: "1234.56", currency: "EUR" }],
    ["₺308,00", "GBP", { amount: "308.00", currency: "TRY" }],
    ["TRY 308.00", "GBP", { amount: "308.00", currency: "TRY" }],
    ["$5.25", "GBP", { amount: "5.25", currency: "USD" }],
    ["$5.25", "AUD", { amount: "5.25", currency: "AUD" }],
    ["¥1,200", "GBP", { amount: "1200", currency: "JPY" }],
    ["4.5", "GBP", { amount: "4.50", currency: "GBP" }],
    ["", "GBP", { amount: "", currency: "GBP" }]
  ]
  for (const [text, base, want] of cases) assert.deepEqual(pc.walletAmount(text, base), want, text)
})

test("card-reader prefixes are dropped from the merchant", () => {
  assert.equal(pc.cleanMerchant("SumUp *Aditya Cafe"), "Aditya Cafe")
  assert.equal(pc.cleanMerchant("SQ *THE  COFFEE HOUSE"), "THE COFFEE HOUSE")
  assert.equal(pc.cleanMerchant("Pret A Manger"), "Pret A Manger")
})

test("a card is matched to an account by name, or by what you confirmed before", () => {
  const S = example()
  S.accounts.push({ name: "Northbank", group: "", verified: true })
  assert.equal(pc.cardAccount(S, { cards: {} }, "Northbank Visa"), "Northbank")
  assert.equal(pc.cardAccount(S, { cards: {} }, "Chase Debit Mastercard"), "")
  assert.equal(
    pc.cardAccount(S, { cards: { "Chase Debit Mastercard": "Current Account" } }, "Chase Debit Mastercard"),
    "Current Account"
  )
  assert.equal(pc.cardAccount(S, { cards: { X: "Gone" } }, "X"), "", "an account that no longer exists isn't used")
})

test("a payment becomes a row even with no AI, and rules fill the category", () => {
  const S = example()
  const L = pc.emptyLearning()
  for (let i = 0; i < 3; i++)
    pc.learnOne(L, { note: "Coffee @ Pret", category: "Food", subcategory: "Coffee", account: "", type: "Expense" })
  const pay = pc.applePayFacts(S, L, {
    id: "20261221140700123",
    amount: "£3.40",
    merchant: "PRET A MANGER",
    card: "Northbank Visa"
  })
  assert.equal(pay.date, "2026-12-21")
  const row = pc.applePayRow(L, pay)
  assert.equal(row.amount, "3.40")
  assert.equal(row.note, "PRET A MANGER")
  assert.equal(row.category, "Food")
  assert.equal(row.payId, "20261221140700123")
  assert.equal(row.card, "Northbank Visa")
})

test("the AI's answer can't change the amount, currency or date", () => {
  const S = example()
  const L = pc.emptyLearning()
  const pay = pc.applePayFacts(S, L, {
    id: "20261221140700123",
    amount: "€4,20",
    merchant: "SumUp *Cafe Roma",
    card: "Card"
  })
  const row = pc.applePayRow(L, pay)
  const next = pc.mergeApplePay(row, "2025-01-01|Income|99.00|USD|Cash|Food|Coffee|Coffee @ Cafe Roma|-\nEND|1", S, L)
  assert.equal(next.amount, "4.20")
  assert.equal(next.currency, "EUR")
  assert.equal(next.date, "2026-12-21")
  assert.equal(next.type, "Expense")
  assert.equal(next.category, "Food")
  assert.equal(next.note, "Coffee @ Cafe Roma")
  assert.equal(pc.mergeApplePay(row, "Sorry, I can't help", S, L), null, "a useless reply keeps the saved row")
})

test("the Apple Pay prompt carries the facts and the card's account", () => {
  const S = example()
  const p = pc.applePayPrompt(S, pc.emptyLearning(), {
    date: "2026-12-21",
    amount: "3.40",
    currency: "GBP",
    merchant: "Pret",
    card: "Northbank Visa",
    account: "Credit Card"
  })
  assert.match(p, /date 2026-12-21, Expense, amount 3\.40, currency GBP/)
  assert.match(p, /Use the account Credit Card\./)
  assert.match(p, /Return exactly one transaction line/)
})
