// Nexus Realm
// File: export/formats/xlsx.ts
// Purpose: Excel workbook with messages, people and export details.

import { t } from "../../i18n";
import { type ExportContext, type Exporter, xmlText } from "../context";
import type { Output } from "../output";
import { openZip } from "../zip";
import { TABLE_COLUMNS, tableRow } from "./data";
import { describeScope } from "./text";

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE_RELS = "http://schemas.openxmlformats.org/package/2006/relationships";
const CONTENT = "application/vnd.openxmlformats-officedocument.spreadsheetml";
const MAX_CELL = 32_767;
const MAX_ROWS = 1_048_576;
const SHEET_NAMES = ["Messages", "People", "Export"];
const DATE_COLUMNS = new Set(["timestamp", "edited"]);
const WIDTHS: Record<string, number> = {
    content: 70, forwarded_content: 50, attachments: 40, embeds: 40, link: 40, value: 50,
    message_id: 21, author_id: 21, reply_to: 21, author: 20, username: 20, timestamp: 19, edited: 19
};

const STYLES = [
    `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd\\ hh:mm:ss"/></numFmts>`,
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>',
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4752C4"/><bgColor indexed="64"/></patternFill></fill></fills>',
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>',
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs></styleSheet>'
].join("");

function excelDate(iso: string): number {
    const date = new Date(iso);
    return (date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000 + 25_569;
}

function textCell(value: string, style: number): string {
    if (!value) return `<c s="${style}"/>`;
    const text = value.length > MAX_CELL ? `${value.slice(0, MAX_CELL - 1)}…` : value;
    return `<c s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlText(text)}</t></is></c>`;
}

async function sheet(columns: string[], rows: Iterable<(string | number)[]>, tick: ExportContext["tick"], output: Output): Promise<void> {
    const widths = columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${WIDTHS[c] ?? 16}" customWidth="1"/>`).join("");
    await output.write(`${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData><row>${columns.map(c => textCell(c, 1)).join("")}</row>`);
    let count = 1;
    for (const row of rows) {
        count++;
        await output.write(`<row>${row.map((value, i) => {
            if (typeof value === "number") return `<c s="2"><v>${value}</v></c>`;
            return value && DATE_COLUMNS.has(columns[i]) ? `<c s="3"><v>${excelDate(value)}</v></c>` : textCell(value, 2);
        }).join("")}</row>`);
        await tick();
    }
    await output.write(`</sheetData><autoFilter ref="A1:${String.fromCharCode(64 + columns.length)}${count}"/></worksheet>`);
}

export const exportXlsx: Exporter = async (doc, { tick, pause }, output) => {
    if (doc.messages.length >= MAX_ROWS) throw new Error(t("chatTooLarge"));
    const sheets: ((entry: Output) => Promise<void>)[] = [
        entry => sheet(TABLE_COLUMNS, (function* () {
            for (const message of doc.messages) yield tableRow(message);
        })(), tick, entry),
        entry => sheet(["author_id", "author", "username", "bot", "messages"], doc.participants.map(p => [p.id, p.displayName, p.username, p.bot ? "yes" : "", p.messageCount]), pause, entry),
        entry => sheet(["field", "value"], [
            ["Channel", doc.channel.name], ["Channel ID", doc.channel.id], ["Server", doc.channel.guildName ?? ""],
            ["Exported at", doc.exportedAt], ["Scope", describeScope(doc)], ["Messages", doc.messageCount]
        ], pause, entry)
    ];
    const overrides = SHEET_NAMES.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CONTENT}.worksheet+xml"/>`).join("");
    const relations = SHEET_NAMES.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${RELS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("");
    const entries = SHEET_NAMES.map((name, i) => `<sheet name="${name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("");
    const zip = openZip(output.write, pause);
    for (const { path, parts } of [
        { path: "[Content_Types].xml", parts: [`${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CONTENT}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CONTENT}.styles+xml"/>${overrides}</Types>`] },
        { path: "_rels/.rels", parts: [`${XML}<Relationships xmlns="${PACKAGE_RELS}"><Relationship Id="rId1" Type="${RELS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`] },
        { path: "xl/workbook.xml", parts: [`${XML}<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets>${entries}</sheets></workbook>`] },
        { path: "xl/_rels/workbook.xml.rels", parts: [`${XML}<Relationships xmlns="${PACKAGE_RELS}">${relations}<Relationship Id="rId9" Type="${RELS}/styles" Target="styles.xml"/></Relationships>`] },
        { path: "xl/styles.xml", parts: [STYLES] }
    ]) await zip.add({ path, blocks: parts });
    for (const [i, write] of sheets.entries()) {
        const entry = zip.open(`xl/worksheets/sheet${i + 1}.xml`);
        await write(entry);
        await entry.close();
    }
    await zip.end();
};
