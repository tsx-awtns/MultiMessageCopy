// Nexus Realm
// File: export/desktopTarget.ts
// Purpose: Sends an export in blocks to the desktop helper, which keeps it on the disk.

import type { Native } from "../nativeBridge";
import type { Bytes, ExportTarget, TargetOptions } from "./target";

type Helper = NonNullable<typeof Native>;
type Result<T> = { ok: true; value: T; } | { ok: false; error: string; };

async function value<T>(answer: Promise<Result<T>>): Promise<T> {
    const result = await answer;
    if (!result.ok) throw new Error(result.error);
    return result.value;
}

const exact = (data: Uint8Array): Bytes => (data.byteLength === data.buffer.byteLength ? data : data.slice()) as Bytes;

export async function openDesktopTarget(native: Helper, { kind, mediaBytes, signal }: TargetOptions): Promise<ExportTarget> {
    signal.throwIfAborted();
    const id = await value(native.beginExport(kind, mediaBytes));
    const sizes = new Map<string, number>();
    const stop = () => void native.endExport(id);
    signal.addEventListener("abort", stop, { once: true });
    if (signal.aborted) {
        await native.endExport(id);
        signal.throwIfAborted();
    }
    return {
        async create(key) {
            await value(native.createExportFile(id, key));
        },
        async write(key, block) {
            await value(native.writeExportFile(id, key, exact(block)));
        },
        async close(key) {
            const size = await value(native.closeExportFile(id, key));
            sizes.set(key, size);
            return size;
        },
        async drop(key) {
            sizes.delete(key);
            await value(native.dropExportFile(id, key));
        },
        async *read(key) {
            const size = sizes.get(key) ?? 0;
            for (let offset = 0; offset < size;) {
                const block = await value(native.readExportFile(id, key, offset));
                if (!block.byteLength) throw new Error("The file ended too early.");
                offset += block.byteLength;
                yield exact(block);
            }
        },
        async load(url, maxBytes) {
            const media = await value(native.loadExportMedia(id, url, maxBytes));
            sizes.set(media.key, media.size);
            return media;
        },
        pack: (entries, key) => value(native.packExport(id, entries, key)),
        save: (key, name) => value(native.saveExport(id, key, name)),
        async print(source, pictures) {
            await value(native.printExport(id, source, pictures));
        },
        async draw(html, pictures, drawing) {
            const cancel = () => void native.cancelExportImage(id);
            drawing.addEventListener("abort", cancel, { once: true });
            try {
                drawing.throwIfAborted();
                const image = await value(native.drawExportImage(id, html, pictures));
                return { ...image, png: exact(image.png) };
            } finally {
                drawing.removeEventListener("abort", cancel);
            }
        },
        async end() {
            signal.removeEventListener("abort", stop);
            await native.endExport(id);
        }
    };
}
