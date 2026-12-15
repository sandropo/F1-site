(function () {
  "use strict";

  const DATA_URL = "./data/stagione-2026.json";

  function formatItalianDate(isoStr) {
    if (!isoStr) return "";
    const date = new Date(isoStr);
    if (Number.isNaN(date.getTime())) return String(isoStr);
    return new Intl.DateTimeFormat("it-IT", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function updateStandings(piloti) {
    const tbody = document.getElementById("classifica-body");
    if (!tbody || !Array.isArray(piloti) || piloti.length === 0) return;

    const isHome = document.body.classList.contains("home-page");
    const fragment = document.createDocumentFragment();

    piloti.forEach(function (entry) {
      const tr = document.createElement("tr");
      if (Number(entry.pos) === 1) {
        tr.className = "champion-row";
        if (!isHome) {
          tr.style.backgroundColor = "#d4edda";
          tr.style.fontWeight = "bold";
        }
      }

      const tdPos = document.createElement("td");
      tdPos.textContent = String(entry.pos != null ? entry.pos : "");

      const tdPilota = document.createElement("td");
      tdPilota.textContent = String(entry.pilota || "");

      const tdTeam = document.createElement("td");
      tdTeam.textContent = String(entry.team || "");
      if (entry.colore && /^#[0-9a-fA-F]{3,8}$/.test(entry.colore)) {
        tdTeam.style.borderLeft = "3px solid " + entry.colore;
        tdTeam.style.paddingLeft = "8px";
      }

      const tdPunti = document.createElement("td");
      tdPunti.textContent = String(entry.punti != null ? entry.punti : 0);

      tr.append(tdPos, tdPilota, tdTeam, tdPunti);
      fragment.appendChild(tr);
    });

    tbody.replaceChildren(fragment);
  }

  function updateCalendarAndHero(calendario, now) {
    if (!Array.isArray(calendario) || calendario.length === 0) return;

    let nextRace = null;
    const enriched = calendario.map(function (race) {
      const raceDate = new Date(race.data_iso);
      const isValid = !Number.isNaN(raceDate.getTime());
      const isCompleted = isValid && raceDate.getTime() < now.getTime();
      let isNext = false;

      if (!isCompleted && !nextRace) {
        isNext = true;
        nextRace = race;
      }

      return {
        race: race,
        isCompleted: isCompleted,
        isNext: isNext
      };
    });

    const heroTitle = document.getElementById("hero-prossimo-gp");
    const tickerName = document.querySelector("[data-f1-ticker-name]");
    if (nextRace) {
      if (heroTitle) heroTitle.textContent = String(nextRace.nome || "");
      if (tickerName) tickerName.textContent = String(nextRace.nome || "");
    } else if (heroTitle) {
      heroTitle.textContent = "Stagione 2026 conclusa";
    }

    const list = document.getElementById("calendario-list");
    if (list) {
      const nextIdx = enriched.findIndex(function (item) { return item.isNext; });
      let visibleItems;
      if (nextIdx === -1) {
        visibleItems = enriched.slice(-4);
      } else {
        const startIdx = Math.max(0, nextIdx - 2);
        visibleItems = enriched.slice(startIdx, startIdx + 4);
      }

      const fragment = document.createDocumentFragment();
      visibleItems.forEach(function (item) {
        const race = item.race;
        const li = document.createElement("li");
        if (item.isCompleted) {
          li.classList.add("is-completed");
        } else if (item.isNext) {
          li.classList.add("is-next");
        }

        const dateSpan = document.createElement("span");
        dateSpan.className = "race-date";
        dateSpan.textContent = String(race.data_label || "");

        const wrapper = document.createElement("div");
        const strong = document.createElement("strong");
        strong.textContent = String(race.nome || "");

        const meta = document.createElement("span");
        if (item.isCompleted) {
          meta.textContent = race.vincitore
            ? "Vinto da " + race.vincitore + " · Concluso"
            : (race.circuito ? race.circuito + " · Concluso" : "Concluso");
        } else if (item.isNext) {
          const nextParts = [];
          if (race.circuito) nextParts.push(race.circuito);
          if (race.sprint) nextParts.push("Sprint");
          nextParts.push("Prossimo");
          meta.textContent = nextParts.join(" · ");
        } else {
          const futureParts = [];
          if (race.circuito) futureParts.push(race.circuito);
          if (race.sprint) futureParts.push("Sprint");
          if (!futureParts.length) futureParts.push("In programma");
          meta.textContent = futureParts.join(" · ");
        }

        wrapper.append(strong, meta);
        li.append(dateSpan, wrapper);
        fragment.appendChild(li);
      });

      list.replaceChildren(fragment);
    }

    const rows = document.querySelectorAll("tr[data-race-round]");
    if (rows.length) {
      enriched.forEach(function (item, idx) {
        const row = document.querySelector('tr[data-race-round="' + (idx + 1) + '"]');
        if (!row) return;
        const firstCell = row.querySelector("td");
        if (!firstCell) return;

        if (item.isCompleted) {
          row.style.backgroundColor = "#f0f8f0";
          row.style.border = "";
          firstCell.textContent = String(idx + 1);
        } else if (item.isNext) {
          row.style.backgroundColor = "#fff8e1";
          row.style.border = "2px solid #CC0000";
          firstCell.textContent = String(idx + 1) + " (Prossimo)";
        } else {
          row.style.backgroundColor = "#fff8e1";
          row.style.border = "";
          firstCell.textContent = String(idx + 1);
        }
      });
    }
  }

  async function initStagione() {
    try {
      const response = await fetch(DATA_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }
      const data = await response.json();

      const updatedEl = document.getElementById("data-aggiornamento");
      if (updatedEl && data.ultimo_aggiornamento) {
        updatedEl.textContent = "Aggiornato al " + formatItalianDate(data.ultimo_aggiornamento);
      }

      if (Array.isArray(data.classifica_piloti)) {
        updateStandings(data.classifica_piloti);
      }

      if (Array.isArray(data.calendario)) {
        updateCalendarAndHero(data.calendario, new Date());
      }
    } catch (error) {
      console.warn("Impossibile caricare " + DATA_URL + ", mantenuti i dati statici in pagina:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initStagione, { once: true });
  } else {
    initStagione();
  }
})();
