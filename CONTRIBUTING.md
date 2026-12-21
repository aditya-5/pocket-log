# Contributing

Thanks for helping. Bug reports with steps to reproduce are the most useful thing, followed by ideas from other Money Manager users about how they log.

## Ground rules

- **Never commit real financial data**: no Money Manager backups (`.mmbak`), exports (`.tsv`), screenshots with real entries, or real account names. The `.gitignore` blocks the common cases; check `git status` before every commit. Use the fictional data in [`examples/`](examples/).
- **Keep it on the phone.** No server, no analytics, no accounts. A feature that needs a server is probably out of scope.
- **No runtime dependencies.** Pocket Core is one script that people paste into Scriptable. The only thing it loads is [sql.js](https://github.com/sql-js/sql.js), and only while reading a backup.

## How the code is organised

Scriptable runs a single file, so the source in [`src/`](src/) is joined into [`docs/pocket-core.js`](docs/pocket-core.js) by `npm run build`. That built file is what the install page and in-app updates download.

| File | What it does |
|---|---|
| `src/header.js` | Version number and links |
| `src/logic.js` | Everything that doesn't need Scriptable: settings from a backup, learning rules, prompts, reading the AI's reply, the import file |
| `src/backup.js` | Reading a `.mmbak` (SQLite) with sql.js |
| `src/review/` | The review screen: page code (`review.js`), markup, styles, export guide |
| `src/settings/` | Home and Settings: page code, markup, styles, the Guide illustration, export guide |
| `src/shared/` | Pieces both screens use: icons, currency list, export-guide carousel and styles, import file naming |
| `src/storage.js` | The JSON files Pocket Core keeps on the phone |
| `src/updates.js` | Checking for and installing updates |
| `src/main.js` | Entry point and screen flow |

The two screens are web pages shown in Scriptable's web view. Their page code (`runUI`, `settingsUI`) is turned into text and sent into the page, so it can only use what's inside the function and the page. The screens talk to the script through `window.req` (page to script) and `window.reply` (script to page).

The build has a few small conventions, documented at the top of [`tools/build.mjs`](tools/build.mjs): `include("file.html")` in JavaScript, `{{include file}}` and `{{icon name}}` in markup, and line breaks next to tags in `.html` files are removed when building.

How Pocket Core is started:

| Called with | Result |
|---|---|
| `PROMPT:voice` + what you said (from the Siri shortcut, in the background) | Returns the AI prompt with your accounts, categories, note style and matching rules |
| `PROMPT:receipt` + text read off pictures (from the photo shortcut) | Same, for receipts and bank screenshots |
| `PL1|<id>|<reply>` (opened from a shortcut) | Opens the review screen (the older `LV6|` format also works) |
| Nothing (opened by hand) | Home |

## Working on it

You need [Node.js](https://nodejs.org) 22.13 or newer. There's nothing to install.

```sh
npm test          # logic, backup reading, the built script, and both screens (needs Chrome for the last)
npm run preview   # writes preview/settings.html and preview/review.html with example data
npm run build     # writes docs/pocket-core.js
```

Open the preview pages in a browser at phone width to check a change. To try it on an iPhone, paste the built `docs/pocket-core.js` into a Scriptable script named **Pocket Core**.

Formatting uses Prettier (`npm run format`, downloaded on first use).

## Releasing

1. Bump `VERSION` in `src/header.js` and `version` in `docs/version.json`, and add a line at the top of `changes` there.
2. `npm run build`, then `npm test`.
3. Commit and push. GitHub Pages serves the new version within about 10 minutes, and Pocket Core offers it in Settings.

The first line of `docs/pocket-core.js`, the `==MAIN START==` line in `src/main.js`, and `const VERSION = "…"` must stay: installed copies check for all three before accepting an update. The build and the tests fail if any is missing.

The shortcuts are built separately; see [`shortcuts/README.md`](shortcuts/README.md).
