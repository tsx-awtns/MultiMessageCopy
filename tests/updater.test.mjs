// Nexus Realm
// File: updater.test.mjs
// Purpose: Runs the PowerShell scripts against made-up Vencord, Equicord and Discord folders and a local release server.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

import { root, writeTree } from "./load.mjs";

const { zipSync, strToU8 } = createRequire(join(root, "index.tsx"))("fflate");
const NEW = /PLUGIN_VERSION = "([^"]+)"/.exec(readFileSync(join(root, "src", "constants.ts"), "utf8"))[1];
const OLD = "6.1.3";
const base = mkdtempSync(join(tmpdir(), "mmc updater "));
let server;
let origin;

function pluginFiles(version) {
    return {
        "index.tsx": `export default "${version}";`, "native.ts": "native", "styles.css": "css", "README.md": "readme", "LICENSE": "license", "NOTICE": "notice",
        "src/constants.ts": `export const PLUGIN_NAME = "MultiMessageCopy";\nexport const PLUGIN_VERSION = "${version}";\n`
    };
}

const zipOf = version => Buffer.from(zipSync(Object.fromEntries(Object.entries(pluginFiles(version)).map(([name, text]) => [`MultiMessageCopy/${name}`, strToU8(text)]))));
const release = { version: NEW, zip: zipOf(NEW) };
const scenarios = new Map();

