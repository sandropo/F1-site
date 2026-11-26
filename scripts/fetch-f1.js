const { readFile, writeFile } = require("node:fs/promises");
const path = require("node:path");

const DATA_PATH = path.resolve(__dirname, "..", "data", "stagione-2026.json");
const STANDINGS_URL = "https://api.jolpi.ca/ergast/f1/current/driverStandings.json";

const DEFAULT_TEAM_COLORS = {
  mercedes: "#27F4D2",
  "red bull": "#3671C6",
  ferrari: "#E80020",
  mclaren: "#FF8000",
  "aston martin": "#229971",
  alpine: "#0093CC",
  williams: "#64C4FF",
  "racing bulls": "#6692FF",
  rb: "#6692FF",
  haas: "#B6BABD",
  sauber: "#52E252",
  audi: "#F50537",
  cadillac: "#1E3A8A"
};

function formatItalianUpdateDate(date = new Date()) {
  const formatted = new Intl.DateTimeFormat("it-IT", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Rome"
  }).format(date);
  return formatted.replace(/\b([a-zà-ù])/i, (m) => m.toUpperCase()).replace(
    /^(\d{2}\s+)([a-zà-ù])/,
    (_, d, first) => d + first.toUpperCase()
  );
}

function resolveTeamColor(teamName, existingByTeam) {
  const key = String(teamName || "").trim().toLowerCase();
  if (existingByTeam.has(key)) return existingByTeam.get(key);
  for (const [known, color] of Object.entries(DEFAULT_TEAM_COLORS)) {
    if (key.includes(known)) return color;
  }
  return "#CC0000";
}

function formatDriverName(driver) {
  const given = String(driver?.givenName || "").trim();
  const family = String(driver?.familyName || "").trim();
  if (!given) return family;
  const initials = given
    .split(/\s+/)
    .map((part) => `${part.charAt(0)}.`)
    .join(" ");
  return `${initials} ${family}`.trim();
}

async function main() {
  const raw = await readFile(DATA_PATH, "utf8");
  const currentData = JSON.parse(raw);

  const existingColors = new Map();
  const existingStats = new Map();
  if (Array.isArray(currentData.classifica_piloti)) {
    for (const row of currentData.classifica_piloti) {
      if (row.team && row.colore) {
        existingColors.set(String(row.team).trim().toLowerCase(), row.colore);
      }
      if (row.pilota) {
        const surname = String(row.pilota).split(/\s+/).pop()?.toLowerCase();
        if (surname) existingStats.set(surname, row);
      }
    }
  }

  let response;
  try {
    response = await fetch(STANDINGS_URL, {
      headers: {
        "User-Agent": "ParcoChiusoF1Blog/1.0 (https://sandropo.github.io/F1-site/)",
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) {
      console.warn(`Avviso: API Jolpica/Ergast ha risposto HTTP ${response.status}; classifica esistente mantenuta.`);
      process.exit(0);
      return;
    }
  } catch (error) {
    console.warn(`Avviso: API Jolpica/Ergast non raggiungibile (${error.message}); classifica esistente mantenuta.`);
    process.exit(0);
    return;
  }

  const payload = await response.json();
  const standingsList =
    payload?.MRData?.StandingsTable?.StandingsLists?.[0]?.DriverStandings;

  if (!Array.isArray(standingsList) || standingsList.length === 0) {
    throw new Error("Struttura driverStandings vuota o non valida.");
  }

  const updatedStandings = standingsList.slice(0, 10).map((entry) => {
    const driver = entry.Driver || {};
    const constructor = entry.Constructors?.[0] || {};
    const teamName = String(constructor.name || "N/D").replace(/\s+F1\s+Team$/i, "");
    const surnameKey = String(driver.familyName || "").toLowerCase();
    const prev = existingStats.get(surnameKey);

    return {
      pos: Number(entry.position),
      pilota: formatDriverName(driver),
      team: teamName,
      colore: resolveTeamColor(teamName, existingColors),
      punti: Number(entry.points),
      vittorie: Number(entry.wins),
      podi: prev?.podi ?? 0,
      pole: prev?.pole ?? 0
    };
  });

  currentData.ultimo_aggiornamento = formatItalianUpdateDate(new Date());
  currentData.classifica_piloti = updatedStandings;

  await writeFile(DATA_PATH, `${JSON.stringify(currentData, null, 2)}\n`, "utf8");
  console.log(
    `Aggiornato ${DATA_PATH}: ${updatedStandings.length} piloti (${currentData.ultimo_aggiornamento}).`
  );
}

main().catch((err) => {
  console.error("Errore durante l'aggiornamento F1:", err);
  process.exitCode = 1;
});
