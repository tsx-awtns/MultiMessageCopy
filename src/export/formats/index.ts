// Nexus Realm
// File: export/formats/index.ts
// Purpose: Registry of all export formats.

import { Native } from "../../nativeBridge";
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
    hint: string;
    mime: string;
    run: Exporter;
    unavailable?: string;
}

export const EXPORT_FORMATS: Record<string, ExportFormat> = {
    html: { label: "HTML", hint: "Web page with search", mime: "text/html", run: exportHtml },
    pdf: { label: "PDF", hint: "Read and print", mime: "application/pdf", run: exportPdf, unavailable: Native ? undefined : "Desktop app only" },
    docx: { label: "Word", hint: "Editable document", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", run: exportDocx },
    xlsx: { label: "Excel", hint: "Filterable table", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", run: exportXlsx },
    json: { label: "JSON", hint: "Every detail", mime: "application/json", run: exportJson },
    sql: { label: "SQL", hint: "Database tables", mime: "application/sql", run: exportSql },
    csv: { label: "CSV", hint: "Simple table", mime: "text/csv", run: exportCsv },
    md: { label: "Markdown", hint: "For notes and wikis", mime: "text/markdown", run: exportMarkdown },
    txt: { label: "Text", hint: "Plain and small", mime: "text/plain", run: exportTxt },
    xml: { label: "XML", hint: "Structured data", mime: "application/xml", run: exportXml },
    jsonl: { label: "JSON Lines", hint: "One message per line", mime: "application/x-ndjson", run: exportJsonLines }
};
