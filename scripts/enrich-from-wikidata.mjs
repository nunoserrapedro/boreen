import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_JOURNEYS } from '../src/data/journeys.js';
import { normalizePt } from '../src/engine/matcher.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, '..', 'src', 'data', 'wikidataEnrichments.js');

const ENDPOINT = 'https://query.wikidata.org/sparql';

const QUERIES = [
  {
    key: '009:2',
    label: 'Cantores portugueses a solo (fora do fado)',
    sparql: `
      SELECT ?item ?itemLabel ?sitelinks WHERE {
        ?item wdt:P31 wd:Q5 ;
              wdt:P27 wd:Q45 ;
              wdt:P106 wd:Q177220 ;
              wikibase:sitelinks ?sitelinks .
        ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> .
        FILTER NOT EXISTS { ?item wdt:P136 wd:Q185676 . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en". }
      }
      ORDER BY DESC(?sitelinks)
      LIMIT 450
    `,
  },
  {
    key: '008:5',
    label: 'Escritores e poetas portugueses',
    sparql: `
      SELECT ?item ?itemLabel ?sitelinks WHERE {
        ?item wdt:P31 wd:Q5 ;
              wdt:P27 wd:Q45 ;
              wikibase:sitelinks ?sitelinks .
        { ?item wdt:P106 wd:Q36180 . } UNION { ?item wdt:P106 wd:Q49757 . }
        ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en". }
      }
      ORDER BY DESC(?sitelinks)
      LIMIT 450
    `,
  },
  {
    key: '005:2',
    label: 'Atores e atrizes portugueses',
    sparql: `
      SELECT ?item ?itemLabel ?sitelinks WHERE {
        ?item wdt:P31 wd:Q5 ;
              wdt:P27 wd:Q45 ;
              wdt:P106 wd:Q33999 ;
              wikibase:sitelinks ?sitelinks .
        ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en". }
      }
      ORDER BY DESC(?sitelinks)
      LIMIT 450
    `,
  },
  {
    key: '003:2',
    label: 'Bandas e grupos musicais portugueses',
    sparql: `
      SELECT ?item ?itemLabel ?sitelinks WHERE {
        ?item wdt:P31/wdt:P279* wd:Q215380 ;
              wdt:P495 wd:Q45 ;
              wikibase:sitelinks ?sitelinks .
        ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en". }
      }
      ORDER BY DESC(?sitelinks)
      LIMIT 300
    `,
  },
  {
    key: '006:2',
    label: 'Filmes portugueses',
    sparql: `
      SELECT ?item ?itemLabel ?sitelinks WHERE {
        ?item wdt:P31 wd:Q11424 ;
              wdt:P495 wd:Q45 ;
              wikibase:sitelinks ?sitelinks .
        ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en". }
      }
      ORDER BY DESC(?sitelinks)
      LIMIT 300
    `,
  },
  {
    key: '002:6',
    label: 'Castelos de Portugal',
    sparql: `
      SELECT ?item ?itemLabel ?sitelinks WHERE {
        ?item wdt:P31/wdt:P279* wd:Q23413 ;
              wdt:P17 wd:Q45 ;
              wikibase:sitelinks ?sitelinks .
        ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en". }
      }
      ORDER BY DESC(?sitelinks)
      LIMIT 250
    `,
  },
  {
    key: '001:6',
    label: 'Rios de Portugal',
    sparql: `
      SELECT ?item ?itemLabel ?sitelinks WHERE {
        ?item wdt:P31/wdt:P279* wd:Q4022 ;
              wdt:P17 wd:Q45 ;
              wikibase:sitelinks ?sitelinks .
        ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en". }
      }
      ORDER BY DESC(?sitelinks)
      LIMIT 220
    `,
  },
  {
    key: '006:4',
    label: 'Treinadores portugueses de futebol',
    sparql: `
      SELECT ?item ?itemLabel ?sitelinks WHERE {
        ?item wdt:P31 wd:Q5 ;
              wdt:P27 wd:Q45 ;
              wdt:P106 wd:Q628099 ;
              wikibase:sitelinks ?sitelinks .
        ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en". }
      }
      ORDER BY DESC(?sitelinks)
      LIMIT 250
    `,
  },
  {
    key: '015:4',
    label: 'Antigos futebolistas portugueses retirados',
    sparql: `
      SELECT ?item ?itemLabel ?sitelinks WHERE {
        ?item wdt:P31 wd:Q5 ;
              wdt:P27 wd:Q45 ;
              wdt:P106 wd:Q937857 ;
              wdt:P569 ?dob ;
              wikibase:sitelinks ?sitelinks .
        FILTER(YEAR(?dob) <= 1983)
        ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en". }
      }
      ORDER BY DESC(?sitelinks)
      LIMIT 350
    `,
  },
  {
    key: '002:1',
    label: 'Praias de Portugal',
    sparql: `
      SELECT ?item ?itemLabel ?sitelinks WHERE {
        ?item wdt:P31/wdt:P279* wd:Q40080 ;
              wdt:P17 wd:Q45 ;
              wikibase:sitelinks ?sitelinks .
        ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> .
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en". }
      }
      ORDER BY DESC(?sitelinks)
      LIMIT 250
    `,
  },
];

