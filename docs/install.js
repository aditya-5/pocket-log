// Pocket Log installer. Paste into a new Scriptable script and tap ▶ once.
// It downloads Pocket Core, saves it next to this script, and opens it. You can delete this installer afterwards.
const fm = module.filename.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
const req = new Request("https://aditya-5.github.io/pocket-log/pocket-core.js?t=" + Date.now())
const code = await req.loadString()
if (!code.includes("// Pocket Core")) throw new Error("Download failed. Check your connection and try again.")
fm.writeString(fm.joinPath(fm.documentsDirectory(), "Pocket Core.js"), code)
Safari.open("scriptable:///run?scriptName=Pocket%20Core")
