// Nexus Realm
// File: private-paths.mjs
// Purpose: Finds folder paths, the user name of the build computer, e-mail addresses and keys in release files.

import { homedir, userInfo } from "node:os";
import { basename } from "node:path";

export function localTraces(...folders) {
    const names = new Set([userInfo().username, basename(homedir())]);
    return [homedir(), ...folders, ...[...names].flatMap(name => [`\\Users\\${name}\\`, `/home/${name}/`])];
}

const PUBLIC_ADDRESSES = [/@users\.noreply\.github\.com$/, /^noreply@/, /@example\.(com|org)$/, /^appro@openssl\.org$/];
const ADDRESS = /[a-z0-9][a-z0-9._%+-]{0,63}@(?:[a-z0-9-]{2,63}\.)+(?:com|org|net|de|eu|io|dev|me|info|at|ch|uk|xyz|app)(?![a-z0-9-])/g;
const KEYS = [
    /\bsk-[\w-]{20,}/, /\bgh[pousr]_\w{30,}/, /\bgithub_pat_\w{30,}/, /\bAKIA[0-9A-Z]{16}\b/, /\bAIza[\w-]{35}\b/, /\bxox[abprs]-[\w-]{20,}/,
    /\b(?:mfa\.[\w-]{60,}|[MNO][\w-]{23,27}\.[\w-]{6}\.[\w-]{27,})/, /-----BEGIN [A-Z ]*PRIVATE KEY-----\s+[A-Za-z0-9+/=]{40}/
];

export function findPrivateData(data) {
    const contents = [data.toString("utf8"), data.toString("utf16le"), data.subarray(1).toString("utf16le")];
    const addresses = contents.flatMap(text => text.toLowerCase().match(ADDRESS) ?? []).filter(address => !PUBLIC_ADDRESSES.some(known => known.test(address)));
    return [...new Set(addresses), ...KEYS.filter(key => contents.some(text => key.test(text))).map(key => `a key like ${key.source.slice(0, 24)}`)];
}

export function findTraces(data, traces) {
    const contents = [data.toString("latin1"), data.toString("utf8"), data.toString("utf16le"), data.subarray(1).toString("utf16le")].map(text => text.toLowerCase().replaceAll("\\\\", "/").replaceAll("\\", "/"));
    return traces.filter(trace => contents.some(text => text.includes(trace.toLowerCase().replaceAll("\\", "/"))));
}
