/**
 * Real-Time AI Judge for Voltinha ("Devia contar!").
 * Grounds candidate answers with pt.wikipedia.org / en.wikipedia.org search snippets
 * and evaluates factual validity via Vertex AI Gemini Flash (europe-west1).
 */

import { GoogleAuth } from 'google-auth-library';
import { normalizePt } from './matcher.js';

const GCP_PROJECT = process.env.GOOGLE_CLOUD_PROJECT || 'terriola-pt-game';
const VERTEX_LOCATION = 'global';
const VERTEX_MODEL = 'gemini-3-flash-preview';

function getVertexEndpoint() {
  const host =
    VERTEX_LOCATION === 'global'
      ? 'aiplatform.googleapis.com'
      : `${VERTEX_LOCATION}-aiplatform.googleapis.com`;
  return `https://${host}/v1/projects/${GCP_PROJECT}/locations/${VERTEX_LOCATION}/publishers/google/models/${VERTEX_MODEL}:generateContent`;
}

let cachedAuth = null;

async function getVertexAccessToken() {
  if (!cachedAuth) {
    cachedAuth = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    });
  }
  const client = await cachedAuth.getClient();
  const tokenRes = await client.getAccessToken();
  return typeof tokenRes === 'string' ? tokenRes : tokenRes?.token || '';
}

async function fetchWikiContext(query, lang = 'pt') {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2400);
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srlimit=3&utf8=1&format=json`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'VoltinhaPT/1.0 (https://voltinha.pt)' },
    });
    if (!res.ok) return '';
    const data = await res.json();
    const hits = data?.query?.search || [];
    if (!hits.length) return '';
    return hits
      .map((h) => `- ${h.title}: ${String(h.snippet || '').replace(/<[^>]+>/g, '')}`)
      .join('\n');
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resilient JSON parser for LLM judge outputs.
 * Handles clean JSON, ```json fences, prose-wrapped objects, and truncated JSON responses.
 */
export function safeParseJudgeJson(rawText) {
  const str = String(rawText || '').trim();
  if (!str) return null;

  const stripped = str
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  // 1. Direct parse
  try {
    return JSON.parse(stripped);
  } catch {
    // continue
  }

  // 2. Extract outermost {...} block
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(stripped.slice(start, end + 1));
    } catch {
      // continue
    }
  }

  // 3. Truncated JSON recovery (e.g., cut off mid-reason string)
  const validMatch = stripped.match(/"valid"\s*:\s*(true|false)/i);
  if (!validMatch) return null;
  const valid = validMatch[1].toLowerCase() === 'true';
  const canonMatch = stripped.match(/"canonicalName"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
  const kmMatch = stripped.match(/"km"\s*:\s*(55|75|100)/);
  const confMatch = stripped.match(/"confidence"\s*:\s*"(high|low)"/i);
  const reasonMatch = stripped.match(/"reason"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
  return {
    valid,
    canonicalName: canonMatch ? canonMatch[1] : '',
    km: kmMatch ? Number(kmMatch[1]) : 75,
    confidence: confMatch ? confMatch[1].toLowerCase() : 'high',
    reason: reasonMatch ? reasonMatch[1] : '',
  };
}

async function callVertexJudge({
  token,
  systemPrompt,
  userPrompt,
  temperature = 0.05,
  maxOutputTokens = 512,
  timeoutMs = 5500,
  useGoogleSearch = false,
  tag = 'aiJudge',
}) {
  const endpoint = getVertexEndpoint();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const generationConfig = {
    temperature,
    maxOutputTokens,
    thinkingConfig: { thinkingBudget: 0 },
  };
  if (!useGoogleSearch) {
    generationConfig.responseMimeType = 'application/json';
  }

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig,
  };
  if (useGoogleSearch) {
    body.tools = [{ googleSearch: {} }];
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      console.warn(`[${tag}] Vertex HTTP ${res.status} (search=${useGoogleSearch}): ${errTxt.slice(0, 180)}`);
      return { ok: false, status: res.status, error: `Vertex HTTP ${res.status}` };
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawText = parts.map((p) => p?.text || '').join('\n').trim();
    const parsed = safeParseJudgeJson(rawText);
    if (!parsed || typeof parsed.valid !== 'boolean') {
      console.warn(`[${tag}] Unparseable JSON (search=${useGoogleSearch}): ${rawText.slice(0, 180)}`);
      return { ok: false, error: 'Invalid JSON output' };
    }
    return { ok: true, parsed };
  } catch (err) {
    console.warn(`[${tag}] error (search=${useGoogleSearch}):`, err?.message || err);
    return { ok: false, error: err?.message || 'Vertex request failed' };
  } finally {
    clearTimeout(timer);
  }
}

