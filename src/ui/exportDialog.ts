// Nexus Realm
// File: ui/exportDialog.ts
// Purpose: Export options, live progress and the result of an export.

import { saveFile } from "@utils/web";

import { splitWords } from "../core/anonymize";
import { CancelledError } from "../core/history";
import { type LastExport, readLastExport, rememberExport } from "../core/lastExport";
import { formatDate, formatDuration, formatSize } from "../core/text";
import { EXPORT_FORMATS } from "../export/formats";
import { type ExportProgress, type ExportRequest, NothingNewError, runExport } from "../export/runner";
import { count as number, errorText, t } from "../i18n";
import { describeChannel, isChatEmpty } from "../platform";
import settings from "../settings";
import type { ChatMessage } from "../types";
import { openDialog } from "./dialog";
import { button, checkbox, h, icon, select } from "./dom";
import { hiddenWords } from "./hiddenWords";
import { playSound } from "./sound";
import { toast } from "./toast";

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

    const title = h("div", "mmc-progress-title", { attrs: { "aria-live": "polite" } }, `${t("loading")}…`);
    const detail = h("div", "mmc-footnote");
    const bar = h("div", "mmc-progress-bar");
    const track = h("div", "mmc-progress-track", { attrs: { role: "progressbar", "aria-label": t("export"), "aria-valuemin": "0", "aria-valuemax": "100" } }, bar);
    const box = h("div", "mmc-progress", {}, title, track, detail);
    const [count, speed, elapsed] = ["0", "-", "00:00"].map(text => h("dd", "", {}, text));
    const facts = h("dl", "mmc-facts", {}, ...([[t("messages"), count], [t("perSecond"), speed], [t("time"), elapsed]] as const).map(([label, value]) => h("div", "", {}, h("dt", "", {}, label), value)));
    const result = h("div", "mmc-field");

    const stop = button({
        label: t("stopAndSave"),
        onClick() {
            finishEarly = true;
            stop.disabled = true;
        }
    });
    const cancel = button({
        label: t("cancel"), kind: "danger",
        onClick() {
            control.abort();
            dialog.close();
        }
    });
    stop.hidden = Boolean(request.messages);

    const dialog = openDialog({
        title: t("export"),
        subtitle: describeChannel(request.channelId).name,
        body: [box, facts, result],
        actions: [stop, cancel],
        beforeClose() {
            if (!finished) toast(t("exportRunning"), "info");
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
        if (historyMessages && seconds >= 1) speed.textContent = number(Math.round(historyMessages / seconds));
    }, 500);

    const onProgress = (progress: ExportProgress) => {
        title.textContent = progress.text;
        detail.textContent = progress.detail;
        count.textContent = number(progress.messages);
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
        if (outcome.complete && outcome.newestId) void rememberExport(request.channelId, outcome.newestId).catch(() => { });
        finish("done", t(outcome.complete ? "exportFinished" : "exportIncomplete"));
        detail.textContent = `${outcome.file.name} (${formatSize(outcome.file.size)})`;
        count.textContent = number(outcome.messages);
        result.append(...outcome.warnings.map(text => note(text, true)));
        cancel.replaceWith(button({ label: t("saveAgain"), icon: "download", onClick: () => saveFile(outcome.file) }), close(t("done")));
    }).catch(error => {
        if (error instanceof CancelledError || control.signal.aborted) return;
        if (error instanceof NothingNewError) {
            finish("done", error.message);
            detail.textContent = "";
            cancel.replaceWith(close(t("done")));
            return;
        }
        finish("error", t("exportFailed"));
        detail.textContent = "";
        result.append(note(errorText(error), true));
        cancel.replaceWith(button({
            label: t("tryAgain"), icon: "refresh",
            onClick() {
                dialog.close();
                openProgress(request);
            }
        }), close(t("close")));
    });
}

export async function openExportDialog({ channelId, messages }: { channelId: string; messages?: ChatMessage[]; }) {
    const [last, empty] = messages ? [undefined, !messages.length] : await Promise.all([readLastExport(channelId), isChatEmpty(channelId).catch(() => false)]);
    if (running) return toast(t("exportRunning"), "info");
    if (empty) return toast(t("emptyChat"), "info");
    showOptions(channelId, messages, last);
}

