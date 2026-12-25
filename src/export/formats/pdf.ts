// Nexus Realm
// File: export/formats/pdf.ts
// Purpose: PDF export. The page is written to the disk and printed by an isolated window of the desktop app.

import { t } from "../../i18n";
import type { Exporter } from "../context";
import { openStage } from "../output";
import { writePrintHtml } from "./html";

const PAGE = "page";

export const exportPdf: Exporter = async (doc, context) => {
    const { target } = context;
    if (!target?.print) throw new Error(t("desktopOnly"));
    const page = await openStage(target, PAGE);
    try {
        const pictures = await writePrintHtml(doc, context, page);
        await page.close();
        await target.print(PAGE, await context.loadPictures(pictures));
    } finally {
        await target.drop(PAGE).catch(() => { });
    }
};
