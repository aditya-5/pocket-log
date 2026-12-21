// Builds the single Pocket Core script that users paste into Scriptable.
//
//   node tools/build.mjs          writes docs/pocket-core.js
//   node tools/build.mjs out.js   writes somewhere else
//
// Scriptable runs one file, so the source in src/ is joined here. Three small
// conventions make that possible:
//
//   include("review/review.html")   in a .js file becomes that file's text,
//                                    as a JavaScript string.
//   {{include shared/x.css}}         in an .html or .css file is replaced by
//                                    that file's text.
//   // {{include shared/x.js}}       on its own line in a .js file is replaced
//                                    by that file's code (used to share helpers
//                                    between the two screens' page code).
//   {{icon name}}                    in an .html file becomes that Lucide icon
//                                    from src/shared/icons.mjs. Options:
//                                    size=18 (width and height), sw=1.6
//                                    (stroke width), and any other attribute,
//                                    e.g. stroke=#fff class="a b".
//
// In .html files, line breaks and indentation next to a tag (or a {{...}}) are
// removed, so
// markup can be laid out readably without adding spaces to the page.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { ICONS } from "../src/shared/icons.mjs"

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const read = f => fs.readFileSync(path.join(root, "src", f), "utf8")

// Order matters: later files use functions and constants from earlier ones.
export const ORDER = [
  "logic.js",
  "backup.js",
  "review/review.js",
  "settings/settings.js",
  "storage.js",
  "updates.js",
  "main.js"
]

export function icon(spec) {
  const [name, ...rest] = spec.trim().split(/\s+/)
  const body = ICONS[name]
  if (!body) throw new Error("Unknown icon: " + name)
  const a = {
    width: "24",
    height: "24",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round"
  }
  for (const [, k, v] of rest.join(" ").matchAll(/([\w-]+)=("[^"]*"|\S+)/g)) {
    const val = v.replace(/^"|"$/g, "")
    if (k === "size") a.width = a.height = val
    else if (k === "sw") a["stroke-width"] = val
    else a[k] = val
  }
  const attrs = Object.entries(a).map(([k, v]) => `${k}="${v}"`)
  return "<svg " + attrs.join(" ") + ">" + body + "</svg>"
}

// Text of a markup or style file, with includes and icons filled in.
export function expand(file, seen = []) {
  if (seen.includes(file)) throw new Error("Include loop: " + [...seen, file].join(" -> "))
  let text = read(file)
  if (file.endsWith(".html")) text = text.replace(/\s*\n\s*(?=<|\{\{)|(?<=>|\}\})\s*\n\s*/g, "")
  text = text.replace(/\{\{include ([^}]+)\}\}/g, (_, f) => expand(f.trim(), [...seen, file]))
  text = text.replace(/\{\{icon ([^}]+)\}\}/g, (_, spec) => icon(spec))
  return text
}

const asTemplate = s => "`" + s.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${") + "`"

// A source .js file with its includes filled in.
export function code(file) {
  return read(file)
    .replace(/^[ \t]*\/\/ \{\{include ([^}]+)\}\}[ \t]*$/gm, (_, f) => read(f.trim()).replace(/\n$/, ""))
    .replace(/\binclude\("([^"]+)"\)/g, (_, f) => asTemplate(expand(f)))
}

// Every source file, ready to join.
export function parts() {
  const out = { "header.js": read("header.js") }
  for (const f of ORDER) out[f] = code(f)
  return out
}

// Installed copies check for these before accepting an update (see updates.js),
// so a build without them would leave everyone stuck on their current version.
const REQUIRED = ["// Pocket Core", "==MAIN START==", /const VERSION = "\d+\.\d+\.\d+"/]

export function build() {
  const p = parts()
  const out = p["header.js"] + ORDER.map(f => p[f]).join("\n")
  for (const r of REQUIRED)
    if (!(typeof r === "string" ? out.includes(r) : r.test(out))) throw new Error("Build is missing " + r)
  return out
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] || path.join(root, "docs", "pocket-core.js")
  fs.writeFileSync(out, build())
  console.log("wrote", path.relative(process.cwd(), out))
}
