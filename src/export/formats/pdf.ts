// Nexus Realm
// File: export/formats/pdf.ts
// Purpose: PDF export rendered by an isolated window in the desktop app.

import { t } from "../../i18n";
import { Native } from "../../nativeBridge";
import type { Exporter } from "../context";
import { renderPrintHtml } from "./html";

export const exportPdf: Exporter = async (doc, context) => {
    if (!Native) throw new Error(t("desktopOnly"));
    const result = await Native.renderPdf(await renderPrintHtml(doc, context));
    if (!result.ok) throw new Error(result.error);
    return [new Uint8Array(result.value)];
};
