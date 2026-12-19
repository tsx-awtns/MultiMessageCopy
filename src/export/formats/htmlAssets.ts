// Nexus Realm
// File: export/formats/htmlAssets.ts
// Purpose: Stylesheet and viewer script embedded in HTML exports.

export const HTML_STYLE = `
:root{color-scheme:light dark;--bg:light-dark(#fbfbfc,#1c1d21);--panel:light-dark(#fff,#25262b);--soft:light-dark(#f0f1f4,#2d2f35);--line:light-dark(#dcdee4,#3a3c44);--text:light-dark(#26282e,#dfe0e5);--title:light-dark(#0e0f12,#fff);--muted:light-dark(#5d616b,#a2a5af);--link:light-dark(#0059c9,#62a8ff);--accent:light-dark(#4752c4,#949cf7);--mark:light-dark(#e8eaff,#34375c)}
:root[data-theme=light]{color-scheme:light}
:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.45 "gg sans","Segoe UI",system-ui,sans-serif}
a{color:var(--link);overflow-wrap:anywhere}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.top{position:sticky;top:0;z-index:5;background:var(--panel);border-bottom:1px solid var(--line)}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;max-width:980px;margin:auto;padding:10px 20px}
.bar strong{flex:1 1 160px;font-size:17px;color:var(--title);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar input,.bar select,.bar button{height:34px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text);font:inherit;font-size:14px}
.bar input{flex:1 1 180px;min-width:0}
.bar select{max-width:170px}
.bar button{cursor:pointer}
.bar button:hover{background:var(--soft)}
#count{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
main{max-width:980px;margin:auto;padding:24px 20px 80px}
.intro{padding-bottom:20px;border-bottom:1px solid var(--line)}
.intro h1{margin:0 0 4px;font-size:28px;line-height:1.2;color:var(--title);overflow-wrap:anywhere}
.intro p{margin:0;color:var(--muted)}
.intro details{margin-top:12px}
.intro summary{cursor:pointer}
.people{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px 20px;margin:12px 0 0;padding:0;list-style:none}
.people li{display:flex;gap:10px;align-items:center;min-width:0}
.people small{display:block;color:var(--muted)}
.day{position:sticky;top:62px;z-index:2;width:max-content;margin:28px auto 8px;padding:3px 12px;border-radius:12px;background:var(--soft);color:var(--muted);font-size:13px;font-weight:600}
.msg{display:grid;grid-template-columns:40px minmax(0,1fr);gap:0 14px;margin-top:16px;padding:2px 8px;border-radius:8px;content-visibility:auto;contain-intrinsic-size:auto 60px;scroll-margin-top:110px}
.msg.follow{margin-top:0}
.msg:hover{background:var(--soft)}
.msg:target,.msg.flash{background:var(--mark)}
.avatar{position:relative;display:grid;flex:none;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--accent);color:var(--bg);font-weight:700;overflow:hidden}
.avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.follow .avatar,.follow .head{display:none}
.filtering .follow .avatar{display:grid}
.filtering .follow .head{display:flex}
.body{grid-column:2;min-width:0}
.head{display:flex;flex-wrap:wrap;gap:0 8px;align-items:baseline}
.head b{color:var(--title)}
.head time,.tag{color:var(--muted);font-size:12px}
.tag{padding:0 5px;border-radius:4px;background:var(--soft)}
.text{white-space:pre-wrap;overflow-wrap:anywhere}
.system{color:var(--muted);font-style:italic}
.reply{display:block;color:var(--muted);font-size:13px;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
a.reply:hover{color:var(--text)}
.forward,blockquote{margin:4px 0;padding:2px 0 2px 12px;border-left:3px solid var(--line)}
.forward>small{color:var(--muted)}
.mention{padding:0 2px;border-radius:3px;background:var(--mark);color:var(--accent);font-weight:500}
.emoji{width:1.375em;height:1.375em;vertical-align:-.3em;object-fit:contain}
.h1,.h2,.h3{font-weight:700;color:var(--title)}
.h1{font-size:22px}
.h2{font-size:19px}
.h3{font-size:16px}
.small{font-size:12px;color:var(--muted)}
.item{display:flex;gap:8px;padding-left:6px}
.deep{padding-left:26px}
code{padding:1px 4px;border-radius:4px;background:var(--soft);font:13px/1.5 Consolas,"SF Mono",monospace}
pre{margin:4px 0;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--soft);white-space:pre-wrap;overflow-wrap:anywhere}
pre code{padding:0;background:none}
.spoiler:not(.open){border-radius:4px;background:var(--text);color:transparent;cursor:pointer}
.spoiler:not(.open) *{visibility:hidden}
.media{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}
.shot{display:block;max-width:100%;border-radius:8px;background:var(--soft);cursor:zoom-in;overflow:hidden}
.shot img{display:block;max-width:min(420px,100%);max-height:340px;width:auto;height:auto}
.shot.hide img{filter:blur(40px)}
video{max-width:min(480px,100%);max-height:340px;border-radius:8px;background:#000}
audio{width:min(380px,100%)}
.file{display:inline-flex;flex-direction:column;max-width:100%;padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:var(--panel)}
.file small{color:var(--muted)}
.sticker{display:block;width:140px;height:140px;object-fit:contain}
.embed{display:grid;gap:4px;max-width:520px;margin-top:6px;padding:10px 14px;border:1px solid var(--line);border-radius:8px;background:var(--panel);overflow-wrap:anywhere}
.embed small{color:var(--muted)}
.embed strong{color:var(--title)}
.bullet{display:inline-block;width:9px;height:9px;margin-right:6px;border-radius:50%}
.embed .shot{width:max-content;background:none}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}
.reactions{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.reactions span{padding:1px 7px;border:1px solid var(--line);border-radius:8px;background:var(--panel);font-size:13px}
.reactions .mine{border-color:var(--accent);background:var(--mark)}
.poll{max-width:420px;margin-top:6px;padding:10px 14px;border:1px solid var(--line);border-radius:8px;background:var(--panel)}
.poll ul{margin:6px 0 0;padding-left:20px}
.empty{padding:60px 0;text-align:center;color:var(--muted)}
dialog{max-width:96vw;max-height:96vh;padding:0;border:0;background:none;overflow:hidden}
dialog::backdrop{background:rgb(0 0 0/85%)}
dialog img{display:block;max-width:96vw;max-height:92vh;border-radius:6px;cursor:zoom-out}
@media(max-width:700px){main{padding:16px 10px 60px}.bar{padding:8px 10px}.top{position:static}.day{top:4px}.msg{grid-template-columns:32px minmax(0,1fr);gap:0 10px;padding:2px}.avatar{width:32px;height:32px}}
`;

