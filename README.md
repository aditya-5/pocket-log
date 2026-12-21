# Pocket Log

> **TL;DR:** Tell Siri (or any AI chat) what you spent. Pocket Log turns it into Money Manager entries, you check them, and it hands you an import file for Money Manager. iPhone only, free, open source, no server, and **not affiliated with Realbyte**. Expenses and income only for now.
>
> **Install on your iPhone:** <https://aditya-5.github.io/pocket-log/>

**Log expenses and income in Realbyte Money Manager using AI, through Money Manager's own import.**

It doesn't sync automatically: Pocket Log turns what you say into an import file, and you import it into Money Manager in a couple of taps.

Say *"Hey Siri, Pocket Log"*, then *"coffee at Pret 3.40 on Amex, and Tesco 23 quid"*. Pocket Log turns that into proper Money Manager entries with the right account, category, subcategory and note, shows them on a review screen that looks like Money Manager, and hands them over in one tap.

> Status: early, but working day to day. Built in the open by one person. Expect rough edges.

---

## Why this exists

Money Manager is a great ledger, but adding entries is slow: open the app, pick the account, find the category, type the amount, write a note, repeat. So in practice it gets left until the end of the day or the week, when you are trying to remember what that £8.40 was.

Pocket Log is meant for logging *as you go*: one sentence to Siri right after you pay, by voice or in any AI chat, in your own words. You still check everything before it reaches Money Manager, so nothing is guessed silently.

## What it does today

- **Expenses and income only.** Transfers, recurring entries, splits and budgets aren't covered yet.
- **Several transactions in one go.** One sentence can hold a whole afternoon of spending.
- **Uses your real setup.** Accounts, categories and subcategories (unused ones included) come from your own Money Manager backup, read on your phone.
- **Learns from your corrections.** Approve "Pret → Food / Coffee" a couple of times and it becomes a rule. You can see and delete every rule.
- **Writes notes your way.** Give it a few example notes and it copies your style.
- **One shortcut for everything.** Say *"Hey Siri, Pocket Log"* and choose **Speak**, **Scan screen**, **Take photo**, **Choose photos** (several receipts or bank screenshots) or **Bank statement**. Or copy the instructions into any AI chat (ChatGPT, Claude, Gemini…) and paste the reply back.
- **Catch up from a bank statement.** Choose **Bank statement** and pick a PDF or CSV from your bank. Anything already imported arrives excluded, so you only approve what you missed.
- **Home screen widget.** Shows how many entries are waiting for review (and how many came from Apple Pay) and what you've logged for today. Tap it to open Pocket Core. Add it: touch and hold the Scriptable app, pick the small widget, then touch and hold the widget → **Edit Widget** → Script: **Pocket Core**.
- **Apple Pay, hands-free (optional).** Turn on Automation in the Pocket Log shortcut and each Apple Pay tap is saved in the background, so at the end of the day it's all waiting for one review.
- **Duplicate guard.** An entry that matches one already imported, or waiting in another review, is flagged before you share it.
- **Waiting and Shared reviews.** Reviews wait on Home until you share them to Money Manager. Shared ones are kept, locked, in **See all → Shared**, where you can share again or make an editable copy.
- **Stats and updates.** Stats shows what you've logged, and updates install from inside the app without touching your data.

## How it works

```
 "Hey Siri, Pocket Log"
          │
          ▼
 ┌──────────────────┐   your words + your accounts,   ┌───────────┐
 │ Shortcut         │   categories and learned rules  │ ChatGPT   │
 │ (Pocket Log)     │ ──────────────────────────────▶ │ (Apple's  │
 │ dictates, asks   │ ◀────────────────────────────── │ extension)│
 │ Pocket Core for  │   transactions in a fixed       └───────────┘
 │ the prompt       │   text format
 └────────┬─────────┘
          ▼
 ┌──────────────────┐   import file (.tsv)   ┌──────────────────┐
 │ Pocket Core      │ ─────────────────────▶ │ Money Manager    │
 │ (Scriptable)     │   via the share sheet  │ Settings → Backup│
 │ review screen    │                        │ → import         │
 └──────────────────┘                        └──────────────────┘
```

1. **The Shortcut** listens to you (or reads the text off your receipts, screenshots or bank statement on the phone) and asks Pocket Core for a prompt.
2. **Pocket Core** (one script in the free Scriptable app) builds that prompt from your Money Manager accounts and categories, your note style, and only the learned rules that match what you said.
3. **ChatGPT**, through Apple's built-in extension, returns the transactions in a strict one-line-per-entry format.
4. **Pocket Core** opens the review screen. You fix anything wrong, approve, and share the import file to Money Manager.
5. **Money Manager** imports it. What you approved (corrections included) feeds back into the rules for next time.

