// Nexus Realm
// File: updater.test.mjs
// Purpose: Runs the PowerShell scripts against made-up Vencord, Equicord, Discord, Vesktop and Equibop folders and a local release server.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";

import { root, writeTree, modRequire } from "./load.mjs";

const { zipSync, strToU8 } = modRequire("fflate");
const NEW = /PLUGIN_VERSION = "([^"]+)"/.exec(readFileSync(join(root, "src", "constants.ts"), "utf8"))[1];
const OLD = "6.1.3";
const base = realpathSync.native(mkdtempSync(join(tmpdir(), "mmc updater ")));
let server;
let origin;

function pluginFiles(version) {
    return {
        "index.tsx": `export default "${version}";`, "native.ts": "native", "styles.css": "css", "README.md": "readme", "LICENSE": "license", "NOTICE": "notice",
        "src/constants.ts": `export const PLUGIN_NAME = "MultiMessageCopy";\nexport const PLUGIN_VERSION = "${version}";\n`
    };
}

const zipOf = version => Buffer.from(zipSync(Object.fromEntries(Object.entries(pluginFiles(version)).map(([name, text]) => [`MultiMessageCopy/${name}`, strToU8(text)]))));
const ASSETS = ["MultiMessageCopy.zip", "MultiMessageCopy-Setup.exe", "SHA256SUMS.txt", "setup.ps1", "update.ps1", "uninstall.ps1"];
const sha256 = data => createHash("sha256").update(data).digest("hex");
const release = { version: NEW, zip: zipOf(NEW) };
const scenarios = new Map();
const TOOLS = JSON.parse(readFileSync(join(root, "scripts", "definitions.json"), "utf8")).tools.items;
const toolZips = {};
const FAKE_TOOL = `
using System; using System.Diagnostics; using System.IO;
class Tool {
    static int Main(string[] args) {
        string name = Path.GetFileNameWithoutExtension(Environment.GetCommandLineArgs()[0]).ToLowerInvariant();
        string line = Environment.CommandLine;
        line = line[0] == '"' ? line.Substring(line.IndexOf('"', 1) + 1) : (line.IndexOf(' ') < 0 ? "" : line.Substring(line.IndexOf(' ')));
        if (name == "git") {
            if (args.Length > 0 && args[0] == "clone") {
                File.AppendAllText(Environment.GetEnvironmentVariable("TEST_LOG"), "private git" + line + "\\n");
                string source = Environment.GetEnvironmentVariable("TEST_MOD");
                if (String.IsNullOrEmpty(source)) { Directory.CreateDirectory(args[args.Length - 1]); return 1; }
                foreach (string file in Directory.GetFiles(source, "*", SearchOption.AllDirectories)) {
                    string target = Path.Combine(args[args.Length - 1], file.Substring(source.Length + 1));
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    File.Copy(file, target);
                    if (target.Contains(".git")) File.SetAttributes(target, FileAttributes.ReadOnly);
                }
                return 0;
            }
            if (args.Length == 0 || args[0] != "--version") return 128;
            Console.WriteLine("git version 2.56.1.windows.2");
            return 0;
        }
        var start = new ProcessStartInfo(Environment.GetEnvironmentVariable("TEST_NODE"), line) { UseShellExecute = false };
        using (var child = Process.Start(start)) { child.WaitForExit(); return child.ExitCode; }
    }
}`;

const BUILD = `
const fs = require("fs"), path = require("path");
if (process.env.TEST_BUILD === "fail") { console.error("Build error"); fs.mkdirSync("dist", { recursive: true }); fs.writeFileSync("dist/broken.js", "x"); process.exit(1); }
if (process.env.TEST_BUILD === "nothing") process.exit(0);
const equicord = JSON.parse(fs.readFileSync("package.json")).name === "equicord";
const dist = equicord ? "dist/desktop" : "dist";
const app = equicord ? ["dist/equibop/main.js", "dist/equibop/preload.js", "dist/equibop/renderer.js", "dist/equibop/renderer.css"] : ["dist/vencordDesktopMain.js", "dist/vencordDesktopPreload.js", "dist/vencordDesktopRenderer.js", "dist/vencordDesktopRenderer.css"];
const file = "src/userplugins/MultiMessageCopy/src/constants.ts";
const plugin = fs.existsSync(file) && process.env.TEST_BUILD !== "empty" ? fs.readFileSync(file, "utf8") : "";
fs.mkdirSync(dist, { recursive: true });
for (const name of ["patcher.js", "preload.js", "renderer.js", "renderer.css"]) fs.writeFileSync(path.join(dist, name), "built " + plugin);
if (process.env.TEST_BUILD === "no app") process.exit(0);
if (equicord) fs.mkdirSync("dist/equibop", { recursive: true });
for (const name of app) fs.writeFileSync(name, "built " + plugin);
`;
const WEB_BUILD = `
const fs = require("fs"), path = require("path");
if (process.env.TEST_BUILD === "fail") { console.error("Build error"); process.exit(1); }
const equicord = JSON.parse(fs.readFileSync("package.json")).name === "equicord";
const name = equicord ? "Equicord" : "Vencord";
const web = equicord ? "dist/browser" : "dist";
const file = "src/userplugins/MultiMessageCopy/src/constants.ts";
const plugin = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
for (const target of [\`\${web}/chromium-unpacked/dist/\${name}.js\`, \`\${web}/firefox-unpacked/dist/\${name}.js\`, \`dist/\${name}.user.js\`]) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, "web " + plugin);
}
for (const [folder, version] of [["chromium-unpacked", 3], ["firefox-unpacked", 2]]) {
    fs.writeFileSync(\`\${web}/\${folder}/content.js\`, "content");
    fs.writeFileSync(\`\${web}/\${folder}/manifest.json\`, process.env.TEST_BUILD === "manifest" ? "{" : JSON.stringify({ manifest_version: version, name: name + " Web", version: "1.2.3", content_scripts: [{ js: ["content.js"] }, { js: ["dist/" + name + ".js"] }] }));
}
`;
const FAKE_NPM = `
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("11.6.0"); process.exit(0); }
appendFileSync(process.env.TEST_LOG, "npm " + args.join(" ") + "\\n");
if (process.env.TEST_NPM === "fail") process.exit(1);
const folder = join(args[args.indexOf("--prefix") + 1], "node_modules", "pnpm", "bin");
mkdirSync(folder, { recursive: true });
const version = process.env.TEST_NPM === "silent" ? "" : args.at(-1).split("@")[1];
writeFileSync(join(folder, "pnpm.mjs"), \`
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const args = process.argv.slice(2).filter(item => !item.startsWith("--config."));
if (args[0] === "--version") { console.log("\${version}"); process.exit(0); }
appendFileSync(process.env.TEST_LOG, "temporary pnpm \${version} " + args.join(" ") + "\\\\n");
if (args[0] === "install" && process.env.pnpm_config_pm_on_fail !== "ignore" && existsSync("pnpm-lock.yaml")) {
    const recorded = readFileSync("pnpm-lock.yaml", "utf8").split("specifier: ")[1]?.split("\\\\n")[0];
    if (recorded && recorded !== "\${version}") { console.error("Error: ERR_PNPM_FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE"); process.exit(1); }
}
if (args[0] === "build") process.exit(spawnSync(process.execPath, ["scripts/build/build.mjs"], { stdio: "inherit" }).status);
if (args[0] === "buildWeb") process.exit(spawnSync(process.execPath, ["scripts/build/buildWeb.mjs"], { stdio: "inherit" }).status);
\`);
`;
const INSTALLER = `
const fs = require("fs"), path = require("path");
fs.writeFileSync("installer-args.json", JSON.stringify(process.argv.slice(2)));
const base = process.argv[process.argv.indexOf("--location") + 1];
if (process.env.TEST_INSTALLER === "phoenix") { fs.writeFileSync(path.join(base, "phoenix-2.0.1", "version.dll"), "patched"); process.exit(0); }
const app = fs.readdirSync(base).filter(name => name.startsWith("app-")).sort().at(-1);
const dist = path.resolve("dist");
const asar = path.join(base, app, "resources", "app.asar");
if (!fs.existsSync(asar.replace("app.asar", "_app.asar"))) fs.renameSync(asar, asar.replace("app.asar", "_app.asar"));
fs.writeFileSync(asar, "header require(" + JSON.stringify(dist) + ") footer");
`;