function kmFromSitelinks(sitelinks) {
  const n = Number(sitelinks) || 0;
  if (n >= 28) return 40;
  if (n >= 12) return 55;
  if (n >= 5) return 75;
  return 100;
}

function cleanLabel(raw) {
  if (!raw || /^Q\d+$/.test(raw)) return '';
  const cleaned = String(raw).replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length < 3 || cleaned.length > 52) return '';
  if (/^(lista de|categoria:|anexo:|predefinição:)/i.test(cleaned)) return '';
  return cleaned;
}

async function queryWikidata(sparql) {
  const url = `${ENDPOINT}?query=${encodeURIComponent(sparql)}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/sparql-results+json',
      'User-Agent': 'VoltinhaPT-DataAudit/1.0 (https://voltinha.pt)',
    },
  });
  if (!res.ok) throw new Error(`Wikidata HTTP ${res.status}`);
  const data = await res.json();
  return data?.results?.bindings || [];
}

async function main() {
  const journeyById = new Map(SEED_JOURNEYS.map((j) => [j.id, j]));
  const result = {};
  let grandTotalAdded = 0;

  for (const cfg of QUERIES) {
    const [jid, idxStr] = cfg.key.split(':');
    const q = journeyById.get(jid)?.questions?.[Number(idxStr)];
    if (!q) {
      console.warn(`Skipping ${cfg.key}: question not found`);
      continue;
    }

    const existingNorms = new Set();
    for (const a of q.answers || []) {
      existingNorms.add(normalizePt(a.name));
      for (const al of a.aliases || []) existingNorms.add(normalizePt(al));
    }
    for (const nm of q.nearMisses || []) {
      existingNorms.add(normalizePt(nm.text));
      for (const al of nm.aliases || []) existingNorms.add(normalizePt(al));
    }

    process.stdout.write(`Querying Wikidata for ${cfg.key} (${cfg.label})... `);
    try {
      const rows = await queryWikidata(cfg.sparql);
      const added = [];
      for (const row of rows) {
        const name = cleanLabel(row.itemLabel?.value);
        if (!name) continue;
        const norm = normalizePt(name);
        if (!norm || existingNorms.has(norm)) continue;
        existingNorms.add(norm);
        added.push({ name, km: kmFromSitelinks(row.sitelinks?.value) });
      }
      result[cfg.key] = added;
      grandTotalAdded += added.length;
      console.log(`+${added.length} new entries (raw ${rows.length})`);
    } catch (err) {
      console.error(`FAILED (${err.message})`);
      result[cfg.key] = [];
    }

    // Polite pause between Wikidata SPARQL queries
    await new Promise((r) => setTimeout(r, 900));
  }

  const fileContent = `/**
 * Auto-enriched Portuguese trivia answer universe sourced from Wikidata / Wikipédia PT.
 * Generated by scripts/enrich-from-wikidata.mjs — 100% Portuguese-Wikipedia-backed,
 * deduplicated against curated answers & nearMiss traps, with sitelink-based rarity tiers.
 */
export const WIKIDATA_ENRICHMENTS = ${JSON.stringify(result, null, 2)};
`;
  fs.writeFileSync(OUT_FILE, fileContent, 'utf8');
  console.log(`\nWrote ${OUT_FILE} (+${grandTotalAdded} total new curated Wikidata entries!)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
