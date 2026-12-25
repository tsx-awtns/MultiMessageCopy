// Nexus Realm
// File: export/native/session.ts
// Purpose: One export on the disk: its own temporary folder, files written block by block, media, PDF, images, the ZIP and the save dialog.

import { randomUUID } from "crypto";
import { app, BrowserWindow, dialog, type IpcMainInvokeEvent, type SaveDialogOptions, type WebContents } from "electron";
import { createReadStream, createWriteStream } from "fs";
import { type FileHandle, lstat, mkdtemp, open, readdir, readFile, rename, rm, statfs, writeFile } from "fs/promises";
import { basename, dirname, extname, join } from "path";
import { pipeline } from "stream/promises";
import { setImmediate as breathe, setTimeout as wait } from "timers/promises";

import { type ByteBudget, createBudget, downloadInto, joinBudgets, LIMIT_ERROR } from "../download";
import { BLOCK_BYTES, decodedBytes, FREE_SPACE_RESERVE, isDrawable, MAX_PAGE_DECODED_BYTES, MAX_SESSION_BYTES, PACKED, PARALLEL_DOWNLOADS, PICTURE_HEADER_BYTES, type PictureSize } from "../limits";
import { createOutput } from "../output";
import { readPictureSize } from "../pictureSize";
import type { DrawnImage, ExportKind, LoadedMedia, PackEntry, PackKey, SaveResult } from "../target";
import { openZip } from "../zip";
import { guarded, MEDIA_HOSTS, REQUEST, type Result, stopOn } from "./common";
import { drawPage, type Pictures, printPage } from "./pages";

const FOLDER_PREFIX = "mmc-work-export-";
const FOLDER_NAME = /^mmc-work-export-[A-Za-z0-9]{6}$/;
const MARKER = "export.json";
const MARKER_FORMAT = "mmc-export";
const KEY = /^[a-z]{1,10}(-\d{1,7})?$/;
const PAGE = "page";
const PDF = "pdf";
const DOCX = "docx";
const MAX_MEDIA_BYTES = 1024 ** 3;
const MAX_PAGE_LENGTH = 32 * 1024 ** 2;
const MAX_ENTRIES = 500_000;
const MAX_WAITING = 64;
const DOWNLOAD_TIMEOUT_MS = 120_000;
const RENAME_TRIES = 5;

interface StoredFile {
    path: string;
    size: number;
    handle?: FileHandle;
    busy: boolean;
    contentType: string;
    picture: PictureSize | null;
}

interface Session {
    id: string;
    kind: ExportKind;
    owner: number;
    folder: string;
    bytes: number;
    files: Map<string, StoredFile>;
    media: ByteBudget;
    loads: Map<string, Promise<LoadedMedia>>;
    loading: number;
    loaded: number;
    waiting: (() => void)[];
    stop: AbortController;
    tasks: Set<Promise<unknown>>;
    drawing?: AbortController;
    leave(): void;
    ended?: Promise<void>;
}

const sessions = new Map<string, Session>();
const starting = new Set<string>();

function isAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EPERM";
    }
}

export async function readExportState(folder: string): Promise<"active" | "abandoned" | "unknown"> {
    if (!FOLDER_NAME.test(basename(folder))) return "unknown";
    if ([...sessions.values()].some(session => session.folder === folder)) return "active";
    const info = await lstat(folder).catch(() => undefined);
    if (!info?.isDirectory() || info.isSymbolicLink()) return "unknown";
    try {
        const marker = join(folder, MARKER);
        if (!(await lstat(marker)).isFile()) return "unknown";
        const { format, pid } = JSON.parse(await readFile(marker, "utf8"));
        if (format !== MARKER_FORMAT || !Number.isInteger(pid) || pid <= 0) return "unknown";
        return pid !== process.pid && isAlive(pid) ? "active" : "abandoned";
    } catch {
        return "unknown";
    }
}

const removeFolder = (folder: string) => rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => { });

async function removeAbandoned() {
    const temp = app.getPath("temp");
    for (const name of await readdir(temp).catch(() => [] as string[])) {
        const folder = join(temp, name);
        if (FOLDER_NAME.test(name) && await readExportState(folder) === "abandoned") await removeFolder(folder);
    }
}

