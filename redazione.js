(function () {
  "use strict";

  var NEWS_URL = "./data/notizie.json";
  var THEME_IMAGES = {
    ferrari: {
      src: "Hamilton-Verstappen-e1632491072762.png",
      alt: "Duello in pista tra Lewis Hamilton e Max Verstappen"
    },
    mercedes: {
      src: "kimi-antonelli-campione-2026.png",
      alt: "Andrea Kimi Antonelli festeggia il titolo 2026"
    },
    redbull: {
      src: "Max-Verstappen-campione-mondo-f1-1.png",
      alt: "Max Verstappen con la Red Bull"
    },
    mclaren: {
      src: "formula-1-2023-qatar-sprint_10.png",
      alt: "Monoposto in azione durante il Gran Premio del Qatar"
    },
    generale: {
      src: "f1_fia_monoposto_2026_regole.png",
      alt: "Monoposto di Formula 1 secondo il regolamento 2026"
    }
  };

  function getThemeAsset(theme) {
    return THEME_IMAGES[String(theme || "").toLowerCase()] || THEME_IMAGES.generale;
  }

  function createArticleCard(item) {
    if (!/^[1-6]$/.test(String(item.id || ""))) {
      throw new Error("ID articolo non valido.");
    }

    var articleUrl = "articolo.html?id=" + encodeURIComponent(item.id);
    var asset = getThemeAsset(item.tema);
    var card = document.createElement("article");
    card.className = "story-card";

    var photoLink = document.createElement("a");
    photoLink.className = "story-photo";
    photoLink.href = articleUrl;

    var image = document.createElement("img");
    image.src = asset.src;
    image.alt = "Immagine di repertorio: " + asset.alt;
    image.loading = "lazy";
    image.decoding = "async";
    photoLink.appendChild(image);

    var copy = document.createElement("div");
    copy.className = "story-card-copy";

    var metadata = document.createElement("span");
    metadata.className = "eyebrow";
    metadata.textContent = String(item.categoria || "NOTIZIE") + " · " + String(item.data || "");

    var heading = document.createElement("h3");
    var titleLink = document.createElement("a");
    titleLink.href = articleUrl;
    titleLink.textContent = String(item.titolo || "Notizia dal paddock");
    heading.appendChild(titleLink);

    var summary = document.createElement("p");
    summary.textContent = String(item.riassunto || "");

    copy.append(metadata, heading, summary);
    card.append(photoLink, copy);
    return card;
  }

  function showStatus(grid, message, isError) {
    var status = document.createElement("p");
    status.className = "news-grid-status";
    status.setAttribute("role", isError ? "alert" : "status");
    status.textContent = message;
    grid.replaceChildren(status);
  }

  async function initRedazione() {
    var grid = document.getElementById("paddock-news-grid");
    if (!grid) {
      return;
    }

    try {
      var response = await fetch(NEWS_URL, { cache: "no-store" });
      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }

      var payload = await response.json();
      if (!payload || !Array.isArray(payload.articoli) || payload.articoli.length === 0) {
        throw new Error("Il file notizie non contiene articoli.");
      }

      var fragment = document.createDocumentFragment();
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
