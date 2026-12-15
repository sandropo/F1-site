(function () {
  "use strict";

  const NEWS_URL = "./data/notizie.json";
  const IMAGE_FALLBACK = "media/f1-image-fallback.svg";
  function createArticleCard(item) {
    if (!/^[1-6]$/.test(String(item.id || ""))) {
      throw new Error("ID articolo non valido.");
    }

    const articleUrl = "articolo.html?id=" + encodeURIComponent(item.id);
    const card = document.createElement("article");
    card.className = "story-card";

    const photoLink = document.createElement("a");
    photoLink.className = "story-photo";
    photoLink.href = articleUrl;

    const image = document.createElement("img");
    image.src = String(item.image_url || "");
    image.alt = String(item.image_alt || "");
    image.loading = "lazy";
    image.decoding = "async";
    image.onerror = function () {
      image.onerror = null;
      image.src = IMAGE_FALLBACK;
    };
    photoLink.appendChild(image);

    const copy = document.createElement("div");
    copy.className = "story-card-copy";

    const metadata = document.createElement("span");
    metadata.className = "eyebrow";
    metadata.textContent = String(item.categoria || "NOTIZIE") + " · " + String(item.data || "");

    const heading = document.createElement("h3");
    const titleLink = document.createElement("a");
    titleLink.href = articleUrl;
    titleLink.textContent = String(item.titolo || "Notizia dal paddock");
    heading.appendChild(titleLink);

    const summary = document.createElement("p");
    summary.textContent = String(item.riassunto || "");

    copy.append(metadata, heading, summary);
    card.append(photoLink, copy);
    return card;
  }

  function showStatus(grid, message, isError) {
    const status = document.createElement("p");
    status.className = "news-grid-status";
    status.setAttribute("role", isError ? "alert" : "status");
    status.textContent = message;
    grid.replaceChildren(status);
  }

  async function initRedazione() {
    const grid = document.getElementById("paddock-news-grid");
    if (!grid) {
      return;
    }

    try {
      const response = await fetch(NEWS_URL, { cache: "no-store" });
      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }

      const payload = await response.json();
      if (!payload || !Array.isArray(payload.articoli) || payload.articoli.length === 0) {
        throw new Error("Il file notizie non contiene articoli.");
      }

      const fragment = document.createDocumentFragment();
      payload.articoli.slice(0, 3).forEach(function (item) {
        fragment.appendChild(createArticleCard(item));
      });
      grid.replaceChildren(fragment);
    } catch (error) {
      console.error("Impossibile caricare le notizie dal paddock:", error);
      showStatus(grid, "Le notizie non sono al momento disponibili. Riprova tra poco.", true);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRedazione, { once: true });
  } else {
    initRedazione();
  }
})();
