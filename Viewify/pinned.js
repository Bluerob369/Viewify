// Viewify Pinned Videos Page

document.addEventListener("DOMContentLoaded", async () => {
    const container = document.getElementById("videos");
    const empty = document.getElementById("empty");

    async function render() {
        try {
            const result = await chrome.storage.local.get({
                pinnedVideos: []
            });

            const videos = Array.isArray(result.pinnedVideos)
                ? result.pinnedVideos
                : [];

            container.replaceChildren();

            const validVideos = videos.filter(video =>
                video &&
                typeof video.id === "string" &&
                /^[a-zA-Z0-9_-]{11}$/.test(video.id)
            );

            empty.textContent = validVideos.length
                ? ""
                : "No pinned videos yet. Add some using Viewify!";

            for (const video of validVideos) {
                const card = document.createElement("article");
                card.className = "video";

                const link = document.createElement("a");
                link.href =
                    `https://www.youtube.com/watch?v=${video.id}`;
                link.target = "_blank";
                link.rel = "noopener noreferrer";

                const image = document.createElement("img");
                image.src =
                    `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
                image.alt = "";

                const info = document.createElement("div");
                info.className = "info";

                const title = document.createElement("strong");
                title.textContent =
                    video.title || "Title unavailable";

                const channel = document.createElement("p");
                channel.textContent =
                    video.channel || "Channel unavailable";

                info.append(title, channel);
                link.append(image, info);
                card.appendChild(link);
                container.appendChild(card);
            }
        } catch (error) {
            empty.textContent = "Could not load pinned videos.";
            console.error(error);
        }
    }

    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && changes.pinnedVideos) {
            render();
        }
    });

    await render();
});