export async function judgeAnswerWithAI({
  prompt,
  ruleNote = '',
  category = '',
  existingSample = [],
  submittedText,
  isSub15 = false,
}) {
  const cleanText = String(submittedText || '').trim();
  if (cleanText.length < 2 || cleanText.length > 60) {
    return { evaluated: false, valid: false, reason: 'Texto inválido.' };
  }

  // 1. Gather fast factual grounding from Wikipedia (PT direct, PT+Portugal fallback, EN fallback)
  let wikiNotes = await fetchWikiContext(cleanText, 'pt');
  if (!wikiNotes) {
    wikiNotes = await fetchWikiContext(`${cleanText} Portugal`, 'pt');
  }
  if (!wikiNotes) {
    wikiNotes = await fetchWikiContext(cleanText, 'en');
  }

  // 2. Call Vertex AI Gemini Flash (grounded with Google Search first so real Portuguese local venues/campsites/artists without Wikipedia pages are verified!)
  let token = '';
  try {
    token = await getVertexAccessToken();
  } catch (err) {
    return { evaluated: false, valid: false, reason: `Auth unavailable: ${err.message}` };
  }
  if (!token) {
    return { evaluated: false, valid: false, reason: 'No Vertex token' };
  }

  const systemPrompt = [
    'És o Juiz Oficial do jogo português de cultura geral Voltinha (semelhante ao Pointless / Boreen).',
    'A tua tarefa é decidir com RIGOR FACTUAL (usando Pesquisa Google quando disponível) se a resposta submetida por um jogador é válida para a pergunta e regra indicadas.',
    'REGRAS ESTRITAS:',
    '1. Aprova (valid: true) se a entidade/resposta for factualmente real em Portugal/no tema e cumprir a pergunta E a nota de regra — incluindo nomes populares/curtos sem prefixo comercial ou genérico (ex.: "Cepo Verde" para "Parque de Campismo Cepo Verde", "Marés Vivas" para "MEO Marés Vivas", "Cool Jazz" para "Ageas Cooljazz", "Dina" para a cantora portuguesa de pop/música popular).',
    '2. Rejeita (valid: false) respostas vagas/genéricas demais (ex.: "Bacalhau" quando se pede um prato específico, "João" sem número de rei), categorias claramente erradas, nomes inventados, insultos ou frases irrelevantes.',
    '3. Se for válida, devolve o nome canónico bem escrito em Português Europeu (pt-PT) em canonicalName. Aceita também respostas válidas escritas em inglês (ex.: "Iberian lynx" -> "Lince-ibérico", "Tagus" -> "Tejo", "Lisbon" -> "Lisboa", "custard tart" -> "Pastel de nata", "wild boar" -> "Javali"), devolvendo sempre o canonicalName equivalente em pt-PT.',
    '4. Atribui km de raridade com rigor extremo: 55 (conhecida/comum), 75 (rara / ótima resposta de especialista — PADRÃO para respostas difíceis como Esmoriz, Dina ou Cepo Verde), ou 100 EXCLUSIVAMENTE para respostas lendárias de "1 em 200 pessoas em Portugal em 30 segundos" (ex.: Tractor SC no Irão treinado pelo Toni, uma aldeia <1500 hab. ou facto histórico muito obscuro). Na dúvida, devolve SEMPRE 75.',
    '5. Responde APENAS com um único objeto JSON válido (sem texto antes nem depois): {"valid": boolean, "canonicalName": string, "km": 55|75|100, "reason": string (curto, pt-PT)}.',
  ].join('\n');

  const userPrompt = [
    `Modo: ${isSub15 ? 'Voltinha Júnior (Sub-15)' : 'Voltinha Clássico (Portugal)'}`,
    `Categoria: ${category}`,
    `Pergunta: ${prompt}`,
    ruleNote ? `Regra: ${ruleNote}` : '',
    existingSample.length > 0 ? `Exemplos já aceites: ${existingSample.slice(0, 12).join(', ')}` : '',
    `Resposta do jogador: "${cleanText}"`,
    wikiNotes ? `Contexto Wikipédia:\n${wikiNotes}` : 'Contexto Wikipédia: (nenhum resultado direto — verifica via pesquisa web se existe em Portugal)',
  ]
    .filter(Boolean)
    .join('\n');

  // Prefer live Google Search grounding on appeals so local campsites, artists, venues, etc. are verified accurately
  let res = await callVertexJudge({
    token,
    systemPrompt,
    userPrompt,
    temperature: 0.1,
    maxOutputTokens: 512,
    timeoutMs: 9000,
    useGoogleSearch: true,
    tag: 'aiJudge/appeal',
  });

  if (!res.ok) {
    res = await callVertexJudge({
      token,
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      maxOutputTokens: 512,
      timeoutMs: 6500,
      useGoogleSearch: false,
      tag: 'aiJudge/appeal-fallback',
    });
  }

  if (!res.ok) {
    return { evaluated: false, valid: false, reason: res.error || 'AI judge unavailable' };
  }

  const parsed = res.parsed;
  const valid = Boolean(parsed?.valid);
  const km = [55, 75, 100].includes(Number(parsed?.km)) ? Number(parsed.km) : 75;
  const canonicalName = String(parsed?.canonicalName || cleanText).trim().slice(0, 64);
  const reason = String(parsed?.reason || '').trim().slice(0, 160);

  return {
    evaluated: true,
    valid,
    canonicalName: canonicalName || cleanText,
    km,
    reason,
  };
}

const bombAiCache = new Map();

/**
 * Turbo live AI judge for Bomba Voltinha (~400-700ms, 3.5s hard timeout).
 * Skips Wikipedia lookup for speed and caches results in memory so repeated
 * answers resolve in 0ms.
 */
