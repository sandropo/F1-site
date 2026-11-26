"use strict";

const { rename, unlink, writeFile } = require("node:fs/promises");
const path = require("node:path");

const OUTPUT_PATH = path.resolve(__dirname, "..", "data", "notizie.json");
const RSS_FEEDS = [
  { url: "https://www.motorsport.com/rss/f1/news/", fonte: "Motorsport.com" },
  { url: "https://www.autosport.com/rss/f1/news/", fonte: "Autosport" }
];
const VALID_CATEGORIES = new Set(["NOTIZIE", "TECNICA", "STORIA"]);
const VALID_THEMES = new Set(["ferrari", "mercedes", "redbull", "mclaren", "generale"]);
const MONTHS_IT = [
  "GENNAIO", "FEBBRAIO", "MARZO", "APRILE", "MAGGIO", "GIUGNO",
  "LUGLIO", "AGOSTO", "SETTEMBRE", "OTTOBRE", "NOVEMBRE", "DICEMBRE"
];

const SYSTEM_PROMPT = `Sei il caporedattore di Parco Chiuso, blog indipendente di Formula 1 in lingua italiana.
Seleziona esattamente 6 notizie distinte, reali e documentate esclusivamente dai titoli, dalle descrizioni, dalle date e dagli URL forniti dai feed RSS. Dai priorità a fatti sportivi, decisioni ufficiali e analisi tecniche; scarta gossip, voci non confermate, clickbait, opinioni e link non pertinenti.
Rielabora con parole originali, senza copiare frasi o inventare dichiarazioni, numeri, date, cause o dettagli non presenti nei dati RSS. Se le informazioni sono limitate, resta sul fatto verificabile e non colmare i vuoti con supposizioni.
Restituisci SOLO JSON valido, senza markdown, con questa struttura:
{
  "articoli": [
    {
      "categoria": "NOTIZIE oppure TECNICA oppure STORIA",
      "data": "GG MESE AAAA",
      "titolo": "titolo giornalistico in italiano, massimo 75 caratteri",
      "riassunto": "anteprima in italiano, massimo 150 caratteri",
      "paragrafi": ["paragrafo 1", "paragrafo 2", "paragrafo 3"],
      "tempo_lettura": "3 MIN DI LETTURA",
      "tema": "ferrari oppure mercedes oppure redbull oppure mclaren oppure generale",
      "fonte_url": "copiato ESATTAMENTE da uno degli URL forniti"
    }
  ]
}
Ogni notizia deve avere 3 o 4 paragrafi in italiano, con contesto sufficiente per spiegare che cosa è successo, i dettagli confermati e la rilevanza sportiva o tecnica. Non produrre più o meno di 6 articoli. Non inventare né modificare gli URL.`;

function decodeXmlEntities(text) {
  return String(text || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, value) => String.fromCodePoint(parseInt(value, 16)))
    .replace(/&#(\d+);/g, (_, value) => String.fromCodePoint(Number(value)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block, tagName) {
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1]) : "";
}

function canonicalizeHttpsUrl(value) {
  let url;
  try {
    url = new URL(String(value || "").trim());
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || !url.hostname) {
    return null;
  }

  url.hash = "";
  url.search = "";
  return url.href;
}

function formatItalianDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const day = new Intl.DateTimeFormat("it-IT", {
    day: "2-digit",
    timeZone: "Europe/Rome"
  }).format(date);
  const month = Number(new Intl.DateTimeFormat("it-IT", {
    month: "numeric",
    timeZone: "Europe/Rome"
  }).format(date));
  const year = new Intl.DateTimeFormat("it-IT", {
    year: "numeric",
    timeZone: "Europe/Rome"
  }).format(date);

  return `${day} ${MONTHS_IT[month - 1]} ${year}`;
}

function parseRssItems(xmlText, fonte) {
  const items = [];
  const itemMatches = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [];

  for (const block of itemMatches) {
    const titolo = extractTag(block, "title");
    const descrizione = extractTag(block, "description").slice(0, 900);
    const link = canonicalizeHttpsUrl(extractTag(block, "link"));
    const data = formatItalianDate(extractTag(block, "pubDate"));

    if (titolo && descrizione && link && data) {
      items.push({ titolo, descrizione, link, data, fonte });
    }
  }

  return items;
}

async function fetchRssFeed(feed) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(feed.url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "ParcoChiusoBot/1.0 (+https://github.com/)",
        Accept: "application/rss+xml, application/xml, text/xml"
      }
    });

    if (!response.ok) {
      throw new Error(`Feed ${feed.url} HTTP ${response.status}`);
    }

    return parseRssItems(await response.text(), feed.fonte);
  } finally {
    clearTimeout(timeout);
  }
}

