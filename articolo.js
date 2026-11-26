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

  function showError(title, message) {
    var errorBox = document.getElementById("article-error");
    document.getElementById("article-error-title").textContent = title;
    document.getElementById("article-error-message").textContent = message;
    errorBox.hidden = false;
  }

  function createRelatedCard(item) {
    var article = document.createElement("article");
    article.className = "story-card";

    var heading = document.createElement("h3");
    var link = document.createElement("a");
    link.href = "articolo.html?id=" + encodeURIComponent(item.id);
    link.textContent = String(item.titolo || "");
    heading.appendChild(link);

    var metadata = document.createElement("span");
    metadata.className = "eyebrow";
    metadata.textContent = String(item.categoria || "NOTIZIE") + " · " + String(item.data || "");

    var summary = document.createElement("p");
    summary.textContent = String(item.riassunto || "");

    article.append(metadata, heading, summary);
    return article;
  }

  function renderRelated(articles, currentArticle) {
    var grid = document.getElementById("related-news-grid");
    var others = articles.filter(function (article) {
      return currentArticle ? article.id !== currentArticle.id : true;
    });
    var related = [];

    if (currentArticle) {
      related = others.filter(function (article) {
        return article.tema === currentArticle.tema;
      });
    }

    related = related.concat(others.filter(function (article) {
      return related.indexOf(article) === -1;
    })).slice(0, 2);

    var fragment = document.createDocumentFragment();
    related.forEach(function (article) {
      fragment.appendChild(createRelatedCard(article));
    });

    if (related.length === 0) {
      var status = document.createElement("p");
      status.className = "news-grid-status";
      status.textContent = "Non ci sono altri articoli disponibili.";
      fragment.appendChild(status);
    }
    grid.replaceChildren(fragment);
  }

  function renderArticle(article) {
    if (
      !Array.isArray(article.paragrafi) ||
      article.paragrafi.length < 3 ||
      article.paragrafi.length > 4 ||
      article.paragrafi.some(function (paragraph) {
        return typeof paragraph !== "string" || !paragraph.trim();
      })
    ) {
      throw new Error("Il contenuto dell'articolo non è valido.");
    }

    var sourceUrl;
    try {
      sourceUrl = new URL(article.fonte_url);
    } catch {
      throw new Error("Il collegamento alla fonte non è valido.");
    }
    if (sourceUrl.protocol !== "https:") {
      throw new Error("La fonte dell'articolo deve usare HTTPS.");
    }

    var asset = getThemeAsset(article.tema);
    document.getElementById("article-category").textContent = String(article.categoria || "");
    document.getElementById("article-date").textContent = String(article.data || "");
    document.getElementById("article-title").textContent = String(article.titolo || "");
    document.getElementById("article-reading-time").textContent = String(article.tempo_lettura || "");

    var image = document.getElementById("article-image");
    image.src = asset.src;
    image.alt = "Immagine di repertorio: " + asset.alt;

    var paragraphContainer = document.getElementById("article-paragraphs");
    var paragraphFragment = document.createDocumentFragment();
    article.paragrafi.forEach(function (text) {
      var paragraph = document.createElement("p");
      paragraph.textContent = text;
      paragraphFragment.appendChild(paragraph);
    });
    paragraphContainer.replaceChildren(paragraphFragment);

    var sourceLink = document.getElementById("article-source-link");
    sourceLink.href = sourceUrl.href;
    sourceLink.textContent = "Leggi l’articolo originale su " + String(article.fonte_nome || "fonte esterna");

    document.getElementById("article-content").hidden = false;
  }

  async function initArticle() {
    var requestedId = new URLSearchParams(window.location.search).get("id");

    try {
      var response = await fetch(NEWS_URL, { cache: "no-store" });
      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }

      var payload = await response.json();
      if (!payload || !Array.isArray(payload.articoli)) {
        throw new Error("Il file notizie non contiene un archivio valido.");
      }

      var articles = payload.articoli.slice(0, 6);
      var selected = articles.find(function (article) {
        return String(article.id) === requestedId;
      });

      if (!requestedId || !/^[1-6]$/.test(requestedId) || !selected) {
        showError(
          "Articolo non trovato",
          requestedId
            ? "L’ID " + requestedId + " non corrisponde a una notizia disponibile."
            : "Manca l’ID dell’articolo nell’indirizzo."
        );
        renderRelated(articles, null);
        return;
      }

      renderArticle(selected);
      renderRelated(articles, selected);
    } catch (error) {
      console.error("Impossibile caricare l’articolo dal paddock:", error);
      showError(
        "Articolo non disponibile",
        "Non è stato possibile caricare la notizia. Torna all’archivio e riprova."
      );
      var relatedGrid = document.getElementById("related-news-grid");
      var status = document.createElement("p");
      status.className = "news-grid-status";
      status.setAttribute("role", "alert");
      status.textContent = "Gli altri articoli non sono al momento disponibili.";
      relatedGrid.replaceChildren(status);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initArticle, { once: true });
  } else {
    initArticle();
  }
})();
