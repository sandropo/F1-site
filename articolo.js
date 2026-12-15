(function () {
  "use strict";

  const NEWS_URL = "./data/notizie.json";
  const IMAGE_FALLBACK = "media/f1-image-fallback.svg";
  function showError(title, message) {
    const errorBox = document.getElementById("article-error");
    document.getElementById("article-error-title").textContent = title;
    document.getElementById("article-error-message").textContent = message;
    errorBox.hidden = false;
  }

  function createRelatedCard(item) {
    const article = document.createElement("article");
    article.className = "story-card";

    const heading = document.createElement("h3");
    const link = document.createElement("a");
    link.href = "articolo.html?id=" + encodeURIComponent(item.id);
    link.textContent = String(item.titolo || "");
    heading.appendChild(link);

    const metadata = document.createElement("span");
    metadata.className = "eyebrow";
    metadata.textContent = String(item.categoria || "NOTIZIE") + " · " + String(item.data || "");

    const summary = document.createElement("p");
    summary.textContent = String(item.riassunto || "");

    article.append(metadata, heading, summary);
    return article;
  }

  function renderRelated(articles, currentArticle) {
    const grid = document.getElementById("related-news-grid");
    const others = articles.filter(function (article) {
      return currentArticle ? article.id !== currentArticle.id : true;
    });
    let related = [];

    if (currentArticle) {
      related = others.filter(function (article) {
        return article.tema === currentArticle.tema;
      });
    }

    related = related.concat(others.filter(function (article) {
      return related.indexOf(article) === -1;
    })).slice(0, 2);

    const fragment = document.createDocumentFragment();
    related.forEach(function (article) {
      fragment.appendChild(createRelatedCard(article));
    });

    if (related.length === 0) {
      const status = document.createElement("p");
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

    let sourceUrl;
    try {
      sourceUrl = new URL(article.fonte_url);
    } catch {
      throw new Error("Il collegamento alla fonte non è valido.");
    }
    if (sourceUrl.protocol !== "https:") {
      throw new Error("La fonte dell'articolo deve usare HTTPS.");
    }

    document.getElementById("article-category").textContent = String(article.categoria || "");
    document.getElementById("article-date").textContent = String(article.data || "");
    document.getElementById("article-title").textContent = String(article.titolo || "");
    document.getElementById("article-reading-time").textContent = String(article.tempo_lettura || "");

    const image = document.getElementById("article-image");
    image.onerror = function () {
      image.onerror = null;
      image.src = IMAGE_FALLBACK;
    };
    image.alt = String(article.image_alt || "");
    image.src = String(article.image_url || "");

    const paragraphContainer = document.getElementById("article-paragraphs");
    const paragraphFragment = document.createDocumentFragment();
    article.paragrafi.forEach(function (text) {
      const paragraph = document.createElement("p");
      paragraph.textContent = text;
      paragraphFragment.appendChild(paragraph);
    });
    paragraphContainer.replaceChildren(paragraphFragment);

    const sourceLink = document.getElementById("article-source-link");
    sourceLink.href = sourceUrl.href;
    sourceLink.textContent = "Leggi l’articolo originale su " + String(article.fonte_nome || "fonte esterna");

    document.getElementById("article-content").hidden = false;
  }

  async function initArticle() {
    const requestedId = new URLSearchParams(window.location.search).get("id");

    try {
      const response = await fetch(NEWS_URL, { cache: "no-store" });
      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }

      const payload = await response.json();
      if (!payload || !Array.isArray(payload.articoli)) {
        throw new Error("Il file notizie non contiene un archivio valido.");
      }

      const articles = payload.articoli.slice(0, 6);
      const selected = articles.find(function (article) {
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
      const relatedGrid = document.getElementById("related-news-grid");
      const status = document.createElement("p");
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
