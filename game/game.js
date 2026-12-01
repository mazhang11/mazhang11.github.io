// ------------------------------------------------------------------
// PUZZLE DATA
// Edit this to set the puzzle. Each group has a name and 4 items.
// An item can be plain text, or { label, img } to show an image,
// e.g. { label: "cat", img: "img/cat.jpg" } (path relative to /game/).
// Groups are listed easiest (yellow) to hardest (purple).
// ------------------------------------------------------------------
const PUZZLE = [
    { name: "Category 1", items: ["Cat 1 · A", "Cat 1 · B", "Cat 1 · C", "Cat 1 · D"] },
    { name: "Category 2", items: ["Cat 2 · A", "Cat 2 · B", "Cat 2 · C", "Cat 2 · D"] },
    { name: "Category 3", items: ["Cat 3 · A", "Cat 3 · B", "Cat 3 · C", "Cat 3 · D"] },
    { name: "Category 4", items: ["Cat 4 · A", "Cat 4 · B", "Cat 4 · C", "Cat 4 · D"] },
];

const MAX_MISTAKES = 4;

// ------------------------------------------------------------------

const $ = (id) => document.getElementById(id);
const gridEl = $("grid"), solvedEl = $("solved"), toastEl = $("toast"), dotsEl = $("dots");
const submitBtn = $("submit"), shuffleBtn = $("shuffle"), deselectBtn = $("deselect");

let cards = [];          // remaining cards: { id, label, img, group }
let selected = new Set();
let solvedGroups = [];
let mistakes = MAX_MISTAKES;
let guesses = [];        // past guesses, as sorted id strings
let busy = false;

function init() {
    cards = PUZZLE.flatMap((g, gi) =>
        g.items.map((item, ii) => {
            const it = typeof item === "string" ? { label: item } : item;
            return { id: `${gi}-${ii}`, label: it.label || "", img: it.img || null, group: gi };
        })
    );
    shuffle(cards);
    render();
}

function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
}

function render() {
    gridEl.innerHTML = "";
    for (const c of cards) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "card" + (selected.has(c.id) ? " selected" : "") + (c.img ? " has-img" : "");
        btn.dataset.id = c.id;
        btn.setAttribute("aria-pressed", selected.has(c.id));
        if (c.img) {
            const img = document.createElement("img");
            img.src = c.img;
            img.alt = c.label;
            btn.appendChild(img);
        } else {
            btn.textContent = c.label;
        }
        btn.addEventListener("click", () => toggle(c.id));
        gridEl.appendChild(btn);
    }

    dotsEl.innerHTML = "<span></span>".repeat(mistakes);

    const over = mistakes === 0 || cards.length === 0;
    submitBtn.disabled = over || selected.size !== 4;
    deselectBtn.disabled = over || selected.size === 0;
    shuffleBtn.disabled = over;
}

function renderGroup(gi) {
    const g = PUZZLE[gi];
    const row = document.createElement("div");
    row.className = `group level-${gi}`;
    const items = g.items.map((it) => (typeof it === "string" ? { label: it } : it));
    const hasImgs = items.some((it) => it.img);
    row.innerHTML = `<div class="name"></div>` +
        (hasImgs ? `<div class="thumbs"></div>` : "") +
        `<div class="members"></div>`;
    row.querySelector(".name").textContent = g.name;
    row.querySelector(".members").textContent = items.map((it) => it.label).join(", ");
    if (hasImgs) {
        const thumbs = row.querySelector(".thumbs");
        items.forEach((it) => {
            if (!it.img) return;
            const img = document.createElement("img");
            img.src = it.img;
            img.alt = it.label;
            thumbs.appendChild(img);
        });
    }
    solvedEl.appendChild(row);
}

function toggle(id) {
    if (busy || mistakes === 0) return;
    if (selected.has(id)) selected.delete(id);
    else if (selected.size < 4) selected.add(id);
    render();
}

function toast(msg, ms = 1800) {
    toastEl.textContent = msg;
    clearTimeout(toast.t);
    if (ms) toast.t = setTimeout(() => (toastEl.textContent = ""), ms);
}

function cardEls(ids) {
    return [...gridEl.children].filter((el) => ids.includes(el.dataset.id));
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function submit() {
    if (busy || selected.size !== 4) return;
    const ids = [...selected];
    const key = ids.slice().sort().join(",");
    if (guesses.includes(key)) { toast("already guessed!"); return; }
    guesses.push(key);

    busy = true;
    // little hop on each selected card
    for (const el of cardEls(ids)) { el.classList.add("bump"); await wait(80); }
    await wait(300);

    const groups = ids.map((id) => cards.find((c) => c.id === id).group);
    const counts = {};
    groups.forEach((g) => (counts[g] = (counts[g] || 0) + 1));
    const best = Math.max(...Object.values(counts));

    if (best === 4) {
        const gi = groups[0];
        solvedGroups.push(gi);
        cards = cards.filter((c) => c.group !== gi);
        selected.clear();
        renderGroup(gi);
        render();
        if (cards.length === 0) toast(mistakes === MAX_MISTAKES ? "perfect!" : "you got it!", 0);
    } else {
        cardEls(ids).forEach((el) => { el.classList.remove("bump"); el.classList.add("shake"); });
        mistakes--;
        toast(best === 3 ? "one away..." : mistakes === 0 ? "next time!" : "not quite");
        await wait(450);
        render();
        if (mistakes === 0) await revealAll();
    }
    busy = false;
}

async function revealAll() {
    selected.clear();
    const remaining = PUZZLE.map((_, i) => i).filter((i) => !solvedGroups.includes(i));
    for (const gi of remaining) {
        await wait(600);
        cards = cards.filter((c) => c.group !== gi);
        renderGroup(gi);
        render();
    }
    toast("next time!", 0);
}

submitBtn.addEventListener("click", submit);
shuffleBtn.addEventListener("click", () => { shuffle(cards); render(); });
deselectBtn.addEventListener("click", () => { selected.clear(); render(); });

init();
