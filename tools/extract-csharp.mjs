// Copies one commit of the C# repo (../MapWalk) into tools/.csharp/<folder>, read only: `git archive` reads the
// commit straight from the C# repo's history, so Chris's checkout (whatever branch it is on) and his uncommitted
// work are never touched.
// Usage: node tools/extract-csharp.mjs <git ref> <folder> [paths...]   (paths default to src/MapWalk.Core and assets)
//   node tools/extract-csharp.mjs proto/models proto-models
//   node tools/extract-csharp.mjs main main tests/MapWalk.Rendering.Tests/Approved
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";

const [ref, folder, ...paths] = process.argv.slice(2);
if (!ref || !folder) throw new Error("usage: node tools/extract-csharp.mjs <git ref> <folder> [paths...]");
const target = `tools/.csharp/${folder}`;
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
const what = paths.length > 0 ? paths : ["src/MapWalk.Core", "assets"];
const archive = execFileSync("git", ["-C", "../MapWalk", "archive", "--format=tar", ref, ...what], { maxBuffer: 1 << 28 });
execFileSync("tar", ["-x", "-C", target], { input: archive });
console.log(`C# ${ref} (${execFileSync("git", ["-C", "../MapWalk", "rev-parse", "--short", ref]).toString().trim()}) -> ${target}`);
