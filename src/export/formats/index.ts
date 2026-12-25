// Nexus Realm
// File: export/formats/index.ts
// Purpose: Registry of all export formats.

import { getCapabilities, getClient } from "../../client";
import type { TextKey } from "../../i18n/en";
import type { Exporter } from "../context";
import { exportCsv, exportJson, exportJsonLines, exportXml } from "./data";
import { exportDocx } from "./docx";
import { exportHtml } from "./html";
import { exportPdf } from "./pdf";
import { exportSql } from "./sql";
import { exportMarkdown, exportTxt } from "./text";
import { exportXlsx } from "./xlsx";

export interface ExportFormat {
    label: string;
    hint: TextKey;
    mime: string;
    run: Exporter;
    unavailable?: TextKey;
    direct?: boolean;
}

export const EXPORT_FORMATS: Record<string, ExportFormat> = {
    html: { label: "HTML", hint: "hintHtml", mime: "text/html", run: exportHtml },
    pdf: { label: "PDF", hint: "hintPdf", mime: "application/pdf", run: exportPdf, direct: true, unavailable: getCapabilities().pdf ? undefined : getClient().app === "Discord Web" ? "pdfBrowser" : "desktopOnly" },
    docx: { label: "Word", hint: "hintDocx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", run: exportDocx, direct: true },
    xlsx: { label: "Excel", hint: "hintXlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", run: exportXlsx },
    json: { label: "JSON", hint: "hintJson", mime: "application/json", run: exportJson },
    sql: { label: "SQL", hint: "hintSql", mime: "application/sql", run: exportSql },
    csv: { label: "CSV", hint: "hintCsv", mime: "text/csv", run: exportCsv },
    md: { label: "Markdown", hint: "hintMd", mime: "text/markdown", run: exportMarkdown },
    txt: { label: "Text", hint: "hintTxt", mime: "text/plain", run: exportTxt },
    xml: { label: "XML", hint: "hintXml", mime: "application/xml", run: exportXml },
    jsonl: { label: "JSON Lines", hint: "hintJsonl", mime: "application/x-ndjson", run: exportJsonLines }
};
