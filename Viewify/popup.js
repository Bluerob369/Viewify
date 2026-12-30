// Viewify v0.1.0 Alpha
// Popup Controller

document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const features = [
        "noAds",
        "channelStats",
        "cleanTube",
        "videoAnalyzer"
    ];

    const input = document.getElementById("videoUrl");
    const addButton = document.getElementById("addVideo");
    const status = document.getElementById("videoStatus");
    const container = document.getElementById("pinnedVideos");

    let pinnedVideos = [];
    let busy = false;

    function showStatus(message, success = false) {
        status.textContent = message;
        status.style.color = success ? "#4ade80" : "#fb7185";
    }

    function getVideoId(value) {
        try {
            const url = new URL(value.trim());
            const host = url.hostname.toLowerCase();

            let id = null;

            if (
                ["youtube.com", "www.youtube.com", "m.youtube.com"]
                    .includes(host)
            ) {
                if (url.pathname === "/watch") {
                    id = url.searchParams.get("v");
                } else {
                    const match = url.pathname.match(
                        /^\/(?:shorts|live|embed)\/([^/]+)/
                    );
                    id = match ? match[1] : null;
                }
            } else if (
                host === "youtu.be" ||
                host === "www.youtu.be"
            ) {
                id = url.pathname.split("/")[1];
            }

            return id && /^[a-zA-Z0-9_-]{11}$/.test(id)
                ? id
                : null;
        } catch {
            return null;
        }
    }

    function videoUrl(id) {
        return `https://www.youtube.com/watch?v=${id}`;
    }

    async function getMetadata(id) {
        const endpoint = new URL(
            "https://www.youtube.com/oembed"
        );

        endpoint.searchParams.set("url", videoUrl(id));
        endpoint.searchParams.set("format", "json");

        try {
            const response = await fetch(endpoint.toString());

            if (!response.ok) {
                throw new Error("Metadata unavailable");
            }

            const data = await response.json();

            return {
                id,
                title: data.title || "Title unavailable",
                channel: data.author_name || "Channel unavailable"
            };
        } catch (error) {
            console.warn("Viewify metadata:", error);

            return {
                id,
                title: "Title unavailable",
                channel: "Channel unavailable"
            };
        }
    }

    async function saveVideos() {
        await chrome.storage.local.set({
            pinnedVideos
        });
    }

    function renderVideos() {
        container.replaceChildren();

        if (!pinnedVideos.length) {
            const empty = document.createElement("p");
            empty.textContent = "No pinned videos yet.";
            container.appendChild(empty);
            return;
        }

        for (const video of pinnedVideos) {
            const card = document.createElement("div");
            card.className = "pinned-video";

            const link = document.createElement("a");
            link.href = videoUrl(video.id);
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.className = "pinned-video-link";
            link.title = "Open video on YouTube";

            const thumbnail = document.createElement("img");
            thumbnail.src =
                `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`;
            thumbnail.alt = "";

            const info = document.createElement("div");
            info.className = "pinned-video-info";

            const title = document.createElement("strong");
            title.textContent = video.title || "Title unavailable";

            const channel = document.createElement("span");
            channel.className = "pinned-channel";
            channel.textContent =
                video.channel || "Channel unavailable";

            info.append(title, channel);
            link.append(thumbnail, info);

            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "remove-video";
            remove.textContent = "✕";
            remove.title = "Remove pinned video";
            remove.setAttribute(
                "aria-label",
                `Remove ${video.title || "video"}`
            );

            remove.addEventListener("click", async () => {
                const previous = [...pinnedVideos];

                pinnedVideos = pinnedVideos.filter(
                    item => item.id !== video.id
                );

                try {
                    await saveVideos();
                    renderVideos();
                    showStatus("Video removed!", true);
                } catch (error) {
                    pinnedVideos = previous;
                    renderVideos();
                    showStatus("Could not remove video.");
                }
            });

            card.append(link, remove);
            container.appendChild(card);
        }
    }

    async function addVideo() {
        if (busy) return;

        const id = getVideoId(input.value);

        if (!id) {
            showStatus("Enter a valid YouTube video link.");
            return;
        }

        if (pinnedVideos.some(video => video.id === id)) {
            showStatus("This video is already pinned!");
            return;
        }

        busy = true;
        addButton.disabled = true;
        addButton.textContent = "Adding...";

        const previous = [...pinnedVideos];

        try {
            const video = await getMetadata(id);

            pinnedVideos.push(video);

            await saveVideos();

            input.value = "";
            renderVideos();
            showStatus("Video pinned successfully!", true);
        } catch (error) {
            pinnedVideos = previous;
            showStatus("Could not save video.");
            console.error(error);
        } finally {
            busy = false;
            addButton.disabled = false;
            addButton.textContent = "+ Add Video";
        }
    }

    addButton.addEventListener("click", addVideo);

    input.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            addVideo();
        }
    });

    // Load feature settings
    try {
        const settings = await chrome.storage.local.get(features);

        for (const feature of features) {
            const toggle = document.getElementById(feature);

            if (!toggle) continue;

            toggle.checked = settings[feature] ?? false;

            toggle.addEventListener("change", async () => {
                try {
                    await chrome.storage.local.set({
                        [feature]: toggle.checked
                    });
                } catch (error) {
                    console.error("Could not save setting:", error);
                }
            });
        }
    } catch (error) {
        console.error("Could not load feature settings:", error);
    }

    // Load existing pinned videos
    try {
        const result = await chrome.storage.local.get({
            pinnedVideos: []
        });

        const saved = Array.isArray(result.pinnedVideos)
            ? result.pinnedVideos
            : [];

        const seen = new Set();

        pinnedVideos = saved.filter(video => {
            if (
                !video ||
                typeof video.id !== "string" ||
                !/^[a-zA-Z0-9_-]{11}$/.test(video.id) ||
                seen.has(video.id)
            ) {
                return false;
            }

            seen.add(video.id);
            return true;
        });

        renderVideos();

        // Upgrade videos saved by the old version
        let changed = false;

        for (const video of pinnedVideos) {
            if (!video.title || !video.channel) {
                const metadata = await getMetadata(video.id);

                video.title = metadata.title;
                video.channel = metadata.channel;
                changed = true;
            }
        }

        if (changed) {
            await saveVideos();
            renderVideos();
        }
    } catch (error) {
        showStatus("Could not load pinned videos.");
        console.error(error);
    }
});