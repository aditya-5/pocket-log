# Shortcuts

Two small shortcuts call **Pocket Core** (the Scriptable script). They hold no settings: Pocket Core builds the AI prompt from your Money Manager setup and what it has learned.

While testing next to an older setup, use the test names below. Siri needs names that don't start with another shortcut's name.

| Test name | Final name | What it does |
|---|---|---|
| **Spend Test** | Pocket Log | Voice: say what you spent |
| **Receipt Test** | Receipt Log | Photo or screenshot of a receipt |

## Spend Test (9 actions)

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

## Receipt Test

1. **Choose from Menu** "Add pictures": **Scan screen** (waits 2 s, then takes a screenshot of whatever is on screen), **Take photo**, **Choose from Photos** (several at once), Cancel
2. If nothing was picked, stop
3. **Repeat with Each** picture: **Extract Text from Image**, trim it, and join the pictures with a `---NEXT RECEIPT---` line. An unreadable picture becomes `[Unreadable picture]`
4. **Text**: `PROMPT:receipt`, then a new line, then the joined text
5. Steps 5 to 9 from Spend Test, unchanged

Only the text read on your iPhone goes to ChatGPT, never the pictures. One run can mix receipts and bank-app screenshots: each receipt is one transaction, each bank screenshot can be several, and a purchase that shows up twice is listed once.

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
