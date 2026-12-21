// Pocket Log BETA installer. Paste into a new Scriptable script and tap ▶ once.
// It puts Pocket Core on the beta channel: it downloads the newest test build, replaces
// Pocket Core with it, and from then on Settings → Version offers test builds.
// Your settings, rules and waiting reviews are kept. Delete this installer afterwards.
// To go back to public updates: tap the version number in Pocket Core's Settings five times.
const code = await new Request("https://aditya-5.github.io/pocket-log/beta/pocket-core.js?t=" + Date.now()).loadString()
if (!code.includes("// Pocket Core") || !code.includes("==MAIN START==")) throw new Error("Download failed. Check your connection and try again.")
const sfm = module.filename.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
sfm.writeString(sfm.joinPath(sfm.documentsDirectory(), "Pocket Core.js"), code)
const lfm = FileManager.local(),
  dir = lfm.joinPath(lfm.documentsDirectory(), "Pocket Core")
if (!lfm.fileExists(dir)) lfm.createDirectory(dir, true)
lfm.writeString(lfm.joinPath(dir, "beta.txt"), "Pocket Core updates from the beta channel.\n")
Safari.open("scriptable:///run?scriptName=Pocket%20Core")
