#!/usr/bin/env node
/**
 * Calibrates answer rarity (10/25/40/55/75/100 km) for upcoming Voltinha journeys (#010–#015)
 * using real 60-day Portuguese Wikipedia (pt.wikipedia.org) pageviews via the MediaWiki API.
 *
 * Usage: node scripts/calibrateWikiRarity.mjs
 * Output: src/data/wikiCalibration.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_JOURNEYS } from '../src/data/journeys.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, '..', 'src', 'data', 'wikiCalibration.json');

const USER_AGENT = 'VoltinhaGame/1.0 (https://voltinha.pt; contact@voltinha.pt)';
const BATCH_SIZE = 20;
const KM_TIERS = [10, 25, 40, 55, 75, 100];

function blendKmTier(curatedKm, wikiKm) {
  const cIdx = Math.max(0, KM_TIERS.indexOf(curatedKm));
  const wIdx = Math.max(0, KM_TIERS.indexOf(wikiKm));
  // 65% Wikipedia PT real popularity + 35% curated Portuguese trivia intuition, max shift ±2 tiers
  const rawIdx = Math.round(wIdx * 0.65 + cIdx * 0.35);
  const clamped = Math.max(cIdx - 2, Math.min(cIdx + 2, rawIdx));
  return KM_TIERS[Math.max(0, Math.min(KM_TIERS.length - 1, clamped))];
}

async function fetchJsonWithRetry(url) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`Wiki API HTTP ${res.status}`);
    return res.json();
  }
  throw new Error('Wiki API HTTP 429 (max retries)');
}

async function fetchWikiViewsBatch(titles) {
  const viewsByTitle = new Map();
  const normMap = new Map();
  const redirMap = new Map();
  let cont = null;

  for (let page = 0; page < 6; page++) {
    const params = new URLSearchParams({
      action: 'query',
      titles: titles.join('|'),
      prop: 'pageviews',
      pvipdays: '60',
      redirects: '1',
      format: 'json',
      formatversion: '2',
    });
    if (cont) {
      for (const [k, v] of Object.entries(cont)) params.set(k, String(v));
    }
    const url = `https://pt.wikipedia.org/w/api.php?${params.toString()}`;
    const data = await fetchJsonWithRetry(url);
    const q = data.query || {};

    for (const n of q.normalized || []) normMap.set(n.from, n.to);
    for (const r of q.redirects || []) redirMap.set(r.from, r.to);

    for (const p of q.pages || []) {
      if (p.missing) continue;
      if (p.pageviews) {
        let total = 0;
        for (const v of Object.values(p.pageviews)) {
          if (typeof v === 'number' && Number.isFinite(v)) total += v;
        }
        viewsByTitle.set(p.title, (viewsByTitle.get(p.title) || 0) + total);
      } else if (!viewsByTitle.has(p.title)) {
        viewsByTitle.set(p.title, 0);
      }
    }

    if (data.continue) cont = data.continue;
    else break;
  }

  const out = new Map();
  for (const raw of titles) {
    let cur = normMap.get(raw) || raw;
    cur = redirMap.get(cur) || cur;
    if (viewsByTitle.has(cur)) {
      out.set(raw, viewsByTitle.get(cur));
    }
  }
  return out;
}

async function fetchAllViews(names) {
  const unique = Array.from(new Set(names));
  const result = new Map();
  for (let i = 0; i < unique.length; i += BATCH_SIZE) {
    const slice = unique.slice(i, i + BATCH_SIZE);
    try {
      const m = await fetchWikiViewsBatch(slice);
      for (const [k, v] of m.entries()) result.set(k, v);
    } catch (err) {
      console.error(`Batch ${i} error:`, err.message);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  return result;
}

function kmFromPercentile(rankIndex, totalCount) {
  const pct = totalCount > 1 ? rankIndex / (totalCount - 1) : 0;
  if (pct <= 0.08) return 10;
  if (pct <= 0.22) return 25;
  if (pct <= 0.42) return 40;
  if (pct <= 0.65) return 55;
  if (pct <= 0.85) return 75;
  return 100;
}

async function main() {
  const targets = SEED_JOURNEYS.filter(
    (j) => !j.isSpecial && !j.isSub15 && (j.number || 0) >= 10 && (j.number || 0) <= 15
  );

  // Collect all unique answer names across #010-#015
  const allNames = [];
  for (const j of targets) {
    for (const q of j.questions || []) {
      for (const a of q.answers || []) {
        allNames.push(a.name);
      }
    }
  }

  console.log(`Fetching 60-day pt.wikipedia.org pageviews for ${new Set(allNames).size} unique answers...`);
  const viewsMap = await fetchAllViews(allNames);
  console.log(`Matched ${viewsMap.size} / ${new Set(allNames).size} answers on pt.wikipedia.org.`);

  const calibration = {};
  let calibratedQuestions = 0;
  let calibratedAnswers = 0;
  const samples = [];

  for (const j of targets) {
    for (let qIdx = 0; qIdx < (j.questions || []).length; qIdx++) {
      const q = j.questions[qIdx];
      const answers = q.answers || [];
      if (answers.length < 15) continue;

      const withViews = answers.filter((a) => viewsMap.has(a.name));
      const coverage = withViews.length / answers.length;
      if (coverage < 0.5) {
        console.log(`  Skip #${j.number} Q${qIdx} (${Math.round(coverage * 100)}% wiki coverage): ${q.prompt}`);
        continue;
      }

      const ranked = answers
        .map((a) => ({
          name: a.name,
          oldKm: a.km,
          views: viewsMap.has(a.name) ? viewsMap.get(a.name) : -1,
        }))
        .sort((a, b) => b.views - a.views || a.oldKm - b.oldKm);

      if (!calibration[j.id]) calibration[j.id] = {};
      calibration[j.id][String(qIdx)] = {};

      ranked.forEach((item, idx) => {
        const rawWikiKm = item.views < 0 ? Math.max(item.oldKm, 75) : kmFromPercentile(idx, ranked.length);
        const finalKm = blendKmTier(item.oldKm, rawWikiKm);
        calibration[j.id][String(qIdx)][item.name] = {
          km: finalKm,
          views60d: item.views < 0 ? 0 : item.views,
        };
        calibratedAnswers++;
      });

      calibratedQuestions++;
      const top = ranked[0];
      const mid = ranked[Math.floor(ranked.length * 0.5)];
      const rare = ranked.find((r) => r.views > 0 && ranked.indexOf(r) >= Math.floor(ranked.length * 0.88)) || ranked[ranked.length - 1];
      samples.push({
        q: `#${j.number} Q${qIdx} (${Math.round(coverage * 100)}% wiki)`,
        prompt: q.prompt.slice(0, 48),
        top: `${top.name} (${top.views} views -> 10km)`,
        mid: `${mid.name} (${mid.views} views -> 55km)`,
        rare: `${rare.name} (${Math.max(0, rare.views)} views -> 100km)`,
      });
    }
  }

  fs.writeFileSync(OUT_FILE, JSON.stringify(calibration, null, 2) + '\n', 'utf8');
  console.log(`\nWrote ${OUT_FILE}`);
  console.log(`Calibrated ${calibratedQuestions} questions (${calibratedAnswers} answers) using real pt.wikipedia.org 60d pageviews.`);
  console.log('\nSample calibrations:');
  for (const s of samples.slice(0, 12)) {
    console.log(`  ${s.q}: ${s.top} | ${s.mid} | ${s.rare}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