function closeSession(session: Session): Promise<void> {
    session.ended ??= (async () => {
        session.stop.abort();
        session.leave();
        await Promise.allSettled(session.tasks);
        for (const { handle } of session.files.values()) await handle?.close().catch(() => { });
        await removeFolder(session.folder);
        sessions.delete(session.id);
    })();
    return session.ended;
}

function watchOwner(owner: WebContents, close: () => void): () => void {
    owner.once("destroyed", close);
    owner.once("render-process-gone", close);
    owner.on("did-navigate", close);
    return () => {
        owner.removeListener("destroyed", close);
        owner.removeListener("render-process-gone", close);
        owner.removeListener("did-navigate", close);
    };
}

async function requireSpace(folder: string, bytes: number) {
    const space = await statfs(folder).catch(() => undefined);
    if (space && space.bavail * space.bsize < bytes + FREE_SPACE_RESERVE) throw new Error("no-space");
}

function describeWriteError(error: unknown): unknown {
    return (error as NodeJS.ErrnoException)?.code === "ENOSPC" ? new Error("no-space") : error;
}

export function beginExport(event: IpcMainInvokeEvent, kind: ExportKind, mediaBytes: number): Promise<Result<string>> {
    return guarded(async () => {
        if (kind !== "export" && kind !== "image") throw new Error("This kind of export is not known.");
        const owner = event.sender;
        const place = `${owner.id} ${kind}`;
        const same = () => [...sessions.values()].filter(session => session.owner === owner.id && session.kind === kind);
        await Promise.all(same().map(session => session.ended));
        if (starting.has(place) || same().length) throw new Error("export-busy");
        starting.add(place);
        try {
            await removeAbandoned();
            await requireSpace(app.getPath("temp"), 0);
            const folder = await mkdtemp(join(app.getPath("temp"), FOLDER_PREFIX));
            const session: Session = {
                id: randomUUID(), kind, owner: owner.id, folder, bytes: 0, files: new Map(), loads: new Map(), loading: 0, loaded: 0, waiting: [],
                media: createBudget(Math.max(0, Math.min(Number(mediaBytes) || 0, MAX_MEDIA_BYTES))),
                stop: new AbortController(), tasks: new Set(), leave() { }
            };
            sessions.set(session.id, session);
            session.leave = watchOwner(owner, () => void closeSession(session));
            try {
                await writeFile(join(folder, MARKER), JSON.stringify({ format: MARKER_FORMAT, pid: process.pid }), { flag: "wx" });
            } catch (error) {
                await closeSession(session);
                throw describeWriteError(error);
            }
            return session.id;
        } finally {
            starting.delete(place);
        }
    });
}

function use<T>(event: IpcMainInvokeEvent, id: string, work: (session: Session) => Promise<T>): Promise<Result<T>> {
    return guarded(async () => {
        const session = sessions.get(id);
        if (!session || session.owner !== event.sender.id || session.ended) throw new Error("This export is not open.");
        const task = work(session);
        session.tasks.add(task);
        try {
            return await task;
        } catch (error) {
            throw describeWriteError(error);
        } finally {
            session.tasks.delete(task);
        }
    });
}

export async function endExport(event: IpcMainInvokeEvent, id: string): Promise<void> {
    const session = sessions.get(id);
    if (session && session.owner === event.sender.id) await closeSession(session);
}

function find(session: Session, key: string): StoredFile {
    const file = session.files.get(key);
    if (!file) throw new Error("This part of the export does not exist.");
    return file;
}

function findClosed(session: Session, key: string): StoredFile {
    const file = find(session, key);
    if (file.handle) throw new Error("This part of the export is not finished.");
    return file;
}

async function addFile(session: Session, key: string, contentType = ""): Promise<StoredFile & { handle: FileHandle; }> {
    if (session.files.has(key)) throw new Error("This part of the export exists already.");
    const file: StoredFile = { path: join(session.folder, key === PAGE ? `${key}.html` : `${key}.part`), size: 0, busy: true, contentType, picture: null };
    session.files.set(key, file);
    try {
        file.handle = await open(file.path, "wx");
    } catch (error) {
        session.files.delete(key);
        throw error;
    }
    file.busy = false;
    return file as StoredFile & { handle: FileHandle; };
}

