const { writeFile } = require("node:fs/promises");
const path = require("node:path");

const OUTPUT_PATH = path.resolve(__dirname, "..", "data", "notizie.json");
const RSS_FEEDS = [
  "https://www.motorsport.com/rss/f1/news/",
  "https://www.autosport.com/rss/f1/news/"
];

const SYSTEM_PROMPT = `Sei il caporedattore del blog italiano 'Parco Chiuso'. Analizza le notizie F1 ricevute, scarta gossip e clickbait, e seleziona le 4 notizie più importanti. Restituisci SOLO un oggetto JSON valido con questa struttura esatta:
{
  "data_aggiornamento": "GG MESE AAAA",
  "hero": { "kicker": "ANALISI · FORMULA 1", "titolo": "max 75 caratteri in italiano", "riassunto": "riassunto giornalistico in italiano di 220-260 caratteri", "tempo_lettura": "4 MIN DI LETTURA", "tema": "ferrari|mercedes|redbull|mclaren|generale", "fonte_url": "link" },
  "piu_letti": [ { "titolo": "titolo breve in italiano", "fonte_url": "link" } ],
  "dal_paddock": [ { "categoria": "NOTIZIE|TECNICA|STORIA", "data": "GG MESE AAAA", "titolo": "max 65 caratteri", "riassunto": "max 150 caratteri", "tema": "ferrari|mercedes|redbull|mclaren|generale", "fonte_url": "link" } ]
}`;

const VALID_THEMES = new Set(["ferrari", "mercedes", "redbull", "mclaren", "generale"]);

function decodeXmlEntities(text) {
  return String(text || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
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

function parseRssItems(xmlText) {
  const items = [];
  const itemMatches = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const block of itemMatches) {
    const title = extractTag(block, "title");
    const description = extractTag(block, "description");
    const link = extractTag(block, "link");
    const pubDate = extractTag(block, "pubDate");
    if (title && link) {
      items.push({ title, description, link, pubDate });
    }
  }
  return items;
}

async function fetchRssFeed(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "ParcoChiusoBot/1.0 (+https://github.com/)",
        Accept: "application/rss+xml, application/xml, text/xml"
      }
    });
    if (!res.ok) {
      throw new Error(`Feed ${url} HTTP ${res.status}`);
    }
    const xml = await res.text();
    return parseRssItems(xml);
  } finally {
    clearTimeout(timeout);
  }
}

function validateEditorialPayload(data) {
  if (!data || typeof data !== "object") {
    throw new Error("Risposta Gemini non è un oggetto JSON.");
  }
  if (!data.hero || typeof data.hero.titolo !== "string" || typeof data.hero.riassunto !== "string") {
    throw new Error("Campo 'hero' incompleto.");
  }
  if (!Array.isArray(data.piu_letti) || data.piu_letti.length === 0) {
    throw new Error("Campo 'piu_letti' mancante o vuoto.");
  }
  if (!Array.isArray(data.dal_paddock) || data.dal_paddock.length === 0) {
    throw new Error("Campo 'dal_paddock' mancante o vuoto.");
  }

  if (!VALID_THEMES.has(data.hero.tema)) {
    data.hero.tema = "generale";
  }
  data.piu_letti = data.piu_letti.slice(0, 3);
  data.dal_paddock = data.dal_paddock.slice(0, 3).map((item) => ({
    ...item,
    tema: VALID_THEMES.has(item.tema) ? item.tema : "generale"
  }));
  return data;
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Variabile d'ambiente GEMINI_API_KEY non impostata.");
  }

  const results = await Promise.allSettled(RSS_FEEDS.map(fetchRssFeed));
  const combined = [];
  const seenLinks = new Set();

  for (const result of results) {
    if (result.status === "fulfilled") {
      for (const item of result.value) {
        if (!seenLinks.has(item.link)) {
          seenLinks.add(item.link);
          combined.push(item);
        }
      }
    } else {
      console.warn("Avviso feed RSS:", result.reason?.message || result.reason);
    }
  }

  const latest20 = combined.slice(0, 20);
  if (latest20.length === 0) {
    throw new Error("Nessun articolo scaricato dai feed RSS.");
  }

  const promptBody = latest20
    .map(
      (item, idx) =>
        `${idx + 1}. TITOLO: ${item.title}\nDESCRIZIONE: ${item.description}\nLINK: ${item.link}\nDATA: ${item.pubDate}`
    )
    .join("\n\n");

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const geminiRes = await fetch(geminiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Ecco gli ultimi ${latest20.length} articoli F1 dai feed RSS:\n\n${promptBody}`
            }
          ]
        }
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.3
      }
    })
  });

  if (!geminiRes.ok) {
    const errText = await geminiRes.text();
    throw new Error(`Errore API Gemini HTTP ${geminiRes.status}: ${errText.slice(0, 300)}`);
  }

  const geminiJson = await geminiRes.json();
  const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Risposta Gemini vuota.");
  }

  const cleanedText = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
  const parsed = JSON.parse(cleanedText);
  const validated = validateEditorialPayload(parsed);

  await writeFile(OUTPUT_PATH, `${JSON.stringify(validated, null, 2)}\n`, "utf8");
  console.log(`Aggiornato ${OUTPUT_PATH} (${validated.data_aggiornamento}).`);
}

main().catch((err) => {
  console.error("Aggiornamento notizie fallito (data/notizie.json preservato):", err.message || err);
  process.exitCode = 1;
});
