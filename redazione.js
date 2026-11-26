(function () {
  "use strict";

  var NEWS_URL = "./data/notizie.json";

  var THEME_IMAGES = {
    ferrari: {
      src: "Hamilton-Verstappen-e1632491072762.png",
      alt: "Monoposto Ferrari in pista"
    },
    mercedes: {
      src: "kimi-antonelli-campione-2026.png",
      alt: "Andrea Kimi Antonelli con la Mercedes"
    },
    redbull: {
      src: "Max-Verstappen-campione-mondo-f1-1.png",
      alt: "Monoposto Red Bull Racing in pista"
    },
    mclaren: {
      src: "formula-1-2023-qatar-sprint_10.png",
      alt: "Monoposto McLaren in gara"
    },
    generale: {
      src: "f1_fia_monoposto_2026_regole.png",
      alt: "Formula 1 stagione 2026"
    }
  };

  function getThemeAsset(tema) {
    var key = String(tema || "").trim().toLowerCase();
    return THEME_IMAGES[key] || THEME_IMAGES.generale;
  }

  function sanitizeUrl(url) {
    var value = String(url || "").trim();
    if (/^https?:\/\//i.test(value)) {
      return { href: value, external: true };
    }
    if (/^[a-z0-9._%\-/]+(?:#[a-z0-9_-]+)?$/i.test(value)) {
      return { href: value, external: false };
    }
    return { href: "#analisi", external: false };
  }

  function applyLinkTarget(anchor, safeLink) {
    anchor.setAttribute("href", safeLink.href);
    if (safeLink.external) {
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noopener noreferrer");
    }
  }

  function renderHero(hero) {
    if (!hero || typeof hero !== "object") return;

    var img = document.getElementById("hero-img");
    var kicker = document.getElementById("hero-kicker");
    var title = document.getElementById("hero-title");
    var summary = document.getElementById("hero-summary");
    var meta = document.getElementById("hero-meta");

    var asset = getThemeAsset(hero.tema);
    if (img) {
      img.src = asset.src;
      img.alt = hero.titolo ? String(hero.titolo) : asset.alt;
    }
    if (kicker && hero.kicker) {
      kicker.textContent = String(hero.kicker);
    }
    if (title && hero.titolo) {
      title.textContent = String(hero.titolo);
    }
    if (summary && hero.riassunto) {
      summary.textContent = String(hero.riassunto);
    }
    if (meta && hero.tempo_lettura) {
      var dot = document.createElement("span");
      dot.textContent = "·";
      meta.replaceChildren(
        document.createTextNode("DI REDAZIONE "),
        dot,
        document.createTextNode(" " + String(hero.tempo_lettura))
      );
    }
  }

  function renderMostRead(items) {
    var list = document.getElementById("most-read-list");
    if (!list || !Array.isArray(items) || items.length === 0) return;

    var fragment = document.createDocumentFragment();
    items.slice(0, 3).forEach(function (item, idx) {
      var li = document.createElement("li");
      var num = document.createElement("span");
      num.textContent = String(idx + 1).padStart(2, "0");

      var link = document.createElement("a");
      link.textContent = String(item.titolo || "");
      applyLinkTarget(link, sanitizeUrl(item.fonte_url));

      li.append(num, link);
      fragment.appendChild(li);
    });

    list.replaceChildren(fragment);
  }

  function renderPaddockGrid(cards) {
    var grid = document.getElementById("paddock-news-grid");
    if (!grid || !Array.isArray(cards) || cards.length === 0) return;

    var fragment = document.createDocumentFragment();
    cards.slice(0, 3).forEach(function (item) {
      var article = document.createElement("article");
      article.className = "story-card";

      var safeLink = sanitizeUrl(item.fonte_url);
      var asset = getThemeAsset(item.tema);

      var photoLink = document.createElement("a");
      photoLink.className = "story-photo";
      applyLinkTarget(photoLink, safeLink);

      var img = document.createElement("img");
      img.src = asset.src;
      img.alt = item.titolo ? String(item.titolo) : asset.alt;
      photoLink.appendChild(img);

      var copy = document.createElement("div");
      copy.className = "story-card-copy";

      var eyebrow = document.createElement("span");
      eyebrow.className = "eyebrow";
      var cat = String(item.categoria || "NOTIZIE").toUpperCase();
      var date = item.data ? " · " + String(item.data).toUpperCase() : "";
      eyebrow.textContent = cat + date;

      var h3 = document.createElement("h3");
      var titleLink = document.createElement("a");
      titleLink.textContent = String(item.titolo || "");
      applyLinkTarget(titleLink, safeLink);
      h3.appendChild(titleLink);

      var p = document.createElement("p");
      p.textContent = String(item.riassunto || "");

      copy.append(eyebrow, h3, p);
      article.append(photoLink, copy);
      fragment.appendChild(article);
    });

    grid.replaceChildren(fragment);
  }

  async function initRedazione() {
    try {
      var response = await fetch(NEWS_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }
      var data = await response.json();
      renderHero(data.hero);
      renderMostRead(data.piu_letti);
      renderPaddockGrid(data.dal_paddock);
    } catch (error) {
      console.warn("Impossibile caricare " + NEWS_URL + ", mantenute le notizie statiche in pagina:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRedazione, { once: true });
  } else {
    initRedazione();
  }
})();
