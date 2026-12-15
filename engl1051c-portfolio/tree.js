(() => {
    "use strict";

    // ---- Layout & timing knobs ------------------------------------------
    const BASE_FROM_BOTTOM = 0.05;  // trunk base: 5% up from the bottom
    const TOP_FROM_BOTTOM = 0.72;   // top of the canopy: 72% up from the bottom
    const GROW_SECONDS = 7.0;       // sapling -> full tree
    const TEXT_DELAY = 0.2;         // pause after the tree before writing
    const TEXT_SECONDS = 2.6;       // handwriting sweep for the title
    const NAME_DELAY = -0.5;        // gap before the byline (negative: it starts as the title finishes)
    const NAME_SECONDS = 1.1;       // handwriting sweep for "Max Zhang"
    const SEED = 1051;              // same tree on every visit

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ---- Seeded random ---------------------------------------------------
    function mulberry32(a) {
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    const rand = mulberry32(SEED);            // branch structure
    const leafRand = mulberry32(SEED * 7 + 3); // foliage, so leaf tweaks never reshape the branches
    const rr = (a, b) => a + (b - a) * rand();
    const lr = (a, b) => a + (b - a) * leafRand();
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const UP = -Math.PI / 2;

    // Keep angles in the upper half-plane, allowing a slight droop.
    function tame(a) {
        let d = a - UP;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        return UP + clamp(d, -Math.PI / 2 - 0.25, Math.PI / 2 + 0.25);
    }

    // ---- Tree generation (unit space, base at 0,0, up is -y) -------------
    const MAX_DEPTH = 5;
    const LENGTHS = [30, 40, 25, 15, 9, 5];
    const SIDE_COUNTS = [1, 2, 2, 2, 1, 0];
    const GROW_SPEED = 26; // units per "growth second" (normalised later)

    const branches = [];
    const leaves = [];
    const leafCandidates = [];
    const LEAF_REACH = 3.2;    // how far leaves sit from their twig
    const LEAF_SPACING = 2.3;  // minimum distance between leaves: larger = sparser

    function makeBranch(x, y, ang, len, w0, depth, t0) {
        const steps = Math.max(3, Math.ceil(len / 1.1));
        const step = len / steps;
        const phase = rr(0, Math.PI * 2);
        const freq = rr(0.6, 1.4);
        const amp = depth === 0 ? 0.16 : 0.18 + depth * 0.03;
        const w1 = Math.max(0.18, w0 * (depth >= MAX_DEPTH ? 0.35 : 0.62));

        const pts = [{ x, y, a: ang, d: 0 }];
        let a = ang;
        for (let i = 1; i <= steps; i++) {
            const s = i / steps;
            // snaking: a slow sinusoidal wander of the heading
            a += Math.sin(phase + s * freq * Math.PI * 2) * amp * step * 0.22;
            // Japanese maple habit: upper branches arch out toward the horizontal
            if (depth >= 2) {
                const goingRight = Math.cos(a) >= 0;
                const target = goingRight ? -0.28 : -Math.PI + 0.28;
                a += (target - a) * 0.018 * depth * step;
            } else if (depth === 1) {
                const target = UP + (Math.cos(a) >= 0 ? 0.8 : -0.8);
                a += (target - a) * 0.025 * step;
            } else {
                a += (UP - a) * 0.012 * step;
            }
            a = tame(a);
            x += Math.cos(a) * step;
            y += Math.sin(a) * step;
            pts.push({ x, y, a, d: s * len });
        }

        const b = { pts, len, w0, w1, depth, t0, dur: len / GROW_SPEED };
        branches.push(b);

        const tAt = (frac) => t0 + frac * b.dur;
        const wAt = (frac) => w0 + (w1 - w0) * frac;
        const ptAt = (frac) => pts[Math.round(frac * (pts.length - 1))];

        if (depth < MAX_DEPTH) {
            // side branches along the length, alternating sides
            const n = SIDE_COUNTS[depth];
            let side = rand() < 0.5 ? -1 : 1;
            for (let i = 0; i < n; i++) {
                const frac = n === 1 ? rr(0.45, 0.7) : rr(0.3, 0.85) * (0.6 + 0.4 * (i + 1) / n);
                const p = ptAt(frac);
                const childAng = tame(p.a + side * rr(0.55, 1.0));
                makeBranch(p.x, p.y, childAng, LENGTHS[depth + 1] * rr(0.7, 1.05),
                    wAt(frac) * 0.62, depth + 1, tAt(frac));
                side = -side;
            }

            // terminal fork: the trunk splits into leaders, others fork in two
            const end = pts[pts.length - 1];
            const forks = depth === 0
                ? [-1.0, -0.35, 0.3, 0.95].map(o => o + rr(-0.1, 0.1))
                : [-rr(0.25, 0.5), rr(0.25, 0.5)];
            for (const o of forks) {
                const lenScale = depth === 0 ? rr(0.85, 1.1) : rr(0.75, 1.05);
                makeBranch(end.x, end.y, tame(end.a + o), LENGTHS[depth + 1] * lenScale,
                    w1 * (depth === 0 ? 0.62 : 0.8), depth + 1, t0 + b.dur);
            }
        }

        // foliage candidates along the outer branches; thinned to an even spread below
        burnLegacyDraws(depth, len);
        if (depth >= MAX_DEPTH - 2) {
            const nx0 = (a) => -Math.sin(a), ny0 = (a) => Math.cos(a);
            for (let d = len * 0.2; d <= len + 0.01; d += 0.8) {
                const frac = Math.min(1, d / len);
                const p = ptAt(frac);
                for (let k = 0; k < 2; k++) {
                    const off = lr(-LEAF_REACH, LEAF_REACH);
                    leafCandidates.push({
                        x: p.x + nx0(p.a) * off + lr(-0.6, 0.6),
                        y: p.y + ny0(p.a) * off + lr(-0.6, 0.6) - 0.5,
                        a: p.a,
                        t: tAt(frac),
                    });
                }
            }
        }
        return b;
    }

    // The tree's branch layout was tuned with an earlier leaf pass that drew from the
    // same random stream. Draw (and discard) the same numbers so the layout stays put.
    function burnLegacyDraws(depth, len) {
        if (depth < MAX_DEPTH - 1) return;
        const spacing = depth === MAX_DEPTH ? 2.0 : 3.2;
        for (let d = len * 0.35; d <= len + 0.01; d += spacing) {
            const frac = Math.min(1, d / len);
            const count = frac > 0.85 && depth === MAX_DEPTH ? 2 : (rand() < 0.75 ? 1 : 0);
            for (let i = 0; i < count * 9; i++) rand();
        }
    }

    const LEAF_COLORS = ["#a3161f", "#b81d24", "#c8232c", "#8f1418", "#d6372b", "#b5281c", "#e0502f", "#7d1216"];
    function pickLeafColor() {
        return LEAF_COLORS[Math.floor(leafRand() * LEAF_COLORS.length)];
    }

    makeBranch(0, 0, UP + 0.14, LENGTHS[0], 6.0, 0, 0);

    // Blue-noise thinning: visit candidates in random order and keep one only if
    // no kept leaf is within LEAF_SPACING. Gives even coverage with no clumps.
    (function placeLeaves() {
        for (let i = leafCandidates.length - 1; i > 0; i--) {
            const j = Math.floor(leafRand() * (i + 1));
            [leafCandidates[i], leafCandidates[j]] = [leafCandidates[j], leafCandidates[i]];
        }
        const cell = LEAF_SPACING / Math.SQRT2;
        const grid = new Map();
        const key = (gx, gy) => gx * 100003 + gy;
        const r2 = LEAF_SPACING * LEAF_SPACING;
        for (const c of leafCandidates) {
            const gx = Math.floor(c.x / cell), gy = Math.floor(c.y / cell);
            let ok = true;
            for (let dx = -2; dx <= 2 && ok; dx++) {
                for (let dy = -2; dy <= 2 && ok; dy++) {
                    const o = grid.get(key(gx + dx, gy + dy));
                    if (o && (o.x - c.x) ** 2 + (o.y - c.y) ** 2 < r2) ok = false;
                }
            }
            if (!ok) continue;
            grid.set(key(gx, gy), c);
            leaves.push({
                x: c.x,
                y: c.y,
                size: lr(2.0, 2.6),
                rot: c.a + Math.PI / 2 + lr(-0.9, 0.9),
                t: c.t + lr(0.05, 0.45),
                color: pickLeafColor(),
                alpha: lr(0.85, 0.97),
            });
        }
    })();

    // Normalise growth time to [0, 1].
    let tMax = 0;
    for (const b of branches) tMax = Math.max(tMax, b.t0 + b.dur);
    for (const l of leaves) tMax = Math.max(tMax, l.t + 0.35);
    for (const b of branches) { b.t0 /= tMax; b.dur /= tMax; }
    for (const l of leaves) l.t /= tMax;
    const LEAF_GROW = 0.35 / tMax;
    leaves.sort((a, b) => a.t - b.t);

    // Bounding box of the finished tree.
    let minX = Infinity, maxX = -Infinity, minY = Infinity;
    for (const b of branches) for (const p of b.pts) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y);
    }
    for (const l of leaves) {
        minX = Math.min(minX, l.x - l.size); maxX = Math.max(maxX, l.x + l.size);
        minY = Math.min(minY, l.y - l.size);
    }

    // ---- Palmate maple leaf (unit size, stem at origin, pointing up) ----
    function traceLeaf(p) {
        const lobes = [
            [-2.25, 0.55], [-1.5, 0.82], [-0.75, 0.97], [0, 1.0],
            [0.75, 0.97], [1.5, 0.82], [2.25, 0.55],
        ];
        const cx = 0, cy = -0.32; // leaf centre, above the stem
        const at = (ang, r) => [cx + Math.sin(ang) * r, cy - Math.cos(ang) * r];
        const sinusR = 0.3;
        let [sx, sy] = at(-2.7, sinusR);
        p.moveTo(0, 0);
        p.lineTo(sx, sy);
        for (let i = 0; i < lobes.length; i++) {
            const [ang, len] = lobes[i];
            const nextSinus = i < lobes.length - 1 ? (ang + lobes[i + 1][0]) / 2 : 2.7;
            const [tx, ty] = at(ang, len);
            const [c1x, c1y] = at(ang - 0.33, len * 0.62);
            const [c2x, c2y] = at(ang + 0.33, len * 0.62);
            const [nx, ny] = at(nextSinus, sinusR);
            p.quadraticCurveTo(c1x, c1y, tx, ty);
            p.quadraticCurveTo(c2x, c2y, nx, ny);
        }
        p.closePath();
        return p;
    }
    const leafPath = traceLeaf(new Path2D());

    // The same leaf as SVG path data (for the themes ornament).
    function leafSvg(cx, cy, size) {
        const f = (v) => v.toFixed(2);
        const X = (x) => f(cx + x * size), Y = (y) => f(cy + y * size);
        let d = "";
        traceLeaf({
            moveTo: (x, y) => { d += `M${X(x)} ${Y(y)}`; },
            lineTo: (x, y) => { d += `L${X(x)} ${Y(y)}`; },
            quadraticCurveTo: (a, b, x, y) => { d += `Q${X(a)} ${Y(b)} ${X(x)} ${Y(y)}`; },
            closePath: () => { d += "Z"; },
        });
        return d;
    }


    // ---- Canvas ----------------------------------------------------------
    const canvas = document.getElementById("tree");
    const ctx = canvas.getContext("2d");
    const html = document.documentElement;
    let groundHalf = 0; // half the length of the ground line
    let W = 0, H = 0, dpr = 1, scale = 1, ox = 0, oy = 0;
    let scrollX = 0, scrollY = 0; // page scroll applied to drawing (views only)

    const ROOT = "/engl1051c-portfolio/";
    const VIEWS = ["timeline", "themes", "collections"];
    const MORPH_SECONDS = 2.4;     // tree -> branch
    const UNMORPH_SECONDS = 2.0;   // branch -> tree
    const REGROW_SECONDS = 3.0;    // timeline -> tree: the branch shrinks to a sapling, then grows
    const SHRINK_PART = 0.38;      // how much of that is the shrinking
    const OPEN_SECONDS = 0.85;     // a theme / collection leaf expanding into its own branch
    const CLOSE_SECONDS = 0.45;    // and folding back up
    const REVEAL_SECONDS = 1.6;    // a view growing in on its own (direct visit)
    const LEAF_COLORS_ITEMS = ["#b81d24", "#a3161f", "#d6372b", "#8f1418", "#c8232c", "#e0502f"];

    // Where each part of the tree goes when it morphs into a branch.
    // Timeline (vertical): ordered by growth, so the trunk unrolls first.
    // Themes / collections (horizontal): ordered left to right.
    let tEnd = 0;
    for (const b of branches) tEnd = Math.max(tEnd, b.t0 + b.dur);
    for (const b of branches) {
        b.delay = 0.28 * (1 - b.depth / MAX_DEPTH); // twigs pull in first, the trunk last
        for (const p of b.pts) {
            p.st = (b.t0 + (p.d / b.len) * b.dur) / tEnd;
            p.sh = (p.x - minX) / (maxX - minX);
        }
    }
    for (const l of leaves) {
        l.fall = lr(0, 0.32);   // when it lets go
        l.drift = lr(-1, 1);    // sideways drift as it falls
        l.spin = lr(-4, 4);
        l.drop = lr(0.45, 0.85);
    }

    function setBaseTransform() {
        ctx.setTransform(dpr, 0, 0, dpr, -scrollX * dpr, -scrollY * dpr);
    }

    function layout() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = html.clientWidth;
        H = html.clientHeight;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);

        const treeHeightPx = (TOP_FROM_BOTTOM - BASE_FROM_BOTTOM) * H;
        scale = treeHeightPx / -minY;
        const maxWidth = W * 0.94;
        if ((maxX - minX) * scale > maxWidth) scale = maxWidth / (maxX - minX);
        ox = W / 2 - scale * (minX + maxX) / 2;
        oy = H * (1 - BASE_FROM_BOTTOM);
        placeOrnaments();
        buildGeometry();
    }

    // ---- Hanging ornaments ------------------------------------------------
    const ornamentNav = document.querySelector(".ornaments");
    const ornaments = [...document.querySelectorAll(".ornament")];
    const rock = document.getElementById("rock");
    const leafIcon = document.getElementById("ornament-leaf");
    if (leafIcon) leafIcon.setAttribute("d", leafSvg(24, 41, 17));

    // Each ornament hangs from the lowest branch point near its spot in the canopy
    // (data-fx: 0 = left edge, 1 = right edge). Its string clears the foliage
    // below that point, then drops a further data-string units.
    const hangPoints = ornaments.map((el) => {
        const tx = minX + parseFloat(el.dataset.fx) * (maxX - minX);
        let best = null;
        for (const b of branches) {
            if (b.depth < 1 || b.depth > 3) continue;
            for (const p of b.pts) {
                if (Math.abs(p.x - tx) > 1.5) continue;
                if (!best || p.y > best.y) best = p;
            }
        }
        const hx = best ? best.x : tx, hy = best ? best.y : minY * 0.4;
        let foliageBottom = hy;
        for (const l of leaves) {
            if (Math.abs(l.x - hx) < 3) foliageBottom = Math.max(foliageBottom, l.y + l.size * 0.9);
        }
        return { x: hx, y: hy, len: foliageBottom - hy + parseFloat(el.dataset.string) };
    });

    function placeOrnaments() {
        const size = clamp(11 * scale, 48, 76);
        ornaments.forEach((el, i) => {
            const h = hangPoints[i];
            el.style.left = `${ox + h.x * scale}px`;
            el.style.top = `${oy + h.y * scale}px`;
            el.style.setProperty("--string", `${h.len * scale}px`);
            el.style.setProperty("--size", `${size}px`);
            el.style.setProperty("--sway", `${4 + i * 0.7}s`);
            el.style.setProperty("--delay", `${i * 0.25}s`);
        });
        // the rock rests on the ground line, right of the trunk and clear of the leaf ornament
        const rockW = clamp(17 * scale, 62, 112);
        rock.style.width = `${rockW}px`;
        const leafHang = hangPoints[ornaments.findIndex((el) => el.dataset.view === "themes")];
        const rockX = Math.max(W * 0.15, leafHang.x * scale + size / 2 + rockW / 2 + 6);
        groundHalf = Math.max(W * 0.18, rockX + rockW * 0.5 + 10);
        rock.style.left = `${ox + rockX}px`;
        rock.style.top = `${oy + 1}px`;
    }

    let ornamentsShown = false;
    function showOrnaments() {
        ornamentNav.classList.remove("away");
        if (ornamentsShown) return;
        ornamentsShown = true;
        for (const el of [...ornaments, rock]) el.classList.add("shown");
    }

    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
    const smooth = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

    // Real seconds -> growth progress. Slow, tentative start (the sapling), then it surges.
    function growthAt(sec) {
        const r = clamp(sec / GROW_SECONDS, 0, 1);
        return r < 1 ? (0.5 - 0.5 * Math.cos(Math.PI * r)) * 0.55 + r * 0.45 : 1;
    }

    const BARK = "#2e2421";

    // ---- Views: data and geometry ----------------------------------------
    let data = null; // { writings, themes, collections }
    const geo = {};  // per view: { curve(s), width(s), ui, contentW, contentH, items }

    // The final reflection letter has its own rock. It is on the timeline too, but not in themes or collections.
    const isFinalLetter = (w) => /(^|\/)final_letter\.md$/i.test(w.path || "");
    let finalLetter = { title: "final reflection letter", path: "final_letter.md" };

    const ready = window.Writings.load().then((all) => {
        finalLetter = all.find(isFinalLetter) || finalLetter;
        const writings = all.filter((w) => !isFinalLetter(w));
        data = {
            writings: all,
            themes: window.Writings.groupBy(writings, "themes"),
            // letters (e1_l1 files, or a collection called "letters") stay out of this view
            collections: window.Writings.groupBy(writings.filter((w) => !isLetter(w)), "collections")
                .filter((g) => !/^letters?$/i.test(g.name.trim())),
        };
        buildGeometry();
    });

    function itemsFor(view) {
        if (!data) return [];
        if (view === "timeline") {
            return timelineItems();
        }
        return data[view].map((g) => ({
            title: g.name,
            meta: `${g.writings.length} ${g.writings.length === 1 ? "piece" : "pieces"}`,
            group: g,
        }));
    }

    // Files are named e1_d2 (essay 1, draft 2) and e1_l3 (letter 3 for essay 1).
    function fileRole(w) {
        const m = /^e(\d+)[_-]([dl])(\d+)/i.exec((w.path || "").split("/").pop());
        return m ? { essay: +m[1], kind: m[2].toLowerCase(), number: +m[3] } : null;
    }

    function isLetter(w) {
        const role = fileRole(w);
        return !!role && role.kind === "l";
    }

    // One item per writing, except letters: those hang from the branch of their essay's
    // first draft (the lowest draft number on the timeline). A letter whose essay isn't on the timeline keeps its own place.
    function timelineItems() {
        const inEssays = (w) => (w.collections || []).some((c) => /^essays?$/i.test(c.trim()));
        const item = (w) => ({ title: w.title, meta: w.date || "undated", writing: w });
        const letters = new Map();
        for (const w of data.writings) {
            const role = fileRole(w);
            if (!role || role.kind !== "l") continue;
            if (!letters.has(role.essay)) letters.set(role.essay, []);
            letters.get(role.essay).push(w);
        }
        for (const list of letters.values()) list.sort((a, b) => fileRole(a).number - fileRole(b).number);
        const firstDraft = new Map(); // essay number -> its earliest draft
        for (const w of data.writings) {
            const role = fileRole(w);
            if (!role || role.kind !== "d" || !inEssays(w)) continue;
            const first = firstDraft.get(role.essay);
            if (!first || role.number < fileRole(first).number) firstDraft.set(role.essay, w);
        }
        const attached = new Set();
        const essays = new Map();
        for (const w of data.writings) {
            if (!inEssays(w) || isLetter(w)) continue;
            const role = fileRole(w);
            const own = (role && firstDraft.get(role.essay) === w && letters.get(role.essay)) || [];
            essays.set(w, own);
            own.forEach((l) => attached.add(l));
        }
        return data.writings.filter((w) => !attached.has(w)).map((w) =>
            essays.has(w) ? { ...item(w), essay: true, letters: essays.get(w).map(item) } : item(w));
    }

    function buildGeometry() {
        if (!W) return;
        for (const view of VIEWS) geo[view] = geometryFor(view);
        if (VIEWS.includes(state.view)) positionItems();
    }

    function geometryFor(view) {
        const items = itemsFor(view);
        const n = items.length;
        const ui = clamp(Math.min(W, H) / 800, 0.75, 1.2);

        if (view === "timeline") {
            // A long vertical branch; entries alternate left and right, oldest at the top.
            // On narrow screens the branch runs down the left and every entry sits on the right.
            const narrow = W < 640;
            const top = Math.max(narrow ? 150 : 180, H * 0.2);
            const spacing = narrow ? 170 : 140 * ui; // room for two-line titles
            const essaySpacing = narrow ? 235 : 180 * ui; // essays have longer branches, with letters on them
            // the final letter isn't a side branch: it is the leaf the whole line ends in
            const last = items.find((it) => isFinalLetter(it.writing));
            const along = items.filter((it) => it !== last);
            const rows = along.map((it) => (it.essay ? essaySpacing : spacing));
            const len = Math.max(H * 0.62, rows.reduce((a, b) => a + b, 0) + 80 * ui);
            const cx = narrow ? Math.max(36, W * 0.12) : W / 2;
            const waves = len / 200;
            const curve = (s) => ({ x: cx + 12 * ui * Math.sin(s * waves * Math.PI), y: top + s * len });
            const width = (s) => (17 - 10 * s) * ui;
            const reach = narrow ? Math.min(72, W * 0.2) : Math.min(120 * ui, W * 0.16);
            const labelW = narrow
                ? W - (cx + 12 * ui + reach + 30 * ui * 1.2 + 10) - 14
                : Math.max(110, W / 2 - reach - 82 * ui);
            const list = alternate(along, { curve, len, first: 40 * ui, spacing, rows, reach, labelW, narrow, ui });
            list.forEach((it) => { if (it.essay) essayBranch(it, { narrow, ui, cx }); });
            let contentH = top + len + 120;
            if (last) {
                const end = finalLeaf(last, { curve, width, narrow, ui });
                list.push(end);
                contentH = end.end.y + (narrow ? 110 : end.size * 1.35 + 150);
            }
            return { curve, width, ui, contentW: W, contentH, items: list };
        }

        // Themes / collections: a horizontal branch; leaves alternate up and down.
        const yc = H * 0.52;
        const margin = Math.max(70, W * 0.08);
        const inner = Math.max(W - 2 * margin, (n + 1) * 150 * ui);
        const curve = (s) => ({ x: margin + s * inner, y: yc + 10 * ui * Math.sin((s * inner / 210) * Math.PI) });
        const width = (s) => (16 - 8 * s) * ui;
        const reach = Math.min(95 * ui, H * 0.14);
        const gap = inner / (n + 1);
        const list = items.map((it, i) => {
            const s = (i + 1) / (n + 1);
            const side = i % 2 ? 1 : -1; // -1 = up
            const base = curve(s);
            const end = { x: base.x + 16 * ui, y: base.y + side * reach };
            const ctrl = { x: base.x + 2 * ui, y: base.y + side * reach * 0.55 };
            return {
                ...it, s, base, ctrl, end, size: 32 * ui,
                label: {
                    // clear the leaf, which points away from the branch
                    x: end.x, y: end.y + side * (32 * ui * 1.4 + 4),
                    align: "center",
                    transform: side < 0 ? "translate(-50%, -100%)" : "translate(-50%, 0)",
                    maxW: Math.max(190, gap * 1.8),
                },
            };
        });
        return { curve, width, ui, contentW: margin * 2 + inner, contentH: H, items: list };
    }

    // Entries along a vertical branch, alternating sides (all on the right when narrow).
    function alternate(items, { curve, len, first, spacing, rows, reach, labelW, narrow, ui }) {
        let y = first;
        return items.map((it, i) => {
            const row = rows ? rows[i] : spacing;
            const s = (y + row / 2) / len;
            y += row;
            const side = narrow || i % 2 === 0 ? 1 : -1;
            const base = curve(s);
            const end = { x: base.x + side * reach, y: base.y - 26 * ui };
            const ctrl = { x: base.x + side * reach * 0.45, y: base.y + 8 * ui };
            return {
                ...it, s, base, ctrl, end, size: 30 * ui,
                label: {
                    x: end.x + side * (30 * ui * 1.2 + 10), y: end.y,
                    align: side > 0 ? "left" : "right",
                    transform: side > 0 ? "translate(0, -50%)" : "translate(-100%, -50%)",
                    maxW: labelW,
                },
            };
        });
    }

    // The timeline's own tip: the branch runs on a little further and ends in a large leaf.
    function finalLeaf(it, { curve, width, narrow, ui }) {
        const base = curve(1), before = curve(0.985);
        const d = Math.hypot(base.x - before.x, base.y - before.y) || 1;
        const on = (px) => ({ x: base.x + ((base.x - before.x) / d) * px, y: base.y + ((base.y - before.y) / d) * px });
        const end = on(40 * ui), size = 46 * ui;
        return {
            ...it, s: 1, base, ctrl: on(20 * ui), end, size, thick: [width(1), width(1) * 0.6],
            label: narrow
                ? { x: end.x + size * 1.2 + 10, y: end.y + size * 0.5, align: "left", transform: "translate(0, -50%)", maxW: W - end.x - size * 1.2 - 24 }
                : { x: end.x, y: end.y + size * 1.35 + 10, align: "center", transform: "translate(-50%, 0)", maxW: W * 0.8 },
        };
    }

    // An essay's branch on the timeline: longer and thicker, a bigger leaf at the end,
    // and a small leaf along it for each attached letter.
    function essayBranch(it, { narrow, ui, cx }) {
        const side = it.end.x >= it.base.x ? 1 : -1;
        const n = it.letters.length;
        const reach = narrow ? W * 0.52 : Math.min((190 + 16 * Math.min(n, 6)) * ui, W * 0.24);
        it.size = 40 * ui;
        it.thick = [8.5 * ui, 3.4 * ui];
        it.end = { x: it.base.x + side * reach, y: it.base.y - 34 * ui };
        it.ctrl = { x: it.base.x + side * reach * 0.45, y: it.base.y + 12 * ui };
        if (narrow) {
            // no room beside it: the title goes underneath
            it.label = { x: it.base.x + 18, y: it.base.y + 24, align: "left", transform: "none", maxW: W - it.base.x - 32 };
        } else {
            const gap = it.size * 1.2 + 10;
            it.label = { ...it.label, x: it.end.x + side * gap, y: it.end.y, maxW: Math.max(110, W / 2 - reach - gap - 36 * ui) };
        }
        it.letters = it.letters.map((l, i) => {
            const u = n === 1 ? 0.52 : 0.24 + (0.54 * i) / (n - 1);
            const base = bezier(it.base, it.ctrl, it.end, u);
            const up = narrow || i % 2 === 0 ? -1 : 1;
            const end = { x: base.x + side * 7 * ui, y: base.y + up * 19 * ui };
            return { ...l, letter: true, u, base, end, up, ctrl: { x: base.x + side * ui, y: base.y + up * 10 * ui }, size: 13 * ui, grow: 0 };
        });
    }

    // ---- A theme or collection opened into its own branch -----------------
    // The clicked leaf rides the tip of a new branch that keeps growing the way its twig
    // already points, up or down. The view pans to make room: the main branch moves near
    // the top of the page for one growing down, near the bottom for one growing up.
    // Either way the oldest entry sits closest to the main branch.
    // k: 0 = closed, 1 = open. Everything is in the main branch's coordinates.
    const opened = { index: -1, k: 0, to: 0, start: 0, from: 0, sub: null, home: { x: 0, y: 0 }, scroll0: 0, scrolled: 0, done: null };

    function subBranch(it) {
        const ui = geo[state.view].ui;
        const narrow = W < 640;
        const cx = narrow ? Math.max(36, W * 0.12) : W / 2;
        const up = it.end.y < it.base.y;
        const dir = up ? -1 : 1;
        const spacing = narrow ? 150 : 118 * ui;
        const first = (narrow ? 30 : 34 * ui) - (up ? 16 * ui : 0);
        const entries = [...it.group.writings].sort((a, b) =>
            (a.sortDate === null) - (b.sortDate === null) ||
            (a.sortDate || "").localeCompare(b.sortDate || "") ||
            a.title.localeCompare(b.title));
        const len = first + entries.length * spacing + (up ? 66 : 50) * ui;
        // where the main branch ends up on the page, with its label on the far side
        const foot = 140;
        const cy = up ? Math.max(H - foot, (narrow ? 160 : 200) + len) : (narrow ? 215 : 275);
        const waves = len / 200;
        const local = (s) => ({ x: 11 * ui * Math.sin(s * waves * Math.PI), y: dir * s * len });
        const curve = (s) => { const p = local(s); return { x: it.base.x + p.x, y: it.base.y + p.y }; };
        const reach = narrow ? Math.min(72, W * 0.2) : Math.min(120 * ui, W * 0.16);
        const labelW = narrow
            ? W - (cx + 11 * ui + reach + 30 * ui * 1.2 + 10) - 14
            : Math.max(110, W / 2 - reach - 82 * ui);
        const items = alternate(
            entries.map((w) => ({ title: w.title, meta: w.date || "undated", writing: w })),
            { curve, len, first, spacing, reach, labelW, narrow, ui });
        return {
            local, len, items, ui,
            pan: { x: cx - it.base.x, y: cy - it.base.y },
            up, dir,
            contentH: up ? cy + foot : Math.max(H, cy + len + 110),
            // where the theme's own label settles: across the main branch from its own branch
            label: { x: narrow ? it.base.x - cx + 14 : it.base.x, y: it.base.y - dir * 20 * ui, tx: narrow ? 0 : -50, ty: up ? 0 : -100 },
        };
    }

    const isOpen = () => opened.index >= 0;

    // How far the view is panned from its resting place (page scroll is separate).
    function panOffset() {
        // leaving the timeline: the labels fade out from wherever the page was scrolled to
        if (regrowing()) return { x: -state.from.x, y: -state.from.y };
        if (!isOpen()) return { x: 0, y: 0 };
        const e = easeInOut(opened.k);
        const { home, sub } = opened;
        return {
            x: -home.x + (sub.pan.x + home.x) * e,
            y: opened.scroll0 - home.y + (sub.pan.y - opened.scrolled + home.y - opened.scroll0) * e,
        };
    }

    const regrowing = () => state.mode === "morph" && state.back && state.view === "timeline";

    const entryProgress = (it) => clamp((smooth(0.2, 1, opened.k) * 1.25 - it.s) / 0.25, 0, 1);

    function drawOpened(it, color) {
        const { sub, k } = opened;
        const tx = it.end.x - it.base.x, ty = it.end.y - it.base.y;
        const L0 = Math.hypot(tx, ty);
        // the twig's slight lean straightens out as the branch lengthens
        const turn = (Math.atan2(ty, tx) - sub.dir * Math.PI / 2) * (1 - smooth(0, 0.45, k));
        const reach = (L0 + (sub.len - L0) * smooth(0.12, 0.9, k)) / sub.len;
        const cos = Math.cos(turn), sin = Math.sin(turn);
        const at = (s) => {
            const p = sub.local(s);
            return { x: it.base.x + p.x * cos - p.y * sin, y: it.base.y + p.x * sin + p.y * cos };
        };
        ctx.strokeStyle = BARK;
        ctx.lineCap = "round";
        const thick = smooth(0, 0.7, k);
        const N = Math.max(14, Math.ceil(sub.len / 8));
        let prev = at(0), before = prev;
        for (let i = 1; i <= N; i++) {
            const f = i / N;
            const q = at(f * reach);
            ctx.lineWidth = ((3.4 - 2 * f) * (1 - thick) + (10 - 6.5 * f) * thick) * sub.ui;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
            before = prev;
            prev = q;
        }
        sub.items.forEach((entry, i) => drawItem(entry, entryProgress(entry), LEAF_COLORS_ITEMS[(i * 5 + 2) % LEAF_COLORS_ITEMS.length], sub.ui));
        drawLeaf(prev, Math.atan2(prev.y - before.y, prev.x - before.x), it.size * (hovered === it ? 1.18 : 1), color, 1);
    }

    // ---- Drawing -----------------------------------------------------------
    // The tree. With a morph ({ k, view, back }) every branch point slides from
    // its place in the tree to its place on the view's branch (k = 0 tree, 1 branch),
    // and the leaves either fall (going) or pop back (returning).
    // While regrowing from the timeline the ground is already there and there are no seed leaves.
    function drawTree(G, m, regrow = false) {
        const k = m ? m.k : 0;
        const g = m ? geo[m.view] : null;
        const vertical = m && m.view === "timeline";

        // ground line drawing outward from the trunk
        drawGround(regrow ? 1 : easeOutCubic(smooth(0, 0.12, G)), 1 - smooth(0, 0.3, k));

        // branches
        const thick = maturity(G);
        const taper = TAPER;
        ctx.save();
        if (k === 0) {
            ctx.beginPath();
            ctx.rect(0, 0, W, oy); // hide the trunk's rounded end below the ground
            ctx.clip();
        }
        ctx.strokeStyle = BARK;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        const tips = [];
        for (const b of branches) {
            if (G <= b.t0) continue;
            const p = Math.min(1, (G - b.t0) / b.dur);
            const kb = m ? easeInOut(clamp((k - b.delay) / 0.72, 0, 1)) : 0;
            const grown = p * b.len;
            const pts = b.pts;
            const last = pts.length - 1;
            const place = (q) => {
                const x = ox + q.x * scale, y = oy + q.y * scale;
                if (!kb) return [x, y];
                const t = g.curve(vertical ? q.st : q.sh);
                return [x + (t.x - x) * kb, y + (t.y - y) * kb];
            };
            for (let i = 0; i < last; i++) {
                const a = pts[i];
                let c = pts[i + 1];
                if (a.d >= grown) break;
                if (c.d > grown) {
                    const f = (grown - a.d) / (c.d - a.d);
                    c = {
                        x: a.x + (c.x - a.x) * f, y: a.y + (c.y - a.y) * f,
                        st: a.st + (c.st - a.st) * f, sh: a.sh + (c.sh - a.sh) * f,
                    };
                }
                const mid = (a.d + Math.min(pts[i + 1].d, grown)) / 2;
                const base = b.w0 + (b.w1 - b.w0) * (mid / b.len);
                const tipFactor = p < 1 ? clamp((grown - mid) / taper + 0.2, 0.2, 1) : 1;
                let w = Math.max(0.6, base * thick * tipFactor * scale);
                if (kb) w += (g.width(vertical ? (a.st + c.st) / 2 : (a.sh + c.sh) / 2) - w) * kb;
                const [x0, y0] = place(a), [x1, y1] = place(c);
                ctx.lineWidth = w;
                ctx.beginPath();
                ctx.moveTo(x0, y0);
                ctx.lineTo(x1, y1);
                ctx.stroke();
            }
            if (p < 1 && b.depth <= 1) {
                const i = Math.min(last, Math.ceil(p * last));
                const q = pts[i];
                const prev = pts[Math.max(0, i - 1)];
                const f = (grown - prev.d) / Math.max(1e-6, q.d - prev.d);
                tips.push({
                    x: prev.x + (q.x - prev.x) * clamp(f, 0, 1),
                    y: prev.y + (q.y - prev.y) * clamp(f, 0, 1),
                    a: q.a,
                });
            }
        }
        ctx.restore();

        // sapling sprout: a pair of small leaves riding the growing tips early on
        const sprout = regrow ? 0 : 1 - smooth(0.08, 0.32, G);
        if (sprout > 0.01) {
            for (const t of tips) {
                const s = 2.6 * sprout * smooth(0, 0.03, G) * scale;
                for (const side of [-1, 1]) {
                    ctx.save();
                    ctx.translate(ox + t.x * scale, oy + t.y * scale);
                    ctx.rotate(t.a + Math.PI / 2 + side * 1.1);
                    ctx.scale(s, s);
                    ctx.fillStyle = "#c0392b";
                    ctx.fill(leafPath);
                    ctx.restore();
                }
            }
        }

        // leaves
        for (const l of leaves) {
            if (G <= l.t) break;
            const kg = clamp((G - l.t) / LEAF_GROW, 0, 1);
            // a little overshoot as each leaf unfurls
            let pop = kg < 1 ? easeOutCubic(kg) * (1 + 0.18 * Math.sin(kg * Math.PI)) : 1;
            let x = ox + l.x * scale, y = oy + l.y * scale, rot = l.rot;
            let alpha = l.alpha * Math.min(1, kg * 2.5);
            if (m && !m.back) {
                // autumn: each leaf lets go, drifts and falls
                const f = clamp((k - l.fall) / 0.45, 0, 1);
                if (f >= 1) continue;
                x += l.drift * 70 * f + Math.sin(f * 6 + l.spin) * 10 * f;
                y += l.drop * H * f * f;
                rot += l.spin * f;
                alpha *= 1 - f * f;
            } else if (m && m.back) {
                // spring: leaves unfurl again once the branches are home
                const r = clamp((1 - k - 0.45 - l.fall * 0.5) / 0.2, 0, 1);
                if (r <= 0) continue;
                pop = easeOutBack(r);
                alpha *= Math.min(1, r * 2);
            }
            const s = l.size * pop * scale;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = l.color;
            setBaseTransform();
            ctx.translate(x, y);
            ctx.rotate(rot);
            ctx.scale(s, s);
            ctx.fill(leafPath);
        }
        setBaseTransform();
        ctx.globalAlpha = 1;
    }

    function drawGround(spread, alpha) {
        const half = groundHalf * spread;
        if (half <= 0.5 || alpha <= 0.01) return;
        ctx.strokeStyle = `rgba(0,0,0,${0.75 * alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ox - half, oy + 0.5);
        ctx.lineTo(ox + half, oy + 0.5);
        ctx.stroke();
    }

    const TAPER = 4.5;
    const maturity = (G) => 0.1 + 0.9 * Math.pow(G, 0.9); // the trunk thickens as it matures
    const trunk = branches.find((b) => b.depth === 0);
    // The moment just before the trunk puts out its first side branch.
    const SAPLING = Math.min(trunk.t0 + trunk.dur, ...branches.filter((b) => b !== trunk).map((b) => b.t0));

    // A point on the sapling's trunk: f = 0 at its tip, 1 at the ground.
    function saplingAt(f) {
        const grown = Math.min(1, (SAPLING - trunk.t0) / trunk.dur) * trunk.len;
        const d = (1 - f) * grown;
        const at = (d / trunk.len) * (trunk.pts.length - 1);
        const i = Math.min(trunk.pts.length - 2, Math.floor(at));
        const a = trunk.pts[i], c = trunk.pts[i + 1];
        const base = trunk.w0 + (trunk.w1 - trunk.w0) * (d / trunk.len);
        return {
            x: ox + (a.x + (c.x - a.x) * (at - i)) * scale,
            y: oy + (a.y + (c.y - a.y) * (at - i)) * scale,
            w: Math.max(0.6, base * maturity(SAPLING) * clamp((grown - d) / TAPER + 0.2, 0.2, 1) * scale),
        };
    }

    // Timeline -> tree. The long branch draws itself in, from where it is on screen, until
    // it is the sapling's trunk; then the tree grows out of it.
    function drawRegrow(g) {
        const r = 1 - state.k;
        if (r >= SHRINK_PART) {
            const t = (r - SHRINK_PART) / (1 - SHRINK_PART);
            drawTree(SAPLING + (1 - SAPLING) * (0.5 * t + 0.5 * (0.5 - 0.5 * Math.cos(Math.PI * t))), null, true);
            return;
        }
        const e = easeInOut(r / SHRINK_PART);
        const { from } = state;
        const at = (s) => {
            const p = g.curve(s), q = saplingAt(s), w = g.width(s);
            return { x: p.x - from.x + (q.x - p.x + from.x) * e, y: p.y - from.y + (q.y - p.y + from.y) * e, w: w + (q.w - w) * e };
        };
        drawGround(e, e);
        // entries pull back into the branch, riding along with it
        g.items.forEach((it, i) => {
            const p = at(it.s);
            scrollX = it.base.x - p.x;
            scrollY = it.base.y - p.y;
            setBaseTransform();
            drawItem(it, itemProgress(it), itemColor(i), g.ui);
        });
        scrollX = scrollY = 0;
        setBaseTransform();
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, H + 20 + (oy - H - 20) * e); // ends flat on the ground, like the trunk
        ctx.clip();
        ctx.strokeStyle = BARK;
        ctx.lineCap = "round";
        const N = 220;
        let prev = at(0);
        for (let i = 1; i <= N; i++) {
            const p = at(i / N);
            if (Math.max(prev.y, p.y) > -20 && Math.min(prev.y, p.y) < H + 20) {
                ctx.lineWidth = (prev.w + p.w) / 2;
                ctx.beginPath();
                ctx.moveTo(prev.x, prev.y);
                ctx.lineTo(p.x, p.y);
                ctx.stroke();
            }
            prev = p;
        }
        ctx.restore();
    }

    const itemColor = (i) => LEAF_COLORS_ITEMS[(i * 5) % LEAF_COLORS_ITEMS.length];

    // A view's main branch, drawn up to `reveal` (0..1) of its length.
    function drawViewBranch(g, reveal, alpha) {
        if (alpha <= 0.01 || reveal <= 0) return;
        const N = 180;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = BARK;
        ctx.lineCap = "round";
        let prev = g.curve(0);
        for (let i = 1; i <= N; i++) {
            const s = i / N;
            if (s > reveal) break;
            const p = g.curve(s);
            ctx.lineWidth = g.width(s - 0.5 / N);
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            prev = p;
        }
        ctx.globalAlpha = 1;
    }

    const bezier = (a, c, b, t) => ({
        x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
        y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y,
    });

    function drawLeaf(p, ang, size, color, alpha) {
        ctx.fillStyle = color;
        ctx.globalAlpha = alpha;
        setBaseTransform();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang + Math.PI / 2);
        ctx.scale(size, size);
        ctx.fill(leafPath);
        setBaseTransform();
        ctx.globalAlpha = 1;
    }

    // An item's twig grows out from the branch, then its leaf unfurls.
    function drawItem(it, p, color, ui, alpha = 1) {
        if (p <= 0 || alpha <= 0) return;
        ctx.strokeStyle = BARK;
        ctx.lineCap = "round";
        ctx.globalAlpha = alpha;
        const t = clamp(p / 0.6, 0, 1);
        const steps = it.essay ? 28 : 14;
        const [w0, w1] = it.thick || [3.4 * ui, 1.4 * ui];
        let prev = it.base;
        for (let j = 1; j <= steps; j++) {
            const q = bezier(it.base, it.ctrl, it.end, (j / steps) * t);
            ctx.lineWidth = w0 + (w1 - w0) * (j / steps);
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
            prev = q;
        }
        ctx.globalAlpha = 1;
        (it.letters || []).forEach((l, i) => drawLetter(l, clamp((p - 0.45 - 0.3 * l.u) / 0.25, 0, 1), itemColor(i + 1), ui));
        const lp = clamp((p - 0.45) / 0.55, 0, 1);
        if (lp <= 0) return;
        const ang = Math.atan2(it.end.y - it.ctrl.y, it.end.x - it.ctrl.x);
        drawLeaf(it.end, ang, it.size * easeOutBack(lp) * (hovered === it ? 1.18 : 1), color, Math.min(1, lp * 2) * alpha);
    }

    // A letter: a small leaf on an essay's branch. It swells a little under the pointer.
    function drawLetter(l, p, color, ui) {
        if (p <= 0) return;
        const tip = bezier(l.base, l.ctrl, l.end, p);
        ctx.strokeStyle = BARK;
        ctx.lineCap = "round";
        ctx.lineWidth = 1.5 * ui;
        ctx.beginPath();
        ctx.moveTo(l.base.x, l.base.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.stroke();
        const ang = Math.atan2(l.end.y - l.base.y, l.end.x - l.base.x);
        drawLeaf(tip, ang, l.size * easeOutBack(p) * (1 + 0.45 * easeInOut(l.grow)), color, Math.min(1, p * 2));
    }

    // Eases every letter toward its hovered or resting size. True while any is changing.
    let letterClock = 0;
    function stepLetters(now) {
        const dt = Math.min(50, now - letterClock) / 160;
        letterClock = now;
        let moving = false;
        for (const { it } of letterEls) {
            const to = hovered === it ? 1 : 0;
            if (it.grow === to) continue;
            it.grow = reduceMotion ? to : clamp(it.grow + (to ? dt : -dt), 0, 1);
            if (it.grow !== to) moving = true;
        }
        return moving;
    }

    function drawItems(g) {
        const others = isOpen() ? 1 - smooth(0, 0.4, opened.k) : 1; // the rest fade while one is open
        g.items.forEach((it, i) => {
            const color = itemColor(i);
            if (i === opened.index) drawOpened(it, color);
            else drawItem(it, itemProgress(it), color, g.ui, others);
        });
    }

    function itemProgress(it) {
        if (state.mode === "morph") {
            if (regrowing()) return clamp((state.k - 0.78) / 0.22, 0, 1);
            return state.back
                ? clamp((state.k - 0.72) / 0.28, 0, 1)
                : clamp((state.k - 0.6 - 0.2 * it.s) / 0.2, 0, 1);
        }
        if (state.mode === "view") return clamp((state.reveal * 1.3 - it.s) / 0.3, 0, 1);
        return 0;
    }

    function render() {
        const pan = panOffset();
        scrollX = state.mode === "view" ? window.scrollX - pan.x : 0;
        scrollY = state.mode === "view" ? window.scrollY - pan.y : 0;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        setBaseTransform();

        if (state.mode === "grow" || state.mode === "tree") {
            drawTree(state.G, null);
        } else if (regrowing()) {
            drawRegrow(geo.timeline);
        } else if (state.mode === "morph") {
            const g = geo[state.view];
            drawViewBranch(g, 1, smooth(0.55, 0.95, state.k));
            drawTree(1, { k: state.k, view: state.view, back: state.back });
            drawItems(g);
        } else if (state.mode === "view" && geo[state.view]) {
            const g = geo[state.view];
            drawViewBranch(g, Math.min(1, state.reveal * 1.3), 1);
            drawItems(g);
        }
        syncItems();
    }

    // ---- Handwritten title and byline ----------------------------------
    // Two centred lines in one SVG, each revealed left to right by its own
    // feathered mask: the title first, then the name.
    const titleEl = document.querySelector(".title");
    const svg = document.getElementById("title-svg");
    const lines = [
        { ink: "title-ink", rect: "sweep-rect", grad: "sweep-grad" },
        { ink: "name-ink", rect: "name-sweep-rect", grad: "name-sweep-grad" },
    ].map((l) => ({
        ink: document.getElementById(l.ink),
        rect: document.getElementById(l.rect),
        grad: document.getElementById(l.grad),
        box: null,
    }));
    let measured = false;

    function measureTitle() {
        const pad = 12;
        const boxes = lines.map((l) => {
            l.ink.setAttribute("x", 0);
            l.ink.setAttribute("y", 0);
            const fontPx = parseFloat(getComputedStyle(l.ink).fontSize) || 40;
            return { bb: l.ink.getBBox(), fontPx };
        });
        const w = Math.max(...boxes.map((b) => b.bb.width)) + pad * 2;
        let y = pad;
        lines.forEach((l, i) => {
            const { bb } = boxes[i];
            const left = (w - bb.width) / 2;
            l.ink.setAttribute("x", left - bb.x);
            l.ink.setAttribute("y", y - bb.y);
            l.box = { x: left - 4, y: y - 4, w: bb.width + 8, h: bb.height + 8 };
            l.rect.setAttribute("y", l.box.y);
            l.rect.setAttribute("height", l.box.h);
            y += bb.height + (i === 0 ? boxes[1].fontPx * 0.45 : 0);
        });
        const h = y + pad;
        svg.setAttribute("width", w);
        svg.setAttribute("height", h);
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        measured = true;
    }

    function sweepLine(l, p) {
        if (!l.box) return;
        const feather = Math.min(60, l.box.w * 0.12);
        const reach = (l.box.w + feather) * p;
        const x0 = l.box.x;
        l.rect.setAttribute("x", x0);
        l.rect.setAttribute("width", Math.max(0, reach));
        l.grad.setAttribute("x1", x0 + reach - feather);
        l.grad.setAttribute("x2", x0 + Math.max(reach - feather + 0.01, reach));
    }

    // Title over TEXT_SECONDS, short pause, then the name over NAME_SECONDS.
    function drawTitle(sec) {
        sweepLine(lines[0], penProgress(clamp(sec / TEXT_SECONDS, 0, 1)));
        sweepLine(lines[1], penProgress(clamp((sec - TEXT_SECONDS - NAME_DELAY) / NAME_SECONDS, 0, 1)));
    }
    const TITLE_TOTAL = TEXT_SECONDS + NAME_DELAY + NAME_SECONDS;

    // Uneven pen speed so the sweep feels written rather than wiped.
    function penProgress(r) {
        const base = easeInOut(r) * 0.7 + r * 0.3;
        return clamp(base + Math.sin(r * Math.PI * 7) * 0.008 * Math.sin(r * Math.PI), 0, 1);
    }

    const fontReady = (document.fonts && document.fonts.load)
        ? document.fonts.load('48px "Jide"').catch(() => {})
        : Promise.resolve();

    let titleStart = null; // when the title starts being written (ms), once per visit
    fontReady.then(() => {
        measureTitle();
        drawTitle(titleStart === null ? 0 : TITLE_TOTAL);
        svg.style.visibility = "visible";
        requestDraw();
    });

    // ---- Item labels, opened branches and reader ------------------------------------
    const space = document.getElementById("view-space");
    const viewTitle = document.getElementById("view-title");
    const viewMessage = document.getElementById("view-message");
    const reader = document.getElementById("reader");
    let hovered = null;  // the item under the pointer or focus
    let layer = null;    // holds the labels; panned along with the drawing
    let itemEls = [];    // the view's own leaves
    let entryEls = [];   // the opened branch's entries
    let letterEls = [];  // letters on the timeline's essay branches

    const EMPTY = {
        timeline: "no writings indexed yet",
        themes: "no themes listed yet",
        collections: "no collections yet",
    };

    function makeItem(it) {
        const hit = document.createElement("button");
        hit.className = "leaf-hit";
        hit.type = "button";
        hit.tabIndex = -1;
        hit.setAttribute("aria-hidden", "true");

        const label = document.createElement("button");
        label.className = `item align-${it.label.align}`;
        label.type = "button";
        if (it.group) label.setAttribute("aria-expanded", "false");
        const t = document.createElement("span");
        t.className = "item-title";
        t.textContent = it.title;
        const meta = document.createElement("span");
        meta.className = "item-meta";
        meta.textContent = it.meta;
        label.append(t, meta);

        const els = { hit, label, it };
        for (const el of [hit, label]) {
            el.addEventListener("click", () => activate(els.it));
            el.addEventListener("mouseenter", () => setHover(els.it));
            el.addEventListener("mouseleave", () => setHover(null));
        }
        label.addEventListener("focus", () => setHover(els.it));
        label.addEventListener("blur", () => setHover(null));
        layer.append(hit, label);
        return els;
    }

    // A letter has no label, only a note that appears while it is hovered or focused.
    function makeLetter(it) {
        const hit = document.createElement("button");
        hit.className = "leaf-hit letter-hit";
        hit.type = "button";
        hit.setAttribute("aria-label", `letter: ${it.title}, ${it.meta}`);
        const label = document.createElement("div");
        label.className = "letter-note";
        label.setAttribute("aria-hidden", "true");
        const t = document.createElement("span");
        t.className = "item-title";
        t.textContent = it.title;
        const meta = document.createElement("span");
        meta.className = "item-meta";
        meta.textContent = it.meta;
        label.append(t, meta);
        const els = { hit, label, it };
        hit.addEventListener("click", () => activate(els.it));
        for (const on of ["mouseenter", "focus"]) hit.addEventListener(on, () => setHover(els.it));
        for (const off of ["mouseleave", "blur"]) hit.addEventListener(off, () => setHover(null));
        layer.append(hit, label);
        return els;
    }

    function placeLetter(els, it) {
        els.it = it;
        els.hit.style.left = `${it.end.x + (it.end.x - it.base.x) * 0.5}px`;
        els.hit.style.top = `${it.end.y + it.up * it.size * 0.6}px`;
        els.label.style.maxWidth = `${Math.min(420, W - 32)}px`;
        els.label.style.top = `${it.end.y + it.up * (it.size * 1.9 + 4)}px`;
    }

    function buildItems(view) {
        space.textContent = "";
        layer = document.createElement("div");
        layer.className = "view-layer";
        space.append(layer);
        itemEls = [];
        entryEls = [];
        letterEls = [];
        hovered = null;
        const g = geo[view];
        viewTitle.textContent = view;
        const empty = !g || !g.items.length;
        viewMessage.hidden = !empty;
        viewMessage.textContent = empty ? EMPTY[view] : "";
        if (!g) return;
        itemEls = g.items.map(makeItem);
        letterEls = lettersOf(g).map(makeLetter);
        positionItems();
    }

    function place(els, it) {
        els.it = it;
        for (const a of ["left", "right", "center"]) els.label.classList.toggle(`align-${a}`, a === it.label.align);
        els.hit.style.left = `${it.end.x}px`;
        els.hit.style.top = `${it.end.y}px`;
        Object.assign(els.label.style, {
            left: `${it.label.x}px`,
            top: `${it.label.y}px`,
            transform: it.label.transform,
            maxWidth: `${it.label.maxW}px`,
        });
    }

    const lettersOf = (g) => g.items.flatMap((it) => it.letters || []);

    function positionItems() {
        const g = geo[state.view];
        if (!g) return;
        hovered = null;
        itemEls.forEach((els, i) => { if (g.items[i]) place(els, g.items[i]); });
        const letters = lettersOf(g);
        letterEls.forEach((els, i) => { if (letters[i]) placeLetter(els, letters[i]); });
        if (isOpen()) {
            opened.sub = subBranch(g.items[opened.index]);
            entryEls.forEach((els, i) => place(els, opened.sub.items[i]));
        }
        sizeSpace();
    }

    function sizeSpace() {
        const g = geo[state.view];
        // 100% rather than W, so a scrollbar appearing can't make the page wider than itself
        space.style.width = isOpen() || g.contentW <= W ? "100%" : `${g.contentW}px`;
        space.style.height = `${isOpen() ? opened.sub.contentH : g.contentH}px`;
    }

    function syncItems() {
        const g = geo[state.view];
        if (!g || !layer || !VIEWS.includes(state.view)) return;
        const pan = panOffset();
        layer.style.transform = isOpen() || regrowing() ? `translate(${pan.x}px, ${pan.y}px)` : "";
        const show = (els, on) => {
            els.label.classList.toggle("shown", on);
            els.hit.style.pointerEvents = on ? "auto" : "none";
        };
        itemEls.forEach((els, i) => {
            if (!isOpen()) return show(els, itemProgress(els.it) >= 0.85);
            show(els, i === opened.index || (opened.to === 0 && opened.k < 0.3));
            if (i !== opened.index) return;
            // the open theme's label glides to the head of its branch
            const { it } = els, to = opened.sub.label, e = easeInOut(opened.k);
            const { up } = opened.sub;
            const mix = (a, b) => a + (b - a) * e;
            els.label.style.left = `${mix(it.label.x, to.x)}px`;
            els.label.style.top = `${mix(it.label.y, to.y)}px`;
            els.label.style.transform = `translate(${mix(-50, to.tx)}%, ${mix(up ? -100 : 0, to.ty)}%)`;
            els.hit.style.pointerEvents = "none"; // its leaf has moved to the tip of the branch
        });
        const essays = g.items.filter((it) => it.letters && itemProgress(it) >= 0.95);
        const live = new Set(essays.flatMap((it) => it.letters));
        for (const { hit, it } of letterEls) hit.disabled = !live.has(it);
        space.classList.toggle("open", isOpen());
        space.classList.toggle("folding", regrowing() || (isOpen() && opened.to === 0));
        entryEls.forEach((els) => show(els, opened.to === 1 && entryProgress(els.it) >= 0.6));
    }

    function setHover(it) {
        hovered = it;
        for (const els of [...itemEls, ...entryEls]) els.label.classList.toggle("hover", els.it === it);
        for (const { label, it: l } of letterEls) {
            label.classList.toggle("hover", l === it);
            if (l !== it) continue;
            // centred on its leaf, but never off the side of the page
            const half = label.offsetWidth / 2 + 8;
            label.style.left = `${clamp(l.end.x, half, Math.max(half, W - half))}px`;
            label.style.transform = `translate(-50%, ${l.up < 0 ? "-100%" : "0"})`;
        }
        requestDraw();
    }

    function activate(it) {
        if (it.writing) openReader(it.writing);
        else if (isOpen()) closeBranch();
        else openBranch(geo[state.view].items.indexOf(it));
    }

    // Opening a branch adds a history entry, so the browser's back button folds it up.
    function openBranch(index, push = true) {
        const g = geo[state.view];
        if (state.mode !== "view" || state.reveal < 1 || isOpen() || !g || !g.items[index] || !g.items[index].group) return;
        opened.home = { x: window.scrollX, y: window.scrollY };
        opened.scroll0 = opened.scrolled = 0;
        opened.index = index;
        opened.k = 0;
        opened.sub = subBranch(g.items[index]);
        entryEls = opened.sub.items.map(makeItem);
        itemEls[index].label.setAttribute("aria-expanded", "true");
        positionItems();
        // one growing up starts at the foot of the page, where the main branch and oldest entries are
        window.scrollTo(0, opened.sub.up ? opened.sub.contentH : 0);
        opened.scroll0 = window.scrollY;
        if (push) history.pushState({ view: state.view, open: index }, "", location.href);
        runBranch(1);
    }

    function closeBranch() {
        if (!isOpen() || opened.to === 0) return;
        if (history.state && history.state.open !== undefined) history.back(); // popstate folds it
        else foldBranch();
    }

    // Resolves once the branch is folded away.
    function foldBranch() {
        if (!isOpen()) return Promise.resolve();
        if (opened.to === 0) return opened.done;
        opened.done = new Promise((resolve) => { opened.resolve = resolve; });
        // carry on from wherever the page was scrolled to, without a jump
        const shown = panOffset().y - window.scrollY;
        opened.scroll0 = 0;
        opened.scrolled = opened.sub.pan.y + opened.home.y - (shown + opened.home.y) / Math.max(easeInOut(opened.k), 0.01);
        window.scrollTo(0, 0);
        runBranch(0);
        return opened.done;
    }

    function runBranch(to) {
        opened.to = to;
        opened.from = opened.k;
        opened.start = performance.now();
        requestDraw();
    }

    // Returns true while the branch is still moving.
    function stepBranch(now) {
        if (!isOpen() || opened.k === opened.to) return false;
        const secs = opened.to ? OPEN_SECONDS : CLOSE_SECONDS;
        const r = reduceMotion ? 1 : clamp((now - opened.start) / (secs * 1000), 0, 1);
        opened.k = opened.from + (opened.to - opened.from) * r;
        if (r < 1) return true;
        if (opened.to === 0) {
            const els = itemEls[opened.index];
            const { home } = opened;
            for (const e of entryEls) { e.hit.remove(); e.label.remove(); }
            entryEls = [];
            opened.index = -1;
            opened.sub = null;
            els.label.setAttribute("aria-expanded", "false");
            positionItems();
            window.scrollTo(home.x, home.y);
            opened.resolve();
        }
        return true;
    }

    let readerReturnFocus = null;
    let readerToken = 0;
    function openReader(w) {
        readerReturnFocus = document.activeElement;
        const token = ++readerToken;
        document.getElementById("reader-title").textContent = w.title;
        const meta = [w.date || "undated"];
        if (w.collections && w.collections.length) meta.push(w.collections.join(", "));
        if (w.themes && w.themes.length) meta.push(w.themes.join(", "));
        document.getElementById("reader-meta").textContent = meta.join("  ·  ");
        const body = document.getElementById("reader-body");
        body.textContent = "…";
        reader.hidden = false;
        reader.scrollTop = 0;
        reader.querySelector(".reader-close").focus({ preventScroll: true });
        window.Writings.body(w)
            .then((htmlText) => { if (token === readerToken) body.innerHTML = htmlText || "<p>nothing written here yet.</p>"; })
            .catch(() => { if (token === readerToken) body.textContent = "this piece couldn't be loaded."; });
    }

    function closeReader() {
        if (reader.hidden) return;
        reader.hidden = true;
        readerToken++;
        if (readerReturnFocus && document.contains(readerReturnFocus)) readerReturnFocus.focus({ preventScroll: true });
    }

    // The final letter: a page of its own (/final_letter/) with just the text and a back button.
    const LETTER_URL = `${ROOT}final_letter/`;
    const onLetterPath = () => location.pathname.replace(/\/?$/, "/") === LETTER_URL;
    let letterOpen = false;

    async function showLetter(push) {
        if (letterOpen) return;
        letterOpen = true;
        if (push) history.pushState({ letter: true }, "", LETTER_URL);
        reader.classList.add("solo");
        reader.hidden = false;
        await ready;
        if (!letterOpen) return;
        openReader(finalLetter);
        readerReturnFocus = rock;
        document.getElementById("reader-back").focus({ preventScroll: true });
    }

    function hideLetter() {
        if (!letterOpen) return;
        letterOpen = false;
        closeReader();
        reader.classList.remove("solo");
        requestDraw(); // a direct visit hasn't grown the tree yet
    }

    function leaveLetter() {
        if (history.state && history.state.letter) return history.back(); // popstate hides it
        history.replaceState(null, "", ROOT);
        hideLetter();
    }

    const plainClick = (e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);
    // Near the edge of a narrow screen the rock's tooltip slides left to stay on the page.
    const rockTip = rock.querySelector(".tip");
    const keepTipOnPage = () => {
        const over = parseFloat(rock.style.left) + rockTip.offsetWidth / 2 + 6 - W;
        rockTip.style.transform = over > 0 ? `translateX(${-over}px)` : "";
    };
    for (const on of ["pointerenter", "focus"]) rock.addEventListener(on, keepTipOnPage);

    rock.addEventListener("click", (e) => {
        if (!plainClick(e)) return;
        e.preventDefault();
        showLetter(true);
    });
    document.getElementById("reader-back").addEventListener("click", (e) => {
        if (!plainClick(e)) return;
        e.preventDefault();
        leaveLetter();
    });

    reader.querySelector(".reader-close").addEventListener("click", closeReader);
    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        if (letterOpen) leaveLetter();
        else if (!reader.hidden) closeReader();
        else closeBranch();
    });
    // Clicking empty space folds an open branch.
    document.addEventListener("click", (e) => {
        if (isOpen() && !e.target.closest("button, a, .reader")) closeBranch();
    });

    // ---- State, animation loop and navigation ---------------------------
    // mode: "grow" (first visit), "tree", "morph" (tree <-> a view), "view".
    const state = { mode: "grow", view: null, G: 0, k: 0, back: false, reveal: 1, from: { x: 0, y: 0 } };
    let current = "tree";   // the view shown, or being morphed to
    let anim = { start: 0, dur: 0 };
    let growStart = null;
    let leaving = false;    // folding an open branch before moving to another view
    let raf = 0;

    function requestDraw() {
        if (!raf) raf = requestAnimationFrame(tick);
    }

    function tick(now) {
        raf = 0;
        if (letterOpen && growStart === null && state.mode === "grow") return; // the tree waits behind the letter
        let again = false;
        if (state.mode === "grow") {
            if (growStart === null) growStart = now;
            const sec = (now - growStart) / 1000;
            state.G = growthAt(sec);
            if (sec >= GROW_SECONDS) treeReady(now);
            else again = true;
        } else if (state.mode === "morph") {
            const r = anim.dur ? clamp((now - anim.start) / anim.dur, 0, 1) : 1;
            state.k = state.back ? 1 - r : r;
            if (r >= 1) finishMorph(now);
            again = true;
        } else if (state.mode === "view" && state.reveal < 1) {
            state.reveal = anim.dur ? clamp((now - anim.start) / anim.dur, 0, 1) : 1;
            again = true;
        }
        if (stepBranch(now)) again = true;
        if (stepLetters(now)) again = true;
        if (titleStart !== null && measured) {
            const t = (now - titleStart) / 1000;
            drawTitle(Math.max(0, t));
            if (t < TITLE_TOTAL) again = true;
        }
        render();
        if (again) requestDraw();
    }

    // The tree is fully grown (or back from a view): ornaments, and the title once.
    function treeReady(now) {
        state.mode = "tree";
        state.G = 1;
        showOrnaments();
        titleEl.classList.remove("away");
        if (titleStart === null) titleStart = reduceMotion ? now - TITLE_TOTAL * 1000 : now + TEXT_DELAY * 1000;
    }

    function setViewMode(on) {
        html.classList.toggle("view-mode", on);
        layout();
    }

    function startMorph(view, back) {
        state.mode = "morph";
        state.view = view;
        state.back = back;
        state.k = back ? 1 : 0;
        anim = { start: performance.now(), dur: reduceMotion ? 0 : (!back ? MORPH_SECONDS : view === "timeline" ? REGROW_SECONDS : UNMORPH_SECONDS) * 1000 };
        requestDraw();
    }

    function finishMorph(now) {
        if (state.back) {
            space.textContent = "";
            space.style.width = space.style.height = "0";
            layer = null;
            itemEls = [];
            letterEls = [];
            state.view = null;
            treeReady(now);
        } else {
            state.mode = "view";
            state.reveal = 1;
            positionItems();
        }
        // The address may have moved on (back/forward) while the morph ran.
        const wanted = viewFromPath();
        if (wanted !== current) go(wanted, false);
    }

    function enterView(view) {
        setViewMode(true);
        state.mode = "view";
        state.view = view;
        state.reveal = 0;
        window.scrollTo(0, 0);
        buildItems(view);
        anim = { start: performance.now(), dur: reduceMotion ? 0 : REVEAL_SECONDS * 1000 };
        requestDraw();
    }

    const urlFor = (view) => (view === "tree" ? ROOT : `${ROOT}${view}/`);
    function viewFromPath() {
        const m = location.pathname.match(/\/engl1051c-portfolio\/(timeline|themes|collections)\/?$/);
        return m ? m[1] : "tree";
    }

    async function go(view, push) {
        if (state.mode === "morph" || leaving || view === current) return;
        if (state.mode === "grow") treeReady(performance.now());
        if (push) history.pushState({ view }, "", urlFor(view));
        const from = current;
        current = view;
        await ready;
        closeReader();
        leaving = true;
        await foldBranch();
        leaving = false;

        if (from === "tree") {
            titleEl.classList.add("away");
            ornamentNav.classList.add("away");
            window.scrollTo(0, 0);
            setViewMode(true);
            state.view = view;
            buildItems(view);
            startMorph(view, false);
        } else if (view === "tree") {
            state.from = { x: window.scrollX, y: window.scrollY };
            window.scrollTo(0, 0);
            setViewMode(false);
            viewMessage.hidden = true;
            startMorph(from, true);
        } else {
            enterView(view);
        }
    }

    for (const el of ornaments) {
        el.addEventListener("click", (e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            go(el.dataset.view, true);
        });
    }
    document.getElementById("back").addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        go("tree", true);
    });
    window.addEventListener("popstate", () => {
        if (onLetterPath()) return void showLetter(false);
        hideLetter();
        const view = viewFromPath();
        const open = history.state ? history.state.open : undefined;
        if (view === current && state.mode === "view" && !leaving) {
            if (open === undefined) { closeReader(); foldBranch(); }
            else openBranch(open, false);
            return;
        }
        // Coming back from elsewhere lands on the view itself, with nothing open.
        if (open !== undefined) history.replaceState({ view }, "", location.href);
        go(view, false);
    });
    window.addEventListener("scroll", () => { if (state.mode === "view") requestDraw(); }, { passive: true });
    window.addEventListener("resize", () => {
        layout();
        if (measured) {
            measureTitle();
            if (titleStart !== null && performance.now() > titleStart + TITLE_TOTAL * 1000) drawTitle(TITLE_TOTAL);
        }
        requestDraw();
    });
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";

    // ---- Start -------------------------------------------------------------
    layout();
    if (history.state && history.state.open !== undefined) history.replaceState(null, "", location.href);
    const initial = document.body.dataset.view;
    if (initial === "letter") showLetter(false);
    if (VIEWS.includes(initial)) {
        // Arrived straight at a view: show its branch growing in; the tree waits.
        current = initial;
        state.mode = "view";
        state.view = initial;
        state.reveal = 0;
        state.G = 1;
        titleEl.classList.add("away");
        ornamentNav.classList.add("away");
        ready.then(() => enterView(initial));
    } else if (reduceMotion) {
        treeReady(performance.now());
        requestDraw();
    } else {
        requestDraw();
    }
})();
