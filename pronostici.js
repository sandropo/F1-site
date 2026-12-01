"use strict";

const DEFAULT_PUNTEGGIO = Object.freeze({
  posizioneEsatta: 5,
  podioPosizioneDiversa: 2,
  enPleinPodio: 3,
  poleman: 3,
  giroVeloce: 2
});

const STORAGE_KEY = "parco-chiuso-pronostici-2026-v1";
const CONFIG_STORAGE_KEY = "parco-chiuso-pronostici-punteggio-2026-v1";
const STATO = Object.freeze({
  APERTA: "Aperta",
  BLOCCATA: "Bloccata",
  CONCLUSA: "Conclusa"
});

const REGOLE_DESCRIZIONE = [
  {
    chiave: "posizioneEsatta",
    etichetta: "Posizione esatta sul podio",
    descrizione: "Per ogni pilota indovinato esattamente in 1°, 2° o 3° posizione."
  },
  {
    chiave: "podioPosizioneDiversa",
    etichetta: "Pilota sul podio (posizione diversa)",
    descrizione: "Per ogni pilota scelto sul podio che arriva tra i primi 3, ma in altro gradino."
  },
  {
    chiave: "enPleinPodio",
    etichetta: "Bonus en-plein podio",
    descrizione: "Bonus aggiuntivo se tutti e 3 i gradini del podio sono esatti nell'ordine."
  },
  {
    chiave: "poleman",
    etichetta: "Poleman esatto",
    descrizione: "Bonus per aver indovinato l'autore della pole position."
  },
  {
    chiave: "giroVeloce",
    etichetta: "Giro veloce esatto",
    descrizione: "Bonus per aver indovinato il pilota autore del giro veloce in gara."
  }
];

function normalizzaPunteggio(raw) {
  const out = {};
  for (const [k, def] of Object.entries(DEFAULT_PUNTEGGIO)) {
    const num = Number(raw?.[k]);
    out[k] = Number.isInteger(num) && num >= 0 && num <= 100 ? num : def;
  }
  return out;
}

function valida(pronostico) {
  const podio = pronostico?.podio;
  if (!Array.isArray(podio) || podio.length !== 3 || podio.some((x) => typeof x !== "string" || !x.trim())) {
    throw new Error("Seleziona tutti e tre i gradini del podio (1°, 2° e 3°).");
  }
  if (new Set(podio).size !== 3) {
    throw new Error("Ogni pilota può comparire una sola volta sul podio.");
  }
  if (typeof pronostico.poleman !== "string" || !pronostico.poleman.trim() || typeof pronostico.giroVeloce !== "string" || !pronostico.giroVeloce.trim()) {
    throw new Error("Seleziona sia il poleman che il giro veloce.");
  }
}

function risultatoCompleto(risultato) {
  return (
    risultato?.verificato === true &&
    Array.isArray(risultato.podio) &&
    risultato.podio.length === 3 &&
    risultato.podio.every((x) => typeof x === "string" && x.trim().length > 0) &&
    new Set(risultato.podio).size === 3 &&
    typeof risultato.poleman === "string" &&
    risultato.poleman.trim().length > 0 &&
    typeof risultato.giroVeloce === "string" &&
    risultato.giroVeloce.trim().length > 0
  );
}

function statoGara(gara, risultato, now = Date.now()) {
  if (risultatoCompleto(risultato)) return STATO.CONCLUSA;
  const startMs = Date.parse(gara?.data_iso);
  if (!Number.isFinite(startMs)) return STATO.BLOCCATA;
  return now >= startMs ? STATO.BLOCCATA : STATO.APERTA;
}

function calcolaPunti(pronostico, risultato, punteggio = DEFAULT_PUNTEGGIO) {
  if (!pronostico || !risultatoCompleto(risultato)) return null;
  const cfg = normalizzaPunteggio(punteggio);
  const voci = pronostico.podio.map((pilota, i) => {
    if (pilota === risultato.podio[i]) return cfg.posizioneEsatta;
    if (risultato.podio.includes(pilota)) return cfg.podioPosizioneDiversa;
    return 0;
  });
  const enPlein = pronostico.podio.every((x, i) => x === risultato.podio[i]) ? cfg.enPleinPodio : 0;
  const poleman = pronostico.poleman === risultato.poleman ? cfg.poleman : 0;
  const giroVeloce = pronostico.giroVeloce === risultato.giroVeloce ? cfg.giroVeloce : 0;
  return {
    voci,
    enPlein,
    poleman,
    giroVeloce,
    totale: voci.reduce((a, b) => a + b, 0) + enPlein + poleman + giroVeloce
  };
}

function getSafeStorage() {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage || null;
  } catch {
    return null;
  }
}

function creaStore(storage, storageKey = STORAGE_KEY) {
  let memoria = {};
  let persistente = Boolean(storage);
  let errore = "";

  function isPlainObject(val) {
    return Boolean(val) && !Array.isArray(val) && typeof val === "object";
  }

  function carica() {
    if (!persistente) return memoria;
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) {
        memoria = {};
        return memoria;
      }
      const parsed = JSON.parse(raw);
      if (!isPlainObject(parsed)) {
        throw new Error("Formato archivio non valido");
      }
      memoria = parsed;
    } catch (e) {
      errore = `Archivio locale non leggibile (${e.name || "JSON non valido"}); uso temporaneo in memoria.`;
      memoria = {};
      persistente = false;
    }
    return memoria;
  }

  function scriviTutto(next) {
    memoria = next;
    if (persistente) {
      try {
        storage.setItem(storageKey, JSON.stringify(next));
      } catch (e) {
        persistente = false;
        errore = `Salvataggio locale non disponibile (${e.name || "Quota/Permessi"}); dati conservati in memoria fino alla chiusura della pagina.`;
      }
    }
    return { persistente, errore };
  }

  function salva(id, valore) {
    return scriviTutto({ ...memoria, [id]: valore });
  }

  function elimina(id) {
    const next = { ...memoria };
    delete next[id];
    return scriviTutto(next);
  }

  return {
    carica,
    salva,
    elimina,
    scriviTutto,
    leggi: () => memoria,
    get errore() {
      return errore;
    },
    get persistente() {
      return persistente;
    }
  };
}