export async function judgeBombAnswerFast({
  prompt,
  ruleNote = '',
  category = '',
  existingSample = [],
  submittedText,
  isSub15 = false,
}) {
  const cleanText = String(submittedText || '').trim();
  if (cleanText.length < 2 || cleanText.length > 50) {
    return { evaluated: false, valid: false };
  }

  const cacheKey = `${String(prompt || '').toLowerCase().trim()}::${cleanText.toLowerCase()}`;
  if (bombAiCache.has(cacheKey)) {
    return bombAiCache.get(cacheKey);
  }

  let token = '';
  try {
    token = await getVertexAccessToken();
  } catch {
    return { evaluated: false, valid: false };
  }
  if (!token) return { evaluated: false, valid: false };

  const systemPrompt = [
    'És o juiz ultrarrápido do jogo português Bomba Voltinha.',
    'Decide se a resposta do jogador é factualmente válida para a pergunta e regra.',
    'Sê justo com pequenos erros ortográficos, nomes populares (ex: "nike", "cr7", "stranger things", "crumbl", "mares vivas", "cool jazz") e respostas válidas em inglês (ex: "Iberian lynx" -> "Lince-ibérico", "Tagus" -> "Tejo", "Lisbon" -> "Lisboa"), devolvendo canonicalName em pt-PT; mas rejeita respostas inventadas, vagas demais, erradas ou insultos.',
    'Responde APENAS JSON: {"valid": boolean, "canonicalName": string, "km": 55|75|100}.',
  ].join('\n');

  const userPrompt = [
    `Modo: ${isSub15 ? 'Júnior' : 'Clássico'}`,
    `Categoria: ${category}`,
    `Pergunta: ${prompt}`,
    ruleNote ? `Regra: ${ruleNote}` : '',
    existingSample.length > 0 ? `Exemplos válidos: ${existingSample.slice(0, 8).join(', ')}` : '',
    `Resposta: "${cleanText}"`,
  ]
    .filter(Boolean)
    .join('\n');

  const res = await callVertexJudge({
    token,
    systemPrompt,
    userPrompt,
    temperature: 0.05,
    maxOutputTokens: 256,
    timeoutMs: 3500,
    useGoogleSearch: false,
    tag: 'aiJudge/bomb',
  });

  if (!res.ok) {
    return { evaluated: false, valid: false };
  }

  const parsed = res.parsed;
  const result = {
    evaluated: true,
    valid: Boolean(parsed?.valid),
    canonicalName: String(parsed?.canonicalName || cleanText).trim().slice(0, 56) || cleanText,
    km: [55, 75, 100].includes(Number(parsed?.km)) ? Number(parsed.km) : 75,
  };

  if (bombAiCache.size > 1000) {
    const firstKey = bombAiCache.keys().next().value;
    if (firstKey) bombAiCache.delete(firstKey);
  }
  bombAiCache.set(cacheKey, result);
  return result;
}

const dailyAiCache = new Map();

/**
 * Live AI Judge fallback for the Daily Game (POST /api/journeys/:id/check).
 * Step 1: Fast structured Vertex AI call (~500-900ms, 5.5s timeout, 512 tokens — never truncates JSON).
 * Step 2: Automatic Google Search grounded verification whenever Step 1 is uncertain (confidence: "low")
 *         or errored, so real niche Portuguese entities (e.g. local camping parks like "Cepo Verde",
 *         regional artists, villages, clubs, venues) are verified accurately on the live web.
 */
