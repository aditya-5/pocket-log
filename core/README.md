# Pocket Core

The Scriptable script: settings, learned rules, prompt building and the review screen. One file: [`pocket-core.js`](pocket-core.js).

## Install (testing)

1. In Safari, open the raw file: https://raw.githubusercontent.com/aditya-5/pocket-log/main/core/pocket-core.js
2. Select All → Copy → Scriptable → **+** → paste → name it **Pocket Core**
3. Run it once in Scriptable: **Choose backup file** → pick your `.mmbak` → check the list → **Looks right**

To get the backup into Files: in Money Manager, Settings → Backup → export the backup to your email, open the email, tap the attachment → Save to Files.

## What it does

| Called with | Result |
|---|---|
| `PROMPT:voice` + transcript (from a shortcut, silently) | Returns the AI prompt with your accounts, categories, note style and matching rules |
| `PROMPT:receipt` + receipt text | Same, for one receipt |
| `PL1|<id>|<batch>` (opened from a shortcut) | Opens the review screen. The old `LV6|` format also works |
| Nothing (opened by hand) | Menu: Settings · Paste batch from ChatGPT / Muse · Resume a review |

## Your data

Everything stays in Scriptable's `Pocket Core` folder on your phone:
`settings.json` (accounts, categories, base currency, note style), `learning.json` (tallies behind your rules), `Drafts/`, `Exports/`.
Updates replace only the script; these files are kept. The previous script is saved as `previous-version.js`.

The backup is read on the phone with [sql.js](https://github.com/sql-js/sql.js) (loaded from jsDelivr). It is never uploaded.

## Learning

- At setup, past entries are counted per merchant (`Pret Waterloo` → `pret waterloo`, falling back to `pret`).
- A **working rule** needs 2+ matching entries that agree 80%+ of the time. A strong tendency (60%+, 3+ entries) is sent as "usually …, judge from context".
- Each approved review entry counts too, so your corrections teach it.
- Only rules that match what you said go into the prompt. Amounts and dates are never learned.

## Build

The file is assembled from parts; the review screen is ported from LedgerSix with the base currency made configurable.
