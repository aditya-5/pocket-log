// Loads the parts of Pocket Core that don't need Scriptable, so tests and the
// preview can run them in Node. Scriptable-only code (main.js, backup reading)
// is left out.
import { parts } from "./build.mjs"

const NAMES = [
  "VERSION",
  "REVIEW_HTML",
  "SETTINGS_HTML",
  "runUI",
  "settingsUI",
  "tsv",
  "parsePacket",
  "applyRules",
  "emptyLearning",
  "learnOne",
  "allRules",
  "findRule",
  "rulesForText",
  "merchantKey",
  "pickNoteExamples",
  "settingsFromBackup",
  "diffSettings",
  "catMap",
  "accountNames",
  "symbolFor",
  "voicePrompt",
  "receiptPrompt",
  "chatPrompt",
  "extractBackup",
  "PROMPT_MARK",
  "walletAmount",
  "cleanMerchant",
  "cardAccount",
  "applePayFacts",
  "applePayRow",
  "applePayPrompt",
  "mergeApplePay"
]

export function load() {
  const p = parts()
  const code = [p["header.js"], p["logic.js"], p["backup.js"], p["review/review.js"], p["settings/settings.js"]].join(
    "\n"
  )
  return new Function(code + "\nreturn {" + NAMES.join(",") + "}")()
}