before(async () => {
    server = createServer((request, response) => {
        const [, scenario, ...rest] = request.url.split("/");
        const { version, zip, digest, api = 200 } = { ...release, ...scenarios.get(scenario) };
        if (rest.join("/") === "api") {
            response.writeHead(api, { "content-type": "application/json" });
            return response.end(JSON.stringify({
                tag_name: version, draft: false, prerelease: false, body: "- A new thing",
                assets: [{ name: "MultiMessageCopy.zip", digest: digest === undefined ? `sha256:${createHash("sha256").update(zip).digest("hex")}` : digest, browser_download_url: `${origin}/${scenario}/repo/releases/download/${version}/MultiMessageCopy.zip` }]
            }));
        }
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

const BUILD = `
const fs = require("fs"), path = require("path");
if (process.env.TEST_BUILD === "fail") { console.error("Build error"); fs.mkdirSync("dist", { recursive: true }); fs.writeFileSync("dist/broken.js", "x"); process.exit(1); }
const dist = JSON.parse(fs.readFileSync("package.json")).name === "equicord" ? "dist/desktop" : "dist";
const file = "src/userplugins/MultiMessageCopy/src/constants.ts";
const plugin = fs.existsSync(file) && process.env.TEST_BUILD !== "empty" ? fs.readFileSync(file, "utf8") : "";
fs.mkdirSync(dist, { recursive: true });
for (const name of ["patcher.js", "preload.js", "renderer.js", "renderer.css"]) fs.writeFileSync(path.join(dist, name), "built " + plugin);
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

function makeWorld(name, options = {}) {
    const home = join(base, name);
    const world = { name, home, local: join(home, "Local"), roaming: join(home, "Roaming"), user: join(home, "User Näme"), temp: join(home, "Temp"), tools: join(home, "tools") };
    for (const folder of [world.local, world.roaming, world.user, world.temp, world.tools]) mkdirSync(folder, { recursive: true });
    world.log = join(home, "tools.log");
    writeFileSync(world.log, "");
    writeFileSync(join(world.tools, "pnpm.cmd"), `@echo off\r\nif "%1"=="--version" (echo ${options.pnpm ?? "12.28.0"}& exit /b 0)\r\necho pnpm %*>>"%TEST_LOG%"\r\nif "%1"=="install" exit /b %TEST_INSTALL%\r\nif "%1"=="build" node scripts\\build\\build.mjs\r\nexit /b %ERRORLEVEL%\r\n`);
    if (options.npx !== false) writeFileSync(join(world.tools, "npx.cmd"), "@echo off\r\necho npx %*>>\"%TEST_LOG%\"\r\nif \"%3\"==\"install\" exit /b 0\r\nif \"%3\"==\"build\" node scripts\\build\\build.mjs\r\nexit /b %ERRORLEVEL%\r\n");
    writeFileSync(join(world.tools, "git.cmd"), "@echo off\r\necho git version 2.50.0\r\n");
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

function snapshot(folder) {
    return Object.fromEntries(readdirSync(folder, { recursive: true }).filter(name => statSync(join(folder, name)).isFile()).sort().map(name => [name, readFileSync(join(folder, name), "utf8")]));
}

function run(world, { script = "update.ps1", args = [], input = [], env = {}, bom = "" } = {}) {
    const scenario = encodeURIComponent(world.name);
    const file = join(world.home, script);
    writeFileSync(file, bom + readFileSync(join(root, script), "utf8")
        .replace('"https://github.com/tsx-awtns/MultiMessageCopy"', `"${origin}/${scenario}/repo"`)
        .replace('"https://api.github.com/repos/tsx-awtns/MultiMessageCopy/releases/latest"', `"${origin}/${scenario}/api"`));
    return new Promise(done => {
        const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file, ...args], {
            cwd: world.home,
            env: { SystemRoot: process.env.SystemRoot, SystemDrive: join(world.home, "Drive"), ComSpec: process.env.ComSpec, PATHEXT: ".COM;.EXE;.BAT;.CMD", PATH: `${world.tools};${process.env.SystemRoot}\\System32;${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0`,
                USERPROFILE: world.user, APPDATA: world.roaming, LOCALAPPDATA: world.local, TEMP: world.temp, TMP: world.temp, TEST_LOG: world.log, TEST_INSTALL: "0", ...env }
        });
        let output = "";
        child.stdout.on("data", data => output += data);
        child.stderr.on("data", data => output += data);
        child.stdin.end(input.concat("").join("\r\n"));
        child.on("close", code => done({ code, output, tools: readFileSync(world.log, "utf8") }));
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
            assert.match(tools, /pnpm install --frozen-lockfile[\s\S]*pnpm build/);
            for (const text of ["Checksum verified", "Build verified", `Installed : ${OLD}`, `Available : ${NEW}`, "Backup", "No injection needed"]) assert.ok(output.includes(text), `${text}\n${output}`);
            assert.ok(!existsSync(join(mod, "installer-args.json")));
            assert.equal(config(world).vencordPath, mod);
            assert.equal(readdirSync(join(world.roaming, "MultiMessageCopy/backups")).length, 1);
            assert.deepEqual(readdirSync(world.temp).filter(name => name.startsWith("mmc_")), []);
        });
    }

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
        ["a GitHub error", { api: 403 }, /GitHub did not answer/]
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

    test("an unsuitable pnpm is replaced for this run only", async () => {
        const world = makeWorld("pnpm-old", { pnpm: "11.22.0" });
        const mod = makeMod(join(world.user, "Equicord"), "equicord");
        const { code, output, tools } = await run(world);
        assert.equal(code, 0, output);
        assert.match(output, /needs pnpm 12\.28\.0, you have 11\.22\.0/);
        assert.match(tools, /npx --yes pnpm@12\.28\.0 install --frozen-lockfile[\s\S]*npx --yes pnpm@12\.28\.0 build/);
        assert.doesNotMatch(tools, /^pnpm /m);
        assert.equal(installed(mod), NEW);
    });

    test("an unsuitable pnpm without npx stops before any change", async () => {
        const world = makeWorld("pnpm-none", { pnpm: "11.22.0", npx: false });
        const mod = makeMod(join(world.user, "Equicord"), "equicord");
        const before = snapshot(mod);
        const { code, output } = await run(world);
        assert.equal(code, 1);
        assert.match(output, /npm install -g pnpm@12\.28\.0/);
        assert.deepEqual(snapshot(mod), before);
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

describe("setup and uninstall", { skip: process.platform !== "win32", concurrency: 4 }, () => {
    test("setup installs into a folder without the plugin", async () => {
        const world = makeWorld("setup");
        const mod = makeMod(join(world.user, "Equicord"), "equicord", { version: null });
        const { code, output } = await run(world, { script: "setup.ps1", input: ["y"] });
        assert.equal(code, 0, output);
        assert.equal(installed(mod), NEW);
    });

    test("a failed first setup leaves no plugin behind", async () => {
        const world = makeWorld("setup-fail");
        const mod = makeMod(join(world.user, "Vencord"), "vencord", { version: null });
        const { code } = await run(world, { script: "setup.ps1", input: ["y"], env: { TEST_BUILD: "fail" } });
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