before(async () => {
    if (process.platform === "win32") {
        const program = join(base, "tool.exe");
        writeFileSync(join(base, "tool.cs"), FAKE_TOOL);
        execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "Add-Type -Path $env:MMC_CODE -OutputAssembly $env:MMC_PROGRAM -OutputType ConsoleApplication"], { env: { ...process.env, MMC_CODE: join(base, "tool.cs"), MMC_PROGRAM: program } });
        const exe = new Uint8Array(readFileSync(program));
        toolZips.node = Buffer.from(zipSync({ "inner/node.exe": exe, "inner/npm.cmd": strToU8('@"%~dp0node.exe" "%~dp0fake-npm.mjs" %*\r\n'), "inner/fake-npm.mjs": strToU8(FAKE_NPM) }));
        toolZips.git = Buffer.from(zipSync({ "cmd/git.exe": exe }));
    }
    server = createServer((request, response) => {
        const [, scenario, ...rest] = request.url.split("/");
        const { version, zip, digest, api = 200, tools = {}, versions = {}, missing = [], sums, json } = { ...release, ...scenarios.get(scenario) };
        if (rest[0] === "tools") {
            response.writeHead(tools[rest[1]] ? 200 : 404);
            return response.end(tools[rest[1]]);
        }
        if (rest[0] === "versions") {
            const answer = versions[rest.slice(1).join("/").replace("/releases/latest", "")];
            response.writeHead(answer ? 200 : 404, { "content-type": "application/json" });
            return response.end(JSON.stringify(answer ?? {}));
        }
        if (rest.join("/") === "api") {
            response.writeHead(api, { "content-type": "application/json" });
            return response.end(JSON.stringify({
                tag_name: version, draft: false, prerelease: false, body: "- A new thing",
                assets: ASSETS.filter(name => !missing.includes(name)).map(name => ({ name, state: "uploaded", size: 1, digest: name !== "MultiMessageCopy.zip" ? undefined : digest === undefined ? `sha256:${sha256(zip)}` : digest, browser_download_url: `${origin}/${scenario}/repo/releases/download/${version}/${name}` })), ...json
            }));
        }
        if (rest.at(-1) === "SHA256SUMS.txt") return response.end(sums ?? `${typeof digest === "string" ? digest.replace("sha256:", "") : sha256(zip)}  MultiMessageCopy.zip\n`);
        response.writeHead(200, { "content-type": "application/octet-stream" });
        response.end(zip);
    });
    await new Promise(done => server.listen(0, "127.0.0.1", done));
    origin = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
    server.close();
    rmSync(base, { recursive: true, force: true, maxRetries: 5 });
});

function makeWorld(name, options = {}) {
    const home = join(base, name);
    const world = { name, home, local: join(home, "Local"), roaming: join(home, "Roaming"), user: join(home, "User Näme"), temp: join(home, "Temp"), tools: join(home, "tools") };
    for (const folder of [world.local, world.roaming, world.user, world.temp, world.tools]) mkdirSync(folder, { recursive: true });
    world.log = join(home, "tools.log");
    writeFileSync(world.log, "");
    writeFileSync(join(world.tools, "pnpm.cmd"), `@echo off\r\nif "%1"=="--version" (${options.pnpm === "" ? "rem" : `echo ${options.pnpm ?? "12.28.0"}`}& exit /b 0)\r\necho pnpm %*>>"%TEST_LOG%"\r\nif "%1"=="install" exit /b %TEST_INSTALL%\r\nset COMMAND=%1\r\nif "%1"=="--config.verify-deps-before-run" set COMMAND=%3\r\nif "%COMMAND%"=="build" node scripts\\build\\build.mjs\r\nif "%COMMAND%"=="buildWeb" node scripts\\build\\buildWeb.mjs\r\nexit /b %ERRORLEVEL%\r\n`);
    if (options.pnpm === false) rmSync(join(world.tools, "pnpm.cmd"));
    writeFileSync(join(world.tools, "fake-npm.mjs"), FAKE_NPM);
    if (options.npm !== false) writeFileSync(join(world.tools, "npm.cmd"), `@"${process.execPath}" "%~dp0fake-npm.mjs" %*\r\n`);
    writeFileSync(join(world.tools, "git.cmd"), '@if not "%1"=="--version" exit /b 128\r\n@echo git version 2.50.0\r\n');
    writeFileSync(join(world.tools, "node.cmd"), `@"${process.execPath}" %*\r\n`);
    scenarios.set(encodeURIComponent(name), options.release ?? {});
    return world;
}

function makeMod(folder, id, { version = OLD, extra = {}, pnpm = "12.28.0" } = {}) {
    const dist = id === "equicord" ? "dist/desktop" : "dist";
    writeTree(folder, {
        "package.json": JSON.stringify({ name: id, version: "1.15.22", type: "commonjs", packageManager: `pnpm@${pnpm}`, engines: { node: ">=22" } }),
        "src/Vencord.ts": "", "src/main/patcher.ts": "", "scripts/runInstaller.mjs": INSTALLER.replace('const fs = require("fs"), path = require("path");', 'import fs from "node:fs"; import path from "node:path";'),
        "scripts/build/build.mjs": BUILD.replace('const fs = require("fs"), path = require("path");', 'import fs from "node:fs"; import path from "node:path";'),
        "scripts/build/buildWeb.mjs": WEB_BUILD.replace('const fs = require("fs"), path = require("path");', 'import fs from "node:fs"; import path from "node:path";'),
        [`${dist}/renderer.js`]: "old build", [`${dist}/patcher.js`]: "old build", ...extra
    }, mkdirSync);
    if (version) writeTree(join(folder, "src/userplugins/MultiMessageCopy"), { ...pluginFiles(version), "src/old-file.ts": "old" }, mkdirSync);
    return folder;
}