function creaConfigStore(storage, configKey = CONFIG_STORAGE_KEY) {
  let config = { ...DEFAULT_PUNTEGGIO };
  let persistente = Boolean(storage);
  let errore = "";

  function carica() {
    if (!persistente) return config;
    try {
      const raw = storage.getItem(configKey);
      if (raw) {
        config = normalizzaPunteggio(JSON.parse(raw));
      }
    } catch (e) {
      errore = `Configurazione punteggio non leggibile (${e.name || "JSON non valido"}); ripristinati i valori predefiniti.`;
      config = { ...DEFAULT_PUNTEGGIO };
      persistente = false;
    }
    return config;
  }

  function salva(nextConfig) {
    config = normalizzaPunteggio(nextConfig);
    if (persistente) {
      try {
        storage.setItem(configKey, JSON.stringify(config));
      } catch (e) {
        persistente = false;
        errore = `Impossibile salvare la configurazione punteggio in localStorage (${e.name || "Errore"}).`;
      }
    }
    return { config, persistente, errore };
  }

  return {
    carica,
    salva,
    leggi: () => config,
    get errore() {
      return errore;
    }
  };
}

function estraiPiloti(stagione) {
  const mappa = new Map();
  const pulisci = (nome) => String(nome || "").replace(/\s*\(Campione\)$/, "").trim();

  if (Array.isArray(stagione?.classifica_piloti)) {
    stagione.classifica_piloti.forEach((row) => {
      const id = pulisci(row.pilota);
      if (!id) return;
      const colore = typeof row.colore === "string" && /^#[0-9a-fA-F]{3,8}$/.test(row.colore) ? row.colore : "";
      mappa.set(id, {
        id,
        nome: id,
        team: String(row.team || "").trim(),
        colore
      });
    });
  }

  return Array.from(mappa.values());
}

function formatDataItaliana(iso) {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "Data non disponibile";
  return new Intl.DateTimeFormat("it-IT", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Rome"
  }).format(new Date(ts));
}

