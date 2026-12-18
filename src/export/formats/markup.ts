// Nexus Realm
// File: export/formats/markup.ts
// Purpose: Converts Discord Markdown to escaped HTML.

import { formatDate } from "../../core/text";
import type { MentionNames } from "../../types";
import { xmlText } from "../context";

export interface MarkupOptions {
    names: MentionNames;
    emoji(id: string, animated: boolean): string;
}

const INLINE = new RegExp([
    "(?<tick>``?)(?<code>[^`]+)\\k<tick>",
    "\\\\(?<escaped>[^\\w\\s])",
    "<(?<mention>@!?|#|@&)(?<mentionId>\\d+)>",
    "<(?<animated>a?):(?<emoji>\\w{1,32}):(?<emojiId>\\d+)>",
    "<t:(?<unix>-?\\d{1,13})(?::[a-zA-Z])?>",
    "<\\/(?<command>[^:>]{1,100}):\\d+>",
    "\\[(?<label>[^\\]\\n]+)\\]\\(<?(?<target>https?:\\/\\/[^\\s<>]+?)>?\\)",
    "<(?<bracketed>https?:\\/\\/[^\\s<>]+)>",
    "(?<url>https?:\\/\\/[^\\s<>]+)",
    "\\*\\*(?<bold>[^]+?)\\*\\*(?!\\*)",
    "__(?<underline>[^]+?)__(?!_)",
    "~~(?<strike>[^]+?)~~",
    "\\|\\|(?<spoiler>[^]+?)\\|\\|",
    "\\*(?<italic>[^\\s*](?:[^*]*[^\\s*])?)\\*",
    "(?<!\\w)_(?<italic2>[^_]+)_(?!\\w)"
].join("|"), "g");

export function link(url: string, label: string): string {
    return /^https?:\/\//i.test(url)
        ? `<a href="${xmlText(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
        : label;
}

function splitUrl(raw: string): [string, string] {
    let end = raw.length;
    while (end > 0) {
        const current = raw.slice(0, end);
        const unbalanced = current.endsWith(")") && current.split(")").length > current.split("(").length;
        if (!/[.,:;!?'"*~|]$/.test(current) && !unbalanced) break;
        end--;
    }
    return [raw.slice(0, end), raw.slice(end)];
}

function inline(text: string, options: MarkupOptions, depth = 0): string {
    if (depth > 8) return xmlText(text);
    const nested = (value: string) => inline(value, options, depth + 1);
    const tag = (name: string, value: string) => `<${name}>${nested(value)}</${name}>`;
    const mention = (label: string) => `<span class="mention">${xmlText(label)}</span>`;
    let html = "";
    let position = 0;
    for (const match of text.matchAll(INLINE)) {
        const g = match.groups!;
        html += xmlText(text.slice(position, match.index));
        position = match.index + match[0].length;
        if (g.code) html += `<code>${xmlText(g.code)}</code>`;
        else if (g.escaped) html += xmlText(g.escaped);
        else if (g.mention) {
            const source = g.mention === "#" ? options.names.channels : g.mention === "@&" ? options.names.roles : options.names.users;
            html += mention(`${g.mention[0]}${source[g.mentionId] ?? g.mentionId}`);
        } else if (g.emoji) html += `<img class="emoji" src="${xmlText(options.emoji(g.emojiId, g.animated === "a"))}" alt=":${g.emoji}:" title=":${g.emoji}:">`;
        else if (g.unix) html += `<time>${xmlText(formatDate(new Date(Number(g.unix) * 1000), "DD.MM.YYYY HH:mm"))}</time>`;
        else if (g.command) html += mention(`/${g.command}`);
        else if (g.target) html += link(g.target, nested(g.label));
        else if (g.bracketed) html += link(g.bracketed, xmlText(g.bracketed));
        else if (g.url) {
            const [url, rest] = splitUrl(g.url);
            html += link(url, xmlText(url)) + nested(rest);
        } else if (g.bold) html += tag("strong", g.bold);
        else if (g.underline) html += tag("u", g.underline);
        else if (g.strike) html += tag("s", g.strike);
        else if (g.spoiler) html += `<span class="spoiler" tabindex="0" role="button">${nested(g.spoiler)}</span>`;
        else html += tag("em", g.italic ?? g.italic2);
    }
    return html + xmlText(text.slice(position));
}

function blocks(text: string, options: MarkupOptions): string {
    const output: string[] = [];
    let plain: string[] = [];
    let quoted: string[] = [];
    const flush = () => {
        if (plain.length) output.push(`<div>${inline(plain.join("\n"), options)}</div>`);
        if (quoted.length) output.push(`<blockquote>${blocks(quoted.join("\n"), options)}</blockquote>`);
        plain = [];
        quoted = [];
    };
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const heading = /^(#{1,3}|-#) +(\S.*)$/.exec(line);
        const item = /^(\s*)(?:[-*]|(\d{1,9})\.) +(\S.*)$/.exec(line);
        if (line.startsWith(">>> ")) {
            flush();
            quoted = [line.slice(4), ...lines.slice(i + 1)];
            break;
        }
        if (line.startsWith("> ")) {
            if (plain.length) flush();
            quoted.push(line.slice(2));
        } else if (heading) {
            flush();
            output.push(`<div class="${heading[1] === "-#" ? "small" : `h${heading[1].length}`}">${inline(heading[2], options)}</div>`);
        } else if (item) {
            flush();
            output.push(`<div class="item${item[1].length > 1 ? " deep" : ""}"><span>${item[2] ? `${item[2]}.` : "•"}</span><div>${inline(item[3], options)}</div></div>`);
        } else {
            if (quoted.length) flush();
            plain.push(line);
        }
    }
    flush();
    return output.join("");
}

export function toHtml(text: string, options: MarkupOptions): string {
    return text.split(/(```[^]+?```)/).map(part => {
        const block = /^```(?:[\w+#.-]{1,20}\n)?([^]+?)```$/.exec(part);
        if (block) return `<pre><code>${xmlText(block[1].replace(/^\n+|\n+$/g, ""))}</code></pre>`;
        const trimmed = part.replace(/^\n|\n$/g, "");
        return trimmed ? blocks(trimmed, options) : "";
    }).join("");
}