function makeDiscord(world, { loads, app = "app-1.0.9275", phoenix, distribution } = {}) {
    const folder = join(world.local, "Discord");
    const files = {};
    if (app) files[`${app}/resources/app.asar`] = loads ? `header require(${JSON.stringify(loads)}) footer` : "x".repeat(200 * 1024);
    if (app && loads) files[`${app}/resources/_app.asar`] = "original";
    if (phoenix) files["phoenix-2.0.1/Discord.exe"] = "phoenix";
    if (distribution) files["launcher_settings.toml"] = `distribution = "${distribution}"\n`;
    writeTree(folder, files, mkdirSync);
    return folder;
}

function makeApp(world, id, { loads, state, portable = false } = {}) {
    const label = { vesktop: "Vesktop", equibop: "Equibop" }[id];
    const program = portable ? join(world.home, `${label} portable`) : join(world.local, id);
    const data = portable ? join(program, "Data") : join(world.roaming, id);
    const setting = { vesktop: "vencordDir", equibop: "equicordDir" }[id];
    const text = state ?? JSON.stringify({ windowBounds: { x: 1, y: 2 }, name: "Änne $1", ...loads && { [setting]: loads } }, null, 4);
    writeTree(program, { [`${label}.exe`]: "", ...!portable && { [`Uninstall ${label}.exe`]: "" } }, mkdirSync);
    writeTree(data, { "state.json": text, "sessionData/x": "" }, mkdirSync);
    return { data, setting, text, read: () => JSON.parse(readFileSync(join(data, "state.json"), "utf8")), raw: () => readFileSync(join(data, "state.json"), "utf8") };
}

function snapshot(folder) {
    return Object.fromEntries(readdirSync(folder, { recursive: true }).filter(name => statSync(join(folder, name)).isFile()).sort().map(name => [name, readFileSync(join(folder, name), "utf8")]));
}

function run(world, { script = "update.ps1", args = [], input = [], env = {}, bom = "", folder = world.home, edit = text => text } = {}) {
    const scenario = encodeURIComponent(world.name);
    const file = join(folder, script);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bom + edit(readFileSync(join(root, script), "utf8"))
        .replaceAll("Get-Process -Name", "Get-Item -LiteralPath Function:\\none -Filter")
        .replace(/^ {4}(node|git) = @\{.*$/gm, line => TOOLS.reduce((text, tool) => text.replace(tool.url, `${origin}/${scenario}/tools/${tool.id}`).replace(tool.sha256, createHash("sha256").update(toolZips[tool.id] ?? "").digest("hex")).replace(`Root = "${tool.root || "none"}"`, 'Root = "inner"'), line))
        .replaceAll(":\\Software\\Microsoft", ":\\Software\\MmcTestNone")
        .replace('"https://github.com/tsx-awtns/MultiMessageCopy"', `"${origin}/${scenario}/repo"`)
        .replace('"https://api.github.com/repos/tsx-awtns/MultiMessageCopy/releases/latest"', `"${origin}/${scenario}/api"`)
        .replace('"https://api.github.com/repos"', `"${origin}/${scenario}/versions"`)
        .replace('"https://nodejs.org/dist/index.json"', `"${origin}/${scenario}/versions/node"`));
    return new Promise(done => {
        const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file, ...args], {
            cwd: world.home, windowsHide: true,
            env: { SystemRoot: process.env.SystemRoot, SystemDrive: join(world.home, "Drive"), ComSpec: process.env.ComSpec, PATHEXT: ".COM;.EXE;.BAT;.CMD", PATH: `${world.tools};${process.env.SystemRoot}\\System32;${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0`,
                USERPROFILE: world.user, APPDATA: world.roaming, LOCALAPPDATA: world.local, TEMP: world.temp, TMP: world.temp, TEST_LOG: world.log, TEST_INSTALL: "0", ...env }
        });
        let output = "";
        const raw = [];
        for (const stream of [child.stdout, child.stderr]) stream.on("data", data => { output += data; raw.push(data); });
        child.stdin.end(input.concat("").join("\r\n"));
        child.on("close", code => done({ code, output, raw: Buffer.concat(raw).toString("latin1"), tools: readFileSync(world.log, "utf8") }));
    });
}

const installed = folder => /PLUGIN_VERSION = "([^"]+)"/.exec(readFileSync(join(folder, "src/userplugins/MultiMessageCopy/src/constants.ts"), "utf8"))[1];
const config = world => JSON.parse(readFileSync(join(world.roaming, "MultiMessageCopy/mmc-config.json"), "utf8").replace(/^\ufeff/, ""));

