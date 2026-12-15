// Loads the writings index (built by build-writings-index.py) and renders a
// writing's Markdown when someone opens it. Everything happens in the browser.
window.Writings = (() => {
    "use strict";

    const BASE = "/engl1051c-portfolio/writings/";
    let indexPromise = null;

    function load() {
        if (!indexPromise) {
            indexPromise = fetch(BASE + "index.json", { cache: "no-cache" })
                .then((r) => (r.ok ? r.json() : { writings: [] }))
                .then((data) => (Array.isArray(data.writings) ? data.writings : []))
                .then((list) => list.map((w) => ({ ...w, date: displayDate(w) })))
                .catch(() => []);
        }
        return indexPromise;
    }

    // Dates show as month.day.year, e.g. 10.3.2026. Ones the index couldn't read stay as typed.
    function displayDate(w) {
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(w.sortDate || "");
        if (!m) return w.date;
        const typed = w.date.trim();
        if (/^\d{4}$/.test(typed)) return typed; // only a year was given
        if (/^([a-z]+ \d{4}|\d{4}-\d{1,2})$/i.test(typed)) return `${+m[2]}.${m[1]}`; // no day given
        return `${+m[2]}.${+m[3]}.${m[1]}`;
    }

    // Group writings by a list field ("themes" or "collections"), case-insensitively.
    function groupBy(writings, field) {
        const groups = new Map();
        for (const w of writings) {
            for (const name of w[field] || []) {
                const key = name.toLowerCase();
                if (!groups.has(key)) groups.set(key, { name, writings: [] });
                groups.get(key).writings.push(w);
            }
        }
        return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
    }

    async function body(entry) {
        const url = BASE + entry.path.split("/").map(encodeURIComponent).join("/");
        const res = await fetch(url, { cache: "no-cache" });
        if (!res.ok) throw new Error(`could not load ${entry.path}`);
        return renderMarkdown(stripFrontMatter(await res.text()));
    }

    function stripFrontMatter(text) {
        text = text.replace(/^﻿/, "");
        const m = text.match(/^---\s*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\s*(?:\r?\n|$)/);
        return m ? text.slice(m[0].length) : text;
    }

    // ---- A small Markdown renderer --------------------------------------
    // Covers what Google Docs' Markdown export produces: headings, paragraphs,
    // emphasis, links, images, lists, block quotes, rules and line breaks.
    // Single line breaks are kept, so poems keep their lines.
    const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

    function safeUrl(url, forImage) {
        const u = url.trim();
        if (/^(https?:|mailto:|#|\/|\.\.?\/)/i.test(u) || !/^[a-z][\w+.-]*:/i.test(u)) return u;
        if (forImage && /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(u)) return u;
        return "#";
    }

    function inline(src) {
        const slots = [];
        const hold = (html) => `\u0000${slots.push(html) - 1}\u0000`;
        let s = src;
        s = s.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${escapeHtml(c)}</code>`));
        // ![description](/engl1051c-portfolio/images/name.png "left") -- the optional word in
        // quotes places the picture: left or right (text wraps around it) or center.
        s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+["“]([^"”]*)["”])?\)/g, (_, alt, url, place) => {
            const src = escapeHtml(safeUrl(url, true));
            const spot = /^(left|right|center)$/i.test((place || "").trim()) ? place.trim().toLowerCase() : "";
            // wrapped text follows the outline of the ink rather than its box
            const style = spot === "left" || spot === "right" ? ` style="shape-outside:url(&quot;${src.replace(/&quot;/g, "%22")}&quot;)"` : "";
            return hold(`<img alt="${escapeHtml(alt)}" src="${src}"${spot ? ` class="place-${spot}"` : ""}${style}>`);
        });
        s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
            (_, text, url) => hold(`<a href="${escapeHtml(safeUrl(url, false))}" rel="noopener">${inline(text)}</a>`));
        s = s.replace(/\\([\\`*_{}\[\]()#+\-.!|>~])/g, (_, c) => hold(escapeHtml(c)));
        s = escapeHtml(s);
        s = s.replace(/(\*\*\*|___)(?=\S)([\s\S]*?\S)\1/g, "<strong><em>$2</em></strong>");
        s = s.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "<strong>$2</strong>");
        s = s.replace(/(\*|_)(?=\S)([\s\S]*?\S)\1/g, "<em>$2</em>");
        s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>");
        return s.replace(/\u0000(\d+)\u0000/g, (_, i) => slots[+i]);
    }

    function lineBreaks(lines) {
        return lines.map((l) => inline(l.replace(/(\\|\s{2,})$/, ""))).join("<br>\n");
    }

    function renderMarkdown(md) {
        const lines = md.replace(/\r\n?/g, "\n").split("\n");
        const out = [];
        let i = 0;
        while (i < lines.length) {
            const line = lines[i];
            if (!line.trim()) { i++; continue; }

            let m;
            if ((m = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/))) {
                const n = m[1].length;
                out.push(`<h${n}>${inline(m[2])}</h${n}>`);
                i++;
            } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
                out.push("<hr>");
                i++;
            } else if (/^\s*>/.test(line)) {
                const block = [];
                while (i < lines.length && /^\s*>/.test(lines[i])) block.push(lines[i++].replace(/^\s*>\s?/, ""));
                out.push(`<blockquote>${renderMarkdown(block.join("\n"))}</blockquote>`);
            } else if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
                const ordered = /^\s*\d/.test(line);
                const items = [];
                while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
                    items.push(`<li>${inline(lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, ""))}</li>`);
                }
                const tag = ordered ? "ol" : "ul";
                out.push(`<${tag}>${items.join("")}</${tag}>`);
            } else {
                const para = [];
                while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*>|\s*([-*+]|\d+[.)])\s+)/.test(lines[i])) {
                    para.push(lines[i++]);
                }
                if (!para.length) para.push(lines[i++]); // never stall on an odd line
                out.push(`<p>${lineBreaks(para)}</p>`);
            }
        }
        return out.join("\n");
    }

    return { load, groupBy, body, renderMarkdown };
})();