function validateEditorialPayload(payload, candidates) {
  if (!payload || !Array.isArray(payload.articoli) || payload.articoli.length !== 6) {
    throw new Error("Gemini deve restituire esattamente 6 articoli.");
  }

  const candidatesByUrl = new Map(candidates.map((item) => [item.link, item]));
  const usedUrls = new Set();

  return payload.articoli.map((item, index) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Articolo ${index + 1} non valido.`);
    }

    const sourceUrl = canonicalizeHttpsUrl(item.fonte_url);
    const source = sourceUrl && candidatesByUrl.get(sourceUrl);
    if (!source || usedUrls.has(sourceUrl)) {
      throw new Error(`URL fonte assente dai feed, non HTTPS o duplicato nell'articolo ${index + 1}.`);
    }
    usedUrls.add(sourceUrl);

    const title = typeof item.titolo === "string" ? item.titolo.trim() : "";
    const summary = typeof item.riassunto === "string" ? item.riassunto.trim() : "";
    const paragraphs = item.paragrafi;
    const category = typeof item.categoria === "string" ? item.categoria.trim().toUpperCase() : "";
    const theme = typeof item.tema === "string" ? item.tema.trim().toLowerCase() : "";
    const readingTime = typeof item.tempo_lettura === "string"
      ? item.tempo_lettura.trim().toUpperCase()
      : "";

    if (!VALID_CATEGORIES.has(category)) {
      throw new Error(`Categoria non valida nell'articolo ${index + 1}.`);
    }
    if (!title || title.length > 75) {
      throw new Error(`Titolo vuoto o oltre 75 caratteri nell'articolo ${index + 1}.`);
    }
    if (!summary || summary.length > 150) {
      throw new Error(`Riassunto vuoto o oltre 150 caratteri nell'articolo ${index + 1}.`);
    }
    if (
      !Array.isArray(paragraphs) ||
      paragraphs.length < 3 ||
      paragraphs.length > 4 ||
      paragraphs.some((paragraph) => typeof paragraph !== "string" || !paragraph.trim())
    ) {
      throw new Error(`L'articolo ${index + 1} deve avere 3 o 4 paragrafi non vuoti.`);
    }
    if (!VALID_THEMES.has(theme)) {
      throw new Error(`Tema non valido nell'articolo ${index + 1}.`);
    }
    if (!/^\d{1,2} MIN DI LETTURA$/.test(readingTime)) {
      throw new Error(`Tempo di lettura non valido nell'articolo ${index + 1}.`);
    }

    return {
      id: String(index + 1),
      categoria: category,
      data: source.data,
      titolo: title,
      riassunto: summary,
      paragrafi: paragraphs.map((paragraph) => paragraph.trim()),
      tempo_lettura: readingTime,
      tema: theme,
      fonte_nome: source.fonte,
      fonte_url: source.link
    };
  });
}

async function saveNews(data) {
  const tempPath = `${OUTPUT_PATH}.${process.pid}.tmp`;
  try {
    await writeFile(tempPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    await rename(tempPath, OUTPUT_PATH);
  } catch (error) {
    try {
      await unlink(tempPath);
    } catch (cleanupError) {
      if (cleanupError.code !== "ENOENT") {
        throw cleanupError;
      }
    }
    throw error;
  }
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Variabile d'ambiente GEMINI_API_KEY non impostata.");
  }

  const feedResults = await Promise.allSettled(RSS_FEEDS.map(fetchRssFeed));
  const candidates = [];
  const seenLinks = new Set();

  for (const result of feedResults) {
    if (result.status === "rejected") {
      console.warn("Avviso feed RSS:", result.reason.message || result.reason);
      continue;
    }

    for (const item of result.value) {
      if (!seenLinks.has(item.link)) {
        seenLinks.add(item.link);
        candidates.push(item);
      }
    }
  }

  const latestCandidates = candidates.slice(0, 30);
  if (latestCandidates.length < 6) {
    throw new Error(`Servono almeno 6 articoli RSS verificabili; trovati ${latestCandidates.length}.`);
  }

  const candidateUrls = new Set(latestCandidates.map((item) => item.link));
  const promptBody = latestCandidates
    .map(
      (item, index) =>
        `${index + 1}. TESTATA: ${item.fonte}\nTITOLO: ${item.titolo}\nDESCRIZIONE RSS: ${item.descrizione}\nDATA: ${item.data}\nURL HTTPS: ${item.link}`
    )
    .join("\n\n");
  const userPrompt = `Scegli 6 notizie differenti tra queste ${latestCandidates.length} voci RSS. Usa soltanto gli URL qui presenti:\n\n${promptBody}`;

  const geminiController = new AbortController();
  const geminiTimeout = setTimeout(() => geminiController.abort(), 60000);
  let geminiResponse;
  try {
    geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        signal: geminiController.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.25,
            maxOutputTokens: 8192
          }
        })
      }
    );
  } finally {
    clearTimeout(geminiTimeout);
  }

  if (!geminiResponse.ok) {
    throw new Error(`Errore API Gemini HTTP ${geminiResponse.status}.`);
  }

  const geminiJson = await geminiResponse.json();
  const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Risposta Gemini vuota.");
  }

  const parsed = JSON.parse(rawText.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim());
  const articles = validateEditorialPayload(parsed, latestCandidates);
  for (const article of articles) {
    if (!candidateUrls.has(article.fonte_url)) {
      throw new Error(`La fonte di ${article.id} non appartiene ai feed interrogati.`);
    }
  }

  const output = {
    ultimo_aggiornamento: formatItalianDate(new Date()),
    articoli: articles
  };
  await saveNews(output);
  console.log(`Aggiornate ${articles.length} notizie in ${OUTPUT_PATH} (${output.ultimo_aggiornamento}).`);
}

main().catch((error) => {
  console.error("Aggiornamento notizie fallito (data/notizie.json preservato):", error.message || error);
  process.exitCode = 1;
});