describe("updater", { skip: process.platform !== "win32", concurrency: 6 }, () => {
    for (const id of ["vencord", "equicord"]) {
        test(`updates ${id} in a folder with spaces and special characters`, async () => {
            const world = makeWorld(`update-${id}`);
            const mod = makeMod(join(world.user, "My [test] & ünï's folder", id), id);
            makeDiscord(world, { loads: join(mod, id === "equicord" ? "dist\\desktop" : "dist\\patcher.js") });
            const { code, output, tools } = await run(world, { env: { MMC_SOURCE_PATH: mod } });
            assert.equal(code, 0, output);
            assert.equal(installed(mod), NEW);
            assert.ok(!existsSync(join(mod, "src/userplugins/MultiMessageCopy/src/old-file.ts")));
            assert.match(tools, /pnpm install --frozen-lockfile[\s\S]*pnpm --config\.verify-deps-before-run=false build/);
            for (const text of ["Checksum verified", "Build verified", `Installed : ${OLD}`, `Available : ${NEW}`, "Backup", "No injection needed"]) assert.ok(output.includes(text), `${text}\n${output}`);
            assert.ok(!existsSync(join(mod, "installer-args.json")));
            assert.equal(config(world).vencordPath, mod);
            assert.equal(readdirSync(join(world.roaming, "MultiMessageCopy/backups")).length, 1);
            assert.deepEqual(readdirSync(world.temp).filter(name => name.startsWith("mmc_")), []);
        });
    }

    test("names newer versions of own programs and changes nothing", async () => {
        const line = process.versions.node.split(".")[0];
        const world = makeWorld("versions", { release: { versions: { node: [{ version: `v${line}.999.1` }, { version: "v999.0.0" }], "git-for-windows/git": { tag_name: "v99.1.0.windows.1" } } } });
        const mod = makeMod(join(world.user, "Vencord"), "vencord");
        const before = snapshot(mod);
        const { code, output, tools } = await run(world, { args: ["-Path", mod, "-CheckOnly"] });
        assert.equal(code, 0, output);
        assert.match(output, new RegExp(`Node\\.js .*${line}\\.999\\.1 +newer version`));
        assert.match(output, /Git .*99\.1\.0 +newer version/);
        assert.match(output, /was not downloaded with Git/);
        assert.match(output, /An update is available/);
        assert.deepEqual(snapshot(mod), before);
        assert.equal(tools, "");
    });

    test("servers without an answer never look like an update", async () => {
        const world = makeWorld("no versions");
        const mod = makeMod(join(world.user, "Vencord"), "vencord");
        const { code, output } = await run(world, { args: ["-Path", mod, "-CheckOnly"] });
        assert.equal(code, 0, output);
        assert.match(output, /Node\.js .*not compared/);
        assert.doesNotMatch(output, /newer version\r?\n/);
    });

    test("asks when both mods are installed and updates only the chosen one", async () => {
        const world = makeWorld("choice");
        const vencord = makeMod(join(world.user, "Vencord"), "vencord");
        const equicord = makeMod(join(world.home, "elsewhere", "eq"), "equicord");
        makeDiscord(world, { loads: join(equicord, "dist\\desktop") });
        const before = snapshot(vencord);
        const { code, output } = await run(world, { input: [""] });
        assert.equal(code, 0, output);
        assert.match(output, /Several installations/);
        assert.equal(installed(equicord), NEW, "the folder that Discord uses is the default");
        assert.deepEqual(snapshot(vencord), before);
        const cancelled = await run(world, { input: ["q"] });
        assert.equal(cancelled.code, 1);
        assert.deepEqual(snapshot(vencord), before);
    });

    test("works when version 6.1.3 starts it", async () => {
        const script = readFileSync(join(root, "update.ps1"), "utf8");
        assert.ok(script.includes("#Requires") && script.includes("MultiMessageCopy") && script.length < 512 * 1024);
        const world = makeWorld("from 6.1.3");
        const mod = makeMod(join(world.home, "Vencord source"), "vencord");
        writeTree(world.roaming, { "MultiMessageCopy/mmc-config.json": JSON.stringify({ vencordPath: mod, installedVersion: OLD }) }, mkdirSync);
        const { code, output } = await run(world, { bom: "\ufeff" });
        assert.equal(code, 0, output);
        assert.equal(installed(mod), NEW);
    });

    test("updates only the plugin when the plugin starts it", async () => {
        const world = makeWorld("from the plugin", { release: { versions: { "git-for-windows/git": { tag_name: "v99.1.0.windows.1" } } } });
        const mod = makeMod(join(world.user, "Vencord"), "vencord");
        const start = (args = []) => run(world, { args, env: { MMC_SOURCE_PATH: mod }, bom: "\ufeff", folder: join(world.temp, "mmc-update-Ab12Cd") });
        const check = await start(["-CheckOnly"]);
        assert.equal(check.code, 0, check.output);
        const { code, output } = await start();
        assert.equal(code, 0, output);
        assert.equal(installed(mod), NEW);
        for (const text of [check.output, output]) {
            assert.match(text, /only MultiMessageCopy is updated/);
            assert.doesNotMatch(text, /Looking for newer versions|99\.1\.0/);
        }
    });

    test("remembers folders from earlier versions of the settings file", async () => {
        const world = makeWorld("old-config");
        const mod = makeMod(join(world.home, "far away"), "vencord");
        writeTree(world.roaming, { "MultiMessageCopy/mmc-config.json": `\ufeff${JSON.stringify({ installedVersion: null, vencordPath: mod })}` }, mkdirSync);
        const { code, output } = await run(world);
        assert.equal(code, 0, output);
        assert.equal(installed(mod), NEW);
        assert.deepEqual([config(world).folders].flat(), [mod]);
    });

    for (const [name, env, reason] of [
        ["build", { TEST_BUILD: "fail" }, /The build failed/],
        ["silent build", { TEST_BUILD: "nothing" }, /The build did not create|Nothing was built/],
        ["missing app build", { TEST_BUILD: "no app" }, /did not create dist\\equibop\\main\.js/],
        ["dependency", { TEST_INSTALL: "1" }, /Installing the dependencies failed/],
        ["incomplete build", { TEST_BUILD: "empty" }, /does not contain MultiMessageCopy/]
    ]) {
        test(`a ${name} error brings everything back`, async () => {
            const world = makeWorld(`rollback-${name}`);
            const mod = makeMod(join(world.user, "Equicord"), "equicord");
            const plugin = snapshot(join(mod, "src"));
            const build = snapshot(join(mod, "dist"));
            const { code, output } = await run(world, { env });
            assert.equal(code, 1);
            assert.match(output, reason);
            assert.match(output, /Rollback: your previous plugin version is back/);
            assert.match(output, /Rollback: your previous Equicord build is back/);
            assert.deepEqual(snapshot(join(mod, "src")), plugin);
            for (const [file, text] of Object.entries(build)) assert.equal(readFileSync(join(mod, "dist", file), "utf8"), text);
            assert.ok(!existsSync(join(world.roaming, "MultiMessageCopy/mmc-config.json")));
        });
    }

    for (const [name, change, reason] of [
        ["a wrong checksum", { digest: `sha256:${"0".repeat(64)}` }, /checksum does not match/],
        ["a missing checksum", { digest: null }, /no file with a checksum/],
        ["files of another version", { zip: zipOf(OLD) }, /do not belong to version/],
        ["a GitHub error", { api: 403 }, /GitHub did not answer/],
        ["a draft", { json: { draft: true } }, /newest release on GitHub is not valid/],
        ["a pre-release", { json: { prerelease: true } }, /newest release on GitHub is not valid/],
        ["a release without the installer", { missing: ["MultiMessageCopy-Setup.exe"] }, /has no MultiMessageCopy-Setup\.exe/],
        ["a release without a script", { missing: ["update.ps1"] }, /has no update\.ps1/],
        ["a release without the checksum list", { missing: ["SHA256SUMS.txt"] }, /has no SHA256SUMS\.txt/],
        ["a checksum list of another release", { sums: `${"0".repeat(64)}  MultiMessageCopy.zip\n` }, /checksum does not match/]
    ]) {
        test(`${name} changes nothing`, async () => {
            const world = makeWorld(`release-${name}`, { release: change });
            const mod = makeMod(join(world.user, "Vencord"), "vencord");
            const before = snapshot(mod);
            const { code, output } = await run(world);
            assert.equal(code, 1);
            assert.match(output, reason);
            assert.deepEqual(snapshot(mod), before);
        });
    }

    test("missing disk space changes nothing", async () => {
        const world = makeWorld("space");
        const mod = makeMod(join(world.user, "Vencord"), "vencord");
        const before = snapshot(mod);
        const { code, output } = await run(world, { edit: text => text.replace("($size + 64MB)", "($size + 8000000TB)") });
        assert.equal(code, 1);
        assert.match(output, /not enough free space for .* Nothing was changed/);
        assert.deepEqual(snapshot(mod), before);
        assert.ok(!existsSync(join(world.roaming, "MultiMessageCopy", "transactions")));
    });

    test("an unsuitable pnpm is replaced for this run only", async () => {
        const world = makeWorld("pnpm-old", { pnpm: "11.22.0" });
        const mod = makeMod(join(world.user, "Equicord"), "equicord");
        const { code, output, tools } = await run(world);
        assert.equal(code, 0, output);
        assert.match(output, /needs pnpm 12\.28\.0, you have 11\.22\.0/);
        assert.match(tools, /npm install --prefix .*--ignore-scripts .*pnpm@12\.28\.0\s+temporary pnpm 12\.28\.0 install --frozen-lockfile\s+temporary pnpm 12\.28\.0 build/);
        assert.deepEqual(readdirSync(world.temp).filter(name => name.startsWith("mmc_")), []);
        assert.doesNotMatch(tools, /^pnpm /m);
        assert.equal(installed(mod), NEW);
    });

    describe("a lockfile that records another pnpm than package.json, as in Equicord 3da8577", () => {
        const lock = "---\nlockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    configDependencies: {}\n    packageManagerDependencies:\n      pnpm:\n        specifier: 12.28.0\n        version: 12.28.0\n";
        const make = name => {
            const world = makeWorld(name, { pnpm: false });
            return { world, mod: makeMod(join(world.user, "Equicord"), "equicord", { pnpm: "12.29.0", extra: { "pnpm-lock.yaml": lock } }) };
        };

        test("is installed with the frozen lockfile and stays as it is", async () => {
            const { world, mod } = make("pnpm-recorded");
            const { code, output, tools } = await run(world);
            assert.equal(code, 0, output);
            assert.match(tools, /temporary pnpm 12\.29\.0 install --frozen-lockfile\s/);
            assert.doesNotMatch(tools, /no-frozen-lockfile/);
            assert.equal(readFileSync(join(mod, "pnpm-lock.yaml"), "utf8"), lock);
            assert.equal(installed(mod), NEW);
        });

        test("would stop without the setting, and everything is put back", async () => {
            const { world, mod } = make("pnpm-recorded-before");
            const before = snapshot(mod);
            const { code, output } = await run(world, { edit: text => text.replace('pnpm_config_pm_on_fail = "ignore"', 'pnpm_config_pm_on_fail = "warn"') });
            assert.equal(code, 1);
            assert.match(output, /ERR_PNPM_FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE/);
            assert.deepEqual(snapshot(mod), before);
        });

        test("the settings for the tools do not stay in the console", async () => {
            const { world } = make("pnpm-settings");
            const show = 'Write-Host "[$($env:pnpm_config_pm_on_fail)] [$(Test-Path Env:NODE_DISABLE_COMPILE_CACHE)] [$(Test-Path Env:pnpm_config_pm_on_fail)]"';
            const { output } = await run(world, { args: ["-CheckOnly"], edit: text => text.replace("function Undo-Created {", `$inside = Set-ToolSettings\n${show}\nSet-ToolSettings $inside | Out-Null\n${show}\nfunction Undo-Created {`) });
            assert.match(output, /\[ignore\] \[True\] \[True\]\s+\[\] \[False\] \[False\]/);
        });
    });

    for (const [name, options, env] of [["without npm", { npm: false }, {}], ["when npm fails", {}, { TEST_NPM: "fail" }], ["when the loaded pnpm is silent too", {}, { TEST_NPM: "silent" }]]) {
        test(`an unsuitable pnpm ${name} stops before any change`, async () => {
            const world = makeWorld(`pnpm-none ${name}`, { pnpm: "11.22.0", ...options });
            const mod = makeMod(join(world.user, "Equicord"), "equicord");
            const before = snapshot(mod);
            const { code, output } = await run(world, { env });
            assert.equal(code, 1);
            assert.match(output, options.npm === false ? /Node\.js has no working npm[\s\S]*Cancelled\. Nothing was changed/ : /pnpm 12\.28\.0 could not be loaded\. Nothing was changed/);
            assert.deepEqual(snapshot(mod), before);
            assert.deepEqual(readdirSync(world.temp).filter(file => file.startsWith("mmc_")), []);
        });
    }

    for (const [name, options, reason] of [
        ["a newer fitting pnpm", { pnpm: "12.30.1" }, /pnpm {3}: 12\.30\.1/],
        ["a newer major pnpm", { pnpm: "13.0.0" }, /you have 13\.0\.0/],
        ["a missing pnpm", { pnpm: false }, /pnpm is not installed\. It is loaded into a temporary folder/],
        ["a broken pnpm that says nothing", { pnpm: "" }, /your pnpm does not answer\. It is loaded into a temporary folder/]
    ]) {
        test(`updates with ${name}`, async () => {
            const world = makeWorld(`pnpm-${name}`, options);
            const mod = makeMod(join(world.user, "Vencord"), "vencord");
            const { code, output, tools } = await run(world);
            assert.equal(code, 0, output);
            assert.match(output, reason);
            assert.match(tools, options.pnpm === "12.30.1" ? /^pnpm \S+ build/m : /^temporary pnpm 12\.28\.0 build/m);
            assert.equal(installed(mod), NEW);
        });
    }

    test("tool output is readable: right letters, no PowerShell noise and the real error", async () => {
        const world = makeWorld("output");
        const mod = makeMod(join(world.user, "Vencord"), "vencord");
        const file = join(mod, "scripts/build/build.mjs");
        writeFileSync(file, `console.error(""); console.error("Real error: \\u00fc!"); process.exit(3);\n${readFileSync(file, "utf8")}`);
        const { code, output, raw } = await run(world);
        const codePage = /\d+/.exec(execFileSync("chcp.com", { encoding: "latin1", windowsHide: true }))[0];
        assert.equal(code, 1);
        assert.doesNotMatch(output, /RemoteException/);
        if (["437", "850"].includes(codePage)) assert.match(raw, /Real error: \x81!/);
        else assert.match(raw, /Real error: /);
        assert.match(output, /The build failed \(exit 3\)/);
    });

    test("the same version is only installed again on request", async () => {
        const world = makeWorld("same");
        const mod = makeMod(join(world.user, "Vencord"), "vencord", { version: NEW });
        const before = snapshot(mod);
        const { code, output } = await run(world, { input: [""] });
        assert.equal(code, 0);
        assert.match(output, /Nothing was changed/);
        assert.deepEqual(snapshot(mod), before);
    });

    test("a Git repository is never replaced", async () => {
        const world = makeWorld("git");
        const mod = makeMod(join(world.user, "Vencord"), "vencord", { extra: { "src/userplugins/MultiMessageCopy/.git/HEAD": "ref" } });
        const before = snapshot(mod);
        const { code, output } = await run(world);
        assert.equal(code, 1);
        assert.match(output, /Git repository/);
        assert.deepEqual(snapshot(mod), before);
        assert.equal((await run(world, { args: ["-CheckOnly"] })).code, 0);
    });

    test("folders that are no mod, or a Phoenix mod, are refused", async () => {
        const world = makeWorld("refuse");
        const other = makeMod(join(world.home, "other"), "something");
        const phoenix = makeMod(join(world.home, "px"), "equicord", { extra: { "Cargo.toml": "" } });
        for (const [folder, reason] of [[other, /not a Vencord or Equicord source folder/], [phoenix, /Phoenix is not supported/]]) {
            const before = snapshot(folder);
            const { code, output } = await run(world, { args: ["-Path", folder] });
            assert.equal(code, 1);
            assert.match(output, reason);
            assert.deepEqual(snapshot(folder), before);
        }
    });
});

