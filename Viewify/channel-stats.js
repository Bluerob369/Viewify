// Viewify Channel Stats+ v0.3.0

(() => {
    "use strict";

    const PANEL_ID = "viewify-channel-stats";
    const STYLE_ID = "viewify-channel-stats-style";

    let enabled = false;
    let cache = {};
    let currentKey = "";
    let timer = null;
    let lastUrl = location.href;

    function isChannelPage() {
        return /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)/.test(
            location.pathname
        );
    }

    function channelKey() {
        const parts = location.pathname.split("/").filter(Boolean);

        if (!parts.length) return "";

        if (parts[0].startsWith("@")) {
            return parts[0].toLowerCase();
        }

        return parts.slice(0, 2).join("/").toLowerCase();
    }

    function formatNumber(number) {
        return new Intl.NumberFormat("en", {
            notation: "compact",
            maximumFractionDigits: 1
        }).format(number);
    }

    function formatFull(number) {
        return new Intl.NumberFormat("en").format(number);
    }

    function getRoot() {
        return document.querySelector(
            "ytd-browse:not([hidden])"
        );
    }

    function getBasicStats() {
        const root = getRoot();

        const fallbackName =
            location.pathname.split("/").filter(Boolean)[0] ||
            "YouTube Channel";

        if (!root) {
            return {
                name: fallbackName,
                subscribers: "Unavailable",
                videos: "Unavailable"
            };
        }

        const nameElement = root.querySelector(
            "yt-page-header-renderer h1, " +
            "ytd-page-header-renderer h1, " +
            "ytd-c4-tabbed-header-renderer #channel-name"
        );

        const name =
            nameElement?.textContent?.trim() ||
            fallbackName;

        let subscribers = "Unavailable";
        let videos = "Unavailable";

        const elements = root.querySelectorAll(
            '[aria-label*="subscriber" i]'
        );

        for (const element of elements) {
            const label =
                element.getAttribute("aria-label") || "";

            const subs = label.match(
                /([\d.,]+\s*(?:thousand|million|billion|trillion|K|M|B|T)?)\s*subscribers?/i
            );

            const vids = label.match(
                /([\d.,]+\s*(?:thousand|million|billion|trillion|K|M|B|T)?)\s*videos?/i
            );

            if (subs) subscribers = subs[1];
            if (vids) videos = vids[1];

            if (subs || vids) break;
        }

        return { name, subscribers, videos };
    }

    function readAboutData() {
        let views = null;
        let joined = null;

        // Read the About dialog if YouTube has loaded it
        const cells = document.querySelectorAll(
            "td.ytwAboutChannelRendererDetailTextCell"
        );

        for (const cell of cells) {
            const text = cell.textContent.trim();

            const match = text.match(
                /^([\d,]+)\s+views?$/i
            );

            if (match) {
                const number = Number(
                    match[1].replace(/,/g, "")
                );

                if (Number.isSafeInteger(number)) {
                    views = number;
                }
            }
        }

        // Joined date from the inspected YouTube element
        const elements = document.querySelectorAll(
            "yt-attributed-string, span"
        );

        for (const element of elements) {
            if (element.children.length > 0) continue;

            const text = element.textContent.trim();

            const match = text.match(
                /^Joined\s+(\d{1,2}\s+\w+\s+\d{4})$/i
            );

            if (match) {
                joined = match[1];
                break;
            }
        }

        return { views, joined };
    }

    async function saveObservation(key, views, joined) {
        const entry = cache[key] || {
            views: null,
            joined: null,
            history: []
        };

        let changed = false;

        if (joined && joined !== entry.joined) {
            entry.joined = joined;
            changed = true;
        }

        if (views !== null && views !== entry.views) {
            entry.views = views;
            changed = true;

            const today = new Date().toISOString().slice(0, 10);

            const history = Array.isArray(entry.history)
                ? entry.history
                : [];

            const last = history[history.length - 1];

            // One recorded value per day
            if (last && last.date === today) {
                last.views = views;
            } else {
                history.push({
                    date: today,
                    views
                });
            }

            entry.history = history.slice(-30);
        }

        if (!changed) return;

        cache[key] = entry;

        try {
            await chrome.storage.local.set({
                viewifyChannelCache: cache
            });
        } catch (error) {
            console.error("Viewify cache:", error);
        }
    }

    function addStyles() {
        if (document.getElementById(STYLE_ID)) return;

        const style = document.createElement("style");
        style.id = STYLE_ID;

        style.textContent = `
            #viewify-channel-stats {
                position: fixed;
                bottom: 20px;
                right: 20px;
                z-index: 2147483640;
                width: min(370px, calc(100vw - 40px));
                max-height: 80vh;
                overflow-y: auto;
                padding: 22px;
                background: #171320;
                border: 1px solid #a855f7;
                border-radius: 18px;
                box-shadow: 0 12px 40px #0009;
                color: white;
                font-family: Arial, sans-serif;
            }

            #viewify-channel-stats * {
                box-sizing: border-box;
            }

            #viewify-channel-stats h2 {
                color: #c084fc;
                font-size: 21px;
                margin: 0 0 10px;
            }

            #viewify-channel-stats h3 {
                font-size: 15px;
                margin: 20px 0 12px;
            }

            .viewify-channel-name {
                font-size: 15px;
                font-weight: bold;
                margin-bottom: 18px;
            }

            .viewify-stat-row {
                display: flex;
                justify-content: space-between;
                gap: 12px;
                padding: 12px;
                margin-bottom: 8px;
                background: #292136;
                border-radius: 10px;
            }

            .viewify-stat-row span {
                color: #bbb;
                font-size: 12px;
            }

            .viewify-stat-row strong {
                font-size: 13px;
                text-align: right;
                overflow-wrap: anywhere;
            }

            .viewify-market {
                padding: 15px;
                background: #201b2c;
                border-radius: 12px;
                border: 1px solid #40304f;
            }

            .viewify-market-change {
                font-size: 19px;
                font-weight: bold;
                margin-bottom: 12px;
            }

            .viewify-market-change.up {
                color: #4ade80;
            }

            .viewify-market-change.down {
                color: #fb7185;
            }

            .viewify-market-chart {
                display: flex;
                align-items: end;
                gap: 5px;
                height: 90px;
                border-bottom: 1px solid #555;
            }

            .viewify-market-bar {
                flex: 1;
                min-width: 3px;
                background: #a855f7;
                border-radius: 4px 4px 0 0;
            }

            .viewify-market-note {
                font-size: 11px;
                color: #aaa;
                margin-top: 12px;
                line-height: 1.5;
            }
        `;

        document.documentElement.appendChild(style);
    }

    function statRow(label, value) {
        const row = document.createElement("div");
        row.className = "viewify-stat-row";

        const name = document.createElement("span");
        name.textContent = label;

        const result = document.createElement("strong");
        result.textContent = value;

        row.append(name, result);

        return row;
    }

    function createMarket(history) {
        const market = document.createElement("section");
        market.className = "viewify-market";

        const change = document.createElement("div");
        change.className = "viewify-market-change";

        const chart = document.createElement("div");
        chart.className = "viewify-market-chart";

        const note = document.createElement("p");
        note.className = "viewify-market-note";

        if (!Array.isArray(history) || history.length < 2) {
            change.textContent = "Waiting for more data";
            note.textContent =
                "Viewify Market needs at least two daily observations. " +
                "Open the channel's About section again on another day.";
        } else {
            const first = history[0].views;
            const last = history[history.length - 1].views;
            const difference = last - first;

            change.textContent =
                difference > 0
                    ? `▲ +${formatNumber(difference)} views`
                    : difference < 0
                        ? `▼ -${formatNumber(Math.abs(difference))} views`
                        : "● No change";

            change.classList.add(
                difference >= 0 ? "up" : "down"
            );

            const values = history.map(item => item.views);
            const minimum = Math.min(...values);
            const maximum = Math.max(...values);
            const range = maximum - minimum;

            for (const item of history) {
                const bar = document.createElement("div");
                bar.className = "viewify-market-bar";

                const height = range === 0
                    ? 50
                    : 12 + ((item.views - minimum) / range) * 88;

                bar.style.height = `${height}%`;
                bar.title =
                    `${item.date}: ${formatFull(item.views)} views`;

                chart.appendChild(bar);
            }

            note.textContent =
                `${history.length} recorded days. ` +
                "Bars show changes in recorded channel views, " +
                "not financial prices or predictions.";
        }

        market.append(change, chart, note);

        return market;
    }

    function renderPanel() {
        const existing = document.getElementById(PANEL_ID);

        if (!enabled || !isChannelPage()) {
            existing?.remove();
            return;
        }

        addStyles();

        const key = channelKey();
        const basic = getBasicStats();

        const saved = cache[key] || {
            views: null,
            joined: null,
            history: []
        };

        let panel = existing;

        if (!panel) {
            panel = document.createElement("aside");
            panel.id = PANEL_ID;
            document.body.appendChild(panel);
        }

        panel.replaceChildren();

        const heading = document.createElement("h2");
        heading.textContent = "📊 Channel Stats+";

        const name = document.createElement("div");
        name.className = "viewify-channel-name";
        name.textContent = basic.name;

        const viewsText = saved.views === null
            ? "Unavailable"
            : `${formatNumber(saved.views)} (${formatFull(saved.views)})`;

        const joinedText = saved.joined || "Unavailable";

        const marketTitle = document.createElement("h3");
        marketTitle.textContent = "📈 Viewify Market";

        const aboutNote = document.createElement("p");
        aboutNote.className = "viewify-market-note";
        aboutNote.textContent =
            "Open the channel's About section once to record " +
            "views and Joined date. Saved values may become outdated.";

        panel.append(
            heading,
            name,
            statRow("👥 Subscribers", basic.subscribers),
            statRow("🎬 Videos", basic.videos),
            statRow("👀 Total views", viewsText),
            statRow("📅 Joined", joinedText),
            marketTitle,
            createMarket(saved.history),
            aboutNote
        );
    }

    function scheduleRender() {
        clearTimeout(timer);
        timer = setTimeout(renderPanel, 250);
    }

    async function inspectAbout() {
        if (!enabled || !isChannelPage()) return;

        const key = channelKey();
        const data = readAboutData();

        if (data.views === null && !data.joined) return;

        await saveObservation(key, data.views, data.joined);
        scheduleRender();
    }

    async function initialise() {
        try {
            const result = await chrome.storage.local.get({
                channelStats: false,
                viewifyChannelCache: {}
            });

            enabled = result.channelStats === true;
            cache = result.viewifyChannelCache || {};

            scheduleRender();
            inspectAbout();
        } catch (error) {
            console.error("Viewify Channel Stats:", error);
        }
    }

    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local") return;

        if (changes.channelStats) {
            enabled = changes.channelStats.newValue === true;
            scheduleRender();
            inspectAbout();
        }
    });

    document.addEventListener("yt-navigate-finish", () => {
        scheduleRender();
        inspectAbout();
    });

    // Detect About dialog changes without redrawing continuously
    let observerTimer = null;

    const observer = new MutationObserver(() => {
        clearTimeout(observerTimer);

        observerTimer = setTimeout(() => {
            inspectAbout();

            if (location.href !== lastUrl) {
                lastUrl = location.href;
                scheduleRender();
            }
        }, 350);
    });

    observer.observe(document.documentElement, {
        childList: true,
        subtree: true
    });

    initialise();
})();