export const PRINT_STYLE = `
body{background:#fff;font-size:10.5pt}
main{max-width:none;padding:0}
.msg{display:block;position:relative;min-height:0;padding:0 0 0 50px;content-visibility:visible}
.msg:hover{background:none}
.msg>.avatar{position:absolute;top:2px;left:0;width:36px;height:36px}
.head,.day{break-after:avoid}
.day{position:static;width:auto;border-bottom:1px solid var(--line);border-radius:0;background:none;text-align:center}
.shot,.embed,.file,.poll,.sticker{break-inside:avoid}
.shot img{max-width:300px;max-height:260px}
.spoiler:not(.open){background:var(--soft);color:inherit}
.spoiler:not(.open) *{visibility:visible}
.shot.hide img{filter:none}
.sticker{width:90px;height:90px}
@page{size:A4;margin:16mm 14mm 18mm}
`;

export const IMAGE_STYLE = `
html{zoom:2}
::-webkit-scrollbar{display:none}
main{display:flow-root;width:720px;max-width:none;margin:0;padding:20px 20px 24px}
.day{position:static;margin:16px auto 4px}
.day:first-child{margin-top:0}
.msg{content-visibility:visible}
.msg:hover{background:none}
.avatar{color:#fff}
.avatar img{background:var(--bg)}
.mention{color:var(--title)}
.spoiler:not(.open){background:var(--muted)}
.shot{background:none;cursor:auto}
.shot img{border-radius:8px}
`;