describe("Discord injection", { skip: process.platform !== "win32", concurrency: 6 }, () => {
    async function inject(name, discord, options) {
        const world = makeWorld(`inject-${name}`);
        const mod = makeMod(join(world.user, "Equicord"), "equicord");
        const folder = makeDiscord(world, discord);
        const before = snapshot(folder);
        const result = await run(world, options);
        const file = join(mod, "installer-args.json");
        return { ...result, world, mod, folder, before, args: existsSync(file) && JSON.parse(readFileSync(file, "utf8")) };
    }

    test("needs a clear yes", async () => {
        const { code, args, folder, before, output } = await inject("no", {}, { input: [""] });
        assert.equal(code, 0, output);
        assert.equal(args, false);
        assert.deepEqual(snapshot(folder), before);
    });

    test("names the classic Discord and leaves Phoenix alone", async () => {
        const { code, args, folder, output } = await inject("classic", { phoenix: true, distribution: "app" }, { input: ["y", "n"] });
        assert.equal(code, 0, output);
        assert.deepEqual(args, ["--", "--install", "--location", folder]);
        assert.match(output, /Discord now loads Equicord/);
        assert.deepEqual(readdirSync(join(folder, "phoenix-2.0.1")), ["Discord.exe"]);
    });

    for (const [name, discord] of [["Phoenix only", { app: null, phoenix: true }], ["active Phoenix", { phoenix: true, distribution: "phoenix" }]]) {
        test(`${name} is never injected, even with a yes`, async () => {
            const { code, args, folder, before, output } = await inject(name, discord, { input: ["y", "y"] });
            assert.equal(code, 0, output);
            assert.equal(args, false);
            assert.match(output, /Discord Phoenix/);
            assert.deepEqual(snapshot(folder), before);
        });
    }

    test("an installer that touches Phoenix is reported", async () => {
        const { code, output } = await inject("bad installer", { phoenix: true }, { input: ["y"], env: { TEST_INSTALLER: "phoenix" } });
        assert.equal(code, 1);
        assert.match(output, /changed files of Discord Phoenix/);
    });
});

