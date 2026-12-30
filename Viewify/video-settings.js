// Viewify Video Settings v0.3.0

(() => {
    "use strict";

    const BUTTON_ID = "viewify-video-settings";
    const MENU_ID = "viewify-video-menu";
    const STYLE_ID = "viewify-video-settings-style";

    function addStyles() {
        if (document.getElementById(STYLE_ID)) return;

        const style = document.createElement("style");
        style.id = STYLE_ID;

        style.textContent = `
            #viewify-video-settings {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 40px;
                height: 40px;
                min-width: 40px;
                border: none;
                border-radius: 50%;
                background: #1685ff;
                color: white;
                font-size: 21px;
                cursor: pointer;
                margin-left: 10px;
                transition: background 0.2s, transform 0.2s;
            }

            #viewify-video-settings:hover {
                background: #0066dd;
                transform: rotate(30deg);
            }

            #viewify-video-settings:focus-visible {
                outline: 2px solid white;
                outline-offset: 3px;
            }

            #viewify-video-menu {
                position: fixed;
                right: 24px;
                top: 90px;
                z-index: 2147483640;
                width: min(300px, calc(100vw - 48px));
                padding: 20px;
                border-radius: 15px;
                background: #171320;
                border: 1px solid #1685ff;
                box-shadow: 0 10px 35px #0009;
                color: white;
                font-family: Arial, sans-serif;
            }

            #viewify-video-menu h3 {
                margin: 0 0 15px;
                font-size: 18px;
                color: #69b3ff;
            }

            #viewify-video-menu label {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 12px;
                padding: 12px 0;
                border-bottom: 1px solid #393044;
                font-size: 13px;
            }

            #viewify-video-menu button {
                margin-top: 15px;
                padding: 9px 15px;
                background: #1685ff;
                color: white;
                border: none;
                border-radius: 8px;
                cursor: pointer;
            }
        `;

        document.documentElement.appendChild(style);
    }

    function closeMenu() {
        document.getElementById(MENU_ID)?.remove();
    }

    async function openMenu() {
        if (document.getElementById(MENU_ID)) {
            closeMenu();
            return;
        }

        const menu = document.createElement("section");
        menu.id = MENU_ID;

        const title = document.createElement("h3");
        title.textContent = "⚙️ Viewify Settings";

        menu.appendChild(title);

        const features = [
            ["cleanTube", "CleanTube"],
            ["channelStats", "Channel Stats+"],
            ["videoAnalyzer", "Video Analyzer"],
            ["noAds", "No-Ads"]
        ];

        const settings = await chrome.storage.local.get(
            features.map(feature => feature[0])
        );

        for (const [key, name] of features) {
            const label = document.createElement("label");

            const text = document.createElement("span");
            text.textContent = name;

            const toggle = document.createElement("input");
            toggle.type = "checkbox";
            toggle.checked = settings[key] === true;

            toggle.addEventListener("change", async () => {
                try {
                    await chrome.storage.local.set({
                        [key]: toggle.checked
                    });
                } catch (error) {
                    console.error("Viewify settings:", error);
                }
            });

            label.append(text, toggle);
            menu.appendChild(label);
        }

        const close = document.createElement("button");
        close.type = "button";
        close.textContent = "Close";
        close.addEventListener("click", closeMenu);

        menu.appendChild(close);
        document.body.appendChild(menu);
    }

    function findActions() {
        const rows = document.querySelectorAll(
            "ytd-watch-metadata #top-level-buttons-computed, " +
            "ytd-watch-metadata #actions-inner"
        );

        for (const row of rows) {
            const rect = row.getBoundingClientRect();

            if (rect.width > 0 && rect.height > 0) {
                return row;
            }
        }

        return null;
    }

    function updateButton() {
        if (location.pathname !== "/watch") {
            document.getElementById(BUTTON_ID)?.remove();
            closeMenu();
            return;
        }

        const actions = findActions();

        if (!actions) return;

        let button = document.getElementById(BUTTON_ID);

        if (button && button.parentElement !== actions) {
            button.remove();
            button = null;
        }

        if (!button) {
            button = document.createElement("button");
            button.id = BUTTON_ID;
            button.type = "button";
            button.textContent = "⚙";
            button.title = "Viewify Settings";
            button.setAttribute(
                "aria-label",
                "Open Viewify Settings"
            );

            button.addEventListener("click", openMenu);

            // Insert next to the Like button group
            const likeGroup = actions.querySelector(
                "ytd-segmented-like-dislike-button-renderer, " +
                "segmented-like-dislike-button-view-model"
            );

            if (likeGroup) {
                likeGroup.insertAdjacentElement(
                    "afterend",
                    button
                );
            } else {
                actions.prepend(button);
            }
        }
    }

    let scheduled = false;

    function scheduleUpdate() {
        if (scheduled) return;

        scheduled = true;

        requestAnimationFrame(() => {
            scheduled = false;
            addStyles();
            updateButton();
        });
    }

    document.addEventListener(
        "yt-navigate-finish",
        scheduleUpdate
    );

    // YouTube can rebuild its action buttons during navigation
    setInterval(scheduleUpdate, 1000);

    scheduleUpdate();
})();