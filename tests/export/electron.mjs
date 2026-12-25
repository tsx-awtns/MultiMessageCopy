// Nexus Realm
// File: tests/export/electron.mjs
// Purpose: Starts the hidden page rendering in a real Electron on a GitHub runner. It is never started on a private computer.

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { bundleNative, bundlePlugin } from "../load.mjs";
import { folderOf } from "./version.mjs";

if (!process.env.GITHUB_ACTIONS) throw new Error("This test only runs on GitHub Actions.");
const OLD_ENTRY = "export * as runner from \"./src/export/runner\"; export * as platform from \"./src/platform\"; export { default as settings } from \"./src/settings\";";
const main = join(dirname(fileURLToPath(import.meta.url)), "electronMain.mjs");
const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
const measured = { new: [], old: [] };
let failed = false;
for (const [round, version] of ["new", "old", "new", "old", "new", "old", "new"].entries()) {
    const folder = mkdtempSync(join(tmpdir(), "mmc-electron-"));
    const files = {
        version, folder, checks: round === 0,
        plugin: await bundlePlugin({ folder: folderOf(version), ...version === "old" ? { entry: OLD_ENTRY } : {} }),
        native: await bundleNative({ folder: folderOf(version), realElectron: true })
    };
    const { status, stdout, stderr } = spawnSync(process.env.MMC_ELECTRON, ["--force-device-scale-factor=1", main], { encoding: "utf8", timeout: 300_000, env: { ...process.env, MMC_FILES: JSON.stringify(files) } });
    const text = stdout.split(/\r?\n/).filter(line => /^(PASS|FAIL|INFO)/.test(line)).join("\n");
    console.log(text);
    const numbers = /^INFO measured (.+)$/m.exec(text);
    if (numbers && round) measured[version].push(JSON.parse(numbers[1]));
    if (status !== 0) {
        failed ||= version === "new";
        console.log(`::${version === "new" ? "error" : "warning"} title=Electron ${version}::${`${text}\n${stderr}`.slice(-3000).replaceAll("\r", "").replaceAll("\n", "%0A")}`);
    } else if (!round) console.log(`::notice title=Electron::${text.replaceAll("\n", "%0A")}`);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
}
const show = key => `${median(measured.old.map(item => item[key]))} → ${median(measured.new.map(item => item[key]))}`;
if (measured.old.length && measured.new.length) console.log(`::notice title=PDF of 1000 messages with 100 pictures, 6.5.1 → 6.6.0, median of 3 runs::${show("ms")} ms, main process ${show("main")} MB more, hidden window ${show("window")} MB`);
process.exit(failed ? 1 : 0);