function formatCountdown(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "00g 00h 00m 00s";
  const totSec = Math.floor(ms / 1000);
  const giorni = Math.floor(totSec / 86400);
  const ore = Math.floor((totSec % 86400) / 3600);
  const minuti = Math.floor((totSec % 3600) / 60);
  const sec = totSec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(giorni)}g ${pad(ore)}h ${pad(minuti)}m ${pad(sec)}s`;
}

function parseImportPayload(rawText, calendario) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Il file selezionato non contiene un JSON valido.");
  }
  if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
    throw new Error("Formato file non valido: atteso un oggetto JSON.");
  }

  const validRaceIds = new Set((calendario || []).map((g) => g.id));
  const rawMap = parsed.pronostici && typeof parsed.pronostici === "object" && !Array.isArray(parsed.pronostici)
    ? parsed.pronostici
    : parsed;

  const imported = {};
  let count = 0;

  for (const [raceId, entry] of Object.entries(rawMap)) {
    if (!validRaceIds.has(raceId)) continue;
    if (!entry || typeof entry !== "object") {
      throw new Error(`Pronostico non valido per il GP "${raceId}".`);
    }
    const normalized = {
      podio: Array.isArray(entry.podio) ? entry.podio.map((x) => String(x || "").trim()) : [],
      poleman: String(entry.poleman || "").trim(),
      giroVeloce: String(entry.giroVeloce || "").trim(),
      aggiornatoIl: typeof entry.aggiornatoIl === "string" ? entry.aggiornatoIl : new Date().toISOString()
    };
    valida(normalized);
    imported[raceId] = normalized;
    count += 1;
  }

  if (count === 0) {
    throw new Error("Nessun pronostico valido trovato nel file per la stagione 2026.");
  }

  const nextConfig = parsed.punteggio && typeof parsed.punteggio === "object"
    ? normalizzaPunteggio(parsed.punteggio)
    : null;

  return { imported, count, nextConfig };
}

if (typeof module !== "undefined") {
  module.exports = {
    DEFAULT_PUNTEGGIO,
    PUNTEGGIO: DEFAULT_PUNTEGGIO,
    STATO,
    normalizzaPunteggio,
    valida,
    risultatoCompleto,
    statoGara,
    calcolaPunti,
    creaStore,
    creaConfigStore,
    estraiPiloti,
    formatCountdown,
    parseImportPayload
  };
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", inizializza);
}

async function inizializza() {
  const host = document.getElementById("pronostici-gp");
  if (!host) return;

  const sectionEl = document.getElementById("pronostici") || host.closest(".pronostici-section");
  const isCompactMode = sectionEl?.dataset.pronosticiMode === "compact";
  const compactBarEl = document.getElementById("pronostici-compact-bar");
  const drawerEl = document.getElementById("pronostici-drawer");
  const countdownBarEl = document.getElementById("pronostici-countdown-bar");
  const toolsEl = document.getElementById("pronostici-tools");
  const statusEl = document.getElementById("pronostici-status");
  const summaryEl = document.getElementById("pronostici-summary");
  const rulesContentEl = document.getElementById("pronostici-rules-content");
  const filtersEl = document.getElementById("pronostici-filters");

  const storage = getSafeStorage();
  const store = creaStore(storage, STORAGE_KEY);
  const configStore = creaConfigStore(storage, CONFIG_STORAGE_KEY);
  let pronostici = store.carica();
  let punteggioAttivo = configStore.carica();
  let filtroAttivo = "TUTTE";
  let isDrawerOpen = !isCompactMode;
  const inModifica = new Set();
  let lockTimerId = null;

  function setStatus(messaggio, tone = "info") {
    if (!statusEl) return;
    statusEl.textContent = messaggio;
    statusEl.dataset.tone = tone;
  }

  function syncDrawerState() {
    if (!isCompactMode || !drawerEl) return;
    drawerEl.classList.toggle("is-open", isDrawerOpen);
    drawerEl.setAttribute("aria-hidden", String(!isDrawerOpen));
    drawerEl.inert = !isDrawerOpen;
  }

  let stagione;
  let risultati;
  try {
    const [resStagione, resRisultati] = await Promise.all([
      fetch("data/stagione-2026.json", { cache: "no-cache" }),
      fetch("data/risultati-verificati-2026.json", { cache: "no-cache" })
    ]);
    if (!resStagione.ok || !resRisultati.ok) {
      throw new Error("Risposta HTTP non valida");
    }
    [stagione, risultati] = await Promise.all([resStagione.json(), resRisultati.json()]);
  } catch {
    setStatus("Dati della stagione o risultati non disponibili: riprova aprendo il sito tramite server locale.", "warn");
    return;
  }

  const piloti = estraiPiloti(stagione);
  const pilotiById = new Map(piloti.map((p) => [p.id, p]));
  const nomePilota = (id) => String(id || "").replace(/\s*\(Campione\)$/, "");
  const calendario = Array.isArray(stagione.calendario) ? stagione.calendario : [];
  const gareRisultati = risultati && typeof risultati.gare === "object" ? risultati.gare : {};

  function trovaProssimoGp(now) {
    const aperta = calendario.find((g) => statoGara(g, gareRisultati[g.id] || {}, now) === STATO.APERTA);
    if (aperta) return aperta;
    return calendario[calendario.length - 1] || null;
  }

  let selectedRaceId = trovaProssimoGp(Date.now())?.id || "";

  function creaBadgePilota(id, { showTeam = false } = {}) {
    const cleanId = nomePilota(id);
    const info = pilotiById.get(cleanId);
    const wrap = document.createElement("span");
    wrap.className = "pronostico-driver-chip";
    if (info?.team) {
      wrap.title = `${cleanId} · ${info.team}`;
    }

    const dot = document.createElement("span");
    dot.className = "pronostico-team-dot";
    dot.setAttribute("aria-hidden", "true");
    if (info?.colore) {
      dot.style.setProperty("--team-color", info.colore);
    }

    const nameSpan = document.createElement("span");
    nameSpan.textContent = cleanId;
    wrap.append(dot, nameSpan);

    if (showTeam && info?.team) {
      const teamSpan = document.createElement("span");
      teamSpan.className = "pronostico-driver-team";
      teamSpan.textContent = `(${info.team})`;
      wrap.append(teamSpan);
    }

    return wrap;
  }

  function renderTools() {
    if (!toolsEl) return;
    toolsEl.replaceChildren();

    const exportBtn = document.createElement("button");
    exportBtn.type = "button";
    exportBtn.className = "pronostico-btn pronostico-btn-subtle";
    exportBtn.textContent = "Esporta .json";
    exportBtn.addEventListener("click", () => {
      const payload = {
        schema_version: 1,
        stagione: 2026,
        exported_at: new Date().toISOString(),
        pronostici: store.leggi(),
        punteggio: punteggioAttivo
      };
      const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "parco-chiuso-pronostici-2026.json";
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      const count = Object.keys(payload.pronostici).length;
      setStatus(`Esportati ${count} pronostici in parco-chiuso-pronostici-2026.json.`, "ok");
    });

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".json,application/json";
    fileInput.hidden = true;
    fileInput.setAttribute("aria-label", "Importa pronostici da file JSON");

    const importBtn = document.createElement("button");
    importBtn.type = "button";
    importBtn.className = "pronostico-btn pronostico-btn-subtle";
    importBtn.textContent = "Importa .json";
    importBtn.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const { imported, count, nextConfig } = parseImportPayload(text, calendario);
        const merged = { ...store.leggi(), ...imported };
        const resSave = store.scriviTutto(merged);
        pronostici = store.leggi();
        if (nextConfig) {
          const resCfg = configStore.salva(nextConfig);
          punteggioAttivo = resCfg.config;
          renderRegolamento();
        }
        render();
        setStatus(
          resSave.errore || `Importati ${count} pronostici validi da ${file.name}.`,
          resSave.errore ? "warn" : "ok"
        );
      } catch (err) {
        setStatus(err.message || "Errore durante l'importazione del file JSON.", "warn");
      } finally {
        fileInput.value = "";
      }
    });

    toolsEl.append(exportBtn, importBtn, fileInput);
  }

  function renderRegolamento() {
    if (!rulesContentEl) return;
    rulesContentEl.replaceChildren();

    const maxPunti =
      punteggioAttivo.posizioneEsatta * 3 +
      punteggioAttivo.enPleinPodio +
      punteggioAttivo.poleman +
      punteggioAttivo.giroVeloce;

    const note = document.createElement("p");
    note.className = "pronostici-rules-note";
    note.textContent =
      `Massimo per singolo GP con la configurazione attiva: ${maxPunti} punti. ` +
      "I pronostici vengono salvati nel browser, si bloccano automaticamente allo scattare dell'orario di partenza e assegnano punti solo quando i risultati completi sono marcati come verificati.";
    rulesContentEl.append(note);

    const form = document.createElement("form");
    form.className = "pronostici-config-form";

    const grid = document.createElement("div");
    grid.className = "pronostici-config-grid";

    REGOLE_DESCRIZIONE.forEach((regola) => {
      const box = document.createElement("div");
      box.className = "pronostici-config-field";

      const label = document.createElement("label");
      const inputId = `cfg-${regola.chiave}`;
      label.htmlFor = inputId;
      label.textContent = regola.etichetta;

      const input = document.createElement("input");
      input.type = "number";
      input.id = inputId;
      input.name = regola.chiave;
      input.min = "0";
      input.max = "100";
      input.step = "1";
      input.required = true;
      input.value = String(punteggioAttivo[regola.chiave]);

      const desc = document.createElement("small");
      desc.textContent = regola.descrizione;

      box.append(label, input, desc);
      grid.append(box);
    });

    const actions = document.createElement("div");
    actions.className = "pronostici-config-actions";

    const btnSave = document.createElement("button");
    btnSave.type = "submit";
    btnSave.className = "pronostico-btn is-primary";
    btnSave.textContent = "Applica punteggio";

    const btnReset = document.createElement("button");
    btnReset.type = "button";
    btnReset.className = "pronostico-btn";
    btnReset.textContent = "Ripristina default";
    btnReset.addEventListener("click", () => {
      const saved = configStore.salva(DEFAULT_PUNTEGGIO);
      punteggioAttivo = saved.config;
      renderRegolamento();
      render();
      setStatus(
        saved.errore || "Punteggio ripristinato ai valori predefiniti e ricalcolato.",
        saved.errore ? "warn" : "ok"
      );
    });

    actions.append(btnSave, btnReset);
    form.append(grid, actions);

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const nuovo = {};
      REGOLE_DESCRIZIONE.forEach((regola) => {
        const val = Number(form.querySelector(`#cfg-${regola.chiave}`).value);
        nuovo[regola.chiave] = Number.isInteger(val) && val >= 0 && val <= 100 ? val : DEFAULT_PUNTEGGIO[regola.chiave];
      });
      const saved = configStore.salva(nuovo);
      punteggioAttivo = saved.config;
      renderRegolamento();
      render();
      setStatus(
        saved.errore || "Sistema di punteggio aggiornato e applicato alle gare concluse.",
        saved.errore ? "warn" : "ok"
      );
    });

    rulesContentEl.append(form);
  }

  function calcolaStatistiche(now) {
    let aperte = 0;
    let bloccate = 0;
    let concluse = 0;
    let salvati = 0;
    let totalePunti = 0;

    calendario.forEach((gara) => {
      const res = gareRisultati[gara.id] || {};
      const st = statoGara(gara, res, now);
      if (st === STATO.APERTA) aperte += 1;
      else if (st === STATO.BLOCCATA) bloccate += 1;
      else concluse += 1;

      const p = pronostici[gara.id];
      if (p) {
        salvati += 1;
        if (st === STATO.CONCLUSA) {
          const score = calcolaPunti(p, res, punteggioAttivo);
          if (score) totalePunti += score.totale;
        }
      }
    });

    return { aperte, bloccate, concluse, salvati, totalePunti, totaleGare: calendario.length };
  }

  function creaTestoCountdown(gara, state, now) {
    const startMs = Date.parse(gara.data_iso);
    if (state === STATO.APERTA && Number.isFinite(startMs)) {
      return `Via tra ${formatCountdown(startMs - now)}`;
    }
    if (state === STATO.CONCLUSA) {
      return "Risultato verificato";
    }
    return "Partenza superata";
  }

  function renderCompactBar(stats, now) {
    if (!compactBarEl) return;
    compactBarEl.replaceChildren();

    const gara = calendario.find((g) => g.id === selectedRaceId) || trovaProssimoGp(now);
    if (!gara) return;

    const res = gareRisultati[gara.id] || {};
    const state = statoGara(gara, res, now);
    const stateClass = state === STATO.APERTA ? "is-open" : state === STATO.BLOCCATA ? "is-locked" : "is-done";
    const p = pronostici[gara.id];

    const mainCol = document.createElement("div");
    mainCol.className = "pronostici-compact-main";

    const topRow = document.createElement("div");
    topRow.className = "pronostici-compact-top";

    const title = document.createElement("h3");
    title.className = "pronostici-compact-title";
    title.textContent = gara.nome;

    const badge = document.createElement("span");
    badge.className = `pronostico-badge ${stateClass}`;
    badge.textContent = state;

    topRow.append(title, badge);

    const subRow = document.createElement("div");
    subRow.className = "pronostici-compact-sub";

    const dateSpan = document.createElement("span");
    dateSpan.textContent = `${gara.circuito} · ${formatDataItaliana(gara.data_iso)}`;

    const countdownSpan = document.createElement("span");
    countdownSpan.className = `pronostici-countdown-clock ${stateClass === "is-open" ? "is-open" : stateClass === "is-locked" ? "is-locked" : ""}`;
    countdownSpan.dataset.countdownFor = gara.id;
    countdownSpan.textContent = creaTestoCountdown(gara, state, now);

    const scoreSpan = document.createElement("span");
    scoreSpan.className = "pronostici-compact-score";
    const scoreStrong = document.createElement("strong");
    scoreStrong.textContent = `${stats.totalePunti} pt`;
    scoreSpan.append(document.createTextNode("Totale stagione: "), scoreStrong);

    subRow.append(dateSpan, countdownSpan, scoreSpan);
    mainCol.append(topRow, subRow);

    const picksCol = document.createElement("div");
    picksCol.className = "pronostici-compact-picks";
    if (p) {
      const ul = document.createElement("ul");
      ul.className = "pronostici-mini-picks";
      [
        ["1°", p.podio[0]],
        ["2°", p.podio[1]],
        ["3°", p.podio[2]],
        ["Pole", p.poleman],
        ["GV", p.giroVeloce]
      ].forEach(([lbl, driverId]) => {
        const li = document.createElement("li");
        const k = document.createElement("span");
        k.className = "pronostici-mini-label";
        k.textContent = lbl;
        li.append(k, creaBadgePilota(driverId));
        ul.append(li);
      });
      picksCol.append(ul);
    } else {
      const empty = document.createElement("p");
      empty.className = "pronostici-compact-empty";
      empty.textContent = state === STATO.APERTA
        ? "Nessun pronostico salvato per il prossimo GP."
        : "Nessun pronostico registrato per questo GP.";
      picksCol.append(empty);
    }

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "pronostico-btn is-primary pronostici-toggle-btn";
    toggleBtn.setAttribute("aria-expanded", String(isDrawerOpen));
    toggleBtn.setAttribute("aria-controls", "pronostici-drawer");
    toggleBtn.textContent = isDrawerOpen ? "Chiudi" : "Fai pronostico";
    toggleBtn.addEventListener("click", () => {
      isDrawerOpen = !isDrawerOpen;
      syncDrawerState();
      toggleBtn.setAttribute("aria-expanded", String(isDrawerOpen));
      toggleBtn.textContent = isDrawerOpen ? "Chiudi" : "Fai pronostico";
    });

    compactBarEl.append(mainCol, picksCol, toggleBtn);
  }

  function renderCountdownBar(now) {
    if (!countdownBarEl) return;
    countdownBarEl.replaceChildren();

    const gara = calendario.find((g) => g.id === selectedRaceId) || trovaProssimoGp(now);
    if (!gara) return;
    selectedRaceId = gara.id;

    const res = gareRisultati[gara.id] || {};
    const state = statoGara(gara, res, now);
    const stateClass = state === STATO.APERTA ? "is-open" : state === STATO.BLOCCATA ? "is-locked" : "is-done";

    const picker = document.createElement("div");
    picker.className = "pronostici-countdown-picker";

    const label = document.createElement("label");
    label.htmlFor = "pronostici-countdown-select";
    label.textContent = "GP selezionato";

    const select = document.createElement("select");
    select.id = "pronostici-countdown-select";
    calendario.forEach((g) => {
      const st = statoGara(g, gareRisultati[g.id] || {}, now);
      const opt = new Option(`${g.data_label} · ${g.nome} (${st})`, g.id);
      select.add(opt);
    });
    select.value = gara.id;
    select.addEventListener("change", () => {
      selectedRaceId = select.value;
      renderCountdownBar(Date.now());
      renderCompactBar(calcolaStatistiche(Date.now()), Date.now());
    });

    picker.append(label, select);

    const readout = document.createElement("div");
    readout.className = "pronostici-countdown-readout";

    const badge = document.createElement("span");
    badge.className = `pronostico-badge ${stateClass}`;
    badge.textContent = state;

    const clock = document.createElement("span");
    clock.className = `pronostici-countdown-clock ${stateClass === "is-open" ? "is-open" : stateClass === "is-locked" ? "is-locked" : ""}`;
    clock.dataset.countdownFor = gara.id;
    clock.textContent = creaTestoCountdown(gara, state, now);

    const dateNote = document.createElement("span");
    dateNote.className = "pronostico-state-note";
    dateNote.textContent = `${gara.circuito} · ${formatDataItaliana(gara.data_iso)}`;

    readout.append(badge, clock, dateNote);
    countdownBarEl.append(picker, readout);
  }

  function renderSummaryAndFilters(stats) {
    if (summaryEl) {
      summaryEl.replaceChildren();
      const kpis = [
        { label: "Punteggio totale", value: `${stats.totalePunti} pt`, highlight: true },
        { label: "Pronostici salvati", value: `${stats.salvati}/${stats.totaleGare}` },
        { label: "Gare aperte", value: String(stats.aperte) },
        { label: "In attesa verifica", value: String(stats.bloccate) },
        { label: "Gare concluse", value: String(stats.concluse) }
      ];
      kpis.forEach((item) => {
        const div = document.createElement("div");
        div.className = item.highlight ? "pronostici-kpi is-highlight" : "pronostici-kpi";
        const lbl = document.createElement("span");
        lbl.className = "pronostici-kpi-label";
        lbl.textContent = item.label;
        const val = document.createElement("strong");
        val.className = "pronostici-kpi-value";
        val.textContent = item.value;
        div.append(lbl, val);
        summaryEl.append(div);
      });
    }

    if (filtersEl) {
      filtersEl.replaceChildren();
      const tabs = [
        { id: "TUTTE", label: `Tutte (${stats.totaleGare})` },
        { id: STATO.APERTA, label: `Aperte (${stats.aperte})` },
        { id: STATO.BLOCCATA, label: `Bloccate (${stats.bloccate})` },
        { id: STATO.CONCLUSA, label: `Concluse (${stats.concluse})` }
      ];
      tabs.forEach((tab) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `pronostici-filter-btn${filtroAttivo === tab.id ? " is-active" : ""}`;
        btn.textContent = tab.label;
        btn.setAttribute("aria-pressed", String(filtroAttivo === tab.id));
        btn.addEventListener("click", () => {
          filtroAttivo = tab.id;
          render();
        });
        filtersEl.append(btn);
      });
    }
  }

  function creaListaRiepilogo(titolo, righe) {
    const box = document.createElement("div");
    box.className = "pronostico-box";
    const h = document.createElement("p");
    h.className = "pronostico-box-title";
    h.textContent = titolo;
    const ul = document.createElement("ul");
    ul.className = "pronostico-list";
    righe.forEach(([etichetta, valore]) => {
      const li = document.createElement("li");
      const k = document.createElement("span");
      if (etichetta instanceof Node) {
        k.append(etichetta);
      } else {
        k.textContent = etichetta;
      }
      const v = document.createElement("span");
      if (valore instanceof Node) {
        v.append(valore);
      } else {
        v.textContent = valore;
      }
      li.append(k, v);
      ul.append(li);
    });
    box.append(h, ul);
    return box;
  }

  function ordinaGare(items) {
    const peso = { [STATO.APERTA]: 0, [STATO.CONCLUSA]: 1, [STATO.BLOCCATA]: 2 };
    return [...items].sort((a, b) => {
      if (peso[a.state] !== peso[b.state]) return peso[a.state] - peso[b.state];
      if (a.state === STATO.APERTA) return a.startMs - b.startMs;
      return b.startMs - a.startMs;
    });
  }

  function programmaProssimoBlocco(now) {
    if (lockTimerId) {
      window.clearTimeout(lockTimerId);
      lockTimerId = null;
    }
    const prossime = calendario
      .map((gara) => ({ gara, res: gareRisultati[gara.id] || {}, startMs: Date.parse(gara.data_iso) }))
      .filter((item) => statoGara(item.gara, item.res, now) === STATO.APERTA && Number.isFinite(item.startMs))
      .sort((a, b) => a.startMs - b.startMs);

    if (!prossime.length) return;
    const prima = prossime[0];
    const delay = Math.max(250, Math.min(prima.startMs - now + 60, 2147483647));
    lockTimerId = window.setTimeout(() => {
      inModifica.delete(prima.gara.id);
      render();
      setStatus(`Orario di partenza raggiunto per ${prima.gara.nome}: pronostici bloccati automaticamente.`, "warn");
    }, delay);
  }

  function render() {
    const now = Date.now();
    const stats = calcolaStatistiche(now);
    syncDrawerState();
    renderCompactBar(stats, now);
    renderCountdownBar(now);
    renderSummaryAndFilters(stats);

    const arricchite = calendario.map((gara) => {
      const res = gareRisultati[gara.id] || {};
      const state = statoGara(gara, res, now);
      return { gara, res, state, startMs: Date.parse(gara.data_iso) };
    });

    const visibili = ordinaGare(
      filtroAttivo === "TUTTE" ? arricchite : arricchite.filter((item) => item.state === filtroAttivo)
    );

    host.replaceChildren();
    if (!visibili.length) {
      const empty = document.createElement("p");
      empty.className = "pronostici-empty";
      empty.textContent = "Nessun Gran Premio in questa categoria.";
      host.append(empty);
      programmaProssimoBlocco(now);
      return;
    }

    visibili.forEach(({ gara, res, state }) => {
      const p = pronostici[gara.id];
      const stateClass = state === STATO.APERTA ? "is-open" : state === STATO.BLOCCATA ? "is-locked" : "is-done";

      const card = document.createElement("article");
      card.className = `pronostico-card ${stateClass}`;
      card.dataset.raceId = gara.id;
      card.dataset.raceState = state;

      const head = document.createElement("div");
      head.className = "pronostico-card-head";

      const headInfo = document.createElement("div");
      const meta = document.createElement("p");
      meta.className = "pronostico-card-meta";
      meta.textContent = `${gara.circuito} · ${formatDataItaliana(gara.data_iso)}`;
      if (gara.sprint) {
        const sprintPill = document.createElement("span");
        sprintPill.className = "pronostico-sprint-pill";
        sprintPill.textContent = "Sprint";
        meta.append(sprintPill);
      }

      const title = document.createElement("h3");
      title.textContent = gara.nome;
      headInfo.append(meta, title);

      const badge = document.createElement("span");
      badge.className = `pronostico-badge ${stateClass}`;
      badge.textContent = state;

      head.append(headInfo, badge);
      card.append(head);

      const stateNote = document.createElement("p");
      stateNote.className = "pronostico-state-note";
      if (state === STATO.APERTA) {
        const cdSpan = document.createElement("span");
        cdSpan.dataset.countdownFor = gara.id;
        cdSpan.textContent = creaTestoCountdown(gara, state, now);
        stateNote.append(document.createTextNode("Pronostici aperti · "), cdSpan);
      } else if (state === STATO.BLOCCATA) {
        stateNote.textContent = "Orario di partenza superato · In attesa di risultati ufficiali verificati.";
      } else {
        stateNote.textContent = "Risultato ufficiale verificato · Punteggi calcolati.";
      }
      card.append(stateNote);

      if (state === STATO.APERTA) {
        const mostraForm = !p || inModifica.has(gara.id);

        if (p && !mostraForm) {
          const savedBox = creaListaRiepilogo("Il tuo pronostico salvato", [
            ["1° Posto", creaBadgePilota(p.podio[0], { showTeam: true })],
            ["2° Posto", creaBadgePilota(p.podio[1], { showTeam: true })],
            ["3° Posto", creaBadgePilota(p.podio[2], { showTeam: true })],
            ["Poleman", creaBadgePilota(p.poleman, { showTeam: true })],
            ["Giro veloce", creaBadgePilota(p.giroVeloce, { showTeam: true })]
          ]);

          const actions = document.createElement("div");
          actions.className = "pronostico-card-actions";

          const editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "pronostico-btn";
          editBtn.textContent = "Modifica pronostico";
          editBtn.addEventListener("click", () => {
            if (statoGara(gara, res, Date.now()) !== STATO.APERTA) {
              setStatus(`La gara ${gara.nome} è appena iniziata: modifica non consentita.`, "warn");
              render();
              return;
            }
            inModifica.add(gara.id);
            render();
          });

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "pronostico-btn is-danger";
          delBtn.textContent = "Cancella";
          delBtn.addEventListener("click", () => {
            if (statoGara(gara, res, Date.now()) !== STATO.APERTA) {
              setStatus(`La gara ${gara.nome} è bloccata: cancellazione non consentita.`, "warn");
              render();
              return;
            }
            delete pronostici[gara.id];
            inModifica.delete(gara.id);
            const result = store.elimina(gara.id);
            setStatus(
              result.errore || `Pronostico cancellato per ${gara.nome}.`,
              result.errore ? "warn" : "ok"
            );
            render();
          });

          actions.append(editBtn, delBtn);
          savedBox.append(actions);
          card.append(savedBox);
        }

        if (mostraForm) {
          const form = document.createElement("form");
          form.className = "pronostico-form";
          form.noValidate = true;

          const fields = [
            { label: "1° Posto (P1)", key: "podio", idx: 0, full: false },
            { label: "2° Posto (P2)", key: "podio", idx: 1, full: false },
            { label: "3° Posto (P3)", key: "podio", idx: 2, full: false },
            { label: "Poleman", key: "poleman", idx: null, full: false },
            { label: "Giro veloce", key: "giroVeloce", idx: null, full: true }
          ];
          const podiumSelects = [];
          const formError = document.createElement("p");
          formError.className = "pronostico-form-error";
          formError.role = "alert";
          formError.hidden = true;

          fields.forEach((f) => {
            const wrap = document.createElement("div");
            wrap.className = f.full ? "pronostico-field is-full" : "pronostico-field";
            const id = `pick-${gara.id}-${f.idx !== null ? f.idx : f.key}`;

            const label = document.createElement("label");
            label.htmlFor = id;
            label.textContent = f.label;

            const select = document.createElement("select");
            select.id = id;
            select.required = true;
            select.setAttribute("aria-label", `${f.label} - ${gara.nome}`);

            const empty = new Option("Seleziona pilota", "");
            select.add(empty);
            piloti.forEach((pilota) => {
              const labelOption = pilota.team ? `${pilota.nome} (${pilota.team})` : pilota.nome;
              const opt = new Option(labelOption, pilota.id);
              opt.dataset.baseLabel = labelOption;
              select.add(opt);
            });

            const existingVal = f.key === "podio" ? p?.podio?.[f.idx] : p?.[f.key];
            select.value = existingVal || "";
            if (f.key === "podio") podiumSelects.push(select);

            wrap.append(label, select);
            form.append(wrap);
          });

          const syncPodioSelects = () => {
            podiumSelects.forEach((sel, i) => {
              [...sel.options].forEach((opt) => {
                if (!opt.value) return;
                const usedElsewhere = podiumSelects.some((other, j) => j !== i && other.value === opt.value);
                opt.disabled = usedElsewhere;
                const base = opt.dataset.baseLabel || opt.textContent;
                opt.textContent = usedElsewhere ? `${base} — già sul podio` : base;
              });
            });
          };

          podiumSelects.forEach((sel) =>
            sel.addEventListener("change", () => {
              formError.hidden = true;
              syncPodioSelects();
            })
          );
          syncPodioSelects();

          const formActions = document.createElement("div");
          formActions.className = "pronostico-form-actions";

          const saveBtn = document.createElement("button");
          saveBtn.type = "submit";
          saveBtn.className = "pronostico-btn is-primary";
          saveBtn.textContent = p ? "Aggiorna pronostico" : "Salva pronostico";
          formActions.append(saveBtn);

          if (p) {
            const cancelBtn = document.createElement("button");
            cancelBtn.type = "button";
            cancelBtn.className = "pronostico-btn";
            cancelBtn.textContent = "Annulla";
            cancelBtn.addEventListener("click", () => {
              inModifica.delete(gara.id);
              render();
            });
            formActions.append(cancelBtn);
          }

          form.append(formError, formActions);

          form.addEventListener("submit", (e) => {
            e.preventDefault();
            const value = {
              podio: podiumSelects.map((s) => s.value),
              poleman: form.querySelector(`#pick-${gara.id}-poleman`).value,
              giroVeloce: form.querySelector(`#pick-${gara.id}-giroVeloce`).value,
              aggiornatoIl: new Date().toISOString()
            };
            try {
              if (statoGara(gara, res, Date.now()) !== STATO.APERTA) {
                throw new Error("La gara è bloccata (orario di partenza superato): il pronostico non è più modificabile.");
              }
              valida(value);
              pronostici[gara.id] = value;
              inModifica.delete(gara.id);
              selectedRaceId = gara.id;
              const result = store.salva(gara.id, value);
              setStatus(
                result.errore || `Pronostico salvato per ${gara.nome}.`,
                result.errore ? "warn" : "ok"
              );
              render();
            } catch (err) {
              formError.textContent = err.message;
              formError.hidden = false;
              setStatus(err.message, "warn");
              if (statoGara(gara, res, Date.now()) !== STATO.APERTA) {
                render();
              }
            }
          });

          card.append(form);
        }
      } else if (state === STATO.BLOCCATA) {
        if (p) {
          card.append(
            creaListaRiepilogo("Pronostico registrato (bloccato)", [
              ["1° Posto", creaBadgePilota(p.podio[0], { showTeam: true })],
              ["2° Posto", creaBadgePilota(p.podio[1], { showTeam: true })],
              ["3° Posto", creaBadgePilota(p.podio[2], { showTeam: true })],
              ["Poleman", creaBadgePilota(p.poleman, { showTeam: true })],
              ["Giro veloce", creaBadgePilota(p.giroVeloce, { showTeam: true })]
            ])
          );
        } else {
          const noPick = document.createElement("p");
          noPick.className = "pronostico-state-note";
          noPick.textContent = "Nessun pronostico registrato prima della partenza.";
          card.append(noPick);
        }
      } else {
        card.append(
          creaListaRiepilogo("Risultato ufficiale verificato", [
            ["1° Posto", creaBadgePilota(res.podio[0], { showTeam: true })],
            ["2° Posto", creaBadgePilota(res.podio[1], { showTeam: true })],
            ["3° Posto", creaBadgePilota(res.podio[2], { showTeam: true })],
            ["Poleman", creaBadgePilota(res.poleman, { showTeam: true })],
            ["Giro veloce", creaBadgePilota(res.giroVeloce, { showTeam: true })]
          ])
        );

        if (p) {
          const score = calcolaPunti(p, res, punteggioAttivo);
          const lbl1 = document.createElement("span");
          lbl1.className = "pronostico-driver-chip";
          lbl1.append(document.createTextNode("1°: "), creaBadgePilota(p.podio[0]));
          const lbl2 = document.createElement("span");
          lbl2.className = "pronostico-driver-chip";
          lbl2.append(document.createTextNode("2°: "), creaBadgePilota(p.podio[1]));
          const lbl3 = document.createElement("span");
          lbl3.className = "pronostico-driver-chip";
          lbl3.append(document.createTextNode("3°: "), creaBadgePilota(p.podio[2]));
          const lblPole = document.createElement("span");
          lblPole.className = "pronostico-driver-chip";
          lblPole.append(document.createTextNode("Pole: "), creaBadgePilota(p.poleman));
          const lblGv = document.createElement("span");
          lblGv.className = "pronostico-driver-chip";
          lblGv.append(document.createTextNode("GV: "), creaBadgePilota(p.giroVeloce));

          const scoreBox = creaListaRiepilogo("Il tuo punteggio", [
            [lbl1, `+${score.voci[0]} pt`],
            [lbl2, `+${score.voci[1]} pt`],
            [lbl3, `+${score.voci[2]} pt`],
            ["En-plein podio", `+${score.enPlein} pt`],
            [lblPole, `+${score.poleman} pt`],
            [lblGv, `+${score.giroVeloce} pt`]
          ]);
          const totalLine = document.createElement("p");
          totalLine.className = "pronostico-score-total";
          const totalStrong = document.createElement("strong");
          totalStrong.textContent = `${score.totale} pt`;
          totalLine.append(document.createTextNode("Totale GP: "), totalStrong);
          scoreBox.append(totalLine);
          card.append(scoreBox);
        } else {
          const noPick = document.createElement("p");
          noPick.className = "pronostico-state-note";
          noPick.textContent = "Nessun pronostico salvato per questo Gran Premio (0 pt).";
          card.append(noPick);
        }
      }

      host.append(card);
    });

    programmaProssimoBlocco(now);
  }

  function tickCountdowns() {
    const now = Date.now();
    let needsRender = false;

    const cards = host.querySelectorAll('.pronostico-card[data-race-state="Aperta"]');
    cards.forEach((card) => {
      const gara = calendario.find((g) => g.id === card.dataset.raceId);
      if (gara && statoGara(gara, gareRisultati[gara.id] || {}, now) !== STATO.APERTA) {
        inModifica.delete(gara.id);
        needsRender = true;
      }
    });

    if (needsRender) {
      render();
      setStatus("Orario di partenza raggiunto: pronostici bloccati automaticamente.", "warn");
      return;
    }

    document.querySelectorAll("[data-countdown-for]").forEach((el) => {
      const gara = calendario.find((g) => g.id === el.dataset.countdownFor);
      if (!gara) return;
      const st = statoGara(gara, gareRisultati[gara.id] || {}, now);
      el.textContent = creaTestoCountdown(gara, st, now);
    });
  }

  const erroreIniziale = store.errore || configStore.errore;
  if (erroreIniziale) {
    setStatus(erroreIniziale, "warn");
  } else if (store.persistente) {
    setStatus("Archivio locale attivo: i pronostici vengono salvati automaticamente in questo browser.", "ok");
  } else {
    setStatus("Modalità temporanea in memoria: localStorage non disponibile, i dati non resteranno dopo la chiusura.", "warn");
  }

  renderTools();
  renderRegolamento();
  render();
  window.setInterval(tickCountdowns, 1000);
}
