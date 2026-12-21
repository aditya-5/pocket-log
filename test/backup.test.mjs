// extractBackup against a tiny made-up Money Manager database (Node's built-in SQLite).
import test from "node:test"
import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { loadFile } from "./helpers.mjs"

const { extractBackup } = loadFile("backup.js", ["extractBackup"])

// The same exec() shape sql.js gives the real code: [{ columns, values }], or [] when empty.
function sqlJsLike(db) {
  return {
    exec(sql) {
      const st = db.prepare(sql)
      const rows = st.all()
      if (!rows.length) return []
      const columns = st.columns().map(c => c.name)
      return [{ columns, values: rows.map(r => columns.map(c => r[c])) }]
    }
  }
}

function fakeBackup() {
  const db = new DatabaseSync(":memory:")
  db.exec(`
    create table ZCURRENCY (ZISO text, ZISMAINCURRENCY int, ZISDEL int);
    create table ZASSETGROUP (ZUID text, ZASSETGROUPNAME text);
    create table ZASSET (ZUID text, ZNICNAME text, ZGROUPUID text, ZISDEL int, ZORDER int);
    create table ZCATEGORY (ZUID text, ZNAME text, ZPUID text, ZDOTYPE int, ZISDEL int, ZORDER int);
    create table ZINOUTCOME (ZCONTENT text, ZCATEGORYUID text, ZASSETUID text, ZDO_TYPE text, ZISDEL int, ZDATE real);
    insert into ZCURRENCY values ('EUR',0,0),('GBP',1,0),('USD',0,1);
    insert into ZASSETGROUP values ('g1','Cash'),('g2','Card');
    insert into ZASSET values ('a1','Wallet','g1',0,1),('a2','Credit Card','g2',0,2),('a3','Old Card','g2',1,3);
    insert into ZCATEGORY values
      ('c1','Food','0',1,0,1),('c1a','Coffee','c1',1,0,1),('c1b','Lunch','c1',1,0,2),
      ('c2','Health','0',1,0,2),('c3','Gone','0',1,1,3),('c4','Salary','0',0,0,4);
    insert into ZINOUTCOME values
      ('Coffee @ Pret','c1a','a2','1',0,3),('Coffee @ Pret','c1a','a2','1',0,2),
      ('Pay','c4','a1','0',0,1),('Deleted','c1b','a1','1',1,4);
  `)
  return sqlJsLike(db)
}

test("extractBackup finds accounts, categories and usage, unused ones included", () => {
  const x = extractBackup(fakeBackup())
  assert.equal(x.base, "GBP")
  assert.deepEqual(x.currencies, ["EUR", "GBP"])
  assert.deepEqual(x.accounts, [
    { name: "Wallet", group: "Cash" },
    { name: "Credit Card", group: "Card" }
  ])
  assert.deepEqual(x.tree.Expense, [
    { name: "Food", subs: [{ name: "Coffee" }, { name: "Lunch" }] },
    { name: "Health", subs: [] }
  ])
  assert.deepEqual(x.tree.Income, [{ name: "Salary", subs: [] }])
  assert.equal(x.used["Expense|Food|Coffee"], 2)
  assert.equal(x.used["Expense|Food"], 2)
  assert.equal(x.used["Expense|Health"], 0, "never-used categories are still listed")
  assert.equal(x.used["Expense|Food|Lunch"], 0, "deleted entries don't count")
  assert.deepEqual(x.history[0], {
    note: "Coffee @ Pret",
    type: "Expense",
    category: "Food",
    subcategory: "Coffee",
    account: "Credit Card"
  })
  assert.equal(x.history.length, 3)
})

test("extractBackup rejects files that aren't Money Manager backups", () => {
  const db = new DatabaseSync(":memory:")
  db.exec("create table notes (x text)")
  assert.match(extractBackup(sqlJsLike(db)).error, /doesn't look like a Money Manager backup/)
})
