// Nexus Realm
// File: build-privacy.mjs
// Purpose: Turns the privacy texts in privacy/ into the module of the plugin and the documents people read on GitHub.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = path => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const { version, date, original, languages } = JSON.parse(read("privacy/document.json"));
const texts = Object.fromEntries(languages.map(language => [language, JSON.parse(read(`privacy/${language}.json`))]));

const shape = part => part.sections.map(section => `${section.id}:${section.blocks.map(block => block.p ? "p" : `ul${block.ul.length}`).join(",")}`).join(" ");
for (const [language, text] of Object.entries(texts)) {
    for (const part of ["policy", "setup"]) {
        if (text.basedOn === version && shape(text[part]) !== shape(texts[original][part])) throw new Error(`privacy/${language}.json: ${part} does not have the same sections as privacy/${original}.json.`);
    }
    if (/[<>]|https?:/.test(JSON.stringify(text))) throw new Error(`privacy/${language}.json must only contain plain text.`);
}

const versionLine = language => (language === original ? "Version {0}" : JSON.parse(read(`installer/languages/${language}.json`))["Version {0}"]).replace("{0}", version);
const documentPath = language => language === original ? "PRIVACY.md" : `docs/privacy/${language}.md`;
const literal = value => Array.isArray(value)
    ? `[${value.map(literal).join(", ")}]`
    : typeof value === "object" ? `{ ${Object.entries(value).map(([key, item]) => `${key}: ${literal(item)}`).join(", ")} }` : JSON.stringify(value);

const escape = text => text.replace(/([*_`])/g, "\\$1");

function markdown(language) {
    const { policy, note } = texts[language];
    const links = language === original
        ? languages.filter(other => other !== original).map(other => `[${texts[other].name}](${documentPath(other)})`)
        : [`[${texts[original].name}](../../${documentPath(original)})`];
    const body = policy.sections.flatMap(({ title, blocks }) => [`## ${title}`, ...blocks.map(block => block.p ? escape(block.p) : block.ul.map(item => `- ${escape(item)}`).join("\n"))]);
    return `${[`# MultiMessageCopy: ${policy.title}`, `${versionLine(language)} · ${date}`, links.join(" · "), escape(policy.intro), ...body, "---", note.replace("{0}", `\`privacy/${language}.json\``)].join("\n\n")}\n`;
}

const policies = Object.fromEntries(Object.entries(texts).map(([language, { basedOn, policy }]) => [language, { basedOn, ...policy }]));
const source = `// Nexus Realm
// File: privacy/documents.ts
// Purpose: The privacy policy, generated from privacy/*.json by scripts/build-privacy.mjs.

export type PolicyBlock = { p: string; ul?: undefined; } | { ul: string[]; p?: undefined; };

export interface Policy {
    basedOn: string;
    title: string;
    intro: string;
    sections: { id: string; title: string; blocks: PolicyBlock[]; }[];
}

export const POLICY_VERSION = ${JSON.stringify(version)};
export const POLICY_DATE = ${JSON.stringify(date)};
export const POLICY_ORIGINAL = ${JSON.stringify(original)};

export const POLICIES: Record<string, Policy> = {
${Object.entries(policies).map(([language, policy]) => `    ${JSON.stringify(language)}: ${literal(policy)}`).join(",\n")}
};
`;

const outputs = { "src/privacy/documents.ts": source, ...Object.fromEntries(languages.map(language => [documentPath(language), markdown(language)])) };
let outdated = 0;
for (const [path, text] of Object.entries(outputs)) {
    if (process.argv.includes("--check")) {
        let current = "";
        try {
            current = read(path);
        } catch { }
        outdated += Number(current !== text);
        continue;
    }
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
}
if (outdated) {
    console.error(`${outdated} privacy documents are out of date. Run: node scripts/build-privacy.mjs`);
    process.exit(1);
}
console.log(process.argv.includes("--check") ? "Privacy documents are up to date." : "Privacy documents were written.");
