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
  var articles = [];
  var activeCategory = "TUTTE";
  var grid = document.getElementById("news-grid");

  function getThemeAsset(theme) {
    return THEME_IMAGES[String(theme || "").toLowerCase()] || THEME_IMAGES.generale;
  }

  function createArticleCard(item) {
    if (!/^[1-6]$/.test(String(item.id || ""))) {
      throw new Error("ID articolo non valido.");
    }

    var href = "articolo.html?id=" + encodeURIComponent(item.id);
    var asset = getThemeAsset(item.tema);
    var card = document.createElement("article");
    card.className = "story-card";

    var photoLink = document.createElement("a");
    photoLink.className = "story-photo";
    photoLink.href = href;

    var image = document.createElement("img");
    image.src = item.immagine_url ? String(item.immagine_url) : asset.src;
    image.alt = item.immagine_alt ? String(item.immagine_alt) : ("Immagine di repertorio: " + asset.alt);
    image.loading = "lazy";
    image.decoding = "async";
    image.style.objectFit = "cover";
    photoLink.appendChild(image);

    var copy = document.createElement("div");
    copy.className = "story-card-copy";

    var metadata = document.createElement("span");
    metadata.className = "eyebrow";
    metadata.textContent = String(item.categoria || "NOTIZIE") + " · " + String(item.data || "");

    var heading = document.createElement("h3");
    var titleLink = document.createElement("a");
    titleLink.href = href;
    titleLink.textContent = String(item.titolo || "");
    heading.appendChild(titleLink);

    var summary = document.createElement("p");
    summary.textContent = String(item.riassunto || "");

    var readingTime = document.createElement("span");
    readingTime.className = "news-reading-time";
    readingTime.textContent = String(item.tempo_lettura || "");

    copy.append(metadata, heading, summary, readingTime);
    card.append(photoLink, copy);
    return card;
  }

  function showStatus(message, isError) {
    var status = document.createElement("p");
    status.className = "news-grid-status";
    status.setAttribute("role", isError ? "alert" : "status");
    status.textContent = message;
    grid.replaceChildren(status);
  }

  function renderArticles() {
    var visibleArticles = articles.filter(function (article) {
      return activeCategory === "TUTTE" || article.categoria === activeCategory;
    });

    if (visibleArticles.length === 0) {
      showStatus("Nessuna notizia disponibile per questa categoria.", false);
      return;
    }

    var fragment = document.createDocumentFragment();
    visibleArticles.forEach(function (item) {
      fragment.appendChild(createArticleCard(item));
    });
    grid.replaceChildren(fragment);
  }

  function setupFilters() {
    document.querySelectorAll("[data-news-filter]").forEach(function (button) {
      button.addEventListener("click", function () {
        activeCategory = button.getAttribute("data-news-filter");
        document.querySelectorAll("[data-news-filter]").forEach(function (filter) {
          var isActive = filter === button;
          filter.classList.toggle("is-active", isActive);
          filter.setAttribute("aria-pressed", String(isActive));
        });
        renderArticles();
      });
    });
  }

  async function initNewsIndex() {
    if (!grid) {
      return;
    }

    setupFilters();
    try {
      var response = await fetch(NEWS_URL, { cache: "no-store" });
      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }

      var payload = await response.json();
      if (!payload || !Array.isArray(payload.articoli) || payload.articoli.length !== 6) {
        throw new Error("Il file notizie deve contenere esattamente sei articoli.");
      }

      var ids = payload.articoli.map(function (article) {
        return String(article.id);
      });
      if (new Set(ids).size !== 6 || ids.some(function (id) { return !/^[1-6]$/.test(id); })) {
        throw new Error("Gli ID degli articoli non sono validi o univoci.");
      }

      articles = payload.articoli.slice();
      var updated = document.getElementById("news-update");
      if (updated && payload.ultimo_aggiornamento) {
        updated.textContent = "ULTIMO AGGIORNAMENTO · " + String(payload.ultimo_aggiornamento);
      }
      renderArticles();
    } catch (error) {
      console.error("Impossibile caricare le notizie dal paddock:", error);
      showStatus("Le notizie non sono al momento disponibili. Riprova tra poco.", true);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initNewsIndex, { once: true });
  } else {
    initNewsIndex();
  }
})();