export async function judgeDailyAnswerLive({
  prompt,
  ruleNote = '',
  category = '',
  existingSample = [],
  submittedText,
  isSub15 = false,
}) {
  const cleanText = String(submittedText || '').trim();
  if (cleanText.length < 2 || cleanText.length > 56) {
    return { evaluated: false, valid: false };
  }

  const cacheKey = `${isSub15 ? 'sub15' : 'classic'}::${String(prompt || '').toLowerCase().trim()}::${cleanText.toLowerCase()}`;
  if (dailyAiCache.has(cacheKey)) {
    return dailyAiCache.get(cacheKey);
  }

  let token = '';
  try {
    token = await getVertexAccessToken();
  } catch {
    return { evaluated: false, valid: false };
  }
  if (!token) return { evaluated: false, valid: false };

  const systemPrompt = [
    'És o Juiz Oficial em tempo real do jogo diário português Voltinha (cultura geral e Portugal, estilo Pointless).',
    'Decide com RIGOR FACTUAL se a resposta do jogador é válida para a pergunta e regra indicadas.',
    'REGRAS:',
    '1. Aprova (valid: true) se for factualmente correta e cumprir a pergunta E a regra, mesmo sendo rara/local/obscura (ex.: parque de campismo "Cepo Verde", cantora portuguesa "Dina", festival "Marés Vivas" / "Cool Jazz", fármaco da Bial "Zebinix", cientista "Abade Correia da Serra", clube histórico "Hóquei Clube de Sintra", gíria portuguesa "Rasco").',
    '2. Aceita nomes populares sem prefixo comercial/genérico (ex.: "Cepo Verde" -> "Parque de Campismo Cepo Verde", "Marés Vivas" -> "MEO Marés Vivas"), pequenos deslizes de preposição, acento ou ortografia (ex.: "Póvoa do Lanhoso" -> "Póvoa de Lanhoso"), e respostas válidas escritas em inglês (ex.: "Iberian lynx" -> "Lince-ibérico", "Tagus" -> "Tejo", "Lisbon" -> "Lisboa", "custard tart" -> "Pastel de nata", "wild boar" -> "Javali"), devolvendo sempre o canonicalName equivalente em pt-PT.',
    '3. Rejeita (valid: false) respostas vagas/genéricas demais, categorias erradas, nomes inventados, insultos ou frases irrelevantes.',
    '4. IMPORTANTE: Se devolves valid: false APENAS porque não tens a certeza se esse nome local/específico existe em Portugal (ex.: um parque de campismo, restaurante, praia, aldeia, clube, discoteca, cantor ou marca específica que parece plausível), define "confidence": "low" para acionarmos verificação web. Usa "confidence": "high" quando tens certeza absoluta.',
    '5. Devolve canonicalName bem escrito em Português Europeu (pt-PT) e km de raridade com rigor extremo: 55 (conhecida/comum), 75 (rara / ótima resposta de especialista — PADRÃO para respostas difíceis), ou 100 EXCLUSIVAMENTE para respostas lendárias de "1 em 200 pessoas em Portugal em 30 segundos". Na dúvida, devolve SEMPRE 75.',
    '6. Responde APENAS com um único objeto JSON válido: {"valid": boolean, "confidence": "high"|"low", "canonicalName": string, "km": 55|75|100, "reason": string}.',
  ].join('\n');

  const userPrompt = [
    `Modo: ${isSub15 ? 'Voltinha Júnior (Sub-15)' : 'Voltinha Clássico (Portugal)'}`,
    `Categoria: ${category}`,
    `Pergunta: ${prompt}`,
    ruleNote ? `Regra: ${ruleNote}` : '',
    existingSample.length > 0 ? `Exemplos já aceites: ${existingSample.slice(0, 10).join(', ')}` : '',
    `Resposta do jogador: "${cleanText}"`,
  ]
    .filter(Boolean)
    .join('\n');

  // Pass 1: Fast structured evaluation
  let res = await callVertexJudge({
    token,
    systemPrompt,
    userPrompt,
    temperature: 0.05,
    maxOutputTokens: 512,
    timeoutMs: 5500,
    useGoogleSearch: false,
    tag: 'aiJudge/daily',
  });

  // Pass 2: If Pass 1 failed OR rejected with low confidence (plausible local Portuguese entity), verify with live Google Search
  const needsSearchVerification =
    !res.ok || (!res.parsed?.valid && String(res.parsed?.confidence || '').toLowerCase() === 'low');

  if (needsSearchVerification) {
    const searchPrompt = [
      userPrompt,
      'Verifica na Pesquisa Google se esta resposta corresponde a uma entidade/lugar/pessoa real em Portugal (ou no tema da pergunta) que cumpra a regra.',
    ].join('\n');
    const grounded = await callVertexJudge({
      token,
      systemPrompt,
      userPrompt: searchPrompt,
      temperature: 0.05,
      maxOutputTokens: 512,
      timeoutMs: 6500,
      useGoogleSearch: true,
      tag: 'aiJudge/daily-search',
    });
    if (grounded.ok) {
      res = grounded;
    }
  }

  if (!res.ok) {
    return { evaluated: false, valid: false };
  }

  const parsed = res.parsed;
  const result = {
    evaluated: true,
    valid: Boolean(parsed?.valid),
    canonicalName: String(parsed?.canonicalName || cleanText).trim().slice(0, 64) || cleanText,
    km: [55, 75, 100].includes(Number(parsed?.km)) ? Number(parsed.km) : 75,
    reason: String(parsed?.reason || '').trim().slice(0, 140),
  };

  if (dailyAiCache.size > 1500) {
    const firstKey = dailyAiCache.keys().next().value;
    if (firstKey) dailyAiCache.delete(firstKey);
  }
  dailyAiCache.set(cacheKey, result);
  return result;
}

const VALID_CALIBRATED_KM = [10, 25, 40, 55, 75, 100];
const MAX_SUGGESTION_SEEDED_LYNX = 2;

function cleanAnswerLabel(raw) {
  return String(raw || '')
    .replace(/^(?:comuns?|médias?|medias?|raras?|difíceis?|dificeis?|exemplos?|ex\.?|respostas?)\s*:\s*/i, '')
    .replace(/^\s*[-*•\d.)]+\s+/, '')
    .replace(/\.$/, '')
    .trim();
}

function splitParentheticalAlias(rawName) {
  const m = String(rawName || '').match(/^([^(]+?)\s*\(\s*(?:ou|tamb[ée]m|aka|ex\.?:?)?\s*([^)]+)\)\s*$/i);
  if (!m) return { name: rawName, extraAliases: [] };
  const name = m[1].trim();
  const extraAliases = m[2]
    .split(/[,;/|]|\bou\b/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 64);
  return { name: name || rawName, extraAliases };
}

