# Pocket Log

Voice and receipt logging for **Realbyte Money Manager** on iPhone.

Say *"Coffee at Pret, 4.50 on Amex, and Tesco 23 quid"*, check the result on a review screen styled like Money Manager, and send it all to Money Manager in one go.

> **Status: early development.** Nothing is ready to install yet. This repo is being built in the open.

## How it works

```
Siri → Pocket Log (you speak) ─┐
                               ├→ ChatGPT reads it → Pocket Core review screen → Money Manager
Receipt Log (photo/screenshot) ┘
```

| Part | What it is |
|---|---|
| **Pocket Log** | Shortcut: dictate your spending |
| **Receipt Log** | Shortcut: photo, screenshot or saved image of a receipt |
| **Pocket Core** | One script in the free [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) app: your settings, what it has learned, and the review screen |
| **Money Manager** | Stays your real ledger. Pocket Log only prepares an import file; you import it yourself. |

## Principles

- **Your data stays on your phone.** No server, no account, no analytics inside the app.
- **Money Manager is the source of truth.** Accounts and categories are read from your own Money Manager backup, on your device.
- **You approve everything.** Nothing reaches Money Manager without your review.
- **Learns from your corrections**, using simple rules you can see and delete. Amounts and dates are never learned.

## Requirements (planned)

- iPhone with Apple Intelligence and the ChatGPT extension enabled, in a supported region
- [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) (free)
- Realbyte Money Manager for iOS

## Repository layout

| Folder | Contents |
|---|---|
| `core/` | Pocket Core (Scriptable JavaScript) |
| `shortcuts/` | Shortcut sources and build notes |
| `docs/` | Install page, served by GitHub Pages |
| `examples/` | Fictional sample settings for testing |

## Privacy note for contributors

Never commit a Money Manager backup (`.mmbak`), an export (`.tsv`), or real account names. The `.gitignore` blocks the common cases; check `git status` before every commit.

## Not affiliated

Pocket Log is an independent open-source project. It is not made by or affiliated with Realbyte Inc. "Money Manager" is their product.

## License

[MIT](LICENSE)