Using your own AI chat replaces steps 1 and 3: copy the instructions from Pocket Log, chat however you like (text, photos of receipts, anything your AI supports), and paste the reply back.

## Why so many pieces?

Because there's no simple way in:

- **Money Manager has no official AI or automation integration** on iOS: no Shortcuts actions, no API you can write to from the phone.
- **The community MCP server** ([money-manager-mcp](https://github.com/shahlaukik/money-manager-mcp)) talks to Money Manager's **PC Manager** web server. That means the app must be open with PC Manager started, a computer on the same Wi-Fi, and Node.js running. That's great at a desk, but no good when you're standing at a till.
- **What Money Manager *does* offer** is backups (to read your setup from) and file import (to bring entries in). Pocket Log is built on those two, plus Siri Shortcuts, Scriptable and Apple's ChatGPT extension, all of which already live on your iPhone.

No server, no account, nothing to host. If Realbyte ever ships an official integration, most of this can go.

## Install

Everything is on the install page: **<https://aditya-5.github.io/pocket-log/>**. In short:

1. Install **[Scriptable](https://apps.apple.com/app/scriptable/id1405459188)** (free).
2. Copy the installer from the page, paste it into a new Scriptable script, and tap ▶. It adds **Pocket Core** and opens it.
3. Export a Money Manager backup and choose it in Pocket Core. Your accounts and categories are read on the phone.
4. Follow the checklist on Home: get the **Pocket Log** shortcut and say *"Hey Siri, Pocket Log"*. Tap **Always Allow** on the one-off permission prompts. Apple Pay logging and the widget are optional extras in the same list.

### Requirements

- iPhone with Apple Intelligence and the **ChatGPT extension** turned on (Settings → Siri → ChatGPT), in a supported region. A ChatGPT account is optional; without one, Apple's free daily limit applies.
- [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) (free)
- Realbyte Money Manager for iOS

Without Apple Intelligence you can still use the **Use your own AI** route with any AI chat.

## Privacy

- **No server, no analytics, no account.** Pocket Log has nothing to send your data to.
- **Your backup never leaves the phone.** It's read on the device with [sql.js](https://github.com/sql-js/sql.js) to get account and category names. Past transactions are only *counted* to make rules.
- **What goes to ChatGPT:** what you said, your account and category names, and the few learned rules that match it. Nothing else.
- Settings, rules, waiting reviews and stats live in Scriptable's `Pocket Core` folder on your phone.

## Learning, in one paragraph

At setup, past entries are counted per merchant. A **working rule** needs at least 2 matching entries that agree 80% of the time or more. Weaker patterns are sent as "usually…" hints the AI may override. Every approved review counts as well, so corrections teach it. It's plain counting, not AI, and amounts and dates are never learned.

## Updates

Pocket Core checks for a new version when you open Settings and installs it in place. Your settings, rules and waiting reviews are kept, and the previous version is saved as `previous-version.js`.

## Roadmap

Ideas, roughly in order. Nothing is promised.

- [x] Photos: scan the screen, take a photo, or pick several pictures (receipts, bank screenshots). Only the text read on the phone goes to ChatGPT
- [x] Bank statement catch-up, Apple Pay logging, duplicate guard, home screen widget
- [x] One shortcut for everything, and a setup checklist (1.0)
- [ ] Offline fallback with Apple's on-device model when ChatGPT isn't available
- [ ] Transfers between accounts
- [ ] Other languages and currencies by default
- [ ] Android, if a similar path exists

## Contributing

Issues and pull requests are welcome, especially bug reports with steps to reproduce, and ideas from other Money Manager users about how they log. [CONTRIBUTING.md](CONTRIBUTING.md) explains how the code is organised, how to test a change, and how releases work.

**Never commit real financial data**: no Money Manager backups, exports or real account names.

## Repository layout

| Folder | Contents |
|---|---|
| `src/` | Pocket Core's source: the logic, the two screens and the Scriptable glue |
| `tools/` | Build script (joins `src/` into one file) and screen preview |
| `test/` | Automatic tests (`npm test`) |
| `docs/` | The install page, the built `pocket-core.js` and the update feed (GitHub Pages) |
| `shortcuts/` | How the two shortcuts are built |
| `examples/` | Fictional sample settings for testing |

## Not affiliated with Realbyte

**Pocket Log is not affiliated with, endorsed by or connected to Realbyte Inc.** It is an independent open-source project by a Money Manager user. "Money Manager" is their product. ChatGPT is a product of OpenAI, and Siri and Apple Intelligence are Apple's.

## License

[MIT](LICENSE)
