// Loads both screens (tools/preview.mjs) in headless Chrome and checks they start
// without errors. Skipped when Chrome isn't installed; set CHROME to its path.
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { pages } from "../tools/preview.mjs"

const chrome = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].find(p => p && fs.existsSync(p))

// Runs the page, waits, then writes what it finds into the DOM for --dump-dom.
function inspect(html, js) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pocket-log-"))
  const file = path.join(dir, "page.html")
  const probe = `<script>setTimeout(()=>{const o=document.createElement("pre");o.id="__probe";o.textContent=JSON.stringify((()=>{${js}})());document.body.appendChild(o)},1500)</script>`
  fs.writeFileSync(file, html.replace("</body>", probe + "</body>"))
  try {
    const dom = execFileSync(
      chrome,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--user-data-dir=" + path.join(dir, "profile"),
        "--window-size=430,932",
        "--virtual-time-budget=4000",
        "--dump-dom",
        "file:///" + file.replace(/\\/g, "/")
      ],
      { stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }
    ).toString()
    const m = dom.match(/<pre id="__probe">([\s\S]*?)<\/pre>/)
    assert.ok(m, "page did not finish loading")
    return JSON.parse(
      m[1]
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
    )
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

const p = pages()

test("Home starts without errors", { skip: !chrome && "Chrome not found" }, () => {
  const r = inspect(
    p["settings.html"],
    `return { err: window.__err || null, home: !document.getElementById("settings").hidden,
    waiting: !!document.querySelector("#draftsBox .homeWaitHd"), run: document.getElementById("runShortcut").textContent }`
  )
  assert.deepEqual(r, { err: null, home: true, waiting: true, run: "Get the Pocket Log shortcut" })
})

test(
  "the review screen starts without errors and lists the example entries",
  { skip: !chrome && "Chrome not found" },
  () => {
    const r = inspect(
      p["review.html"],
      `return { err: window.__err || null, days: document.querySelectorAll("#items h2.day").length,
    share: document.getElementById("export").textContent }`
    )
    assert.equal(r.err, null)
    assert.equal(r.days, 2)
    assert.equal(r.share, "Share to Money Manager")
  }
)
