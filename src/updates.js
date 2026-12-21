// In-app updates: compare with docs/version.json on GitHub Pages and, when asked,
// replace this script with the newer one. The old copy is kept as previous-version.js.
let LATEST = null
// On the beta channel (beta.txt in the Pocket Core folder), test builds come from /beta/.
const onBeta = () => fm.fileExists(P("beta.txt"))
function setBeta(on) {
  if (on) fm.writeString(P("beta.txt"), "Pocket Core updates from the beta channel.\n")
  else if (onBeta()) fm.remove(P("beta.txt"))
}
// Newest published version, or null when up to date / offline.
async function latestUpdate() {
  try {
    const r = new Request((onBeta() ? BETA_URL : UPDATE_URL) + "?t=" + Date.now())
    r.timeoutInterval = 10
    const v = await r.loadJSON()
    LATEST = v
    const newer = (a, b) => {
      const x = a.split(".").map(Number),
        y = b.split(".").map(Number)
      for (let i = 0; i < 3; i++) {
        if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0)
      }
      return false
    }
    return v && v.version && v.url && newer(v.version, VERSION) ? v : null
  } catch (e) {
    return undefined
  }
}
async function installUpdate(v) {
  const code = await new Request(v.url + "?t=" + Date.now()).loadString()
  if (!code.includes("// Pocket Core") || !code.includes("==MAIN START=="))
    return { kind: "bad", title: "Update failed", sub: "The download looked wrong. Try again later." }
  const got = (code.match(/const VERSION = "([^"]+)"/) || [])[1]
  if (got !== v.version)
    return {
      kind: "bad",
      title: "Not ready yet",
      sub: "The new version is still publishing. Try again in a few minutes."
    }
  const self = module.filename,
    sfm = self.includes("Mobile Documents") ? FileManager.iCloud() : fm
  fm.writeString(P("previous-version.js"), sfm.readString(self))
  sfm.writeString(self, code)
  return { title: "Updated to " + v.version, sub: "Close Pocket Core and open it again to use it." }
}
