"use strict";

// Regolamento modificabile: posizione esatta, presenza sul podio in altra posizione,
// en-plein esatto, poleman e giro veloce. Modificare qui per cambiare i valori.
const PUNTEGGIO = Object.freeze({ posizioneEsatta: 5, podioPosizioneDiversa: 2, enPleinPodio: 3, poleman: 3, giroVeloce: 2 });
const STORAGE_KEY = "parco-chiuso-pronostici-2026-v1";
const STATO = { APERTA: "Aperta", BLOCCATA: "Bloccata", CONCLUSA: "Conclusa" };

function valida(pronostico) {
  const podio = pronostico?.podio;
  if (!Array.isArray(podio) || podio.length !== 3 || podio.some((x) => !x)) throw new Error("Seleziona i tre gradini del podio.");
  if (new Set(podio).size !== 3) throw new Error("Ogni pilota può comparire una sola volta sul podio.");
  if (!pronostico.poleman || !pronostico.giroVeloce) throw new Error("Seleziona poleman e giro veloce.");
}
function statoGara(gara, risultato, now = Date.now()) {
  if (risultato?.verificato === true && Array.isArray(risultato.podio) && risultato.podio.length === 3 && risultato.poleman && risultato.giroVeloce) return STATO.CONCLUSA;
  return now >= Date.parse(gara.data_iso) ? STATO.BLOCCATA : STATO.APERTA;
}
function calcolaPunti(p, r) {
  if (!p || r?.verificato !== true || !Array.isArray(r.podio) || r.podio.length !== 3 || !r.poleman || !r.giroVeloce) return null;
  const voci = p.podio.map((pilota, i) => pilota === r.podio[i] ? PUNTEGGIO.posizioneEsatta : r.podio.includes(pilota) ? PUNTEGGIO.podioPosizioneDiversa : 0);
  const enPlein = p.podio.every((x, i) => x === r.podio[i]) ? PUNTEGGIO.enPleinPodio : 0;
  const poleman = p.poleman === r.poleman ? PUNTEGGIO.poleman : 0;
  const giroVeloce = p.giroVeloce === r.giroVeloce ? PUNTEGGIO.giroVeloce : 0;
  return { voci, enPlein, poleman, giroVeloce, totale: voci.reduce((a, b) => a + b, 0) + enPlein + poleman + giroVeloce };
}
function creaStore(storage) {
  let memoria = {};
  let persistente = !!storage;
  let errore = "";
  function carica() {
    if (!persistente) return memoria;
    try { const raw = storage.getItem(STORAGE_KEY); memoria = raw ? JSON.parse(raw) : {}; if (!memoria || Array.isArray(memoria) || typeof memoria !== "object") throw new Error("Formato archivio non valido"); }
    catch (e) { errore = `Archivio locale non leggibile (${e.name || "JSON corrotto"}); uso temporaneo in memoria.`; memoria = {}; persistente = false; }
    return memoria;
  }
  function salva(id, valore) {
    const next = { ...memoria, [id]: valore };
    if (persistente) try { storage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch (e) { persistente = false; errore = `Salvataggio locale non disponibile (${e.name}); dati conservati solo fino alla chiusura della pagina.`; }
    memoria = next; return { persistente, errore };
  }
  function elimina(id) { const next = { ...memoria }; delete next[id]; if (persistente) try { storage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch (e) { persistente = false; errore = `Archivio non scrivibile (${e.name}); cancellazione solo in memoria.`; } memoria = next; return { persistente, errore }; }
  return { carica, salva, elimina, leggi: () => memoria, get errore() { return errore; }, get persistente() { return persistente; } };
}
if (typeof module !== "undefined") module.exports = { PUNTEGGIO, STATO, valida, statoGara, calcolaPunti, creaStore };

if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", inizializza);
async function inizializza() {
  const host = document.getElementById("pronostici-gp"); if (!host) return;
  const status = document.getElementById("pronostici-status");
  const store = creaStore(window.localStorage); const pronostici = store.carica();
  let stagione, risultati;
  try { [stagione, risultati] = await Promise.all([fetch("data/stagione-2026.json").then(r => r.json()), fetch("data/risultati-verificati-2026.json").then(r => r.json())]); }
  catch { status.textContent = "Dati della stagione non disponibili: riprova più tardi."; return; }
  const piloti = [...new Set(stagione.classifica_piloti.map(x => x.pilota))];
  const nome = (x) => x.replace(/\s*\(Campione\)$/, "");
  function render() {
    host.replaceChildren();
    stagione.calendario.forEach(gara => {
      const res = risultati.gare[gara.id] || {}; const state = statoGara(gara, res); const p = pronostici[gara.id];
      const card = document.createElement("article"); card.className = "pronostico-card";
      const title = document.createElement("h3"); title.textContent = gara.nome; card.append(title);
      const badge = document.createElement("p"); badge.className = "pronostico-state"; badge.textContent = `${state} · ${new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" }).format(new Date(gara.data_iso))}`; card.append(badge);
      if (p) { const summary = document.createElement("p"); summary.textContent = `Podio: ${p.podio.map(nome).join(" · ")} | Pole: ${nome(p.poleman)} | Giro veloce: ${nome(p.giroVeloce)}`; card.append(summary); }
      if (state === STATO.CONCLUSA && p) { const score = calcolaPunti(p, res); const detail = document.createElement("p"); detail.textContent = `Punti: ${score.voci.join(" + ")} podio, ${score.enPlein} en-plein, ${score.poleman} pole, ${score.giroVeloce} giro veloce = ${score.totale}`; card.append(detail); }
      if (state === STATO.APERTA) {
        const form = document.createElement("form"); form.className = "pronostico-form";
        const fields = [["P1", "podio", 0], ["P2", "podio", 1], ["P3", "podio", 2], ["Poleman", "poleman"], ["Giro veloce", "giroVeloce"]]; const selects = [];
        fields.forEach(([labelText, key, idx]) => { const id = `pick-${gara.id}-${idx ?? key}`; const label = document.createElement("label"); label.htmlFor = id; label.textContent = labelText; const select = document.createElement("select"); select.id = id; select.required = true; select.setAttribute("aria-label", labelText); const empty = new Option("Seleziona pilota", ""); select.add(empty); piloti.forEach(raw => { const option = new Option(nome(raw), raw); select.add(option); }); const value = key === "podio" ? p?.podio[idx] : p?.[key]; select.value = value || ""; if (key === "podio") selects.push(select); form.append(label, select); });
        const sync = () => selects.forEach((sel, i) => [...sel.options].forEach(o => { o.disabled = !!o.value && selects.some((other, j) => j !== i && other.value === o.value); })); selects.forEach(s => s.addEventListener("change", sync)); sync();
        const save = document.createElement("button"); save.type = "submit"; save.textContent = p ? "Aggiorna pronostico" : "Salva pronostico"; form.append(save);
        if (p) { const del = document.createElement("button"); del.type = "button"; del.textContent = "Cancella"; del.addEventListener("click", () => { delete pronostici[gara.id]; store.elimina(gara.id); status.textContent = store.errore || "Pronostico cancellato."; render(); }); form.append(del); }
        form.addEventListener("submit", e => { e.preventDefault(); const value = { podio: selects.map(s => s.value), poleman: form.querySelector(`#pick-${gara.id}-poleman`).value, giroVeloce: form.querySelector(`#pick-${gara.id}-giroVeloce`).value }; try { valida(value); if (statoGara(gara, res) !== STATO.APERTA) throw new Error("La gara è bloccata: il pronostico non è modificabile."); pronostici[gara.id] = value; store.salva(gara.id, value); status.textContent = store.errore || "Pronostico salvato."; render(); } catch (err) { status.textContent = err.message; } }); card.append(form);
      }
      host.append(card);
    });
  }
  status.textContent = store.errore || (store.persistente ? "Pronostici salvati in questo browser." : "Archivio in memoria: i pronostici non sopravvivranno alla chiusura della pagina.");
  render(); setInterval(render, 15000);
}
