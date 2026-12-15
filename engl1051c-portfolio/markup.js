// The page markup shared by the tree page and the timeline / themes /
// collections pages. Each of those pages is a thin shell whose <body
// data-view="..."> says which view to open first; this script fills it in.
(() => {
    "use strict";

    const ROOT = "/engl1051c-portfolio/";
    const closeIcon = `<svg viewBox="0 0 48 48" aria-hidden="true">
            <circle class="ring" cx="24" cy="24" r="22"/>
            <path class="ink" d="M17 17l14 14M31 17L17 31"/>
        </svg>`;

    const treeIcon = `<svg viewBox="0 0 48 48" aria-hidden="true">
            <circle class="ring" cx="24" cy="24" r="22"/>
            <path class="canopy" d="M10.5 24.5C8.5 18.5 13.5 12.5 19.5 13c2.5-3.5 8.5-3.5 11 0 5-.5 9.5 4 8 10-1 2.5-3.5 2.5-6 2-4 1.5-9.5 1.5-13.5.5-3 .8-7.2 1-8.5-1z"/>
            <path class="trunk" d="M24 37.5c-.6-4 1-7-.3-11.5M23.9 30.5c-2.6-1.6-5.2-2.6-7.6-4.6M24.2 29.5c2.4-1.6 5-2.6 7.6-4.8"/>
            <path class="ground" d="M17 37.8h14"/>
        </svg>`;

    const html = `
    <canvas id="tree" aria-hidden="true"></canvas>

    <h1 class="title">
        <svg id="title-svg" role="img" aria-label="engl1051c portfolio, Max Zhang">
            <defs>
                <!-- One sweep (gradient + mask) per line; tree.js writes each line in turn. -->
                <linearGradient id="sweep-grad" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stop-color="#fff"/>
                    <stop offset="1" stop-color="#fff" stop-opacity="0"/>
                </linearGradient>
                <linearGradient id="name-sweep-grad" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stop-color="#fff"/>
                    <stop offset="1" stop-color="#fff" stop-opacity="0"/>
                </linearGradient>
                <mask id="sweep-mask" maskUnits="userSpaceOnUse">
                    <rect id="sweep-rect" x="0" y="0" width="0" height="0" fill="url(#sweep-grad)"/>
                </mask>
                <mask id="name-sweep-mask" maskUnits="userSpaceOnUse">
                    <rect id="name-sweep-rect" x="0" y="0" width="0" height="0" fill="url(#name-sweep-grad)"/>
                </mask>
            </defs>
            <g mask="url(#sweep-mask)">
                <text id="title-ink" x="0" y="0">engl1051c portfolio</text>
            </g>
            <g mask="url(#name-sweep-mask)">
                <text id="name-ink" x="0" y="0">Max Zhang</text>
            </g>
        </svg>
    </h1>

    <!-- Ornaments hanging from the tree; tree.js positions them on their branches. -->
    <nav class="ornaments" aria-label="ways to read the portfolio">
        <a class="ornament" href="${ROOT}timeline/" data-view="timeline" data-fx="0.2" data-string="3">
            <span class="string"></span>
            <span class="bauble">
                <svg viewBox="0 0 48 52" aria-hidden="true">
                    <path class="cap" d="M20 4h8v5h-8z"/>
                    <circle class="ring" cx="24" cy="30" r="20"/>
                    <g transform="rotate(90 24 30)">
                        <path class="ink" d="M9.5 30h28M33.5 26l4 4-4 4"/>
                        <circle class="node" cx="14" cy="30" r="2.6"/>
                        <circle class="node filled" cx="22" cy="30" r="2.6"/>
                        <circle class="node" cx="30" cy="30" r="2.6"/>
                    </g>
                </svg>
            </span>
            <span class="tip">organize by timeline</span>
        </a>
        <a class="ornament" href="${ROOT}themes/" data-view="themes" data-fx="0.64" data-string="4">
            <span class="string"></span>
            <span class="bauble">
                <svg viewBox="0 0 48 52" aria-hidden="true">
                    <path class="cap" d="M20 4h8v5h-8z"/>
                    <circle class="ring" cx="24" cy="30" r="20"/>
                    <path class="leaf" id="ornament-leaf" d=""/>
                </svg>
            </span>
            <span class="tip">organize by themes</span>
        </a>
        <a class="ornament" href="${ROOT}collections/" data-view="collections" data-fx="0.85" data-string="2">
            <span class="string"></span>
            <span class="bauble">
                <svg viewBox="0 0 48 52" aria-hidden="true">
                    <path class="cap" d="M20 4h8v5h-8z"/>
                    <circle class="ring" cx="24" cy="30" r="20"/>
                    <rect class="book" x="12.5" y="21" width="6" height="18" rx="1"/>
                    <rect class="book" x="19.5" y="18" width="6" height="21" rx="1"/>
                    <rect class="book" x="27" y="22" width="6" height="17" rx="1" transform="rotate(14 30 39)"/>
                    <path class="ink thin" d="M12.5 25h6M19.5 22h6"/>
                    <path class="ink" d="M10 39.5h28"/>
                </svg>
            </span>
            <span class="tip">organize by collections</span>
        </a>
        <!-- A rock at the foot of the tree with a sealed letter on it. -->
        <a class="rock" id="rock" href="${ROOT}final_letter/">
            <span class="tip">final reflection letter</span>
            <svg viewBox="0 0 120 84" aria-hidden="true">
                <path class="stone" d="M5 82C1 69 6 53 18 43 27 35 36 33 47 30c12-4 27-5 38 1 13 6 23 16 28 28 4 9 4 17 2 23z"/>
                <path class="shade" d="M115 82c2-6 2-14-2-23-5-12-15-22-28-28 8 12 11 22 10 32-1 8-5 14-11 19z"/>
                <path class="crack" d="M17 61c6-3 10-3 15-8M27 73c5-1 8-3 11-6M98 52c2 5 2 8 1 12"/>
                <g class="envelope" transform="rotate(-7 60 32)">
                    <path class="paper" d="M31 12h58v37H31z"/>
                    <path class="fold" d="M31 49l22-20M89 49L67 29M31 12l29 23 29-23"/>
                    <circle class="seal" cx="60" cy="33" r="5.6"/>
                </g>
            </svg>
        </a>
    </nav>

    <!-- Views: the tree becomes a branch; leaves are entries, themes or collections. -->
    <a class="round-button back" id="back" href="${ROOT}" aria-label="back to the tree" title="back to the tree">
        ${treeIcon}
    </a>
    <h2 class="view-title" id="view-title"></h2>
    <p class="view-message" id="view-message" hidden></p>
    <div class="view-space" id="view-space"></div>

    <div class="reader" id="reader" role="dialog" aria-modal="true" aria-labelledby="reader-title" hidden>
        <a class="round-button back reader-back" id="reader-back" href="${ROOT}" aria-label="back to the tree" title="back to the tree">${treeIcon}</a>
        <button class="round-button reader-close" type="button" aria-label="close">${closeIcon}</button>
        <article class="reader-article">
            <h2 class="reader-title" id="reader-title"></h2>
            <p class="reader-meta" id="reader-meta"></p>
            <div class="reader-body" id="reader-body"></div>
        </article>
    </div>`;

    document.body.insertAdjacentHTML("afterbegin", html);
})();