/**
 * Deterministic Option-A sanitizer for any answer list (AI-generated or fallback):
 * - Strips heading prefixes (e.g. "Comuns:", "Raras:") and parenthetical "(ou ...)" variants
 * - Deduplicates by normalizePt(name)
 * - Enforces valid km tiers (10, 25, 40, 55, 75, 100)
 * - Caps seeded 100 km (Lince) answers to at most MAX_SUGGESTION_SEEDED_LYNX (2),
 *   demoting any overflow 100 km answers to 75 km (Lontra).
 */
export function sanitizeCalibratedAnswers(rawAnswers = [], maxLynx = MAX_SUGGESTION_SEEDED_LYNX) {
  const byNorm = new Map();
  const ordered = [];

  for (const item of Array.isArray(rawAnswers) ? rawAnswers : []) {
    const rawName = typeof item === 'string' ? item : item?.name;
    const stripped = cleanAnswerLabel(rawName);
    if (!stripped) continue;
    const { name, extraAliases } = splitParentheticalAlias(stripped);
    const cleanName = name.trim().slice(0, 64);
    const norm = normalizePt(cleanName);
    if (!norm || cleanName.length < 2) continue;

    const rawKm = Number(typeof item === 'object' ? item?.km : 40);
    const km = VALID_CALIBRATED_KM.includes(rawKm) ? rawKm : 40;
    const inputAliases = Array.isArray(item?.aliases) ? item.aliases : [];
    const mergedAliases = [];
    const seenAlias = new Set([norm]);
    for (const al of [...inputAliases, ...extraAliases]) {
      const cleanAl = cleanAnswerLabel(al).slice(0, 64);
      const normAl = normalizePt(cleanAl);
      if (cleanAl.length >= 2 && normAl && !seenAlias.has(normAl)) {
        seenAlias.add(normAl);
        mergedAliases.push(cleanAl);
      }
    }

    if (byNorm.has(norm)) {
      const existing = byNorm.get(norm);
      const exSeen = new Set([norm, ...(existing.aliases || []).map((a) => normalizePt(a))]);
      for (const al of mergedAliases) {
        const na = normalizePt(al);
        if (na && !exSeen.has(na)) {
          exSeen.add(na);
          existing.aliases.push(al);
        }
      }
      continue;
    }

    const entry = {
      name: cleanName,
      km,
      aliases: mergedAliases.slice(0, 6),
    };
    byNorm.set(norm, entry);
    ordered.push(entry);
  }

  // Sort ascending by km (10 -> 100) while preserving relative order within each tier
  ordered.sort((a, b) => a.km - b.km);

  // Enforce Option A: at most `maxLynx` (2) seeded 100 km Lince answers
  const lynxItems = ordered.filter((a) => a.km === 100);
  if (lynxItems.length > maxLynx) {
    const keepNames = new Set(lynxItems.slice(-maxLynx).map((a) => normalizePt(a.name)));
    for (const item of ordered) {
      if (item.km === 100 && !keepNames.has(normalizePt(item.name))) {
        item.km = 75;
      }
    }
    ordered.sort((a, b) => a.km - b.km);
  }

  return ordered.slice(0, 60);
}

/**
 * Clean non-AI fallback parser for community suggestion exampleAnswers.
 * Handles section prefixes ("Comuns:", "Raras:") and distributes km tiers across 10-75
 * (reserving at most 2 Lince 100 km slots only when >= 12 examples were provided).
 */
export function parseExampleAnswersFallback(exampleAnswers = '') {
  const text = String(exampleAnswers || '');
  const lines = text.split(/\n+/);
  const rawItems = [];
  let sectionHint = null; // 'common' | 'mid' | 'rare' | null

  for (const line of lines) {
    let working = line.trim();
    if (!working) continue;
    if (/^comuns?\s*:/i.test(working)) {
      sectionHint = 'common';
      working = working.replace(/^comuns?\s*:\s*/i, '');
    } else if (/^(?:m[ée]dias?|interm[ée]dias?)\s*:/i.test(working)) {
      sectionHint = 'mid';
      working = working.replace(/^(?:m[ée]dias?|interm[ée]dias?)\s*:\s*/i, '');
    } else if (/^(?:raras?|dif[íi]ceis?)\s*:/i.test(working)) {
      sectionHint = 'rare';
      working = working.replace(/^(?:raras?|dif[íi]ceis?)\s*:\s*/i, '');
    }

    const parts = working
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const part of parts) {
      rawItems.push({ name: part, sectionHint });
    }
  }

  const total = rawItems.length;
  const withKm = rawItems.map((item, idx) => {
    let km = 40;
    if (item.sectionHint === 'common') {
      km = idx < 3 ? 10 : 25;
    } else if (item.sectionHint === 'mid') {
      km = 40;
    } else if (item.sectionHint === 'rare') {
      km = idx >= total - 2 && total >= 12 ? 100 : idx % 2 === 0 ? 55 : 75;
    } else {
      const ratio = total > 1 ? idx / (total - 1) : 0;
      if (ratio < 0.2) km = 10;
      else if (ratio < 0.42) km = 25;
      else if (ratio < 0.65) km = 40;
      else if (ratio < 0.84) km = 55;
      else if (total >= 12 && idx >= total - 2) km = 100;
      else km = 75;
    }
    return { name: item.name, km, aliases: [] };
  });

  return sanitizeCalibratedAnswers(withKm, MAX_SUGGESTION_SEEDED_LYNX);
}