async function append(session: Session, file: StoredFile, data: Uint8Array) {
    session.stop.signal.throwIfAborted();
    if (!file.handle) throw new Error("This part of the export is finished already.");
    if (session.bytes + data.byteLength > MAX_SESSION_BYTES) throw new Error(LIMIT_ERROR);
    session.bytes += data.byteLength;
    file.size += data.byteLength;
    for (let offset = 0; offset < data.byteLength;) offset += (await file.handle.write(data, offset, data.byteLength - offset)).bytesWritten;
}

async function finishFile(file: StoredFile) {
    const { handle } = file;
    file.handle = undefined;
    await handle?.close();
}

async function removeFile(session: Session, key: string) {
    const file = session.files.get(key);
    if (!file) return;
    if (file.busy) throw new Error("This part of the export is in use.");
    session.files.delete(key);
    await finishFile(file);
    await rm(file.path, { force: true, maxRetries: 3 });
    session.bytes -= file.size;
}

export function createExportFile(event: IpcMainInvokeEvent, id: string, key: string): Promise<Result<boolean>> {
    return use(event, id, async session => {
        if (!KEY.test(key) || key === PACKED || key === PDF || key === DOCX || key.startsWith("media")) throw new Error("This name is not allowed.");
        await requireSpace(session.folder, 0);
        await addFile(session, key);
        return true;
    });
}

export function writeExportFile(event: IpcMainInvokeEvent, id: string, key: string, data: Uint8Array): Promise<Result<boolean>> {
    return use(event, id, async session => {
        const file = find(session, key);
        if (!(data instanceof Uint8Array) || !data.byteLength || data.byteLength > BLOCK_BYTES) throw new Error("This block has a wrong size.");
        if (file.busy) throw new Error("Only one block can be written at a time.");
        file.busy = true;
        try {
            await append(session, file, data);
        } finally {
            file.busy = false;
        }
        return true;
    });
}

export function closeExportFile(event: IpcMainInvokeEvent, id: string, key: string): Promise<Result<number>> {
    return use(event, id, async session => {
        const file = find(session, key);
        if (file.busy) throw new Error("This part of the export is in use.");
        await finishFile(file);
        return file.size;
    });
}

export function dropExportFile(event: IpcMainInvokeEvent, id: string, key: string): Promise<Result<boolean>> {
    return use(event, id, async session => {
        await removeFile(session, key);
        return true;
    });
}

async function readPart(path: string, offset: number, length: number): Promise<Uint8Array> {
    const handle = await open(path, "r");
    try {
        const data = new Uint8Array(length);
        const { bytesRead } = await handle.read(data, 0, length, offset);
        return bytesRead === length ? data : data.slice(0, bytesRead);
    } finally {
        await handle.close();
    }
}

export function readExportFile(event: IpcMainInvokeEvent, id: string, key: string, offset: number): Promise<Result<Uint8Array>> {
    return use(event, id, async session => {
        const { path, size } = findClosed(session, key);
        if (!Number.isSafeInteger(offset) || offset < 0 || offset >= size) throw new Error("This position is not in the file.");
        return readPart(path, offset, Math.min(BLOCK_BYTES, size - offset));
    });
}

async function download(session: Session, url: string, maxBytes: number): Promise<LoadedMedia> {
    if (session.waiting.length > MAX_WAITING) throw new Error("Too many downloads at once.");
    while (session.loading >= PARALLEL_DOWNLOADS) await stopOn(new Promise<void>(resolve => session.waiting.push(resolve)), session.stop.signal);
    session.loading++;
    const key = `media-${++session.loaded}`;
    try {
        const file = await addFile(session, key);
        file.busy = true;
        try {
            const budget = joinBudgets(session.media, createBudget(maxBytes));
            const { size, contentType } = await downloadInto(url, { budget, init: REQUEST, signals: [session.stop.signal], timeoutMs: DOWNLOAD_TIMEOUT_MS }, chunk => append(session, file, chunk));
            await finishFile(file);
            file.contentType = contentType;
            file.picture = size ? readPictureSize(await readPart(file.path, 0, Math.min(PICTURE_HEADER_BYTES, size))) : null;
            file.busy = false;
            return { key, size, contentType, picture: file.picture };
        } catch (error) {
            file.busy = false;
            await removeFile(session, key).catch(() => { });
            throw error;
        }
    } finally {
        session.loading--;
        session.waiting.shift()?.();
    }
}

