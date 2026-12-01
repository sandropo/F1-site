"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DATA_DIR = path.join(__dirname, "..", "data");
const RESULTS_FILE = path.join(DATA_DIR, "risultati-verificati-2026.json");
const SEASON_FILE = path.join(DATA_DIR, "stagione-2026.json");
const API_BASE = "https://api.jolpi.ca/ergast/f1/current/last";

async function leggiJson(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "ParcoChiusoF1Blog/1.0 (https://sandropo.github.io/F1-site/)",
      Accept: "application/json"
    },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error(`API Jolpica: risposta HTTP ${response.status}`);
  return response.json();
}

function estraiGara(payload, campo) {
  const gare = payload?.MRData?.RaceTable?.Races;
  const gara = Array.isArray(gare) ? gare[0] : null;
  if (!gara || !gara.date || !Array.isArray(gara[campo])) return null;
  return gara;
}

function nomePilota(driver, standings) {
  if (!driver?.familyName) return null;
  const cognome = driver.familyName.trim().toLocaleLowerCase();
  const corrispondenze = standings.filter((row) =>
    row.pilota?.trim().toLocaleLowerCase().split(/\s+/).at(-1) === cognome
  );
  if (corrispondenze.length === 1) return corrispondenze[0].pilota;
  if (!driver.givenName?.trim()) return null;
  const iniziali = driver.givenName.trim().split(/\s+/).map((nome) => `${nome[0]}.`).join(" ");
  return `${iniziali} ${driver.familyName.trim()}`;
}

function creaRisultato(garaRisultati, garaQualifiche, garaVelocita, stagione) {
  if (garaRisultati.date !== garaQualifiche.date || garaRisultati.date !== garaVelocita.date ||
      garaRisultati.raceName !== garaQualifiche.raceName || garaRisultati.raceName !== garaVelocita.raceName) {
    return null;
  }

  const evento = stagione.calendario.find((gara) => gara.data_iso.slice(0, 10) === garaRisultati.date);
  if (!evento) return null;

  const podioRisultati = garaRisultati.Results
    .filter((risultato) => ["1", "2", "3"].includes(risultato.position))
    .sort((a, b) => Number(a.position) - Number(b.position));
  const pole = garaQualifiche.QualifyingResults.find((risultato) => risultato.position === "1");
  const giro = garaVelocita.Results.find((risultato) => risultato.FastestLap?.rank === "1");
  if (podioRisultati.length !== 3 || new Set(podioRisultati.map((r) => r.Driver?.driverId)).size !== 3 || !pole || !giro) {
    return null;
  }

  const traduci = (risultato) => nomePilota(risultato.Driver, stagione.classifica_piloti);
  const podio = podioRisultati.map(traduci);
  const poleman = traduci(pole);
  const giroVeloce = traduci(giro);
  if (podio.some((pilota) => !pilota) || !poleman || !giroVeloce) return null;

  return {
    id: evento.id,
    risultato: {
      gp_id: evento.id,
      gp_nome: evento.nome,
      podio,
      poleman,
      giroVeloce,
      verificato: true
    }
  };
}

async function aggiorna() {
  const [risultatiApi, qualificheApi, velocitaApi] = await Promise.all([
    leggiJson(`${API_BASE}/results.json`),
    leggiJson(`${API_BASE}/qualifying.json`),
    leggiJson(`${API_BASE}/fastest/1/results.json`)
  ]);
  const garaRisultati = estraiGara(risultatiApi, "Results");
  const garaQualifiche = estraiGara(qualificheApi, "QualifyingResults");
  const garaVelocita = estraiGara(velocitaApi, "Results");
  if (!garaRisultati || !garaQualifiche || !garaVelocita) {
    console.log("Dati ufficiali incompleti: nessun aggiornamento effettuato.");
    return;
  }

  const stagione = JSON.parse(fs.readFileSync(SEASON_FILE, "utf8"));
  const completo = creaRisultato(garaRisultati, garaQualifiche, garaVelocita, stagione);
  if (!completo) {
    console.log("Risultati non completi o non associabili al calendario 2026: nessun aggiornamento effettuato.");
    return;
  }

  const archivio = JSON.parse(fs.readFileSync(RESULTS_FILE, "utf8"));
  archivio.gare ??= {};
  archivio.gare[completo.id] = completo.risultato;
  fs.writeFileSync(RESULTS_FILE, `${JSON.stringify(archivio, null, 2)}\n`);
  console.log(`Aggiornato il risultato ufficiale per ${completo.risultato.gp_nome}.`);
}

if (require.main === module) {
  aggiorna().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { creaRisultato, estraiGara, nomePilota };
