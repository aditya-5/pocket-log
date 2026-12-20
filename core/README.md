# Pocket Core

The Scriptable script: settings, learned rules, prompt building and the review screen. One file: [`pocket-core.js`](pocket-core.js).

## Install

Easiest: follow <https://aditya-5.github.io/pocket-log/> on your iPhone. It gives you a short installer ([`docs/install.js`](../docs/install.js)) to paste into a new Scriptable script. Run it once and it downloads this file as **Pocket Core** and opens it.

By hand: open the raw file in Safari, Select All → Copy → Scriptable → **+** → paste → name it **Pocket Core**.

First run: **Choose backup file** → pick your `.mmbak`. To get the backup into Files: Money Manager → Settings → Backup → export it to your email, open the email, tap the attachment → Save to Files.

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