describe("Vesktop and Equibop", { skip: process.platform !== "win32", concurrency: 6 }, () => {
    const PAIRS = [["vesktop", "vencord", "Vesktop"], ["equibop", "equicord", "Equibop"]];

    for (const [id, modId, label] of PAIRS) {
        test(`finds the source folder through ${label} and changes nothing in it or Discord`, async () => {
            const world = makeWorld(`${id}-update`);
            const mod = makeMod(join(world.home, "somewhere else", "src ü"), modId);
            const app = makeApp(world, id, { loads: join(mod, "dist") });
            const discord = makeDiscord(world, { phoenix: true });
            const before = snapshot(discord);
            const { code, output } = await run(world);
            assert.equal(code, 0, output);
            assert.equal(installed(mod), NEW);
            assert.match(output, new RegExp(`used by ${label}`));
            assert.match(output, new RegExp(`${label} build contains MultiMessageCopy`));
            assert.match(output, new RegExp(`${label} already loads this`));
            assert.equal(app.raw(), app.text);
            assert.deepEqual(snapshot(discord), before);
            assert.ok(!existsSync(join(mod, "installer-args.json")));
        });

        test(`connects ${label} only after a yes, with a backup, and never injects into Discord`, async () => {
            const world = makeWorld(`${id}-connect`);
            const mod = makeMod(join(world.user, modId === "vencord" ? "Vencord" : "Equicord"), modId);
            const app = makeApp(world, id);
            const refused = await run(world, { input: [""] });
            assert.equal(refused.code, 0, refused.output);
            assert.equal(app.raw(), app.text);
            const { code, output } = await run(world, { input: ["y", "y", "n"] });
            assert.equal(code, 0, output);
            assert.deepEqual(app.read(), { ...JSON.parse(app.text), [app.setting]: join(mod, "dist") });
            assert.match(output, new RegExp(`${label} now loads this`));
            const backup = readdirSync(join(world.roaming, "MultiMessageCopy/backups")).find(name => name.startsWith(`${id}-state-`));
            assert.equal(readFileSync(join(world.roaming, "MultiMessageCopy/backups", backup), "utf8"), app.text);
            assert.ok(!existsSync(join(mod, "installer-args.json")));
        });
    }

    test("replaces an old folder and finds a portable app", async () => {
        const world = makeWorld("portable");
        const mod = makeMod(join(world.user, "Vencord"), "vencord");
        const app = makeApp(world, "vesktop", { portable: true, loads: "C:\\gone\\dist" });
        const { code, output } = await run(world, { input: ["y", "n"], env: { VENCORD_USER_DATA_DIR: app.data } });
        assert.equal(code, 0, output);
        assert.equal(app.read().vencordDir, join(mod, "dist"));
        assert.equal(app.raw().match(/vencordDir/g).length, 1);
    });

    test("an app is never connected to the wrong mod", async () => {
        const world = makeWorld("wrong-mod");
        const mod = makeMod(join(world.user, "Vencord"), "vencord");
        const app = makeApp(world, "equibop");
        const { code, output } = await run(world, { input: ["y", "y"] });
        assert.equal(code, 0, output);
        assert.match(output, /Equibop only works with Equicord/);
        assert.equal(app.raw(), app.text);
        assert.equal(installed(mod), NEW);
    });

    test("with Discord and Vesktop, only the chosen one is changed", async () => {
        const world = makeWorld("both");
        const mod = makeMod(join(world.user, "Vencord"), "vencord");
        const app = makeApp(world, "vesktop");
        const discord = makeDiscord(world);
        const before = snapshot(discord);
        const none = await run(world, { input: ["", "", "", "", ""] });
        assert.equal(none.code, 0, none.output);
        assert.equal(app.raw(), app.text);
        assert.deepEqual(snapshot(discord), before);
        const { code, output } = await run(world, { input: ["y", "2", "y", "n"] });
        assert.equal(code, 0, output);
        assert.equal(app.read().vencordDir, join(mod, "dist"));
        assert.deepEqual(snapshot(discord), before);
        assert.ok(!existsSync(join(mod, "installer-args.json")));
    });

    for (const [name, state] of [["broken", "{ not json"], ["unexpected", '{"vencordDir": 5}'], ["no", "[]"]]) {
        test(`${name} settings of an app are left alone`, async () => {
            const world = makeWorld(`state-${name}`);
            const mod = makeMod(join(world.user, "Vencord"), "vencord");
            const app = makeApp(world, "vesktop", { state });
            const { code, output } = await run(world, { input: ["y", "n"] });
            assert.equal(code, 0, output);
            assert.equal(app.raw(), state);
            assert.match(output, /Choose the folder yourself/);
            assert.equal(installed(mod), NEW);
        });
    }

    test("a failed update leaves the app and its folder as they were", async () => {
        const world = makeWorld("app-rollback");
        const mod = makeMod(join(world.user, "Equicord"), "equicord", { extra: { "dist/equibop/renderer.js": "old app build" } });
        const app = makeApp(world, "equibop", { loads: join(mod, "dist") });
        const { code, output } = await run(world, { env: { TEST_BUILD: "fail" } });
        assert.equal(code, 1, output);
        assert.equal(app.raw(), app.text);
        assert.equal(installed(mod), OLD);
        assert.equal(readFileSync(join(mod, "dist/equibop/renderer.js"), "utf8"), "old app build");
    });

    test("setup installs for an app and uninstall keeps its setting", async () => {
        const world = makeWorld("app-setup");
        const mod = makeMod(join(world.user, "Equicord"), "equicord", { version: null });
        const app = makeApp(world, "equibop");
        const setup = await run(world, { script: "setup.ps1", input: ["3", "2", "y", "y", "n"] });
        assert.equal(setup.code, 0, setup.output);
        assert.equal(app.read().equicordDir, join(mod, "dist"));
        const state = app.raw();
        const removed = await run(world, { script: "uninstall.ps1", input: ["y", "n"] });
        assert.equal(removed.code, 0, removed.output);
        assert.ok(!existsSync(join(mod, "src/userplugins/MultiMessageCopy")));
        assert.equal(app.raw(), state);
    });
});