function showOptions(channelId: string, messages?: ChatMessage[], last?: LastExport) {
    const saved = settings.store.lastExportFormats?.filter(id => EXPORT_FORMATS[id] && !EXPORT_FORMATS[id].unavailable);
    const formats = new Set(saved?.length ? saved : ["html"]);
    const ranges: Record<string, string> = {
        all: t("wholeChat"),
        ...last && { new: t("newSince", { date: formatDate(new Date(last.at), "DD.MM.YYYY HH:mm") }) },
        last7: t("lastDays", { count: 7 }), last30: t("lastDays", { count: 30 }), last365: t("lastDays", { count: 365 }), custom: t("chooseDates")
    };
    const speeds = { careful: t("careful"), balanced: t("balanced"), fast: t("fast") };
    let range = "all";
    let { hideNames } = settings.store;
    let words = "";
    let media = settings.store.lastExportMedia ?? false;
    let speed = settings.store.exportSpeed as string;

    const start = button({ label: t("startExport"), icon: "download", kind: "primary", onClick: submit });
    const footnote = h("span", "mmc-footnote");
    const refresh = () => {
        start.disabled = formats.size === 0;
        footnote.textContent = t(formats.size === 0 ? "chooseFormat" : formats.size > 1 || media ? "savedAsZip" : "savedAsFile");
    };
    const grid = h("div", "mmc-formats", {}, ...Object.entries(EXPORT_FORMATS).map(([id, format]) => {
        const input = h("input", "mmc-format-input", { type: "checkbox", checked: formats.has(id), disabled: Boolean(format.unavailable) });
        input.addEventListener("change", () => {
            if (input.checked) formats.add(id);
            else formats.delete(id);
            refresh();
        });
        return h("label", "", {}, input, h("span", "mmc-format", {}, h("strong", "", {}, format.label), h("small", "", {}, t(format.unavailable ? "desktopOnly" : format.hint))));
    }));

    const today = new Date().toLocaleDateString("sv-SE");
    const dateInput = (label: string) => h("input", "mmc-input", { type: "date", max: today, attrs: { "aria-label": label } });
    const from = dateInput(t("from"));
    const to = dateInput(t("to"));
    const dates = h("div", "mmc-row", { hidden: true }, h("label", "mmc-inline", {}, t("from"), from), h("label", "mmc-inline", {}, t("to"), to));
    const limit = h("input", "mmc-input", { type: "number", min: "1", step: "1", placeholder: t("noLimit"), attrs: { "aria-label": t("newestAtMost") } });
    const newHint = h("small", "mmc-footnote", { hidden: true }, t("newSinceHint"));
    const wordField = hiddenWords(value => { words = value; });
    wordField.hidden = !hideNames;
    const error = h("div", "mmc-field");

    const group = (label: string, ...children: Node[]) => h("fieldset", "mmc-field", {}, h("legend", "", {}, label), ...children);
    const body: Node[] = [group(t("formats"), grid)];
    if (!messages) {
        body.push(group(t("messages"),
            h("div", "mmc-row", {},
                select(t("timeRange"), ranges, range, value => {
                    range = value;
                    dates.hidden = value !== "custom";
                    newHint.hidden = value !== "new";
                }),
                h("label", "mmc-inline", {}, t("newestAtMost"), limit),
                h("span", "mmc-inline", {}, t("speed"), select(t("speed"), speeds, speed, value => { speed = value; }))),
            dates, newHint));
    }
    body.push(group(t("privacy"), checkbox(t("hideNames"), hideNames, value => {
        hideNames = value;
        wordField.hidden = !value;
    }, t("hideNamesHint")), wordField));
    body.push(group(t("media"), checkbox(t("downloadMedia"), media, value => {
        media = value;
        refresh();
    }, t("downloadMediaHint"))), error);
    refresh();

    const dialog = openDialog({
        title: messages ? `${t("export")} (${number(messages.length)})` : t("exportChat"),
        subtitle: describeChannel(channelId).name,
        wide: true,
        body,
        actions: [footnote, button({ label: t("cancel"), onClick: () => dialog.close() }), start]
    });

    function submit() {
        const request: ExportRequest = { channelId, messages, formats: Object.keys(EXPORT_FORMATS).filter(id => formats.has(id)), media, speed, hideNames, hiddenWords: splitWords(words) };
        const maximum = Number(limit.value);
        let problem = "";
        if (limit.value && (!Number.isInteger(maximum) || maximum < 1)) problem = t("invalidLimit");
        if (limit.value) request.limit = maximum;
        if (range === "new") request.afterId = last?.messageId;
        else if (range === "custom") {
            request.from = parseDay(from.value, false);
            request.to = parseDay(to.value, true);
            if (!request.from && !request.to) problem = t("chooseDay");
            else if (request.from && request.to && request.from > request.to) problem = t("dayOrder");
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
