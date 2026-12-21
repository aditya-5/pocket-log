import test from "node:test"
import assert from "node:assert/strict"
import { load } from "../tools/load.mjs"
import { example } from "./helpers.mjs"

const pc = load()

test("parsePacket reads the nine-field batch", () => {
  const rows = pc.parsePacket(
    "2026-12-20|Expense|3.40|GBP|Credit Card|Food|Coffee|Coffee @ Bean Bar|-\n" +
      "2026-12-19|Income|1,200.50|-|Bank|Salary|-|Pay|December\nEND|2",
    "GBP"
  )
  assert.equal(rows.length, 2)
  assert.deepEqual(rows[0], {
    date: "2026-12-20",
    type: "Expense",
    amount: "3.40",
    currency: "GBP",
    account: "Credit Card",
    category: "Food",
    subcategory: "Coffee",
    note: "Coffee @ Bean Bar",
    description: ""
  })
  assert.equal(rows[1].type, "Income")
  assert.equal(rows[1].amount, "1200.50", "grouping separators are dropped")
  assert.equal(rows[1].currency, "GBP", "missing currency falls back to the base")
})

test("parsePacket keeps unclear rows for the user to fix", () => {
  const [r] = pc.parsePacket("2026-02-31|Spend|-|gbp|-|-|-|Uber|home\nEND|1", "EUR")
  assert.equal(r.date, "", "an impossible date is cleared")
  assert.equal(r.type, "Unknown")
  assert.equal(r.amount, "", "a dash amount stays blank")
  assert.equal(r.currency, "EUR")
  assert.equal(r.description, "home")
})

test("parsePacket ignores chatter, code fences and END, and joins extra fields", () => {
  const rows = pc.parsePacket(
    "Here you go:\n```text\n2026-12-20|Expense|5|GBP|-|Food|-|Lunch|a|b\nEND|1\n```\nCopy this.",
    "GBP"
  )
  assert.equal(rows.length, 1)
  assert.equal(rows[0].description, "a b")
})

