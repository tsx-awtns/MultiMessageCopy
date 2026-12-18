// Nexus Realm
// File: ui/exportDialog.ts
// Purpose: Export options, live progress and the result of an export.

import { saveFile } from "@utils/web";

import { CancelledError } from "../core/history";
import { formatDuration, formatSize, plural } from "../core/text";
import { EXPORT_FORMATS } from "../export/formats";
import { type ExportProgress, type ExportRequest, runExport } from "../export/runner";
import { describeChannel } from "../platform";
import settings from "../settings";
import type { ChatMessage } from "../types";
import { openDialog } from "./dialog";
import { button, checkbox, h, icon, select } from "./dom";
import { playSound } from "./sound";
import { toast } from "./toast";

const RANGES: Record<string, string> = { all: "Whole chat", last7: "Last 7 days", last30: "Last 30 days", last365: "Last year", custom: "Choose dates" };
const SPEEDS = { careful: "Careful", balanced: "Balanced", fast: "Fast" };

let running: AbortController | null = null;

export function cancelExport() {
    running?.abort();
}

const note = (text: string, error = false) => h("div", `mmc-note${error ? " mmc-note-error" : ""}`, {}, icon(error ? "warning" : "info", 18), h("p", "", {}, text));

function parseDay(value: string, endOfDay: boolean): Date | undefined {
    if (!value) return undefined;
    const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00"}`);
    return Number.isNaN(date.getTime()) ? undefined : date;
}

function openProgress(request: ExportRequest) {
    const control = new AbortController();
    running = control;
    const startedAt = performance.now();
    let finishEarly = false;
    let finished = false;

    const title = h("div", "mmc-progress-title", { attrs: { "aria-live": "polite" } }, "Starting");
    const detail = h("div", "mmc-footnote");
    const bar = h("div", "mmc-progress-bar");
    const track = h("div", "mmc-progress-track", { attrs: { role: "progressbar", "aria-label": "Export progress", "aria-valuemin": "0", "aria-valuemax": "100" } }, bar);
    const box = h("div", "mmc-progress", {}, title, track, detail);
    const [count, speed, elapsed] = ["0", "-", "00:00"].map(text => h("dd", "", {}, text));
    const facts = h("dl", "mmc-facts", {}, ...([["Messages", count], ["Per second", speed], ["Time", elapsed]] as const).map(([label, value]) => h("div", "", {}, h("dt", "", {}, label), value)));
    const result = h("div", "mmc-field");

    const stop = button({
        label: "Stop and save", title: "Finish now with the messages loaded so far",
        onClick() {
            finishEarly = true;
            stop.disabled = true;
        }
    });
    const cancel = button({
        label: "Cancel", kind: "danger",
        onClick() {
            control.abort();
            dialog.close();
        }
    });
    stop.hidden = Boolean(request.messages);

    const dialog = openDialog({
        title: "Export",
        subtitle: describeChannel(request.channelId).name,
        body: [box, facts, result],
        actions: [stop, cancel],
        beforeClose() {
            if (!finished) toast("The export is still running. Use Cancel to stop it.", "info");
            return finished;
        },
        onClose() {
            clearInterval(clock);
            if (!finished) control.abort();
            if (running === control) running = null;
        }
    });

    let historyMessages = 0;
    const clock = setInterval(() => {
        const seconds = (performance.now() - startedAt) / 1000;
        elapsed.textContent = formatDuration(seconds);
        if (historyMessages && seconds >= 1) speed.textContent = Math.round(historyMessages / seconds).toLocaleString();
    }, 500);

    const onProgress = (progress: ExportProgress) => {
        title.textContent = progress.text;
        detail.textContent = progress.detail;
        count.textContent = progress.messages.toLocaleString();
        bar.style.setProperty("--mmc-progress", String(progress.fraction));
        track.setAttribute("aria-valuenow", String(Math.round(progress.fraction * 100)));
        if (progress.stage === "history") historyMessages = progress.messages;
        else {
            historyMessages = 0;
            stop.hidden = true;
        }
    };
    const finish = (state: "done" | "error", text: string) => {
        finished = true;
        clearInterval(clock);
        running = null;
        box.dataset.state = state;
        title.textContent = text;
        bar.style.setProperty("--mmc-progress", "1");
        playSound(state === "done" ? "copy" : "error");
        stop.remove();
    };
    const close = (label: string) => button({ label, kind: "primary", onClick: dialog.close });

    runExport(request, { signal: control.signal, finishEarly: () => finishEarly }, onProgress).then(outcome => {
        if (control.signal.aborted) return;
        saveFile(outcome.file);
        finish("done", outcome.complete ? "Export finished" : "Export saved, but not complete");
        detail.textContent = `${outcome.file.name} (${formatSize(outcome.file.size)})`;
        count.textContent = outcome.messages.toLocaleString();
        result.append(...outcome.warnings.map(text => note(text, true)));
        cancel.replaceWith(button({ label: "Save again", icon: "download", onClick: () => saveFile(outcome.file) }), close("Done"));
    }).catch(error => {
        if (error instanceof CancelledError || control.signal.aborted) return;
        finish("error", "Export failed");
        detail.textContent = "";
        result.append(note(error instanceof Error ? error.message : String(error), true));
        cancel.replaceWith(button({
            label: "Try again", icon: "refresh",
            onClick() {
                dialog.close();
                openProgress(request);
            }
        }), close("Close"));
    });
}

