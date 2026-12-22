// Nexus Realm
// File: build-release.mjs
// Purpose: Builds the release files of one version into release/<version>: the installer, the plugin archive, the scripts and SHA256SUMS.txt.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

import { disallowedEntries, isPackageFile, packageManifest } from "./package.mjs";
import { findPrivateData, findTraces, localTraces } from "./private-paths.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function readZip(data) {
    const end = data.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (end < 0) throw new Error("This is not a zip archive.");
    const count = data.readUInt16LE(end + 10);
    let offset = data.readUInt32LE(end + 16);
    const entries = new Map();
    for (let index = 0; index < count; index++) {
        if (data.readUInt32LE(offset) !== 0x02014b50) throw new Error("The archive is damaged.");
        const method = data.readUInt16LE(offset + 10);
        const packedSize = data.readUInt32LE(offset + 20);
        const nameLength = data.readUInt16LE(offset + 28);
        const extraLength = data.readUInt16LE(offset + 30);
        const commentLength = data.readUInt16LE(offset + 32);
        const local = data.readUInt32LE(offset + 42);
        const name = data.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");
        const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
        const packed = data.subarray(start, start + packedSize);
        entries.set(name, method === 8 ? inflateRawSync(packed) : packed);
        offset += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
}

export function checkPackageZip(data, version) {
    const prefix = `${definitions.plugin.name}/`;
    const entries = readZip(data);
    const problems = [];
    const names = [...entries.keys()].filter(name => !name.endsWith("/"));
    for (const name of names) if (!name.startsWith(prefix)) problems.push(`${name} is outside the plugin folder`);
    const inside = names.filter(name => name.startsWith(prefix)).map(name => name.slice(prefix.length));
    for (const name of disallowedEntries(inside)) problems.push(`${name} is not allowed in the plugin package`);
    const manifestData = entries.get(`${prefix}${definitions.package.manifestFile}`);
    if (!manifestData) problems.push(`${definitions.package.manifestFile} is missing`);
    else {
        const manifest = JSON.parse(manifestData.toString("utf8"));
        if (manifest.version !== version) problems.push(`the manifest says ${manifest.version}, not ${version}`);
        const listed = new Set(manifest.files.map(file => file.path));
        for (const file of manifest.files) {
            const content = entries.get(prefix + file.path);
            if (!content) problems.push(`${file.path} is listed but missing`);
            else if (createHash("sha256").update(content).digest("hex") !== file.sha256) problems.push(`${file.path} does not match the manifest`);
            if (!isPackageFile(file.path)) problems.push(`${file.path} is listed but not allowed`);
        }
        for (const name of inside) if (name !== definitions.package.manifestFile && !listed.has(name)) problems.push(`${name} is not in the manifest`);
    }
    return problems;
}
const definitions = JSON.parse(readFileSync(join(root, "scripts", "definitions.json"), "utf8"));
const verifyOnly = process.argv.indexOf("--verify");
if (verifyOnly > 0) {
    const problems = checkPackageZip(readFileSync(process.argv[verifyOnly + 1]), process.argv[verifyOnly + 2] ?? /PLUGIN_VERSION = "([^"]+)"/.exec(readFileSync(join(root, "src", "constants.ts"), "utf8"))[1]);
    for (const problem of problems) console.error(`Not allowed: ${problem}`);
    console.log(problems.length ? "The plugin package is NOT valid." : "The plugin package is valid.");
    process.exit(problems.length ? 1 : 0);
}
const read = path => readFileSync(join(root, path), "utf8");

const versions = {
    "src/constants.ts": /PLUGIN_VERSION = "([^"]+)"/.exec(read("src/constants.ts"))?.[1],
    "version.json": JSON.parse(read("version.json")).version,
    "installer/Cargo.toml": /^version = "([^"]+)"/m.exec(read("installer/Cargo.toml"))?.[1]
};
const version = versions["src/constants.ts"];
for (const [file, found] of Object.entries(versions)) {
    if (found !== version) throw new Error(`${file} says ${found}, but src/constants.ts says ${version}.`);
}