/**
 * Generates a full, factually verified, Option-A-calibrated pt-PT answer list
 * when a Curator approves a community question suggestion.
 */
export async function generateCalibratedAnswersForSuggestion({
  prompt,
  category = 'Vida Portuguesa',
  ruleNote = '',
  exampleAnswers = '',
}) {
  const cleanPrompt = String(prompt || '').trim();
  const cleanRule = String(ruleNote || '').trim();
  const cleanExamples = String(exampleAnswers || '').trim();
  if (cleanPrompt.length < 6) {
    return { ok: false, reason: 'Enunciado demasiado curto.', answers: [] };
  }

  let token = '';
  try {
    token = await getVertexAccessToken();
  } catch (err) {
    return {
      ok: false,
      reason: `Vertex auth indisponível: ${err.message}`,
      answers: parseExampleAnswersFallback(cleanExamples),
    };
  }
  if (!token) {
    return {
      ok: false,
      reason: 'Sem token Vertex AI.',
      answers: parseExampleAnswersFallback(cleanExamples),
    };
  }

  const endpoint = getVertexEndpoint();

  const systemPrompt = [
    'És o Curador Chefe da Voltinha (voltinha.pt), o jogo diário português de trivia ao estilo Pointless/Boreen.',
    'Quando um administrador aprova uma sugestão de pergunta da comunidade, preparas a lista calibrada de respostas em Português Europeu (pt-PT).',
    'REGRAS OBRIGATÓRIAS:',
    '1. RIGOR FACTUAL ABSOLUTO: inclui APENAS respostas 100% reais, verificáveis e que cumpram rigorosamente a pergunta e a regra. Nunca inventes nomes.',
    '2. PRESERVA OS EXEMPLOS VÁLIDOS do utilizador (limpando prefixos como "Comuns:", "Raras:" e movendo variantes entre parênteses como "(ou SIS Sachs)" para aliases) e expande para um total de 32 a 48 respostas reais bem escolhidas, cobrindo diversas regiões de Portugal (Norte, Centro, Lisboa, Alentejo, Algarve, Madeira e Açores) quando aplicável.',
    '3. ESCALA DE RARIDADE (Opção A — calibração rigorosa para jogadores em Portugal com 30s):',
    '   - 10 km (Pardal): 5 a 7 respostas mais óbvias que toda a gente diz primeiro.',
    '   - 25 km (Ouriço): 6 a 9 respostas muito conhecidas.',
    '   - 40 km (Raposa): 6 a 9 respostas intermédias sólidas.',
    '   - 55 km (Lebre): 6 a 9 respostas exigentes/nicho.',
    '   - 75 km (Lontra): 6 a 10 respostas raras de especialista.',
    '   - 100 km (Lince-ibérico): EXATAMENTE 2 respostas raríssimas ("1 em 200 pessoas em Portugal em 30s"). NUNCA mais do que 2 respostas de 100 km!',
    '4. ALIASES: inclui SEMPRE alcunhas, formas curtas sem prefixo genérico/patrocinador e grafias alternativas naturais em pt-PT (ex.: "Lux Frágil" -> ["Lux", "Frágil"]; "Parque de Campismo Cepo Verde" -> ["Cepo Verde", "Camping Cepo Verde"]; "MEO Marés Vivas" -> ["Marés Vivas"]).',
    '5. ENUNCIADO E REGRA: devolve `calibratedPrompt` limpo em pt-PT (mantendo a ideia original) e `calibratedRuleNote` curto e claro em pt-PT (essencial para orientar os jogadores e o Juiz IA).',
    '6. Responde APENAS em JSON válido com o formato exato:',
    '{"calibratedPrompt": string, "calibratedRuleNote": string, "answers": [{"name": string, "km": 10|25|40|55|75|100, "aliases": string[]}]}',
  ].join('\n');

  const userPrompt = [
    `Categoria: ${category}`,
    `Pergunta sugerida: ${cleanPrompt}`,
    cleanRule ? `Regra sugerida: ${cleanRule}` : 'Regra sugerida: (nenhuma — cria uma regra curta e clara em pt-PT)',
    cleanExamples ? `Exemplos do jogador:\n${cleanExamples}` : 'Exemplos do jogador: (nenhum)',
  ].join('\n\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 24000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 4500,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    });

    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      console.warn(`[aiJudge/calibrate] Vertex HTTP ${res.status}: ${errTxt.slice(0, 180)}`);
      return {
        ok: false,
        reason: `Vertex HTTP ${res.status}`,
        answers: parseExampleAnswersFallback(cleanExamples),
      };
    }

    const data = await res.json();
    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = safeParseJudgeJson(rawJson);
    const calibratedAnswers = sanitizeCalibratedAnswers(parsed?.answers || [], MAX_SUGGESTION_SEEDED_LYNX);

    if (calibratedAnswers.length < 5) {
      return {
        ok: false,
        reason: 'Lista gerada com menos de 5 respostas válidas.',
        answers: parseExampleAnswersFallback(cleanExamples),
      };
    }

    return {
      ok: true,
      source: 'vertex_ai',
      calibratedPrompt: String(parsed?.calibratedPrompt || cleanPrompt).trim().slice(0, 200) || cleanPrompt,
      calibratedRuleNote: String(parsed?.calibratedRuleNote || cleanRule).trim().slice(0, 220) || cleanRule,
      answers: calibratedAnswers,
    };
  } catch (err) {
    console.warn('[aiJudge/calibrate] error:', err?.message || err);
    return {
      ok: false,
      reason: err?.message || 'Erro ao calibrar com IA',
      answers: parseExampleAnswersFallback(cleanExamples),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tier 2b Novelty Generator:
 * When approved community suggestions and the curated Novelty Reserve Bank have no
 * unused eligible question for a category, invents a brand-new, Portugal-authentic,
 * factually calibrated question via Vertex AI Gemini Flash, strictly avoiding all
 * historical prompts, recent topic families, and out-of-season themes.
 */
export async function generateNovelQuestionForCategory({
  category = 'Vida Portuguesa',
  dateStr = '',
  avoidPrompts = [],
  avoidFamilies = [],
  isTooSimilarFn = null,
}) {
  let token = '';
  try {
    token = await getVertexAccessToken();
  } catch (err) {
    return { ok: false, reason: `Vertex auth indisponível: ${err.message}` };
  }
  if (!token) {
    return { ok: false, reason: 'Sem token Vertex AI.' };
  }

  const endpoint = getVertexEndpoint();
  const monthNum = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? Number(dateStr.slice(5, 7)) : new Date().getUTCMonth() + 1;
  const seasonHint =
    monthNum === 12
      ? 'Mês de dezembro (inverno; evite praias de verão).'
      : monthNum >= 5 && monthNum <= 9
        ? 'Meses quentes (primavera/verão; NUNCA temas de Natal ou Ano Novo).'
        : 'Meses frios/intermédios (NUNCA temas de Natal, Ano Novo, praias de verão ou arraiais de verão).';

  const recentAvoidList = (avoidPrompts || []).slice(-60).map((p) => `- ${p}`).join('\n');
  const familyAvoidList = Array.from(new Set(avoidFamilies || [])).slice(0, 30).join(', ');

  const systemPrompt = [
    'És o Curador Criativo da Voltinha (voltinha.pt), o jogo diário português de trivia ao estilo Pointless/Boreen.',
    'A tua missão é inventar UMA pergunta 100% NOVA, surpreendente, divertida e inconfundivelmente portuguesa para a categoria indicada.',
    'REGRAS OBRIGATÓRIAS:',
    '1. NOVIDADE ABSOLUTA: a pergunta NÃO pode repetir nem ser uma variação de NENHUMA pergunta da lista a evitar nem das famílias temáticas bloqueadas.',
    '2. RIGOR FACTUAL E OBJETIVIDADE: a pergunta deve ter um conjunto objetivo e verificável de respostas reais (mínimo 30 a 45 respostas calibradas em pt-PT), sem opiniões subjetivas.',
    '3. ACESSIBILIDADE + PROFUNDIDADE: qualquer português deve conseguir lembrar-se de 3–5 respostas fáceis (10–25 km) em 30 segundos, mas especialistas devem encontrar pérolas raras (75–100 km).',
    '4. ESCALA DE RARIDADE (Opção A):',
    '   - 10 km: 5–6 respostas mais óbvias.',
    '   - 25 km: 6–8 respostas muito conhecidas.',
    '   - 40 km: 6–9 respostas intermédias sólidas.',
    '   - 55 km: 6–9 respostas exigentes.',
    '   - 75 km: 6–8 respostas raras de especialista.',
    '   - 100 km: EXATAMENTE 2 respostas raríssimas ("1 em 200 pessoas em Portugal em 30s").',
    '5. ALIASES & NEAR-MISSES: inclui aliases naturais sem acentos ou formas curtas em pt-PT, e 1–2 nearMisses educativos.',
    '6. Responde APENAS com JSON válido neste formato exato:',
    '{"prompt": string, "ruleNote": string, "topicSlug": string, "isPerson": boolean, "nearMisses": [{"text": string, "aliases": string[], "reason": string}], "answers": [{"name": string, "km": 10|25|40|55|75|100, "aliases": string[]}]}',
  ].join('\n');

  const userPrompt = [
    `Categoria alvo: ${category}`,
    `Data da jornada: ${dateStr || '(futura)'} — ${seasonHint}`,
    familyAvoidList ? `Famílias temáticas bloqueadas (NÃO usar): ${familyAvoidList}` : '',
    recentAvoidList ? `Perguntas já usadas (NÃO repetir nem parafrasear):\n${recentAvoidList}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.65,
          maxOutputTokens: 4800,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    });

    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      console.warn(`[aiJudge/novel] Vertex HTTP ${res.status}: ${errTxt.slice(0, 180)}`);
      return { ok: false, reason: `Vertex HTTP ${res.status}` };
    }

    const data = await res.json();
    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = safeParseJudgeJson(rawJson);
    const prompt = String(parsed?.prompt || '').trim().slice(0, 200);
    const ruleNote = String(parsed?.ruleNote || '').trim().slice(0, 220);
    const calibratedAnswers = sanitizeCalibratedAnswers(parsed?.answers || [], MAX_SUGGESTION_SEEDED_LYNX);

    if (prompt.length < 10 || calibratedAnswers.length < 20) {
      return { ok: false, reason: 'Pergunta gerada inválida ou com poucas respostas.' };
    }

    if (typeof isTooSimilarFn === 'function' && isTooSimilarFn(prompt)) {
      return { ok: false, reason: 'Pergunta gerada demasiado semelhante a histórico recente.' };
    }

    const slug = normalizePt(parsed?.topicSlug || prompt)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36);
    const catPrefix =
      category === 'Vida Portuguesa'
        ? 'vida'
        : category === 'Geografia'
          ? 'geografia'
          : category === 'Música & Entretenimento'
            ? 'musica'
            : category === 'História'
              ? 'historia'
              : category === 'Desporto'
                ? 'desporto'
                : category === 'Cultura & Língua'
                  ? 'cultura'
                  : 'geral';

    const nearMisses = Array.isArray(parsed?.nearMisses)
      ? parsed.nearMisses
          .filter((nm) => nm && typeof nm.text === 'string' && nm.text.trim() && nm.reason)
          .slice(0, 3)
          .map((nm) => ({
            text: String(nm.text).trim().slice(0, 80),
            aliases: Array.isArray(nm.aliases) ? nm.aliases.map((al) => String(al).trim()).filter(Boolean) : [],
            reason: String(nm.reason).trim().slice(0, 200),
          }))
      : [];

    return {
      ok: true,
      source: 'vertex_ai_novel',
      question: {
        category,
        topicTag: `${catPrefix}:ai-${slug || 'novidade'}`,
        prompt,
        ruleNote,
        isPerson: Boolean(parsed?.isPerson),
        nearMisses,
        answers: calibratedAnswers,
        aiGeneratedNovel: true,
      },
    };
  } catch (err) {
    console.warn('[aiJudge/novel] error:', err?.message || err);
    return { ok: false, reason: err?.message || 'Erro ao gerar pergunta nova com IA' };
  } finally {
    clearTimeout(timer);
  }
}

const promptEnCache = new Map();

/**
 * Translate a journey's theme + questions (prompt, ruleNote) from European Portuguese
 * into crisp, natural English for international players.
 */
export async function translateJourneyQuestionsToEnglish({ theme = '', questions = [] }) {
  if (!Array.isArray(questions) || questions.length === 0) return null;

  let token = '';
  try {
    token = await getVertexAccessToken();
  } catch {
    return null;
  }
  if (!token) return null;

  const payload = {
    theme: String(theme || ''),
    questions: questions.map((q, i) => ({
      i,
      prompt: String(q.prompt || ''),
      ruleNote: String(q.ruleNote || ''),
    })),
  };

  const systemPrompt = [
    'You are the official English localizer for Voltinha, a Portuguese daily trivia game (like Pointless) about Portugal.',
    'Translate the theme, each question prompt, and each ruleNote from European Portuguese (pt-PT) into natural, crisp, idiomatic English.',
    'Keep Portuguese proper nouns intact (e.g. Lisboa -> Lisbon, Tejo -> Tagus, Minho -> Minho, Fado -> Fado, Pastel de nata -> Pastel de nata).',
    'Start prompts naturally like "Name a..." (e.g. "Diz um animal selvagem que vive em Portugal" -> "Name a wild animal that lives in Portugal").',
    'Return ONLY valid JSON with exact structure: {"themeEn": string, "questions": [{"i": number, "promptEn": string, "ruleNoteEn": string}]}.',
  ].join('\n');

  const endpoint = getVertexEndpoint();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(payload) }] }],
        generationConfig: {
          temperature: 0.15,
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const rawText = (data?.candidates?.[0]?.content?.parts || [])
      .map((p) => p?.text || '')
      .join('')
      .trim();
    if (!rawText) return null;
    const stripped = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const parsed = JSON.parse(stripped);
    if (!parsed || !Array.isArray(parsed.questions)) return null;
    return {
      themeEn: String(parsed.themeEn || theme || '').trim(),
      questions: parsed.questions.map((item) => ({
        i: Number(item.i),
        promptEn: String(item.promptEn || '').trim(),
        ruleNoteEn: String(item.ruleNoteEn || '').trim(),
      })),
    };
  } catch (err) {
    console.warn('[aiJudge/translateJourney] error:', err?.message || err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Translate a single Bomb Party prompt + ruleNote into English (with in-memory cache).
 */
export async function translateSinglePromptToEnglish(prompt, ruleNote = '') {
  const cleanP = String(prompt || '').trim();
  const cleanR = String(ruleNote || '').trim();
  if (!cleanP) return { promptEn: '', ruleNoteEn: '' };

  const key = `${cleanP}::${cleanR}`;
  if (promptEnCache.has(key)) return promptEnCache.get(key);

  const res = await translateJourneyQuestionsToEnglish({
    theme: '',
    questions: [{ prompt: cleanP, ruleNote: cleanR }],
  });
  const first = res?.questions?.[0];
  if (first?.promptEn) {
    const out = { promptEn: first.promptEn, ruleNoteEn: first.ruleNoteEn || '' };
    if (promptEnCache.size > 400) {
      const firstKey = promptEnCache.keys().next().value;
      promptEnCache.delete(firstKey);
    }
    promptEnCache.set(key, out);
    return out;
  }
  return { promptEn: cleanP, ruleNoteEn: cleanR };
}