export function loadExportMedia(event: IpcMainInvokeEvent, id: string, url: string, maxBytes?: number): Promise<Result<LoadedMedia>> {
    return use(event, id, async session => {
        const target = new URL(url);
        if (target.protocol !== "https:" || target.port || target.username || !MEDIA_HOSTS.test(target.hostname)) throw new Error("Only Discord media can be downloaded.");
        const known = session.loads.get(target.href);
        if (known) return known;
        const work = download(session, target.href, typeof maxBytes === "number" && maxBytes >= 0 ? maxBytes : MAX_MEDIA_BYTES);
        session.loads.set(target.href, work);
        work.catch(() => session.loads.delete(target.href));
        return work;
    });
}

async function pickPictures(session: Session, urls: string[], maxDecoded = Infinity): Promise<Pictures> {
    if (!Array.isArray(urls)) throw new Error("The list of pictures is not valid.");
    const pictures: Pictures = new Map();
    let decoded = 0;
    for (const url of new Set(urls.map(item => new URL(item).href))) {
        const media = await session.loads.get(url);
        const file = media && findClosed(session, media.key);
        if (!file || !isDrawable(file)) throw new Error("This picture cannot be shown.");
        decoded += decodedBytes(file.picture);
        pictures.set(url, { path: file.path, contentType: file.contentType });
    }
    if (decoded > maxDecoded) throw new Error("The pictures of this page need too much memory.");
    return pictures;
}

export function printExport(event: IpcMainInvokeEvent, id: string, source: string, urls: string[]): Promise<Result<boolean>> {
    return use(event, id, async session => {
        if (source !== PAGE) throw new Error("This page cannot be printed.");
        const { path } = findClosed(session, source);
        const pdf = await printPage(path, await pickPictures(session, urls), session.stop.signal);
        const file = await addFile(session, PDF, "application/pdf");
        await append(session, file, pdf);
        await finishFile(file);
        return true;
    });
}

export function drawExportImage(event: IpcMainInvokeEvent, id: string, html: string, urls: string[]): Promise<Result<DrawnImage>> {
    return use(event, id, async session => {
        if (session.drawing) throw new Error("Only one image can be drawn at a time.");
        if (typeof html !== "string" || html.length > MAX_PAGE_LENGTH || !html.startsWith("<!DOCTYPE html>")) throw new Error("The page source is not valid.");
        const drawing = new AbortController();
        session.drawing = drawing;
        const path = join(session.folder, "drawing.html");
        try {
            const pictures = await pickPictures(session, urls, MAX_PAGE_DECODED_BYTES);
            await writeFile(path, html, "utf8");
            return await drawPage(path, pictures, AbortSignal.any([session.stop.signal, drawing.signal]));
        } finally {
            session.drawing = undefined;
            await rm(path, { force: true, maxRetries: 3 }).catch(() => { });
        }
    });
}

export function cancelExportImage(event: IpcMainInvokeEvent, id: string) {
    const session = sessions.get(id);
    if (session?.owner === event.sender.id) session.drawing?.abort();
}

function isSafeEntry(path: unknown): path is string {
    return typeof path === "string" && path.length > 0 && path.length <= 260 && !/[\u0000-\u001f\\:]/.test(path) && path.split("/").every(part => part && part !== "." && part !== "..");
}

