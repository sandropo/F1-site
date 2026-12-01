"use strict";

const fs = require("node:fs");
const path = require("node:path");

const file = path.join(__dirname, "..", "data", "risultati-verificati-2026.json");

function validaRisultati(risultati) {
  if (!risultati.gare || typeof risultati.gare !== "object" || Array.isArray(risultati.gare)) {
    throw new Error('Il campo "gare" deve essere un oggetto.');
  }

  for (const [id, gara] of Object.entries(risultati.gare)) {
    if (gara.verificato !== true) continue;

    if (!Array.isArray(gara.podio) || gara.podio.length !== 3 ||
        gara.podio.some((pilota) => typeof pilota !== "string" || !pilota.trim()) ||
        new Set(gara.podio.map((pilota) => pilota.trim().toLocaleLowerCase())).size !== 3) {
      throw new Error(`La gara "${id}" deve avere tre piloti distinti nel podio.`);
    }
    if (typeof gara.poleman !== "string" || !gara.poleman.trim()) {
      throw new Error(`La gara "${id}" deve avere un poleman valorizzato.`);
    }
    if (typeof gara.giroVeloce !== "string" || !gara.giroVeloce.trim()) {
      throw new Error(`La gara "${id}" deve avere un giro veloce valorizzato.`);
    }
  }
}

try {
  const risultati = JSON.parse(fs.readFileSync(file, "utf8"));
  validaRisultati(risultati);
  console.log("Risultati verificati validi.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

module.exports = { validaRisultati };