export const HTML_SCRIPT = `
(async () => {
    const $ = selector => document.querySelector(selector);
    const locked = $("#locked");
    try {
        const decode = text => Uint8Array.from(atob(text), letter => letter.charCodeAt(0));
        const key = await crypto.subtle.importKey("raw", decode($("#key").textContent), "AES-GCM", false, ["decrypt"]);
        const blocks = [...document.querySelectorAll(".block")];
        const texts = [];
        for (const [index, block] of blocks.entries()) {
            const iv = decode(block.textContent.slice(0, 16));
            const additionalData = new TextEncoder().encode(index + "/" + blocks.length);
            const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData }, key, decode(block.textContent.slice(16)));
            texts.push(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
            block.remove();
        }
        const [shell, ...messages] = texts;
        document.body.insertAdjacentHTML("beforeend", shell);
        for (const text of messages) $("main").insertAdjacentHTML("beforeend", text);
        document.title = $(".bar strong").textContent;
    } catch {
        locked.hidden = false;
        return;
    }
    const rows = [...document.querySelectorAll(".msg")];
    const days = [...document.querySelectorAll(".day")];
    const texts = new Map();
    const search = $("#search"), person = $("#person"), kind = $("#kind"), count = $("#count"), viewer = $("#viewer");
    const textOf = row => {
        if (!texts.has(row)) texts.set(row, row.textContent.toLowerCase());
        return texts.get(row);
    };
    const apply = () => {
        const words = search.value.toLowerCase().split(/\\s+/).filter(Boolean);
        const active = Boolean(words.length || person.value || kind.value);
        const visibleDays = new Set();
        let shown = 0;
        for (const row of rows) {
            const match = (!person.value || row.dataset.author === person.value)
                && (!kind.value || row.dataset.has.split(" ").includes(kind.value))
                && words.every(word => textOf(row).includes(word));
            row.hidden = !match;
            if (!match) continue;
            shown++;
            visibleDays.add(row.dataset.day);
        }
        for (const day of days) day.hidden = !visibleDays.has(day.dataset.day);
        document.body.classList.toggle("filtering", active);
        count.textContent = active ? shown.toLocaleString(document.documentElement.lang) + " / " + rows.length.toLocaleString(document.documentElement.lang) : "";
        $("#empty").hidden = shown > 0;
    };
    let timer;
    search.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(apply, 120);
    });
    person.addEventListener("change", apply);
    kind.addEventListener("change", apply);
    $("#theme").addEventListener("click", () => {
        const root = document.documentElement;
        const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
        root.dataset.theme = dark ? "light" : "dark";
    });
    viewer.addEventListener("click", () => viewer.close());
    const jump = target => {
        if (target.hidden) {
            search.value = person.value = kind.value = "";
            apply();
        }
        target.scrollIntoView({ block: "center" });
        target.classList.add("flash");
        setTimeout(() => target.classList.remove("flash"), 1600);
    };
    document.addEventListener("click", event => {
        const spoiler = event.target.closest(".spoiler:not(.open)");
        const shot = event.target.closest(".shot");
        const reply = event.target.closest("a.reply");
        const target = reply && document.getElementById(reply.hash.slice(1));
        if (!spoiler && !shot && !target) return;
        event.preventDefault();
        if (spoiler) spoiler.classList.add("open");
        else if (shot && shot.classList.contains("hide")) shot.classList.remove("hide");
        else if (shot) {
            viewer.querySelector("img").src = shot.href;
            viewer.showModal();
        } else jump(target);
    });
    document.addEventListener("keydown", event => {
        if (event.key === "/" && !event.target.matches("input,select")) {
            event.preventDefault();
            search.focus();
        } else if (event.key === "Enter" && event.target.matches(".spoiler")) event.target.classList.add("open");
    });
    document.addEventListener("error", event => {
        if (event.target.matches?.(".avatar img")) event.target.remove();
    }, true);
    const linked = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (linked) jump(linked);
})();
`;
