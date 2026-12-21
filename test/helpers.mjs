// Shared bits for the tests.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
export const example = () => JSON.parse(fs.readFileSync(path.join(root, "examples", "settings.example.json"), "utf8"))

// Evaluate one plain source file and return the named top-level functions.
export function loadFile(file, names) {
  const code = fs.readFileSync(path.join(root, "src", file), "utf8")
  return new Function(code + "\nreturn {" + names.join(",") + "}")()
}