execFileSync(process.execPath, [join(root, "scripts", "build-scripts.mjs"), "--check"], { stdio: "inherit" });
execFileSync(process.execPath, [join(root, "scripts", "build-privacy.mjs"), "--check"], { stdio: "inherit" });
const home = homedir();
const cargoHome = process.env.CARGO_HOME ?? join(home, ".cargo");
const shortCargoHome = process.platform === "win32" ? execFileSync("cmd.exe", ["/d", "/c", "for %I in (.) do @echo %~sI"], { cwd: cargoHome, encoding: "utf8" }).trim() : cargoHome;
const trimmed = process.platform === "win32" ? [cargoHome, shortCargoHome].filter(folder => !/\s/.test(folder)).map(folder => `/d1trimfile:${folder}\\`) : [];
const buildEnvironment = {
    ...process.env,
    CARGO_ENCODED_RUSTFLAGS: [[home, "home"], [cargoHome, "cargo"], [resolve(root), "source"]].map(([from, to]) => `--remap-path-prefix=${from}=${to}`).join("\x1f"),
    CFLAGS: [process.env.CFLAGS, ...trimmed].filter(Boolean).join(" ")
};

if (!process.argv.includes("--skip-installer")) execFileSync("cargo", ["build", "--release", "--locked"], { cwd: join(root, "installer"), stdio: "inherit", env: buildEnvironment });

function zip(entries) {
    const locals = [];
    const centrals = [];
    let offset = 0;
    const time = ((12 << 11) | (0 << 5)) & 0xffff;
    const date = (((2026 - 1980) << 9) | (12 << 5) | 21) & 0xffff;
    for (const [name, data] of entries) {
        const nameBytes = Buffer.from(name, "utf8");
        const packed = deflateRawSync(data, { level: 9 });
        const crc = crc32(data);
        const header = Buffer.alloc(30);
        header.writeUInt32LE(0x04034b50, 0);
        header.writeUInt16LE(20, 4);
        header.writeUInt16LE(0x0800, 6);
        header.writeUInt16LE(8, 8);
        header.writeUInt16LE(time, 10);
        header.writeUInt16LE(date, 12);
        header.writeUInt32LE(crc, 14);
        header.writeUInt32LE(packed.length, 18);
        header.writeUInt32LE(data.length, 22);
        header.writeUInt16LE(nameBytes.length, 26);
        locals.push(header, nameBytes, packed);
        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0x0800, 8);
        central.writeUInt16LE(8, 10);
        central.writeUInt16LE(time, 12);
        central.writeUInt16LE(date, 14);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(packed.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(nameBytes.length, 28);
        central.writeUInt32LE(offset, 42);
        centrals.push(central, nameBytes);
        offset += header.length + nameBytes.length + packed.length;
    }
    const directory = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, directory, end]);
}

const output = join(root, "release", version);
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

const name = definitions.plugin.name;
const manifest = packageManifest(root);
const entries = manifest.files.map(file => [`${name}/${file.path}`, readFileSync(join(root, file.path))]);
entries.push([`${name}/${definitions.package.manifestFile}`, Buffer.from(JSON.stringify(manifest, null, 2))]);
const archive = zip(entries);
const problems = checkPackageZip(archive, version);
if (problems.length) throw new Error(`The plugin package contains files that are not allowed:\n${problems.join("\n")}`);
writeFileSync(join(output, definitions.plugin.releaseAsset), archive);
console.log(`Plugin package: ${manifest.files.length} files, checked against the allowlist.`);
for (const script of ["setup.ps1", "update.ps1", "uninstall.ps1"]) copyFileSync(join(root, script), join(output, script));
if (!process.argv.includes("--skip-installer")) copyFileSync(join(root, "installer", "target", "release", definitions.plugin.setupAsset), join(output, definitions.plugin.setupAsset));

const traces = localTraces(cargoHome, shortCargoHome, resolve(root));
const leaking = [
    ...readdirSync(output).filter(file => findTraces(readFileSync(join(output, file)), traces).length),
    ...[...readZip(archive)].filter(([, content]) => findTraces(content, traces).length).map(([file]) => file)
];
if (leaking.length) {
    rmSync(output, { recursive: true, force: true });
    throw new Error(`These release files contain folder paths of this computer: ${leaking.join(", ")}`);
}
const contents = [...readdirSync(output).map(file => [file, readFileSync(join(output, file))]), ...readZip(archive)];
const personal = contents.flatMap(([file, content]) => findPrivateData(content).map(found => `${file}: ${found}`));
if (personal.length) {
    rmSync(output, { recursive: true, force: true });
    throw new Error(`These release files contain e-mail addresses or keys:\n${personal.join("\n")}`);
}
console.log(`No release file contains folder paths of this computer, e-mail addresses or keys (${contents.length} files checked).`);

const sums = readdirSync(output).filter(file => file !== definitions.plugin.checksumAsset).sort().map(file => `${createHash("sha256").update(readFileSync(join(output, file))).digest("hex")}  ${file}`);
writeFileSync(join(output, definitions.plugin.checksumAsset), `${sums.join("\n")}\n`);
console.log(`Release ${version} is in ${output}`);
for (const line of sums) console.log(`  ${line}`);
