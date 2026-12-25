// Nexus Realm
// File: export/formats/sql.ts
// Purpose: Relational SQL export for SQLite, PostgreSQL and MySQL.

import type { ChatBody } from "../../types";
import type { Exporter } from "../context";

type Value = string | number | boolean | undefined | null;

const TABLES: Record<string, [string, "id" | "text" | "int" | "time" | "real"][]> = {
    channels: [["id", "id"], ["name", "text"], ["type", "int"], ["guild_id", "id"], ["guild_name", "text"], ["exported_at", "time"], ["is_complete", "int"]],
    users: [["id", "id"], ["username", "text"], ["display_name", "text"], ["is_bot", "int"], ["avatar_url", "text"], ["message_count", "int"]],
    messages: [["id", "id"], ["channel_id", "id"], ["author_id", "id"], ["type", "int"], ["sent_at", "time"], ["edited_at", "time"], ["content", "text"], ["system_text", "text"], ["is_pinned", "int"], ["reply_to_id", "id"], ["reply_author", "text"], ["reply_content", "text"], ["is_forward", "int"], ["forward_message_id", "id"], ["forward_channel_id", "id"], ["forward_content", "text"]],
    attachments: [["message_id", "id"], ["position", "int"], ["is_forwarded", "int"], ["id", "text"], ["filename", "text"], ["url", "text"], ["local_path", "text"], ["content_type", "text"], ["size_bytes", "int"], ["width", "int"], ["height", "int"], ["duration_seconds", "real"], ["is_spoiler", "int"]],
    embeds: [["message_id", "id"], ["position", "int"], ["is_forwarded", "int"], ["type", "text"], ["title", "text"], ["description", "text"], ["url", "text"], ["provider", "text"], ["image_url", "text"], ["video_url", "text"], ["fields_json", "text"]],
    stickers: [["message_id", "id"], ["position", "int"], ["is_forwarded", "int"], ["sticker_id", "id"], ["name", "text"], ["url", "text"]],
    reactions: [["message_id", "id"], ["position", "int"], ["emoji", "text"], ["emoji_id", "id"], ["count", "int"], ["reacted_by_me", "int"]],
    poll_answers: [["message_id", "id"], ["position", "int"], ["question", "text"], ["answer", "text"], ["votes", "int"]]
};

const TYPES = {
    sqlite: { id: "TEXT", text: "TEXT", int: "INTEGER", time: "TEXT", real: "REAL" },
    postgres: { id: "VARCHAR(24)", text: "TEXT", int: "BIGINT", time: "TIMESTAMPTZ", real: "DOUBLE PRECISION" },
    mysql: { id: "VARCHAR(24)", text: "LONGTEXT", int: "BIGINT", time: "DATETIME(3)", real: "DOUBLE" }
};

const ROWS_PER_INSERT = 100;

export const exportSql: Exporter = async (doc, { tick, sqlDialect, media }, output) => {
    const mysql = sqlDialect === "mysql";
    const name = (value: string) => mysql ? `\`discord_${value}\`` : `"discord_${value}"`;
    const column = (value: string) => mysql ? `\`${value}\`` : `"${value}"`;
    const literal = (value: Value, type: string): string => {
        if (value == null) return "NULL";
        if (typeof value === "boolean") return value ? "1" : "0";
        if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
        let text = value.replace(/\0/g, "").toWellFormed();
        if (mysql && type === "time") text = text.replace("T", " ").replace("Z", "");
        if (mysql) text = text.replace(/\\/g, "\\\\");
        return `'${text.replace(/'/g, "''")}'`;
    };

    let parts: string[] = [];
    const passOn = () => {
        const text = parts.join("");
        parts = [];
        return output.write(text);
    };
    if (mysql) parts.push("SET NAMES utf8mb4;\nSET SESSION sql_mode = REPLACE(@@SESSION.sql_mode, 'NO_BACKSLASH_ESCAPES', '');\n");
    if (sqlDialect === "postgres") parts.push("SET client_encoding = 'UTF8';\nSET standard_conforming_strings = on;\n");
    parts.push(mysql ? "" : "BEGIN;\n\n");
    for (const [table, columns] of Object.entries(TABLES)) {
        const isEntity = columns[0][0] === "id";
        const key = isEntity ? ["id"] : columns.some(([c]) => c === "is_forwarded") ? ["message_id", "is_forwarded", "position"] : ["message_id", "position"];
        const definitions = columns.map(([c, type]) => `    ${column(c)} ${TYPES[sqlDialect][type]}${key.includes(c) ? " NOT NULL" : ""}`);
        parts.push(`CREATE TABLE IF NOT EXISTS ${name(table)} (\n${definitions.join(",\n")},\n    PRIMARY KEY (${key.map(column).join(", ")})\n)${mysql ? " DEFAULT CHARSET = utf8mb4" : ""};\n\n`);
    }
    if (mysql) parts.push("START TRANSACTION;\n\n");

    const pending: Record<string, string[]> = {};
    const flush = (table: string) => {
        const rows = pending[table];
        if (!rows?.length) return;
        const columns = TABLES[table].map(([c]) => column(c)).join(", ");
        parts.push(`${mysql ? "INSERT IGNORE" : sqlDialect === "sqlite" ? "INSERT OR IGNORE" : "INSERT"} INTO ${name(table)} (${columns}) VALUES\n${rows.join(",\n")}${sqlDialect === "postgres" ? "\nON CONFLICT DO NOTHING" : ""};\n\n`);
        pending[table] = [];
    };
    const insert = (table: string, values: Value[]) => {
        (pending[table] ??= []).push(`(${values.map((value, i) => literal(value, TABLES[table][i][1])).join(", ")})`);
        if (pending[table].length >= ROWS_PER_INSERT) flush(table);
    };
    const insertBody = (messageId: string, body: ChatBody, forwarded: boolean) => {
        body.attachments.forEach((a, i) => insert("attachments", [messageId, i, forwarded, a.id, a.filename, a.url, media.get(a.url)?.path, a.contentType, a.size, a.width, a.height, a.duration, a.spoiler]));
        body.embeds.forEach((e, i) => insert("embeds", [messageId, i, forwarded, e.type, e.title, e.description, e.url, e.provider, e.image?.url ?? e.thumbnail?.url, e.video?.url, e.fields.length ? JSON.stringify(e.fields) : null]));
        body.stickers.forEach((s, i) => insert("stickers", [messageId, i, forwarded, s.id, s.name, s.url]));
    };

    const { channel } = doc;
    insert("channels", [channel.id, channel.name, channel.type, channel.guildId, channel.guildName, doc.exportedAt, doc.complete]);
    for (const p of doc.participants) insert("users", [p.id, p.username, p.displayName, p.bot, p.avatarUrl, p.messageCount]);
    for (const m of doc.messages) {
        insert("messages", [m.id, m.channelId, m.author.id, m.type, m.timestamp, m.editedTimestamp, m.content, m.system, m.pinned, m.reply?.messageId, m.reply?.author?.displayName, m.reply?.content, Boolean(m.forward), m.forward?.messageId, m.forward?.channelId, m.forward?.content]);
        insertBody(m.id, m, false);
        if (m.forward) insertBody(m.id, m.forward, true);
        m.reactions.forEach((r, i) => insert("reactions", [m.id, i, r.emoji, r.emojiId, r.count, r.me]));
        m.poll?.answers.forEach((a, i) => insert("poll_answers", [m.id, i, m.poll!.question, a.text, a.votes]));
        if (parts.length) await passOn();
        await tick();
    }
    Object.keys(pending).forEach(flush);
    parts.push("COMMIT;\n");
    await passOn();
};
