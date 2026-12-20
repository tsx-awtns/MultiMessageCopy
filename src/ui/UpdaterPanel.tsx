// Nexus Realm
// File: ui/UpdaterPanel.tsx
// Purpose: Manual update buttons and compatibility status in the plugin settings.

import { PLUGIN_VERSION, REPO_URL } from "../constants";
import { t } from "../i18n";
import { Native } from "../nativeBridge";
import { getMissingCapabilities } from "../platform";
import { canInstallUpdates, checkForUpdate } from "../updater";
import { Button, ErrorBoundary, Link, useAwaiter, useState } from "../vencord";
import { startInstall } from "./updateDialog";

function Panel() {
    const [attempt, setAttempt] = useState(0);
    const [info, error, pending] = useAwaiter(checkForUpdate, { fallbackValue: null, deps: [attempt] });
    const [installation] = useAwaiter(async () => Native?.getInstallation(), { fallbackValue: undefined });
    const missing = getMissingCapabilities();
    const status = pending ? `${t("checking")}…`
        : error ? t("checkFailed")
            : info?.available ? t("updateAvailable", { version: info.version }) : t("upToDate");

    return (
        <div className="mmc-updater">
            <p><strong>MultiMessageCopy {PLUGIN_VERSION}</strong>{installation && ` · ${installation.mod} ${installation.modVersion}`}<br />{status}</p>
            {info?.available && info.changelog && <small>{info.changelog}</small>}
            <div className="mmc-row">
                <Button size="small" variant={info?.available ? "secondary" : "primary"} disabled={pending} onClick={() => setAttempt(n => n + 1)}>{t("checkUpdates")}</Button>
                {info?.available && canInstallUpdates && <Button size="small" onClick={startInstall}>{t("updateNow")}</Button>}
                <Link href={REPO_URL}>GitHub</Link>
            </div>
            <small>{missing.length
                ? `${t("incompatible")} (${missing.join(", ")})`
                : t("compatible")}</small>
        </div>
    );
}

export const UpdaterPanel = ErrorBoundary.wrap(Panel, { noop: true });
