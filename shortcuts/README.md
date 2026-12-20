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

## Receipt Test (9 actions)

1. **Receive** Images and Screenshots from the Share Sheet; if there's no input, **Select Photos**
2. **Extract Text from Image**: *Shortcut Input*
3. **Text**: `PROMPT:receipt`, then a new line, then *Text from Image*
4. Steps 5 to 9 from Spend Test, unchanged

## Sharing

Once a shortcut works, share it as an iCloud link (long-press → Share → Copy iCloud Link). That link goes on the install page; other people can add it without signing. Compiled `.shortcut` files are not committed.
