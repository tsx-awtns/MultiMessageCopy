// Nexus Realm
// File: core/selection.ts
// Purpose: Selection state with ranges, limits and guaranteed unique messages.

import { compareIds } from "./ids";

export interface SelectableMessage {
    id: string;
    system?: string;
    author: { id: string; };
}

export interface SelectionSource<T extends SelectableMessage> {
    cached(channelId: string): { messages: T[]; atStart: boolean; atEnd: boolean; };
    newest(channelId: string, count: number, signal: AbortSignal): Promise<T[]>;
    between(channelId: string, from: string, to: string, count: number, signal: AbortSignal): Promise<T[]>;
}

export interface SelectionRules {
    maxSelection: number;
    selectAllLimit(): number;
    loadsHistory(): boolean;
    includeSystem(): boolean;
}

export interface SelectionChange {
    added: string[];
    removed: string[];
    truncated: boolean;
}

const NOTHING: SelectionChange = { added: [], removed: [], truncated: false };

export class Selection<T extends SelectableMessage> {
    active = false;
    busy = false;
    channelId = "";
    anchorId: string | null = null;
    private readonly items = new Map<string, T>();
    private lastRange = new Set<string>();
    private readonly listeners = new Set<(change: SelectionChange) => void>();
    private job: AbortController | null = null;

    constructor(private readonly source: SelectionSource<T>, private readonly rules: SelectionRules) { }

    get size() {
        return this.items.size;
    }

    has(id: string) {
        return this.items.has(id);
    }

    messages(): T[] {
        return [...this.items.values()].sort((a, b) => compareIds(a.id, b.id));
    }

    subscribe(listener: (change: SelectionChange) => void) {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    }

    enter(channelId: string) {
        this.cancelJob();
        this.reset();
        this.channelId = channelId;
        this.active = true;
        this.emit(NOTHING);
    }

    exit() {
        if (!this.active) return;
        this.cancelJob();
        this.active = false;
        this.reset();
        this.channelId = "";
        this.emit(NOTHING);
    }

    toggle(id: string): SelectionChange {
        if (!this.active || this.busy) return NOTHING;
        this.lastRange.clear();
        if (this.items.delete(id)) {
            this.anchorId = null;
            return this.emit({ added: [], removed: [id], truncated: false });
        }
        const message = this.source.cached(this.channelId).messages.find(m => m.id === id);
        if (!message) return NOTHING;
        if (this.items.size >= this.rules.maxSelection) return { ...NOTHING, truncated: true };
        this.items.set(id, message);
        this.anchorId = id;
        return this.emit({ added: [id], removed: [], truncated: false });
    }

    async selectRange(id: string): Promise<SelectionChange> {
        const anchor = this.anchorId;
        if (!this.active || this.busy) return NOTHING;
        if (!anchor) return this.toggle(id);
        const [from, to] = compareIds(anchor, id) < 0 ? [anchor, id] : [id, anchor];
        const { messages } = this.source.cached(this.channelId);
        const start = messages.findIndex(m => m.id === from);
        const end = messages.findIndex(m => m.id === to);
        const range = start !== -1 && end !== -1
            ? messages.slice(start, end + 1)
            : await this.run(signal => this.source.between(this.channelId, from, to, this.rules.maxSelection, signal));
        if (!range) return NOTHING;

        const wanted = range.filter(m => m.id === from || m.id === to || this.allowed(m));
        if (anchor === to) wanted.reverse();
        const wantedIds = new Set(wanted.map(m => m.id));
        const kept = [...this.lastRange].filter(old => wantedIds.has(old));
        const removed = [...this.lastRange].filter(old => !wantedIds.has(old) && this.items.delete(old));
        const change = this.add(wanted);
        this.lastRange = new Set([...kept, ...change.added]);
        return this.emit({ ...change, removed });
    }

    async selectAll(): Promise<SelectionChange | null> {
        if (!this.active || this.busy) return null;
        const limit = Math.max(1, Math.min(Math.floor(this.rules.selectAllLimit()) || 1, this.rules.maxSelection));
        const cache = this.source.cached(this.channelId);
        let pool = cache.messages.filter(m => this.allowed(m));
        const enough = cache.atEnd && (pool.length >= limit || cache.atStart);
        if (!enough && this.rules.loadsHistory()) {
            const loaded = await this.run(signal => this.source.newest(this.channelId, limit, signal));
            if (!loaded) return null;
            pool = loaded.filter(m => this.allowed(m));
        }
        this.lastRange.clear();
        return this.emit(this.add(pool.slice(-limit)));
    }

    selectAuthor(id: string): SelectionChange {
        if (!this.active || this.busy) return NOTHING;
        const { messages } = this.source.cached(this.channelId);
        const author = messages.find(m => m.id === id)?.author.id;
        if (!author) return NOTHING;
        this.lastRange.clear();
        const limit = Math.max(1, Math.floor(this.rules.selectAllLimit()) || 1);
        return this.emit(this.add(messages.filter(m => m.author.id === author && this.allowed(m)).slice(-limit)));
    }

    invert(): SelectionChange {
        if (!this.active || this.busy) return NOTHING;
        const pool = this.source.cached(this.channelId).messages.filter(m => this.allowed(m) || this.items.has(m.id));
        const removed = pool.filter(m => this.items.has(m.id)).map(m => m.id);
        const missing = pool.filter(m => !this.items.has(m.id));
        for (const id of removed) this.items.delete(id);
        this.lastRange.clear();
        this.anchorId = null;
        return this.emit({ ...this.add(missing), removed });
    }

    clear(): SelectionChange {
        this.cancelJob();
        const removed = [...this.items.keys()];
        this.reset();
        return this.emit({ added: [], removed, truncated: false });
    }

    private allowed(message: T) {
        return !message.system || this.rules.includeSystem();
    }

    private add(messages: T[]): SelectionChange {
        const added: string[] = [];
        let truncated = false;
        for (const message of messages) {
            if (this.items.has(message.id)) continue;
            if (this.items.size >= this.rules.maxSelection) {
                truncated = true;
                break;
            }
            this.items.set(message.id, message);
            added.push(message.id);
        }
        return { added, removed: [], truncated };
    }

    private async run(load: (signal: AbortSignal) => Promise<T[]>): Promise<T[] | null> {
        const job = new AbortController();
        this.job = job;
        this.busy = true;
        this.emit(NOTHING);
        try {
            const result = await load(job.signal);
            return job.signal.aborted ? null : result;
        } catch (error) {
            if (job.signal.aborted) return null;
            throw error;
        } finally {
            if (this.job === job) {
                this.job = null;
                this.busy = false;
                this.emit(NOTHING);
            }
        }
    }

    private cancelJob() {
        this.job?.abort();
        this.job = null;
        this.busy = false;
    }

    private reset() {
        this.items.clear();
        this.lastRange.clear();
        this.anchorId = null;
    }

    private emit(change: SelectionChange) {
        for (const listener of this.listeners) listener(change);
        return change;
    }
}
