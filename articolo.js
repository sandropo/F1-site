(function () {
  "use strict";

  var NEWS_URL = "./data/notizie.json";
  var IMAGE_FALLBACK = "media/f1-image-fallback.svg";
  var THEME_IMAGES = {
    ferrari: {
      src: "https://upload.wikimedia.org/wikipedia/commons/2/23/Charles_Leclerc%2C_Ferrari_SF90_holds_off_Lewis_Hamilton%2C_Mercedes_F1_W10%2C_2019_Italian_Grand_Prix%2C_Monza%2C_8th_September.jpg",
      alt: "Charles Leclerc difende la Ferrari da Lewis Hamilton al Gran Premio d'Italia 2019"
    },
    mercedes: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/2026_Chinese_GP_-_Mercedes_-_Kimi_Antonelli_-_Post_Race_Celebration.jpg/1920px-2026_Chinese_GP_-_Mercedes_-_Kimi_Antonelli_-_Post_Race_Celebration.jpg",
      alt: "Andrea Kimi Antonelli festeggia dopo il Gran Premio di Cina 2026"
    },
    redbull: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Ricciardo_Verstappen_Vettel_Spain_2016.jpg/1920px-Ricciardo_Verstappen_Vettel_Spain_2016.jpg",
      alt: "Ricciardo, Verstappen e Vettel in pista al Gran Premio di Spagna 2016"
    },
    mclaren: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/2025_Japan_GP_-_McLaren_-_Lando_Norris_-_FP1_%282%29.jpg/1920px-2025_Japan_GP_-_McLaren_-_Lando_Norris_-_FP1_%282%29.jpg",
      alt: "Lando Norris al volante della McLaren durante le prove del GP del Giappone 2025"
    },
    generale: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Start-Finish_Straight_at_the_2024_Miami_Grand_Prix.jpg/1920px-Start-Finish_Straight_at_the_2024_Miami_Grand_Prix.jpg",
      alt: "Monoposto schierate sul rettilineo di partenza del Gran Premio di Miami 2024"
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
    image.onerror = function () {
      image.onerror = null;
      image.src = IMAGE_FALLBACK;
    };
    image.alt = "Immagine di repertorio: " + asset.alt;
    image.src = asset.src;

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