test("parsePacket explains replies with no transactions", () => {
  assert.throws(() => pc.parsePacket("You help me log spending.", "GBP"), /No transactions could be found/)
  assert.throws(() => pc.parsePacket("CHECK", "GBP"), /couldn't read this clearly/)
})

test("merchantKey keeps the two words that name the place", () => {
  assert.equal(pc.merchantKey("Coffee @ Pret Waterloo"), "pret waterloo")
  assert.equal(pc.merchantKey("PRET A MANGER #123"), "pret manger")
  assert.equal(pc.merchantKey("Tesco Store Ltd"), "tesco")
  assert.equal(pc.merchantKey("12345"), "")
})

test("a rule needs two confirmations that mostly agree", () => {
  const L = pc.emptyLearning()
  pc.learnOne(L, { note: "Uber", category: "Transport", subcategory: "Taxi" })
  assert.equal(pc.findRule(L, "Uber home"), null, "one confirmation is not a rule")
  pc.learnOne(L, { note: "Uber", category: "Transport", subcategory: "Taxi", account: "Card" })
  const rule = pc.findRule(L, "Uber")
  assert.equal(rule.strong, true)
  assert.equal(rule.category, "Transport")
  assert.equal(rule.subcategory, "Taxi")
  pc.learnOne(L, { note: "Uber", category: "Food" })
  assert.equal(pc.findRule(L, "Uber"), null, "2 of 3 (67%) is below the 80% agreement needed")
})

test("ignored rules are not used", () => {
  const L = pc.emptyLearning()
  for (let i = 0; i < 3; i++) pc.learnOne(L, { note: "Supermart", category: "Groceries" })
  L.ignored.push("supermart")
  assert.equal(pc.findRule(L, "Supermart"), null)
  assert.equal(pc.allRules(L).length, 0)
})

test("applyRules fills gaps but keeps what the AI said", () => {
  const L = pc.emptyLearning()
  for (let i = 0; i < 3; i++)
    pc.learnOne(L, { note: "Uber", category: "Transport", subcategory: "Taxi", account: "Card" })
  const [blank, explicit] = pc.applyRules(L, [
    { note: "Uber", category: "", subcategory: "", account: "" },
    { note: "Uber", category: "Travel", subcategory: "", account: "Cash" }
  ])
  assert.equal(blank.category, "Transport")
  assert.equal(blank.account, "Card")
  assert.match(blank.why, /category filled from rule/)
  assert.equal(explicit.category, "Travel", "an explicit category is kept")
  assert.deepEqual(explicit.suggest, { category: "Transport", subcategory: "Taxi" })
  assert.equal(explicit.account, "Cash")
})

test("only rules for words in the transcript go into the prompt", () => {
  const S = example()
  const L = pc.emptyLearning()
  for (let i = 0; i < 2; i++) pc.learnOne(L, { note: "Uber", category: "Transport", subcategory: "Taxi" })
  for (let i = 0; i < 2; i++) pc.learnOne(L, { note: "Supermart", category: "Groceries" })
  const prompt = pc.voicePrompt(S, L, "uber home 12 pounds", "2026-12-21")
  assert.match(prompt, /- uber = Transport \/ Taxi/)
  assert.doesNotMatch(prompt, /supermart/)
  assert.match(prompt, /Today is 2026-12-21/)
  assert.match(prompt, /Transcript:\nuber home 12 pounds$/)
  for (const a of pc.accountNames(S)) assert.ok(prompt.includes(a), "lists account " + a)
})

test("the photo prompt explains several pictures", () => {
  const prompt = pc.receiptPrompt(example(), pc.emptyLearning(), "TESCO\nTOTAL 12.40", "2026-12-21")
  assert.match(prompt, /---NEXT RECEIPT---/)
  assert.match(prompt, /return only CHECK/)
  assert.match(prompt, /KDV means Turkey and TRY/, "currency comes from the receipt, not only the default")
  assert.match(prompt, /Use the default currency GBP only when nothing points elsewhere/)
  assert.match(prompt, /Write the note in English/)
  assert.match(prompt, /Picture text:\nTESCO\nTOTAL 12.40$/)
})

test("the copy-paste prompt starts with its marker", () => {
  const prompt = pc.chatPrompt(example(), pc.emptyLearning())
  assert.ok(prompt.startsWith(pc.PROMPT_MARK))
  assert.match(prompt, /END\|<number of lines>/)
})

test("tsv writes Money Manager's import columns", () => {
  const out = pc.tsv(
    [
      {
        date: "2026-12-20",
        type: "Expense",
        amount: "3.4",
        currency: "GBP",
        account: "Card",
        category: "Food",
        subcategory: "Coffee",
        note: "Coffee\t@ Bean Bar",
        tag: "",
        description: ""
      }
    ],
    "GBP"
  )
  assert.equal(
    out,
    "Date\tAccount\tCategory\tSubcategory\tNote\tAmount\tIncome/Expense\tTag\tDescription\n" +
      "12/20/2026\tCard\tFood\tCoffee\tCoffee @ Bean Bar\t3.40\tExpense\t\t\n"
  )
})

test("tsv adds currency columns for foreign amounts and checks values", () => {
  const row = {
    date: "2026-12-19",
    type: "Expense",
    amount: "10",
    currency: "EUR",
    gbp: "8.60",
    account: "Cash",
    category: "Food",
    subcategory: "",
    note: "Lunch",
    tag: "",
    description: ""
  }
  const lines = pc.tsv([row], "GBP").trim().split("\n")
  assert.ok(lines[0].endsWith("\tAmountSub\tCurrency"))
  assert.ok(lines[1].endsWith("\t8.60\tExpense\t\t\t10\tEUR"))
  assert.throws(() => pc.tsv([{ ...row, gbp: "" }], "GBP"), /Missing GBP amount/)
  assert.throws(() => pc.tsv([{ ...row, currency: "GBP", type: "Unknown" }], "GBP"), /Select Income or Expense/)
})

test("refreshing from a backup keeps names added by hand", () => {
  const x = {
    base: "GBP",
    currencies: ["GBP"],
    accounts: [{ name: "Cash", group: "Cash" }],
    tree: { Expense: [{ name: "Food", subs: [{ name: "Coffee" }] }], Income: [] }
  }
  const first = pc.settingsFromBackup(x)
  first.accounts.push({ name: "Monzo", group: "Card", verified: false })
  first.cats.Expense[0].subs.push({ name: "Snacks", verified: false })
  const again = pc.settingsFromBackup(
    {
      ...x,
      accounts: [
        { name: "Cash", group: "Cash" },
        { name: "Bank", group: "Accounts" }
      ]
    },
    first
  )
  assert.deepEqual(
    again.accounts.map(a => a.name),
    ["Cash", "Bank", "Monzo"]
  )
  assert.deepEqual(
    again.cats.Expense[0].subs.map(s => s.name),
    ["Coffee", "Snacks"]
  )
  const diff = pc.diffSettings(first, again)
  assert.deepEqual(diff.added, ["Account: Bank"])
  assert.deepEqual(diff.removed, [])
})

test("note examples prefer short 'thing @ place' notes", () => {
  const ex = pc.pickNoteExamples(["Coffee @ Pret", "Coffee @ Pret", "Tesco", "Order 123456", "Tesco"], 3)
  assert.deepEqual(ex, ["Coffee @ Pret", "Tesco"])
})
