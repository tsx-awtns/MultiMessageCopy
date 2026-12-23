// Nexus Realm
// File: export/formats/pdf.ts
// Purpose: PDF export rendered by an isolated window in the desktop app.

import { t } from "../../i18n";
import { Native } from "../../nativeBridge";
import type { Exporter } from "../context";
import { renderPrintHtml } from "./html";

export const exportPdf: Exporter = async (doc, context) => {
    if (!Native) throw new Error(t("desktopOnly"));
    const { html, pictures } = await renderPrintHtml(doc, context);
    const files = await context.loadPictures(pictures);
    const result = await Native.renderPdf(html, files.map(([url, { data, contentType }]) => ({ url, data, contentType })));
    if (!result.ok) throw new Error(result.error);
    return [new Uint8Array(result.value)];
};