export function packExport(event: IpcMainInvokeEvent, id: string, entries: PackEntry[], key: PackKey): Promise<Result<number>> {
    return use(event, id, async session => {
        if (key !== PACKED && key !== DOCX) throw new Error("This name is not allowed.");
        if (!Array.isArray(entries) || !entries.length || entries.length > MAX_ENTRIES) throw new Error("The list of files is not valid.");
        const paths = new Set(entries.map(({ path }) => path));
        if (paths.size !== entries.length || !entries.every(({ path }) => isSafeEntry(path))) throw new Error("A file name in the ZIP is not valid.");
        const sources = entries.map(entry => ({ ...entry, file: findClosed(session, entry.key) }));
        await requireSpace(session.folder, sources.reduce((sum, { file }) => sum + file.size, 0));
        await removeFile(session, key);
        const result = await addFile(session, key, "application/zip");
        const output = createOutput(block => append(session, result, block));
        const { signal } = session.stop;
        const zip = openZip(output.write, async () => {
            await breathe();
            signal.throwIfAborted();
        });
        try {
            for (const { path, store, file } of sources) await zip.add({ path, store: Boolean(store), blocks: createReadStream(file.path, { highWaterMark: BLOCK_BYTES, signal }) });
            await zip.end();
            await output.close();
            await finishFile(result);
            return result.size;
        } catch (error) {
            await removeFile(session, key).catch(() => { });
            throw error;
        }
    });
}

async function moveOver(from: string, to: string) {
    for (let tries = 1; ; tries++) {
        try {
            return await rename(from, to);
        } catch (error) {
            const { code } = error as NodeJS.ErrnoException;
            if (tries >= RENAME_TRIES || code !== "EPERM" && code !== "EACCES" && code !== "EBUSY") throw error;
            await wait(200 * tries);
        }
    }
}

async function deliver(source: StoredFile, target: string, signal: AbortSignal) {
    const folder = dirname(target);
    const before = await lstat(target).catch(() => undefined);
    if (before && !before.isFile() && !before.isSymbolicLink()) throw new Error("save-failed");
    await requireSpace(folder, source.size);
    const part = join(folder, `.${randomUUID()}.mmc-part`);
    try {
        await pipeline(createReadStream(source.path, { highWaterMark: BLOCK_BYTES }), createWriteStream(part, { flags: "wx", highWaterMark: BLOCK_BYTES }), { signal });
        const handle = await open(part, "r+");
        try {
            await handle.sync();
            if ((await handle.stat()).size !== source.size) throw new Error("save-failed");
        } finally {
            await handle.close();
        }
        if (!before && await lstat(target).then(() => true, () => false)) throw new Error("file-exists");
        signal.throwIfAborted();
        await moveOver(part, target);
    } catch (error) {
        await rm(part, { force: true, maxRetries: 3 }).catch(() => { });
        throw error;
    }
}

function saveError(error: unknown): unknown {
    const { code, message } = error as NodeJS.ErrnoException;
    if (code === "ENOSPC") return new Error("no-space");
    return code && code !== "ABORT_ERR" && message !== "no-space" ? new Error("save-failed") : error;
}

export function saveExport(event: IpcMainInvokeEvent, id: string, key: string, name: string): Promise<Result<SaveResult>> {
    return use(event, id, async session => {
        const source = findClosed(session, key);
        if (typeof name !== "string" || !name || name.length > 200 || name !== basename(name) || /[\u0000-\u001f<>:"/\\|?*]/.test(name)) throw new Error("The file name is not valid.");
        const extension = extname(name).slice(1);
        const options: SaveDialogOptions = {
            defaultPath: join(app.getPath("downloads"), name),
            filters: extension ? [{ name: extension.toUpperCase(), extensions: [extension] }] : [],
            properties: ["showOverwriteConfirmation", "createDirectory"]
        };
        const { signal } = session.stop;
        const window = BrowserWindow.fromWebContents(event.sender);
        const choice = await stopOn(window ? dialog.showSaveDialog(window, options) : dialog.showSaveDialog(options), signal);
        if (choice.canceled || !choice.filePath) return { state: "cancelled", name };
        try {
            await deliver(source, choice.filePath, signal);
        } catch (error) {
            throw saveError(error);
        }
        return { state: "saved", name: basename(choice.filePath) };
    });
}
