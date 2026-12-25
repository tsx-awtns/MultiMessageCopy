// Nexus Realm
// File: tests/export/sample.mjs
// Purpose: Made-up messages, people and pictures for comparing two versions of the export. Nothing here comes from a real chat.

import { pngBytes } from "../load.mjs";

export const CHANNEL = "1100000000000000000";
const EPOCH = 1420070400000n;
const START = Date.UTC(2026, 0, 5, 12);
const WORDS = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor ünïcode 🎉 größe 你好 https://example.com/page <tag> & \"quote\"".split(" ");
const people = Array.from({ length: 40 }, (_, n) => ({ id: String(200000000000000001n + BigInt(n)), username: `person${n}`, global_name: `Person Number ${n}` }));

const idAt = (time, n) => String(((BigInt(time) - EPOCH) << 22n) + BigInt(n));
const text = n => Array.from({ length: 5 + n % 25 }, (_, i) => WORDS[(n * 7 + i * 3) % WORDS.length]).join(" ");

export function rawMessages(count, { attachmentEvery = 0, attachmentBytes = 0 } = {}) {
    return Array.from({ length: count }, (_, n) => {
        const time = START + n * 45_000;
        const author = people[n * 13 % people.length];
        return {
            id: idAt(time, n), channel_id: CHANNEL, type: n % 9 === 4 ? 19 : 0, author, content: text(n), timestamp: new Date(time).toISOString(), mentions: [],
            pinned: n % 500 === 7, edited_timestamp: n % 40 === 3 ? new Date(time + 5000).toISOString() : null,
            message_reference: n % 9 === 4 ? { message_id: idAt(time - 45_000, n - 1), channel_id: CHANNEL } : undefined,
            attachments: attachmentEvery && n % attachmentEvery === 0 ? [{ id: String(400000000000000001n + BigInt(n)), filename: `picture ${n}.png`, url: `https://cdn.discordapp.com/attachments/1/${n}/picture.png?size=${attachmentBytes}`, size: attachmentBytes, content_type: "image/png", width: 640, height: 480 }] : [],
            embeds: n % 60 === 11 ? [{ type: "rich", title: `Title ${n}`, description: text(n + 1), url: "https://example.com", fields: [{ name: "Field", value: "Value" }] }] : [],
            reactions: n % 15 === 2 ? [{ emoji: { id: null, name: "🔥" }, count: 3 + n % 5, burst_count: 1, count_details: { burst: 1, normal: 2 + n % 5 }, me: false }] : [],
            poll: n % 900 === 21 ? { question: { text: "Lunch?" }, answers: [{ answer_id: 1, poll_media: { text: "Pizza" } }], results: { answer_counts: [{ id: 1, count: 2 }] } } : undefined
        };
    });
}

export const stores = {
    ChannelStore: { getChannel: id => ({ id, name: "general", type: 1, recipients: people.slice(0, 2).map(({ id: person }) => person) }) },
    ClientThemesBackgroundStore: {}, GuildMemberStore: {}, GuildRoleStore: {}, GuildStore: {}, ReferencedMessageStore: {}, RelationshipStore: {},
    LocaleStore: { locale: "en-US" }, MessageStore: { getMessages: () => undefined, getMessage: () => undefined }, SelectedChannelStore: { getChannelId: () => CHANNEL },
    UserStore: { getUser: id => people.find(person => person.id === id), getCurrentUser: () => people[0] }, RestAPI: { get: async () => ({ body: [] }) },
    DataStore: { get: async () => undefined, update: async () => { } }
};

export function fakeFetch(delay = 0) {
    return async (url, { signal } = {}) => {
        signal?.throwIfAborted();
        const size = Number(new URL(url).searchParams.get("size")) || 1000;
        let left = size;
        const body = new ReadableStream({
            async pull(controller) {
                if (delay) await new Promise(done => setTimeout(done, delay));
                if (signal?.aborted) return controller.error(signal.reason);
                if (!left) return controller.close();
                const length = Math.min(left, 64 * 1024);
                controller.enqueue(left === size ? pngBytes(length, 640, 480) : new Uint8Array(length).fill(left % 251));
                left -= length;
            }
        }, { highWaterMark: 0 });
        return new Response(body, { headers: { "content-type": "image/png", "content-length": String(size) } });
    };
}
