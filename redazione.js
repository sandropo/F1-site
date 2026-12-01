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
    image.onerror = function () {
      image.onerror = null;
      image.src = IMAGE_FALLBACK;
    };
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
