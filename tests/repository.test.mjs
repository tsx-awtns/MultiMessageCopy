// Nexus Realm
// File: repository.test.mjs
// Purpose: Keeps generated scripts current and private data out of the repository.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import * as nodeFs from "node:fs";
import { existsSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { findTraces, localTraces } from "../scripts/private-paths.mjs";
import { modRequire, root } from "./load.mjs";

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).trim().split("\n").filter(name => !name.endsWith(".png"));
const read = name => readFileSync(join(root, name), "utf8");

test("generated scripts are up to date", () => {
    execFileSync(process.execPath, [join(root, "scripts", "build-scripts.mjs"), "--check"]);
});

test("no file names a private folder or contains a key", () => {
    for (const name of files) {
        const text = read(name);
        assert.doesNotMatch(text, /[a-z]:\\{1,2}(users\\{1,2}(?!you\b)\w+|development)/i, name);
        assert.doesNotMatch(text, /\b(sk-[\w-]{20,}|gh[pousr]_\w{30,}|github_pat_\w{30,})/, name);
    }
});

test("links and pictures inside the repository exist", () => {
    for (const name of files.filter(file => file.endsWith(".md"))) {
        const text = read(name);
        const headings = new Set([...text.matchAll(/^#+ (.+)$/gm)].map(match => match[1].toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/g, "-")));
        for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
            const own = link.replace(/^https:\/\/(raw\.githubusercontent\.com\/tsx-awtns\/MultiMessageCopy|github\.com\/tsx-awtns\/MultiMessageCopy\/blob)\/main\//, "");
            if (own.startsWith("#")) assert.ok(headings.has(own.slice(1)), `${name}: ${link}`);
            else if (!/^https?:/.test(own)) assert.ok(existsSync(join(root, own === link ? dirname(name) : "", own.split("#")[0])), `${name}: ${link}`);
        }
    }
});

test("only vencord.ts imports from the mod", () => {
    for (const name of files.filter(file => /\.tsx?$/.test(file) && file !== "src/vencord.ts")) assert.doesNotMatch(read(name), /from "@(api|components|utils|webpack|vencord)/, name);
});

test("the version is the same everywhere", () => {
    const { version } = JSON.parse(read("version.json"));
    assert.ok(read("src/constants.ts").includes(`PLUGIN_VERSION = "${version}"`));
    assert.equal(/^## (\d+\.\d+\.\d+)/m.exec(read("CHANGELOG.md"))[1], version);
    assert.equal(/^version = "([^"]+)"/m.exec(read("installer/Cargo.toml"))[1], version);
    assert.equal(/name = "mmc-installer"\r?\nversion = "([^"]+)"/.exec(read("installer/Cargo.lock"))[1], version);
    assert.equal(/MultiMessageCopy\.Setup" version="([^"]+)"/.exec(read("installer/assets/setup.manifest"))[1], `${version}.0`);
});

test("the version stands right before the repository address, so it can be read from every build", () => {
    assert.match(read("src/constants.ts"), /PLUGIN_VERSION = "[\d.]+";\r?\nexport const REPO_URL = "https:\/\/github\.com\/tsx-awtns\/MultiMessageCopy";/);
});

test("PowerShell computes the same installation IDs as the installer", () => {
    const definitions = JSON.parse(read("scripts/definitions.json"));
    const setup = read("setup.ps1");
    const start = setup.indexOf("function Get-InstallationId");
    const code = setup.slice(start, setup.indexOf("function Save-Config", start));
    const calls = definitions.idVectors.map(vector => `Get-InstallationId '${vector.target}' '${vector.app}' '${vector.root}'`).join("; ");
    const output = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `${code}\n${calls}`], { encoding: "utf8" }).trim().split(/\r?\n/);
    assert.deepEqual(output, definitions.idVectors.map(vector => vector.id));
});

test("the scripts use the shared install definitions", () => {
    const definitions = JSON.parse(read("scripts/definitions.json"));
    const setup = read("setup.ps1");
    for (const file of [...definitions.runtimeFiles, ...definitions.buildFiles]) assert.ok(setup.includes(`"${file}"`), file);
    for (const app of definitions.apps) assert.ok(setup.includes(`DataVariable = "${app.dataVariable}"`), app.id);
    assert.ok(read("installer/src/definitions.rs").includes("scripts/definitions.json"));
});

const { packageFiles, isPackageFile } = await import("../scripts/package.mjs");

test("the plugin package only contains plugin files", () => {
    const files = packageFiles(root);
    assert.ok(files.includes("index.tsx") && files.includes("native.ts") && files.includes("src/constants.ts"));
    for (const file of files) assert.ok(isPackageFile(file), file);
    for (const file of files) assert.doesNotMatch(file, /^(installer|tests|scripts|docs|release)\/|Cargo|\.exe$|\.ps1$|\.rs$|\.mjs$|\.md$(?<!README\.md)/, file);
});

test("unknown files in the repository never enter the package", () => {
    const { cpSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } = nodeFs;
    const copy = mkdtempSync(join(tmpdir(), "mmc package "));
    try {
        for (const file of packageFiles(root)) {
            mkdirSync(dirname(join(copy, file)), { recursive: true });
            cpSync(join(root, file), join(copy, file));
        }
        const before = packageFiles(copy);
        for (const unknown of ["UNKNOWN-TEST-FILE.txt", "src/UNKNOWN-TEST-FILE.txt", "src/unknown.test.ts", "src/.hidden-dev.ts", "src/types.d.ts", "installer/Cargo.toml", "installer/assets/icon.png", "tests/extra.test.mjs", ".github/workflows/release.yml", "MultiMessageCopy-Setup.exe"]) {
            mkdirSync(dirname(join(copy, unknown)), { recursive: true });
            writeFileSync(join(copy, unknown), "x");
        }
        assert.deepEqual(packageFiles(copy), before);
    } finally {
        rmSync(copy, { recursive: true, force: true });
    }
});

test("folder paths of the build computer are found in every form", () => {
    const traces = localTraces("X:\\Private\\Cargo");
    const home = homedir();
    for (const text of [home, home.replaceAll("\\", "/"), home.replaceAll("\\", "\\\\"), home.toUpperCase(), "x:/private/cargo/registry"]) {
        assert.ok(findTraces(Buffer.from(`abc${text}/def`), traces).length, "plain text");
        assert.ok(findTraces(Buffer.from(`abc${text}/def`, "utf16le"), traces).length, "UTF-16");
        assert.ok(findTraces(Buffer.concat([Buffer.from([1]), Buffer.from(`${text}/def`, "utf16le")]), traces).length, "UTF-16 at an odd position");
    }
    assert.deepEqual(findTraces(Buffer.from("cargo\\registry\\src, C:\\Users\\you\\Vencord"), traces), []);
});

test("the release build checks every file for folder paths before it writes the checksums", () => {
    const builder = read("scripts/build-release.mjs");
    const check = builder.indexOf("findTraces(readFileSync(join(output, file)), traces)");
    assert.ok(check > 0 && check < builder.indexOf("const sums ="));
    assert.match(builder, /findTraces\(content, traces\)/);
    assert.match(builder, /--remap-path-prefix/);
});

test("the release check fails when the plugin package contains files that are not allowed", () => {
    const { zipSync, strToU8 } = modRequire("fflate");
    const { mkdtempSync, rmSync, writeFileSync } = nodeFs;
    const folder = mkdtempSync(join(tmpdir(), "mmc release "));
    try {
        const entries = Object.fromEntries(packageFiles(root).map(file => [`MultiMessageCopy/${file}`, new Uint8Array(readFileSync(join(root, file)))]));
        entries["MultiMessageCopy/installer/Cargo.toml"] = strToU8("[package]");
        const zip = join(folder, "MultiMessageCopy.zip");
        writeFileSync(zip, zipSync(entries));
        const run = spawnSync(process.execPath, [join(root, "scripts", "build-release.mjs"), "--verify", zip], { encoding: "utf8" });
        assert.equal(run.status, 1);
        assert.match(run.stderr, /installer\/Cargo\.toml is not allowed/);
        assert.match(run.stderr, /package-manifest\.json is missing/);
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
});
