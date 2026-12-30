// Viewify v0.2.2
// Main YouTube Content Script

(() => {
    "use strict";

    const FOLDER_ID = "viewify-folder-button";
    const STYLE_ID = "viewify-main-style";

    let cleanTube = false;
    let pinnedVideos = [];
    let scheduled = false;

    function addStyles() {
        if (document.getElementById(STYLE_ID)) return;

        const style = document.createElement("style");
        style.id = STYLE_ID;

        style.textContent = `
            html.viewify-clean
            ytd-rich-shelf-renderer[is-shorts],
            html.viewify-clean
            ytd-reel-shelf-renderer,
            html.viewify-clean
            ytd-guide-entry-renderer:has(a[href="/shorts"]) {
                display: none !important;
            }

            #viewify-folder-button {
                display: flex;
                align-items: center;
                gap: 12px;
                margin: 20px 24px;
                padding: 20px;
                background: #211a30;
                border: 1px solid #7545a8;
                border-radius: 15px;
                color: white;
                font: 600 18px Arial, sans-serif;
                cursor: pointer;
                text-decoration: none;
                transition: background 0.2s;
            }

            #viewify-folder-button:hover {
                background: #302044;
            }

            #viewify-folder-button:focus-visible {
                outline: 2px solid #c084fc;
                outline-offset: 3px;
            }

            #viewify-folder-button .count {
                margin-left: auto;
                color: #c084fc;
                font-size: 13px;
            }
        `;

        document.documentElement.appendChild(style);
    }

    function update() {
        document.documentElement.classList.toggle(
            "viewify-clean",
            cleanTube
        );

        let folder = document.getElementById(FOLDER_ID);

        if (
            location.pathname !== "/" ||
            pinnedVideos.length === 0
        ) {
            folder?.remove();
            return;
        }

        const home = document.querySelector(
            'ytd-browse[page-subtype="home"]:not([hidden])'
        );

        if (!home) {
            folder?.remove();
            return;
        }

        if (!folder) {
            folder = document.createElement("a");
            folder.id = FOLDER_ID;
            folder.href = chrome.runtime.getURL("pinned.html");
            folder.target = "_blank";
            folder.rel = "noopener noreferrer";

            const icon = document.createElement("span");
            icon.textContent = "📁";

            const title = document.createElement("span");
            title.textContent = "Pinned Videos";

            const count = document.createElement("span");
            count.className = "count";

            folder.append(icon, title, count);
        }

        folder.querySelector(".count").textContent =
            `${pinnedVideos.length} videos ↗`;

        const contents = home.querySelector("#contents");
        const parent = contents || home;

        if (folder.parentElement !== parent) {
            parent.prepend(folder);
        }
    }

    function scheduleUpdate() {
        if (scheduled) return;

        scheduled = true;

        requestAnimationFrame(() => {
            scheduled = false;
            update();
        });
    }

    async function load() {
        try {
            const data = await chrome.storage.local.get({
                cleanTube: false,
                pinnedVideos: []
            });

            cleanTube = data.cleanTube === true;

            pinnedVideos = Array.isArray(data.pinnedVideos)
                ? data.pinnedVideos
                : [];

            addStyles();
            scheduleUpdate();

        } catch (error) {
            console.error("Viewify:", error);
        }
    }

    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local") return;

        if (changes.cleanTube) {
            cleanTube = changes.cleanTube.newValue === true;
        }

        if (changes.pinnedVideos) {
            pinnedVideos = Array.isArray(
                changes.pinnedVideos.newValue
            )
                ? changes.pinnedVideos.newValue
                : [];
        }

        scheduleUpdate();
    });

    document.addEventListener(
        "yt-navigate-finish",
        scheduleUpdate
    );

    const observer = new MutationObserver(() => {
        if (
            location.pathname === "/" &&
            pinnedVideos.length > 0 &&
            !document.getElementById(FOLDER_ID)
        ) {
            scheduleUpdate();
        }
    });

    observer.observe(document.documentElement, {
        childList: true,
        subtree: true
    });

    load();
})();