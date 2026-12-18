// Nexus Realm
// File: ui/UpdaterPanel.tsx
// Purpose: Manual update buttons and compatibility status in the plugin settings.

import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Link } from "@components/Link";
import { useAwaiter } from "@utils/react";
import { useState } from "@webpack/common";

import { PLUGIN_VERSION, REPO_URL } from "../constants";
import { getMissingCapabilities } from "../platform";
import { canInstallUpdates, checkForUpdate } from "../updater";
import { startInstall } from "./updateDialog";

function Panel() {
    const [attempt, setAttempt] = useState(0);
    const [info, error, pending] = useAwaiter(checkForUpdate, { fallbackValue: null, deps: [attempt] });
    const missing = getMissingCapabilities();
    const status = pending ? "Checking for updates…"
        : error ? `The check failed. ${error instanceof Error ? error.message : ""}`
            : info?.available ? `Version ${info.version} is available.` : "You have the newest version.";

    return (
        <div className="mmc-updater">
            <p><strong>MultiMessageCopy {PLUGIN_VERSION}</strong><br />{status}</p>
            {info?.available && info.changelog && <small>{info.changelog}</small>}
            <div className="mmc-row">
                <Button size="small" variant={info?.available ? "secondary" : "primary"} disabled={pending} onClick={() => setAttempt(n => n + 1)}>Check now</Button>
                {info?.available && canInstallUpdates && <Button size="small" onClick={startInstall}>Update now</Button>}
                <Link href={REPO_URL}>GitHub</Link>
            </div>
            <small>{missing.length
                ? `This Discord version does not provide: ${missing.join(", ")}. Some functions will not work until Vencord or the plugin is updated.`
                : "Compatible with this Discord client."}</small>
        </div>
    );
}

export const UpdaterPanel = ErrorBoundary.wrap(Panel, { noop: true });