export function openExportDialog({ channelId, messages }: { channelId: string; messages?: ChatMessage[]; }) {
    if (running) return toast("An export is already running.", "info");
    const saved = settings.store.lastExportFormats?.filter(id => EXPORT_FORMATS[id] && !EXPORT_FORMATS[id].unavailable);
    const formats = new Set(saved?.length ? saved : ["html"]);
    let range = "all";
    let media = settings.store.lastExportMedia ?? false;
    let speed = settings.store.exportSpeed as string;

    const start = button({ label: "Start export", icon: "download", kind: "primary", onClick: submit });
    const footnote = h("span", "mmc-footnote");
    const refresh = () => {
        start.disabled = formats.size === 0;
        footnote.textContent = formats.size === 0 ? "Choose at least one format." : formats.size > 1 || media ? "Saved as one ZIP file." : "Saved as one file.";
    };
    const grid = h("div", "mmc-formats", {}, ...Object.entries(EXPORT_FORMATS).map(([id, format]) => {
        const input = h("input", "mmc-format-input", { type: "checkbox", checked: formats.has(id), disabled: Boolean(format.unavailable) });
        input.addEventListener("change", () => {
            if (input.checked) formats.add(id);
            else formats.delete(id);
            refresh();
        });
        return h("label", "", {}, input, h("span", "mmc-format", {}, h("strong", "", {}, format.label), h("small", "", {}, format.unavailable ?? format.hint)));
    }));

    const today = new Date().toLocaleDateString("sv-SE");
    const dateInput = (label: string) => h("input", "mmc-input", { type: "date", max: today, attrs: { "aria-label": label } });
    const from = dateInput("First day");
    const to = dateInput("Last day");
    const dates = h("div", "mmc-row", { hidden: true }, h("label", "mmc-inline", {}, "From", from), h("label", "mmc-inline", {}, "To", to));
    const limit = h("input", "mmc-input", { type: "number", min: "1", step: "1", placeholder: "No limit", attrs: { "aria-label": "Newest messages at most" } });
    const error = h("div", "mmc-field");

    const group = (label: string, ...children: Node[]) => h("fieldset", "mmc-field", {}, h("legend", "", {}, label), ...children);
    const body: Node[] = [group("Formats", grid)];
    if (!messages) {
        body.push(group("Messages",
            h("div", "mmc-row", {},
                select("Time range", RANGES, range, value => {
                    range = value;
                    dates.hidden = value !== "custom";
                }),
                h("label", "mmc-inline", {}, "Newest at most", limit),
                h("span", "mmc-inline", {}, "Speed", select("Speed", SPEEDS, speed, value => { speed = value; }))),
            dates));
    }
    body.push(group("Media", checkbox("Download images, videos and files", media, value => {
        media = value;
        refresh();
    }, "Discord file links expire. Downloading keeps the files usable later.")), error);
    refresh();

    const dialog = openDialog({
        title: messages ? `Export ${plural(messages.length, "message")}` : "Export chat",
        subtitle: describeChannel(channelId).name,
        wide: true,
        body,
        actions: [footnote, button({ label: "Cancel", onClick: () => dialog.close() }), start]
    });

    function submit() {
        const request: ExportRequest = { channelId, messages, formats: Object.keys(EXPORT_FORMATS).filter(id => formats.has(id)), media, speed };
        const maximum = Number(limit.value);
        let problem = "";
        if (limit.value && (!Number.isInteger(maximum) || maximum < 1)) problem = "Enter a whole number above 0, or leave the limit empty.";
        if (limit.value) request.limit = maximum;
        if (range === "custom") {
            request.from = parseDay(from.value, false);
            request.to = parseDay(to.value, true);
            if (!request.from && !request.to) problem = "Choose a first or a last day.";
            else if (request.from && request.to && request.from > request.to) problem = "The first day must be before the last day.";
        } else if (range !== "all") request.from = new Date(Date.now() - Number(range.slice(4)) * 86_400_000);
        if (problem) {
            error.replaceChildren(note(problem, true));
            return;
        }
        settings.store.lastExportFormats = request.formats;
        settings.store.lastExportMedia = media;
        dialog.close();
        openProgress(request);
    }
}