describe("setup and uninstall", { skip: process.platform !== "win32", concurrency: 4 }, () => {
    test("setup installs into a folder without the plugin", async () => {
        const world = makeWorld("setup");
        const mod = makeMod(join(world.user, "Equicord"), "equicord", { version: null });
        const { code, output } = await run(world, { script: "setup.ps1", input: ["1", "2", "y"] });
        assert.equal(code, 0, output);
        assert.equal(installed(mod), NEW);
        assert.match(output, /Select your installation target/);
        assert.match(output, /No classic Discord was found/);
        assert.deepEqual(config(world).installs.map(({ target, app, mod: id }) => [target, app, id]), [["desktop", null, "equicord"]]);
    });

    test("the target menu can be left with 0 and changes nothing", async () => {
        const world = makeWorld("setup-exit");
        const mod = makeMod(join(world.user, "Vencord"), "vencord", { version: null });
        const before = snapshot(mod);
        const { code, output } = await run(world, { script: "setup.ps1", input: ["0"] });
        assert.equal(code, 1, output);
        assert.match(output, /\[0\] Exit[\s\S]*Cancelled\. Nothing was changed/);
        assert.deepEqual(snapshot(mod), before);
    });

    for (const [id, web, name] of [["vencord", "dist", "Vencord"], ["equicord", "dist\\browser", "Equicord"]]) {
        test(`setup for the browser builds ${name} for the web, shows the steps and changes no app`, async () => {
            const world = makeWorld(`setup-web-${id}`);
            const mod = makeMod(join(world.user, name), id, { version: null });
            const discord = makeDiscord(world, { loads: join(mod, id === "equicord" ? "dist\\desktop" : "dist\\patcher.js") });
            const app = makeApp(world, id === "equicord" ? "equibop" : "vesktop");
            const before = snapshot(discord);
            const { code, output, tools } = await run(world, { script: "setup.ps1", input: ["2", id === "equicord" ? "2" : "1", "y"] });
            assert.equal(code, 0, output);
            assert.match(tools, /pnpm \S+ buildWeb/);
            assert.doesNotMatch(tools, /pnpm build\r?\n/);
            for (const text of ["Browser build contains MultiMessageCopy", "Load unpacked", join(name, web, "chromium-unpacked"), "Load Temporary Add-on", `${name}.user.js`, "Safari is not supported", `The extension is built: ${name} Web`, "It is not in your browser yet", "is built for your browser", "Reloading only Discord is not enough"]) assert.ok(output.includes(text), `${text}\n${output}`);
            assert.doesNotMatch(output, /is installed\r?\n/);
            assert.deepEqual(snapshot(discord), before);
            assert.equal(app.raw(), app.text);
            assert.deepEqual(config(world).installs.map(({ target }) => target), ["web"]);
            const removed = await run(world, { script: "uninstall.ps1", input: ["y"] });
            assert.equal(removed.code, 0, removed.output);
            assert.match(removed.tools, /pnpm \S+ buildWeb[\s\S]*pnpm \S+ buildWeb/);
            assert.deepEqual(config(world).installs, []);
        });
    }

    test("an extension that the browser would refuse is not shown as ready", async () => {
        const world = makeWorld("setup-web-damaged");
        makeMod(join(world.user, "Vencord"), "vencord", { version: null });
        const { code, output } = await run(world, { script: "setup.ps1", input: ["2", "1", "y"], env: { TEST_BUILD: "manifest" } });
        assert.equal(code, 0, output);
        assert.match(output, /manifest\.json of the extension cannot be read[\s\S]*choose Repair/);
        assert.doesNotMatch(output, /The extension is built|Load unpacked/);
    });

    for (const other of [false, true]) test(`a target that shares its folder with another app warns before changing it${other ? ", also if that app names it through a link" : ""}`, async () => {
        const world = makeWorld(`setup-shared${other ? "-link" : ""}`);
        const mod = makeMod(join(world.user, "Vencord"), "vencord");
        const link = join(world.home, "Link");
        if (other) symlinkSync(mod, link, "junction");
        const discord = makeDiscord(world, { loads: join(other ? link : mod, "dist\\patcher.js") });
        const app = makeApp(world, "vesktop");
        const before = snapshot(discord);
        const pick = other ? ["2"] : [];
        const refused = await run(world, { script: "setup.ps1", input: ["3", "1", ...pick, "n", "n"] });
        assert.equal(refused.code, 1, refused.output);
        assert.match(refused.output, /Discord also loads this folder/);
        assert.equal(installed(mod), OLD);
        const { code, output } = await run(world, { script: "setup.ps1", input: ["3", "1", ...pick, "y", "y", "y", "n"] });
        assert.equal(code, 0, output);
        assert.equal(app.read().vencordDir, join(mod, "dist"));
        assert.deepEqual(snapshot(discord), before);
        assert.match(output, /Restart Vesktop yourself/);
        assert.doesNotMatch(output, /Restart Discord yourself/);
    });

    for (const [target, appId, asked, skipped] of [["app", "vesktop", "Vesktop", "Discord"], ["desktop", "", "Discord", "Vesktop"]]) {
        test(`an update for the ${target} target only offers to restart ${asked}`, async () => {
            const world = makeWorld(`update-only-${target}`);
            const mod = makeMod(join(world.user, "Vencord"), "vencord");
            makeDiscord(world, { loads: join(mod, "dist\\patcher.js") });
            makeApp(world, "vesktop", { loads: join(mod, "dist") });
            const { code, output } = await run(world, { input: ["n"], env: { MMC_SOURCE_PATH: mod, MMC_TARGET: target, MMC_APP: appId } });
            assert.equal(code, 0, output);
            assert.equal(installed(mod), NEW);
            assert.match(output, new RegExp(`Restart ${asked} yourself`));
            assert.doesNotMatch(output, new RegExp(`Restart ${skipped} yourself`));
        });
    }

    const freshWorld = (name, tools = toolZips) => {
        const world = makeWorld(name, { release: { tools } });
        for (const file of ["pnpm.cmd", "npm.cmd", "node.cmd", "git.cmd"]) rmSync(join(world.tools, file));
        world.template = makeMod(join(world.home, "template"), "vencord", { version: null, extra: { ".git/objects/pack": "x" } });
        rmSync(join(world.template, "dist"), { recursive: true });
        world.env = { TEST_NODE: process.execPath, TEST_MOD: world.template };
        world.leftovers = () => readdirSync(world.home, { recursive: true }).filter(file => /^(Local|User Näme|Temp)\\/.test(file) && !/^(Temp\\node-compile-cache|User Näme\\AppData)/.test(file));
        return world;
    };

    test("a first setup without Node.js, Git and a source folder gets private copies and a new folder", async () => {
        const world = freshWorld("first-setup");
        const { code, output, tools } = await run(world, { script: "setup.ps1", input: ["1", "1", "y", "", "y"], env: world.env });
        const mod = join(world.user, "Vencord");
        assert.equal(code, 0, output);
        assert.equal(installed(mod), NEW);
        assert.match(output, /Setup will:[\s\S]*Node\.js is missing: download 24[\s\S]*Git is missing: download 2[\s\S]*Download the source code of Vencord[\s\S]*PRIVACY\.md/);
        assert.match(tools, /private git .*clone/);
        assert.deepEqual(readdirSync(join(world.local, "MultiMessageCopy/Tools")).sort(), TOOLS.map(tool => `${tool.id}-${tool.version}`).sort());
        const again = await run(world, { args: ["-Path", mod], env: world.env, input: ["y"] });
        assert.equal(again.code, 0, again.output);
        assert.doesNotMatch(again.output, /Download .*tools/);
        const removed = await run(world, { script: "uninstall.ps1", input: ["y"], env: world.env });
        assert.equal(removed.code, 0, removed.output);
        assert.ok(existsSync(join(mod, "package.json")) && existsSync(join(world.local, "MultiMessageCopy/Tools")));
    });

    for (const [name, input, options] of [
        ["is declined", ["1", "1", "y", "", ""], { message: /Cancelled/ }],
        ["cannot download Git", ["1", "1", "y", "", "y"], { tools: ["node"], message: /Git 2\S+ could not be set up/ }],
        ["gets a changed file", ["1", "1", "y", "", "y"], { changed: true, message: /checksum of Git 2\S+ is wrong/ }],
        ["cannot get the source code", ["1", "1", "y", "", "y"], { env: { TEST_MOD: "" }, message: /Downloading Vencord failed/ }],
        ["cannot build", ["1", "1", "y", "", "y"], { env: { TEST_BUILD: "fail" }, message: /The build failed/ }]
    ]) {
        test(`a first setup that ${name} leaves nothing behind`, async () => {
            const tools = options.changed ? { ...toolZips, git: toolZips.node } : options.tools ? { node: toolZips.node } : toolZips;
            const world = freshWorld(`first-setup ${name}`, tools);
            const { code, output } = await run(world, { script: "setup.ps1", input, env: { ...world.env, ...options.env } });
            assert.equal(code, 1, output);
            assert.match(output, options.message);
            assert.deepEqual(world.leftovers().filter(file => !/^Local\\MultiMessageCopy(\\Tools)?$/.test(file)), [], output);
        });
    }

    test("an update without Node.js asks before it downloads anything", async () => {
        const world = freshWorld("update-no-tools");
        const mod = makeMod(join(world.user, "Vencord"), "vencord");
        const before = snapshot(mod);
        const refused = await run(world, { env: world.env });
        assert.equal(refused.code, 1, refused.output);
        assert.match(refused.output, /Node\.js is missing[\s\S]*Cancelled\. Nothing was changed/);
        assert.deepEqual(snapshot(mod), before);
        const { code, output } = await run(world, { env: world.env, input: ["y"] });
        assert.equal(code, 0, output);
        assert.equal(installed(mod), NEW);
    });

    test("another client mod in Discord is only replaced after a yes", async () => {
        const world = makeWorld("setup-other-mod");
        makeMod(join(world.user, "Vencord"), "vencord", { version: null });
        const discord = makeDiscord(world, { loads: join(world.roaming, "Equicord", "equicord.asar") });
        const before = snapshot(discord);
        const { code, output } = await run(world, { script: "setup.ps1", input: ["1", "1", "y", "1", ""] });
        assert.equal(code, 0, output);
        assert.match(output, /Discord uses Equicord now\.[\s\S]*Vencord would replace it there/);
        assert.deepEqual(snapshot(discord), before);
    });

    test("a failed first setup leaves no plugin behind", async () => {
        const world = makeWorld("setup-fail");
        const mod = makeMod(join(world.user, "Vencord"), "vencord", { version: null });
        const { code } = await run(world, { script: "setup.ps1", input: ["1", "1", "y"], env: { TEST_BUILD: "fail" } });
        assert.equal(code, 1);
        assert.ok(!existsSync(join(mod, "src/userplugins/MultiMessageCopy")));
    });

    test("uninstall removes only the plugin and keeps a backup", async () => {
        const world = makeWorld("uninstall");
        const mod = makeMod(join(world.user, "Vencord"), "vencord", { extra: { "src/userplugins/Other/index.ts": "other" } });
        const { code, output } = await run(world, { script: "uninstall.ps1", input: ["y"] });
        assert.equal(code, 0, output);
        assert.deepEqual(readdirSync(join(mod, "src/userplugins")), ["Other"]);
        assert.equal(readdirSync(join(world.roaming, "MultiMessageCopy/backups")).length, 1);
    });
});
