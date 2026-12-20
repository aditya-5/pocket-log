# Siri probe test

**Question:** can Siri start a shortcut that runs a Scriptable script *in the background* (no app switch), share files with the Scriptable app, and get text back?

If yes, Pocket Core can hold all settings and learning, and the shortcuts stay tiny.

The probe only uses its own folder (`Pocket Probe`). It does not touch Money Manager, LedgerSix, or your existing shortcuts.

## 1. Install the script (2 min)

1. On your iPhone, open this link in Safari:
   https://raw.githubusercontent.com/aditya-5/pocket-log/main/core/probe/pocket-probe.js
2. Tap and hold the text → **Select All** → **Copy**.
3. Open **Scriptable** → tap **+** → paste.
4. Tap the title at the top and rename it to exactly **`Pocket Probe`** → **Done**.

## 2. Build the test shortcut (2 min)

In **Shortcuts** → **+** → name it **`Money Probe`**.

Add these 2 actions:

| # | Action | Settings |
|---|---|---|
| 1 | **Run Script** (Scriptable) | Script: `Pocket Probe`. Tap the **▸** arrow: **Run In App: OFF**, **Show When Run: OFF**. In **Texts**, type: `coffee merchant12 4.50` |
| 2 | **Show Result** | Input: **Script Result** |

## 3. Run the tests

Do them in order and note what you see.

| Test | How | Write down |
|---|---|---|
| A | Open Scriptable, tap **Pocket Probe** once | The popup text (this is the baseline) |
| B | In Shortcuts, tap **Money Probe** (phone unlocked) | Did Scriptable open? The result text |
| C | Say **"Hey Siri, Money Probe"** (unlocked, on the Home Screen) | Did any app open? Did Siri show or read the result? |
| D | Lock the phone, say **"Hey Siri, Money Probe"** | Did it run, or ask you to unlock? |
| E | Open another app (e.g. Safari), then **"Hey Siri, Money Probe"** | Did it pull you out of Safari? |

## 4. Optional: the real voice flow (test F)

Duplicate **Money Probe** as **`Money Voice`** and put these actions **before** Run Script:

1. **Dismiss Siri**
2. **Wait** 2 seconds
3. **Dictate Text** (Stop Listening: **On Tap**)

Then set Run Script's **Texts** to the **Dictated Text** variable. Say **"Hey Siri, Money Voice"**, speak a sentence, tap to stop.
Write down: did the result show your sentence?

## 5. What to send back

For each test: **app switched? (yes/no)** plus a screenshot or copy of the result.

The lines that matter most:

- `Ran from:` should say **Siri** or **Shortcuts (background)**, not **App**
- `Local files: OK (app runs seen: 1 …)`: the background run can read what the app wrote. **This is the key one.**
- `iCloud files:` a failure is fine if Scriptable's iCloud sync is off.

## How to read the answers

| Result | Meaning |
|---|---|
| No app switch, `app runs seen` ≥ 1 | ✅ The plan works: Pocket Core can serve settings and prompts silently |
| No app switch, `app runs seen: 0` | ⚠️ Background and app have separate storage → settings must live in iCloud files |
| Scriptable opens every time | ⚠️ Still usable but adds a jump. Fallback: keep prompts in the shortcut and refresh them from Pocket Core |
| Fails when locked (D) | Normal for many shortcuts; we'd note "unlock first" |

Afterwards you can delete **Pocket Probe** and the two test shortcuts.

## Results so far (iPhone, 20 Dec 2026)

| Test | Result |
|---|---|
| A: in app | ✅ `Ran from: App`, local and iCloud files written |
| B/C: from a shortcut | ✅ Ran in the background with **no app switch**. Read the file the app wrote (`app runs seen: 1`) in **both** local and iCloud storage. 9 ms. |
| Siri voice trigger | ❌ "Probe Test" was misheard as "protest" or a song request. **Lesson: shortcut names must be distinct, easy-to-hear words.** Renamed to "Money Probe". |
| C: "Hey Siri" on Home Screen | ✅ Ran by voice, result shown in Siri, no app opened (12 ms) |
| E: "Hey Siri" while in another app | ✅ Ran over the open browser page without leaving it (9 ms) |
| D: phone locked | Not tested yet |

Note: Scriptable reported `Ran from: Siri` even when started from the Shortcuts app, so that line can't tell Siri apart from a tapped shortcut.

---

# Backup probe test

**Question:** can Scriptable read a Money Manager backup **on the iPhone** and list every account, category, subcategory and the base currency, including unused ones?

The backup is read on your phone only and never uploaded. The script downloads the open-source SQLite reader [sql.js](https://github.com/sql-js/sql.js) (MIT) from jsDelivr, so you need internet the first time.

## Steps

1. **Make a backup** in Money Manager and save it to **Files** (e.g. iCloud Drive or On My iPhone).
2. In Safari, open:
   https://raw.githubusercontent.com/aditya-5/pocket-log/main/core/probe/backup-probe.js
   → Select All → Copy → Scriptable → **+** → paste → name it **`Backup Probe`**.
3. Run **Backup Probe** in Scriptable → pick the `.mmbak` file.
4. A report opens. Compare it with Money Manager:
   - Are all your accounts there (and no deleted ones)?
   - All categories and subcategories, with unused ones marked?
   - Correct base currency?
5. Screenshot the report (scroll for all of it) and the time line at the top.

Checked on a PC against a real iOS backup first: the same extraction found every live account and category, ignored deleted ones, and flagged unused ones.

## Result (iPhone, 20 Dec 2026)

✅ **Passed.** Scriptable read a fresh 1.3 MB iOS backup on the phone: base currency, all 11 live accounts (7 deleted ignored), and the full category/subcategory tree, matching Money Manager. Reading took about 0.1 s after the file was picked (3.8 s total, mostly the picker).
