# Shortcuts

One shortcut, **Pocket Log**, calls **Pocket Core** (the Scriptable script). It holds no settings: Pocket Core builds the AI prompt from your Money Manager setup and what it has learned.

| Shortcut | What it does | iCloud link |
|---|---|---|
| **Pocket Log** | A menu: Speak, Scan screen, Take photo, Choose photos, Bank statement. Apple Pay taps are saved with no menu (turn on Automation once) | <https://www.icloud.com/shortcuts/a7cb6f10d89448f9b1cd054f4be0b56b> |

Pocket Core's Home links to it (the link can be changed without an app update through `shortcut` in [`docs/version.json`](../docs/version.json)). Older versions of Pocket Core read `photo` and `applepay` too; they point at the same link.

Before 1.0 there were three shortcuts (Pocket Log for voice, Receipt Log, Apple Pay Log). The builder can still make them separately (`voice`, `receipt`, `applepay`); `all` makes the single shortcut. The sections below describe each part, and the single shortcut runs the same steps behind its menu.

## Building them

[`build_shortcut.py`](build_shortcut.py) writes a shortcut as an unsigned file, named **Pocket Log Test**, **Spend Test** or **Receipt Test** so a test copy can sit next to the real one (Siri needs names that don't start with another shortcut's name). Its header explains signing. After testing on the phone, rename it and share a new iCloud link.

The steps below are what the builder produces, so you can also make them by hand in the Shortcuts app.

## Pocket Log (Spend Test), 9 actions

1. **Dismiss Siri**
2. **Wait** 2 seconds
3. **Dictate Text**: Stop Listening **On Tap**
4. **Text**: `PROMPT:voice`, then a new line, then the *Dictated Text* variable
5. **Run Script** (Scriptable): Script **Pocket Core**, Texts = *Text*. Tap ▸ and set **Run In App OFF**, **Show When Run OFF**
6. **Use Model** (ChatGPT or Private Cloud Compute): prompt = *Script Result*, output Text
7. **Format Date**: Current Date, Custom format `yyyyMMddHHmmssSSS`
8. **Text**: `PL1|` *Formatted Date* `|` *Response*  (no spaces)
9. **URL Encode** *Text*, then **Open URLs**: `scriptable:///run?scriptName=Pocket%20Core&data=` followed by *URL Encoded Text*

If step 5 returns `SETUP`, open Pocket Core in Scriptable once and import your backup.

## Receipt Log (Receipt Test)

1. **Dismiss Siri** (a screenshot can't be taken while Siri's panel is showing)
2. **Choose from Menu** "Add pictures": **Scan screen** (closes Siri again, waits 2 s, then takes a screenshot of whatever is on screen), **Take photo**, **Choose from Photos** (several at once), **Bank statement**, Cancel
3. If nothing was picked, stop
4. **Repeat with Each** picture: **Extract Text from Image**, trim it, and join the pictures with a `---NEXT RECEIPT---` line. An unreadable picture becomes `[Unreadable picture]`
5. **Text**: `PROMPT:receipt`, then a new line, then the joined text
6. Steps 5 to 9 from Pocket Log, unchanged

**Bank statement** picks one or more PDF or CSV statements from Files, pulls their text with **Get Text from PDF** (joined with `---NEXT FILE---`), sends `PROMPT:statement` plus the text to Pocket Core and asks ChatGPT. Because a statement reply is long, Pocket Core saves it in the background (`SAVE|id|reply`) and then opens with just the id (`OPEN|id`). Rows you've already imported arrive excluded and marked **Logged**; rows waiting in another review are marked **Duplicate?**. Only what you missed is left to approve.

Only the text read on your iPhone goes to ChatGPT, never the pictures or files. One run can mix receipts and bank-app screenshots: each receipt is one transaction, each bank screenshot can be several, and a purchase that shows up twice is listed once.

## Apple Pay (inside Pocket Log)

Runs by itself on every Apple Pay tap. The Wallet trigger ("When any card is tapped") is saved inside the shortcut, so it can be shared as a link, but **iOS adds it switched off**: open the shortcut and turn on **Automation** at the top, once.

1. **Format Date**: current date as `yyyyMMddHHmmssSSS` (the payment's ID)
2. **Text**: `APPLEPAY`, the ID, then the trigger's **Amount**, **Merchant** and **Card or Pass**, one per line
3. **Run Script** (Pocket Core, in the background): saves the payment to an "Apple Pay" draft straight away, filled from your rules, and returns the AI prompt. It returns `SKIP` if Pocket Core isn't set up or Apple Pay logging is off in Settings, and the shortcut stops
4. **Use Model** (ChatGPT): picks the category and writes the note
5. **Run Script** again with `APPLEPAY-AI|<ID>|<answer>`: adds that to the saved payment. Amount, currency and date always stay as paid

If ChatGPT isn't available (no signal, daily limit), the shortcut stops at step 4 and the payment is still in the draft. Only Apple Pay taps are seen, on cards whose bank sends transactions to Wallet. After you approve a payment, Pocket Core remembers which account that card belongs to.

## First run: allow the permissions

Turn on ChatGPT first: **Settings → Apple Intelligence & Siri → ChatGPT** (on newer iOS, **Settings → Siri → ChatGPT**). You don't need a ChatGPT account.

The first time the shortcut runs, iOS asks a few one-off questions. Tap **Always Allow** (or **Allow**) on each:

1. **Run Pocket Core**: lets the shortcut use Scriptable in the background
2. **Share text with ChatGPT**: sends what you said to ChatGPT
3. **Open Scriptable**: opens the review screen

### ChatGPT allowance and signing in

- The shortcut uses Apple's built-in ChatGPT, the same allowance as Siri and Writing Tools. No API key, no cost from Pocket Log.
- Without an account, the free daily limit on the advanced model applies (Apple doesn't publish the number). Signing in with ChatGPT Plus gives your plan's limits.
- Not signed in: Apple says OpenAI may not store requests or train on them, and your IP is hidden. Signed in: your ChatGPT account settings apply and requests can be saved to your history. See [Apple: ChatGPT extension & privacy](https://www.apple.com/legal/privacy/data/en/chatgpt-extension/).

## Sharing

Once a shortcut works, share it as an iCloud link (long-press → Share → Copy iCloud Link). That link goes on the install page; other people can add it without signing. Compiled `.shortcut` files are not committed.
