import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { getMessaging as getAdminMessaging } from 'firebase-admin/messaging';
import { getAppCheck as getAdminAppCheck } from 'firebase-admin/app-check';

import { SEED_JOURNEYS } from './src/data/journeys.js';
import { NOVELTY_BANK } from './src/data/noveltyBank.js';
import { getAnimalForKm } from './src/data/animals.js';
import { getRouteById } from './src/data/routes.js';
import { DISTRICT_BY_ID, MACRO_REGIONS, isValidDistrictId } from './src/data/districts.js';
import { GARAGE_AVATAR_MAP, computeUnlockedAvatars } from './src/data/garage.js';
import { BOMB_TEEN_QUESTIONS } from './src/data/bombTeenDeck.js';
import { levenshtein, matchAnswer, normalizePt, singularizePhrasePt } from './src/engine/matcher.js';
import {
  generateCalibratedAnswersForSuggestion,
  generateNovelQuestionForCategory,
  judgeAnswerWithAI,
  judgeBombAnswerFast,
  judgeDailyAnswerLive,
  parseExampleAnswersFallback,
  sanitizeCalibratedAnswers,
  translateJourneyQuestionsToEnglish,
  translateSinglePromptToEnglish,
} from './src/engine/aiJudge.js';
import { generatePixelCartoonAvatar } from './src/engine/aiAvatar.js';
import {
  DEFAULT_COOLDOWN_DAYS,
  addDaysToDateStr,
  computePromptHash,
  getDailyJourneyNumberForDate,
  getSuggestedRouteForDate,
  getTopicCooldownMap,
  inferTopicTag,
  partitionJourneysByLisbonDate,
  validateCandidateJourney,
} from './src/engine/scheduler.js';
import {
  AUTOPILOT_CORE_CATEGORIES,
  buildNovelAutopilotSlotsForDate,
  normalizeAutopilotCategory,
} from './src/engine/autopilot.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));

const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({
      credential: applicationDefault(),
      projectId: firebaseConfig.projectId,
    });

const adminAuth = getAdminAuth(adminApp);
const adminAppCheck = getAdminAppCheck(adminApp);
const db = getAdminFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

async function verifyAppCheckRequest(req) {
  const token = String(req.headers['x-firebase-appcheck'] || '').trim();
  if (!token) return { ok: false, reason: 'missing' };
  try {
    const claims = await adminAppCheck.verifyToken(token);
    return { ok: true, appId: claims?.appId || '' };
  } catch (err) {
    return { ok: false, reason: err?.code || 'invalid' };
  }
}

const guestLiveAiWindows = new Map();
const GUEST_LIVE_AI_WINDOW_MS = 15 * 60 * 1000;
const GUEST_LIVE_AI_MAX_PER_WINDOW = 30;

function allowGuestLiveAi(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || 'anon')
    .split(',')[0]
    .trim()
    .slice(0, 48);
  const now = Date.now();
  const prev = guestLiveAiWindows.get(ip) || [];
  const recent = prev.filter((ts) => now - ts < GUEST_LIVE_AI_WINDOW_MS);
  if (recent.length >= GUEST_LIVE_AI_MAX_PER_WINDOW) {
    guestLiveAiWindows.set(ip, recent);
    return false;
  }
  recent.push(now);
  if (guestLiveAiWindows.size > 4000) {
    const oldestKey = guestLiveAiWindows.keys().next().value;
    if (oldestKey) guestLiveAiWindows.delete(oldestKey);
  }
  guestLiveAiWindows.set(ip, recent);
  return true;
}

const ADMIN_EMAILS = new Set(['nunoserrapedro@gmail.com', 'pedropalmafelix@gmail.com']);
const TODAY_JOURNEY_ID = '008';
const PERCENT_THRESHOLD = 30;

// SSE subscribers per live room code
const roomStreams = new Map();

function broadcastRoom(roomCode, payload) {
  const clients = roomStreams.get(roomCode);
  if (!clients || clients.size === 0) return;
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(data);
    } catch {
      clients.delete(res);
    }
  }
}

// Date helpers (Europe/Lisbon)
function getLisbonDateStr(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Lisbon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(date);
}

function getMsUntilLisbonMidnight(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Lisbon',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === 'hour')?.value || 0) % 24;
  const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  const s = Number(parts.find((p) => p.type === 'second')?.value || 0);
  const elapsedSec = h * 3600 + m * 60 + s;
  return Math.max(1000, (86400 - elapsedSec) * 1000);
}

const JOURNEYS_CACHE_TTL_MS = 60 * 1000;
let journeysCacheData = null;
let journeysCacheAt = 0;
let journeysCacheDateStr = '';
let journeysCacheInFlight = null;

function invalidateJourneysCache() {
  journeysCacheData = null;
  journeysCacheAt = 0;
  journeysCacheDateStr = '';
}

function refreshJourneysCache(todayStr) {
  if (journeysCacheInFlight) return journeysCacheInFlight;
  const reqPromise = db
    .collection('journeys')
    .get()
    .then((snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      journeysCacheData = list;
      journeysCacheAt = Date.now();
      journeysCacheDateStr = todayStr || getLisbonDateStr();
      return list;
    })
    .finally(() => {
      if (journeysCacheInFlight === reqPromise) {
        journeysCacheInFlight = null;
      }
    });
  journeysCacheInFlight = reqPromise;
  return reqPromise;
}

async function getAllJourneys(forceRefresh = false) {
  await ensureSeeded();
  const now = Date.now();
  const todayStr = getLisbonDateStr();
  const hasSameDayCache = Boolean(journeysCacheData && journeysCacheDateStr === todayStr);

  if (!forceRefresh && hasSameDayCache) {
    if (now - journeysCacheAt >= JOURNEYS_CACHE_TTL_MS) {
      // Same Lisbon day: return warm cache immediately (0 ms) and refresh in the background
      refreshJourneysCache(todayStr).catch(() => {});
    }
    return journeysCacheData;
  }

  return refreshJourneysCache(todayStr);
}

const autopilotLocks = new Map(); // dateStr -> Promise

function formatAuthorCredit(authorName = '', district = '') {
  const name = String(authorName || '').trim().slice(0, 40);
  const dist = String(district || '').trim().slice(0, 60);
  if (name && dist) return `${name} · ${dist}`.slice(0, 80);
  if (name) return name.slice(0, 80);
  if (dist) return `Viajante de ${dist}`.slice(0, 80);
  return '';
}

async function resolveSuggestionCredit(suggestion = {}, explicitCredit = '') {
  const direct = String(explicitCredit || '').trim().slice(0, 80);
  if (direct) return direct;
  const saved = String(suggestion.suggestedBy || '').trim().slice(0, 80);
  if (saved) return saved;
  let authorName = String(suggestion.authorName || '').trim();
  let district = String(suggestion.district || '').trim();
  if ((!authorName || !district) && suggestion.ownerId) {
    try {
      const userSnap = await db.collection('users').doc(suggestion.ownerId).get();
      if (userSnap.exists) {
        const u = userSnap.data() || {};
        if (!authorName && u.nickname) authorName = String(u.nickname).trim();
        if (!district && u.district) district = String(u.district).trim();
      }
    } catch {
      // Best-effort profile lookup for credit attribution
    }
  }
  return formatAuthorCredit(authorName, district);
}

function resolveCategorySlotIndex(category = '', existingQuestions = []) {
  const normTarget = normalizePt(category);
  if (Array.isArray(existingQuestions) && existingQuestions.length > 0 && normTarget) {
    const exactIdx = existingQuestions.findIndex((q) => normalizePt(q?.category || '') === normTarget);
    if (exactIdx >= 0) return exactIdx;
  }
  const coreCat = normalizeAutopilotCategory(category);
  const coreIdx = AUTOPILOT_CORE_CATEGORIES.indexOf(coreCat);
  return coreIdx >= 0 ? coreIdx : 0;
}

async function fetchApprovedCommunitySuggestions() {
  try {
    const snap = await db
      .collection('questionSuggestions')
      .where('status', '==', 'approved')
      .limit(40)
      .get();
    const list = [];
    for (const d of snap.docs) {
      const data = d.data() || {};
      const credit = await resolveSuggestionCredit(data);
      list.push({ id: d.id, ...data, suggestedBy: credit });
    }
    return list;
  } catch (err) {
    console.warn('fetchApprovedCommunitySuggestions skipped:', err?.message || err);
    return [];
  }
}

async function markPromotedSuggestionsScheduled(questions, { journeyId, journeyNumber, dateStr }) {
  const nowIso = new Date().toISOString();
  const tasks = [];
  (questions || []).forEach((q, slotIdx) => {
    const sgId = String(q?.sourceSuggestionId || '').trim();
    if (!sgId) return;
    tasks.push(
      db
        .collection('questionSuggestions')
        .doc(sgId)
        .update({
          status: 'scheduled',
          scheduledAt: nowIso,
          scheduledJourneyId: journeyId,
          scheduledJourneyNumber: journeyNumber,
          scheduledDateStr: dateStr,
          scheduledSlotIndex: slotIdx,
          ...(q.suggestedBy ? { suggestedBy: q.suggestedBy } : {}),
        })
        .catch(() => {})
    );
  });
  if (tasks.length > 0) await Promise.all(tasks);
}

/**
 * 3-Tier Novelty-First Autopilot:
 * Tier 1  — Approved community suggestions (status === 'approved')
 * Tier 2a — Curated Novelty Reserve Bank (`NOVELTY_BANK`, never played)
 * Tier 2b — Grounded Vertex AI Novel Question Generator (`generateNovelQuestionForCategory`)
 * Tier 3  — Strictly gated non-special fallback (180d exact / 120d fuzzy / 60d tag / 30d family)
 */
async function buildAutopilotSlotsForDate(
  dateStr,
  allJourneys,
  {
    cooldownDays = DEFAULT_COOLDOWN_DAYS,
    skipSlots = new Set(),
    existingPrompts = new Set(),
    existingPromptTexts = [],
    usedTags = new Set(),
    allowAiGeneration = true,
  } = {}
) {
  const approvedSuggestions = await fetchApprovedCommunitySuggestions();
  return buildNovelAutopilotSlotsForDate(dateStr, allJourneys, {
    cooldownDays,
    skipSlots,
    existingPrompts,
    existingPromptTexts,
    usedTags,
    approvedSuggestions,
    noveltyBank: NOVELTY_BANK,
    seedJourneys: SEED_JOURNEYS,
    calibrateKmFn: getCalibratedCuratedKm,
    generateNovelFn: generateNovelQuestionForCategory,
    allowAiGeneration,
  });
}

/**
 * Publishes a single approved/curated question into a future date:
 * - If a daily journey already exists for `dateStr`, replaces one question slot (default: matching category)
 *   and updates the journey in Firestore.
 * - If no daily journey exists yet for `dateStr`, builds the remaining 6 slots with Autopilot and saves
 *   the new future journey with this question included.
 */
async function publishQuestionToFutureDate({
  dateStr,
  slotIndex,
  question,
  sourceSuggestionId = '',
  actorEmail = '',
  cooldownDays = DEFAULT_COOLDOWN_DAYS,
}) {
  const todayLisbonStr = getLisbonDateStr();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) {
    const err = new Error('Indica uma data futura válida no formato AAAA-MM-DD.');
    err.status = 400;
    throw err;
  }
  if (dateStr <= todayLisbonStr) {
    const err = new Error(
      `Só é possível publicar numa data futura (a partir de ${addDaysToDateStr(todayLisbonStr, 1)}, hora de Lisboa).`
    );
    err.status = 400;
    throw err;
  }

  const cleanPrompt = String(question?.prompt || '').trim().slice(0, 200);
  if (cleanPrompt.length < 6) {
    const err = new Error('O enunciado da pergunta precisa de pelo menos 6 caracteres.');
    err.status = 400;
    throw err;
  }

  const sanitizedAnswers = sanitizeCalibratedAnswers(question?.answers || [], 2);
  if (sanitizedAnswers.length < 5) {
    const err = new Error(
      `A pergunta precisa de pelo menos 5 respostas calibradas (tem ${sanitizedAnswers.length}).`
    );
    err.status = 400;
    throw err;
  }

  const all = await getAllJourneys(true);
  const existingFuture = all.find((j) => !j.isSpecial && !j.isSub15 && j.dateStr === dateStr);
  const nowIso = new Date().toISOString();

  if (existingFuture) {
    if ((existingFuture.totalPlayers || 0) > 0) {
      const err = new Error(
        `A Jornada #${String(existingFuture.number).padStart(3, '0')} (${dateStr}) já tem jogadores e não pode ser alterada.`
      );
      err.status = 400;
      throw err;
    }

    const existingQuestions = Array.isArray(existingFuture.questions) ? [...existingFuture.questions] : [];
    const targetIdx =
      Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < existingQuestions.length
        ? slotIndex
        : resolveCategorySlotIndex(question?.category, existingQuestions);

    const replacedQuestion = existingQuestions[targetIdx] || null;
    const finalCategory =
      existingQuestions[targetIdx]?.category ||
      normalizeAutopilotCategory(question?.category) ||
      AUTOPILOT_CORE_CATEGORIES[targetIdx] ||
      'Vida Portuguesa';
    const finalTopicTag =
      String(question?.topicTag || '').trim() ||
      inferTopicTag({ prompt: cleanPrompt, category: finalCategory });

    const nextQuestion = {
      category: finalCategory,
      prompt: cleanPrompt,
      promptHash: computePromptHash(cleanPrompt),
      topicTag: finalTopicTag,
      ruleNote: String(question?.ruleNote || '').trim().slice(0, 220),
      suggestedBy: String(question?.suggestedBy || '').trim().slice(0, 80),
      sourceSuggestionId: String(sourceSuggestionId || '').trim(),
      curatorReplaced: true,
      isPerson: Boolean(question?.isPerson),
      nearMisses: [],
      answers: sanitizedAnswers,
    };

    existingQuestions[targetIdx] = nextQuestion;

    await db.collection('journeys').doc(existingFuture.id).update({
      questions: existingQuestions,
      updatedAt: nowIso,
      updatedBy: actorEmail,
    });
    invalidateJourneysCache();

    // If the displaced slot belonged to a different community suggestion, move it back to 'approved'
    const displacedSuggestionId = String(replacedQuestion?.sourceSuggestionId || '').trim();
    if (displacedSuggestionId && displacedSuggestionId !== String(sourceSuggestionId || '').trim()) {
      await db
        .collection('questionSuggestions')
        .doc(displacedSuggestionId)
        .update({
          status: 'approved',
          scheduledJourneyId: '',
          scheduledJourneyNumber: null,
          scheduledDateStr: '',
          scheduledSlotIndex: null,
        })
        .catch(() => {});
    }

    const route = getRouteById(existingFuture.routeId);
    return {
      action: 'replaced',
      journey: {
        id: existingFuture.id,
        number: existingFuture.number,
        dateStr: existingFuture.dateStr,
        routeId: existingFuture.routeId,
        routeName: route.name,
        theme: existingFuture.theme || route.name,
      },
      slotIndex: targetIdx,
      category: finalCategory,
      replacedPrompt: replacedQuestion?.prompt || '',
      question: nextQuestion,
    };
  }

  // No journey exists yet for this future date: build the other 6 slots with Autopilot and insert this question
  const targetIdx =
    Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < AUTOPILOT_CORE_CATEGORIES.length
      ? slotIndex
      : resolveCategorySlotIndex(question?.category);
  const finalCategory = AUTOPILOT_CORE_CATEGORIES[targetIdx] || normalizeAutopilotCategory(question?.category);
  const finalTopicTag =
    String(question?.topicTag || '').trim() ||
    inferTopicTag({ prompt: cleanPrompt, category: finalCategory });

  const nextQuestion = {
    category: finalCategory,
    prompt: cleanPrompt,
    promptHash: computePromptHash(cleanPrompt),
    topicTag: finalTopicTag,
    ruleNote: String(question?.ruleNote || '').trim().slice(0, 220),
    suggestedBy: String(question?.suggestedBy || '').trim().slice(0, 80),
    sourceSuggestionId: String(sourceSuggestionId || '').trim(),
    curatorReplaced: true,
    isPerson: Boolean(question?.isPerson),
    nearMisses: [],
    answers: sanitizedAnswers,
  };

  const autopilotSlots = await buildAutopilotSlotsForDate(dateStr, all, {
    cooldownDays,
    skipSlots: new Set([targetIdx]),
    existingPrompts: new Set([nextQuestion.promptHash].filter(Boolean)),
    existingPromptTexts: [nextQuestion.prompt],
    usedTags: new Set([finalTopicTag].filter(Boolean)),
  });
  const byIdx = new Map(autopilotSlots.map((s) => [s.index, s]));

  const assembledQuestions = AUTOPILOT_CORE_CATEGORIES.map((cat, idx) => {
    if (idx === targetIdx) return nextQuestion;
    const fill = byIdx.get(idx);
    if (!fill) return null;
    const { index: _idx, fromCuratedBank: _fcb, ...cleanFill } = fill;
    return cleanFill;
  }).filter(Boolean);

  if (assembledQuestions.length !== AUTOPILOT_CORE_CATEGORIES.length) {
    const err = new Error('Não foi possível montar automaticamente as restantes 6 perguntas para essa data.');
    err.status = 500;
    throw err;
  }

  const { number: nextNumber, id } = getDailyJourneyNumberForDate(dateStr, all);
  const routeId = getSuggestedRouteForDate(dateStr);
  const route = getRouteById(routeId);
  const newJourney = {
    id,
    number: nextNumber,
    dateStr,
    routeId,
    theme: route?.name ? `Voltinha por ${route.name}` : `Voltinha #${id}`,
    isAbroad: routeId === 'lusofonia',
    questions: assembledQuestions,
    autoGenerated: true,
    seedVersion: SEED_VERSION,
    answerCounts: {},
    invalidCounts: {},
    totalPlayers: 0,
    createdAt: nowIso,
    createdBy: actorEmail,
  };

  await db.collection('journeys').doc(id).set(newJourney);
  await markPromotedSuggestionsScheduled(assembledQuestions, {
    journeyId: id,
    journeyNumber: nextNumber,
    dateStr,
  });
  invalidateJourneysCache();

  return {
    action: 'created_with_autopilot',
    journey: {
      id,
      number: nextNumber,
      dateStr,
      routeId,
      routeName: route.name,
      theme: newJourney.theme,
    },
    slotIndex: targetIdx,
    category: finalCategory,
    replacedPrompt: '',
    question: nextQuestion,
  };
}

/**
 * 3-Tier Novelty-First Autopilot safety net:
 * If no daily Voltinha is manually scheduled for todayLisbonStr, automatically assembles
 * 7 distinct novel questions (1 per core category):
 * Tier 1 (approved community suggestions) -> Tier 2a (unplayed Novelty Bank) ->
 * Tier 2b (grounded Vertex AI novel question) -> Tier 3 (strictly gated non-special fallback).
 */
async function ensureTodayJourneyAutopilot(allJourneys, todayLisbonStr) {
  const hasExactToday = allJourneys.some(
    (j) => !j.isSpecial && !j.isSub15 && j.dateStr === todayLisbonStr
  );
  if (hasExactToday) return null;

  if (autopilotLocks.has(todayLisbonStr)) {
    return autopilotLocks.get(todayLisbonStr);
  }

  const task = (async () => {
    try {
      // Re-check Firestore directly to stay safe across multiple Cloud Run instances
      const existingTodaySnap = await db
        .collection('journeys')
        .where('dateStr', '==', todayLisbonStr)
        .get();
      const alreadyExists = existingTodaySnap.docs.some((d) => {
        const data = d.data() || {};
        return !data.isSpecial && !data.isSub15;
      });
      if (alreadyExists) return null;

      const slots = await buildAutopilotSlotsForDate(todayLisbonStr, allJourneys, {
        cooldownDays: DEFAULT_COOLDOWN_DAYS,
      });
      if (slots.length !== 7) return null;
      const chosenQuestions = slots.map(({ index: _i, fromCuratedBank: _f, ...cleanQ }) => cleanQ);

      const { number: nextNum, id: nextId } = getDailyJourneyNumberForDate(todayLisbonStr, allJourneys);
      const routeId = getSuggestedRouteForDate(todayLisbonStr);
      const route = getRouteById(routeId);
      const newJourney = {
        id: nextId,
        number: nextNum,
        dateStr: todayLisbonStr,
        routeId,
        theme: route?.name ? `Voltinha por ${route.name}` : `Voltinha #${nextId}`,
        questions: chosenQuestions,
        autoGenerated: true,
        seedVersion: SEED_VERSION,
        answerCounts: {},
        invalidCounts: {},
        totalPlayers: 0,
        createdAt: new Date().toISOString(),
      };

      await db.collection('journeys').doc(nextId).set(newJourney);
      await markPromotedSuggestionsScheduled(chosenQuestions, {
        journeyId: nextId,
        journeyNumber: nextNum,
        dateStr: todayLisbonStr,
      });
      invalidateJourneysCache();
      console.log(`Autopilot created novel daily Voltinha #${nextId} for ${todayLisbonStr} (route=${routeId}).`);
      return newJourney;
    } catch (err) {
      console.error('Autopilot daily journey creation error:', err);
      return null;
    } finally {
      autopilotLocks.delete(todayLisbonStr);
    }
  })();

  autopilotLocks.set(todayLisbonStr, task);
  return task;
}

async function getLisbonPartition() {
  const todayLisbonStr = getLisbonDateStr();
  let all = await getAllJourneys();
  const autoCreated = await ensureTodayJourneyAutopilot(all, todayLisbonStr);
  if (autoCreated) {
    all = [...all, autoCreated];
  }
  const part = partitionJourneysByLisbonDate(all, todayLisbonStr);
  return { todayLisbonStr, all, ...part };
}

function getWeekKey(dateStr) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function getMonthKey(dateStr) {
  return dateStr.slice(0, 7);
}

function daysBetween(dateA, dateB) {
  if (!dateA || !dateB) return 999;
  const a = new Date(`${dateA}T00:00:00Z`);
  const b = new Date(`${dateB}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

function randomCode(len = 5) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

// Seed journeys into Firestore Enterprise (idempotent)
let seededPromise = null;
const SEED_VERSION = 27;
const DYNAMIC_PRIOR_WEIGHT = 25; // Curated anchor strong enough to avoid small-sample Lince inflation
const MAX_SEEDED_LYNX_PER_QUESTION = 2; // Keep at most 2 deepest seeded 100 km answers per question (~84% less Lince inflation)
const CURATED_KM_PRIOR_PERCENTILE = {
  10: 0.14,   // Pardal: bottom ~28% (most obvious)
  25: 0.40,   // Ouriço: 28–52%
  40: 0.62,   // Raposa: 52–72%
  55: 0.79,   // Lebre:  72–86%
  75: 0.91,   // Lontra: 86–98.5% (proud expert tier)
  100: 0.992, // Lince:  top ~1.5% (true 1-in-200 deep-cut)
};
const KM_TIERS = [10, 25, 40, 55, 75, 100];

function getCalibratedCuratedKm(question, answer) {
  const rawKm = Number(answer?.km) || 40;
  if (rawKm < 100) return rawKm;
  // Preserve explicit AI-Judge / Curator deep-cuts (e.g. Tractor SC)
  if (answer?.addedViaAIJudge || answer?.addedViaAppeal || answer?.curatorApproved) {
    return 100;
  }
  const seeded100 = (question?.answers || []).filter(
    (a) => Number(a?.km) >= 100 && !a?.addedViaAIJudge && !a?.addedViaAppeal && !a?.curatorApproved
  );
  if (seeded100.length <= MAX_SEEDED_LYNX_PER_QUESTION) return 100;
  const kept = new Set(seeded100.slice(-MAX_SEEDED_LYNX_PER_QUESTION).map((a) => a.name));
  return kept.has(answer.name) ? 100 : 75;
}

function computeDynamicKm(curatedKm, answerCount, qCounts = {}) {
  const countsArr = Object.values(qCounts).map((n) => Number(n) || 0).filter((n) => n > 0);
  const totalQResponses = countsArr.reduce((sum, n) => sum + n, 0);
  if (totalQResponses <= 0) {
    return { km: curatedKm, isDynamic: false, totalQResponses: 0 };
  }
  const count = Number(answerCount) || 0;

  // #1 Empirical rarity percentile within THIS question's live response distribution.
  // Works fairly on both narrow questions (e.g. 9 islands) and wide ones (e.g. 308 municipalities).
  let morePopularMass = 0;
  let tiedMass = 0;
  for (const c of countsArr) {
    if (c > count) morePopularMass += c;
    else if (c === count) tiedMass += c;
  }
  const empiricalPercentile = count > 0
    ? (morePopularMass + 0.5 * tiedMass) / totalQResponses
    : 1.0;

  // #2 Bayesian shrinkage toward curated prior percentile for small samples
  const priorPercentile = CURATED_KM_PRIOR_PERCENTILE[curatedKm] ?? 0.79;
  const weight = totalQResponses / (totalQResponses + DYNAMIC_PRIOR_WEIGHT);
  const blendedPercentile = (1 - weight) * priorPercentile + weight * empiricalPercentile;

  // Natural bell-curve tier boundaries: ~28% / 24% / 20% / 14% / 12.5% / ~1.5% Lince
  let km = 100;
  if (blendedPercentile < 0.28) km = 10;
  else if (blendedPercentile < 0.52) km = 25;
  else if (blendedPercentile < 0.72) km = 40;
  else if (blendedPercentile < 0.86) km = 55;
  else if (blendedPercentile < 0.985) km = 75;

  // Cap upward promotion to at most +1 tier above curatedKm,
  // and only allow promoting 75 -> 100 once >= 100 real players have answered and 0 picked it.
  const curatedIdx = KM_TIERS.indexOf(curatedKm);
  const dynamicIdx = KM_TIERS.indexOf(km);
  if (curatedIdx >= 0 && dynamicIdx > curatedIdx) {
    let maxIdx = Math.min(KM_TIERS.length - 1, curatedIdx + 1);
    if (curatedKm < 100 && (totalQResponses < 100 || count > 0)) {
      maxIdx = Math.min(maxIdx, KM_TIERS.indexOf(75));
    }
    km = KM_TIERS[Math.min(dynamicIdx, maxIdx)];
  }

  // Never demote a curated 100 km (Lince) answer when 0 or only 1 player has picked it
  if (curatedKm >= 100 && count <= 1) {
    km = 100;
  }

  // "Espertinho!" (Too-Clever trap): a supposedly obscure answer (curated >= 40 km)
  // that >= 12% of real players actually thought of drops fast!
  let isTooClever = false;
  if (totalQResponses >= 15 && curatedKm >= 40 && count >= 2 && count / totalQResponses >= 0.12) {
    km = 15;
    isTooClever = true;
  }

  return { km, isDynamic: true, isTooClever, totalQResponses };
}

const KM_SEAL_KEY = process.env.KM_SEAL_SECRET || 'voltinha-pt-km-seal-2026-v1';

function signKmSeal(journeyId, qIdx, canonicalName, km) {
  return crypto
    .createHmac('sha256', KM_SEAL_KEY)
    .update(`${journeyId}|${qIdx}|${canonicalName}|${km}`)
    .digest('hex')
    .slice(0, 16);
}

function resolveVerifiedKm({ journeyId, qIdx, question = null, matchedAnswer, submitted, qCounts = {}, excludeSelf = false }) {
  const claimedKm = Number(submitted?.km);
  if (
    submitted?.kmSeal &&
    [10, 15, 25, 40, 55, 75, 100].includes(claimedKm) &&
    submitted.kmSeal === signKmSeal(journeyId, qIdx, matchedAnswer.name, claimedKm)
  ) {
    return claimedKm;
  }
  const rawCount = Number(qCounts[matchedAnswer.name] || 0);
  const effectiveCount = excludeSelf ? Math.max(0, rawCount - 1) : rawCount;
  const calibratedKm = question ? getCalibratedCuratedKm(question, matchedAnswer) : matchedAnswer.km;
  return computeDynamicKm(calibratedKm, effectiveCount, qCounts).km;
}

function mergeSeedQuestions(existingQuestions = [], seedQuestions = []) {
  return seedQuestions.map((sq, idx) => {
    const eq = existingQuestions[idx];
    if (eq && (eq.curatorReplaced || eq.sourceSuggestionId || eq.suggestedBy)) {
      if (/parque de campismo/i.test(String(eq.prompt || ''))) {
        const cleaned = (eq.answers || []).map((a) => {
          if (!/cepo verde/i.test(String(a?.name || '')) && Array.isArray(a?.aliases)) {
            const filtered = a.aliases.filter((al) => !/cepo verde/i.test(String(al || '')));
            if (filtered.length !== a.aliases.length) {
              return { ...a, aliases: filtered };
            }
          }
          return a;
        });
        const hasCepoVerde = cleaned.some((a) => /cepo verde/i.test(String(a?.name || '')));
        if (!hasCepoVerde) {
          cleaned.push({
            name: 'Parque de Campismo Cepo Verde',
            aliases: ['Cepo Verde', 'Camping Cepo Verde', 'Parque de Campismo do Cepo Verde'],
            km: 75,
          });
        }
        return { ...eq, answers: cleaned };
      }
      return eq;
    }
    if (!eq || normalizePt(eq.prompt) !== normalizePt(sq.prompt)) return sq;
    const nearMissNorms = new Set((sq.nearMisses || []).map((nm) => normalizePt(nm.text)));
    const mergedAnswers = (eq.answers || []).filter((a) => !nearMissNorms.has(normalizePt(a.name)));
    const byNorm = new Map();
    mergedAnswers.forEach((a, i) => {
      const key = normalizePt(a.name);
      if (key && !byNorm.has(key)) byNorm.set(key, i);
    });

    for (const sa of sq.answers || []) {
      const key = normalizePt(sa.name);
      if (!key) continue;
      if (byNorm.has(key)) {
        const existingIdx = byNorm.get(key);
        const target = mergedAnswers[existingIdx];
        const aliasSet = new Set([...(target.aliases || []), ...(sa.aliases || [])]);
        if (aliasSet.size > 0) {
          mergedAnswers[existingIdx] = { ...target, aliases: Array.from(aliasSet) };
        }
      } else {
        byNorm.set(key, mergedAnswers.length);
        mergedAnswers.push(sa);
      }
    }

    return {
      ...eq,
      ruleNote: sq.ruleNote || eq.ruleNote || '',
      answers: mergedAnswers,
      nearMisses: sq.nearMisses || eq.nearMisses || [],
    };
  });
}

function propagateAnswerToSimilarJourneys(sourceJourneyId, question, newAnswer) {
  const targetTopic = question?.topicTag ? String(question.topicTag).trim() : '';
  const targetPrompt = normalizePt(question?.prompt || '');
  if (!targetTopic && !targetPrompt) return;

  db.collection('journeys')
    .get()
    .then(async (allSnap) => {
      const batch = db.batch();
      let count = 0;
      for (const docSnap of allSnap.docs) {
        if (docSnap.id === String(sourceJourneyId)) continue;
        const other = docSnap.data();
        const oqs = Array.isArray(other.questions) ? [...other.questions] : [];
        let changed = false;
        for (let i = 0; i < oqs.length; i++) {
          const oq = oqs[i];
          if (
            (targetTopic && oq?.topicTag === targetTopic) ||
            (targetPrompt && normalizePt(oq?.prompt || '') === targetPrompt)
          ) {
            if (matchAnswer(oq, newAnswer.name, { relaxedSpelling: Boolean(other.isSub15) }).status !== 'matched') {
              oqs[i] = { ...oq, answers: [...(oq.answers || []), newAnswer] };
              changed = true;
              count++;
            }
          }
        }
        if (changed) batch.update(docSnap.ref, { questions: oqs });
      }
      if (count > 0) {
        await batch.commit();
        invalidateJourneysCache();
      }
    })
    .catch(() => {});
}

async function creditUserRunRetroactively({
  ownerId,
  journeyId,
  qIdx,
  canonicalName,
  submittedText,
  km,
  animal,
}) {
  if (!ownerId || String(ownerId).startsWith('guest_')) return { credited: false, delta: 0 };
  const runRef = db.collection('journeyRuns').doc(`${ownerId}_${journeyId}`);
  const runSnap = await runRef.get();
  if (!runSnap.exists) return { credited: false, delta: 0 };

  const run = runSnap.data();
  const answers = Array.isArray(run.answers) ? [...run.answers] : [];
  const targetIdx = answers.findIndex((a) => Number(a?.questionIndex) === Number(qIdx));
  const resolvedIdx = targetIdx >= 0 ? targetIdx : Number(qIdx);
  const prevAns = answers[resolvedIdx];
  const prevKm = Number(prevAns?.km) || 0;
  if (km <= prevKm) return { credited: false, delta: 0 };

  const delta = km - prevKm;
  answers[resolvedIdx] = {
    ...(prevAns || {}),
    questionIndex: Number(qIdx),
    canonicalName,
    answerText: submittedText || prevAns?.answerText || canonicalName,
    km,
    animalId: animal?.id || getAnimalForKm(km).id,
    matched: true,
    retroactive: true,
  };
  await runRef.update({ answers, totalKm: (Number(run.totalKm) || 0) + delta });

  const profileRef = db.collection('userProfiles').doc(ownerId);
  const pSnap = await profileRef.get();
  if (pSnap.exists) {
    await profileRef.update({ totalKm: (Number(pSnap.data().totalKm) || 0) + delta });
  }

  if (run.isDaily && !run.timerOff) {
    const lbRef = db.collection('leaderboardEntries').doc(ownerId);
    const lbSnap = await lbRef.get();
    if (lbSnap.exists) {
      const lb = lbSnap.data();
      const lbPatch = {
        allTimeKm: (Number(lb.allTimeKm) || 0) + delta,
        updatedAt: new Date().toISOString(),
      };
      if (lb.todayDate && run.dateStr && lb.todayDate === run.dateStr) {
        lbPatch.todayKm = (Number(lb.todayKm) || 0) + delta;
      }
      if (lb.weekKey && run.dateStr && lb.weekKey === getWeekKey(run.dateStr)) {
        lbPatch.weekKm = (Number(lb.weekKm) || 0) + delta;
      }
      if (lb.monthKey && run.dateStr && lb.monthKey === getMonthKey(run.dateStr)) {
        lbPatch.monthKm = (Number(lb.monthKm) || 0) + delta;
      }
      await lbRef.update(lbPatch).catch(() => {});
    }
  }

  const memSnap = await db.collection('leagueMembers').where('ownerId', '==', ownerId).get();
  for (const mDoc of memSnap.docs) {
    const m = mDoc.data();
    await mDoc.ref.update({
      allTimeKm: (Number(m.allTimeKm) || 0) + delta,
      weekKm: (Number(m.weekKm) || 0) + delta,
      monthKm: (Number(m.monthKm) || 0) + delta,
      todayKm: m.todayDate && run.dateStr && m.todayDate === run.dateStr ? (Number(m.todayKm) || 0) + delta : Number(m.todayKm) || 0,
    });
  }

  return { credited: true, delta };
}

async function ensureSeeded() {
  if (seededPromise) return seededPromise;
  seededPromise = (async () => {
    try {
      const snap = await db.collection('journeys').limit(1).get();
      if (!snap.empty) {
        const existingSnap = await db.collection('journeys').select('number', 'theme', 'seedVersion').get();
        const existingMap = new Map(existingSnap.docs.map((d) => [d.id, d.data()]));
        const batch = db.batch();
        let changed = 0;
        for (const j of SEED_JOURNEYS) {
          const cur = existingMap.get(j.id);
          if (!cur) {
            batch.set(db.collection('journeys').doc(j.id), {
              ...j,
              seedVersion: SEED_VERSION,
              answerCounts: {},
              invalidCounts: {},
              totalPlayers: 0,
              createdAt: new Date().toISOString(),
            });
            changed++;
          } else if ((cur.seedVersion || 0) < SEED_VERSION) {
            const fullSnap = await db.collection('journeys').doc(j.id).get();
            const fullData = fullSnap.data() || {};
            const updatePayload = {
              questions: mergeSeedQuestions(fullData.questions, j.questions),
              seedVersion: SEED_VERSION,
            };
            if (typeof j.theme === 'string' && j.theme && fullData.theme !== j.theme) {
              updatePayload.theme = j.theme;
            } else if (typeof fullData.theme === 'string' && fullData.theme.includes('Terriola')) {
              updatePayload.theme = fullData.theme.replaceAll('Terriola', 'Voltinha');
            }
            batch.update(db.collection('journeys').doc(j.id), updatePayload);
            changed++;
          } else if (typeof cur.theme === 'string' && cur.theme.includes('Terriola')) {
            batch.update(db.collection('journeys').doc(j.id), {
              theme: cur.theme.replaceAll('Terriola', 'Voltinha'),
            });
            changed++;
          }
        }
        if (changed > 0) {
          await batch.commit();
          console.log(`Synced ${changed} Voltinha seed journeys (seedVersion=${SEED_VERSION}).`);
        }
        return;
      }

      const batch = db.batch();
      for (const j of SEED_JOURNEYS) {
        batch.set(db.collection('journeys').doc(j.id), {
          ...j,
          seedVersion: SEED_VERSION,
          answerCounts: {},
          invalidCounts: {},
          totalPlayers: 0,
          createdAt: new Date().toISOString(),
        });
      }
      await batch.commit();
      console.log(`Seeded ${SEED_JOURNEYS.length} Voltinha journeys to Firestore (${firebaseConfig.firestoreDatabaseId}).`);
    } catch (err) {
      seededPromise = null;
      console.error('Failed to seed journeys:', err.message);
      throw err;
    }
  })();
  return seededPromise;
}

// Auth middleware
async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token) {
      try {
        req.user = await adminAuth.verifyIdToken(token);
      } catch {
        req.user = null;
      }
    }
  }
  next();
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Autenticação necessária. Inicia sessão com a tua conta Google.' });
  }
  const token = header.slice(7).trim();
  try {
    req.user = await adminAuth.verifyIdToken(token);
    return next();
  } catch {
    return res.status(401).json({ error: 'Sessão inválida ou expirada. Volta a iniciar sessão.' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user?.email || !ADMIN_EMAILS.has(req.user.email.toLowerCase())) {
    return res.status(403).json({ error: 'Acesso reservado à curadoria da Voltinha.' });
  }
  return next();
}

function stripAnswers(journey) {
  const route = getRouteById(journey.routeId);
  return {
    id: journey.id,
    number: journey.number,
    badgeLabel: journey.badgeLabel || '',
    isSpecial: Boolean(journey.isSpecial),
    isSub15: Boolean(journey.isSub15),
    dateStr: journey.dateStr,
    routeId: journey.routeId,
    route,
    theme: journey.theme || route.name,
    themeEn: journey.themeEn || '',
    isAbroad: Boolean(journey.isAbroad),
    totalPlayers: journey.totalPlayers || 0,
    questions: (journey.questions || []).map((q, index) => ({
      index,
      category: q.category,
      prompt: q.prompt,
      promptEn: q.promptEn || '',
      ruleNote: q.ruleNote,
      ruleNoteEn: q.ruleNoteEn || '',
      suggestedBy: q.suggestedBy || '',
      answerCount: (q.answers || []).length,
    })),
  };
}

const JOURNEY_EN_INFLIGHT = new Map();

async function ensureJourneyEnglish(journey) {
  if (!journey?.id || !Array.isArray(journey.questions) || journey.questions.length === 0) {
    return journey;
  }
  const alreadyTranslated = journey.questions.every((q) => Boolean(q?.promptEn));
  if (alreadyTranslated) return journey;

  const inflight = JOURNEY_EN_INFLIGHT.get(journey.id);
  if (inflight) return inflight;

  const task = (async () => {
    try {
      const translated = await translateJourneyQuestionsToEnglish({
        theme: journey.theme || '',
        questions: journey.questions,
      });
      if (!translated) return journey;

      const byIdx = new Map(translated.questions.map((item) => [item.i, item]));
      const nextQuestions = journey.questions.map((q, idx) => {
        const hit = byIdx.get(idx);
        if (!hit?.promptEn) return q;
        return {
          ...q,
          promptEn: hit.promptEn,
          ruleNoteEn: hit.ruleNoteEn || q.ruleNoteEn || '',
        };
      });
      const nextThemeEn = translated.themeEn || journey.themeEn || '';
      const updated = { ...journey, themeEn: nextThemeEn, questions: nextQuestions };

      // Persist once to Firestore so future EN requests resolve in 0ms
      db.collection('journeys')
        .doc(journey.id)
        .update({ themeEn: nextThemeEn, questions: nextQuestions })
        .then(() => invalidateJourneysCache())
        .catch(() => {});

      return updated;
    } catch {
      return journey;
    } finally {
      JOURNEY_EN_INFLIGHT.delete(journey.id);
    }
  })();

  JOURNEY_EN_INFLIGHT.set(journey.id, task);
  return task;
}

function buildPublicRoomState(room, journey) {
  const route = getRouteById(room.routeId || journey?.routeId);
  const qIndex = room.currentQuestionIndex ?? 0;
  const q = journey?.questions?.[qIndex];
  const playersArr = Object.entries(room.players || {}).map(([id, p]) => ({
    id,
    name: p.name,
    totalKm: p.totalKm || 0,
    currentAnswer: p.answers?.[String(qIndex)] || null,
    answers: p.answers || {},
  }));
  playersArr.sort((a, b) => b.totalKm - a.totalKm || a.name.localeCompare(b.name, 'pt'));

  return {
    roomCode: room.roomCode,
    journeyId: room.journeyId,
    journeyTitle: room.journeyTitle,
    routeId: room.routeId,
    route,
    status: room.status,
    currentQuestionIndex: qIndex,
    totalQuestions: journey?.questions?.length || 7,
    questionStartedAt: room.questionStartedAt || null,
    currentQuestion: q
      ? {
          index: qIndex,
          category: q.category,
          prompt: q.prompt,
          ruleNote: q.ruleNote,
          suggestedBy: q.suggestedBy || '',
          // Reveal top answers only in reveal/finished states
          rarestExamples:
            room.status === 'reveal' || room.status === 'finished'
              ? (q.answers || [])
                  .filter((a) => a.km >= 75)
                  .slice(0, 6)
                  .map((a) => ({ name: a.name, km: a.km }))
              : undefined,
        }
      : null,
    players: playersArr,
  };
}

const app = express();
app.use((req, res, next) => {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (
    host === 'www.voltinha.pt' &&
    (req.method === 'GET' || req.method === 'HEAD') &&
    !req.path.startsWith('/api/')
  ) {
    return res.redirect(301, `https://voltinha.pt${req.originalUrl}`);
  }
  return next();
});
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'voltinha', database: firebaseConfig.firestoreDatabaseId });
});

const PUBLIC_CONFIG_CACHE_TTL_MS = 5 * 60 * 1000;
let publicConfigCacheData = null;
let publicConfigCacheAt = 0;
let publicConfigCacheInFlight = null;

function invalidatePublicConfigCache() {
  publicConfigCacheData = null;
  publicConfigCacheAt = 0;
}

function buildPublicConfigResponse(stored = {}) {
  return {
    adsenseClient: stored.adsenseClient || process.env.ADSENSE_CLIENT || 'ca-pub-6640802829199496',
    adsenseSlot: stored.adsenseSlot || process.env.ADSENSE_SLOT || '',
    ga4MeasurementId: stored.ga4MeasurementId || process.env.GA4_MEASUREMENT_ID || 'GTM-W4VMLM8Q',
    fcmVapidKey: stored.fcmVapidKey || process.env.FCM_VAPID_KEY || '',
    whatsappChannelUrl: stored.whatsappChannelUrl || process.env.WHATSAPP_CHANNEL_URL || '',
    bicaUrl: stored.bicaUrl || process.env.BICA_URL || '',
    mbwayNote: stored.mbwayNote || process.env.MBWAY_NOTE || '',
    sponsorName: stored.sponsorName || '',
    sponsorTagline: stored.sponsorTagline || '',
    sponsorUrl: stored.sponsorUrl || '',
    percentThreshold: PERCENT_THRESHOLD,
  };
}

async function getPublicAppConfig(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && publicConfigCacheData && now - publicConfigCacheAt < PUBLIC_CONFIG_CACHE_TTL_MS) {
    return publicConfigCacheData;
  }
  if (!forceRefresh && publicConfigCacheInFlight) {
    return publicConfigCacheInFlight;
  }
  const reqPromise = db
    .collection('appConfig')
    .doc('public')
    .get()
    .then((snap) => {
      const cfg = buildPublicConfigResponse(snap.exists ? snap.data() : {});
      publicConfigCacheData = cfg;
      publicConfigCacheAt = Date.now();
      return cfg;
    })
    .finally(() => {
      if (publicConfigCacheInFlight === reqPromise) {
        publicConfigCacheInFlight = null;
      }
    });
  publicConfigCacheInFlight = reqPromise;
  return reqPromise;
}

function pickSub15JourneyForDate(allJourneys, todayLisbonStr) {
  const sub15Pool = (allJourneys || [])
    .filter((j) => j.isSub15 && !j.isThemedPack)
    .sort((a, b) => (a.number || 0) - (b.number || 0));
  if (sub15Pool.length === 0) return null;
  const dayIndex = Math.floor(Date.parse(`${todayLisbonStr}T00:00:00Z`) / 86400000);
  return sub15Pool[((dayIndex % sub15Pool.length) + sub15Pool.length) % sub15Pool.length];
}

app.get('/api/config', async (_req, res) => {
  try {
    const cfg = await getPublicAppConfig();
    return res.json(cfg);
  } catch (err) {
    console.error('GET /api/config error:', err);
    return res.json(buildPublicConfigResponse({}));
  }
});

// Fast geo hint for first-visit language prompt (no raw IP persisted)
app.get('/api/locale-hint', async (req, res) => {
  try {
    const tz = String(req.query.tz || '').trim().slice(0, 64);
    const geo = await resolveGeoForRequest(req, tz);
    const countryCode = String(geo?.countryCode || 'PT').toUpperCase();
    const isPortugal = countryCode === 'PT' || countryCode === 'XX';
    return res.json({
      countryCode,
      suggestLanguagePrompt: !isPortugal,
    });
  } catch {
    return res.json({ countryCode: 'XX', suggestLanguagePrompt: false });
  }
});

// Get today's journey (strict Europe/Lisbon midnight rollover; supports ?mode=sub15&lang=en)
app.get('/api/journeys/today', optionalAuth, async (req, res) => {
  try {
    const { todayLisbonStr, todayJourney, upcomingJourneys, all: allJourneys } = await getLisbonPartition();
    const isSub15Mode = String(req.query.mode || '').toLowerCase() === 'sub15';
    const wantEn = String(req.query.lang || '').toLowerCase() === 'en';
    let journey = todayJourney;

    if (isSub15Mode) {
      const sub15 = pickSub15JourneyForDate(allJourneys, todayLisbonStr);
      if (sub15) journey = sub15;
    }

    if (!journey) {
      return res.status(404).json({ error: 'Nenhuma jornada disponível.' });
    }

    if (wantEn) {
      journey = await ensureJourneyEnglish(journey);
    }

    let existingRun = null;
    let newlyApprovedAppeals = [];
    if (req.user) {
      const [runSnap, appealsSnap] = await Promise.all([
        db.collection('journeyRuns').doc(`${req.user.uid}_${journey.id}`).get(),
        db
          .collection('answerAppeals')
          .where('ownerId', '==', req.user.uid)
          .where('status', '==', 'approved')
          .where('notified', '==', false)
          .limit(5)
          .get(),
      ]);
      if (runSnap.exists) {
        existingRun = runSnap.data();
      }
      newlyApprovedAppeals = appealsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }

    return res.json({
      journey: stripAnswers(journey),
      existingRun,
      newlyApprovedAppeals,
      todayLisbonStr,
      msUntilLisbonMidnight: getMsUntilLisbonMidnight(),
      upcomingScheduledCount: upcomingJourneys.length,
      isAdmin: Boolean(req.user?.email && ADMIN_EMAILS.has(req.user.email.toLowerCase())),
    });
  } catch (err) {
    console.error('GET /api/journeys/today error:', err);
    return res.status(500).json({ error: 'Erro ao carregar a jornada de hoje.' });
  }
});

// Mark approved appeals as notified
app.post('/api/appeals/ack', requireAuth, async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 10) : [];
    const batch = db.batch();
    for (const id of ids) {
      const ref = db.collection('answerAppeals').doc(String(id));
      const snap = await ref.get();
      if (snap.exists && snap.data().ownerId === req.user.uid) {
        batch.update(ref, { notified: true });
      }
    }
    await batch.commit();
    return res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/appeals/ack error:', err);
    return res.status(500).json({ error: 'Erro ao atualizar notificações.' });
  }
});

// List visible archive journeys (excludes future scheduled journeys until Lisbon midnight)
app.get('/api/journeys', optionalAuth, async (req, res) => {
  try {
    const { todayJourney, allVisibleJourneys } = await getLisbonPartition();
    const completedIds = new Set();
    if (req.user) {
      const runsSnap = await db.collection('journeyRuns').where('ownerId', '==', req.user.uid).get();
      for (const r of runsSnap.docs) {
        completedIds.add(r.data().journeyId);
      }
    }

    const list = allVisibleJourneys.map((data) => {
      const route = getRouteById(data.routeId);
      return {
        id: data.id,
        number: data.number,
        badgeLabel: data.badgeLabel || '',
        isSpecial: Boolean(data.isSpecial),
        isSub15: Boolean(data.isSub15),
        dateStr: data.dateStr,
        routeId: data.routeId,
        routeName: route.name,
        theme: data.theme || route.name,
        themeEn: data.themeEn || '',
        isAbroad: Boolean(data.isAbroad),
        isToday: todayJourney ? data.id === todayJourney.id : false,
        totalPlayers: data.totalPlayers || 0,
        completed: completedIds.has(data.id),
      };
    });

    return res.json({ journeys: list });
  } catch (err) {
    console.error('GET /api/journeys error:', err);
    return res.status(500).json({ error: 'Erro ao carregar o arquivo.' });
  }
});

// Load a specific archive/special journey to play (Special, Sub-15 & 1v1 challenges open to guests; archive requires sign-in)
app.get('/api/journeys/:id/play', optionalAuth, async (req, res) => {
  try {
    const todayLisbonStr = getLisbonDateStr();
    const wantEn = String(req.query.lang || '').toLowerCase() === 'en';
    await ensureSeeded();
    const ref = db.collection('journeys').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Jornada não encontrada.' });
    }
    let journey = { id: snap.id, ...snap.data() };
    if (!journey.isSub15 && (journey.dateStr || '') > todayLisbonStr) {
      return res.status(403).json({ error: 'Esta jornada só abre à meia-noite de Lisboa na data agendada.' });
    }
    const isChallengePlay = Boolean(req.query.challenge);
    const isPartyPlay = req.query.party === '1';
    if (!req.user && !journey.isSpecial && !journey.isSub15 && !isChallengePlay && !isPartyPlay) {
      return res.status(401).json({ error: 'Inicia sessão com Google para jogar jornadas do arquivo.' });
    }
    if (wantEn) {
      journey = await ensureJourneyEnglish(journey);
    }
    let existingRun = null;
    if (req.user) {
      const runSnap = await db.collection('journeyRuns').doc(`${req.user.uid}_${journey.id}`).get();
      if (runSnap.exists) existingRun = runSnap.data();
    }
    return res.json({
      journey: stripAnswers(journey),
      existingRun,
    });
  } catch (err) {
    console.error('GET /api/journeys/:id/play error:', err);
    return res.status(500).json({ error: 'Erro ao abrir jornada do arquivo.' });
  }
});

// Validate a single answer server-side
app.post('/api/journeys/:id/check', optionalAuth, async (req, res) => {
  try {
    const todayLisbonStr = getLisbonDateStr();
    await ensureSeeded();
    const { questionIndex, answer } = req.body || {};
    const qIdx = Number(questionIndex);
    if (!Number.isInteger(qIdx) || qIdx < 0 || qIdx > 6) {
      return res.status(400).json({ error: 'Índice de pergunta inválido.' });
    }
    if (typeof answer !== 'string' || !answer.trim()) {
      return res.status(400).json({ error: 'Escreve uma resposta.' });
    }

    const ref = db.collection('journeys').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Jornada não encontrada.' });
    }
    const journey = snap.data();
    if (!journey.isSub15 && (journey.dateStr || '') > todayLisbonStr) {
      return res.status(403).json({ error: 'Esta jornada ainda não abriu.' });
    }
    const question = journey.questions?.[qIdx];
    if (!question) {
      return res.status(404).json({ error: 'Pergunta não encontrada.' });
    }

    const result = matchAnswer(question, answer, { relaxedSpelling: Boolean(journey.isSub15) });

    if (result.status === 'matched') {
      const counts = journey.answerCounts?.[String(qIdx)] || {};
      const otherCount = counts[result.answer.name] || 0;
      const dyn = computeDynamicKm(getCalibratedCuratedKm(question, result.answer), otherCount, counts);
      const animal = getAnimalForKm(dyn.km);
      const totalPlayers = journey.totalPlayers || 0;
      const percent =
        totalPlayers >= PERCENT_THRESHOLD
          ? Number((((otherCount + 1) / (totalPlayers + 1)) * 100).toFixed(1))
          : null;
      return res.json({
        status: 'matched',
        canonicalName: result.answer.name,
        km: dyn.km,
        kmSeal: signKmSeal(req.params.id, qIdx, result.answer.name, dyn.km),
        isDynamicKm: dyn.isDynamic,
        animal,
        otherCount,
        totalPlayers,
        percent,
        percentThreshold: PERCENT_THRESHOLD,
      });
    }

    if (result.status === 'no_match') {
      const normInvalid = answer.trim().slice(0, 60);
      const key = normalizePt(normInvalid);
      const isLiveAiCandidate =
        key &&
        key.length >= 2 &&
        key.length <= 52 &&
        !/^\d+$/.test(key) &&
        !/(.)\1{3,}/.test(key);

      // 1. Live AI Judge fallback (~500-900ms, + Google Search verification when uncertain)
      // Allowed for signed-in users, App Check verified clients, or guests within per-IP rate limit
      if (isLiveAiCandidate) {
        const appCheck = req.user ? { ok: true } : await verifyAppCheckRequest(req);
        const canRunLiveAi = Boolean(req.user) || appCheck.ok || allowGuestLiveAi(req);
        const aiRes = canRunLiveAi
          ? await judgeDailyAnswerLive({
              prompt: question.prompt,
              ruleNote: question.ruleNote || '',
              category: question.category || '',
              existingSample: (question.answers || []).slice(0, 10).map((a) => a.name),
              submittedText: normInvalid,
              isSub15: Boolean(journey.isSub15),
            })
          : { evaluated: false, valid: false };

        if (aiRes?.evaluated && aiRes?.valid && aiRes.canonicalName) {
          const canonical = aiRes.canonicalName;
          const existingMatch = matchAnswer(question, canonical, {
            relaxedSpelling: Boolean(journey.isSub15),
          });

          let finalName = canonical;
          let baseKm = aiRes.km || 75;

          if (existingMatch.status === 'matched' && existingMatch.answer) {
            // Canonical answer already exists (e.g. "Póvoa do Lanhoso" -> "Póvoa de Lanhoso"):
            // reuse existing answer & quietly learn the player's spelling as an alias.
            finalName = existingMatch.answer.name;
            baseKm = existingMatch.answer.km || baseKm;
            const normCanon = normalizePt(finalName);
            if (key !== normCanon) {
              const updatedQuestions = (journey.questions || []).map((qItem, idx) => {
                if (idx !== qIdx) return qItem;
                const updatedAns = (qItem.answers || []).map((a) => {
                  if (a.name !== finalName) return a;
                  const existingAliases = Array.isArray(a.aliases) ? a.aliases : [];
                  if (existingAliases.some((al) => normalizePt(al) === key)) return a;
                  return { ...a, aliases: [...existingAliases, normInvalid] };
                });
                return { ...qItem, answers: updatedAns };
              });
              ref.update({ questions: updatedQuestions }).catch(() => {});
              invalidateJourneysCache();
            }
          } else {
            // Brand-new valid rare answer: persist to this journey + propagate asynchronously
            const aliases = key !== normalizePt(canonical) ? [normInvalid] : [];
            const newAnswer = {
              name: canonical,
              ...(aliases.length > 0 ? { aliases } : {}),
              km: baseKm,
              addedViaAIJudge: true,
              approvedAt: new Date().toISOString(),
            };
            const updatedQuestions = (journey.questions || []).map((qItem, idx) =>
              idx === qIdx
                ? { ...qItem, answers: [...(qItem.answers || []), newAnswer] }
                : qItem
            );
            await ref.update({ questions: updatedQuestions }).catch(() => {});
            invalidateJourneysCache();
            propagateAnswerToSimilarJourneys(req.params.id, question, newAnswer);

            db.collection('radarLearningLog')
              .add({
                journeyId: String(req.params.id),
                qIdx,
                topicTag: question.topicTag || null,
                prompt: question.prompt || '',
                text: canonical,
                submittedText: normInvalid,
                action: 'ai_live_approved',
                km: baseKm,
                reason: aiRes.reason || '',
                createdAt: new Date().toISOString(),
              })
              .catch(() => {});
          }

          const counts = journey.answerCounts?.[String(qIdx)] || {};
          const otherCount = counts[finalName] || 0;
          const dyn = computeDynamicKm(baseKm, otherCount, counts);
          const animal = getAnimalForKm(dyn.km);
          const totalPlayers = journey.totalPlayers || 0;
          const percent =
            totalPlayers >= PERCENT_THRESHOLD
              ? Number((((otherCount + 1) / (totalPlayers + 1)) * 100).toFixed(1))
              : null;

          return res.json({
            status: 'matched',
            canonicalName: finalName,
            km: dyn.km,
            kmSeal: signKmSeal(req.params.id, qIdx, finalName, dyn.km),
            isDynamicKm: dyn.isDynamic,
            aiApproved: true,
            animal,
            otherCount,
            totalPlayers,
            percent,
            percentThreshold: PERCENT_THRESHOLD,
          });
        }
      }

      // 2. Track invalid tries for "O que Portugal disse" & auto-learn consensus answers (>= 5 tries)
      if (normInvalid.length >= 2) {
        if (key) {
          const invalidCounts = journey.invalidCounts || {};
          const qInvalids = { ...(invalidCounts[String(qIdx)] || {}) };
          qInvalids[normInvalid] = (qInvalids[normInvalid] || 0) + 1;
          invalidCounts[String(qIdx)] = qInvalids;

          // Sum tries across case, accent, and singular/plural variants (e.g. "croquete" + "croquetes")
          const singularKey = singularizePhrasePt(key);
          let totalNormTries = 0;
          const matchingRawKeys = [];
          for (const [k, cnt] of Object.entries(qInvalids)) {
            const kNorm = normalizePt(k);
            if (kNorm === key || singularizePhrasePt(kNorm) === singularKey) {
              totalNormTries += Number(cnt) || 0;
              matchingRawKeys.push(k);
            }
          }

          const isCleanCandidate =
            key.length >= 3 &&
            key.length <= 48 &&
            !/^\d+$/.test(key) &&
            !/(.)\1{3,}/.test(key);

          if (totalNormTries >= 5 && isCleanCandidate) {
            const displayName = normInvalid
              .split(/\s+/)
              .map((w) => (w.length > 2 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()))
              .join(' ');
            const finalName = displayName.charAt(0).toUpperCase() + displayName.slice(1);
            const promotedAnswer = {
              name: finalName,
              aliases: Array.from(new Set([key, singularKey].filter(Boolean))),
              km: 55,
              communityLearned: true,
            };
            const updatedQuestions = (journey.questions || []).map((qItem, idx) =>
              idx === qIdx
                ? { ...qItem, answers: [...(qItem.answers || []), promotedAnswer] }
                : qItem
            );
            for (const mk of matchingRawKeys) delete qInvalids[mk];
            invalidCounts[String(qIdx)] = qInvalids;
            await ref.update({ questions: updatedQuestions, invalidCounts }).catch(() => {});

            const counts = journey.answerCounts?.[String(qIdx)] || {};
            const otherCount = counts[finalName] || 0;
            const dyn = computeDynamicKm(promotedAnswer.km, otherCount, counts);
            const animal = getAnimalForKm(dyn.km);
            const totalPlayers = journey.totalPlayers || 0;
            return res.json({
              status: 'matched',
              canonicalName: finalName,
              km: dyn.km,
              kmSeal: signKmSeal(req.params.id, qIdx, finalName, dyn.km),
              isDynamicKm: dyn.isDynamic,
              communityLearned: true,
              animal,
              otherCount,
              totalPlayers,
              percent: null,
              percentThreshold: PERCENT_THRESHOLD,
            });
          }

          ref.update({ invalidCounts }).catch(() => {});
        }
      }
    }

    return res.json(result);
  } catch (err) {
    console.error('POST /api/journeys/:id/check error:', err);
    return res.status(500).json({ error: 'Erro ao validar resposta.' });
  }
});

// Reveal full answer list + "O que Portugal disse"
app.get('/api/journeys/:id/reveal', optionalAuth, async (req, res) => {
  try {
    const { todayLisbonStr, todayJourney } = await getLisbonPartition();
    const latestId = todayJourney?.id || TODAY_JOURNEY_ID;

    const snap = await db.collection('journeys').doc(req.params.id).get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Jornada não encontrada.' });
    }
    const journey = { id: snap.id, ...snap.data() };
    if ((journey.dateStr || '') > todayLisbonStr) {
      return res.status(403).json({ error: 'Esta jornada só abre à meia-noite de Lisboa na data agendada.' });
    }

    // Prevent spoiling today's answers unless finished
    const isToday = journey.id === latestId;
    if (isToday && req.query.finished !== '1') {
      if (!req.user) {
        return res.status(403).json({ error: 'Completa primeiro a jornada de hoje para ver as respostas!' });
      }
      const runSnap = await db.collection('journeyRuns').doc(`${req.user.uid}_${journey.id}`).get();
      if (!runSnap.exists) {
        return res.status(403).json({ error: 'Completa primeiro a jornada de hoje para ver as respostas!' });
      }
    }

    const answerCounts = journey.answerCounts || {};
    const invalidCounts = journey.invalidCounts || {};

    let rarestCandidates = [];
    let mostPopular = null;
    let mostTriedInvalid = null;

    const questions = (journey.questions || []).map((q, qIdx) => {
      const qCounts = answerCounts[String(qIdx)] || {};
      const qInvalids = invalidCounts[String(qIdx)] || {};

      for (const [txt, cnt] of Object.entries(qInvalids)) {
        if (!mostTriedInvalid || cnt > mostTriedInvalid.count) {
          mostTriedInvalid = { text: txt, count: cnt, questionIndex: qIdx, prompt: q.prompt };
        }
      }

      const totalPlayers = journey.totalPlayers || 0;
      const sortedAnswers = [...(q.answers || [])]
        .map((a) => {
          const count = qCounts[a.name] || 0;
          const dyn = computeDynamicKm(getCalibratedCuratedKm(q, a), count, qCounts);
          const effectiveKm = dyn.km;
          const percent =
            totalPlayers >= PERCENT_THRESHOLD
              ? Number(((count / totalPlayers) * 100).toFixed(1))
              : null;
          if (count > 0) {
            if (!mostPopular || count > mostPopular.count) {
              mostPopular = { name: a.name, count, percent, km: effectiveKm, questionIndex: qIdx, prompt: q.prompt };
            }
            const cand = { name: a.name, count, percent, km: effectiveKm, questionIndex: qIdx, prompt: q.prompt };
            if (rarestCandidates.length === 0) {
              rarestCandidates = [cand];
            } else {
              const best = rarestCandidates[0];
              if (effectiveKm > best.km || (effectiveKm === best.km && count < best.count)) {
                rarestCandidates = [cand];
              } else if (effectiveKm === best.km && count === best.count) {
                rarestCandidates.push(cand);
              }
            }
          }
          return {
            name: a.name,
            aliases: a.aliases || [],
            km: effectiveKm,
            isDynamicKm: dyn.isDynamic,
            animal: getAnimalForKm(effectiveKm),
            count,
            percent,
          };
        })
        .sort((a, b) => a.km - b.km || b.count - a.count || a.name.localeCompare(b.name, 'pt'));

      return {
        index: qIdx,
        category: q.category,
        prompt: q.prompt,
        ruleNote: q.ruleNote,
        suggestedBy: q.suggestedBy || '',
        answers: sortedAnswers,
      };
    });

    let rarestSighting = rarestCandidates[0] || null;

    // Build score distribution using the EXACT same deduplicated player pool & division as GET /api/leagues/global
    let scoreDistribution = [];
    try {
      const isSub15Journey = Boolean(journey.isSub15);
      const isTodayPool = journey.id === latestId || (isSub15Journey && journey.date === todayLisbonStr);
      const [runsSnap, lbOptedSnap] = await Promise.all([
        db.collection('journeyRuns').where('journeyId', '==', journey.id).limit(400).get(),
        isTodayPool
          ? db.collection('leaderboardEntries').where('optedIn', '==', true).limit(400).get()
          : Promise.resolve(null),
      ]);

      const lbNickById = new Map();
      const poolById = new Map();

      if (lbOptedSnap) {
        for (const d of lbOptedSnap.docs) {
          const p = d.data();
          const ownerKey = p.ownerId || d.id;
          if (p.nickname) lbNickById.set(ownerKey, p.nickname);
          const km = isSub15Journey
            ? (p.sub15TodayDate === todayLisbonStr ? Number(p.sub15TodayKm) || 0 : 0)
            : (p.todayDate === todayLisbonStr ? Number(p.todayKm) || 0 : 0);
          if (km > 0) {
            poolById.set(ownerKey, {
              id: ownerKey,
              nickname: p.nickname || '',
              isGuest: Boolean(p.isGuest),
              todayKm: km,
              allTimeKm: isSub15Journey ? Number(p.sub15AllTimeKm) || km : Number(p.allTimeKm) || km,
            });
          }
        }
      }

      // Map `${qIdx}|${canonicalName}` -> earliest ownerId from journeyRuns
      const runSpotters = new Map();
      for (const d of runsSnap.docs) {
        const r = d.data();
        const ownerKey = r.ownerId || d.id;
        if (!r.timerOff && typeof r.totalKm === 'number' && r.totalKm > 0) {
          const prev = poolById.get(ownerKey);
          if (!prev) {
            poolById.set(ownerKey, {
              id: ownerKey,
              nickname: lbNickById.get(ownerKey) || r.nickname || '',
              isGuest: Boolean(r.isGuest || String(ownerKey).startsWith('guest_')),
              todayKm: r.totalKm,
              allTimeKm: r.totalKm,
            });
          } else if (r.totalKm > prev.todayKm) {
            prev.todayKm = r.totalKm;
          }
        }
        if (r.ownerId && Array.isArray(r.answers)) {
          const completedAt = r.completedAt || '';
          for (let qi = 0; qi < r.answers.length; qi++) {
            const ans = r.answers[qi];
            if (ans?.matched && ans?.canonicalName) {
              const key = `${qi}|${ans.canonicalName}`;
              const prev = runSpotters.get(key);
              if (!prev || String(completedAt).localeCompare(String(prev.completedAt)) < 0) {
                runSpotters.set(key, { ownerId: r.ownerId, completedAt });
              }
            }
          }
        }
      }

      // Deduplicate by canonical normalized nickname (identical rule to GET /api/leagues/global)
      const dedupByName = new Map();
      for (const p of poolById.values()) {
        const key = normalizePt(String(p.nickname || '').replace(/\s+/g, ' ').trim()) || p.id;
        const prev = dedupByName.get(key);
        if (!prev) {
          dedupByName.set(key, p);
        } else {
          const prevScore = (prev.isGuest ? 0 : 1e9) + (prev.todayKm || 0) * 1e4 + (prev.allTimeKm || 0);
          const curScore = (p.isGuest ? 0 : 1e9) + (p.todayKm || 0) * 1e4 + (p.allTimeKm || 0);
          if (curScore > prevScore) dedupByName.set(key, p);
        }
      }
      scoreDistribution = Array.from(dedupByName.values()).map((p) => p.todayKm);

      // Include anonymous guest scores (recorded via /record-guest) so daily percentile
      // and player count reflect ALL players who finished today, not only ranked accounts.
      const guestScoresMap = journey.guestScores && typeof journey.guestScores === 'object' ? journey.guestScores : null;
      if (guestScoresMap) {
        for (const kmVal of Object.values(guestScoresMap)) {
          const n = Number(kmVal);
          if (Number.isFinite(n) && n > 0 && n <= 700) {
            scoreDistribution.push(Math.round(n));
          }
        }
      }

      if (rarestCandidates.length > 0) {
        let chosen = null;
        for (const cand of rarestCandidates) {
          const storedSpotter =
            journey.answerSpotters?.[String(cand.questionIndex)]?.[cand.name] || '';
          if (storedSpotter) {
            chosen = { ...cand, spottedBy: storedSpotter };
            break;
          }
          const runHit = runSpotters.get(`${cand.questionIndex}|${cand.name}`);
          if (runHit?.ownerId) {
            let nick = lbNickById.get(runHit.ownerId) || '';
            if (!nick) {
              const profSnap = await db.collection('userProfiles').doc(runHit.ownerId).get().catch(() => null);
              if (profSnap?.exists) {
                const pd = profSnap.data();
                nick = pd?.nickname || (pd?.email ? pd.email.split('@')[0] : '') || '';
              }
            }
            if (nick) {
              chosen = { ...cand, spottedBy: nick };
              break;
            }
          }
        }
        rarestSighting = chosen || rarestCandidates[0];
      }
    } catch {
      scoreDistribution = [];
    }

    return res.json({
      journey: {
        id: journey.id,
        number: journey.number,
        dateStr: journey.dateStr,
        routeId: journey.routeId,
        route: getRouteById(journey.routeId),
        theme: journey.theme,
        isAbroad: Boolean(journey.isAbroad),
        totalPlayers: journey.totalPlayers || 0,
        percentThreshold: PERCENT_THRESHOLD,
      },
      questions,
      scoreDistribution,
      whatPortugalSaid: {
        rarestSighting,
        mostPopular,
        mostTriedInvalid,
      },
    });
  } catch (err) {
    console.error('GET /api/journeys/:id/reveal error:', err);
    return res.status(500).json({ error: 'Erro ao carregar respostas.' });
  }
});

// Record anonymous guest answers into answerCounts (deduped per sessionId + journeyId) so all players feed dynamic rarity
const RECORDED_GUEST_RUNS = new Set();
app.post('/api/journeys/:id/record-guest', async (req, res) => {
  try {
    const rawSid = String(req.body?.sessionId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawSid)) {
      return res.status(400).json({ error: 'Invalid sessionId' });
    }
    const rawGuestId = String(req.body?.guestId || '').trim();
    const cleanGuestId = /^vg_[a-zA-Z0-9_-]{8,48}$/.test(rawGuestId) ? rawGuestId : '';
    const dedupeKey = `${rawSid}:${req.params.id}`;
    if (RECORDED_GUEST_RUNS.has(dedupeKey)) {
      if (cleanGuestId) {
        db.collection('journeys')
          .doc(req.params.id)
          .update({ [`playedGuests.${cleanGuestId}`]: true })
          .catch(() => {});
      }
      return res.json({ ok: true, alreadyRecorded: true });
    }
    const journeyRef = db.collection('journeys').doc(req.params.id);
    const journeySnap = await journeyRef.get();
    if (!journeySnap.exists) {
      return res.status(404).json({ error: 'Jornada não encontrada.' });
    }
    const journey = { id: journeySnap.id, ...journeySnap.data() };
    if (journey.guestScores && typeof journey.guestScores[rawSid] === 'number') {
      RECORDED_GUEST_RUNS.add(dedupeKey);
      if (cleanGuestId && !journey.playedGuests?.[cleanGuestId]) {
        journeyRef.update({ [`playedGuests.${cleanGuestId}`]: true }).catch(() => {});
      }
      return res.json({ ok: true, alreadyRecorded: true });
    }
    const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers.slice(0, 7) : [];
    const updatedAnswerCounts = { ...(journey.answerCounts || {}) };

    let matchedAny = false;
    let guestTotalKm = 0;
    for (let i = 0; i < (journey.questions || []).length; i++) {
      const q = journey.questions[i];
      const submitted = rawAnswers[i];
      const text = typeof submitted?.answerText === 'string' ? submitted.answerText : '';
      const matched = text ? matchAnswer(q, text, { relaxedSpelling: Boolean(journey.isSub15) }) : { status: 'no_match' };
      if (matched.status === 'matched') {
        matchedAny = true;
        const qMap = { ...(updatedAnswerCounts[String(i)] || {}) };
        qMap[matched.answer.name] = (qMap[matched.answer.name] || 0) + 1;
        updatedAnswerCounts[String(i)] = qMap;
        guestTotalKm += resolveVerifiedKm({
          journeyId: journey.id,
          qIdx: i,
          matchedAnswer: matched.answer,
          submitted,
          qCounts: journey.answerCounts?.[String(i)] || {},
        });
      }
    }

    if (RECORDED_GUEST_RUNS.size > 10000) RECORDED_GUEST_RUNS.clear();
    RECORDED_GUEST_RUNS.add(dedupeKey);

    if (matchedAny || cleanGuestId) {
      const updatePatch = {};
      if (matchedAny) {
        updatePatch.answerCounts = updatedAnswerCounts;
        updatePatch.totalPlayers = (journey.totalPlayers || 0) + 1;
        if (guestTotalKm > 0) {
          updatePatch[`guestScores.${rawSid}`] = guestTotalKm;
        }
      }
      if (cleanGuestId) {
        updatePatch[`playedGuests.${cleanGuestId}`] = true;
      }
      await journeyRef.update(updatePatch);
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/journeys/:id/record-guest error:', err);
    return res.status(500).json({ error: 'Erro ao registar estatísticas.' });
  }
});

// Complete and persist a journey run (server-verified scores + streaks + rest days + leagues + global leaderboard)
app.post('/api/journeys/:id/complete', requireAuth, async (req, res) => {
  try {
    const { todayLisbonStr, todayJourney } = await getLisbonPartition();
    const uid = req.user.uid;
    const journeyRef = db.collection('journeys').doc(req.params.id);
    const journeySnap = await journeyRef.get();
    if (!journeySnap.exists) {
      return res.status(404).json({ error: 'Jornada não encontrada.' });
    }
    const journey = { id: journeySnap.id, ...journeySnap.data() };
    if (!journey.isSub15 && (journey.dateStr || '') > todayLisbonStr) {
      return res.status(403).json({ error: 'Esta jornada ainda não abriu.' });
    }

    const isDaily = todayJourney?.id === journey.id;

    const runId = `${uid}_${journey.id}`;
    const runRef = db.collection('journeyRuns').doc(runId);
    const existingRun = await runRef.get();
    if (existingRun.exists) {
      return res.json({ run: existingRun.data(), alreadyCompleted: true });
    }

    const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers.slice(0, 14) : [];
    const timerOff = Boolean(req.body?.timerOff);

    // Map answers by explicit questionIndex (preferring matched entries if duplicates ever occur)
    const byQIdx = new Map();
    for (const item of rawAnswers) {
      const qi = Number(item?.questionIndex);
      if (Number.isInteger(qi) && qi >= 0 && qi < journey.questions.length) {
        const prevItem = byQIdx.get(qi);
        if (!prevItem || (item?.matched && !prevItem?.matched)) {
          byQIdx.set(qi, item);
        }
      }
    }

    // Re-validate every answer server-side to guarantee fair scoring
    const verifiedAnswers = [];
    let totalKm = 0;
    const updatedAnswerCounts = { ...(journey.answerCounts || {}) };

    for (let i = 0; i < journey.questions.length; i++) {
      const q = journey.questions[i];
      const submitted = byQIdx.get(i) ?? rawAnswers[i];
      const text = typeof submitted?.answerText === 'string' ? submitted.answerText : '';
      const canonFallback = typeof submitted?.canonicalName === 'string' ? submitted.canonicalName : '';
      let matched = text ? matchAnswer(q, text, { relaxedSpelling: Boolean(journey.isSub15) }) : { status: 'no_match' };
      if (matched.status !== 'matched' && canonFallback) {
        matched = matchAnswer(q, canonFallback, { relaxedSpelling: Boolean(journey.isSub15) });
      }

      if (matched.status === 'matched') {
        const qMap = { ...(updatedAnswerCounts[String(i)] || {}) };
        const existingCount = qMap[matched.answer.name] || 0;
        const km = resolveVerifiedKm({
          journeyId: journey.id,
          qIdx: i,
          question: q,
          matchedAnswer: matched.answer,
          submitted,
          qCounts: qMap,
        });
        const animal = getAnimalForKm(km);
        totalKm += km;
        verifiedAnswers.push({
          questionIndex: i,
          category: q.category,
          prompt: q.prompt,
          answerText: text,
          canonicalName: matched.answer.name,
          km,
          animalId: animal.id,
          matched: true,
        });
        qMap[matched.answer.name] = existingCount + 1;
        updatedAnswerCounts[String(i)] = qMap;
      } else {
        verifiedAnswers.push({
          questionIndex: i,
          category: q.category,
          prompt: q.prompt,
          answerText: text,
          canonicalName: null,
          km: 0,
          animalId: 'nenhum',
          matched: false,
        });
      }
    }

    const todayStr = getLisbonDateStr();
    const nowIso = new Date().toISOString();
    const runData = {
      ownerId: uid,
      journeyId: journey.id,
      journeyNumber: journey.number,
      dateStr: journey.dateStr,
      isDaily,
      timerOff,
      totalKm,
      answers: verifiedAnswers,
      completedAt: nowIso,
    };

    await runRef.set(runData);
    await journeyRef.update({
      answerCounts: updatedAnswerCounts,
      totalPlayers: (journey.totalPlayers || 0) + 1,
    });

    // Update profile, streak, banked rest days, leagues, and global leaderboard
    const profileRef = db.collection('userProfiles').doc(uid);
    const profileSnap = await profileRef.get();
    const defaultNick = (req.user.name || req.user.email?.split('@')[0] || 'Viajante').slice(0, 32);
    const prev = profileSnap.exists
      ? profileSnap.data()
      : {
          ownerId: uid,
          nickname: defaultNick,
          email: req.user.email || '',
          district: '',
          streak: 0,
          bestStreak: 0,
          consecutiveForRest: 0,
          restDaysBanked: 0,
          lastPlayedDate: '',
          totalKm: 0,
          journeysCompleted: 0,
          textSize: 'standard',
          timerEnabled: true,
          soundEnabled: true,
          leaderboardOptIn: true,
        };

    let streak = prev.streak || 0;
    let bestStreak = prev.bestStreak || 0;
    let consecutiveForRest = prev.consecutiveForRest || 0;
    let restDaysBanked = prev.restDaysBanked || 0;
    let lastPlayedDate = prev.lastPlayedDate || '';

    if (isDaily) {
      const gap = daysBetween(lastPlayedDate, todayStr);
      if (lastPlayedDate !== todayStr) {
        if (!lastPlayedDate || gap === 1) {
          streak += 1;
          consecutiveForRest += 1;
          if (consecutiveForRest >= 7) {
            restDaysBanked = Math.min(2, restDaysBanked + 1);
            consecutiveForRest = 0;
          }
        } else if (gap === 2 && restDaysBanked >= 1) {
          // Consume 1 banked rest day to keep streak alive (exact Boreen rule)
          restDaysBanked -= 1;
          streak += 1;
          consecutiveForRest = 1;
        } else if (gap === 3 && restDaysBanked >= 2) {
          restDaysBanked -= 2;
          streak += 1;
          consecutiveForRest = 1;
        } else {
          streak = 1;
          consecutiveForRest = 1;
        }
        bestStreak = Math.max(bestStreak, streak);
        lastPlayedDate = todayStr;
      }
    }

    const updatedProfile = {
      ...prev,
      ownerId: uid,
      email: req.user.email || prev.email || '',
      streak,
      bestStreak,
      consecutiveForRest,
      restDaysBanked,
      lastPlayedDate,
      totalKm: (prev.totalKm || 0) + (isDaily ? totalKm : 0),
      journeysCompleted: (prev.journeysCompleted || 0) + 1,
      updatedAt: nowIso,
    };
    await profileRef.set(updatedProfile, { merge: true });

    // Update global leaderboard & private leagues for daily or Sub-15 journeys
    if (isDaily || journey.isSub15) {
      const weekKey = getWeekKey(todayStr);
      const monthKey = getMonthKey(todayStr);
      const timedKm = timerOff ? 0 : totalKm;

      // Global Ranking Geral (auto-included for signed-in players unless they explicitly opted out)
      if (updatedProfile.leaderboardExplicitOptOut !== true) {
        const lbRef = db.collection('leaderboardEntries').doc(uid);
        const lbSnap = await lbRef.get();
        const lb = lbSnap.exists ? lbSnap.data() : {};
        if (journey.isSub15) {
          const alreadySub15Today = lb.sub15TodayDate === todayStr;
          const sub15Delta = alreadySub15Today ? 0 : timedKm;
          await lbRef.set(
            {
              ownerId: uid,
              nickname: updatedProfile.nickname,
              optedIn: true,
              streak: Math.max(lb.streak || 0, streak),
              bestStreak: Math.max(lb.bestStreak || 0, bestStreak),
              sub15TodayKm: alreadySub15Today ? lb.sub15TodayKm || 0 : timedKm,
              sub15TodayDate: todayStr,
              sub15WeekKm: (lb.sub15WeekKey === weekKey ? lb.sub15WeekKm || 0 : 0) + sub15Delta,
              sub15WeekKey: weekKey,
              sub15MonthKm: (lb.sub15MonthKey === monthKey ? lb.sub15MonthKm || 0 : 0) + sub15Delta,
              sub15MonthKey: monthKey,
              sub15AllTimeKm: (lb.sub15AllTimeKm || 0) + sub15Delta,
              sub15DaysPlayed: (lb.sub15DaysPlayed || 0) + (alreadySub15Today ? 0 : 1),
              updatedAt: nowIso,
            },
            { merge: true }
          );
        } else {
          await lbRef.set(
            {
              ownerId: uid,
              nickname: updatedProfile.nickname,
              optedIn: true,
              streak,
              bestStreak,
              todayKm: timedKm,
              todayDate: todayStr,
              weekKm: (lb.weekKey === weekKey ? lb.weekKm || 0 : 0) + timedKm,
              weekKey,
              monthKm: (lb.monthKey === monthKey ? lb.monthKm || 0 : 0) + timedKm,
              monthKey,
              allTimeKm: (lb.allTimeKm || 0) + timedKm,
              daysPlayed: (lb.daysPlayed || 0) + 1,
              updatedAt: nowIso,
            },
            { merge: true }
          );
        }
      }
      const prevGuestId = String(req.body?.guestId || '').trim();
      if (/^vg_[a-zA-Z0-9_-]{8,48}$/.test(prevGuestId)) {
        db.collection('leaderboardEntries').doc(`guest_${prevGuestId}`).delete().catch(() => {});
      }

      // Record instant skill & pioneer trophies
      recordRunTrophies(uid, {
        answers: verifiedAnswers,
        dateStr: todayStr,
        bestStreak,
      }).catch(() => {});

      // Auto-credit Batalha dos Distritos if user already chose their district
      const userDistrict = String(req.body?.districtId || updatedProfile.district || '').trim();
      if (isValidDistrictId(userDistrict)) {
        recordDistrictVote({
          dateStr: todayStr,
          voterId: `u_${uid}`,
          districtId: userDistrict,
          km: totalKm,
        }).catch(() => {});
      }
    }

    // Private leagues (daily, category-filtered, or special-pack thematic leagues)
    if (isDaily || journey.isSpecial) {
      const weekKey = getWeekKey(todayStr);
      const monthKey = getMonthKey(todayStr);
      const leaguesSnap = await db.collection('leagues').where('memberIds', 'array-contains', uid).get();
      for (const lDoc of leaguesSnap.docs) {
        const league = lDoc.data();
        const leagueKm = computeLeagueRunKm(league, journey.id, isDaily, verifiedAnswers, totalKm);
        if (leagueKm === null) continue;

        const memberRef = db.collection('leagueMembers').doc(`${lDoc.id}_${uid}`);
        const mSnap = await memberRef.get();
        const m = mSnap.exists ? mSnap.data() : { nickname: updatedProfile.nickname, joinedAt: nowIso };
        const newWeekKm = (m.weekKey === weekKey ? m.weekKm || 0 : 0) + leagueKm;
        const newMonthKm = (m.monthKey === monthKey ? m.monthKm || 0 : 0) + leagueKm;

        await memberRef.set(
          {
            leagueId: lDoc.id,
            ownerId: uid,
            nickname: m.nickname || updatedProfile.nickname,
            todayKm: leagueKm,
            todayDate: todayStr,
            weekKm: newWeekKm,
            weekKey,
            lastWeekKm: m.weekKey && m.weekKey !== weekKey ? m.weekKm || 0 : m.lastWeekKm || 0,
            lastWeekKey: m.weekKey && m.weekKey !== weekKey ? m.weekKey : m.lastWeekKey || '',
            monthKm: newMonthKm,
            monthKey,
            allTimeKm: (m.allTimeKm || 0) + leagueKm,
            daysPlayed: (m.daysPlayed || 0) + 1,
            daysWon: m.daysWon || 0,
            lastPlayedDate: todayStr,
            joinedAt: m.joinedAt || nowIso,
          },
          { merge: true }
        );

        // Recompute league streak if >= 2 active members played today
        const membersSnap = await db.collection('leagueMembers').where('leagueId', '==', lDoc.id).get();
        const activeMembers = membersSnap.docs
          .map((d) => d.data())
          .filter((mem) => {
            const joinedGap = daysBetween(mem.joinedAt?.slice(0, 10), todayStr);
            if (joinedGap < 1 && mem.todayDate !== todayStr) return false;
            const inactiveGap = daysBetween(mem.lastPlayedDate, todayStr);
            return !mem.lastPlayedDate || inactiveGap <= 7;
          });

        const allActiveFinishedToday =
          activeMembers.length >= 2 && activeMembers.every((mem) => mem.todayDate === todayStr);

        let leagueStreak = league.streakDays || 0;
        let leagueBest = league.bestStreakDays || 0;
        let lastStreakDate = league.lastStreakDate || '';

        if (allActiveFinishedToday && lastStreakDate !== todayStr) {
          const sGap = daysBetween(lastStreakDate, todayStr);
          leagueStreak = sGap === 1 ? leagueStreak + 1 : 1;
          leagueBest = Math.max(leagueBest, leagueStreak);
          lastStreakDate = todayStr;
        }

        await lDoc.ref.update({
          streakDays: leagueStreak,
          bestStreakDays: leagueBest,
          lastStreakDate,
          totalTimedKm: (league.totalTimedKm || 0) + (timerOff ? 0 : leagueKm),
        });
      }
    }

    return res.json({ run: runData, profile: updatedProfile });
  } catch (err) {
    console.error('POST /api/journeys/:id/complete error:', err);
    return res.status(500).json({ error: 'Erro ao guardar a tua jornada.' });
  }
});

// Toggle opt-in for global Liga dos Jogadores
app.post('/api/leaderboard/opt-in', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const optedIn = Boolean(req.body?.optedIn);
    const nickname = String(req.body?.nickname || '').trim().slice(0, 32);

    const profileRef = db.collection('userProfiles').doc(uid);
    const pSnap = await profileRef.get();
    const profile = pSnap.exists ? pSnap.data() : { streak: 0, bestStreak: 0, totalKm: 0, journeysCompleted: 0 };
    const finalNick = nickname || profile.nickname || req.user.name || 'Viajante';

    await profileRef.set(
      {
        ownerId: uid,
        nickname: finalNick,
        leaderboardOptIn: optedIn,
        leaderboardExplicitOptOut: !optedIn,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    const todayStr = getLisbonDateStr();
    const lbRef = db.collection('leaderboardEntries').doc(uid);
    const lbSnap = await lbRef.get();
    const prevLb = lbSnap.exists ? lbSnap.data() : {};

    await lbRef.set(
      {
        ownerId: uid,
        nickname: finalNick,
        optedIn,
        streak: profile.streak || 0,
        bestStreak: profile.bestStreak || 0,
        todayKm: prevLb.todayDate === todayStr ? prevLb.todayKm || 0 : 0,
        todayDate: todayStr,
        weekKm: prevLb.weekKey === getWeekKey(todayStr) ? prevLb.weekKm || 0 : 0,
        weekKey: getWeekKey(todayStr),
        monthKm: prevLb.monthKey === getMonthKey(todayStr) ? prevLb.monthKm || 0 : 0,
        monthKey: getMonthKey(todayStr),
        allTimeKm: prevLb.allTimeKm || profile.totalKm || 0,
        daysPlayed: prevLb.daysPlayed || profile.journeysCompleted || 0,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    return res.json({ ok: true, optedIn, nickname: finalNick });
  } catch (err) {
    console.error('POST /api/leaderboard/opt-in error:', err);
    return res.status(500).json({ error: 'Erro ao atualizar a Liga dos Jogadores.' });
  }
});

// Allow guest players (without Google login) to enter Ranking Geral with a nickname (server-verified km, 1 score/day)
app.post('/api/leaderboard/guest-submit', async (req, res) => {
  try {
    const rawGuestId = String(req.body?.guestId || '').trim();
    if (!/^vg_[a-zA-Z0-9_-]{8,48}$/.test(rawGuestId)) {
      return res.status(400).json({ error: 'Identificador de convidado inválido.' });
    }
    const nickname = String(req.body?.nickname || '').trim().slice(0, 24);
    if (nickname.length < 2) {
      return res.status(400).json({ error: 'Escreve uma alcunha com pelo menos 2 letras.' });
    }
    const timerOff = Boolean(req.body?.timerOff);
    if (timerOff) {
      return res.status(400).json({ error: 'O Ranking Geral é apenas para voltinhas com temporizador.' });
    }

    const { todayJourney } = await getLisbonPartition();
    const journeyId = String(req.body?.journeyId || todayJourney?.id || '').trim();
    if (!journeyId) {
      return res.status(400).json({ error: 'Voltinha inválida.' });
    }

    const journeySnap = await db.collection('journeys').doc(journeyId).get();
    if (!journeySnap.exists) {
      return res.status(404).json({ error: 'Voltinha não encontrada.' });
    }
    const journey = { id: journeySnap.id, ...journeySnap.data() };

    if (!journey.isSub15 && (!todayJourney || journeyId !== todayJourney.id)) {
      return res.status(400).json({ error: 'Só a Voltinha de hoje conta para o Ranking Geral.' });
    }

    const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers.slice(0, 14) : [];
    const byQIdx = new Map();
    for (const item of rawAnswers) {
      const qi = Number(item?.questionIndex);
      if (Number.isInteger(qi) && qi >= 0 && qi < (journey.questions || []).length) {
        const prevItem = byQIdx.get(qi);
        if (!prevItem || (item?.matched && !prevItem?.matched)) {
          byQIdx.set(qi, item);
        }
      }
    }
    const answerCounts = journey.answerCounts || {};
    let totalKm = 0;
    for (let i = 0; i < (journey.questions || []).length; i++) {
      const q = journey.questions[i];
      const submitted = byQIdx.get(i) ?? rawAnswers[i];
      const text = typeof submitted?.answerText === 'string' ? submitted.answerText : '';
      const canonFallback = typeof submitted?.canonicalName === 'string' ? submitted.canonicalName : '';
      let matched = text ? matchAnswer(q, text, { relaxedSpelling: Boolean(journey.isSub15) }) : { status: 'no_match' };
      if (matched.status !== 'matched' && canonFallback) {
        matched = matchAnswer(q, canonFallback, { relaxedSpelling: Boolean(journey.isSub15) });
      }
      if (matched.status === 'matched') {
        const qMap = answerCounts[String(i)] || {};
        totalKm += resolveVerifiedKm({
          journeyId: journey.id,
          qIdx: i,
          question: q,
          matchedAnswer: matched.answer,
          submitted,
          qCounts: qMap,
          excludeSelf: true,
        });
      }
    }

    const todayStr = getLisbonDateStr();
    const yesterdayStr = addDaysToDateStr(todayStr, -1);
    const weekKey = getWeekKey(todayStr);
    const monthKey = getMonthKey(todayStr);
    const nowIso = new Date().toISOString();

    const docId = `guest_${rawGuestId}`;
    const lbRef = db.collection('leaderboardEntries').doc(docId);
    const lbSnap = await lbRef.get();
    const lb = lbSnap.exists ? lbSnap.data() : {};

    if (journey.isSub15) {
      if (lb.sub15TodayDate === todayStr) {
        await lbRef.set({ nickname, updatedAt: nowIso }, { merge: true });
        return res.json({
          ok: true,
          alreadySubmittedToday: true,
          entry: {
            id: docId,
            nickname,
            todayKm: lb.sub15TodayKm || 0,
            isGuest: true,
            isSub15: true,
          },
        });
      }
      const nextStreak = lb.sub15TodayDate === yesterdayStr ? (lb.streak || 0) + 1 : Math.max(lb.streak || 0, 1);
      const nextBestStreak = Math.max(lb.bestStreak || 0, nextStreak);
      await lbRef.set(
        {
          ownerId: docId,
          nickname,
          optedIn: true,
          isGuest: true,
          streak: nextStreak,
          bestStreak: nextBestStreak,
          sub15TodayKm: totalKm,
          sub15TodayDate: todayStr,
          sub15WeekKm: (lb.sub15WeekKey === weekKey ? lb.sub15WeekKm || 0 : 0) + totalKm,
          sub15WeekKey: weekKey,
          sub15MonthKm: (lb.sub15MonthKey === monthKey ? lb.sub15MonthKm || 0 : 0) + totalKm,
          sub15MonthKey: monthKey,
          sub15AllTimeKm: (lb.sub15AllTimeKm || 0) + totalKm,
          sub15DaysPlayed: (lb.sub15DaysPlayed || 0) + 1,
          updatedAt: nowIso,
        },
        { merge: true }
      );
    } else {
      if (lb.todayDate === todayStr) {
        // Already submitted today: allow nickname update only, preserve original score
        await lbRef.set({ nickname, updatedAt: nowIso }, { merge: true });
        return res.json({
          ok: true,
          alreadySubmittedToday: true,
          entry: {
            id: docId,
            nickname,
            todayKm: lb.todayKm || 0,
            isGuest: true,
          },
        });
      }

      const nextStreak = lb.todayDate === yesterdayStr ? (lb.streak || 0) + 1 : 1;
      const nextBestStreak = Math.max(lb.bestStreak || 0, nextStreak);
      const entryData = {
        ownerId: docId,
        nickname,
        optedIn: true,
        isGuest: true,
        streak: nextStreak,
        bestStreak: nextBestStreak,
        todayKm: totalKm,
        todayDate: todayStr,
        weekKm: (lb.weekKey === weekKey ? lb.weekKm || 0 : 0) + totalKm,
        weekKey,
        monthKm: (lb.monthKey === monthKey ? lb.monthKm || 0 : 0) + totalKm,
        monthKey,
        allTimeKm: (lb.allTimeKm || 0) + totalKm,
        daysPlayed: (lb.daysPlayed || 0) + 1,
        updatedAt: nowIso,
      };
      await lbRef.set(entryData, { merge: true });
    }

    // Also credit any private leagues this guest belongs to
    try {
      const verifiedGuestAnswers = [];
      const answerSpotters = { ...(journey.answerSpotters || {}) };
      let spottersChanged = false;
      for (let i = 0; i < (journey.questions || []).length; i++) {
        const q = journey.questions[i];
        const submitted = rawAnswers[i];
        const text = typeof submitted?.answerText === 'string' ? submitted.answerText : '';
        const matched = text ? matchAnswer(q, text) : { status: 'no_match' };
        if (matched.status === 'matched') {
          const qMap = answerCounts[String(i)] || {};
          const km = resolveVerifiedKm({
            journeyId: journey.id,
            qIdx: i,
            matchedAnswer: matched.answer,
            submitted,
            qCounts: qMap,
            excludeSelf: true,
          });
          verifiedGuestAnswers.push({ category: q.category, km, matched: true });
          if (km >= 55 && nickname) {
            const qSpot = { ...(answerSpotters[String(i)] || {}) };
            if (!qSpot[matched.answer.name]) {
              qSpot[matched.answer.name] = nickname;
              answerSpotters[String(i)] = qSpot;
              spottersChanged = true;
            }
          }
        }
      }
      if (spottersChanged) {
        db.collection('journeys').doc(journey.id).set({ answerSpotters }, { merge: true }).catch(() => {});
      }
      recordRunTrophies(docId, {
        answers: verifiedGuestAnswers,
        dateStr: todayStr,
        bestStreak: Math.max(lb.bestStreak || 0, 1),
      }).catch(() => {});
      const gLeaguesSnap = await db.collection('leagues').where('memberIds', 'array-contains', docId).get();
      for (const lDoc of gLeaguesSnap.docs) {
        const league = lDoc.data();
        const leagueKm = computeLeagueRunKm(league, journey.id, true, verifiedGuestAnswers, totalKm);
        if (leagueKm === null) continue;
        const mRef = db.collection('leagueMembers').doc(`${lDoc.id}_${docId}`);
        const mSnap = await mRef.get();
        const m = mSnap.exists ? mSnap.data() : { nickname, joinedAt: nowIso };
        const prevToday = m.todayDate === todayStr ? m.todayKm || 0 : 0;
        const delta = Math.max(0, leagueKm - prevToday);
        await mRef.set(
          {
            leagueId: lDoc.id,
            ownerId: docId,
            nickname: nickname || m.nickname || 'Viajante',
            isGuest: true,
            todayKm: leagueKm,
            todayDate: todayStr,
            weekKm: (m.weekKey === weekKey ? m.weekKm || 0 : 0) + delta,
            weekKey,
            monthKm: (m.monthKey === monthKey ? m.monthKm || 0 : 0) + delta,
            monthKey,
            allTimeKm: (m.allTimeKm || 0) + delta,
            daysPlayed: m.todayDate === todayStr ? Math.max(1, m.daysPlayed || 1) : (m.daysPlayed || 0) + 1,
            lastPlayedDate: todayStr,
            joinedAt: m.joinedAt || nowIso,
          },
          { merge: true }
        );
      }
    } catch {
      // non-fatal
    }

    return res.json({
      ok: true,
      alreadySubmittedToday: false,
      entry: {
        id: docId,
        nickname,
        todayKm: totalKm,
        isGuest: true,
      },
    });
  } catch (err) {
    console.error('POST /api/leaderboard/guest-submit error:', err);
    return res.status(500).json({ error: 'Erro ao registar no Ranking Geral.' });
  }
});

// Global Liga dos Jogadores + Liga das Ligas
app.get('/api/leagues/global', async (_req, res) => {
  try {
    const todayStr = getLisbonDateStr();
    const weekKey = getWeekKey(todayStr);
    const monthKey = getMonthKey(todayStr);

    const { todayJourney, all: allJourneys } = await getLisbonPartition();
    const sub15Pool = (allJourneys || [])
      .filter((j) => j.isSub15)
      .sort((a, b) => (a.number || 0) - (b.number || 0));
    const sub15DayIdx = Math.floor(Date.parse(`${todayStr}T00:00:00Z`) / 86400000);
    const todaySub15Journey =
      sub15Pool.length > 0
        ? sub15Pool[((sub15DayIdx % sub15Pool.length) + sub15Pool.length) % sub15Pool.length]
        : null;

    const [lbSnap, todayRunsSnap, todaySub15RunsSnap] = await Promise.all([
      db.collection('leaderboardEntries').where('optedIn', '==', true).limit(200).get(),
      todayJourney?.id
        ? db.collection('journeyRuns').where('journeyId', '==', todayJourney.id).limit(200).get()
        : Promise.resolve(null),
      todaySub15Journey?.id
        ? db.collection('journeyRuns').where('journeyId', '==', todaySub15Journey.id).limit(200).get()
        : Promise.resolve(null),
    ]);

    const playersById = new Map();
    const sub15ById = new Map();
    for (const d of lbSnap.docs) {
      const p = d.data();
      const classicToday = p.todayDate === todayStr ? p.todayKm || 0 : 0;
      const classicAll = p.allTimeKm || 0;
      if (classicAll > 0 || classicToday > 0 || !(p.sub15AllTimeKm > 0)) {
        playersById.set(d.id, {
          id: d.id,
          nickname: p.nickname,
          isGuest: Boolean(p.isGuest),
          streak: p.streak || 0,
          bestStreak: p.bestStreak || 0,
          todayKm: classicToday,
          weekKm: p.weekKey === weekKey ? p.weekKm || 0 : 0,
          monthKm: p.monthKey === monthKey ? p.monthKm || 0 : 0,
          allTimeKm: classicAll,
          daysPlayed: p.daysPlayed || 0,
        });
      }
      const sub15Today = p.sub15TodayDate === todayStr ? p.sub15TodayKm || 0 : 0;
      const sub15All = p.sub15AllTimeKm || 0;
      if (sub15All > 0 || sub15Today > 0) {
        sub15ById.set(d.id, {
          id: d.id,
          nickname: p.nickname,
          isGuest: Boolean(p.isGuest),
          streak: p.streak || 0,
          bestStreak: p.bestStreak || 0,
          todayKm: sub15Today,
          weekKm: p.sub15WeekKey === weekKey ? p.sub15WeekKm || 0 : 0,
          monthKm: p.sub15MonthKey === monthKey ? p.sub15MonthKm || 0 : 0,
          allTimeKm: sub15All,
          daysPlayed: p.sub15DaysPlayed || 1,
        });
      }
    }

    // Auto-heal signed-in users who played today but were dropped by the old leaderboardOptIn: false default
    if (todayRunsSnap && !todayRunsSnap.empty) {
      const missingRuns = todayRunsSnap.docs
        .map((d) => d.data())
        .filter((r) => {
          if (!r?.ownerId || r.timerOff || !(r.totalKm > 0)) return false;
          const existing = playersById.get(r.ownerId);
          return !existing || existing.todayKm === 0;
        });

      await Promise.all(
        missingRuns.slice(0, 40).map(async (r) => {
          try {
            const pSnap = await db.collection('userProfiles').doc(r.ownerId).get();
            const prof = pSnap.exists ? pSnap.data() : {};
            if (prof.leaderboardExplicitOptOut === true) return;
            const nick =
              prof.nickname ||
              (prof.email ? prof.email.split('@')[0] : '') ||
              'Viajante';
            const lbRef = db.collection('leaderboardEntries').doc(r.ownerId);
            const existingSnap = await lbRef.get();
            const prevLb = existingSnap.exists ? existingSnap.data() : {};
            if (prevLb.optedIn === false && prof.leaderboardExplicitOptOut === true) return;

            const km = Number(r.totalKm) || 0;
            const healed = {
              ownerId: r.ownerId,
              nickname: prevLb.nickname || nick,
              optedIn: true,
              streak: prof.streak || prevLb.streak || 1,
              bestStreak: prof.bestStreak || prevLb.bestStreak || 1,
              todayKm: km,
              todayDate: todayStr,
              weekKm: prevLb.todayDate === todayStr ? Math.max(prevLb.weekKm || 0, km) : (prevLb.weekKey === weekKey ? prevLb.weekKm || 0 : 0) + km,
              weekKey,
              monthKm: prevLb.todayDate === todayStr ? Math.max(prevLb.monthKm || 0, km) : (prevLb.monthKey === monthKey ? prevLb.monthKm || 0 : 0) + km,
              monthKey,
              allTimeKm: Math.max(prof.totalKm || 0, prevLb.allTimeKm || 0, km),
              daysPlayed: Math.max(prof.journeysCompleted || 1, prevLb.daysPlayed || 1),
              updatedAt: new Date().toISOString(),
            };
            lbRef.set(healed, { merge: true }).catch(() => {});
            if (prof.leaderboardOptIn === false) {
              db.collection('userProfiles').doc(r.ownerId).set({ leaderboardOptIn: true }, { merge: true }).catch(() => {});
            }
            playersById.set(r.ownerId, {
              id: r.ownerId,
              nickname: healed.nickname,
              isGuest: false,
              streak: healed.streak,
              bestStreak: healed.bestStreak,
              todayKm: healed.todayKm,
              weekKm: healed.weekKm,
              monthKm: healed.monthKm,
              allTimeKm: healed.allTimeKm,
              daysPlayed: healed.daysPlayed,
            });
          } catch {
            // ignore individual backfill error
          }
        })
      );
    }

    // Auto-heal signed-in users who completed today's Voltinha Jovem (Sub-15)
    if (todaySub15RunsSnap && !todaySub15RunsSnap.empty) {
      const missingSub15 = todaySub15RunsSnap.docs
        .map((d) => d.data())
        .filter((r) => {
          if (!r?.ownerId || r.timerOff || !(r.totalKm > 0)) return false;
          const existing = sub15ById.get(r.ownerId);
          return !existing || existing.todayKm === 0;
        });

      await Promise.all(
        missingSub15.slice(0, 40).map(async (r) => {
          try {
            const pSnap = await db.collection('userProfiles').doc(r.ownerId).get();
            const prof = pSnap.exists ? pSnap.data() : {};
            if (prof.leaderboardExplicitOptOut === true) return;
            const nick =
              prof.nickname ||
              (prof.email ? prof.email.split('@')[0] : '') ||
              'Viajante';
            const lbRef = db.collection('leaderboardEntries').doc(r.ownerId);
            const existingSnap = await lbRef.get();
            const prevLb = existingSnap.exists ? existingSnap.data() : {};
            if (prevLb.optedIn === false && prof.leaderboardExplicitOptOut === true) return;

            const km = Number(r.totalKm) || 0;
            const healedSub15 = {
              ownerId: r.ownerId,
              nickname: prevLb.nickname || nick,
              optedIn: true,
              streak: Math.max(prof.streak || 0, prevLb.streak || 0, 1),
              bestStreak: Math.max(prof.bestStreak || 0, prevLb.bestStreak || 0, 1),
              sub15TodayKm: km,
              sub15TodayDate: todayStr,
              sub15WeekKm:
                prevLb.sub15TodayDate === todayStr
                  ? Math.max(prevLb.sub15WeekKm || 0, km)
                  : (prevLb.sub15WeekKey === weekKey ? prevLb.sub15WeekKm || 0 : 0) + km,
              sub15WeekKey: weekKey,
              sub15MonthKm:
                prevLb.sub15TodayDate === todayStr
                  ? Math.max(prevLb.sub15MonthKm || 0, km)
                  : (prevLb.sub15MonthKey === monthKey ? prevLb.sub15MonthKm || 0 : 0) + km,
              sub15MonthKey: monthKey,
              sub15AllTimeKm: Math.max(prevLb.sub15AllTimeKm || 0, km),
              sub15DaysPlayed: Math.max(prevLb.sub15DaysPlayed || 0, 1),
              updatedAt: new Date().toISOString(),
            };
            lbRef.set(healedSub15, { merge: true }).catch(() => {});
            sub15ById.set(r.ownerId, {
              id: r.ownerId,
              nickname: healedSub15.nickname,
              isGuest: false,
              streak: healedSub15.streak,
              bestStreak: healedSub15.bestStreak,
              todayKm: healedSub15.sub15TodayKm,
              weekKm: healedSub15.sub15WeekKm,
              monthKm: healedSub15.sub15MonthKm,
              allTimeKm: healedSub15.sub15AllTimeKm,
              daysPlayed: healedSub15.sub15DaysPlayed,
            });
          } catch {
            // ignore individual backfill error
          }
        })
      );
    }

    await ensureRankingAwardsUpToDate();
    const awardsSnap = await db.collection('playerAwards').limit(300).get();
    const awardsById = new Map();
    for (const aDoc of awardsSnap.docs) {
      awardsById.set(aDoc.id, aDoc.data() || {});
    }

    const dedupLeaderboard = (list) => {
      const byName = new Map();
      for (const p of list) {
        const key = normalizePt(String(p.nickname || '').replace(/\s+/g, ' ').trim()) || p.id;
        const prev = byName.get(key);
        if (!prev) {
          byName.set(key, p);
        } else {
          // Prefer signed-in account over guest, or higher today/week/allTime km
          const prevScore = (prev.isGuest ? 0 : 1e9) + (prev.todayKm || 0) * 1e4 + (prev.allTimeKm || 0);
          const curScore = (p.isGuest ? 0 : 1e9) + (p.todayKm || 0) * 1e4 + (p.allTimeKm || 0);
          if (curScore > prevScore) byName.set(key, p);
        }
      }
      return Array.from(byName.values());
    };

    const rawPlayers = dedupLeaderboard(Array.from(playersById.values()));
    const todayRankedIds = rawPlayers
      .filter((p) => p.todayKm >= 50)
      .sort((a, b) => b.todayKm - a.todayKm)
      .map((p) => p.id);
    const weekRankedIds = rawPlayers
      .filter((p) => p.weekKm >= 100)
      .sort((a, b) => b.weekKm - a.weekKm)
      .map((p) => p.id);

    const players = rawPlayers.map((p) => {
      const aw = awardsById.get(p.id) || {};
      const todayRankIdx = todayRankedIds.indexOf(p.id);
      const weekRankIdx = weekRankedIds.indexOf(p.id);
      const trophies = buildEffectiveTrophies(aw.trophies, p, {
        isLiveTop5Day: todayRankIdx >= 0 && todayRankIdx < 5,
        isLiveDayWinner: todayRankIdx === 0 && p.todayKm >= 80,
        isLiveTop5Week: weekRankIdx >= 0 && weekRankIdx < 5,
        isLiveWeekChamp: weekRankIdx === 0 && p.weekKm >= 150,
        todayStr,
      });
      const unlocked = computeUnlockedAvatars(trophies, p);
      const avatarId = aw.avatarId && unlocked.includes(aw.avatarId) ? aw.avatarId : 'classic';
      return {
        ...p,
        avatarId,
        trophies,
      };
    });

    const rawSub15 = dedupLeaderboard(Array.from(sub15ById.values()));
    const sub15TodayRanked = rawSub15
      .filter((p) => p.todayKm >= 50)
      .sort((a, b) => b.todayKm - a.todayKm)
      .map((p) => p.id);
    const sub15WeekRanked = rawSub15
      .filter((p) => p.weekKm >= 100)
      .sort((a, b) => b.weekKm - a.weekKm)
      .map((p) => p.id);
    const sub15Players = rawSub15.map((p) => {
      const aw = awardsById.get(p.id) || {};
      const todayRankIdx = sub15TodayRanked.indexOf(p.id);
      const weekRankIdx = sub15WeekRanked.indexOf(p.id);
      const trophies = buildEffectiveTrophies(aw.trophies, p, {
        isLiveTop5Day: todayRankIdx >= 0 && todayRankIdx < 5,
        isLiveDayWinner: todayRankIdx === 0 && p.todayKm >= 80,
        isLiveTop5Week: weekRankIdx >= 0 && weekRankIdx < 5,
        isLiveWeekChamp: weekRankIdx === 0 && p.weekKm >= 150,
        todayStr,
      });
      const unlocked = computeUnlockedAvatars(trophies, p);
      const avatarId = aw.avatarId && unlocked.includes(aw.avatarId) ? aw.avatarId : 'classic';
      return {
        ...p,
        avatarId,
        trophies,
      };
    });

    const leaguesSnap = await db.collection('leagues').orderBy('streakDays', 'desc').limit(50).get();
    const leagueOfLeagues = leaguesSnap.docs.map((d) => {
      const l = d.data();
      return {
        id: d.id,
        name: l.name,
        memberCount: l.memberCount || (l.memberIds || []).length,
        streakDays: l.streakDays || 0,
        bestStreakDays: l.bestStreakDays || 0,
        totalTimedKm: l.totalTimedKm || 0,
      };
    });

    return res.json({ players, sub15Players, leagueOfLeagues });
  } catch (err) {
    console.error('GET /api/leagues/global error:', err);
    return res.status(500).json({ error: 'Erro ao carregar tabelas globais.' });
  }
});

// =========================================================================
// BATALHA DOS DISTRITOS (Norte vs Centro vs Lisboa & Sul vs Ilhas vs Diáspora)
// =========================================================================

function buildDistrictStandings(docData = {}) {
  const rawCounts = docData?.counts && typeof docData.counts === 'object' ? docData.counts : {};
  const districts = [];
  const regionMap = new Map(
    MACRO_REGIONS.map((r) => [r.id, { ...r, km: 0, players: 0, avgKm: 0 }])
  );
  let totalKm = 0;
  let totalPlayers = 0;

  for (const [id, stats] of Object.entries(rawCounts)) {
    const meta = DISTRICT_BY_ID[id];
    if (!meta) continue;
    const km = Math.max(0, Number(stats?.km) || 0);
    const players = Math.max(0, Number(stats?.players) || 0);
    if (players <= 0 && km <= 0) continue;
    const avgKm = players > 0 ? Math.round(km / players) : 0;
    districts.push({
      id,
      name: meta.name,
      region: meta.region,
      km,
      players,
      avgKm,
    });
    totalKm += km;
    totalPlayers += players;
    const reg = regionMap.get(meta.region);
    if (reg) {
      reg.km += km;
      reg.players += players;
    }
  }

  districts.sort((a, b) => b.km - a.km || b.avgKm - a.avgKm || a.name.localeCompare(b.name, 'pt'));
  const regions = Array.from(regionMap.values())
    .map((r) => ({ ...r, avgKm: r.players > 0 ? Math.round(r.km / r.players) : 0 }))
    .sort((a, b) => b.km - a.km || b.avgKm - a.avgKm);

  return { totalKm, totalPlayers, districts, regions };
}

async function recordDistrictVote({ dateStr, voterId, districtId, km }) {
  const voteRef = db.collection('districtVotes').doc(`${dateStr}_${voterId}`);
  const dayRef = db.collection('districtBattle').doc(dateStr);
  const allRef = db.collection('districtBattle').doc('all_time');
  const nowIso = new Date().toISOString();

  await db.runTransaction(async (tx) => {
    const [voteSnap, daySnap, allSnap] = await Promise.all([
      tx.get(voteRef),
      tx.get(dayRef),
      tx.get(allRef),
    ]);

    const dayCounts = { ...(daySnap.exists ? daySnap.data()?.counts || {} : {}) };
    const allCounts = { ...(allSnap.exists ? allSnap.data()?.counts || {} : {}) };

    const applyDelta = (map, dId, dKm, dPlayers) => {
      const cur = map[dId] || { km: 0, players: 0 };
      const nextKm = Math.max(0, (Number(cur.km) || 0) + dKm);
      const nextPlayers = Math.max(0, (Number(cur.players) || 0) + dPlayers);
      if (nextPlayers === 0 && nextKm === 0) {
        delete map[dId];
      } else {
        map[dId] = { km: nextKm, players: nextPlayers };
      }
    };

    if (voteSnap.exists) {
      const prev = voteSnap.data();
      if (prev.districtId === districtId) {
        return; // Already counted for this district today
      }
      const prevKm = Number(prev.km) || 0;
      applyDelta(dayCounts, prev.districtId, -prevKm, -1);
      applyDelta(allCounts, prev.districtId, -prevKm, -1);
      applyDelta(dayCounts, districtId, prevKm, 1);
      applyDelta(allCounts, districtId, prevKm, 1);
      tx.set(voteRef, { ...prev, districtId, updatedAt: nowIso });
    } else {
      const safeKm = Math.max(0, Number(km) || 0);
      applyDelta(dayCounts, districtId, safeKm, 1);
      applyDelta(allCounts, districtId, safeKm, 1);
      tx.set(voteRef, {
        dateStr,
        voterId,
        districtId,
        km: safeKm,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    tx.set(dayRef, { dateStr, counts: dayCounts, updatedAt: nowIso }, { merge: true });
    tx.set(allRef, { dateStr: 'all_time', counts: allCounts, updatedAt: nowIso }, { merge: true });
  });
}

app.get('/api/districts/battle', async (_req, res) => {
  try {
    const todayStr = getLisbonDateStr();
    const [daySnap, allSnap] = await Promise.all([
      db.collection('districtBattle').doc(todayStr).get(),
      db.collection('districtBattle').doc('all_time').get(),
    ]);
    return res.json({
      todayDate: todayStr,
      today: buildDistrictStandings(daySnap.exists ? daySnap.data() : {}),
      allTime: buildDistrictStandings(allSnap.exists ? allSnap.data() : {}),
    });
  } catch (err) {
    console.error('GET /api/districts/battle error:', err);
    return res.status(500).json({ error: 'Erro ao carregar a Batalha dos Distritos.' });
  }
});

app.post('/api/districts/vote', optionalAuth, async (req, res) => {
  try {
    const districtId = String(req.body?.districtId || '').trim();
    if (!isValidDistrictId(districtId)) {
      return res.status(400).json({ error: 'Escolhe um distrito ou região válida.' });
    }

    const { todayLisbonStr, todayJourney } = await getLisbonPartition();
    if (!todayJourney) {
      return res.status(404).json({ error: 'Voltinha de hoje não encontrada.' });
    }

    let voterId = '';
    let verifiedKm = 0;

    if (req.user?.uid) {
      voterId = `u_${req.user.uid}`;
      const runSnap = await db.collection('journeyRuns').doc(`${req.user.uid}_${todayJourney.id}`).get();
      if (runSnap.exists) {
        verifiedKm = Number(runSnap.data()?.totalKm) || 0;
      } else {
        const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers.slice(0, 7) : [];
        const answerCounts = todayJourney.answerCounts || {};
        for (let i = 0; i < (todayJourney.questions || []).length; i++) {
          const q = todayJourney.questions[i];
          const text = typeof rawAnswers[i]?.answerText === 'string' ? rawAnswers[i].answerText : '';
          const matched = text ? matchAnswer(q, text) : { status: 'no_match' };
          if (matched.status === 'matched') {
            const qMap = answerCounts[String(i)] || {};
            verifiedKm += resolveVerifiedKm({
              journeyId: todayJourney.id,
              qIdx: i,
              matchedAnswer: matched.answer,
              submitted: rawAnswers[i],
              qCounts: qMap,
              excludeSelf: true,
            });
          }
        }
      }
      // Remember user's chosen district on their profile
      db.collection('userProfiles')
        .doc(req.user.uid)
        .set({ district: districtId, updatedAt: new Date().toISOString() }, { merge: true })
        .catch(() => {});
    } else {
      const rawGuestId = String(req.body?.guestId || '').trim();
      if (!/^vg_[a-zA-Z0-9_-]{8,48}$/.test(rawGuestId)) {
        return res.status(400).json({ error: 'Identificador de sessão inválido.' });
      }
      voterId = `g_${rawGuestId}`;
      const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers.slice(0, 7) : [];
      const answerCounts = todayJourney.answerCounts || {};
      for (let i = 0; i < (todayJourney.questions || []).length; i++) {
        const q = todayJourney.questions[i];
        const text = typeof rawAnswers[i]?.answerText === 'string' ? rawAnswers[i].answerText : '';
        const matched = text ? matchAnswer(q, text) : { status: 'no_match' };
        if (matched.status === 'matched') {
          const qMap = answerCounts[String(i)] || {};
          verifiedKm += resolveVerifiedKm({
            journeyId: todayJourney.id,
            qIdx: i,
            matchedAnswer: matched.answer,
            submitted: rawAnswers[i],
            qCounts: qMap,
            excludeSelf: true,
          });
        }
      }
    }

    await recordDistrictVote({
      dateStr: todayLisbonStr,
      voterId,
      districtId,
      km: verifiedKm,
    });

    const [daySnap, allSnap] = await Promise.all([
      db.collection('districtBattle').doc(todayLisbonStr).get(),
      db.collection('districtBattle').doc('all_time').get(),
    ]);

    return res.json({
      ok: true,
      districtId,
      km: verifiedKm,
      todayDate: todayLisbonStr,
      today: buildDistrictStandings(daySnap.exists ? daySnap.data() : {}),
      allTime: buildDistrictStandings(allSnap.exists ? allSnap.data() : {}),
    });
  } catch (err) {
    console.error('POST /api/districts/vote error:', err);
    return res.status(500).json({ error: 'Erro ao registar o teu distrito.' });
  }
});

const SPECIAL_PACK_LABELS = {
  'vinhos-01': '🍷 Especial Vinhos, Castas & Mesa',
  'praias-01': '🏖️ Especial Praias de Portugal',
  'natal-01': '🎄 Especial Natal & Consoada',
};

function computeLeagueRunKm(league, journeyId, isDaily, answers = [], totalKm = 0) {
  const fType = league?.focusType || 'daily';
  if (fType === 'special') {
    if (journeyId !== league.focusJourneyId) return null;
    return Number(totalKm) || 0;
  }
  if (!isDaily) return null;
  if (fType === 'categories' && Array.isArray(league.focusCategories) && league.focusCategories.length > 0) {
    const allowed = new Set(league.focusCategories);
    return (answers || []).reduce((sum, a) => (a?.matched && allowed.has(a.category) ? sum + (Number(a.km) || 0) : sum), 0);
  }
  return Number(totalKm) || 0;
}

function resolveLeagueActor(req) {
  if (req.user?.uid) {
    return {
      actorId: req.user.uid,
      defaultName: req.user.name || 'Viajante',
      isGuest: false,
    };
  }
  const rawGuestId = String(
    req.body?.guestId || req.query?.guestId || req.headers['x-guest-id'] || ''
  ).trim();
  if (/^vg_[a-zA-Z0-9_-]{8,48}$/.test(rawGuestId)) {
    return {
      actorId: `guest_${rawGuestId}`,
      defaultName: 'Viajante',
      isGuest: true,
    };
  }
  return null;
}

async function resolveInitialMemberScore({ actorId, isGuest, leagueData, targetJourneyId, isSpecialLeague, guestAnswers, todayStr }) {
  if (!targetJourneyId) return { todayKm: 0, playedToday: false };

  if (!isGuest) {
    const runSnap = await db.collection('journeyRuns').doc(`${actorId}_${targetJourneyId}`).get();
    if (runSnap.exists) {
      const rd = runSnap.data();
      const computed = computeLeagueRunKm(
        leagueData,
        targetJourneyId,
        !isSpecialLeague,
        rd.answers || [],
        rd.totalKm || 0
      );
      return { todayKm: computed || 0, playedToday: true };
    }
    return { todayKm: 0, playedToday: false };
  }

  // Guest path: verify passed guestAnswers if present, otherwise fall back to today's guest leaderboard entry
  if (Array.isArray(guestAnswers) && guestAnswers.length > 0) {
    const jSnap = await db.collection('journeys').doc(targetJourneyId).get();
    if (jSnap.exists) {
      const j = { id: jSnap.id, ...jSnap.data() };
      const answerCounts = j.answerCounts || {};
      const verified = [];
      let total = 0;
      for (let i = 0; i < (j.questions || []).length; i++) {
        const q = j.questions[i];
        const submitted = guestAnswers[i];
        const text = typeof submitted?.answerText === 'string' ? submitted.answerText : '';
        const matched = text ? matchAnswer(q, text) : { status: 'no_match' };
        if (matched.status === 'matched') {
          const qMap = answerCounts[String(i)] || {};
          const km = resolveVerifiedKm({
            journeyId: j.id,
            qIdx: i,
            matchedAnswer: matched.answer,
            submitted,
            qCounts: qMap,
            excludeSelf: true,
          });
          total += km;
          verified.push({ category: q.category, km, matched: true });
        }
      }
      const computed = computeLeagueRunKm(leagueData, targetJourneyId, !isSpecialLeague, verified, total);
      return { todayKm: computed || 0, playedToday: true };
    }
  }

  if (!isSpecialLeague && (leagueData.focusType || 'daily') === 'daily') {
    const lbSnap = await db.collection('leaderboardEntries').doc(actorId).get();
    if (lbSnap.exists && lbSnap.data()?.todayDate === todayStr) {
      return { todayKm: Number(lbSnap.data().todayKm) || 0, playedToday: true };
    }
  }
  return { todayKm: 0, playedToday: false };
}

// Create a private league (zero-login supported for guests + Google users)
app.post('/api/leagues', optionalAuth, async (req, res) => {
  try {
    const actor = resolveLeagueActor(req);
    if (!actor) {
      return res.status(400).json({ error: 'Sessão inválida — recarrega a página e tenta novamente.' });
    }
    const uid = actor.actorId;
    const name = String(req.body?.name || '').trim().slice(0, 60);
    const nickname = String(req.body?.nickname || actor.defaultName).trim().slice(0, 32);
    if (name.length < 2) {
      return res.status(400).json({ error: 'Dá um nome à tua liga (mínimo 2 letras).' });
    }
    if (nickname.length < 2) {
      return res.status(400).json({ error: 'Escreve a tua alcunha (mínimo 2 letras).' });
    }

    const rawFocusType = String(req.body?.focusType || 'daily').trim();
    const focusType = ['daily', 'categories', 'special'].includes(rawFocusType) ? rawFocusType : 'daily';

    let focusCategories = [];
    let focusJourneyId = '';
    let focusLabel = '🧭 Voltinha Diária (Todas)';

    if (focusType === 'categories') {
      const incoming = Array.isArray(req.body?.focusCategories) ? req.body.focusCategories : [];
      focusCategories = incoming.filter((c) => AUTOPILOT_CORE_CATEGORIES.includes(c));
      if (focusCategories.length === 0) {
        return res.status(400).json({ error: 'Escolhe pelo menos uma categoria para a liga temática.' });
      }
      focusLabel = `🎯 ${focusCategories.join(' · ')}`;
    } else if (focusType === 'special') {
      const jid = String(req.body?.focusJourneyId || '').trim();
      if (!SPECIAL_PACK_LABELS[jid]) {
        return res.status(400).json({ error: 'Escolhe um pack especial válido (Vinhos, Praias ou Natal).' });
      }
      focusJourneyId = jid;
      focusLabel = SPECIAL_PACK_LABELS[jid];
    }

    const inviteCode = randomCode(6);
    const nowIso = new Date().toISOString();
    const todayStr = getLisbonDateStr();

    const leagueRef = db.collection('leagues').doc();
    const leagueData = {
      ownerId: uid,
      name,
      inviteCode,
      focusType,
      focusCategories,
      focusJourneyId,
      focusLabel,
      memberIds: [uid],
      memberCount: 1,
      streakDays: 0,
      bestStreakDays: 0,
      lastStreakDate: '',
      totalTimedKm: 0,
      createdAt: nowIso,
    };
    await leagueRef.set(leagueData);

    const { todayJourney } = await getLisbonPartition();
    const isSpecialLeague = focusType === 'special';
    const targetJourneyId = isSpecialLeague ? focusJourneyId : todayJourney?.id;
    const { todayKm, playedToday } = await resolveInitialMemberScore({
      actorId: uid,
      isGuest: actor.isGuest,
      leagueData,
      targetJourneyId,
      isSpecialLeague,
      guestAnswers: req.body?.guestAnswers,
      todayStr,
    });

    await db.collection('leagueMembers').doc(`${leagueRef.id}_${uid}`).set({
      leagueId: leagueRef.id,
      ownerId: uid,
      nickname,
      isGuest: actor.isGuest,
      todayKm,
      todayDate: playedToday ? todayStr : '',
      weekKm: todayKm,
      weekKey: getWeekKey(todayStr),
      lastWeekKm: 0,
      lastWeekKey: '',
      monthKm: todayKm,
      monthKey: getMonthKey(todayStr),
      allTimeKm: todayKm,
      daysPlayed: playedToday ? 1 : 0,
      daysWon: 0,
      lastPlayedDate: playedToday ? todayStr : '',
      joinedAt: nowIso,
    });

    return res.json({ league: { id: leagueRef.id, ...leagueData } });
  } catch (err) {
    console.error('POST /api/leagues error:', err);
    return res.status(500).json({ error: 'Erro ao criar liga.' });
  }
});

// Join a private league by invite code (zero-login supported for guests + Google users)
app.post('/api/leagues/join', optionalAuth, async (req, res) => {
  try {
    const actor = resolveLeagueActor(req);
    if (!actor) {
      return res.status(400).json({ error: 'Sessão inválida — recarrega a página e tenta novamente.' });
    }
    const uid = actor.actorId;
    const inviteCode = String(req.body?.inviteCode || '').trim().toUpperCase();
    const nickname = String(req.body?.nickname || actor.defaultName).trim().slice(0, 32);

    if (!inviteCode) {
      return res.status(400).json({ error: 'Indica o código de convite da liga.' });
    }
    if (nickname.length < 2) {
      return res.status(400).json({ error: 'Escreve a tua alcunha (mínimo 2 letras).' });
    }

    const snap = await db.collection('leagues').where('inviteCode', '==', inviteCode).limit(1).get();
    if (snap.empty) {
      return res.status(404).json({ error: 'Nenhuma liga encontrada com esse código.' });
    }

    const lDoc = snap.docs[0];
    const league = lDoc.data();
    const memberIds = league.memberIds || [];
    if (memberIds.includes(uid)) {
      return res.json({ league: { id: lDoc.id, ...league }, alreadyMember: true });
    }
    if (memberIds.length >= 250) {
      return res.status(400).json({ error: 'Esta liga já atingiu o máximo de 250 membros.' });
    }

    const nowIso = new Date().toISOString();
    const todayStr = getLisbonDateStr();
    const { todayJourney } = await getLisbonPartition();
    const isSpecialLeague = league.focusType === 'special' && Boolean(league.focusJourneyId);
    const targetJourneyId = isSpecialLeague ? league.focusJourneyId : todayJourney?.id;
    const { todayKm, playedToday } = await resolveInitialMemberScore({
      actorId: uid,
      isGuest: actor.isGuest,
      leagueData: league,
      targetJourneyId,
      isSpecialLeague,
      guestAnswers: req.body?.guestAnswers,
      todayStr,
    });

    const updatedMemberIds = [...memberIds, uid];
    await lDoc.ref.update({
      memberIds: updatedMemberIds,
      memberCount: updatedMemberIds.length,
    });

    await db.collection('leagueMembers').doc(`${lDoc.id}_${uid}`).set({
      leagueId: lDoc.id,
      ownerId: uid,
      nickname,
      isGuest: actor.isGuest,
      todayKm,
      todayDate: playedToday ? todayStr : '',
      weekKm: todayKm,
      weekKey: getWeekKey(todayStr),
      lastWeekKm: 0,
      lastWeekKey: '',
      monthKm: todayKm,
      monthKey: getMonthKey(todayStr),
      allTimeKm: todayKm,
      daysPlayed: playedToday ? 1 : 0,
      daysWon: 0,
      lastPlayedDate: playedToday ? todayStr : '',
      joinedAt: nowIso,
    });

    return res.json({ league: { id: lDoc.id, ...league, memberIds: updatedMemberIds, memberCount: updatedMemberIds.length } });
  } catch (err) {
    console.error('POST /api/leagues/join error:', err);
    return res.status(500).json({ error: 'Erro ao entrar na liga.' });
  }
});

// Get user's private leagues with standings (zero-login supported for guests + Google users)
app.get('/api/leagues/mine', optionalAuth, async (req, res) => {
  try {
    const actor = resolveLeagueActor(req);
    if (!actor) {
      return res.json({ leagues: [], finishedToday: false });
    }
    const uid = actor.actorId;
    const todayStr = getLisbonDateStr();
    const weekKey = getWeekKey(todayStr);
    const monthKey = getMonthKey(todayStr);

    const { todayJourney } = await getLisbonPartition();
    const latestId = todayJourney?.id;
    let finishedToday = false;
    if (!actor.isGuest && latestId) {
      const myTodayRun = await db.collection('journeyRuns').doc(`${uid}_${latestId}`).get();
      finishedToday = Boolean(myTodayRun?.exists);
    } else if (actor.isGuest) {
      const lbSnap = await db.collection('leaderboardEntries').doc(uid).get();
      finishedToday = Boolean(lbSnap.exists && lbSnap.data()?.todayDate === todayStr);
      if (!finishedToday && req.query?.playedToday === '1') finishedToday = true;
    }

    const leaguesSnap = await db.collection('leagues').where('memberIds', 'array-contains', uid).get();
    const leagues = [];

    for (const lDoc of leaguesSnap.docs) {
      const l = lDoc.data();
      const isSpecialLeague = l.focusType === 'special' && Boolean(l.focusJourneyId);
      const targetJourneyId = isSpecialLeague ? l.focusJourneyId : latestId;

      let finishedForLeague = finishedToday;
      if (isSpecialLeague && targetJourneyId) {
        const mySpecRun = await db.collection('journeyRuns').doc(`${uid}_${targetJourneyId}`).get();
        finishedForLeague = Boolean(mySpecRun?.exists);
      }

      const memSnap = await db.collection('leagueMembers').where('leagueId', '==', lDoc.id).get();
      const members = await Promise.all(
        memSnap.docs.map(async (mDoc) => {
          let m = mDoc.data();
          let isToday = m.todayDate === todayStr;

          // Auto-reconcile from journeyRuns if member finished target journey but leagueMembers missed it (e.g. guest sync race)
          const needsHeal =
            Boolean(targetJourneyId) &&
            (isSpecialLeague ? (m.allTimeKm || 0) === 0 : !isToday || (m.todayKm || 0) === 0);

          if (needsHeal) {
            try {
              const rSnap = await db.collection('journeyRuns').doc(`${m.ownerId}_${targetJourneyId}`).get();
              if (rSnap.exists) {
                const rd = rSnap.data();
                const computed = computeLeagueRunKm(
                  l,
                  targetJourneyId,
                  !isSpecialLeague,
                  rd.answers || [],
                  rd.totalKm || 0
                );
                if (computed !== null && (computed > (m.todayKm || 0) || !isToday)) {
                  const prevToday = isToday ? m.todayKm || 0 : 0;
                  const delta = Math.max(0, computed - prevToday);
                  const healedWeekKm = (m.weekKey === weekKey ? m.weekKm || 0 : 0) + delta;
                  const healedMonthKm = (m.monthKey === monthKey ? m.monthKm || 0 : 0) + delta;
                  const healedAllTimeKm = Math.max(m.allTimeKm || 0, (m.allTimeKm || 0) + delta);
                  const patch = {
                    todayKm: computed,
                    todayDate: todayStr,
                    weekKm: healedWeekKm,
                    weekKey,
                    monthKm: healedMonthKm,
                    monthKey,
                    allTimeKm: healedAllTimeKm,
                    daysPlayed: isToday ? Math.max(1, m.daysPlayed || 1) : (m.daysPlayed || 0) + 1,
                    lastPlayedDate: todayStr,
                  };
                  m = { ...m, ...patch };
                  isToday = true;
                  mDoc.ref.set(patch, { merge: true }).catch(() => {});
                }
              }
            } catch {
              // ignore individual heal errors
            }
          }

          return {
            uid: m.ownerId,
            nickname: m.nickname,
            playedToday: isToday,
            todayKm: finishedForLeague ? (isToday ? m.todayKm || 0 : 0) : null,
            weekKm: m.weekKey === weekKey ? m.weekKm || 0 : 0,
            lastWeekKm: m.lastWeekKm || 0,
            monthKm: m.monthKey === monthKey ? m.monthKm || 0 : 0,
            allTimeKm: m.allTimeKm || 0,
            daysPlayed: m.daysPlayed || 0,
            daysWon: m.daysWon || 0,
          };
        })
      );

      // Crown goes to highest lastWeekKm (or current week leader if >= 2 members have played)
      let maxPrev = 0;
      for (const mem of members) {
        if (mem.lastWeekKm > maxPrev) maxPrev = mem.lastWeekKm;
      }
      const memberAwardSnaps = await Promise.all(
        members.map((mem) => db.collection('playerAwards').doc(mem.uid).get().catch(() => null))
      );
      const membersWithCrown = members.map((mem, idx) => {
        const aw = memberAwardSnaps[idx]?.exists ? memberAwardSnaps[idx].data() : {};
        const trophies = buildEffectiveTrophies(aw.trophies, mem, { todayStr });
        const unlocked = computeUnlockedAvatars(trophies, mem);
        const avatarId = aw.avatarId && unlocked.includes(aw.avatarId) ? aw.avatarId : 'classic';
        return {
          ...mem,
          hasCrown: members.length >= 2 && maxPrev > 0 && mem.lastWeekKm === maxPrev,
          avatarId,
          trophies,
        };
      });

      leagues.push({
        id: lDoc.id,
        name: l.name,
        inviteCode: l.inviteCode,
        memberCount: l.memberCount || members.length,
        streakDays: l.streakDays || 0,
        bestStreakDays: l.bestStreakDays || 0,
        createdAt: l.createdAt || '',
        finishedToday,
        members: membersWithCrown,
      });
    }

    leagues.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    return res.json({ leagues });
  } catch (err) {
    console.error('GET /api/leagues/mine error:', err);
    return res.status(500).json({ error: 'Erro ao carregar as tuas ligas.' });
  }
});

// =========================================================================
// VOLTINHA EM GRUPO — 24H MULTI-DEVICE ROOMS (Cada um no seu telemóvel)
// =========================================================================
const GROUP_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function generateGroupCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function formatGroupStandings(session, revealDetails) {
  const participants = Object.values(session.participants || {});
  const sorted = [...participants].sort(
    (a, b) => (b.totalKm || 0) - (a.totalKm || 0) || String(a.finishedAt || '').localeCompare(String(b.finishedAt || ''))
  );
  return sorted.map((p) => ({
    actorId: p.actorId,
    nickname: p.nickname,
    finished: true,
    finishedAt: p.finishedAt || '',
    totalKm: revealDetails ? p.totalKm || 0 : null,
    hits: revealDetails ? p.hits || 0 : null,
    answers: revealDetails ? p.answers || [] : [],
  }));
}

app.post('/api/group-sessions', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const actor = resolveLeagueActor(req);
    if (!actor) {
      return res.status(400).json({ error: 'Sessão inválida — recarrega a página.' });
    }
    const nickname = String(req.body?.nickname || actor.defaultName || 'Anfitrião')
      .trim()
      .slice(0, 28);
    if (nickname.length < 2) {
      return res.status(400).json({ error: 'Escreve a tua alcunha (mínimo 2 letras).' });
    }

    const requestedJourneyId = String(req.body?.journeyId || '').trim();
    const timerSec = Number(req.body?.timerSec) === 60 ? 60 : 30;

    let journey = null;
    if (requestedJourneyId && requestedJourneyId !== 'today') {
      const jSnap = await db.collection('journeys').doc(requestedJourneyId).get();
      if (jSnap.exists) journey = { id: jSnap.id, ...jSnap.data() };
    }
    if (!journey) {
      const { todayJourney } = await getLisbonPartition();
      journey = todayJourney;
    }
    if (!journey) {
      return res.status(404).json({ error: 'Pack de perguntas não encontrado.' });
    }

    let code = generateGroupCode();
    for (let attempt = 0; attempt < 6; attempt++) {
      const existsSnap = await db.collection('groupSessions').doc(code).get();
      if (!existsSnap.exists) break;
      code = generateGroupCode();
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + GROUP_SESSION_TTL_MS).toISOString();

    const sessionData = {
      code,
      journeyId: journey.id,
      journeyTheme: journey.theme || journey.badgeLabel || `Voltinha #${journey.number || ''}`,
      isSub15: Boolean(journey.isSub15),
      hostId: actor.actorId,
      hostName: nickname,
      timerSec,
      createdAt: nowIso,
      expiresAt,
      participants: {},
    };

    await db.collection('groupSessions').doc(code).set(sessionData);

    return res.json({
      session: {
        ...sessionData,
        participantCount: 0,
      },
      journey: stripAnswers(journey),
      isExpired: false,
      msRemaining: GROUP_SESSION_TTL_MS,
      myResult: null,
      standings: [],
    });
  } catch (err) {
    console.error('POST /api/group-sessions error:', err);
    return res.status(500).json({ error: 'Erro ao criar sala de grupo.' });
  }
});

app.get('/api/group-sessions/:code', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const code = String(req.params.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (!code) {
      return res.status(400).json({ error: 'Código de sala inválido.' });
    }

    const snap = await db.collection('groupSessions').doc(code).get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Sala não encontrada — verifica o código de 6 letras.' });
    }
    const session = snap.data();
    const jSnap = await db.collection('journeys').doc(session.journeyId).get();
    if (!jSnap.exists) {
      return res.status(404).json({ error: 'Pack de perguntas desta sala não encontrado.' });
    }
    const journey = { id: jSnap.id, ...jSnap.data() };

    const actor = resolveLeagueActor(req);
    const actorId = actor?.actorId || null;
    const myResult = actorId && session.participants?.[actorId] ? session.participants[actorId] : null;

    const expiresMs = Date.parse(session.expiresAt || '') || 0;
    const msRemaining = Math.max(0, expiresMs - Date.now());
    const isExpired = msRemaining <= 0;
    const revealDetails = Boolean(myResult) || isExpired;

    const standings = formatGroupStandings(session, revealDetails);

    return res.json({
      session: {
        code: session.code,
        journeyId: session.journeyId,
        journeyTheme: session.journeyTheme,
        isSub15: Boolean(session.isSub15),
        hostId: session.hostId,
        hostName: session.hostName,
        timerSec: session.timerSec || 30,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        participantCount: standings.length,
      },
      journey: stripAnswers(journey),
      isExpired,
      msRemaining,
      myResult,
      standings,
    });
  } catch (err) {
    console.error('GET /api/group-sessions/:code error:', err);
    return res.status(500).json({ error: 'Erro ao carregar sala de grupo.' });
  }
});

app.post('/api/group-sessions/:code/submit', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const actor = resolveLeagueActor(req);
    if (!actor) {
      return res.status(400).json({ error: 'Sessão inválida — recarrega a página.' });
    }
    const code = String(req.params.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    const nickname = String(req.body?.nickname || actor.defaultName || 'Viajante')
      .trim()
      .slice(0, 28);
    if (nickname.length < 2) {
      return res.status(400).json({ error: 'Escreve a tua alcunha (mínimo 2 letras).' });
    }

    const sessionRef = db.collection('groupSessions').doc(code);
    const snap = await sessionRef.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Sala não encontrada.' });
    }
    const session = snap.data();
    const expiresMs = Date.parse(session.expiresAt || '') || 0;
    if (Date.now() > expiresMs) {
      return res.status(410).json({ error: 'Esta sala já passou o limite de 24 horas e está encerrada para novas jogadas.' });
    }

    const jSnap = await db.collection('journeys').doc(session.journeyId).get();
    if (!jSnap.exists) {
      return res.status(404).json({ error: 'Pack de perguntas não encontrado.' });
    }
    const journey = { id: jSnap.id, ...jSnap.data() };
    const answerCounts = journey.answerCounts || {};
    const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];

    let totalKm = 0;
    let hits = 0;
    const verifiedAnswers = (journey.questions || []).map((q, idx) => {
      const submitted = rawAnswers[idx] || {};
      const text = String(submitted.answerText || submitted.canonicalName || '').trim();
      const matched = text ? matchAnswer(q, text, { relaxedSpelling: Boolean(journey.isSub15) }) : { status: 'no_match' };
      if (matched.status === 'matched') {
        const qCounts = answerCounts[String(idx)] || {};
        const km = resolveVerifiedKm({
          journeyId: journey.id,
          qIdx: idx,
          matchedAnswer: matched.answer,
          submitted,
          qCounts,
          excludeSelf: false,
        });
        const animal = getAnimalForKm(km);
        totalKm += km;
        hits += 1;
        return {
          questionIndex: idx,
          category: q.category,
          prompt: q.prompt,
          matched: true,
          canonicalName: matched.answer.name,
          km,
          animalId: animal.id,
          emoji: animal.emoji,
        };
      }
      return {
        questionIndex: idx,
        category: q.category,
        prompt: q.prompt,
        matched: false,
        canonicalName: null,
        km: 0,
        animalId: 'none',
        emoji: '✖️',
      };
    });

    const myResult = {
      actorId: actor.actorId,
      nickname,
      totalKm,
      hits,
      answers: verifiedAnswers,
      finishedAt: new Date().toISOString(),
    };

    const updatedParticipants = {
      ...(session.participants || {}),
      [actor.actorId]: myResult,
    };

    await sessionRef.set({ participants: updatedParticipants }, { merge: true });

    const updatedSession = { ...session, participants: updatedParticipants };
    const standings = formatGroupStandings(updatedSession, true);

    return res.json({
      ok: true,
      myResult,
      standings,
      msRemaining: Math.max(0, expiresMs - Date.now()),
      isExpired: false,
      session: {
        code: session.code,
        journeyId: session.journeyId,
        journeyTheme: session.journeyTheme,
        isSub15: Boolean(session.isSub15),
        hostId: session.hostId,
        hostName: session.hostName,
        timerSec: session.timerSec || 30,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        participantCount: standings.length,
      },
    });
  } catch (err) {
    console.error('POST /api/group-sessions/:code/submit error:', err);
    return res.status(500).json({ error: 'Erro ao guardar o teu resultado na sala.' });
  }
});

// =========================================================================
// VOLTINHA EM GRUPO AO VIVO (LIVE SYNCHRONIZED TABLE ROOMS — MULTI-ROUND)
// Everyone on their own phone around the table, same question & timer,
// secret answers, group reveal after each question, multi-round sessions.
// =========================================================================
const LIVE_GROUP_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours per table session

function buildLiveGroupPayload(room, actorId, journey, nowMs = Date.now()) {
  const playersMap = room.players || {};
  const playerList = Object.values(playersMap);
  const qIdx = Number(room.qIndex || 0);
  const qKey = `${room.roundNumber || 1}_${qIdx}`;
  const roundAnswers = room.answersByQ?.[qKey] || {};

  const totalQuestions = (journey?.questions || []).length || 7;
  const currentQ = journey?.questions?.[qIdx] || null;
  const status = room.status || 'lobby';
  const showAnswers = status === 'reveal' || status === 'podium';

  const playersPublic = playerList
    .map((p) => {
      const a = roundAnswers[p.actorId] || null;
      const locked = Boolean(a);
      return {
        actorId: p.actorId,
        nickname: p.nickname,
        isHost: p.actorId === room.hostId,
        totalKm: Number(p.totalKm) || 0,
        roundKm: Number(p.roundKm) || 0,
        hits: Number(p.hits) || 0,
        locked,
        currentAnswer: showAnswers && a
          ? {
              matched: Boolean(a.matched),
              canonicalName: a.canonicalName || null,
              km: Number(a.km) || 0,
              animalId: a.animalId || null,
              emoji: a.emoji || '',
              passed: Boolean(a.passed),
            }
          : null,
      };
    })
    .sort((a, b) => b.totalKm - a.totalKm || b.hits - a.hits || a.nickname.localeCompare(b.nickname, 'pt'));

  const myPlayer = actorId ? playersMap[actorId] || null : null;
  const myAnswer = actorId ? roundAnswers[actorId] || null : null;
  const readyCount = playersPublic.filter((p) => p.locked).length;

  return {
    serverNowMs: nowMs,
    room: {
      code: room.code,
      status,
      roundNumber: room.roundNumber || 1,
      journeyId: room.journeyId,
      journeyTheme: room.journeyTheme,
      isSub15: Boolean(room.isSub15),
      hostId: room.hostId,
      hostName: room.hostName,
      timerSec: room.timerSec || 30,
      qIndex: qIdx,
      totalQuestions,
      questionStartedAtMs: room.questionStartedAtMs || 0,
      questionEndsAtMs: room.questionEndsAtMs || 0,
      createdAt: room.createdAt,
      expiresAt: room.expiresAt,
      playedJourneyIds: Array.isArray(room.playedJourneyIds) ? room.playedJourneyIds : [room.journeyId],
      readyCount,
      playerCount: playersPublic.length,
    },
    isHost: Boolean(actorId && actorId === room.hostId),
    joined: Boolean(myPlayer),
    myAnswer: myAnswer
      ? {
          matched: Boolean(myAnswer.matched),
          canonicalName: myAnswer.canonicalName || null,
          km: Number(myAnswer.km) || 0,
          animalId: myAnswer.animalId || null,
          emoji: myAnswer.emoji || '',
          passed: Boolean(myAnswer.passed),
        }
      : null,
    currentQuestion: currentQ
      ? {
          index: qIdx,
          category: currentQ.category,
          prompt: currentQ.prompt,
          ruleNote: currentQ.ruleNote || '',
          suggestedBy: currentQ.suggestedBy || '',
        }
      : null,
    players: playersPublic,
  };
}

async function resolveLiveJourney(requestedJourneyId) {
  let journey = null;
  if (requestedJourneyId && requestedJourneyId !== 'today') {
    const jSnap = await db.collection('journeys').doc(requestedJourneyId).get();
    if (jSnap.exists) journey = { id: jSnap.id, ...jSnap.data() };
  }
  if (!journey) {
    const { todayJourney } = await getLisbonPartition();
    journey = todayJourney;
  }
  return journey;
}

// 1. Create a live synchronized table room (host joins automatically as player #1)
app.post('/api/group-live', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const actor = resolveLeagueActor(req);
    if (!actor) {
      return res.status(400).json({ error: 'Sessão inválida — recarrega a página.' });
    }
    const nickname = String(req.body?.nickname || actor.defaultName || 'Anfitrião').trim().slice(0, 24);
    if (nickname.length < 2) {
      return res.status(400).json({ error: 'Escreve a tua alcunha (mínimo 2 letras).' });
    }
    const requestedJourneyId = String(req.body?.journeyId || 'natal-01').trim();
    const timerSec = Number(req.body?.timerSec) === 60 ? 60 : 30;
    const journey = await resolveLiveJourney(requestedJourneyId);
    if (!journey) {
      return res.status(404).json({ error: 'Tema de perguntas não encontrado.' });
    }

    let code = generateGroupCode();
    for (let i = 0; i < 6; i++) {
      const snap = await db.collection('liveGroupRooms').doc(code).get();
      if (!snap.exists) break;
      code = generateGroupCode();
    }

    const nowMs = Date.now();
    const roomData = {
      code,
      status: 'lobby', // 'lobby' | 'question' | 'reveal' | 'podium'
      roundNumber: 1,
      journeyId: journey.id,
      journeyTheme: journey.theme || journey.badgeLabel || `Voltinha #${journey.number || ''}`,
      isSub15: Boolean(journey.isSub15),
      hostId: actor.actorId,
      hostName: nickname,
      timerSec,
      qIndex: 0,
      questionStartedAtMs: 0,
      questionEndsAtMs: 0,
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + LIVE_GROUP_TTL_MS).toISOString(),
      playedJourneyIds: [journey.id],
      players: {
        [actor.actorId]: {
          actorId: actor.actorId,
          nickname,
          totalKm: 0,
          roundKm: 0,
          hits: 0,
          joinedAt: new Date(nowMs).toISOString(),
        },
      },
      answersByQ: {},
    };

    await db.collection('liveGroupRooms').doc(code).set(roomData);
    return res.json(buildLiveGroupPayload(roomData, actor.actorId, journey, nowMs));
  } catch (err) {
    console.error('POST /api/group-live error:', err);
    return res.status(500).json({ error: 'Erro ao criar mesa ao vivo.' });
  }
});

// 2. Poll live room state (auto-transitions to 'reveal' when timer expires or all players locked)
app.get('/api/group-live/:code', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const code = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) return res.status(400).json({ error: 'Código inválido.' });

    const roomRef = db.collection('liveGroupRooms').doc(code);
    const snap = await roomRef.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Mesa não encontrada. Confirma o código de 6 letras.' });
    }
    const room = snap.data();
    const nowMs = Date.now();

    // Auto-reveal if question timer has elapsed (with 1.5s grace buffer for in-flight answers)
    if (room.status === 'question' && room.questionEndsAtMs && nowMs >= room.questionEndsAtMs + 1200) {
      room.status = 'reveal';
      await roomRef.update({ status: 'reveal' });
    }

    const journey = await resolveLiveJourney(room.journeyId);
    const actor = resolveLeagueActor(req);
    return res.json(buildLiveGroupPayload(room, actor?.actorId || null, journey, nowMs));
  } catch (err) {
    console.error('GET /api/group-live/:code error:', err);
    return res.status(500).json({ error: 'Erro ao atualizar estado da mesa.' });
  }
});

// 3. Join live table room (works in lobby or mid-game!)
app.post('/api/group-live/:code/join', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const actor = resolveLeagueActor(req);
    if (!actor) return res.status(400).json({ error: 'Sessão inválida — recarrega a página.' });
    const code = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const nickname = String(req.body?.nickname || actor.defaultName || 'Jogador').trim().slice(0, 24);
    if (nickname.length < 2) {
      return res.status(400).json({ error: 'Escreve a tua alcunha (mínimo 2 letras).' });
    }

    const roomRef = db.collection('liveGroupRooms').doc(code);
    const snap = await roomRef.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Mesa não encontrada. Confirma o código de 6 letras.' });
    }
    const room = snap.data();
    const nowMs = Date.now();
    if (room.expiresAt && nowMs > Date.parse(room.expiresAt)) {
      return res.status(410).json({ error: 'Esta sessão já terminou. Cria uma nova mesa!' });
    }

    const players = { ...(room.players || {}) };
    const existing = players[actor.actorId];
    if (!existing && Object.keys(players).length >= 20) {
      return res.status(400).json({ error: 'Esta mesa já atingiu o limite de 20 jogadores.' });
    }
    players[actor.actorId] = existing
      ? { ...existing, nickname }
      : {
          actorId: actor.actorId,
          nickname,
          totalKm: 0,
          roundKm: 0,
          hits: 0,
          joinedAt: new Date(nowMs).toISOString(),
        };

    room.players = players;
    await roomRef.update({ players });

    const journey = await resolveLiveJourney(room.journeyId);
    return res.json(buildLiveGroupPayload(room, actor.actorId, journey, nowMs));
  } catch (err) {
    console.error('POST /api/group-live/:code/join error:', err);
    return res.status(500).json({ error: 'Erro ao entrar na mesa.' });
  }
});

// 4. Host starts Question 1 from lobby
app.post('/api/group-live/:code/start', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const actor = resolveLeagueActor(req);
    const code = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const roomRef = db.collection('liveGroupRooms').doc(code);
    const snap = await roomRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Mesa não encontrada.' });
    const room = snap.data();
    if (!actor || actor.actorId !== room.hostId) {
      return res.status(403).json({ error: 'Só o anfitrião pode iniciar o jogo.' });
    }

    const nowMs = Date.now();
    const timerSec = room.timerSec || 30;
    const updates = {
      status: 'question',
      qIndex: 0,
      questionStartedAtMs: nowMs,
      questionEndsAtMs: nowMs + timerSec * 1000,
    };
    Object.assign(room, updates);
    await roomRef.update(updates);

    const journey = await resolveLiveJourney(room.journeyId);
    return res.json(buildLiveGroupPayload(room, actor.actorId, journey, nowMs));
  } catch (err) {
    console.error('POST /api/group-live/:code/start error:', err);
    return res.status(500).json({ error: 'Erro ao iniciar a ronda.' });
  }
});

// 5. Player submits an answer (or passes) for the active question
app.post('/api/group-live/:code/answer', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const actor = resolveLeagueActor(req);
    if (!actor) return res.status(400).json({ error: 'Sessão inválida.' });
    const code = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const roomRef = db.collection('liveGroupRooms').doc(code);
    const snap = await roomRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Mesa não encontrada.' });
    const room = snap.data();

    const nowMs = Date.now();
    if (room.status !== 'question') {
      const journey = await resolveLiveJourney(room.journeyId);
      return res.json({ checkStatus: 'already_revealed', ...buildLiveGroupPayload(room, actor.actorId, journey, nowMs) });
    }

    const players = { ...(room.players || {}) };
    if (!players[actor.actorId]) {
      return res.status(403).json({ error: 'Não estás nesta mesa.' });
    }

    const qIdx = Number(room.qIndex || 0);
    const qKey = `${room.roundNumber || 1}_${qIdx}`;
    const answersByQ = { ...(room.answersByQ || {}) };
    const qAnswers = { ...(answersByQ[qKey] || {}) };
    const journey = await resolveLiveJourney(room.journeyId);
    const question = journey?.questions?.[qIdx];
    if (!question) return res.status(404).json({ error: 'Pergunta não encontrada.' });

    if (qAnswers[actor.actorId]) {
      return res.json({ checkStatus: 'locked', ...buildLiveGroupPayload(room, actor.actorId, journey, nowMs) });
    }

    const isPass = Boolean(req.body?.pass);
    const rawAnswer = String(req.body?.answer || '').trim().slice(0, 80);

    if (!isPass) {
      let result = matchAnswer(question, rawAnswer, { relaxedSpelling: Boolean(journey.isSub15) });
      if (result.status === 'no_match') {
        const key = normalizePt(rawAnswer);
        const isAiCandidate =
          key && key.length >= 2 && key.length <= 52 && !/^\d+$/.test(key) && !/(.)\1{3,}/.test(key);
        if (isAiCandidate && (req.user || allowGuestLiveAi(req))) {
          const aiRes = await judgeDailyAnswerLive({
            prompt: question.prompt,
            ruleNote: question.ruleNote || '',
            category: question.category || '',
            existingSample: (question.answers || []).slice(0, 10).map((a) => a.name),
            submittedText: rawAnswer,
            isSub15: Boolean(journey.isSub15),
          });
          if (aiRes?.evaluated && aiRes?.valid && aiRes.canonicalName) {
            const canonical = aiRes.canonicalName;
            const existingMatch = matchAnswer(question, canonical, {
              relaxedSpelling: Boolean(journey.isSub15),
            });
            if (existingMatch.status === 'matched' && existingMatch.answer) {
              result = existingMatch;
            } else {
              const newAnswer = {
                name: canonical,
                ...(key !== normalizePt(canonical) ? { aliases: [rawAnswer] } : {}),
                km: aiRes.km || 75,
                addedViaAIJudge: true,
                approvedAt: new Date().toISOString(),
              };
              result = { status: 'matched', answer: newAnswer };
              if (journey?.id) {
                const jRef = db.collection('journeys').doc(String(journey.id));
                const updatedQs = (journey.questions || []).map((qItem, idx) =>
                  idx === qIdx ? { ...qItem, answers: [...(qItem.answers || []), newAnswer] } : qItem
                );
                jRef.update({ questions: updatedQs }).catch(() => {});
                invalidateJourneysCache();
                propagateAnswerToSimilarJourneys(journey.id, question, newAnswer);
              }
            }
          }
        }
      }
      if (result.status !== 'matched') {
        return res.json({
          checkStatus: result.status,
          message:
            result.status === 'near_miss' || result.status === 'disambiguate'
              ? result.message
              : result.status === 'did_you_mean'
                ? 'Quiseste dizer…'
                : 'Não está na lista — tenta outra resposta!',
          suggestions: result.suggestions || [],
        });
      }

      const counts = journey.answerCounts?.[String(qIdx)] || {};
      const otherCount = counts[result.answer.name] || 0;
      const dyn = computeDynamicKm(getCalibratedCuratedKm(question, result.answer), otherCount, counts);
      const animal = getAnimalForKm(dyn.km);

      qAnswers[actor.actorId] = {
        matched: true,
        canonicalName: result.answer.name,
        km: dyn.km,
        animalId: animal.id,
        emoji: animal.emoji,
        passed: false,
        answeredAtMs: nowMs,
      };
      players[actor.actorId] = {
        ...players[actor.actorId],
        totalKm: (Number(players[actor.actorId].totalKm) || 0) + dyn.km,
        roundKm: (Number(players[actor.actorId].roundKm) || 0) + dyn.km,
        hits: (Number(players[actor.actorId].hits) || 0) + 1,
      };
    } else {
      qAnswers[actor.actorId] = {
        matched: false,
        canonicalName: null,
        km: 0,
        animalId: null,
        emoji: '—',
        passed: true,
        answeredAtMs: nowMs,
      };
    }

    answersByQ[qKey] = qAnswers;
    const playerIds = Object.keys(players);
    const allLocked = playerIds.length > 0 && playerIds.every((id) => Boolean(qAnswers[id]));
    const nextStatus = allLocked ? 'reveal' : 'question';

    const updates = {
      players,
      answersByQ,
      status: nextStatus,
    };
    Object.assign(room, updates);
    await roomRef.update(updates);

    return res.json({
      checkStatus: 'locked',
      ...buildLiveGroupPayload(room, actor.actorId, journey, nowMs),
    });
  } catch (err) {
    console.error('POST /api/group-live/:code/answer error:', err);
    return res.status(500).json({ error: 'Erro ao validar resposta.' });
  }
});

// 6. Host forces reveal early (e.g. if someone stepped away)
app.post('/api/group-live/:code/reveal', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const actor = resolveLeagueActor(req);
    const code = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const roomRef = db.collection('liveGroupRooms').doc(code);
    const snap = await roomRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Mesa não encontrada.' });
    const room = snap.data();
    if (!actor || actor.actorId !== room.hostId) {
      return res.status(403).json({ error: 'Só o anfitrião pode revelar a ronda.' });
    }
    const nowMs = Date.now();
    room.status = 'reveal';
    await roomRef.update({ status: 'reveal' });
    const journey = await resolveLiveJourney(room.journeyId);
    return res.json(buildLiveGroupPayload(room, actor.actorId, journey, nowMs));
  } catch (err) {
    console.error('POST /api/group-live/:code/reveal error:', err);
    return res.status(500).json({ error: 'Erro ao revelar respostas.' });
  }
});

// 7. Host advances from reveal -> next question or final podium
app.post('/api/group-live/:code/next', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const actor = resolveLeagueActor(req);
    const code = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const roomRef = db.collection('liveGroupRooms').doc(code);
    const snap = await roomRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Mesa não encontrada.' });
    const room = snap.data();
    if (!actor || actor.actorId !== room.hostId) {
      return res.status(403).json({ error: 'Só o anfitrião pode avançar.' });
    }

    const journey = await resolveLiveJourney(room.journeyId);
    const totalQ = (journey?.questions || []).length || 7;
    const nextIdx = Number(room.qIndex || 0) + 1;
    const nowMs = Date.now();
    const timerSec = room.timerSec || 30;

    let updates;
    if (nextIdx >= totalQ) {
      updates = { status: 'podium' };
    } else {
      updates = {
        status: 'question',
        qIndex: nextIdx,
        questionStartedAtMs: nowMs,
        questionEndsAtMs: nowMs + timerSec * 1000,
      };
    }

    Object.assign(room, updates);
    await roomRef.update(updates);
    return res.json(buildLiveGroupPayload(room, actor.actorId, journey, nowMs));
  } catch (err) {
    console.error('POST /api/group-live/:code/next error:', err);
    return res.status(500).json({ error: 'Erro ao avançar para a próxima pergunta.' });
  }
});

// 8. Host launches a NEW 7-question round inside the SAME live table room (for 1-2h sessions!)
app.post('/api/group-live/:code/new-round', optionalAuth, async (req, res) => {
  try {
    await ensureSeeded();
    const actor = resolveLeagueActor(req);
    const code = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const roomRef = db.collection('liveGroupRooms').doc(code);
    const snap = await roomRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Mesa não encontrada.' });
    const room = snap.data();
    if (!actor || actor.actorId !== room.hostId) {
      return res.status(403).json({ error: 'Só o anfitrião pode iniciar nova ronda.' });
    }

    const requestedJourneyId = String(req.body?.journeyId || 'today').trim();
    const timerSec = Number(req.body?.timerSec) === 60 ? 60 : Number(req.body?.timerSec) === 30 ? 30 : room.timerSec || 30;
    const resetScores = Boolean(req.body?.resetScores);
    const journey = await resolveLiveJourney(requestedJourneyId);
    if (!journey) return res.status(404).json({ error: 'Tema não encontrado.' });

    const nowMs = Date.now();
    const players = { ...(room.players || {}) };
    for (const id of Object.keys(players)) {
      players[id] = {
        ...players[id],
        roundKm: 0,
        ...(resetScores ? { totalKm: 0, hits: 0 } : {}),
      };
    }
    const played = Array.isArray(room.playedJourneyIds) ? [...room.playedJourneyIds] : [];
    if (!played.includes(journey.id)) played.push(journey.id);

    const updates = {
      status: 'question',
      roundNumber: (Number(room.roundNumber) || 1) + 1,
      journeyId: journey.id,
      journeyTheme: journey.theme || journey.badgeLabel || `Voltinha #${journey.number || ''}`,
      isSub15: Boolean(journey.isSub15),
      timerSec,
      qIndex: 0,
      questionStartedAtMs: nowMs,
      questionEndsAtMs: nowMs + timerSec * 1000,
      expiresAt: new Date(nowMs + LIVE_GROUP_TTL_MS).toISOString(),
      playedJourneyIds: played,
      players,
    };
    Object.assign(room, updates);
    await roomRef.update(updates);

    return res.json(buildLiveGroupPayload(room, actor.actorId, journey, nowMs));
  } catch (err) {
    console.error('POST /api/group-live/:code/new-round error:', err);
    return res.status(500).json({ error: 'Erro ao começar nova ronda.' });
  }
});

// =========================================================================
// PLAYER NUDGES & KUDOS (Cheer / Banter reactions in Rankings & Leagues)
// =========================================================================
const NUDGE_TYPES = {
  clap: { emoji: '👏', label: 'Boa!' },
  fire: { emoji: '🔥', label: 'Máquina!' },
  crown: { emoji: '👑', label: 'Lenda!' },
  turtle: { emoji: '🐢', label: 'Tão devagar…' },
  clown: { emoji: '🤡', label: 'A sério?!' },
};
const MAX_NUDGES_PER_DAY = 5;

app.post('/api/nudges/send', optionalAuth, async (req, res) => {
  try {
    const actor = resolveLeagueActor(req);
    if (!actor) {
      return res.status(400).json({ error: 'Sessão inválida — recarrega a página.' });
    }
    const fromId = actor.actorId;
    const toId = String(req.body?.toId || '').trim().slice(0, 80);
    const toName = String(req.body?.toName || 'Jogador').trim().slice(0, 32);
    const type = String(req.body?.type || '').trim();
    const nudgeDef = NUDGE_TYPES[type];

    if (!toId || !nudgeDef) {
      return res.status(400).json({ error: 'Reação ou destinatário inválido.' });
    }
    if (toId === fromId) {
      return res.status(400).json({ error: 'Não podes mandar uma reação a ti próprio!' });
    }

    const todayStr = getLisbonDateStr();
    const docId = `${todayStr}_${fromId}_${toId}`;
    const docRef = db.collection('playerNudges').doc(docId);
    const existingSnap = await docRef.get();

    // Check daily limit (max 5 distinct recipients per day)
    const sentTodaySnap = await db
      .collection('playerNudges')
      .where('fromId', '==', fromId)
      .where('dateStr', '==', todayStr)
      .get();

    if (!existingSnap.exists && sentTodaySnap.size >= MAX_NUDGES_PER_DAY) {
      return res.status(429).json({
        error: `Já enviaste ${MAX_NUDGES_PER_DAY} reações hoje — guarda mais picardias para amanhã!`,
      });
    }

    let fromName = String(req.body?.senderName || '').trim().slice(0, 32);
    if (!fromName && !actor.isGuest) {
      const pSnap = await db.collection('userProfiles').doc(fromId).get().catch(() => null);
      fromName = pSnap?.exists ? pSnap.data()?.nickname || actor.defaultName : actor.defaultName;
    }
    if (!fromName) fromName = 'Um viajante';

    const nowIso = new Date().toISOString();
    await docRef.set({
      fromId,
      fromName,
      toId,
      toName,
      type,
      emoji: nudgeDef.emoji,
      label: nudgeDef.label,
      dateStr: todayStr,
      seen: false,
      createdAt: nowIso,
    });

    const usedCount = existingSnap.exists ? sentTodaySnap.size : sentTodaySnap.size + 1;
    return res.json({
      ok: true,
      emoji: nudgeDef.emoji,
      label: nudgeDef.label,
      toName,
      remainingToday: Math.max(0, MAX_NUDGES_PER_DAY - usedCount),
    });
  } catch (err) {
    console.error('POST /api/nudges/send error:', err);
    return res.status(500).json({ error: 'Erro ao enviar reação.' });
  }
});

app.get('/api/nudges/inbox', optionalAuth, async (req, res) => {
  try {
    const actor = resolveLeagueActor(req);
    if (!actor) return res.json({ nudges: [] });

    const snap = await db
      .collection('playerNudges')
      .where('toId', '==', actor.actorId)
      .where('seen', '==', false)
      .limit(15)
      .get();

    const nudges = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    return res.json({ nudges });
  } catch (err) {
    console.error('GET /api/nudges/inbox error:', err);
    return res.json({ nudges: [] });
  }
});

app.post('/api/nudges/seen', optionalAuth, async (req, res) => {
  try {
    const actor = resolveLeagueActor(req);
    if (!actor) return res.json({ ok: true });

    const snap = await db
      .collection('playerNudges')
      .where('toId', '==', actor.actorId)
      .where('seen', '==', false)
      .limit(30)
      .get();

    if (!snap.empty) {
      const batch = db.batch();
      for (const d of snap.docs) {
        batch.update(d.ref, { seen: true });
      }
      await batch.commit();
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/nudges/seen error:', err);
    return res.status(500).json({ error: 'Erro ao marcar reações como vistas.' });
  }
});

// =========================================================================
// GARAGEM DA VOLTINHA — UNLOCKABLE AVATARS & COLLECTIBLE TROPHY BADGES
// =========================================================================
let lastRankingAwardCheckMs = 0;

function isXmasLaunchWeek(dateStr) {
  return typeof dateStr === 'string' && dateStr >= '2026-12-24' && dateStr <= '2026-12-31';
}

async function recordRunTrophies(actorId, { answers = [], dateStr = '', bestStreak = 0 } = {}) {
  if (!actorId) return;
  try {
    const ref = db.collection('playerAwards').doc(actorId);
    const snap = await ref.get();
    const cur = snap.exists ? snap.data() : {};
    const trophies = { ...(cur.trophies || {}) };
    let changed = false;

    const dStr = dateStr || getLisbonDateStr();
    if (isXmasLaunchWeek(dStr) && !trophies.xmas_pioneer) {
      trophies.xmas_pioneer = 1;
      changed = true;
    }
    const hits = Array.isArray(answers) ? answers.filter((a) => a && a.matched).length : 0;
    const lynxHits = Array.isArray(answers)
      ? answers.filter((a) => a && a.matched && Number(a.km) >= 100).length
      : 0;
    if (lynxHits > 0) {
      trophies.lynx_hunter = (trophies.lynx_hunter || 0) + lynxHits;
      changed = true;
    }
    if (hits >= 7) {
      trophies.perfect_7 = (trophies.perfect_7 || 0) + 1;
      changed = true;
    }
    if (bestStreak >= 7 && !trophies.streak_7) {
      trophies.streak_7 = 1;
      changed = true;
    }

    if (changed) {
      await ref.set(
        {
          avatarId: cur.avatarId || 'classic',
          trophies,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    console.error('recordRunTrophies error:', err);
  }
}

async function ensureRankingAwardsUpToDate() {
  const now = Date.now();
  if (now - lastRankingAwardCheckMs < 10 * 60 * 1000) return;
  lastRankingAwardCheckMs = now;

  try {
    const todayStr = getLisbonDateStr();
    const yesterdayStr = addDaysToDateStr(todayStr, -1);
    const datesToCheck = new Set([yesterdayStr]);
    if (todayStr > '2026-12-24') datesToCheck.add('2026-12-24');

    const { all: allJourneys } = await getLisbonPartition();
    for (const dStr of datesToCheck) {
      if (!dStr || dStr >= todayStr) continue;
      const awardRef = db.collection('rankingAwards').doc(`day_${dStr}`);
      const awardSnap = await awardRef.get();
      if (awardSnap.exists) continue;

      const dayJourney = (allJourneys || []).find((j) => !j.isSpecial && !j.isSub15 && j.dateStr === dStr);
      const scores = new Map();

      if (dayJourney?.id) {
        const runsSnap = await db
          .collection('journeyRuns')
          .where('journeyId', '==', dayJourney.id)
          .limit(200)
          .get();
        for (const rDoc of runsSnap.docs) {
          const r = rDoc.data();
          if (!r?.ownerId || r.timerOff || !(r.totalKm > 0)) continue;
          scores.set(r.ownerId, Math.max(scores.get(r.ownerId) || 0, Number(r.totalKm) || 0));
        }
      }

      const lbSnap = await db
        .collection('leaderboardEntries')
        .where('todayDate', '==', dStr)
        .limit(200)
        .get();
      for (const lDoc of lbSnap.docs) {
        const p = lDoc.data();
        if (!(p.todayKm > 0)) continue;
        scores.set(lDoc.id, Math.max(scores.get(lDoc.id) || 0, Number(p.todayKm) || 0));
      }

      const ranked = Array.from(scores.entries())
        .filter(([, km]) => km >= 50)
        .sort((a, b) => b[1] - a[1]);

      if (ranked.length > 0) {
        const top5 = ranked.slice(0, 5);
        for (let i = 0; i < top5.length; i++) {
          const [actorId] = top5[i];
          const pRef = db.collection('playerAwards').doc(actorId);
          const pSnap = await pRef.get();
          const cur = pSnap.exists ? pSnap.data() : {};
          const t = { ...(cur.trophies || {}) };
          t.top5_day = (t.top5_day || 0) + 1;
          if (i === 0) t.day_winner = (t.day_winner || 0) + 1;
          if (isXmasLaunchWeek(dStr) && !t.xmas_pioneer) t.xmas_pioneer = 1;
          await pRef.set(
            {
              avatarId: cur.avatarId || 'classic',
              trophies: t,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        }
      }

      await awardRef.set({
        dateStr: dStr,
        winnerId: ranked[0]?.[0] || null,
        top5Ids: ranked.slice(0, 5).map(([id]) => id),
        awardedAt: new Date().toISOString(),
      });
    }
  } catch (err) {
    console.error('ensureRankingAwardsUpToDate error:', err);
  }
}

function buildEffectiveTrophies(storedTrophies, player, { isLiveTop5Day = false, isLiveDayWinner = false, isLiveTop5Week = false, isLiveWeekChamp = false, todayStr = '' } = {}) {
  const t = { ...(storedTrophies || {}) };
  if (isXmasLaunchWeek(todayStr) && ((player?.daysPlayed || 0) > 0 || (player?.allTimeKm || 0) > 0 || (player?.todayKm || 0) > 0)) {
    if (!t.xmas_pioneer) t.xmas_pioneer = 1;
  }
  if ((player?.bestStreak || 0) >= 7 && !t.streak_7) {
    t.streak_7 = 1;
  }
  if (isLiveTop5Day && !t.top5_day) t.top5_day = 1;
  if (isLiveDayWinner && !t.day_winner) t.day_winner = 1;
  if (isLiveTop5Week && !t.top5_week) t.top5_week = 1;
  if (isLiveWeekChamp && !t.week_champ) t.week_champ = 1;
  return t;
}

app.get('/api/garage/me', optionalAuth, async (req, res) => {
  try {
    const actor = resolveLeagueActor(req);
    if (!actor) {
      return res.json({
        avatarId: 'classic',
        unlockedAvatars: ['classic'],
        trophies: {},
        stats: {},
      });
    }
    const actorId = actor.actorId;
    const todayStr = getLisbonDateStr();
    const weekKey = getWeekKey(todayStr);

    await ensureRankingAwardsUpToDate();

    const [awardSnap, lbSnap, topTodaySnap, topWeekSnap] = await Promise.all([
      db.collection('playerAwards').doc(actorId).get(),
      db.collection('leaderboardEntries').doc(actorId).get(),
      db.collection('leaderboardEntries').where('todayDate', '==', todayStr).limit(100).get(),
      db.collection('leaderboardEntries').where('weekKey', '==', weekKey).limit(100).get(),
    ]);

    const awardData = awardSnap.exists ? awardSnap.data() : {};
    const lbData = lbSnap.exists ? lbSnap.data() : {};

    const todayRanked = topTodaySnap.docs
      .map((d) => ({ id: d.id, km: d.data()?.todayKm || 0 }))
      .filter((x) => x.km >= 50)
      .sort((a, b) => b.km - a.km);
    const weekRanked = topWeekSnap.docs
      .map((d) => ({ id: d.id, km: d.data()?.weekKm || 0 }))
      .filter((x) => x.km >= 100)
      .sort((a, b) => b.km - a.km);

    const todayRankIdx = todayRanked.findIndex((x) => x.id === actorId);
    const weekRankIdx = weekRanked.findIndex((x) => x.id === actorId);

    const playerStats = {
      daysPlayed: lbData.daysPlayed || 0,
      allTimeKm: lbData.allTimeKm || 0,
      todayKm: lbData.todayDate === todayStr ? lbData.todayKm || 0 : 0,
      bestStreak: lbData.bestStreak || 0,
    };

    const isLiveTop5Day = todayRankIdx >= 0 && todayRankIdx < 5;
    const isLiveDayWinner = todayRankIdx === 0 && (todayRanked[0]?.km || 0) >= 80;
    const isLiveTop5Week = weekRankIdx >= 0 && weekRankIdx < 5;
    const isLiveWeekChamp = weekRankIdx === 0 && (weekRanked[0]?.km || 0) >= 150;

    const effectiveTrophies = buildEffectiveTrophies(awardData.trophies, playerStats, {
      isLiveTop5Day,
      isLiveDayWinner,
      isLiveTop5Week,
      isLiveWeekChamp,
      todayStr,
    });

    // Persist newly achieved live milestones so the player keeps them permanently
    const prevT = awardData.trophies || {};
    const needsPersist =
      Object.keys(effectiveTrophies).some((k) => (effectiveTrophies[k] || 0) > (prevT[k] || 0));
    if (needsPersist) {
      db.collection('playerAwards')
        .doc(actorId)
        .set(
          {
            avatarId: awardData.avatarId || 'classic',
            trophies: effectiveTrophies,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        )
        .catch(() => {});
    }

    const unlockedAvatars = computeUnlockedAvatars(effectiveTrophies, playerStats);
    const rawAvatar = awardData.avatarId || 'classic';
    const avatarId = unlockedAvatars.includes(rawAvatar) ? rawAvatar : 'classic';

    return res.json({
      avatarId,
      unlockedAvatars,
      trophies: effectiveTrophies,
      stats: playerStats,
    });
  } catch (err) {
    console.error('GET /api/garage/me error:', err);
    return res.json({
      avatarId: 'classic',
      unlockedAvatars: ['classic'],
      trophies: {},
      stats: {},
    });
  }
});

app.post('/api/garage/avatar', optionalAuth, async (req, res) => {
  try {
    const actor = resolveLeagueActor(req);
    if (!actor) {
      return res.status(400).json({ error: 'Sessão inválida — recarrega a página.' });
    }
    const actorId = actor.actorId;
    const avatarId = String(req.body?.avatarId || '').trim();
    if (!GARAGE_AVATAR_MAP[avatarId]) {
      return res.status(400).json({ error: 'Veículo inválido.' });
    }

    const todayStr = getLisbonDateStr();
    const weekKey = getWeekKey(todayStr);
    const [awardSnap, lbSnap, topTodaySnap, topWeekSnap] = await Promise.all([
      db.collection('playerAwards').doc(actorId).get(),
      db.collection('leaderboardEntries').doc(actorId).get(),
      db.collection('leaderboardEntries').where('todayDate', '==', todayStr).limit(100).get(),
      db.collection('leaderboardEntries').where('weekKey', '==', weekKey).limit(100).get(),
    ]);

    const awardData = awardSnap.exists ? awardSnap.data() : {};
    const lbData = lbSnap.exists ? lbSnap.data() : {};
    const todayRanked = topTodaySnap.docs
      .map((d) => ({ id: d.id, km: d.data()?.todayKm || 0 }))
      .filter((x) => x.km >= 50)
      .sort((a, b) => b.km - a.km);
    const weekRanked = topWeekSnap.docs
      .map((d) => ({ id: d.id, km: d.data()?.weekKm || 0 }))
      .filter((x) => x.km >= 100)
      .sort((a, b) => b.km - a.km);

    const todayRankIdx = todayRanked.findIndex((x) => x.id === actorId);
    const weekRankIdx = weekRanked.findIndex((x) => x.id === actorId);
    const playerStats = {
      daysPlayed: lbData.daysPlayed || 0,
      allTimeKm: lbData.allTimeKm || 0,
      todayKm: lbData.todayDate === todayStr ? lbData.todayKm || 0 : 0,
      bestStreak: lbData.bestStreak || 0,
    };

    const effectiveTrophies = buildEffectiveTrophies(awardData.trophies, playerStats, {
      isLiveTop5Day: todayRankIdx >= 0 && todayRankIdx < 5,
      isLiveDayWinner: todayRankIdx === 0 && (todayRanked[0]?.km || 0) >= 80,
      isLiveTop5Week: weekRankIdx >= 0 && weekRankIdx < 5,
      isLiveWeekChamp: weekRankIdx === 0 && (weekRanked[0]?.km || 0) >= 150,
      todayStr,
    });

    const unlockedAvatars = computeUnlockedAvatars(effectiveTrophies, playerStats);
    if (!unlockedAvatars.includes(avatarId)) {
      return res.status(403).json({
        error: `Ainda não desbloqueaste ${GARAGE_AVATAR_MAP[avatarId].name}: ${GARAGE_AVATAR_MAP[avatarId].unlockHint}.`,
      });
    }

    await db.collection('playerAwards').doc(actorId).set(
      {
        avatarId,
        trophies: effectiveTrophies,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    return res.json({ ok: true, avatarId, unlockedAvatars, trophies: effectiveTrophies });
  } catch (err) {
    console.error('POST /api/garage/avatar error:', err);
    return res.status(500).json({ error: 'Erro ao equipar veículo.' });
  }
});

// Submit "Isso devia contar" appeal — powered by Real-Time AI Judge (Google Search + Wikipedia + Vertex AI Gemini Flash)
// Open to both signed-in users and guests (rate-limited by input sanity).
app.post('/api/appeals', optionalAuth, async (req, res) => {
  try {
    const fallbackIp = String(req.headers['x-forwarded-for'] || req.ip || 'anon').split(',')[0].trim().slice(0, 24);
    const uid = req.user?.uid || `guest_${fallbackIp}`;
    const { journeyId, questionIndex, submittedText } = req.body || {};
    const qIdx = Number(questionIndex);
    const text = String(submittedText || '').trim().slice(0, 80);
    if (!journeyId || !Number.isInteger(qIdx) || qIdx < 0 || qIdx > 6 || text.length < 2) {
      return res.status(400).json({ error: 'Dados do pedido inválidos.' });
    }

    const journeyRef = db.collection('journeys').doc(String(journeyId));
    const journeySnap = await journeyRef.get();
    if (!journeySnap.exists) {
      return res.status(404).json({ error: 'Jornada não encontrada.' });
    }
    const journey = journeySnap.data();
    const q = journey.questions?.[qIdx];
    if (!q) {
      return res.status(404).json({ error: 'Pergunta não encontrada.' });
    }

    const buildApprovedPayload = async ({ finalName, baseKm, answerObj, aiApproved = false, customMsg = '' }) => {
      const counts = journey.answerCounts?.[String(qIdx)] || {};
      const otherCount = counts[finalName] || 0;
      const dyn = computeDynamicKm(baseKm, otherCount, counts);
      const animal = getAnimalForKm(dyn.km);
      const totalPlayers = journey.totalPlayers || 0;
      const percent =
        totalPlayers >= PERCENT_THRESHOLD
          ? Number((((otherCount + 1) / (totalPlayers + 1)) * 100).toFixed(1))
          : null;

      // If this signed-in user already finished the journey, credit their saved run immediately too
      let retro = { credited: false, delta: 0 };
      if (req.user?.uid) {
        retro = await creditUserRunRetroactively({
          ownerId: req.user.uid,
          journeyId: String(journeyId),
          qIdx,
          canonicalName: finalName,
          submittedText: text,
          km: dyn.km,
          animal,
        }).catch(() => ({ credited: false, delta: 0 }));
      }

      return {
        instantApproved: true,
        aiApproved,
        canonicalName: finalName,
        km: dyn.km,
        kmSeal: signKmSeal(String(journeyId), qIdx, finalName, dyn.km),
        isDynamicKm: dyn.isDynamic,
        animal,
        otherCount,
        totalPlayers,
        percent,
        percentThreshold: PERCENT_THRESHOLD,
        retroactiveCredited: retro.credited,
        answer: answerObj || { name: finalName, km: dyn.km },
        message:
          customMsg ||
          `🤖 Aprovado pelo Juiz IA! "${finalName}" contou (+${dyn.km} km)!`,
      };
    };

    // 1. Instant check: if it already matches now (e.g. recently approved)
    const instant = matchAnswer(q, text, { relaxedSpelling: Boolean(journey.isSub15) });
    if (instant.status === 'matched') {
      const baseKm = getCalibratedCuratedKm(q, instant.answer);
      const payload = await buildApprovedPayload({
        finalName: instant.answer.name,
        baseKm,
        answerObj: instant.answer,
        aiApproved: false,
        customMsg: `"${instant.answer.name}" já está na lista (+${baseKm} km) — pontos atribuídos!`,
      });
      return res.json(payload);
    }
    if (instant.status === 'near_miss' || instant.status === 'disambiguate') {
      return res.json({
        instantApproved: false,
        message: instant.message || 'Essa resposta não cumpre exatamente a regra desta pergunta.',
      });
    }

    // 2. Real-Time AI Judge (Google Search + Wikipedia grounding + Vertex AI Gemini Flash)
    const aiVerdict = await judgeAnswerWithAI({
      prompt: q.prompt,
      ruleNote: q.ruleNote || '',
      category: q.category || '',
      existingSample: (q.answers || []).slice(0, 12).map((a) => a.name),
      submittedText: text,
      isSub15: Boolean(journey.isSub15),
    });

    if (aiVerdict.evaluated && aiVerdict.valid) {
      const canonical = aiVerdict.canonicalName || text.charAt(0).toUpperCase() + text.slice(1);
      const existingMatch = matchAnswer(q, canonical, { relaxedSpelling: Boolean(journey.isSub15) });
      const textNorm = normalizePt(text);

      let finalName = canonical;
      let baseKm = aiVerdict.km || 75;
      let answerObj = null;

      if (existingMatch.status === 'matched' && existingMatch.answer) {
        finalName = existingMatch.answer.name;
        baseKm = getCalibratedCuratedKm(q, existingMatch.answer);
        answerObj = existingMatch.answer;
        if (textNorm && textNorm !== normalizePt(finalName)) {
          const updatedQuestions = [...journey.questions];
          const updatedAns = (q.answers || []).map((a) => {
            if (a.name !== finalName) return a;
            const existingAliases = Array.isArray(a.aliases) ? a.aliases : [];
            if (existingAliases.some((al) => normalizePt(al) === textNorm)) return a;
            return { ...a, aliases: [...existingAliases, text] };
          });
          updatedQuestions[qIdx] = { ...q, answers: updatedAns };
          await journeyRef.update({ questions: updatedQuestions });
          invalidateJourneysCache();
        }
      } else {
        const aliases = textNorm !== normalizePt(canonical) ? [text] : [];
        const newAnswer = {
          name: canonical,
          ...(aliases.length > 0 ? { aliases } : {}),
          km: baseKm,
          addedViaAIJudge: true,
          approvedAt: new Date().toISOString(),
        };
        answerObj = newAnswer;

        const updatedQuestions = [...journey.questions];
        updatedQuestions[qIdx] = {
          ...q,
          answers: [...(q.answers || []), newAnswer],
        };
        await journeyRef.update({ questions: updatedQuestions });
        invalidateJourneysCache();
        propagateAnswerToSimilarJourneys(journeyId, q, newAnswer);
      }

      db.collection('radarLearningLog')
        .add({
          journeyId: String(journeyId),
          qIdx,
          topicTag: q.topicTag || null,
          prompt: q.prompt || '',
          text: finalName,
          submittedText: text,
          action: 'ai_approved',
          km: baseKm,
          reason: aiVerdict.reason || '',
          createdAt: new Date().toISOString(),
        })
        .catch(() => {});

      const payload = await buildApprovedPayload({
        finalName,
        baseKm,
        answerObj,
        aiApproved: true,
      });
      return res.json(payload);
    }

    // 3. Fallback: queue for human Admin review / Radar
    const appealRef = db.collection('answerAppeals').doc();
    const appeal = {
      ownerId: uid,
      journeyId: String(journeyId),
      journeyNumber: journey.number,
      questionIndex: qIdx,
      questionPrompt: q.prompt,
      submittedText: text,
      status: 'pending',
      awardedKm: 0,
      awardedAnimalId: '',
      curatorNote: aiVerdict.evaluated ? `Juiz IA: ${aiVerdict.reason || 'inconclusivo'}` : '',
      notified: false,
      createdAt: new Date().toISOString(),
      reviewedAt: '',
    };
    await appealRef.set(appeal);
    return res.json({
      id: appealRef.id,
      appeal,
      message:
        aiVerdict.evaluated && aiVerdict.reason
          ? `🤖 Juiz IA: ${aiVerdict.reason} (enviado para revisão humana).`
          : 'Recebido! Vamos rever a tua resposta — se entrar na lista, recebes os km retroativamente.',
    });
  } catch (err) {
    console.error('POST /api/appeals error:', err);
    return res.status(500).json({ error: 'Erro ao enviar pedido.' });
  }
});

// Submit community UGC question suggestion
app.post('/api/suggestions', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const { category, prompt, ruleNote, exampleAnswers, authorName, district } = req.body || {};
    const cleanPrompt = String(prompt || '').trim().slice(0, 200);
    if (cleanPrompt.length < 6) {
      return res.status(400).json({ error: 'Escreve uma pergunta com pelo menos 6 caracteres.' });
    }

    let finalAuthorName = String(authorName || '').trim();
    let finalDistrict = String(district || '').trim();
    if (!finalAuthorName || !finalDistrict) {
      try {
        const userSnap = await db.collection('users').doc(uid).get();
        if (userSnap.exists) {
          const u = userSnap.data() || {};
          if (!finalAuthorName && u.nickname) finalAuthorName = String(u.nickname).trim();
          if (!finalDistrict && u.district) finalDistrict = String(u.district).trim();
        }
      } catch {
        // Ignore profile lookup error and fall back to token name
      }
    }
    if (!finalAuthorName && req.user.name) {
      finalAuthorName = String(req.user.name).trim();
    }

    const ref = db.collection('questionSuggestions').doc();
    const suggestion = {
      ownerId: uid,
      category: String(category || 'Vida Portuguesa').slice(0, 64),
      prompt: cleanPrompt,
      ruleNote: String(ruleNote || '').trim().slice(0, 200),
      exampleAnswers: String(exampleAnswers || '').trim().slice(0, 500),
      authorName: finalAuthorName.slice(0, 40),
      district: finalDistrict.slice(0, 60),
      suggestedBy: formatAuthorCredit(finalAuthorName, finalDistrict),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    await ref.set(suggestion);
    return res.json({ id: ref.id, suggestion });
  } catch (err) {
    console.error('POST /api/suggestions error:', err);
    return res.status(500).json({ error: 'Erro ao enviar sugestão.' });
  }
});

// Curator / Admin endpoints
app.get('/api/curator/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const appealsSnap = await db.collection('answerAppeals').orderBy('createdAt', 'desc').limit(50).get();
    const suggestionsSnap = await db.collection('questionSuggestions').orderBy('createdAt', 'desc').limit(50).get();
    return res.json({
      appeals: appealsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      suggestions: suggestionsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    });
  } catch (err) {
    console.error('GET /api/curator/overview error:', err);
    return res.status(500).json({ error: 'Erro ao carregar painel de curadoria.' });
  }
});

app.post('/api/curator/appeals/:appealId/review', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { decision, km, canonicalName, curatorNote } = req.body || {};
    const appealRef = db.collection('answerAppeals').doc(req.params.appealId);
    const appealSnap = await appealRef.get();
    if (!appealSnap.exists) {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }
    const appeal = appealSnap.data();

    if (decision === 'rejected') {
      await appealRef.update({
        status: 'rejected',
        curatorNote: String(curatorNote || '').slice(0, 240),
        reviewedAt: new Date().toISOString(),
        notified: true,
      });
      return res.json({ ok: true, status: 'rejected' });
    }

    const validKm = [10, 25, 40, 55, 75, 100].includes(Number(km)) ? Number(km) : 75;
    const finalName = String(canonicalName || appeal.submittedText).trim();
    const animal = getAnimalForKm(validKm);

    // 1. Add answer (or alias) to the journey in Firestore & propagate to similar questions
    const journeyRef = db.collection('journeys').doc(appeal.journeyId);
    const journeySnap = await journeyRef.get();
    if (journeySnap.exists) {
      const j = journeySnap.data();
      const questions = [...(j.questions || [])];
      const q = questions[appeal.questionIndex];
      if (q) {
        const finalNorm = normalizePt(finalName);
        const subNorm = normalizePt(appeal.submittedText || '');
        const existingIdx = (q.answers || []).findIndex((a) => normalizePt(a.name) === finalNorm);
        if (existingIdx >= 0) {
          const target = q.answers[existingIdx];
          const existingAliases = Array.isArray(target.aliases) ? target.aliases : [];
          if (subNorm && subNorm !== finalNorm && !existingAliases.some((al) => normalizePt(al) === subNorm)) {
            const updatedAnswers = [...q.answers];
            updatedAnswers[existingIdx] = { ...target, aliases: [...existingAliases, appeal.submittedText] };
            questions[appeal.questionIndex] = { ...q, answers: updatedAnswers };
            await journeyRef.update({ questions });
            invalidateJourneysCache();
          }
        } else {
          const newAnswer = {
            name: finalName,
            ...(subNorm && subNorm !== finalNorm ? { aliases: [appeal.submittedText] } : {}),
            km: validKm,
            addedViaAppeal: true,
            curatorApproved: true,
            approvedAt: new Date().toISOString(),
          };
          questions[appeal.questionIndex] = {
            ...q,
            answers: [...(q.answers || []), newAnswer],
          };
          await journeyRef.update({ questions });
          invalidateJourneysCache();
          propagateAnswerToSimilarJourneys(appeal.journeyId, q, newAnswer);
        }
      }
    }

    // 2. Retroactively credit km to the player's run if it improves their score
    await creditUserRunRetroactively({
      ownerId: appeal.ownerId,
      journeyId: appeal.journeyId,
      qIdx: appeal.questionIndex,
      canonicalName: finalName,
      submittedText: appeal.submittedText,
      km: validKm,
      animal,
    });

    await appealRef.update({
      status: 'approved',
      awardedKm: validKm,
      awardedAnimalId: animal.id,
      curatorNote: String(curatorNote || '').slice(0, 240),
      reviewedAt: new Date().toISOString(),
      notified: false,
    });

    return res.json({ ok: true, status: 'approved', awardedKm: validKm });
  } catch (err) {
    console.error('POST /api/curator/appeals/:id/review error:', err);
    return res.status(500).json({ error: 'Erro ao rever pedido.' });
  }
});

async function calibrateSuggestionDoc(ref, existing, { force = false } = {}) {
  if (!force && Array.isArray(existing.calibratedAnswers) && existing.calibratedAnswers.length >= 5) {
    return {
      calibratedPrompt: existing.calibratedPrompt || existing.prompt,
      calibratedRuleNote: existing.calibratedRuleNote || existing.ruleNote || '',
      calibratedAnswers: existing.calibratedAnswers,
      calibratedBy: existing.calibratedBy || 'curated',
      calibratedAt: existing.calibratedAt || new Date().toISOString(),
      calibrationWarning: '',
    };
  }

  const aiRes = await generateCalibratedAnswersForSuggestion({
    prompt: existing.prompt,
    category: existing.category || 'Vida Portuguesa',
    ruleNote: existing.ruleNote || '',
    exampleAnswers: existing.exampleAnswers || '',
  });

  const answers =
    Array.isArray(aiRes?.answers) && aiRes.answers.length > 0
      ? aiRes.answers
      : parseExampleAnswersFallback(existing.exampleAnswers || '');
  const nowIso = new Date().toISOString();
  const patch = {
    calibratedPrompt: aiRes?.calibratedPrompt || existing.prompt || '',
    calibratedRuleNote: aiRes?.calibratedRuleNote || existing.ruleNote || '',
    calibratedAnswers: answers,
    calibratedBy: aiRes?.ok ? 'vertex_ai' : 'fallback',
    calibratedAt: nowIso,
  };
  await ref.update(patch);
  return {
    ...patch,
    calibrationWarning: aiRes?.ok ? '' : aiRes?.reason || 'Fallback local usado.',
  };
}

app.post('/api/curator/suggestions/:suggestionId/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const status = ['pending', 'approved', 'scheduled', 'rejected'].includes(req.body?.status)
      ? req.body.status
      : 'approved';
    const ref = db.collection('questionSuggestions').doc(req.params.suggestionId);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Sugestão não encontrada.' });
    }
    const existing = snap.data() || {};
    const statusPatch = { status };
    if (status === 'approved') {
      statusPatch.approvedAt = new Date().toISOString();
    }
    await ref.update(statusPatch);

    let calibration = null;
    if (status === 'approved') {
      calibration = await calibrateSuggestionDoc(ref, existing, {
        force: Boolean(req.body?.recalibrate),
      });
    }

    const updated = { id: snap.id, ...existing, ...statusPatch, ...(calibration || {}) };
    return res.json({
      ok: true,
      status,
      suggestion: updated,
      calibrationWarning: calibration?.calibrationWarning || '',
    });
  } catch (err) {
    console.error('POST /api/curator/suggestions/:id/status error:', err);
    return res.status(500).json({ error: 'Erro ao atualizar sugestão.' });
  }
});

app.post('/api/curator/suggestions/:suggestionId/calibrate', requireAuth, requireAdmin, async (req, res) => {
  try {
    const ref = db.collection('questionSuggestions').doc(req.params.suggestionId);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Sugestão não encontrada.' });
    }
    const existing = snap.data() || {};
    const calibration = await calibrateSuggestionDoc(ref, existing, { force: true });
    return res.json({
      ok: true,
      suggestion: { id: snap.id, ...existing, ...calibration },
      calibrationWarning: calibration.calibrationWarning || '',
    });
  } catch (err) {
    console.error('POST /api/curator/suggestions/:id/calibrate error:', err);
    return res.status(500).json({ error: 'Erro ao calibrar lista de respostas.' });
  }
});

// 1-click publish of an approved (or pending) community suggestion into a future date:
// replaces the matching slot on that future date's journey (or creates the day's journey with Autopilot).
app.post('/api/curator/suggestions/:suggestionId/publish', requireAuth, requireAdmin, async (req, res) => {
  try {
    const ref = db.collection('questionSuggestions').doc(req.params.suggestionId);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Sugestão não encontrada.' });
    }
    const existing = snap.data() || {};
    const {
      dateStr,
      slotIndex,
      suggestedBy,
      prompt,
      ruleNote,
      category,
      topicTag,
      isPerson,
      answers,
      recalibrate,
    } = req.body || {};

    let calibration = null;
    const hasCustomAnswers = Array.isArray(answers) && answers.length >= 5;
    const hasSavedCalibrated =
      Array.isArray(existing.calibratedAnswers) && existing.calibratedAnswers.length >= 5;
    if (!hasCustomAnswers && (!hasSavedCalibrated || Boolean(recalibrate))) {
      calibration = await calibrateSuggestionDoc(ref, existing, { force: Boolean(recalibrate) });
    }

    const effective = { ...existing, ...(calibration || {}) };
    const finalPrompt = String(prompt || effective.calibratedPrompt || effective.prompt || '')
      .trim()
      .slice(0, 200);
    const finalRuleNote = String(
      ruleNote !== undefined ? ruleNote : effective.calibratedRuleNote || effective.ruleNote || ''
    )
      .trim()
      .slice(0, 220);
    const finalCategory = String(category || effective.category || 'Vida Portuguesa').trim();
    const finalAnswers = hasCustomAnswers
      ? answers
      : Array.isArray(effective.calibratedAnswers) && effective.calibratedAnswers.length > 0
        ? effective.calibratedAnswers
        : parseExampleAnswersFallback(effective.exampleAnswers || '');
    const finalCredit = await resolveSuggestionCredit(effective, suggestedBy);

    const parsedSlotIndex =
      slotIndex !== undefined && slotIndex !== null && slotIndex !== '' ? Number(slotIndex) : undefined;

    const publishRes = await publishQuestionToFutureDate({
      dateStr,
      slotIndex: Number.isInteger(parsedSlotIndex) ? parsedSlotIndex : undefined,
      question: {
        category: finalCategory,
        prompt: finalPrompt,
        ruleNote: finalRuleNote,
        topicTag: String(topicTag || '').trim(),
        suggestedBy: finalCredit,
        isPerson: Boolean(isPerson),
        answers: finalAnswers,
      },
      sourceSuggestionId: snap.id,
      actorEmail: req.user.email || req.user.uid,
    });

    // If this suggestion was already placed in another unplayed future journey/slot, restore that old slot via Autopilot
    const todayLisbonStr = getLisbonDateStr();
    const prevJourneyId = String(existing.scheduledJourneyId || '').trim();
    const prevDateStr = String(existing.scheduledDateStr || '').trim();
    const movedJourney = prevJourneyId && prevJourneyId !== publishRes.journey.id;
    const movedSlotSameJourney =
      prevJourneyId === publishRes.journey.id &&
      Number.isInteger(existing.scheduledSlotIndex) &&
      existing.scheduledSlotIndex !== publishRes.slotIndex;
    if (prevJourneyId && prevDateStr > todayLisbonStr && (movedJourney || movedSlotSameJourney)) {
      try {
        const prevRef = db.collection('journeys').doc(prevJourneyId);
        const prevSnap = await prevRef.get();
        if (prevSnap.exists) {
          const prevData = prevSnap.data() || {};
          const prevQs = Array.isArray(prevData.questions) ? [...prevData.questions] : [];
          if ((prevData.totalPlayers || 0) === 0 && prevQs.length === AUTOPILOT_CORE_CATEGORIES.length) {
            const oldIdx = prevQs.findIndex(
              (q, idx) =>
                String(q?.sourceSuggestionId || '').trim() === snap.id &&
                (movedJourney || idx !== publishRes.slotIndex)
            );
            if (oldIdx >= 0) {
              const allNow = await getAllJourneys(true);
              const skipSlots = new Set(
                AUTOPILOT_CORE_CATEGORIES.map((_, i) => i).filter((i) => i !== oldIdx)
              );
              const existingPrompts = new Set(
                prevQs.map((q) => computePromptHash(q?.prompt || '')).filter(Boolean)
              );
              const usedTags = new Set(
                prevQs
                  .filter((_, i) => i !== oldIdx)
                  .map((q) => inferTopicTag(q))
                  .filter(Boolean)
              );
              const [replacement] = buildAutopilotSlotsForDate(prevDateStr, allNow, {
                skipSlots,
                existingPrompts,
                usedTags,
              });
              if (replacement) {
                const { index: _i, fromCuratedBank: _f, ...cleanReplacement } = replacement;
                prevQs[oldIdx] = cleanReplacement;
                await prevRef.update({ questions: prevQs, updatedAt: new Date().toISOString() });
                invalidateJourneysCache();
              }
            }
          }
        }
      } catch (cleanupErr) {
        console.warn('Could not restore previous future slot after reschedule:', cleanupErr?.message || cleanupErr);
      }
    }

    const nowIso = new Date().toISOString();
    const suggestionPatch = {
      status: 'scheduled',
      approvedAt: existing.approvedAt || nowIso,
      scheduledAt: nowIso,
      scheduledJourneyId: publishRes.journey.id,
      scheduledJourneyNumber: publishRes.journey.number,
      scheduledDateStr: publishRes.journey.dateStr,
      scheduledSlotIndex: publishRes.slotIndex,
      suggestedBy: finalCredit,
      calibratedPrompt: finalPrompt,
      calibratedRuleNote: finalRuleNote,
      calibratedAnswers: publishRes.question.answers,
    };
    await ref.update(suggestionPatch);

    return res.json({
      ok: true,
      action: publishRes.action,
      journey: publishRes.journey,
      slotIndex: publishRes.slotIndex,
      category: publishRes.category,
      replacedPrompt: publishRes.replacedPrompt,
      suggestedBy: finalCredit,
      suggestion: { id: snap.id, ...effective, ...suggestionPatch },
      calibrationWarning: calibration?.calibrationWarning || '',
    });
  } catch (err) {
    console.error('POST /api/curator/suggestions/:id/publish error:', err);
    return res.status(err.status || 500).json({
      error: err.message || 'Erro ao publicar sugestão na data futura.',
    });
  }
});

app.post('/api/curator/config', requireAuth, requireAdmin, async (req, res) => {
  try {
    const cleanUrl = (v) => {
      const s = String(v || '').trim().slice(0, 300);
      return s && (s.startsWith('https://') || s.startsWith('http://')) ? s : '';
    };
    const rawGa4 = String(req.body?.ga4MeasurementId ?? '').trim().toUpperCase().slice(0, 32);
    const cleanGa4 = rawGa4 && /^(G|GTM)-[A-Z0-9]{4,20}$/.test(rawGa4) ? rawGa4 : '';

    if (req.body?.ga4Only) {
      await db
        .collection('appConfig')
        .doc('public')
        .set({ ga4MeasurementId: cleanGa4, updatedAt: new Date().toISOString() }, { merge: true });
      invalidatePublicConfigCache();
      return res.json({ ok: true, config: { ga4MeasurementId: cleanGa4 } });
    }

    if (req.body?.remindersOnly) {
      const cleanVapid = String(req.body?.fcmVapidKey || '').trim().slice(0, 180);
      const cleanWaChannel = cleanUrl(req.body?.whatsappChannelUrl);
      await db
        .collection('appConfig')
        .doc('public')
        .set(
          {
            fcmVapidKey: cleanVapid,
            whatsappChannelUrl: cleanWaChannel,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      invalidatePublicConfigCache();
      return res.json({
        ok: true,
        config: { fcmVapidKey: cleanVapid, whatsappChannelUrl: cleanWaChannel },
      });
    }

    const next = {
      adsenseClient: String(req.body?.adsenseClient || '').trim().slice(0, 64),
      adsenseSlot: String(req.body?.adsenseSlot || '').trim().slice(0, 64),
      bicaUrl: cleanUrl(req.body?.bicaUrl),
      mbwayNote: String(req.body?.mbwayNote || '').trim().slice(0, 64),
      sponsorName: String(req.body?.sponsorName || '').trim().slice(0, 80),
      sponsorTagline: String(req.body?.sponsorTagline || '').trim().slice(0, 160),
      sponsorUrl: cleanUrl(req.body?.sponsorUrl),
      updatedAt: new Date().toISOString(),
    };
    if (req.body?.ga4MeasurementId !== undefined) {
      next.ga4MeasurementId = cleanGa4;
    }
    if (req.body?.fcmVapidKey !== undefined) {
      next.fcmVapidKey = String(req.body.fcmVapidKey || '').trim().slice(0, 180);
    }
    if (req.body?.whatsappChannelUrl !== undefined) {
      next.whatsappChannelUrl = cleanUrl(req.body.whatsappChannelUrl);
    }
    await db.collection('appConfig').doc('public').set(next, { merge: true });
    invalidatePublicConfigCache();
    return res.json({ ok: true, config: next });
  } catch (err) {
    console.error('POST /api/curator/config error:', err);
    return res.status(500).json({ error: 'Erro ao guardar configuração.' });
  }
});

// Subscribe to daily FCM Push reminders
app.post('/api/reminders/subscribe', optionalAuth, async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!token || token.length < 20 || token.length > 512) {
      return res.status(400).json({ error: 'Token de notificação inválido.' });
    }
    const preferredHour = [9, 13, 20].includes(Number(req.body?.preferredHour))
      ? Number(req.body.preferredHour)
      : 20;
    const rawGuestId = String(req.body?.guestId || '').trim();
    const cleanGuestId = /^vg_[a-zA-Z0-9_-]{8,48}$/.test(rawGuestId) ? rawGuestId : '';
    const tokenId = crypto.createHash('sha256').update(token).digest('hex').slice(0, 32);

    const payload = {
      token,
      preferredHour,
      timezone: 'Europe/Lisbon',
      active: true,
      updatedAt: new Date().toISOString(),
    };
    if (req.user?.uid) {
      payload.ownerId = req.user.uid;
    }
    if (cleanGuestId) {
      payload.guestId = cleanGuestId;
    }

    await db.collection('pushSubscribers').doc(tokenId).set(payload, { merge: true });

    return res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/reminders/subscribe error:', err);
    return res.status(500).json({ error: 'Erro ao guardar subscrição de notificações.' });
  }
});

async function getTodayPlayedPushActors(todayJourney, todayLisbonStr) {
  const playedUids = new Set();
  const playedGuestIds = new Set();

  const [runsSnap, lbTodaySnap, freshJourneySnap] = await Promise.all([
    todayJourney?.id
      ? db.collection('journeyRuns').where('journeyId', '==', todayJourney.id).get().catch(() => null)
      : Promise.resolve(null),
    todayLisbonStr
      ? db.collection('leaderboardEntries').where('todayDate', '==', todayLisbonStr).get().catch(() => null)
      : Promise.resolve(null),
    todayJourney?.id
      ? db.collection('journeys').doc(todayJourney.id).get().catch(() => null)
      : Promise.resolve(null),
  ]);

  if (runsSnap) {
    for (const d of runsSnap.docs) {
      const uid = d.data()?.ownerId;
      if (uid) playedUids.add(uid);
    }
  }
  if (lbTodaySnap) {
    for (const d of lbTodaySnap.docs) {
      if (d.id.startsWith('guest_')) {
        playedGuestIds.add(d.id.slice(6));
      } else {
        playedUids.add(d.id);
      }
    }
  }
  const playedGuestsMap = freshJourneySnap?.exists
    ? freshJourneySnap.data()?.playedGuests
    : todayJourney?.playedGuests;
  if (playedGuestsMap && typeof playedGuestsMap === 'object') {
    for (const gid of Object.keys(playedGuestsMap)) {
      if (playedGuestsMap[gid]) playedGuestIds.add(gid);
    }
  }

  return { playedUids, playedGuestIds };
}

// Admin: push subscriber count
app.get('/api/curator/reminders/stats', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const snap = await db.collection('pushSubscribers').where('active', '==', true).get();
    return res.json({ activeSubscribers: snap.size });
  } catch (err) {
    console.error('GET /api/curator/reminders/stats error:', err);
    return res.status(500).json({ error: 'Erro ao carregar subscritores.' });
  }
});

// Admin: send daily FCM push reminder to active subscribers who haven't played today yet
app.post('/api/curator/reminders/send', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { todayLisbonStr, todayJourney } = await getLisbonPartition();
    const numStr = String(todayJourney?.number || 1).padStart(3, '0');
    const title =
      String(req.body?.title || '').trim().slice(0, 80) ||
      `🧭 Voltinha #${numStr} disponível!`;
    const body =
      String(req.body?.body || '').trim().slice(0, 180) ||
      `${todayJourney?.theme || 'Nova estrada por Portugal'} — 7 perguntas, 30s cada. Mantém a tua série viva!`;

    const subSnap = await db.collection('pushSubscribers').where('active', '==', true).get();
    if (subSnap.empty) {
      return res.json({ sent: 0, failed: 0, skippedAlreadyPlayed: 0, totalActive: 0 });
    }

    // Check which signed-in and guest players already finished today's journey
    const { playedUids, playedGuestIds } = await getTodayPlayedPushActors(todayJourney, todayLisbonStr);

    const targets = [];
    let skippedAlreadyPlayed = 0;
    for (const docSnap of subSnap.docs) {
      const sub = docSnap.data();
      if (
        (sub.ownerId && playedUids.has(sub.ownerId)) ||
        (sub.guestId && playedGuestIds.has(sub.guestId))
      ) {
        skippedAlreadyPlayed += 1;
        continue;
      }
      if (sub.token) targets.push({ id: docSnap.id, token: sub.token });
    }

    if (targets.length === 0) {
      return res.json({
        sent: 0,
        failed: 0,
        skippedAlreadyPlayed,
        totalActive: subSnap.size,
      });
    }

    const messaging = getAdminMessaging();
    let sent = 0;
    let failed = 0;
    const staleIds = [];

    // Send in batches of 500 (FCM multicast limit)
    for (let i = 0; i < targets.length; i += 500) {
      const batch = targets.slice(i, i + 500);
      const response = await messaging.sendEachForMulticast({
        tokens: batch.map((b) => b.token),
        notification: { title, body },
        data: { url: 'https://voltinha.pt/' },
        webpush: {
          fcmOptions: { link: 'https://voltinha.pt/' },
        },
      });
      sent += response.successCount;
      failed += response.failureCount;
      response.responses.forEach((r, idx) => {
        if (
          !r.success &&
          ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(
            r.error?.code
          )
        ) {
          staleIds.push(batch[idx].id);
        }
      });
    }

    // Deactivate expired/unregistered tokens
    for (const staleId of staleIds) {
      await db.collection('pushSubscribers').doc(staleId).set({ active: false }, { merge: true }).catch(() => {});
    }

    return res.json({
      sent,
      failed,
      skippedAlreadyPlayed,
      totalActive: subSnap.size,
    });
  } catch (err) {
    console.error('POST /api/curator/reminders/send error:', err);
    return res.status(500).json({ error: err.message || 'Erro ao enviar notificações push.' });
  }
});

// Automated Cloud Scheduler FCM Push endpoint:
// - type=morning (09:00 Europe/Lisbon): daily new route announcement to subscribers who haven't played yet
// - type=streak_rescue (21:00 Europe/Lisbon): personalized streak-rescue nudge (or evening reminder) before midnight
app.post('/api/cron/reminders', async (req, res) => {
  try {
    const expectedSecret = String(process.env.CRON_SECRET || '').trim();
    const providedSecret = String(req.headers['x-voltinha-cron-secret'] || '').trim();
    if (
      !expectedSecret ||
      !providedSecret ||
      expectedSecret.length !== providedSecret.length ||
      !crypto.timingSafeEqual(Buffer.from(expectedSecret), Buffer.from(providedSecret))
    ) {
      return res.status(403).json({ error: 'Unauthorized cron caller.' });
    }

    const type = req.query.type === 'streak_rescue' || req.body?.type === 'streak_rescue'
      ? 'streak_rescue'
      : 'morning';

    const { todayLisbonStr, todayJourney } = await getLisbonPartition();
    if (!todayJourney?.id) {
      return res.json({ ok: true, type, sent: 0, reason: 'No active journey today' });
    }

    const numStr = String(todayJourney.number || 1).padStart(3, '0');
    const route = todayJourney.route || getRouteById(todayJourney.routeId);
    const routeName = route?.name || todayJourney.theme || 'Nova estrada por Portugal';
    const landmarks = Array.isArray(route?.landmarks) ? route.landmarks : [];
    const routeSpan =
      landmarks.length >= 2
        ? `${landmarks[0].name} → ${landmarks[landmarks.length - 1].name}`
        : '';

    const subSnap = await db.collection('pushSubscribers').where('active', '==', true).get();
    if (subSnap.empty) {
      return res.json({ ok: true, type, date: todayLisbonStr, sent: 0, totalActive: 0 });
    }

    // Find all signed-in & guest players who already finished today's journey
    const { playedUids, playedGuestIds } = await getTodayPlayedPushActors(todayJourney, todayLisbonStr);

    // For streak_rescue, load user streaks (userProfiles for Google users, leaderboardEntries for guests)
    const userStreakMap = new Map();
    const guestStreakMap = new Map();
    if (type === 'streak_rescue') {
      const ownerIds = Array.from(
        new Set(
          subSnap.docs
            .map((d) => d.data()?.ownerId)
            .filter((uid) => uid && !playedUids.has(uid))
        )
      );
      const guestIds = Array.from(
        new Set(
          subSnap.docs
            .map((d) => d.data())
            .filter((s) => !s?.ownerId && s?.guestId && !playedGuestIds.has(s.guestId))
            .map((s) => s.guestId)
        )
      );
      await Promise.all([
        ...ownerIds.map(async (uid) => {
          try {
            const uSnap = await db.collection('userProfiles').doc(uid).get();
            if (uSnap.exists) {
              userStreakMap.set(uid, Number(uSnap.data()?.streak || 0));
            }
          } catch {}
        }),
        ...guestIds.map(async (gid) => {
          try {
            const gSnap = await db.collection('leaderboardEntries').doc(`guest_${gid}`).get();
            if (gSnap.exists) {
              guestStreakMap.set(gid, Number(gSnap.data()?.streak || 0));
            }
          } catch {}
        }),
      ]);
    }

    const sentDateField = type === 'morning' ? 'lastMorningDate' : 'lastRescueDate';
    const messages = [];
    const targetDocIds = [];
    let skippedAlreadyPlayed = 0;
    let skippedAlreadySent = 0;

    for (const docSnap of subSnap.docs) {
      const sub = docSnap.data();
      if (!sub?.token) continue;
      if (
        (sub.ownerId && playedUids.has(sub.ownerId)) ||
        (sub.guestId && playedGuestIds.has(sub.guestId))
      ) {
        skippedAlreadyPlayed += 1;
        continue;
      }
      if (sub[sentDateField] === todayLisbonStr) {
        skippedAlreadySent += 1;
        continue;
      }

      let title = '';
      let body = '';
      if (type === 'morning') {
        title = `🧭 Voltinha #${numStr} — Nova estrada aberta!`;
        body = routeSpan
          ? `${routeName} (${routeSpan}). 7 perguntas sobre Portugal em 3 minutos!`
          : `${todayJourney.theme || routeName} — 7 perguntas sobre Portugal em 3 minutos!`;
      } else {
        const streak = sub.ownerId
          ? userStreakMap.get(sub.ownerId) || 0
          : sub.guestId
            ? guestStreakMap.get(sub.guestId) || 0
            : 0;
        if (streak >= 2) {
          title = `⚡ Não percas a tua série de ${streak} dias!`;
          body = `Faltam 3 horas para a meia-noite — joga a Voltinha #${numStr} (${routeName}) antes de fechar!`;
        } else {
          title = `🌙 Ainda vais a tempo da Voltinha #${numStr}!`;
          body = `${todayJourney.theme || routeName} — 7 perguntas rápidas antes da meia-noite.`;
        }
      }

      messages.push({
        token: sub.token,
        notification: { title, body },
        data: { url: 'https://voltinha.pt/', type, date: todayLisbonStr },
        webpush: {
          notification: {
            icon: 'https://voltinha.pt/icon-192.png',
            badge: 'https://voltinha.pt/icon-192.png',
          },
          fcmOptions: { link: 'https://voltinha.pt/' },
        },
      });
      targetDocIds.push(docSnap.id);
    }

    let sent = 0;
    let failed = 0;
    const sentDocIds = [];
    const staleIds = [];

    if (messages.length > 0) {
      const messaging = getAdminMessaging();
      for (let i = 0; i < messages.length; i += 500) {
        const batchMsgs = messages.slice(i, i + 500);
        const batchIds = targetDocIds.slice(i, i + 500);
        const response = await messaging.sendEach(batchMsgs);
        sent += response.successCount;
        failed += response.failureCount;
        response.responses.forEach((r, idx) => {
          if (r.success) {
            sentDocIds.push(batchIds[idx]);
          } else if (
            ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(
              r.error?.code
            )
          ) {
            staleIds.push(batchIds[idx]);
          }
        });
      }
    }

    // Mark delivered subscribers for today (idempotency) and deactivate expired tokens
    const nowIso = new Date().toISOString();
    await Promise.all([
      ...sentDocIds.map((id) =>
        db
          .collection('pushSubscribers')
          .doc(id)
          .set({ [sentDateField]: todayLisbonStr, lastSentAt: nowIso }, { merge: true })
          .catch(() => {})
      ),
      ...staleIds.map((id) =>
        db
          .collection('pushSubscribers')
          .doc(id)
          .set({ active: false, deactivatedAt: nowIso }, { merge: true })
          .catch(() => {})
      ),
    ]);

    const summary = {
      ok: true,
      type,
      date: todayLisbonStr,
      journeyId: todayJourney.id,
      sent,
      failed,
      staleCleaned: staleIds.length,
      skippedAlreadyPlayed,
      skippedAlreadySent,
      totalActive: subSnap.size,
      ranAt: nowIso,
    };

    db.collection('cronLogs').add(summary).catch(() => {});
    return res.json(summary);
  } catch (err) {
    console.error('POST /api/cron/reminders error:', err);
    return res.status(500).json({ error: err.message || 'Cron reminder error' });
  }
});

// Lightweight anonymous presence & game-event telemetry (no PII / no cookies / no raw IP stored)
const ALLOWED_TELEMETRY_EVENTS = new Set([
  'journey_started',
  'journey_completed',
  'family_started',
  'group_room_created',
  'group_room_joined',
  'whatsapp_share',
  'copy_share',
  'duel_created',
  'nudge_sent',
]);
const ALLOWED_TELEMETRY_MODES = new Set([
  'today',
  'sub15',
  'family',
  'group_room',
  'natal',
  'praias',
  'vinhos',
  'archive',
  'live',
  'leagues',
  'more',
]);

const IP_GEO_CACHE = new Map(); // ip -> { geo, expiresAt }
const SESSION_GEO_CACHE = new Map(); // sessionId -> geo
const IP_GEO_TTL_MS = 24 * 60 * 60 * 1000;

const TZ_FALLBACK_GEO = {
  'Europe/Lisbon': { city: 'Lisboa', region: 'Lisboa', country: 'Portugal', countryCode: 'PT', lat: 38.7223, lng: -9.1393 },
  'Atlantic/Azores': { city: 'Ponta Delgada', region: 'Açores', country: 'Portugal', countryCode: 'PT', lat: 37.7412, lng: -25.6756 },
  'Atlantic/Madeira': { city: 'Funchal', region: 'Madeira', country: 'Portugal', countryCode: 'PT', lat: 32.6669, lng: -16.9241 },
  'Europe/London': { city: 'Londres', region: 'England', country: 'Reino Unido', countryCode: 'GB', lat: 51.5074, lng: -0.1278 },
  'Europe/Paris': { city: 'Paris', region: 'Île-de-France', country: 'França', countryCode: 'FR', lat: 48.8566, lng: 2.3522 },
  'Europe/Madrid': { city: 'Madrid', region: 'Madrid', country: 'Espanha', countryCode: 'ES', lat: 40.4168, lng: -3.7038 },
  'Europe/Zurich': { city: 'Zurique', region: 'Zurich', country: 'Suíça', countryCode: 'CH', lat: 47.3769, lng: 8.5417 },
  'Europe/Luxembourg': { city: 'Luxemburgo', region: 'Luxembourg', country: 'Luxemburgo', countryCode: 'LU', lat: 49.6117, lng: 6.1319 },
  'Europe/Brussels': { city: 'Bruxelas', region: 'Brussels', country: 'Bélgica', countryCode: 'BE', lat: 50.8503, lng: 4.3517 },
  'Europe/Berlin': { city: 'Berlim', region: 'Berlin', country: 'Alemanha', countryCode: 'DE', lat: 52.52, lng: 13.405 },
  'Europe/Amsterdam': { city: 'Amesterdão', region: 'North Holland', country: 'Países Baixos', countryCode: 'NL', lat: 52.3676, lng: 4.9041 },
  'Europe/Dublin': { city: 'Dublin', region: 'Leinster', country: 'Irlanda', countryCode: 'IE', lat: 53.3498, lng: -6.2603 },
  'Europe/Rome': { city: 'Roma', region: 'Lazio', country: 'Itália', countryCode: 'IT', lat: 41.9028, lng: 12.4964 },
  'America/Sao_Paulo': { city: 'São Paulo', region: 'SP', country: 'Brasil', countryCode: 'BR', lat: -23.5505, lng: -46.6333 },
  'America/New_York': { city: 'Nova Iorque', region: 'NY', country: 'Estados Unidos', countryCode: 'US', lat: 40.7128, lng: -74.006 },
  'America/Los_Angeles': { city: 'Los Angeles', region: 'CA', country: 'Estados Unidos', countryCode: 'US', lat: 34.0522, lng: -118.2437 },
  'America/Toronto': { city: 'Toronto', region: 'ON', country: 'Canadá', countryCode: 'CA', lat: 43.6532, lng: -79.3832 },
  'Africa/Luanda': { city: 'Luanda', region: 'Luanda', country: 'Angola', countryCode: 'AO', lat: -8.839, lng: 13.2894 },
  'Africa/Maputo': { city: 'Maputo', region: 'Maputo', country: 'Moçambique', countryCode: 'MZ', lat: -25.9692, lng: 32.5732 },
  'Atlantic/Cape_Verde': { city: 'Praia', region: 'Santiago', country: 'Cabo Verde', countryCode: 'CV', lat: 14.933, lng: -23.5133 },
  'Australia/Sydney': { city: 'Sydney', region: 'NSW', country: 'Austrália', countryCode: 'AU', lat: -33.8688, lng: 151.2093 },
};

function extractClientIp(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').trim();
  const raw = xff ? xff.split(',')[0].trim() : String(req.ip || req.socket?.remoteAddress || '').trim();
  return raw.replace(/^::ffff:/, '');
}

function isPrivateIp(ip) {
  if (!ip) return true;
  if (ip === '::1' || ip === '127.0.0.1' || ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) return true;
  return false;
}

function sanitizeGeo(raw) {
  if (!raw) return null;
  const lat = Number(raw.lat);
  const lng = Number(raw.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return {
    city: String(raw.city || '').trim().slice(0, 60) || 'Desconhecido',
    region: String(raw.region || '').trim().slice(0, 60) || '',
    country: String(raw.country || '').trim().slice(0, 60) || 'Desconhecido',
    countryCode: String(raw.countryCode || '').trim().toUpperCase().slice(0, 2) || 'XX',
    lat: Math.round(lat * 100) / 100, // city-level rounding (~1 km) for privacy
    lng: Math.round(lng * 100) / 100,
  };
}

async function resolveGeoForRequest(req, tz = '') {
  // 1. Check proxy geo headers if present
  const appLatLng = String(req.headers['x-appengine-citylatlong'] || '').trim();
  if (appLatLng && appLatLng.includes(',')) {
    const [la, lo] = appLatLng.split(',').map(Number);
    const hdrGeo = sanitizeGeo({
      city: req.headers['x-appengine-city'] || '',
      region: req.headers['x-appengine-region'] || '',
      country: req.headers['x-appengine-country'] || '',
      countryCode: req.headers['x-appengine-country'] || '',
      lat: la,
      lng: lo,
    });
    if (hdrGeo) return hdrGeo;
  }

  // 2. IP-based lookup (cached in memory; raw IP never persisted)
  const ip = extractClientIp(req);
  if (ip && !isPrivateIp(ip)) {
    const cached = IP_GEO_CACHE.get(ip);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.geo;
    }
    let resolved = null;
    try {
      const resp = await fetch(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, {
        signal: AbortSignal.timeout(1800),
      });
      if (resp.ok) {
        const d = await resp.json();
        resolved = sanitizeGeo({
          city: d.city,
          region: d.region,
          country: d.country,
          countryCode: d.country_code,
          lat: d.latitude,
          lng: d.longitude,
        });
      }
    } catch {
      // Fallback below
    }
    if (!resolved) {
      try {
        const resp = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
          signal: AbortSignal.timeout(1800),
        });
        if (resp.ok) {
          const d = await resp.json();
          if (d?.success !== false) {
            resolved = sanitizeGeo({
              city: d.city,
              region: d.region,
              country: d.country,
              countryCode: d.country_code,
              lat: d.latitude,
              lng: d.longitude,
            });
          }
        }
      } catch {
        // Fallback below
      }
    }
    if (resolved) {
      if (IP_GEO_CACHE.size > 2000) {
        const firstKey = IP_GEO_CACHE.keys().next().value;
        if (firstKey) IP_GEO_CACHE.delete(firstKey);
      }
      IP_GEO_CACHE.set(ip, { geo: resolved, expiresAt: Date.now() + IP_GEO_TTL_MS });
      return resolved;
    }
  }

  // 3. Fallback to browser IANA timezone centroid
  const tzKey = String(tz || '').trim();
  if (tzKey && TZ_FALLBACK_GEO[tzKey]) {
    return sanitizeGeo(TZ_FALLBACK_GEO[tzKey]);
  }
  return null;
}

const OWNER_EXCLUDED_EMAILS = new Set(['nunoserrapedro@gmail.com']);
let excludedSessionsCache = null;
let excludedSessionsLoadedAt = 0;

async function getExcludedTelemetrySessions(force = false) {
  const now = Date.now();
  if (!force && excludedSessionsCache && now - excludedSessionsLoadedAt < 5 * 60 * 1000) {
    return excludedSessionsCache;
  }
  try {
    const doc = await db.collection('appConfig').doc('main').get();
    const list = Array.isArray(doc.data()?.excludedSessionIds) ? doc.data().excludedSessionIds : [];
    excludedSessionsCache = new Set(list.filter((s) => typeof s === 'string' && s.length >= 8));
    excludedSessionsLoadedAt = now;
  } catch {
    if (!excludedSessionsCache) excludedSessionsCache = new Set();
  }
  return excludedSessionsCache;
}

async function purgeAndExcludeTelemetrySession(sid) {
  const cleanSid = String(sid || '').trim();
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(cleanSid)) return { purgedSessions: 0, purgedEvents: 0 };
  const set = await getExcludedTelemetrySessions();
  set.add(cleanSid);
  try {
    await db.collection('appConfig').doc('main').set(
      { excludedSessionIds: admin.firestore.FieldValue.arrayUnion(cleanSid) },
      { merge: true }
    );
  } catch (e) {
    console.error('exclude session config save error:', e);
  }

  let purgedSessions = 0;
  let purgedEvents = 0;
  try {
    const sRef = db.collection('analyticsSessions').doc(cleanSid);
    const sDoc = await sRef.get();
    if (sDoc.exists) {
      await sRef.delete();
      purgedSessions = 1;
    }
    const evSnap = await db.collection('analyticsEvents').where('sessionId', '==', cleanSid).limit(450).get();
    if (!evSnap.empty) {
      const batch = db.batch();
      evSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      purgedEvents = evSnap.size;
    }
  } catch (e) {
    console.error('purge telemetry session error:', e);
  }
  return { purgedSessions, purgedEvents };
}

const TELEMETRY_BOT_UA_RE =
  /bot|crawl|spider|slurp|bytespider|facebookexternalhit|linkedinbot|whatsapp|telegrambot|slackbot|discordbot|twitterbot|applebot|googlebot|bingbot|yandex|baidu|duckduckbot|ahrefs|semrush|mj12bot|dotbot|petalbot|gptbot|claudebot|anthropic|oai-searchbot|perplexity|headlesschrome|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|puppeteer|playwright|selenium|phantomjs|curl\/|wget\/|python-requests|go-http-client|node-fetch|axios\//i;

app.post('/api/telemetry/ping', optionalAuth, async (req, res) => {
  try {
    const reqUa = String(req.get('user-agent') || '');
    if (!reqUa || TELEMETRY_BOT_UA_RE.test(reqUa)) {
      return res.json({ ok: true, ignored: true });
    }
    const rawSid = String(req.body?.sessionId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawSid)) {
      return res.status(400).json({ error: 'Invalid sessionId' });
    }
    const emailLower = String(req.user?.email || '').trim().toLowerCase();
    const excludedSet = await getExcludedTelemetrySessions();
    if (OWNER_EXCLUDED_EMAILS.has(emailLower)) {
      if (!excludedSet.has(rawSid)) {
        purgeAndExcludeTelemetrySession(rawSid).catch(() => {});
      }
      return res.json({ ok: true, ignored: true });
    }
    if (excludedSet.has(rawSid)) {
      return res.json({ ok: true, ignored: true });
    }

    const nowMs = Date.now();
    const mode = ALLOWED_TELEMETRY_MODES.has(req.body?.mode) ? req.body.mode : 'today';
    const device = req.body?.device === 'mobile' ? 'mobile' : 'desktop';
    const eventType = ALLOWED_TELEMETRY_EVENTS.has(req.body?.event) ? req.body.event : null;
    const isSignedIn = Boolean(req.user);
    const isNewVisitor = req.body?.isNewVisitor === true;
    const tz = String(req.body?.tz || '').trim().slice(0, 64);
    const rawSource = String(req.body?.source || '').trim().toLowerCase();
    let source = /^[a-z0-9_-]{2,24}$/.test(rawSource) ? rawSource : 'direct';
    if (source === 'direct') {
      const ua = String(req.get('user-agent') || '');
      if (/LinkedInApp/i.test(ua)) source = 'linkedin';
      else if (/Instagram/i.test(ua)) source = 'instagram';
      else if (/FBAN|FBAV|FB_IAB/i.test(ua)) source = 'facebook';
      else if (/BytedanceWebview|musical_ly|TikTok/i.test(ua)) source = 'tiktok';
    }

    let geo = SESSION_GEO_CACHE.get(rawSid) || null;
    if (!geo) {
      geo = await resolveGeoForRequest(req, tz);
      if (geo) {
        if (SESSION_GEO_CACHE.size > 3000) {
          const firstKey = SESSION_GEO_CACHE.keys().next().value;
          if (firstKey) SESSION_GEO_CACHE.delete(firstKey);
        }
        SESSION_GEO_CACHE.set(rawSid, geo);
      }
    }

    const rawVid = String(req.body?.visitorId || '').trim();
    const visitorId = /^[a-zA-Z0-9_-]{8,64}$/.test(rawVid) ? rawVid : '';
    const sessionPayload = {
      sessionId: rawSid,
      lastSeenMs: nowMs,
      lastMode: mode,
      device,
      source,
      isSignedIn,
      isNewVisitor,
      updatedAt: new Date(nowMs).toISOString(),
    };
    if (visitorId) {
      sessionPayload.visitorId = visitorId;
    }
    if (req.user?.uid) {
      sessionPayload.uid = req.user.uid;
      const fallbackName = String(
        req.user.name || (req.user.email ? req.user.email.split('@')[0] : '') || '',
      )
        .trim()
        .slice(0, 60);
      if (fallbackName) sessionPayload.displayName = fallbackName;
    }
    if (geo) {
      sessionPayload.geo = geo;
    }

    const sessionRef = db.collection('analyticsSessions').doc(rawSid);
    await sessionRef.set(sessionPayload, { merge: true });

    if (eventType) {
      await db.collection('analyticsEvents').add({
        sessionId: rawSid,
        type: eventType,
        mode,
        device,
        source,
        isSignedIn,
        isNewVisitor,
        atMs: nowMs,
      });
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/telemetry/ping error:', err);
    return res.status(500).json({ error: 'Telemetry error' });
  }
});

app.post('/api/curator/traffic/exclude-device', requireAuth, requireAdmin, async (req, res) => {
  try {
    const rawSid = String(req.body?.sessionId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawSid)) {
      return res.status(400).json({ error: 'Invalid sessionId' });
    }
    const { purgedSessions, purgedEvents } = await purgeAndExcludeTelemetrySession(rawSid);
    const set = await getExcludedTelemetrySessions();
    return res.json({
      ok: true,
      purgedSessions,
      purgedEvents,
      excludedDevicesCount: set.size,
    });
  } catch (err) {
    console.error('POST /api/curator/traffic/exclude-device error:', err);
    return res.status(500).json({ error: 'Erro ao ignorar dispositivo.' });
  }
});

function aggregateGeoPoints(sessionList) {
  const byCluster = new Map();
  const byCountry = new Map();
  const byCity = new Map();
  for (const s of sessionList) {
    const g = s?.geo;
    if (!g || !Number.isFinite(Number(g.lat)) || !Number.isFinite(Number(g.lng))) continue;
    const lat = Number(g.lat);
    const lng = Number(g.lng);
    const cc = String(g.countryCode || 'XX').toUpperCase();
    const country = String(g.country || 'Desconhecido');
    const city = String(g.city || 'Desconhecido');
    const region = String(g.region || '');
    const key = `${cc}:${city.toLowerCase()}:${Math.round(lat * 2) / 2},${Math.round(lng * 2) / 2}`;

    const cur = byCluster.get(key) || {
      key,
      city,
      region,
      country,
      countryCode: cc,
      lat,
      lng,
      count: 0,
      signedIn: 0,
    };
    cur.count += 1;
    if (s.isSignedIn) cur.signedIn += 1;
    byCluster.set(key, cur);

    const cCur = byCountry.get(cc) || { countryCode: cc, country, count: 0, signedIn: 0 };
    cCur.count += 1;
    if (s.isSignedIn) cCur.signedIn += 1;
    byCountry.set(cc, cCur);

    const cityKey = `${city}|${cc}`;
    const ciCur = byCity.get(cityKey) || { city, country, countryCode: cc, count: 0 };
    ciCur.count += 1;
    byCity.set(cityKey, ciCur);
  }
  return {
    points: Array.from(byCluster.values()).sort((a, b) => b.count - a.count),
    countries: Array.from(byCountry.values()).sort((a, b) => b.count - a.count).slice(0, 12),
    cities: Array.from(byCity.values()).sort((a, b) => b.count - a.count).slice(0, 10),
  };
}

// Admin-only live traffic & player analytics (Online now, 1h/5h/24h/7d/28d, hourly/daily/weekly charts, Clássico vs Jovem, viral funnel, recent players, live world map)
app.get('/api/curator/traffic', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const nowMs = Date.now();
    const todayStr = getLisbonDateStr();
    const MS_5M = 5 * 60 * 1000;
    const MS_1H = 60 * 60 * 1000;
    const MS_5H = 5 * MS_1H;
    const MS_24H = 24 * MS_1H;
    const MS_7D = 7 * MS_24H;
    const MS_28D = 28 * MS_24H;
    const cutoff28d = nowMs - MS_28D;

    const [sessSnap, evSnap, runsSnap, lbSnap, groupSnap, chalSnap, profSnap] = await Promise.all([
      db.collection('analyticsSessions').where('lastSeenMs', '>=', cutoff28d).get(),
      db.collection('analyticsEvents').where('atMs', '>=', cutoff28d).get(),
      db.collection('journeyRuns').limit(500).get(),
      db.collection('leaderboardEntries').limit(500).get(),
      db.collection('groupSessions').limit(150).get(),
      db.collection('challenges').limit(300).get(),
      db.collection('userProfiles').limit(500).get(),
    ]);

    const excludedSet = await getExcludedTelemetrySessions();
    const sessions = sessSnap.docs
      .map((d) => d.data())
      .filter((s) => !excludedSet.has(s?.sessionId));
    const events = evSnap.docs
      .map((d) => d.data())
      .filter((e) => !excludedSet.has(e?.sessionId));
    const runs = runsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const lbEntries = lbSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const groupRooms = groupSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const challenges = chalSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const nickByUid = new Map();
    for (const d of profSnap.docs) {
      const p = d.data() || {};
      nickByUid.set(d.id, p.nickname || (p.email ? p.email.split('@')[0] : '') || 'Viajante');
    }
    for (const lb of lbEntries) {
      if (lb.nickname && !nickByUid.has(lb.id)) nickByUid.set(lb.id, lb.nickname);
    }

    const getLisbonDateForMs = (ms) => {
      try {
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Europe/Lisbon',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(new Date(ms));
        const y = parts.find((p) => p.type === 'year')?.value;
        const m = parts.find((p) => p.type === 'month')?.value;
        const da = parts.find((p) => p.type === 'day')?.value;
        return `${y}-${m}-${da}`;
      } catch {
        return todayStr;
      }
    };

    const classifyJourney = (jId) => {
      const id = String(jId || '');
      if (id.startsWith('sub15')) return 'sub15';
      if (id === 'natal-01' || id === 'praias-01' || id === 'vinhos-01') return 'special';
      return 'classic';
    };

    const getPersonKey = (s) =>
      s?.uid ? `uid:${s.uid}` : s?.visitorId ? `vid:${s.visitorId}` : `sid:${s?.sessionId || ''}`;
    const dedupeSessionsByPerson = (list) => {
      const byPerson = new Map();
      for (const s of list) {
        const key = getPersonKey(s);
        const prev = byPerson.get(key);
        if (!prev || (s.lastSeenMs || 0) > (prev.lastSeenMs || 0)) {
          byPerson.set(key, s);
        }
      }
      return Array.from(byPerson.values());
    };

    const DEDUP_START_MS = Date.parse('2026-12-30T00:00:00Z');
    const PRE_DEDUP_RATIO = 1.51;
    const countNormalizedPeople = (dedupedList) => {
      let tracked = 0;
      let legacy = 0;
      for (const s of dedupedList) {
        if (s?.uid || s?.visitorId || (s?.lastSeenMs || 0) >= DEDUP_START_MS) {
          tracked += 1;
        } else {
          legacy += 1;
        }
      }
      return tracked + Math.round(legacy / PRE_DEDUP_RATIO);
    };

    const buildWindow = (windowMs) => {
      const since = nowMs - windowMs;
      const winSessions = dedupeSessionsByPerson(
        sessions.filter((s) => (s.lastSeenMs || 0) >= since),
      );
      const winEvents = events.filter((e) => (e.atMs || 0) >= since);
      const started = winEvents.filter((e) => e.type === 'journey_started').length;
      const completedEvents = winEvents.filter((e) => e.type === 'journey_completed');
      const completed = completedEvents.length;
      const sub15Completed = completedEvents.filter((e) => e.mode === 'sub15').length;
      const classicCompleted = completedEvents.filter((e) => e.mode === 'today' || e.mode === 'archive').length;
      const whatsappShares = winEvents.filter((e) => e.type === 'whatsapp_share').length;
      const copyShares = winEvents.filter((e) => e.type === 'copy_share').length;
      const duelsCreated = winEvents.filter((e) => e.type === 'duel_created').length;
      const groupCreated = groupRooms.filter((g) => Date.parse(g.createdAt || '') >= since).length;
      return {
        visitors: countNormalizedPeople(winSessions),
        signedIn: winSessions.filter((s) => s.isSignedIn).length,
        journeysStarted: started,
        journeysCompleted: completed,
        classicCompleted,
        sub15Completed,
        familyGames: winEvents.filter((e) => e.type === 'family_started').length,
        groupRooms: groupCreated,
        whatsappShares,
        copyShares,
        duelsCreated,
        completionRate: started > 0 ? Math.min(100, Math.round((completed / started) * 100)) : 0,
      };
    };

    const onlineSessions = dedupeSessionsByPerson(
      sessions.filter((s) => (s.lastSeenMs || 0) >= nowMs - MS_5M),
    );
    const onlineByMode = {};
    for (const s of onlineSessions) {
      const m = s.lastMode || 'today';
      onlineByMode[m] = (onlineByMode[m] || 0) + 1;
    }
    const onlineUsers = [...onlineSessions]
      .sort(
        (a, b) =>
          Number(Boolean(b.isSignedIn)) - Number(Boolean(a.isSignedIn)) ||
          (b.lastSeenMs || 0) - (a.lastSeenMs || 0),
      )
      .slice(0, 30)
      .map((s) => {
        const name = s.uid
          ? nickByUid.get(s.uid) || s.displayName || 'Conta Google'
          : s.displayName || (s.isSignedIn ? 'Conta Google' : 'Convidado');
        const city = s.geo?.city || '';
        const country = s.geo?.countryCode || s.geo?.country || '';
        const location = city && country ? `${city}, ${country}` : city || country || '';
        return {
          sessionId: s.sessionId,
          name,
          isSignedIn: Boolean(s.isSignedIn),
          isNewVisitor: Boolean(s.isNewVisitor),
          mode: s.lastMode || 'today',
          device: s.device === 'mobile' ? 'mobile' : 'desktop',
          source: s.source || 'direct',
          location,
          agoSec: Math.max(0, Math.round((nowMs - (s.lastSeenMs || nowMs)) / 1000)),
        };
      });

    const last24Sessions = dedupeSessionsByPerson(
      sessions.filter((s) => (s.lastSeenMs || 0) >= nowMs - MS_24H),
    );
    const last7dSessions = dedupeSessionsByPerson(
      sessions.filter((s) => (s.lastSeenMs || 0) >= nowMs - MS_7D),
    );
    const modeBreakdown24h = {};
    const deviceBreakdown24h = { mobile: 0, desktop: 0 };
    for (const s of last24Sessions) {
      const m = s.lastMode || 'today';
      modeBreakdown24h[m] = (modeBreakdown24h[m] || 0) + 1;
      if (s.device === 'mobile') deviceBreakdown24h.mobile += 1;
      else deviceBreakdown24h.desktop += 1;
    }

    // 1) 48-hour hourly buckets (oldest -> newest) for 3h-grouped 48h chart + 24h slice
    const hourly48h = [];
    for (let i = 47; i >= 0; i--) {
      const bucketEnd = nowMs - i * MS_1H;
      const bucketStart = bucketEnd - MS_1H;
      const d = new Date(bucketEnd);
      const hourLabel =
        new Intl.DateTimeFormat('pt-PT', {
          timeZone: 'Europe/Lisbon',
          hour: '2-digit',
        }).format(d) + 'h';
      const dayLabel = new Intl.DateTimeFormat('pt-PT', {
        timeZone: 'Europe/Lisbon',
        day: '2-digit',
        month: '2-digit',
      }).format(d);
      const vCount = dedupeSessionsByPerson(
        sessions.filter((s) => s.lastSeenMs > bucketStart && s.lastSeenMs <= bucketEnd),
      ).length;
      const bEvents = events.filter((e) => e.atMs > bucketStart && e.atMs <= bucketEnd);
      const compEvents = bEvents.filter((e) => e.type === 'journey_completed');
      const waCount = bEvents.filter((e) => e.type === 'whatsapp_share').length;
      hourly48h.push({
        label: hourLabel,
        hourLabel,
        dayLabel,
        visitors: vCount,
        completed: compEvents.length,
        classicCompleted: compEvents.filter((e) => e.mode !== 'sub15').length,
        sub15Completed: compEvents.filter((e) => e.mode === 'sub15').length,
        whatsappShares: waCount,
        events: bEvents.length,
      });
    }
    const hourly24h = hourly48h.slice(-24);

    // 1b) Calendar-aligned 3-hour buckets across 3 Lisbon days (Anteontem, Ontem, Hoje = 24 fixed 3h slots)
    const lisbonHourFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Lisbon',
      hour12: false,
      hour: '2-digit',
    });
    const getLisbonHour = (ts) => Number(lisbonHourFmt.format(new Date(ts))) % 24;
    const currentLisbonHour = getLisbonHour(nowMs);
    const buckets3h72h = [];
    const buckets3hMap = new Map();
    for (const dayOffset of [-2, -1, 0]) {
      const dStr = addDaysToDateStr(todayStr, dayOffset);
      const dayLabel = `${dStr.slice(8, 10)}/${dStr.slice(5, 7)}`;
      const dayTag = dayOffset === 0 ? 'Hoje' : dayOffset === -1 ? 'Ontem' : dayLabel;
      for (let startHour = 0; startHour < 24; startHour += 3) {
        const endHour = startHour + 3;
        const label = `${String(startHour).padStart(2, '0')}h`;
        const endLabel = `${String(endHour).padStart(2, '0')}h`;
        const key = `${dStr}_${startHour}`;
        const bucket = {
          key,
          date: dStr,
          dayLabel,
          dayTag,
          startHour,
          label,
          rangeLabel: `${dayTag} (${dayLabel}) ${label}–${endLabel}`,
          isDayStart: startHour === 0,
          isToday: dayOffset === 0,
          isCurrent: dayOffset === 0 && currentLisbonHour >= startHour && currentLisbonHour < endHour,
          isFuture: dayOffset === 0 && startHour > currentLisbonHour,
          visitors: 0,
          completed: 0,
          classicCompleted: 0,
          sub15Completed: 0,
          whatsappShares: 0,
          events: 0,
        };
        buckets3hMap.set(key, bucket);
        buckets3h72h.push(bucket);
      }
    }
    const MS_80H = 80 * MS_1H;
    const buckets3hSeen = new Map();
    for (const s of sessions) {
      if (nowMs - s.lastSeenMs > MS_80H) continue;
      const dStr = getLisbonDateStr(new Date(s.lastSeenMs));
      const slotHour = Math.floor(getLisbonHour(s.lastSeenMs) / 3) * 3;
      const slotKey = `${dStr}_${slotHour}`;
      const b = buckets3hMap.get(slotKey);
      if (!b) continue;
      let seen = buckets3hSeen.get(slotKey);
      if (!seen) {
        seen = new Set();
        buckets3hSeen.set(slotKey, seen);
      }
      const pk = getPersonKey(s);
      if (!seen.has(pk)) {
        seen.add(pk);
        b.visitors += 1;
      }
    }
    for (const e of events) {
      if (nowMs - e.atMs > MS_80H) continue;
      const dStr = getLisbonDateStr(new Date(e.atMs));
      const slotHour = Math.floor(getLisbonHour(e.atMs) / 3) * 3;
      const b = buckets3hMap.get(`${dStr}_${slotHour}`);
      if (!b) continue;
      b.events += 1;
      if (e.type === 'journey_completed') {
        b.completed += 1;
        if (e.mode === 'sub15') b.sub15Completed += 1;
        else b.classicCompleted += 1;
      } else if (e.type === 'whatsapp_share') {
        b.whatsappShares += 1;
      }
    }

    // 2) 14-day daily buckets (oldest -> newest, Lisbon dates)
    const dailyMap = new Map();
    const daily14d = [];
    for (let i = 13; i >= 0; i--) {
      const dStr = addDaysToDateStr(todayStr, -i);
      const shortLabel = `${dStr.slice(8, 10)}/${dStr.slice(5, 7)}`;
      const bucket = {
        dateStr: dStr,
        label: shortLabel,
        visitors: 0,
        completed: 0,
        classicCompleted: 0,
        sub15Completed: 0,
        whatsappShares: 0,
        events: 0,
      };
      dailyMap.set(dStr, bucket);
      daily14d.push(bucket);
    }
    const dailySeen = new Map();
    for (const s of sessions) {
      const dStr = getLisbonDateForMs(s.lastSeenMs || 0);
      const b = dailyMap.get(dStr);
      if (!b) continue;
      let seen = dailySeen.get(dStr);
      if (!seen) {
        seen = new Set();
        dailySeen.set(dStr, seen);
      }
      const pk = getPersonKey(s);
      if (!seen.has(pk)) {
        seen.add(pk);
        b.visitors += 1;
      }
    }
    for (const e of events) {
      const dStr = getLisbonDateForMs(e.atMs || 0);
      const b = dailyMap.get(dStr);
      if (!b) continue;
      b.events += 1;
      if (e.type === 'journey_completed') {
        b.completed += 1;
        if (e.mode === 'sub15') b.sub15Completed += 1;
        else b.classicCompleted += 1;
      } else if (e.type === 'whatsapp_share') {
        b.whatsappShares += 1;
      }
    }

    // 3) 4-week weekly buckets (oldest -> newest)
    const weekly4w = [];
    for (let w = 3; w >= 0; w--) {
      const endMs = nowMs - w * MS_7D;
      const startMs = endMs - MS_7D;
      const startLabel = getLisbonDateForMs(startMs + MS_24H).slice(5).replace('-', '/');
      const endLabel = getLisbonDateForMs(endMs).slice(5).replace('-', '/');
      const wSessions = dedupeSessionsByPerson(
        sessions.filter((s) => s.lastSeenMs > startMs && s.lastSeenMs <= endMs),
      );
      const wEvents = events.filter((e) => e.atMs > startMs && e.atMs <= endMs);
      const wComp = wEvents.filter((e) => e.type === 'journey_completed');
      weekly4w.push({
        label: w === 0 ? 'Esta sem.' : `${startLabel}–${endLabel}`,
        visitors: countNormalizedPeople(wSessions),
        completed: wComp.length,
        classicCompleted: wComp.filter((e) => e.mode !== 'sub15').length,
        sub15Completed: wComp.filter((e) => e.mode === 'sub15').length,
        whatsappShares: wEvents.filter((e) => e.type === 'whatsapp_share').length,
        events: wEvents.length,
      });
    }

    // 4) Division summary (Clássico vs Voltinha Jovem vs Especiais vs Grupo) from real Firestore docs
    let classicRuns = 0;
    let classicTodayRuns = 0;
    let classicKmSum = 0;
    const classicUsers = new Set();

    let sub15Runs = 0;
    let sub15TodayRuns = 0;
    let sub15KmSum = 0;
    const sub15Users = new Set();

    let natalRuns = 0;
    let vinhosRuns = 0;
    let praiasRuns = 0;

    for (const r of runs) {
      const div = classifyJourney(r.journeyId);
      const rDate = r.completedAt ? getLisbonDateForMs(Date.parse(r.completedAt)) : '';
      const km = Number(r.totalKm) || 0;
      if (div === 'sub15') {
        sub15Runs += 1;
        sub15KmSum += km;
        if (r.ownerId) sub15Users.add(r.ownerId);
        if (rDate === todayStr) sub15TodayRuns += 1;
      } else if (div === 'special') {
        if (r.journeyId === 'natal-01') natalRuns += 1;
        else if (r.journeyId === 'vinhos-01') vinhosRuns += 1;
        else if (r.journeyId === 'praias-01') praiasRuns += 1;
      } else {
        classicRuns += 1;
        classicKmSum += km;
        if (r.ownerId) classicUsers.add(r.ownerId);
        if (rDate === todayStr) classicTodayRuns += 1;
      }
    }

    // Include guest leaderboard entries in unique player counts & retention
    let guestPlayers = 0;
    let signedInPlayers = 0;
    let returningPlayers = 0;
    let daysPlayedSum = 0;
    for (const lb of lbEntries) {
      if (lb.isGuest) guestPlayers += 1;
      else signedInPlayers += 1;
      const dp = Math.max(lb.daysPlayed || 0, lb.sub15DaysPlayed || 0);
      daysPlayedSum += dp;
      if (dp >= 2 || (lb.streak || 0) >= 2) returningPlayers += 1;
      if ((lb.allTimeKm || 0) > 0 || (lb.todayKm || 0) > 0) classicUsers.add(lb.id);
      if ((lb.sub15AllTimeKm || 0) > 0 || (lb.sub15TodayKm || 0) > 0) sub15Users.add(lb.id);
    }

    const activeRooms24h = groupRooms.filter((g) => Date.parse(g.expiresAt || '') > nowMs).length;
    const totalGroupParticipants = groupRooms.reduce(
      (sum, g) => sum + Object.keys(g.participants || {}).length,
      0
    );

    const divisionSummary = {
      classic: {
        totalRuns: classicRuns,
        todayRuns: classicTodayRuns,
        avgKm: classicRuns > 0 ? Math.round(classicKmSum / classicRuns) : 0,
        uniquePlayers: classicUsers.size,
      },
      sub15: {
        totalRuns: sub15Runs,
        todayRuns: sub15TodayRuns,
        avgKm: sub15Runs > 0 ? Math.round(sub15KmSum / sub15Runs) : 0,
        uniquePlayers: sub15Users.size,
      },
      specials: {
        totalRuns: natalRuns + vinhosRuns + praiasRuns,
        natal: natalRuns,
        vinhos: vinhosRuns,
        praias: praiasRuns,
      },
      groupRooms: {
        totalRooms: groupRooms.length,
        activeRooms24h,
        totalParticipants: totalGroupParticipants,
      },
      duels: {
        totalChallenges: challenges.length,
      },
    };

    const w24 = buildWindow(MS_24H);
    const w7 = buildWindow(MS_7D);
    const viralFunnel = {
      whatsappShares24h: w24.whatsappShares,
      whatsappShares7d: w7.whatsappShares,
      copyShares7d: w7.copyShares,
      duels7d: challenges.filter((c) => Date.parse(c.createdAt || '') >= nowMs - MS_7D).length,
      groupRooms7d: groupRooms.filter((g) => Date.parse(g.createdAt || '') >= nowMs - MS_7D).length,
      shareRate7d:
        w7.journeysCompleted > 0
          ? Math.min(100, Math.round(((w7.whatsappShares + w7.copyShares) / w7.journeysCompleted) * 100))
          : 0,
      completionRate7d: w7.completionRate,
      returningPlayers,
      totalLeaderboardPlayers: lbEntries.length,
      returningRatePct: lbEntries.length > 0 ? Math.round((returningPlayers / lbEntries.length) * 100) : 0,
      avgDaysPlayed: lbEntries.length > 0 ? Number((daysPlayedSum / lbEntries.length).toFixed(1)) : 0,
      guestPlayers,
      signedInPlayers,
    };

    // 5) Recent Players feed (combine signed-in runs + guest leaderboard entries, newest first)
    const recentItems = [];
    for (const r of runs) {
      const atIso = r.completedAt || r.updatedAt || '';
      const atMs = Date.parse(atIso) || 0;
      const div = classifyJourney(r.journeyId);
      const hits = Array.isArray(r.answers) ? r.answers.filter((a) => a?.matched).length : null;
      recentItems.push({
        id: `run_${r.id}`,
        nickname: nickByUid.get(r.ownerId) || 'Viajante',
        isGuest: false,
        division: div,
        journeyId: r.journeyId || '',
        totalKm: Number(r.totalKm) || 0,
        hits,
        timerOff: Boolean(r.timerOff),
        atIso,
        atMs,
      });
    }
    for (const lb of lbEntries) {
      if (!lb.isGuest) continue;
      const atIso = lb.updatedAt || '';
      const atMs = Date.parse(atIso) || 0;
      const isSub15Only = (lb.sub15AllTimeKm || 0) > 0 && !(lb.allTimeKm > 0);
      recentItems.push({
        id: `guest_${lb.id}`,
        nickname: lb.nickname || 'Convidado',
        isGuest: true,
        division: isSub15Only ? 'sub15' : 'classic',
        journeyId: isSub15Only ? 'Voltinha Júnior' : 'Voltinha Clássica',
        totalKm: isSub15Only ? lb.sub15TodayKm || lb.sub15AllTimeKm || 0 : lb.todayKm || lb.allTimeKm || 0,
        hits: null,
        timerOff: false,
        atIso,
        atMs,
      });
    }
    recentItems.sort((a, b) => b.atMs - a.atMs);
    const recentPlayers = recentItems.slice(0, 30).map(({ atMs: _drop, ...rest }) => rest);

    const aggregateTrafficSources = (windowMs, { newOnly = false } = {}) => {
      const since = nowMs - windowMs;
      const rawWinSessions = sessions.filter(
        (s) => (s.lastSeenMs || 0) >= since && (!newOnly || s.isNewVisitor === true),
      );
      const winSessions = dedupeSessionsByPerson(rawWinSessions);
      const allowedNewIds = newOnly ? new Set(rawWinSessions.map((s) => s.sessionId).filter(Boolean)) : null;
      const winEvents = events.filter(
        (e) =>
          (e.atMs || 0) >= since &&
          (!newOnly || e.isNewVisitor === true || (allowedNewIds && allowedNewIds.has(e.sessionId))),
      );
      const sessionSourceById = new Map();
      for (const s of rawWinSessions) {
        if (s.sessionId) sessionSourceById.set(s.sessionId, s.source || 'legacy');
      }
      const map = new Map();
      const ensure = (src) => {
        const key = src || 'direct';
        if (!map.has(key)) {
          map.set(key, { source: key, visitors: 0, signedIn: 0, completed: 0, whatsappShares: 0 });
        }
        return map.get(key);
      };
      for (const s of winSessions) {
        const src = s.source || 'legacy';
        const cur = ensure(src);
        cur.visitors += 1;
        if (s.isSignedIn) cur.signedIn += 1;
      }
      for (const e of winEvents) {
        const src = e.source || sessionSourceById.get(e.sessionId) || 'legacy';
        const cur = ensure(src);
        if (e.type === 'journey_completed') cur.completed += 1;
        else if (e.type === 'whatsapp_share') cur.whatsappShares += 1;
      }
      return Array.from(map.values()).sort((a, b) => b.visitors - a.visitors || b.completed - a.completed);
    };

    const trafficSources = {
      h24: aggregateTrafficSources(MS_24H),
      d7: aggregateTrafficSources(MS_7D),
      d28: aggregateTrafficSources(MS_28D),
    };

    const trafficSourcesNew = {
      h24: aggregateTrafficSources(MS_24H, { newOnly: true }),
      d7: aggregateTrafficSources(MS_7D, { newOnly: true }),
      d28: aggregateTrafficSources(MS_28D, { newOnly: true }),
    };

    // 6) Automated Industry Benchmarks & Top 3 "So What?" Report
    // Daily cadence during the first 7 days post-launch (2026-12-24 -> 2026-12-30), Weekly cadence thereafter
    const LAUNCH_DATE_LISBON = '2026-12-24';
    const daysSinceLaunch = Math.max(1, daysBetween(LAUNCH_DATE_LISBON, todayStr) + 1);
    const isDailyCadence = daysSinceLaunch <= 7;
    const weekNumber = Math.max(1, Math.ceil(daysSinceLaunch / 7));
    const evalWin = isDailyCadence ? w24 : w7;

    const totalLb = Math.max(1, lbEntries.length);
    const accountConvPct = Math.round((signedInPlayers / totalLb) * 100);
    const shareRateEval =
      evalWin.journeysCompleted > 0
        ? Math.min(100, Math.round(((evalWin.whatsappShares + evalWin.copyShares) / evalWin.journeysCompleted) * 100))
        : viralFunnel.shareRate7d;
    const completionRateEval = evalWin.completionRate || viralFunnel.completionRate7d;
    const retentionPct = viralFunnel.returningRatePct;
    const totalDevices24 = deviceBreakdown24h.mobile + deviceBreakdown24h.desktop;
    const mobileSharePct = totalDevices24 > 0 ? Math.round((deviceBreakdown24h.mobile / totalDevices24) * 100) : 0;
    const socialAssets = (divisionSummary.groupRooms.totalRooms || 0) + (divisionSummary.duels.totalChallenges || 0);
    const socialPer100 = Math.round((socialAssets / totalLb) * 100);

    const benchmarks = [
      {
        id: 'retention',
        label: 'Retenção (≥2 dias jogados)',
        actualLabel: `${retentionPct}% (${returningPlayers}/${lbEntries.length})`,
        benchmarkLabel: 'Indústria: 15%–25% (Top: 30%+)',
        status: retentionPct >= 28 ? 'above' : retentionPct >= 15 ? 'on_track' : 'below',
      },
      {
        id: 'completion',
        label: 'Taxa de Conclusão',
        actualLabel: `${completionRateEval}%`,
        benchmarkLabel: 'Indústria: 55%–70% (Top: 75%+)',
        status: completionRateEval >= 70 ? 'above' : completionRateEval >= 50 ? 'on_track' : 'below',
      },
      {
        id: 'share_rate',
        label: 'Taxa de Partilha Viral',
        actualLabel: `${shareRateEval}%`,
        benchmarkLabel: 'Indústria: 8%–15% (Top: 20%+)',
        status: shareRateEval >= 15 ? 'above' : shareRateEval >= 8 ? 'on_track' : 'below',
      },
      {
        id: 'account_conv',
        label: 'Contas Google (vs Convidados)',
        actualLabel: `${accountConvPct}% (${signedInPlayers}/${lbEntries.length})`,
        benchmarkLabel: 'Indústria: 5%–15% (Top: 25%+)',
        status: accountConvPct >= 25 ? 'above' : accountConvPct >= 10 ? 'on_track' : 'below',
      },
      {
        id: 'social_density',
        label: 'Salas Grupo + Duelos / 100 jog.',
        actualLabel: `${socialPer100}`,
        benchmarkLabel: 'Indústria: 5–10 (Top: 12+)',
        status: socialPer100 >= 12 ? 'above' : socialPer100 >= 5 ? 'on_track' : 'below',
      },
      {
        id: 'mobile_mix',
        label: 'Tráfego Telemóvel (24h)',
        actualLabel: `${mobileSharePct}%`,
        benchmarkLabel: 'Indústria: 70%–85%',
        status: mobileSharePct >= 65 ? 'above' : mobileSharePct >= 45 ? 'on_track' : 'below',
      },
    ];

    const topInsights = [];
    // Insight 1: Product-Market Fit / Retention & Login strength
    if (retentionPct >= 25 || accountConvPct >= 25) {
      topInsights.push({
        rank: 1,
        tone: 'good',
        badge: '🟢 Produto validado',
        title: 'Retenção e conversão acima da média da indústria',
        evidence: `${retentionPct}% de jogadores recorrentes (benchmark: 15–25%) e ${accountConvPct}% com conta Google (benchmark: 5–15%), com média de ${divisionSummary.classic.avgKm} km/jogo.`,
        soWhat: 'O jogo agarra quem experimenta. O gargalo já não é produto nem dificuldade — foca 80% da energia em distribuição (trazer novos jogadores para o 1.º jogo).',
      });
    } else {
      topInsights.push({
        rank: 1,
        tone: 'warn',
        badge: '🟡 Retenção inicial',
        title: 'Consolidar hábito diário (Dia 1 → Dia 2)',
        evidence: `${retentionPct}% de jogadores recorrentes até agora (${returningPlayers}/${lbEntries.length}).`,
        soWhat: 'Promove o lembrete diário (WhatsApp / Push) logo após o fim do jogo e destaca a série de dias para puxar o regresso no dia seguinte.',
      });
    }

    // Insight 2: Viral Sharing & Acquisition
    if (shareRateEval < 12) {
      topInsights.push({
        rank: 2,
        tone: 'action',
        badge: '🔴 Alavanca #1 de crescimento',
        title: 'Aumentar partilhas no WhatsApp e Salas de Grupo 24h',
        evidence: `Taxa de partilha em ${shareRateEval}% (${evalWin.whatsappShares} WhatsApp + ${evalWin.copyShares} cópias; meta viral: 15–20%).`,
        soWhat: 'Usa o novo modo "Sala de Grupo 24h" e os Duelos 1v1 em grupos de família/amigos no WhatsApp — cada sala traz 3 a 8 jogadores novos sem custo de aquisição.',
      });
    } else {
      topInsights.push({
        rank: 2,
        tone: 'good',
        badge: '🟢 Motor viral ativo',
        title: 'Partilhas WhatsApp a puxar crescimento orgânico',
        evidence: `Taxa de partilha em ${shareRateEval}% (${evalWin.whatsappShares} WhatsApp + ${evalWin.copyShares} cópias) e ${divisionSummary.groupRooms.totalRooms} salas de grupo criadas.`,
        soWhat: 'Acompanha no cartão "Origem do Tráfego" qual link (?src=wa, ?grupo=, ?desafio= ou Reddit) gera mais jogos concluídos e duplica esse canal.',
      });
    }

    // Insight 3: Mode Expansion (Voltinha Jovem / Mobile / Completion)
    if (completionRateEval > 0 && completionRateEval < 55) {
      topInsights.push({
        rank: 3,
        tone: 'warn',
        badge: '🟡 Fricção no jogo',
        title: 'Reduzir desistências a meio das 7 perguntas',
        evidence: `Taxa de conclusão em ${completionRateEval}% (benchmark: 55–70%).`,
        soWhat: 'Verifica se a 1.ª pergunta do dia é acessível — começar com uma pergunta fácil e divertida aumenta drasticamente a conclusão até à 7.ª.',
      });
    } else if ((divisionSummary.sub15.uniquePlayers || 0) < Math.max(5, Math.round(lbEntries.length * 0.15))) {
      topInsights.push({
        rank: 3,
        tone: 'warn',
        badge: '🟡 Oportunidade Sub-15',
        title: 'Voltinha Júnior ainda com grande potencial por explorar',
        evidence: `Clássico: ${divisionSummary.classic.uniquePlayers} jogadores vs Voltinha Júnior: ${divisionSummary.sub15.uniquePlayers} jogadores (${divisionSummary.sub15.totalRuns} jogos).`,
        soWhat: 'Com a ortografia relaxada e o Ranking Júnior corrigido, partilha o modo Júnior com pais e grupos de escola — é um público com altíssima partilha boca-a-boca.',
      });
    } else {
      topInsights.push({
        rank: 3,
        tone: 'good',
        badge: '🟢 Efeito família',
        title: 'Voltinha Clássico + Júnior a crescer em conjunto',
        evidence: `Clássico (${divisionSummary.classic.uniquePlayers} jog.) + Júnior (${divisionSummary.sub15.uniquePlayers} jog.) + ${divisionSummary.specials.totalRuns} jogos em packs especiais.`,
        soWhat: 'Mantém 1 pack especial temático por mês (ex.: Carnaval, Futebol, Verão) para reativar jogadores e gerar picos em salas de grupo.',
      });
    }

    const benchmarkReport = {
      cadence: isDailyCadence ? 'daily' : 'weekly',
      daysSinceLaunch,
      weekNumber,
      cadenceLabel: isDailyCadence
        ? `Diagnóstico Diário · Dia ${daysSinceLaunch} de 7`
        : `Diagnóstico Semanal · Semana ${weekNumber}`,
      cadenceHint: isDailyCadence
        ? 'Atualização diária durante os primeiros 7 dias de lançamento (depois passa automaticamente a semanal).'
        : 'Atualização semanal com base nos últimos 7 dias.',
      periodKey: isDailyCadence ? todayStr : getWeekKey(todayStr),
      benchmarks,
      topInsights,
    };

    const geoOnline = aggregateGeoPoints(onlineSessions);
    const geo24h = aggregateGeoPoints(last24Sessions);
    const geo7d = aggregateGeoPoints(last7dSessions);

    return res.json({
      generatedAt: new Date(nowMs).toISOString(),
      onlineNow: {
        visitors: onlineSessions.length,
        signedIn: onlineSessions.filter((s) => s.isSignedIn).length,
        byMode: onlineByMode,
        users: onlineUsers,
      },
      windows: {
        h1: buildWindow(MS_1H),
        h5: buildWindow(MS_5H),
        h24: w24,
        d7: w7,
        d28: buildWindow(MS_28D),
      },
      modeBreakdown24h,
      deviceBreakdown24h,
      hourly24h,
      hourly48h,
      buckets3h72h,
      daily14d,
      weekly4w,
      divisionSummary,
      viralFunnel,
      trafficSources,
      trafficSourcesNew,
      benchmarkReport,
      recentPlayers,
      geoMap: {
        online: geoOnline,
        h24: geo24h,
        d7: geo7d,
      },
    });
  } catch (err) {
    console.error('GET /api/curator/traffic error:', err);
    return res.status(500).json({ error: 'Erro ao carregar métricas de tráfego.' });
  }
});

// Admin-only Rejected Answers Radar: surfaces top non-matched answers players typed across all journeys
app.get('/api/curator/missed-answers', requireAuth, requireAdmin, async (req, res) => {
  try {
    const snap = await db.collection('journeys').get();
    const items = [];

    for (const doc of snap.docs) {
      const j = { id: doc.id, ...doc.data() };
      const invalidCounts = j.invalidCounts || {};
      const dismissed = j.dismissedInvalids || {};

      for (const [qIdxStr, qMap] of Object.entries(invalidCounts)) {
        const qIdx = Number(qIdxStr);
        const q = j.questions?.[qIdx];
        if (!q || !qMap || typeof qMap !== 'object') continue;
        const qDismissed = new Set(Array.isArray(dismissed[qIdxStr]) ? dismissed[qIdxStr] : []);

        // Group by singularized normalized key so "croquete" + "croquetes" aggregate together
        const grouped = new Map();
        for (const [rawText, cnt] of Object.entries(qMap)) {
          const count = Number(cnt) || 0;
          if (count <= 0) continue;
          const norm = normalizePt(rawText);
          if (!norm || norm.length < 3 || norm.length > 48 || /^\d+$/.test(norm)) continue;
          const sKey = singularizePhrasePt(norm) || norm;
          if (qDismissed.has(sKey)) continue;
          // Skip if it is now handled by the engine or database (matched, near_miss hint, or auto-disambiguate)
          const currentEval = matchAnswer(q, rawText, { relaxedSpelling: Boolean(j.isSub15) });
          if (
            currentEval.status === 'matched' ||
            currentEval.status === 'near_miss' ||
            currentEval.status === 'disambiguate'
          ) {
            continue;
          }

          const cur = grouped.get(sKey) || {
            id: `${j.id}_${qIdx}_${sKey}`,
            journeyId: j.id,
            journeyTheme: j.theme || j.badgeLabel || `#${j.number || j.id}`,
            qIdx,
            prompt: q.prompt,
            text: rawText,
            bestRawCount: count,
            count: 0,
            rawKeys: [],
          };
          cur.count += count;
          cur.rawKeys.push(rawText);
          if (count > cur.bestRawCount) {
            cur.text = rawText;
            cur.bestRawCount = count;
          }
          grouped.set(sKey, cur);
        }

        for (const entry of grouped.values()) {
          items.push({
            id: entry.id,
            journeyId: entry.journeyId,
            journeyTheme: entry.journeyTheme,
            qIdx: entry.qIdx,
            prompt: entry.prompt,
            text: entry.text,
            count: entry.count,
            rawKeys: entry.rawKeys,
          });
        }
      }
    }

    const minCount = Math.max(1, Number(req.query?.minCount) || 2);
    const singletonCount = items.filter((a) => a.count === 1).length;
    const filtered = items
      .filter((a) => a.count >= minCount)
      .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, 'pt'));
    return res.json({ items: filtered.slice(0, 40), minCount, singletonCount });
  } catch (err) {
    console.error('GET /api/curator/missed-answers error:', err);
    return res.status(500).json({ error: 'Erro ao carregar radar de respostas rejeitadas.' });
  }
});

// Admin-only 1-click Approve (live immediately in Firestore!) or Dismiss rejected answer
// Automatically propagates approved answers to any other journey sharing the same topicTag or prompt,
// merges 1-edit phonetic variants as aliases (avoiding split rarity stats), and logs decisions to radarLearningLog.
app.post('/api/curator/missed-answers/resolve', requireAuth, requireAdmin, async (req, res) => {
  try {
    const journeyId = String(req.body?.journeyId || '').trim();
    const qIdx = Number(req.body?.qIdx);
    const text = String(req.body?.text || '').trim().slice(0, 60);
    const action = req.body?.action === 'approve' ? 'approve' : 'dismiss';
    const km = [40, 55, 75, 100].includes(Number(req.body?.km)) ? Number(req.body.km) : 75;
    const rawKeys = Array.isArray(req.body?.rawKeys) ? req.body.rawKeys : [text];

    if (!journeyId || !Number.isInteger(qIdx) || qIdx < 0 || !text) {
      return res.status(400).json({ error: 'Parâmetros inválidos.' });
    }

    const jRef = db.collection('journeys').doc(journeyId);
    const jSnap = await jRef.get();
    if (!jSnap.exists) {
      return res.status(404).json({ error: 'Voltinha não encontrada.' });
    }
    const j = jSnap.data();
    const questions = Array.isArray(j.questions) ? [...j.questions] : [];
    const q = questions[qIdx];
    if (!q) {
      return res.status(404).json({ error: 'Pergunta não encontrada.' });
    }

    const prevEval = matchAnswer(q, text, { relaxedSpelling: Boolean(j.isSub15) });
    const invalidCounts = { ...(j.invalidCounts || {}) };
    const qInvalids = { ...(invalidCounts[String(qIdx)] || {}) };
    for (const rk of rawKeys) {
      delete qInvalids[rk];
    }
    delete qInvalids[text];
    invalidCounts[String(qIdx)] = qInvalids;

    const updates = { invalidCounts };
    let mergedAsAliasOf = null;
    let propagatedCount = 0;

    // Helper: adds canonical answer (or attaches as alias if 1-edit single suggestion) to a question object
    const applyApprovalToQuestion = (targetQ, isSub15) => {
      const canonical = text.charAt(0).toUpperCase() + text.slice(1);
      const evalRes = matchAnswer(targetQ, canonical, { relaxedSpelling: Boolean(isSub15) });
      if (evalRes.status === 'matched') return { changed: false, q: targetQ, aliasOf: null };

      // If matcher found a single very close existing answer (e.g. typo/spelling variant), attach as alias to keep stats unified
      const existingAnswers = Array.isArray(targetQ.answers) ? [...targetQ.answers] : [];
      if (evalRes.status === 'did_you_mean' && Array.isArray(evalRes.suggestions) && evalRes.suggestions.length === 1) {
        const targetName = evalRes.suggestions[0];
        const targetIdx = existingAnswers.findIndex((a) => a.name === targetName);
        const normCanon = normalizePt(canonical);
        const normTarget = normalizePt(targetName);
        if (
          targetIdx >= 0 &&
          normCanon.length >= 6 &&
          normCanon[0] === normTarget[0] &&
          levenshtein(normCanon, normTarget) <= 1
        ) {
          const targetAns = existingAnswers[targetIdx];
          const aliasSet = new Set([...(targetAns.aliases || []), canonical, ...rawKeys.filter(Boolean)]);
          aliasSet.delete(targetAns.name);
          existingAnswers[targetIdx] = { ...targetAns, aliases: Array.from(aliasSet).slice(0, 12) };
          return { changed: true, q: { ...targetQ, answers: existingAnswers }, aliasOf: targetName };
        }
      }

      const aliases = rawKeys
        .filter((rk) => rk && rk.toLowerCase() !== canonical.toLowerCase())
        .slice(0, 6);
      const newAnswer = {
        name: canonical,
        ...(aliases.length > 0 ? { aliases } : {}),
        km,
        addedViaRadar: true,
        approvedAt: new Date().toISOString(),
      };
      return {
        changed: true,
        q: { ...targetQ, answers: [...existingAnswers, newAnswer] },
        aliasOf: null,
      };
    };

    if (action === 'approve') {
      const resPrimary = applyApprovalToQuestion(q, j.isSub15);
      if (resPrimary.changed) {
        questions[qIdx] = resPrimary.q;
        updates.questions = questions;
        mergedAsAliasOf = resPrimary.aliasOf;
      }
    } else {
      const dismissed = { ...(j.dismissedInvalids || {}) };
      const sKey = singularizePhrasePt(normalizePt(text)) || normalizePt(text);
      const existing = new Set(Array.isArray(dismissed[String(qIdx)]) ? dismissed[String(qIdx)] : []);
      if (sKey) existing.add(sKey);
      dismissed[String(qIdx)] = Array.from(existing);
      updates.dismissedInvalids = dismissed;
    }

    await jRef.update(updates);

    // Cross-journey propagation: when approving, automatically propagate to any other journey with the same topicTag or prompt
    if (action === 'approve') {
      const targetTopicTag = q.topicTag ? String(q.topicTag).trim() : '';
      const targetPromptNorm = normalizePt(q.prompt || '');
      if (targetTopicTag || targetPromptNorm) {
        const allSnap = await db.collection('journeys').get();
        const propBatch = db.batch();
        for (const doc of allSnap.docs) {
          if (doc.id === journeyId) continue;
          const other = doc.data();
          const otherQs = Array.isArray(other.questions) ? [...other.questions] : [];
          let touched = false;
          const otherInvalids = { ...(other.invalidCounts || {}) };
          for (let oi = 0; oi < otherQs.length; oi++) {
            const oq = otherQs[oi];
            const sameTopic = targetTopicTag && oq?.topicTag === targetTopicTag;
            const samePrompt = targetPromptNorm && normalizePt(oq?.prompt || '') === targetPromptNorm;
            if (!sameTopic && !samePrompt) continue;
            const resOther = applyApprovalToQuestion(oq, other.isSub15);
            if (resOther.changed) {
              otherQs[oi] = resOther.q;
              touched = true;
              propagatedCount += 1;
              if (otherInvalids[String(oi)]) {
                const cleaned = { ...otherInvalids[String(oi)] };
                for (const rk of rawKeys) delete cleaned[rk];
                delete cleaned[text];
                otherInvalids[String(oi)] = cleaned;
              }
            }
          }
          if (touched) {
            propBatch.update(doc.ref, { questions: otherQs, invalidCounts: otherInvalids });
          }
        }
        if (propagatedCount > 0) {
          await propBatch.commit();
        }
      }
    }

    // Persist decision to radarLearningLog so future engine/database audits can learn from every admin correction
    db.collection('radarLearningLog')
      .add({
        journeyId,
        qIdx,
        topicTag: q.topicTag || null,
        prompt: q.prompt || '',
        text,
        rawKeys: rawKeys.slice(0, 6),
        action,
        km: action === 'approve' ? km : null,
        prevStatus: prevEval.status,
        prevSuggestions: prevEval.suggestions || [],
        mergedAsAliasOf,
        propagatedCount,
        createdAt: new Date().toISOString(),
      })
      .catch((e) => console.warn('radarLearningLog write failed:', e.message));

    return res.json({ ok: true, action, text, km, mergedAsAliasOf, propagatedCount });
  } catch (err) {
    console.error('POST /api/curator/missed-answers/resolve error:', err);
    return res.status(500).json({ error: 'Erro ao atualizar resposta.' });
  }
});

// Curator Journey Scheduler: overview, cooldown radar, validate, schedule, delete upcoming draft
app.get('/api/curator/schedule', requireAuth, requireAdmin, async (req, res) => {
  try {
    const cooldownDays = Math.max(1, Math.min(60, Number(req.query.cooldown) || DEFAULT_COOLDOWN_DAYS));
    const { todayLisbonStr, all, todayJourney, pastJourneys, upcomingJourneys } = await getLisbonPartition();

    // Find next unscheduled Lisbon date starting tomorrow
    const usedDates = new Set(all.map((j) => j.dateStr));
    let nextAvailableDate = addDaysToDateStr(todayLisbonStr, 1);
    while (usedDates.has(nextAvailableDate)) {
      nextAvailableDate = addDaysToDateStr(nextAvailableDate, 1);
    }

    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))
      ? String(req.query.date)
      : nextAvailableDate;

    const cooldownMap = getTopicCooldownMap(targetDate, all, cooldownDays);

    const summarize = (j) => ({
      id: j.id,
      number: j.number,
      dateStr: j.dateStr,
      routeId: j.routeId,
      routeName: getRouteById(j.routeId).name,
      theme: j.theme || getRouteById(j.routeId).name,
      isAbroad: Boolean(j.isAbroad),
      isSpecial: Boolean(j.isSpecial),
      isSub15: Boolean(j.isSub15),
      autoGenerated: Boolean(j.autoGenerated),
      totalPlayers: j.totalPlayers || 0,
      questions: (j.questions || []).map((q, idx) => ({
        index: idx,
        category: q.category,
        prompt: q.prompt,
        ruleNote: q.ruleNote || '',
        suggestedBy: q.suggestedBy || '',
        sourceSuggestionId: q.sourceSuggestionId || '',
        curatorReplaced: Boolean(q.curatorReplaced),
        topicTag: inferTopicTag(q),
        answerCount: (q.answers || []).length,
      })),
    });

    return res.json({
      todayLisbonStr,
      cooldownDays,
      targetDate,
      nextAvailableDate,
      suggestedRouteId: getSuggestedRouteForDate(targetDate),
      todayJourney: todayJourney ? summarize(todayJourney) : null,
      upcomingJourneys: upcomingJourneys.filter((j) => !j.isSpecial && !j.isSub15).map(summarize),
      recentJourneys: pastJourneys.slice(0, 10).map(summarize),
      cooldownMap,
    });
  } catch (err) {
    console.error('GET /api/curator/schedule error:', err);
    return res.status(500).json({ error: 'Erro ao carregar agenda de jornadas.' });
  }
});

// Fill empty category slots in the Curator JourneyScheduler with novel, cooldown-safe questions
app.post('/api/curator/schedule/autopilot-fill', requireAuth, requireAdmin, async (req, res) => {
  try {
    const todayLisbonStr = getLisbonDateStr();
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.dateStr || ''))
      ? String(req.body.dateStr)
      : addDaysToDateStr(todayLisbonStr, 1);
    const cooldownDays = Math.max(1, Math.min(180, Number(req.body?.cooldownDays) || DEFAULT_COOLDOWN_DAYS));
    const filledSlots = new Set(
      (Array.isArray(req.body?.filledSlots) ? req.body.filledSlots : [])
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n < AUTOPILOT_CORE_CATEGORIES.length)
    );
    const rawExistingPrompts = Array.isArray(req.body?.existingPrompts)
      ? req.body.existingPrompts.map((p) => String(p || '').trim()).filter(Boolean)
      : [];
    const existingPrompts = new Set(rawExistingPrompts.map((p) => computePromptHash(p)).filter(Boolean));

    const all = await getAllJourneys();
    const pickedSlots = await buildAutopilotSlotsForDate(dateStr, all, {
      cooldownDays,
      skipSlots: filledSlots,
      existingPrompts,
      existingPromptTexts: rawExistingPrompts,
    });

    return res.json({ ok: true, dateStr, slots: pickedSlots });
  } catch (err) {
    console.error('POST /api/curator/schedule/autopilot-fill error:', err);
    return res.status(500).json({ error: 'Erro ao preencher perguntas com o Autopiloto.' });
  }
});

// Replace a single question slot on a future date (or create the future date via Autopilot + this question)
app.post('/api/curator/journeys/replace-question', requireAuth, requireAdmin, async (req, res) => {
  try {
    const {
      dateStr,
      slotIndex,
      category,
      topicTag,
      prompt,
      ruleNote,
      suggestedBy,
      sourceSuggestionId,
      isPerson,
      answers,
      cooldownDays,
    } = req.body || {};

    const parsedSlotIndex =
      slotIndex !== undefined && slotIndex !== null && slotIndex !== '' ? Number(slotIndex) : undefined;
    const cleanSourceId = String(sourceSuggestionId || '').trim();
    let finalCredit = String(suggestedBy || '').trim().slice(0, 80);
    if (!finalCredit && cleanSourceId) {
      const sgSnap = await db.collection('questionSuggestions').doc(cleanSourceId).get().catch(() => null);
      if (sgSnap?.exists) {
        finalCredit = await resolveSuggestionCredit(sgSnap.data() || {}, '');
      }
    }

    const publishRes = await publishQuestionToFutureDate({
      dateStr,
      slotIndex: Number.isInteger(parsedSlotIndex) ? parsedSlotIndex : undefined,
      question: {
        category: String(category || '').trim(),
        topicTag: String(topicTag || '').trim(),
        prompt,
        ruleNote,
        suggestedBy: finalCredit,
        isPerson: Boolean(isPerson),
        answers,
      },
      sourceSuggestionId: cleanSourceId,
      actorEmail: req.user.email || req.user.uid,
      cooldownDays: Math.max(1, Math.min(60, Number(cooldownDays) || DEFAULT_COOLDOWN_DAYS)),
    });

    if (cleanSourceId) {
      const nowIso = new Date().toISOString();
      await db
        .collection('questionSuggestions')
        .doc(cleanSourceId)
        .update({
          status: 'scheduled',
          scheduledAt: nowIso,
          scheduledJourneyId: publishRes.journey.id,
          scheduledJourneyNumber: publishRes.journey.number,
          scheduledDateStr: publishRes.journey.dateStr,
          scheduledSlotIndex: publishRes.slotIndex,
          suggestedBy: finalCredit,
          calibratedPrompt: publishRes.question.prompt,
          calibratedRuleNote: publishRes.question.ruleNote,
          calibratedAnswers: publishRes.question.answers,
        })
        .catch(() => {});
    }

    return res.json({
      ok: true,
      action: publishRes.action,
      journey: publishRes.journey,
      slotIndex: publishRes.slotIndex,
      category: publishRes.category,
      replacedPrompt: publishRes.replacedPrompt,
      suggestedBy: finalCredit,
    });
  } catch (err) {
    console.error('POST /api/curator/journeys/replace-question error:', err);
    return res.status(err.status || 500).json({
      error: err.message || 'Erro ao substituir pergunta na data futura.',
    });
  }
});

app.post('/api/curator/journeys/validate', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { dateStr, questions, cooldownDays, allowCooldownOverride } = req.body || {};
    const all = await getAllJourneys();
    const result = validateCandidateJourney(
      { dateStr, questions, allowCooldownOverride: Boolean(allowCooldownOverride) },
      all,
      Math.max(1, Math.min(60, Number(cooldownDays) || DEFAULT_COOLDOWN_DAYS))
    );
    const cooldownMap = getTopicCooldownMap(dateStr, all, Number(cooldownDays) || DEFAULT_COOLDOWN_DAYS);
    return res.json({ ...result, cooldownMap });
  } catch (err) {
    console.error('POST /api/curator/journeys/validate error:', err);
    return res.status(500).json({ error: 'Erro ao validar jornada.' });
  }
});

app.post('/api/curator/journeys', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { dateStr, routeId, theme, isAbroad, questions, cooldownDays, allowCooldownOverride } = req.body || {};
    const all = await getAllJourneys();
    const validation = validateCandidateJourney(
      { dateStr, questions, allowCooldownOverride: Boolean(allowCooldownOverride) },
      all,
      Math.max(1, Math.min(60, Number(cooldownDays) || DEFAULT_COOLDOWN_DAYS))
    );

    if (!validation.valid) {
      return res.status(400).json({
        error: validation.errors[0] || 'Jornada inválida.',
        errors: validation.errors,
        warnings: validation.warnings,
      });
    }

    const { number: nextNumber, id } = getDailyJourneyNumberForDate(dateStr, all);
    const finalRouteId = routeId || getSuggestedRouteForDate(dateStr);

    const sanitizedQuestions = questions.map((q) => ({
      category: String(q.category || '').trim(),
      prompt: String(q.prompt || '').trim().slice(0, 200),
      promptHash: computePromptHash(q.prompt),
      topicTag: inferTopicTag(q),
      ruleNote: String(q.ruleNote || '').trim().slice(0, 220),
      suggestedBy: String(q.suggestedBy || '').trim().slice(0, 80),
      sourceSuggestionId: String(q.sourceSuggestionId || '').trim(),
      curatorReplaced: Boolean(q.sourceSuggestionId || q.suggestedBy),
      isPerson: Boolean(q.isPerson),
      nearMisses: Array.isArray(q.nearMisses) ? q.nearMisses : [],
      answers: (q.answers || []).map((a) => ({
        name: String(a.name || '').trim().slice(0, 120),
        aliases: Array.isArray(a.aliases) ? a.aliases.map((al) => String(al).trim()).filter(Boolean) : [],
        km: Number(a.km),
      })),
    }));

    const newJourney = {
      id,
      number: nextNumber,
      dateStr,
      routeId: finalRouteId,
      theme: String(theme || getRouteById(finalRouteId).name).trim().slice(0, 120),
      isAbroad: Boolean(isAbroad || finalRouteId === 'lusofonia'),
      questions: sanitizedQuestions,
      answerCounts: {},
      invalidCounts: {},
      totalPlayers: 0,
      createdAt: new Date().toISOString(),
      createdBy: req.user.email || req.user.uid,
    };

    await db.collection('journeys').doc(id).set(newJourney);
    invalidateJourneysCache();

    // Mark any promoted community UGC suggestions as 'scheduled'
    const promotedSlots = [];
    const seenPromoted = new Set();
    questions.forEach((q, slotIdx) => {
      const sgId = String(q.sourceSuggestionId || '').trim();
      if (sgId && !seenPromoted.has(sgId)) {
        seenPromoted.add(sgId);
        promotedSlots.push({ sgId, slotIdx, suggestedBy: String(q.suggestedBy || '').trim().slice(0, 80) });
      }
    });
    if (promotedSlots.length > 0) {
      const nowIso = new Date().toISOString();
      await Promise.all(
        promotedSlots.map(({ sgId, slotIdx, suggestedBy }) =>
          db
            .collection('questionSuggestions')
            .doc(sgId)
            .update({
              status: 'scheduled',
              scheduledAt: nowIso,
              scheduledJourneyId: id,
              scheduledJourneyNumber: nextNumber,
              scheduledDateStr: dateStr,
              scheduledSlotIndex: slotIdx,
              ...(suggestedBy ? { suggestedBy } : {}),
            })
            .catch(() => {})
        )
      );
    }
    return res.json({
      ok: true,
      journey: {
        id,
        number: nextNumber,
        dateStr,
        routeId: finalRouteId,
        theme: newJourney.theme,
      },
      warnings: validation.warnings,
    });
  } catch (err) {
    console.error('POST /api/curator/journeys error:', err);
    return res.status(500).json({ error: 'Erro ao agendar jornada.' });
  }
});

app.delete('/api/curator/journeys/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const todayLisbonStr = getLisbonDateStr();
    const ref = db.collection('journeys').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Jornada não encontrada.' });
    }
    const j = snap.data();
    if ((j.dateStr || '') <= todayLisbonStr || (j.totalPlayers || 0) > 0) {
      return res.status(400).json({ error: 'Só é possível remover jornadas futuras que ainda não abriram.' });
    }
    await ref.delete();
    invalidateJourneysCache();
    return res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/curator/journeys/:id error:', err);
    return res.status(500).json({ error: 'Erro ao remover jornada agendada.' });
  }
});

// ========================
// LIVE MULTIPLAYER ROOMS ("Jogar ao Vivo")
// ========================

app.post('/api/live-rooms', requireAuth, async (req, res) => {
  try {
    const { todayLisbonStr, todayJourney, pastJourneys } = await getLisbonPartition();
    const { journeyId } = req.body || {};

    // Never allow today's or future scheduled journeys in live rooms so they aren't spoiled
    let chosenId = String(journeyId || pastJourneys[0]?.id || '001');
    if (todayJourney && chosenId === todayJourney.id) {
      chosenId = pastJourneys[0]?.id || '001';
    }
    const jSnap = await db.collection('journeys').doc(chosenId).get();
    if (!jSnap.exists) {
      return res.status(404).json({ error: 'Jornada escolhida não encontrada.' });
    }
    const journey = { id: jSnap.id, ...jSnap.data() };
    if ((journey.dateStr || '') > todayLisbonStr || (todayJourney && journey.id === todayJourney.id)) {
      return res.status(403).json({ error: 'Escolhe uma jornada anterior do arquivo para jogar ao vivo.' });
    }

    const roomCode = randomCode(5);
    const nowIso = new Date().toISOString();
    const roomData = {
      ownerId: req.user.uid,
      roomCode,
      journeyId: journey.id,
      journeyTitle: `Voltinha #${String(journey.number).padStart(3, '0')} · ${journey.theme || getRouteById(journey.routeId).name}`,
      routeId: journey.routeId,
      status: 'lobby',
      currentQuestionIndex: 0,
      questionStartedAt: 0,
      players: {},
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await db.collection('liveRooms').doc(roomCode).set(roomData);
    return res.json({ room: buildPublicRoomState(roomData, journey) });
  } catch (err) {
    console.error('POST /api/live-rooms error:', err);
    return res.status(500).json({ error: 'Erro ao criar sala ao vivo.' });
  }
});

app.get('/api/live-rooms/:code', async (req, res) => {
  try {
    const code = String(req.params.code || '').toUpperCase();
    const rSnap = await db.collection('liveRooms').doc(code).get();
    if (!rSnap.exists) {
      return res.status(404).json({ error: 'Sala não encontrada. Verifica o código de 5 letras.' });
    }
    const room = rSnap.data();
    const jSnap = await db.collection('journeys').doc(room.journeyId).get();
    const journey = jSnap.exists ? jSnap.data() : null;
    return res.json({ room: buildPublicRoomState(room, journey) });
  } catch (err) {
    console.error('GET /api/live-rooms/:code error:', err);
    return res.status(500).json({ error: 'Erro ao carregar sala.' });
  }
});

app.get('/api/live-rooms/:code/stream', async (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  if (!roomStreams.has(code)) roomStreams.set(code, new Set());
  roomStreams.get(code).add(res);

  // Send immediate snapshot
  try {
    const rSnap = await db.collection('liveRooms').doc(code).get();
    if (rSnap.exists) {
      const room = rSnap.data();
      const jSnap = await db.collection('journeys').doc(room.journeyId).get();
      const state = buildPublicRoomState(room, jSnap.exists ? jSnap.data() : null);
      res.write(`data: ${JSON.stringify(state)}\n\n`);
    }
  } catch {
    // ignore initial write error
  }

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    roomStreams.get(code)?.delete(res);
  });
});

app.post('/api/live-rooms/:code/join', async (req, res) => {
  try {
    const code = String(req.params.code || '').toUpperCase();
    const name = String(req.body?.name || '').trim().slice(0, 28);
    if (name.length < 1) {
      return res.status(400).json({ error: 'Escreve o teu nome para entrar na sala.' });
    }

    const rRef = db.collection('liveRooms').doc(code);
    const rSnap = await rRef.get();
    if (!rSnap.exists) {
      return res.status(404).json({ error: 'Sala não encontrada.' });
    }
    const room = rSnap.data();
    const playerId = String(req.body?.playerId || `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    const players = { ...(room.players || {}) };
    if (!players[playerId]) {
      players[playerId] = { name, totalKm: 0, answers: {} };
    } else {
      players[playerId].name = name;
    }

    const updated = { ...room, players, updatedAt: new Date().toISOString() };
    await rRef.update({ players, updatedAt: updated.updatedAt });

    const jSnap = await db.collection('journeys').doc(room.journeyId).get();
    const state = buildPublicRoomState(updated, jSnap.exists ? jSnap.data() : null);
    broadcastRoom(code, state);

    return res.json({ playerId, room: state });
  } catch (err) {
    console.error('POST /api/live-rooms/:code/join error:', err);
    return res.status(500).json({ error: 'Erro ao entrar na sala.' });
  }
});

app.post('/api/live-rooms/:code/advance', requireAuth, async (req, res) => {
  try {
    const code = String(req.params.code || '').toUpperCase();
    const { action } = req.body || {};
    const rRef = db.collection('liveRooms').doc(code);
    const rSnap = await rRef.get();
    if (!rSnap.exists) {
      return res.status(404).json({ error: 'Sala não encontrada.' });
    }
    const room = rSnap.data();
    if (room.ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Apenas o anfitrião pode controlar a sala.' });
    }

    const jSnap = await db.collection('journeys').doc(room.journeyId).get();
    const journey = jSnap.exists ? jSnap.data() : null;
    const totalQuestions = journey?.questions?.length || 7;

    let status = room.status;
    let currentQuestionIndex = room.currentQuestionIndex || 0;
    let questionStartedAt = room.questionStartedAt || 0;

    if (action === 'start') {
      status = 'question';
      currentQuestionIndex = 0;
      questionStartedAt = Date.now();
    } else if (action === 'reveal') {
      status = 'reveal';
    } else if (action === 'next') {
      if (currentQuestionIndex + 1 >= totalQuestions) {
        status = 'finished';
      } else {
        currentQuestionIndex += 1;
        status = 'question';
        questionStartedAt = Date.now();
      }
    }

    const updated = {
      ...room,
      status,
      currentQuestionIndex,
      questionStartedAt,
      updatedAt: new Date().toISOString(),
    };
    await rRef.update({ status, currentQuestionIndex, questionStartedAt, updatedAt: updated.updatedAt });

    const state = buildPublicRoomState(updated, journey);
    broadcastRoom(code, state);
    return res.json({ room: state });
  } catch (err) {
    console.error('POST /api/live-rooms/:code/advance error:', err);
    return res.status(500).json({ error: 'Erro ao avançar sala.' });
  }
});

app.post('/api/live-rooms/:code/answer', async (req, res) => {
  try {
    const code = String(req.params.code || '').toUpperCase();
    const { playerId, answer } = req.body || {};
    if (!playerId || typeof answer !== 'string') {
      return res.status(400).json({ error: 'Resposta inválida.' });
    }

    const rRef = db.collection('liveRooms').doc(code);
    const rSnap = await rRef.get();
    if (!rSnap.exists) {
      return res.status(404).json({ error: 'Sala não encontrada.' });
    }
    const room = rSnap.data();
    if (room.status !== 'question') {
      return res.status(400).json({ error: 'A ronda atual já encerrou.' });
    }

    const players = { ...(room.players || {}) };
    const player = players[playerId];
    if (!player) {
      return res.status(404).json({ error: 'Jogador não encontrado na sala.' });
    }

    const qIdx = room.currentQuestionIndex || 0;
    if (player.answers?.[String(qIdx)]?.matched) {
      return res.json({ status: 'already_answered', answer: player.answers[String(qIdx)] });
    }

    const jSnap = await db.collection('journeys').doc(room.journeyId).get();
    const journey = jSnap.exists ? jSnap.data() : null;
    const question = journey?.questions?.[qIdx];
    if (!question) {
      return res.status(404).json({ error: 'Pergunta não encontrada.' });
    }

    const match = matchAnswer(question, answer);
    if (match.status !== 'matched') {
      return res.json(match);
    }

    const animal = getAnimalForKm(match.answer.km);
    const record = {
      canonicalName: match.answer.name,
      km: match.answer.km,
      animalId: animal.id,
      emoji: animal.emoji,
      matched: true,
    };

    player.answers = { ...(player.answers || {}), [String(qIdx)]: record };
    player.totalKm = Object.values(player.answers).reduce((sum, a) => sum + (a.km || 0), 0);
    players[playerId] = player;

    const updated = { ...room, players, updatedAt: new Date().toISOString() };
    await rRef.update({ players, updatedAt: updated.updatedAt });

    const state = buildPublicRoomState(updated, journey);
    broadcastRoom(code, state);

    return res.json({ status: 'matched', canonicalName: record.canonicalName, km: record.km, animal });
  } catch (err) {
    console.error('POST /api/live-rooms/:code/answer error:', err);
    return res.status(500).json({ error: 'Erro ao validar resposta na sala.' });
  }
});

// =========================================================================
// 1v1 CHALLENGES ("Desafia um Amigo" · ?desafio=XXXX)
// =========================================================================
const VALID_KM_TIERS = new Set([0, 10, 15, 25, 40, 55, 75, 100]);

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

app.post('/api/challenges', optionalAuth, async (req, res) => {
  try {
    const { journeyId, challengerName, answers: rawAnswers, timerOff } = req.body || {};
    if (!journeyId) {
      return res.status(400).json({ error: 'Jornada em falta para criar desafio.' });
    }

    const { todayLisbonStr, all } = await getLisbonPartition();
    const journey = all.find((j) => j.id === String(journeyId));
    if (!journey || journey.dateStr > todayLisbonStr) {
      return res.status(404).json({ error: 'Jornada não disponível para desafio.' });
    }

    let finalName = String(challengerName || '').trim().slice(0, 28);
    let sourceAnswers = Array.isArray(rawAnswers) ? rawAnswers : null;
    let finalTimerOff = Boolean(timerOff);

    // If signed in and a server-verified run exists, prefer it for anti-tamper accuracy
    if (req.user) {
      const [runSnap, profSnap] = await Promise.all([
        db.collection('journeyRuns').doc(`${req.user.uid}_${journey.id}`).get(),
        db.collection('userProfiles').doc(req.user.uid).get(),
      ]);
      if (!finalName) {
        finalName = String(
          profSnap.exists ? profSnap.data().nickname : req.user.name || ''
        )
          .trim()
          .slice(0, 28);
      }
      if (runSnap.exists && Array.isArray(runSnap.data().answers) && runSnap.data().answers.length === 7) {
        sourceAnswers = runSnap.data().answers;
        finalTimerOff = Boolean(runSnap.data().timerOff);
      }
    }

    if (!finalName) finalName = 'Um amigo';

    if (!sourceAnswers || sourceAnswers.length !== journey.questions.length) {
      return res.status(400).json({ error: 'Completa as 7 perguntas antes de criar um desafio.' });
    }

    // Validate each answer against the canonical journey answer list so guest scores cannot be forged
    const validatedAnswers = journey.questions.map((q, idx) => {
      const a = sourceAnswers[idx] || {};
      const candidate = String(a.canonicalName || a.answerText || '').trim();
      let matched = false;
      let canonicalName = null;
      let km = 0;

      if (a.matched && candidate) {
        let hitAnswer = (q.answers || []).find(
          (opt) => normalizePt(opt.name) === normalizePt(candidate)
        );
        if (!hitAnswer) {
          const m = matchAnswer(q, candidate, { relaxedSpelling: Boolean(journey.isSub15) });
          if (m.status === 'matched') hitAnswer = m.answer;
        }
        if (hitAnswer) {
          matched = true;
          canonicalName = hitAnswer.name;
          km = resolveVerifiedKm({
            journeyId: journey.id,
            qIdx: idx,
            question: q,
            matchedAnswer: hitAnswer,
            submitted: a,
            qCounts: journey.answerCounts?.[String(idx)] || {},
            excludeSelf: true,
          });
        }
      }

      if (!VALID_KM_TIERS.has(km)) km = 0;
      const animal = matched ? getAnimalForKm(km) : { id: 'nenhum', emoji: '⬛', name: 'Sem resposta' };
      return {
        questionIndex: idx,
        category: q.category,
        prompt: q.prompt,
        canonicalName,
        km,
        animalId: animal.id,
        matched,
      };
    });

    const totalKm = validatedAnswers.reduce((sum, a) => sum + (a.km || 0), 0);
    const code = randomCode(7);
    const route = getRouteById(journey.routeId);
    const nowIso = new Date().toISOString();

    const docData = {
      code,
      journeyId: journey.id,
      journeyNumber: journey.number,
      dateStr: journey.dateStr,
      routeId: journey.routeId,
      routeName: route.name,
      theme: journey.theme || route.name,
      challengerName: finalName,
      challengerUid: req.user?.uid || '',
      totalKm,
      timerOff: finalTimerOff,
      answers: validatedAnswers,
      createdAt: nowIso,
    };

    await db.collection('challenges').doc(code).set(docData);

    const animalEmojis = '';

    return res.json({
      code,
      challenge: {
        code,
        journeyId: docData.journeyId,
        journeyNumber: docData.journeyNumber,
        dateStr: docData.dateStr,
        routeId: docData.routeId,
        routeName: docData.routeName,
        theme: docData.theme,
        challengerName: docData.challengerName,
        totalKm: docData.totalKm,
        timerOff: docData.timerOff,
        animalEmojis,
        createdAt: docData.createdAt,
      },
    });
  } catch (err) {
    console.error('POST /api/challenges error:', err);
    return res.status(500).json({ error: 'Erro ao criar link de desafio.' });
  }
});

app.get('/api/challenges/:code', optionalAuth, async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code || code.length < 4 || code.length > 12) {
      return res.status(404).json({ error: 'Desafio não encontrado.' });
    }

    const snap = await db.collection('challenges').doc(code).get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Este desafio não existe ou expirou.' });
    }

    const ch = snap.data();
    const { todayLisbonStr } = await getLisbonPartition();
    if (ch.dateStr && ch.dateStr > todayLisbonStr) {
      return res.status(404).json({ error: 'Jornada ainda não disponível.' });
    }

    let canReveal = req.query.reveal === '1';
    if (!canReveal && req.user) {
      if (ch.challengerUid && ch.challengerUid === req.user.uid) {
        canReveal = true;
      } else {
        const myRun = await db.collection('journeyRuns').doc(`${req.user.uid}_${ch.journeyId}`).get();
        if (myRun.exists) canReveal = true;
      }
    }

    const animalEmojis = '';

    return res.json({
      challenge: {
        code: ch.code,
        journeyId: ch.journeyId,
        journeyNumber: ch.journeyNumber,
        dateStr: ch.dateStr,
        routeId: ch.routeId,
        routeName: ch.routeName,
        theme: ch.theme,
        challengerName: ch.challengerName,
        totalKm: ch.totalKm,
        timerOff: Boolean(ch.timerOff),
        animalEmojis,
        createdAt: ch.createdAt,
        revealed: Boolean(canReveal),
        answers: canReveal ? ch.answers : null,
      },
    });
  } catch (err) {
    console.error('GET /api/challenges/:code error:', err);
    return res.status(500).json({ error: 'Erro ao carregar desafio.' });
  }
});

// =========================================================================
// GUEST -> GOOGLE SYNC (preserves local guest runs & streak upon sign-in)
// =========================================================================
app.post('/api/sync-guest-runs', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const rawRuns = Array.isArray(req.body?.runs) ? req.body.runs.slice(0, 20) : [];
    if (rawRuns.length === 0) {
      return res.json({ syncedCount: 0, syncedIds: [] });
    }

    const { todayLisbonStr, all } = await getLisbonPartition();
    const byId = new Map(all.map((j) => [j.id, j]));

    // Sort chronologically so streak calculation progresses cleanly
    const candidates = rawRuns
      .filter((r) => r && r.journeyId && Array.isArray(r.answers) && r.answers.length === 7)
      .sort((a, b) => String(a.dateStr || '').localeCompare(String(b.dateStr || '')));

    const profileRef = db.collection('userProfiles').doc(uid);
    const pSnap = await profileRef.get();
    let profile = pSnap.exists
      ? pSnap.data()
      : {
          ownerId: uid,
          nickname: req.user.name || req.user.email?.split('@')[0] || 'Viajante',
          email: req.user.email || '',
          streak: 0,
          bestStreak: 0,
          consecutiveForRest: 0,
          restDaysBanked: 0,
          lastPlayedDate: '',
          totalKm: 0,
          journeysCompleted: 0,
          textSize: 'standard',
          timerEnabled: true,
          soundEnabled: true,
          leaderboardOptIn: false,
        };

    const syncedIds = [];
    const nowIso = new Date().toISOString();

    for (const r of candidates) {
      const journey = byId.get(String(r.journeyId));
      if (!journey || journey.dateStr > todayLisbonStr) continue;

      const runRef = db.collection('journeyRuns').doc(`${uid}_${journey.id}`);
      const existing = await runRef.get();
      if (existing.exists) {
        syncedIds.push(journey.id);
        continue;
      }

      // Server-validate each guest answer using resolveVerifiedKm (honoring signed kmSeal from /check)
      const byQIdx = new Map();
      for (const item of r.answers || []) {
        const qi = Number(item?.questionIndex);
        if (Number.isInteger(qi) && qi >= 0 && qi < (journey.questions || []).length) {
          const prevItem = byQIdx.get(qi);
          if (!prevItem || (item?.matched && !prevItem?.matched)) {
            byQIdx.set(qi, item);
          }
        }
      }
      const answerCounts = journey.answerCounts || {};

      const validatedAnswers = journey.questions.map((q, idx) => {
        const a = byQIdx.get(idx) ?? r.answers[idx] ?? {};
        const candidate = String(a.canonicalName || a.answerText || '').trim();
        let matched = false;
        let canonicalName = null;
        let km = 0;

        if (a.matched && candidate) {
          let hitAnswer = (q.answers || []).find(
            (opt) => normalizePt(opt.name) === normalizePt(candidate)
          );
          if (!hitAnswer) {
            const m = matchAnswer(q, candidate, { relaxedSpelling: Boolean(journey.isSub15) });
            if (m.status === 'matched') hitAnswer = m.answer;
          }
          if (hitAnswer) {
            matched = true;
            canonicalName = hitAnswer.name;
            km = resolveVerifiedKm({
              journeyId: journey.id,
              qIdx: idx,
              question: q,
              matchedAnswer: hitAnswer,
              submitted: a,
              qCounts: answerCounts[String(idx)] || {},
              excludeSelf: true,
            });
          }
        }
        if (!VALID_KM_TIERS.has(km)) km = 0;
        const animal = matched ? getAnimalForKm(km) : { id: 'nenhum' };
        return {
          questionIndex: idx,
          category: q.category,
          prompt: q.prompt,
          answerText: candidate,
          canonicalName,
          km,
          animalId: animal.id,
          matched,
        };
      });

      const totalKm = validatedAnswers.reduce((sum, a) => sum + (a.km || 0), 0);
      const runDateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(r.playedDateStr || ''))
        ? String(r.playedDateStr)
        : journey.dateStr;
      const isDaily = !journey.isSpecial && runDateStr === journey.dateStr;

      await runRef.set({
        ownerId: uid,
        journeyId: journey.id,
        journeyNumber: journey.number,
        dateStr: runDateStr,
        routeId: journey.routeId,
        answers: validatedAnswers,
        totalKm,
        timerOff: Boolean(r.timerOff),
        isArchive: !isDaily,
        syncedFromGuest: true,
        completedAt: r.completedAt || nowIso,
      });

      // Update profile stats & streak for synced daily runs
      let streak = profile.streak || 0;
      let bestStreak = profile.bestStreak || 0;
      let consecutiveForRest = profile.consecutiveForRest || 0;
      let restDaysBanked = profile.restDaysBanked || 0;
      let lastPlayedDate = profile.lastPlayedDate || '';

      if (isDaily && runDateStr > lastPlayedDate) {
        const gap = daysBetween(lastPlayedDate, runDateStr);
        if (!lastPlayedDate || gap === 1) {
          streak += 1;
          consecutiveForRest += 1;
          if (consecutiveForRest >= 7) {
            restDaysBanked = Math.min(2, restDaysBanked + 1);
            consecutiveForRest = 0;
          }
        } else if (gap === 2 && restDaysBanked >= 1) {
          restDaysBanked -= 1;
          streak += 1;
          consecutiveForRest = 1;
        } else if (gap === 3 && restDaysBanked >= 2) {
          restDaysBanked -= 2;
          streak += 1;
          consecutiveForRest = 1;
        } else {
          streak = 1;
          consecutiveForRest = 1;
        }
        bestStreak = Math.max(bestStreak, streak);
        lastPlayedDate = runDateStr;
      }

      profile = {
        ...profile,
        ownerId: uid,
        email: req.user.email || profile.email || '',
        streak,
        bestStreak,
        consecutiveForRest,
        restDaysBanked,
        lastPlayedDate,
        totalKm: (profile.totalKm || 0) + (isDaily ? totalKm : 0),
        journeysCompleted: (profile.journeysCompleted || 0) + 1,
        updatedAt: nowIso,
      };

      // Credit Global Ranking Geral & any private leagues this user already belongs to
      const todayLisbon = getLisbonDateStr();
      const curWeekKey = getWeekKey(todayLisbon);
      const curMonthKey = getMonthKey(todayLisbon);
      const runWeekKey = getWeekKey(runDateStr);
      const runMonthKey = getMonthKey(runDateStr);
      const timedKm = r.timerOff ? 0 : totalKm;

      if (isDaily && profile.leaderboardOptIn !== false && timedKm > 0) {
        const lbRef = db.collection('leaderboardEntries').doc(uid);
        const lbSnap = await lbRef.get();
        const lb = lbSnap.exists ? lbSnap.data() : {};
        const isTodayRun = runDateStr === todayLisbon;
        const alreadyCountedToday = isTodayRun && lb.todayDate === todayLisbon && (lb.todayKm || 0) > 0;
        if (!alreadyCountedToday) {
          const sameCurWeek = runWeekKey === curWeekKey;
          const sameCurMonth = runMonthKey === curMonthKey;
          const baseWeekKm = lb.weekKey === curWeekKey ? lb.weekKm || 0 : 0;
          const baseMonthKm = lb.monthKey === curMonthKey ? lb.monthKm || 0 : 0;
          const patch = {
            ownerId: uid,
            nickname: profile.nickname || req.user.name || 'Viajante',
            optedIn: true,
            streak: Math.max(lb.streak || 0, streak),
            bestStreak: Math.max(lb.bestStreak || 0, bestStreak),
            allTimeKm: (lb.allTimeKm || 0) + timedKm,
            daysPlayed: (lb.daysPlayed || 0) + 1,
            updatedAt: nowIso,
          };
          if (isTodayRun) {
            patch.todayKm = timedKm;
            patch.todayDate = todayLisbon;
          }
          if (sameCurWeek) {
            patch.weekKm = baseWeekKm + timedKm;
            patch.weekKey = curWeekKey;
          }
          if (sameCurMonth) {
            patch.monthKm = baseMonthKm + timedKm;
            patch.monthKey = curMonthKey;
          }
          await lbRef.set(patch, { merge: true });
        }
      }

      if (isDaily || journey.isSpecial) {
        const leaguesSnap = await db.collection('leagues').where('memberIds', 'array-contains', uid).get();
        for (const lDoc of leaguesSnap.docs) {
          const league = lDoc.data();
          const leagueKm = computeLeagueRunKm(league, journey.id, isDaily, validatedAnswers, totalKm);
          if (leagueKm === null) continue;

          const memberRef = db.collection('leagueMembers').doc(`${lDoc.id}_${uid}`);
          const mSnap = await memberRef.get();
          const m = mSnap.exists ? mSnap.data() : { nickname: profile.nickname || req.user.name || 'Viajante', joinedAt: nowIso };
          if (m.todayDate === runDateStr && (m.todayKm || 0) >= leagueKm) continue;

          const prevToday = m.todayDate === runDateStr ? m.todayKm || 0 : 0;
          const delta = Math.max(0, leagueKm - prevToday);
          await memberRef.set(
            {
              leagueId: lDoc.id,
              ownerId: uid,
              nickname: m.nickname || profile.nickname || req.user.name || 'Viajante',
              todayKm: leagueKm,
              todayDate: runDateStr,
              weekKm: (m.weekKey === weekKey ? m.weekKm || 0 : 0) + delta,
              weekKey,
              monthKm: (m.monthKey === monthKey ? m.monthKm || 0 : 0) + delta,
              monthKey,
              allTimeKm: (m.allTimeKm || 0) + delta,
              daysPlayed: m.todayDate === runDateStr ? Math.max(1, m.daysPlayed || 1) : (m.daysPlayed || 0) + 1,
              lastPlayedDate: runDateStr,
              joinedAt: m.joinedAt || nowIso,
            },
            { merge: true }
          );
        }
      }

      syncedIds.push(journey.id);
    }

    if (syncedIds.length > 0) {
      await profileRef.set(profile, { merge: true });
    }

    return res.json({ syncedCount: syncedIds.length, syncedIds, profile });
  } catch (err) {
    console.error('POST /api/sync-guest-runs error:', err);
    return res.status(500).json({ error: 'Erro ao sincronizar jornadas de convidado.' });
  }
});

// =========================================================================
// MISSED-ANSWER INTELLIGENCE RADAR (Curadoria)
// =========================================================================
app.get('/api/curator/missed', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const { allVisibleJourneys } = await getLisbonPartition();
    const recent = allVisibleJourneys.slice(0, 15);
    const items = [];

    for (const j of recent) {
      const invalidCounts = j.invalidCounts || {};
      for (const [qIdxStr, map] of Object.entries(invalidCounts)) {
        const qIdx = Number(qIdxStr);
        const q = j.questions?.[qIdx];
        if (!q || !map || typeof map !== 'object') continue;
        const existingAnswers = (q.answers || []).map((a) => a.name);

        // Group case/accent/singular/plural variants (e.g. "Croquete" + "Croquetes") and skip already-accepted answers
        const grouped = new Map();
        for (const [text, count] of Object.entries(map)) {
          const num = Number(count) || 0;
          if (num <= 0 || !text) continue;
          if (matchAnswer(q, text).status === 'matched') continue;
          const norm = normalizePt(text);
          if (!norm) continue;
          const sing = singularizePhrasePt(norm) || norm;
          const prev = grouped.get(sing);
          if (!prev) {
            grouped.set(sing, { text, count: num, bestSingleCount: num });
          } else {
            prev.count += num;
            if (num > prev.bestSingleCount) {
              prev.text = text;
              prev.bestSingleCount = num;
            }
          }
        }

        for (const entry of grouped.values()) {
          items.push({
            journeyId: j.id,
            journeyNumber: j.number,
            badgeLabel: j.badgeLabel || '',
            dateStr: j.dateStr,
            questionIndex: qIdx,
            prompt: q.prompt,
            category: q.category,
            text: entry.text,
            count: entry.count,
            existingAnswers,
          });
        }
      }
    }

    items.sort((a, b) => b.count - a.count || b.dateStr.localeCompare(a.dateStr));
    return res.json({ missed: items.slice(0, 50) });
  } catch (err) {
    console.error('GET /api/curator/missed error:', err);
    return res.status(500).json({ error: 'Erro ao carregar radar de respostas falhadas.' });
  }
});

app.post('/api/curator/missed/resolve', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { journeyId, questionIndex, rawText, action, km, canonicalName, targetAnswerName } = req.body || {};
    const qIdx = Number(questionIndex);
    if (!journeyId || !Number.isInteger(qIdx) || !rawText) {
      return res.status(400).json({ error: 'Parâmetros inválidos.' });
    }

    const ref = db.collection('journeys').doc(String(journeyId));
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Jornada não encontrada.' });
    }

    const journey = snap.data();
    const questions = [...(journey.questions || [])];
    const q = questions[qIdx];
    if (!q) {
      return res.status(404).json({ error: 'Pergunta não encontrada.' });
    }

    const invalidCounts = { ...(journey.invalidCounts || {}) };
    const qInvalids = { ...(invalidCounts[String(qIdx)] || {}) };
    const rawSing = singularizePhrasePt(normalizePt(rawText));
    delete qInvalids[rawText];
    if (rawSing) {
      for (const k of Object.keys(qInvalids)) {
        if (singularizePhrasePt(normalizePt(k)) === rawSing) delete qInvalids[k];
      }
    }
    invalidCounts[String(qIdx)] = qInvalids;

    if (action === 'add_alias') {
      const targetNorm = normalizePt(targetAnswerName || '');
      const idx = (q.answers || []).findIndex((a) => normalizePt(a.name) === targetNorm);
      if (idx < 0) {
        return res.status(404).json({ error: 'Resposta principal não encontrada para associar alcunha.' });
      }
      const target = { ...q.answers[idx] };
      const aliases = Array.isArray(target.aliases) ? [...target.aliases] : [];
      if (!aliases.some((al) => normalizePt(al) === normalizePt(rawText))) {
        aliases.push(String(rawText).trim());
      }
      target.aliases = aliases;
      const nextAnswers = [...q.answers];
      nextAnswers[idx] = target;
      questions[qIdx] = { ...q, answers: nextAnswers };
      await ref.update({ questions, invalidCounts });
      return res.json({ ok: true, message: `"${rawText}" adicionada como alcunha de "${target.name}"!` });
    }

    if (action === 'add_answer') {
      const validKm = [10, 25, 40, 55, 75, 100].includes(Number(km)) ? Number(km) : 75;
      const finalName = String(canonicalName || rawText).trim().slice(0, 120);
      const exists = (q.answers || []).some((a) => normalizePt(a.name) === normalizePt(finalName));
      if (!exists) {
        const nextAnswers = [
          ...(q.answers || []),
          {
            name: finalName,
            aliases: normalizePt(finalName) !== normalizePt(rawText) ? [String(rawText).trim()] : [],
            km: validKm,
          },
        ];
        questions[qIdx] = { ...q, answers: nextAnswers };
      }
      await ref.update({ questions, invalidCounts });
      return res.json({ ok: true, message: `"${finalName}" (${validKm} km) adicionada à lista!` });
    }

    // Default: dismiss
    await ref.update({ invalidCounts });
    return res.json({ ok: true, message: `"${rawText}" ignorada no radar.` });
  } catch (err) {
    console.error('POST /api/curator/missed/resolve error:', err);
    return res.status(500).json({ error: 'Erro ao atualizar radar de respostas.' });
  }
});

// =========================================================================
// 💣 BOMBA VOLTINHA (HOT-POTATO ELIMINATION MULTIPLAYER · 2-10 PLAYERS)
// Inspired by Krillion's Puffer Party — 1 prompt, fast bomb timer, no repeats,
// 3 lives, rare answers (75-100 km) restore +1 heart!
// =========================================================================
const BOMB_TTL_MS = 4 * 60 * 60 * 1000;

function generateBombCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'BM';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

const BOMB_JOVEM_SKIP_RE =
  /arvore|sopa|disciplina escolar|mochila|escritor|erva aromatica|ponte famosa|batalha|navegador|rei ou rainha|rio que passa|serra ou montanha|ave que existe|queijo|cancao tradicional|festa popular|castelo ou palacio|monumento|parque natural|lenda, conto|profissao|fruta cultivada|invencao, descoberta|instrumento musical/i;

const BOMB_DECK_VERSION = 2;

function buildBombDeck(allJourneys, division = 'sub15', recentPromptKeys = []) {
  const isSub15 = division === 'sub15';
  const recentSet = new Set(
    (Array.isArray(recentPromptKeys) ? recentPromptKeys : [])
      .map((p) => normalizePt(String(p || '')))
      .filter(Boolean)
  );
  const fresh = [];
  const seenEarlier = [];
  const seenPrompts = new Set();

  const addItem = (item) => {
    const pKey = normalizePt(item.prompt || '');
    if (!pKey || seenPrompts.has(pKey)) return;
    seenPrompts.add(pKey);
    if (recentSet.has(pKey)) seenEarlier.push(item);
    else fresh.push(item);
  };

  if (isSub15) {
    for (const tq of BOMB_TEEN_QUESTIONS) {
      addItem({
        teenDeckId: tq.id,
        category: tq.category || '',
        prompt: tq.prompt,
        ruleNote: tq.ruleNote || '',
        answerCount: (tq.answers || []).length,
      });
    }
  }

  for (const j of allJourneys || []) {
    if (isSub15 ? !j.isSub15 : Boolean(j.isSub15)) continue;
    for (let qi = 0; qi < (j.questions || []).length; qi++) {
      const q = j.questions[qi];
      if (!q || (q.answers || []).length < 25) continue;
      const pKey = normalizePt(q.prompt || '');
      if (!pKey || seenPrompts.has(pKey)) continue;
      if (isSub15 && BOMB_JOVEM_SKIP_RE.test(pKey)) continue;
      addItem({
        journeyId: j.id,
        qIdx: qi,
        category: q.category || '',
        prompt: q.prompt,
        ruleNote: q.ruleNote || '',
        suggestedBy: q.suggestedBy || '',
        answerCount: q.answers.length,
      });
    }
  }
  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[k]] = [arr[k], arr[i]];
    }
    return arr;
  };
  return [...shuffle(fresh), ...shuffle(seenEarlier)];
}

function dedupBombPlayers(players = []) {
  const seenIds = new Set();
  const seenNames = new Set();
  const out = [];
  for (const p of players) {
    if (!p || !p.id) continue;
    const normName = normalizePt(String(p.name || '').replace(/\s+/g, ' ').trim());
    if (seenIds.has(p.id) || (normName && seenNames.has(normName))) continue;
    seenIds.add(p.id);
    if (normName) seenNames.add(normName);
    out.push(p);
  }
  return out;
}

function serializeBombRoom(room) {
  const currentQ = room.deck?.[room.deckIndex] || null;
  const uniquePlayers = dedupBombPlayers(room.players || []);
  return {
    code: room.code,
    division: room.division,
    status: room.status, // 'lobby' | 'playing' | 'finished'
    hostPlayerId: room.hostPlayerId,
    baseSeconds: room.baseSeconds,
    currentTurnSec: room.currentTurnSec,
    startingLives: room.startingLives,
    roundNumber: room.roundNumber || 1,
    activePlayerId: room.activePlayerId || null,
    turnEndsAtMs: room.turnEndsAtMs || null,
    serverNowMs: Date.now(),
    currentQuestion: currentQ
      ? {
          category: currentQ.category,
          prompt: currentQ.prompt,
          ruleNote: currentQ.ruleNote,
          suggestedBy: currentQ.suggestedBy || '',
          answerCount: currentQ.answerCount,
        }
      : null,
    usedAnswers: room.usedAnswers || [],
    recentPasses: (room.recentPasses || []).slice(-8),
    lastEvent: room.lastEvent || null,
    winnerId: room.winnerId || null,
    winnerName: room.winnerName || null,
    totalGames: room.totalGames || 0,
    matchHistory: Array.isArray(room.matchHistory) ? room.matchHistory.slice(-10) : [],
    players: uniquePlayers.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar || '🐓',
      lives: p.lives,
      alive: p.lives > 0,
      totalPasses: p.totalPasses || 0,
      rareSaves: p.rareSaves || 0,
      wins: p.wins || 0,
      gamesPlayed: p.gamesPlayed || 0,
    })),
  };
}

function pickNextAlivePlayerId(players, currentId) {
  const alive = players.filter((p) => p.lives > 0);
  if (alive.length === 0) return null;
  if (alive.length === 1) return alive[0].id;
  const fullIdx = players.findIndex((p) => p.id === currentId);
  for (let step = 1; step <= players.length; step++) {
    const candidate = players[(fullIdx + step) % players.length];
    if (candidate.lives > 0) return candidate.id;
  }
  return alive[0].id;
}

function deduplicateBombPlayers(players = []) {
  const seen = new Set();
  const unique = [];
  for (const p of players) {
    const key = normalizePt(String(p?.name || '').trim());
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(p);
  }
  return unique;
}

function computeBombTimeoutState(room, now) {
  const players = (room.players || []).map((p) => ({ ...p }));
  const victim = players.find((p) => p.id === room.activePlayerId);
  if (victim && victim.lives > 0) {
    victim.lives = Math.max(0, victim.lives - 1);
  }
  const victimName = victim?.name || 'Jogador';
  const alive = players.filter((p) => p.lives > 0);

  let status = 'playing';
  let winnerId = null;
  let winnerName = null;
  let nextActiveId = null;
  let nextDeckIndex = room.deckIndex || 0;
  let nextTurnSec = room.baseSeconds || 20;
  let nextTurnEndsAtMs = null;
  const usedAnswers = [];

  let totalGames = room.totalGames || 0;
  let matchHistory = Array.isArray(room.matchHistory) ? [...room.matchHistory] : [];

  if (alive.length <= 1) {
    status = 'finished';
    totalGames += 1;
    for (const p of players) {
      p.gamesPlayed = (p.gamesPlayed || 0) + 1;
    }
    if (alive.length === 1) {
      alive[0].wins = (alive[0].wins || 0) + 1;
      winnerId = alive[0].id;
      winnerName = alive[0].name;
    }
    matchHistory = [
      ...matchHistory,
      {
        round: room.roundNumber || totalGames,
        winnerName: winnerName || '',
        winnerAvatar: alive[0]?.avatar || '',
        at: new Date(now).toISOString(),
      },
    ].slice(-12);
  } else {
    nextDeckIndex = ((room.deckIndex || 0) + 1) % Math.max(1, (room.deck || []).length);
    nextActiveId = pickNextAlivePlayerId(players, room.activePlayerId);
    nextTurnEndsAtMs = now + nextTurnSec * 1000;
  }

  const curPrompt = room.deck?.[room.deckIndex || 0]?.prompt || '';
  const prevUsed = Array.isArray(room.usedPrompts) ? room.usedPrompts : [];
  const nextUsedPrompts = curPrompt
    ? Array.from(new Set([...prevUsed, normalizePt(curPrompt)])).slice(-80)
    : prevUsed;

  const lastEvent = {
    type: 'boom',
    playerName: victimName,
    message:
      victim && victim.lives === 0
        ? `💀 ${victimName} ficou sem pastéis de nata e saiu do jogo!`
        : `💥 ${victimName} ficou sem tempo (-1 🥧)!`,
    at: now,
  };

  return {
    ...room,
    players,
    status,
    winnerId,
    winnerName,
    totalGames,
    matchHistory,
    activePlayerId: nextActiveId,
    deckIndex: nextDeckIndex,
    usedPrompts: nextUsedPrompts,
    currentTurnSec: nextTurnSec,
    turnEndsAtMs: nextTurnEndsAtMs,
    usedAnswers,
    lastEvent,
    updatedAt: new Date(now).toISOString(),
  };
}

async function advanceBombTimeoutIfNeeded(roomRef, room) {
  if (room.status !== 'playing' || !room.turnEndsAtMs) return room;
  if (Date.now() < room.turnEndsAtMs) return room;

  return db.runTransaction(async (tx) => {
    const freshSnap = await tx.get(roomRef);
    if (!freshSnap.exists) return room;
    const fresh = freshSnap.data();
    const now = Date.now();
    if (fresh.status !== 'playing' || !fresh.turnEndsAtMs || now < fresh.turnEndsAtMs) {
      return fresh;
    }
    const updated = computeBombTimeoutState(fresh, now);
    tx.update(roomRef, {
      players: updated.players,
      status: updated.status,
      winnerId: updated.winnerId,
      winnerName: updated.winnerName,
      totalGames: updated.totalGames,
      matchHistory: updated.matchHistory,
      activePlayerId: updated.activePlayerId,
      deckIndex: updated.deckIndex,
      usedPrompts: updated.usedPrompts,
      currentTurnSec: updated.currentTurnSec,
      turnEndsAtMs: updated.turnEndsAtMs,
      usedAnswers: updated.usedAnswers,
      lastEvent: updated.lastEvent,
      updatedAt: updated.updatedAt,
    });
    return updated;
  });
}

app.post('/api/bomb/create', async (req, res) => {
  try {
    await ensureSeeded();
    const nickname = String(req.body?.nickname || '').replace(/\s+/g, ' ').trim().slice(0, 12);
    const avatar = String(req.body?.avatar || 'vespa').trim().slice(0, 16) || 'vespa';
    const clientId = String(req.body?.clientId || '').trim().slice(0, 48);
    const division = req.body?.division === 'classic' ? 'classic' : 'sub15';
    const baseSeconds = 20;
    const startingLives = [2, 3].includes(Number(req.body?.startingLives)) ? Number(req.body?.startingLives) : 3;

    if (nickname.length < 2) {
      return res.status(400).json({ error: 'Escreve uma alcunha com pelo menos 2 letras.' });
    }

    const recentPrompts = Array.isArray(req.body?.recentPrompts)
      ? req.body.recentPrompts.slice(-60)
      : [];
    const allJourneys = await getAllJourneys();
    const deck = buildBombDeck(allJourneys, division, recentPrompts);
    if (deck.length === 0) {
      return res.status(500).json({ error: 'Sem perguntas disponíveis para a Bomba.' });
    }

    let code = generateBombCode();
    for (let i = 0; i < 6; i++) {
      const exists = await db.collection('bombRooms').doc(code).get();
      if (!exists.exists) break;
      code = generateBombCode();
    }

    const hostPlayerId = `bp_${crypto.randomBytes(6).toString('hex')}`;
    const now = Date.now();
    const room = {
      code,
      division,
      status: 'lobby',
      hostPlayerId,
      baseSeconds,
      currentTurnSec: baseSeconds,
      startingLives,
      roundNumber: 1,
      deckVersion: BOMB_DECK_VERSION,
      deck,
      deckIndex: 0,
      usedPrompts: recentPrompts.map((p) => normalizePt(String(p || ''))).filter(Boolean).slice(-60),
      activePlayerId: null,
      turnEndsAtMs: null,
      usedAnswers: [],
      recentPasses: [],
      lastEvent: null,
      winnerId: null,
      winnerName: null,
      totalGames: 0,
      matchHistory: [],
      players: [
        {
          id: hostPlayerId,
          clientId: clientId || null,
          name: nickname,
          avatar,
          lives: startingLives,
          totalPasses: 0,
          rareSaves: 0,
          wins: 0,
          gamesPlayed: 0,
        },
      ],
      expiresAtMs: now + 30 * 24 * 60 * 60 * 1000,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };

    await db.collection('bombRooms').doc(code).set(room);
    return res.json({ playerId: hostPlayerId, room: serializeBombRoom(room) });
  } catch (err) {
    console.error('POST /api/bomb/create error:', err);
    return res.status(500).json({ error: 'Erro ao criar sala Bomba.' });
  }
});

app.post('/api/bomb/:code/join', async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const nickname = String(req.body?.nickname || '').replace(/\s+/g, ' ').trim().slice(0, 12);
    const avatar = String(req.body?.avatar || 'vespa').trim().slice(0, 16) || 'vespa';
    const clientId = String(req.body?.clientId || '').trim().slice(0, 48);
    if (nickname.length < 2) {
      return res.status(400).json({ error: 'Escreve a tua alcunha (mínimo 2 letras).' });
    }
    const ref = db.collection('bombRooms').doc(code);
    const normNick = normalizePt(nickname);

    const txResult = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        return { status: 404, error: 'Sala Bomba não encontrada. Verifica o código!' };
      }
      const room = snap.data();
      if (Date.now() > (room.expiresAtMs || 0)) {
        return { status: 410, error: 'Esta sala Bomba já expirou. Cria uma nova!' };
      }

      const now = Date.now();
      const BOMB_TABLE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
      const renewedExpiresAtMs = now + BOMB_TABLE_TTL_MS;
      const currentPlayers = dedupBombPlayers(room.players || []);
      // Reconnect if the same device (clientId) or same normalized nickname is already in this room
      const existingIdx = currentPlayers.findIndex(
        (p) =>
          (clientId && p.clientId && p.clientId === clientId) ||
          normalizePt(String(p.name || '').replace(/\s+/g, ' ').trim()) === normNick
      );
      if (existingIdx >= 0) {
        const existing = currentPlayers[existingIdx];
        // In lobby or between matches, sync submitted name & avatar and renew table TTL
        if ((room.status === 'lobby' || room.status === 'finished') && (existing.name !== nickname || existing.avatar !== avatar || (!existing.clientId && clientId))) {
          const updatedPlayers = currentPlayers.map((p, i) =>
            i === existingIdx ? { ...p, name: nickname, avatar, clientId: clientId || p.clientId || null } : p
          );
          tx.update(ref, { players: updatedPlayers, expiresAtMs: renewedExpiresAtMs, updatedAt: new Date(now).toISOString() });
          return { status: 200, playerId: existing.id, reconnected: true, room: { ...room, players: updatedPlayers, expiresAtMs: renewedExpiresAtMs } };
        }
        tx.update(ref, { expiresAtMs: renewedExpiresAtMs, updatedAt: new Date(now).toISOString() });
        return { status: 200, playerId: existing.id, reconnected: true, room: { ...room, players: currentPlayers, expiresAtMs: renewedExpiresAtMs } };
      }

      if (room.status === 'playing') {
        return { status: 409, error: 'A Bomba já está em jogo! Espera pelo fim da partida atual.' };
      }
      if (currentPlayers.length >= 10) {
        return { status: 400, error: 'A sala já atingiu o limite de 10 jogadores.' };
      }

      const playerId = `bp_${crypto.randomBytes(6).toString('hex')}`;
      const players = [
        ...currentPlayers,
        {
          id: playerId,
          clientId: clientId || null,
          name: nickname,
          avatar,
          lives: room.startingLives || 3,
          totalPasses: 0,
          rareSaves: 0,
          wins: 0,
          gamesPlayed: 0,
        },
      ];
      tx.update(ref, { players, expiresAtMs: renewedExpiresAtMs, updatedAt: new Date(now).toISOString() });
      return { status: 200, playerId, reconnected: false, room: { ...room, players, expiresAtMs: renewedExpiresAtMs } };
    });

    if (txResult.status !== 200) {
      return res.status(txResult.status).json({ error: txResult.error });
    }
    return res.json({
      playerId: txResult.playerId,
      reconnected: txResult.reconnected,
      room: serializeBombRoom(txResult.room),
    });
  } catch (err) {
    console.error('POST /api/bomb/:code/join error:', err);
    return res.status(500).json({ error: 'Erro ao entrar na sala Bomba.' });
  }
});

app.post('/api/bomb/:code/start', async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const playerId = String(req.body?.playerId || '').trim();
    const ref = db.collection('bombRooms').doc(code);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Sala Bomba não encontrada.' });
    const room = snap.data();
    const isMember = (room.players || []).some((p) => p.id === playerId);
    if (room.status === 'lobby' && room.hostPlayerId !== playerId) {
      return res.status(403).json({ error: 'Só quem criou a sala pode lançar a primeira Bomba.' });
    }
    if (room.status !== 'lobby' && !isMember) {
      return res.status(403).json({ error: 'Apenas jogadores desta mesa podem lançar uma nova partida.' });
    }
    const deduped = deduplicateBombPlayers(room.players || []);
    if (deduped.length < 2) {
      return res.status(400).json({ error: 'Precisam de pelo menos 2 jogadores diferentes para lançar a Bomba!' });
    }

    const now = Date.now();
    const renewedExpiresAtMs = now + 30 * 24 * 60 * 60 * 1000;
    const players = deduped.map((p) => ({
      ...p,
      lives: room.startingLives || 3,
    }));
    const firstPlayer = players[Math.floor(Math.random() * players.length)];
    const prevPrompt = room.deck?.[room.deckIndex || 0]?.prompt || '';
    let usedPrompts = Array.isArray(room.usedPrompts) ? [...room.usedPrompts] : [];
    if (room.status === 'finished' && prevPrompt) {
      usedPrompts = Array.from(new Set([...usedPrompts, normalizePt(prevPrompt)])).slice(-80);
    }

    let deck = Array.isArray(room.deck) ? room.deck : [];
    let deckVersion = room.deckVersion || 1;
    let nextDeckIndex =
      room.status === 'finished'
        ? (room.deckIndex || 0) + 1
        : room.deckIndex || 0;

    // Upgrade old rooms or rebuild when approaching end of deck so consecutive games stay 100% fresh
    if (deckVersion !== BOMB_DECK_VERSION || deck.length === 0 || nextDeckIndex >= deck.length - 3) {
      const allJourneys = await getAllJourneys();
      deck = buildBombDeck(allJourneys, room.division || 'sub15', usedPrompts);
      deckVersion = BOMB_DECK_VERSION;
      nextDeckIndex = 0;
    }

    const baseSec = 20;

    const updated = {
      ...room,
      status: 'playing',
      players,
      roundNumber: room.status === 'finished' ? (room.roundNumber || 1) + 1 : 1,
      deckVersion,
      deck,
      deckIndex: nextDeckIndex,
      usedPrompts,
      baseSeconds: baseSec,
      activePlayerId: firstPlayer.id,
      currentTurnSec: baseSec,
      turnEndsAtMs: now + baseSec * 1000,
      expiresAtMs: renewedExpiresAtMs,
      usedAnswers: [],
      recentPasses: [],
      winnerId: null,
      winnerName: null,
      lastEvent: {
        type: 'start',
        playerName: firstPlayer.name,
        message: `💣 A Bomba começou nas mãos de ${firstPlayer.name}!`,
        at: now,
      },
      updatedAt: new Date(now).toISOString(),
    };
    await ref.update({
      status: updated.status,
      players: updated.players,
      roundNumber: updated.roundNumber,
      deckVersion: updated.deckVersion,
      deck: updated.deck,
      deckIndex: updated.deckIndex,
      usedPrompts: updated.usedPrompts,
      baseSeconds: updated.baseSeconds,
      activePlayerId: updated.activePlayerId,
      currentTurnSec: updated.currentTurnSec,
      turnEndsAtMs: updated.turnEndsAtMs,
      expiresAtMs: updated.expiresAtMs,
      usedAnswers: [],
      recentPasses: [],
      winnerId: null,
      winnerName: null,
      lastEvent: updated.lastEvent,
      updatedAt: updated.updatedAt,
    });
    return res.json({ room: serializeBombRoom(updated) });
  } catch (err) {
    console.error('POST /api/bomb/:code/start error:', err);
    return res.status(500).json({ error: 'Erro ao iniciar a Bomba.' });
  }
});

app.post('/api/bomb/:code/kick', async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const playerId = String(req.body?.playerId || '').trim();
    const targetPlayerId = String(req.body?.targetPlayerId || '').trim();
    const ref = db.collection('bombRooms').doc(code);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Sala Bomba não encontrada.' });
    const room = snap.data();
    if (room.status !== 'lobby') {
      return res.status(409).json({ error: 'Só é possível remover jogadores no lobby.' });
    }
    if (room.hostPlayerId !== playerId) {
      return res.status(403).json({ error: 'Só quem criou a sala pode remover jogadores.' });
    }
    const players = (room.players || []).filter((p) => p.id !== targetPlayerId);
    if (players.length === 0) {
      return res.status(400).json({ error: 'A sala não pode ficar vazia.' });
    }
    const hostPlayerId = players.some((p) => p.id === room.hostPlayerId) ? room.hostPlayerId : players[0].id;
    await ref.update({ players, hostPlayerId, updatedAt: new Date().toISOString() });
    return res.json({ room: serializeBombRoom({ ...room, players, hostPlayerId }) });
  } catch (err) {
    console.error('POST /api/bomb/:code/kick error:', err);
    return res.status(500).json({ error: 'Erro ao remover jogador.' });
  }
});

app.get('/api/bomb/:code', async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const wantEn = String(req.query.lang || '').toLowerCase() === 'en';
    const ref = db.collection('bombRooms').doc(code);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Sala Bomba não encontrada.' });
    let room = snap.data();
    room = await advanceBombTimeoutIfNeeded(ref, room);
    const serialized = serializeBombRoom(room);
    if (wantEn && serialized.currentQuestion?.prompt) {
      const tr = await translateSinglePromptToEnglish(
        serialized.currentQuestion.prompt,
        serialized.currentQuestion.ruleNote || ''
      );
      serialized.currentQuestion = {
        ...serialized.currentQuestion,
        promptEn: tr?.promptEn || serialized.currentQuestion.prompt,
        ruleNoteEn: tr?.ruleNoteEn || serialized.currentQuestion.ruleNote || '',
      };
    }
    return res.json({ room: serialized });
  } catch (err) {
    console.error('GET /api/bomb/:code error:', err);
    return res.status(500).json({ error: 'Erro ao carregar sala Bomba.' });
  }
});

app.post('/api/bomb/:code/answer', async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const playerId = String(req.body?.playerId || '').trim();
    const rawAnswer = String(req.body?.answer || '').trim().slice(0, 80);
    if (!rawAnswer) return res.status(400).json({ error: 'Escreve uma resposta!' });

    const ref = db.collection('bombRooms').doc(code);
    const preSnap = await ref.get();
    if (!preSnap.exists) return res.status(404).json({ error: 'Sala Bomba não encontrada.' });
    const preRoom = preSnap.data();

    const deckItem = preRoom.deck?.[preRoom.deckIndex];
    if (!deckItem) return res.status(500).json({ error: 'Pergunta indisponível.' });

    let q = null;
    if (deckItem.teenDeckId) {
      q = BOMB_TEEN_QUESTIONS.find((item) => item.id === deckItem.teenDeckId) || null;
    } else {
      const jSnap = await db.collection('journeys').doc(deckItem.journeyId).get();
      q = jSnap.exists ? jSnap.data()?.questions?.[deckItem.qIdx] : null;
    }
    if (!q) return res.status(500).json({ error: 'Lista de respostas indisponível.' });

    const submittedAtMs = Date.now();
    let evalRes = matchAnswer(q, rawAnswer, { relaxedSpelling: preRoom.division === 'sub15' });
    let aiVerified = false;

    // Turbo Live AI Judge fallback (~400-700ms) when local list doesn't have the answer
    if (
      evalRes.status === 'no_match' &&
      rawAnswer.length >= 2 &&
      preRoom.status === 'playing' &&
      preRoom.activePlayerId === playerId &&
      (!preRoom.turnEndsAtMs || submittedAtMs < preRoom.turnEndsAtMs)
    ) {
      const aiRes = await judgeBombAnswerFast({
        prompt: q.prompt,
        ruleNote: q.ruleNote || '',
        category: q.category || '',
        existingSample: (q.answers || []).slice(0, 8).map((a) => a.name),
        submittedText: rawAnswer,
        isSub15: preRoom.division === 'sub15',
      });
      if (aiRes?.evaluated && aiRes?.valid && aiRes.canonicalName) {
        evalRes = {
          status: 'matched',
          answer: { name: aiRes.canonicalName, km: aiRes.km || 55 },
        };
        aiVerified = true;
      }
    }

    const txOutcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { httpStatus: 404, body: { error: 'Sala Bomba não encontrada.' } };
      const room = snap.data();
      const now = Date.now();

      // Clock-safe timeout check: evaluate against submittedAtMs so AI check latency never penalizes the player
      const checkMs = evalRes.status === 'matched' ? submittedAtMs : now;
      if (room.status === 'playing' && room.turnEndsAtMs && checkMs >= room.turnEndsAtMs) {
        const timedOut = computeBombTimeoutState(room, now);
        tx.update(ref, {
          players: timedOut.players,
          status: timedOut.status,
          winnerId: timedOut.winnerId,
          winnerName: timedOut.winnerName,
          totalGames: timedOut.totalGames,
          matchHistory: timedOut.matchHistory,
          activePlayerId: timedOut.activePlayerId,
          deckIndex: timedOut.deckIndex,
          currentTurnSec: timedOut.currentTurnSec,
          turnEndsAtMs: timedOut.turnEndsAtMs,
          usedAnswers: timedOut.usedAnswers,
          lastEvent: timedOut.lastEvent,
          updatedAt: timedOut.updatedAt,
        });
        return {
          httpStatus: 200,
          body: { status: 'timed_out', message: '💥 O tempo acabou mesmo a tempo!', room: serializeBombRoom(timedOut) },
        };
      }

      if (room.status !== 'playing') {
        return { httpStatus: 200, body: { status: 'round_ended', room: serializeBombRoom(room) } };
      }
      if (room.activePlayerId !== playerId) {
        return { httpStatus: 409, body: { error: 'Ainda não é a tua vez com a Bomba!' } };
      }

      if (evalRes.status !== 'matched') {
        return {
          httpStatus: 200,
          body: {
            status: evalRes.status,
            message:
              evalRes.message ||
              (evalRes.status === 'did_you_mean'
                ? `Quiseste dizer ${(evalRes.suggestions || [])[0]}?`
                : `"${rawAnswer}" não conta — tenta outra rápido!`),
            suggestions: evalRes.suggestions || [],
          },
        };
      }

      const canonical = evalRes.answer.name;
      const usedNorms = new Set((room.usedAnswers || []).map((u) => normalizePt(u)));
      if (usedNorms.has(normalizePt(canonical))) {
        return {
          httpStatus: 200,
          body: {
            status: 'already_used',
            message: `⚠️ "${canonical}" já foi dito! Tenta outra rápido!`,
          },
        };
      }

      const km = aiVerified ? (evalRes.answer.km || 55) : getCalibratedCuratedKm(q, evalRes.answer);
      const isLynx = km >= 100;
      const isRare = isLynx;
      const players = (room.players || []).map((p) => ({ ...p }));
      const me = players.find((p) => p.id === playerId);
      let healed = false;
      if (me) {
        me.totalPasses = (me.totalPasses || 0) + 1;
        if (isLynx) {
          me.rareSaves = (me.rareSaves || 0) + 1;
          if (me.lives < (room.startingLives || 3)) {
            me.lives += 1;
            healed = true;
          }
        }
      }

      const nextActiveId = pickNextAlivePlayerId(players, playerId);
      const nextTurnSec = Math.max(8, Number(((room.currentTurnSec || 20) - 0.5).toFixed(1)));
      const nextTurnEndsAtMs = now + nextTurnSec * 1000;
      const usedAnswers = [...(room.usedAnswers || []), canonical];
      const recentPasses = [
        ...(room.recentPasses || []).slice(-7),
        { playerName: me?.name || 'Jogador', answer: canonical, km, isRare, aiVerified },
      ];
      const lastEvent = {
        type: isLynx ? 'rare_pass' : 'pass',
        playerName: me?.name || 'Jogador',
        message: healed
          ? `✨ LINCE (100 km)! ${me?.name} disse "${canonical}" e recuperou +1 🥧!`
          : isLynx
            ? `✨ LINCE (100 km)! ${me?.name} passou a bomba com "${canonical}"!`
            : aiVerified
              ? `🤖✨ IA aceitou! ${me?.name} passou com "${canonical}"!`
              : `✅ ${me?.name} passou a bomba com "${canonical}"!`,
        at: now,
      };

      const updated = {
        ...room,
        players,
        activePlayerId: nextActiveId,
        currentTurnSec: nextTurnSec,
        turnEndsAtMs: nextTurnEndsAtMs,
        usedAnswers,
        recentPasses,
        lastEvent,
        updatedAt: new Date(now).toISOString(),
      };

      tx.update(ref, {
        players,
        activePlayerId: nextActiveId,
        currentTurnSec: nextTurnSec,
        turnEndsAtMs: nextTurnEndsAtMs,
        usedAnswers,
        recentPasses,
        lastEvent,
        updatedAt: updated.updatedAt,
      });

      return {
        httpStatus: 200,
        body: {
          status: 'matched',
          canonical,
          km,
          isRare,
          healed,
          aiVerified,
          room: serializeBombRoom(updated),
        },
      };
    });

    // Self-learning: add AI-verified answer into runtime/Firestore deck for 2ms future matches
    if (aiVerified && txOutcome.httpStatus === 200 && txOutcome.body?.status === 'matched') {
      const learnedName = txOutcome.body.canonical;
      const learnedKm = txOutcome.body.km || 75;
      const learnedNorm = normalizePt(learnedName);
      if (deckItem.teenDeckId) {
        const already = (q.answers || []).some((a) => normalizePt(a.name) === learnedNorm);
        if (!already) q.answers.push({ name: learnedName, km: learnedKm });
      } else if (deckItem.journeyId) {
        db.collection('journeys')
          .doc(deckItem.journeyId)
          .get()
          .then((jSnap) => {
            if (!jSnap.exists) return;
            const jData = jSnap.data();
            const qs = [...(jData.questions || [])];
            const targetQ = qs[deckItem.qIdx];
            if (!targetQ) return;
            const exists = (targetQ.answers || []).some((a) => normalizePt(a.name) === learnedNorm);
            if (exists) return;
            targetQ.answers = [...(targetQ.answers || []), { name: learnedName, km: learnedKm }];
            return jSnap.ref.update({ questions: qs });
          })
          .catch(() => {});
      }
    }

    return res.status(txOutcome.httpStatus).json(txOutcome.body);
  } catch (err) {
    console.error('POST /api/bomb/:code/answer error:', err);
    return res.status(500).json({ error: 'Erro ao validar resposta na Bomba.' });
  }
});

// ── AI 16-bit Cartoon Avatar for Lince 100 km Collector Card ──────────────────
// Strictly limited to 1 generation per player per Lisbon day (first Lince of the day).
const lynxAvatarDailyCache = new Set(); // `${dateStr}_${actorHash}` fast in-memory guard

app.post('/api/lynx-avatar', optionalAuth, async (req, res) => {
  try {
    const appCheck = await verifyAppCheckRequest(req);
    if (!appCheck.ok && !req.user) {
      return res.status(401).json({
        error: 'Verificação de segurança necessária. Recarrega a página e tenta novamente.',
      });
    }

    const todayStr = getLisbonDateStr();
    const rawGuestId = String(req.body?.guestId || '').trim();
    const ip =
      String(req.headers['x-forwarded-for'] || req.ip || 'unknown')
        .split(',')[0]
        .trim() || 'unknown';
    const rawActor = req.user?.uid
      ? `uid:${req.user.uid}`
      : /^vg_[a-zA-Z0-9_-]{8,48}$/.test(rawGuestId)
        ? `guest:${rawGuestId}`
        : `ip:${ip}`;
    const actorHash = crypto.createHash('sha256').update(rawActor).digest('hex').slice(0, 24);
    const usageDocId = `${todayStr}_${actorHash}`;

    const limitMsg =
      'Já criaste o teu boneco 16-bit do Lince hoje! Amanhã tens direito a um novo no teu primeiro Lince do dia.';

    if (lynxAvatarDailyCache.has(usageDocId)) {
      return res.status(429).json({ error: limitMsg, dailyLimitReached: true });
    }

    const usageRef = db.collection('lynxAvatarDailyUsage').doc(usageDocId);
    const usageSnap = await usageRef.get();
    if (usageSnap.exists) {
      lynxAvatarDailyCache.add(usageDocId);
      return res.status(429).json({ error: limitMsg, dailyLimitReached: true });
    }

    const rawBase64 = String(req.body?.imageBase64 || '').trim();
    const mimeType = req.body?.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    if (!rawBase64 || rawBase64.length < 200) {
      return res.status(400).json({ error: 'Imagem em falta ou inválida.' });
    }
    if (rawBase64.length > 500_000) {
      return res.status(413).json({ error: 'Imagem demasiado grande.' });
    }

    const avatar = await generatePixelCartoonAvatar({
      imageBase64: rawBase64,
      mimeType,
    });

    // Record daily usage only after successful generation
    lynxAvatarDailyCache.add(usageDocId);
    await usageRef
      .set({
        dateStr: todayStr,
        actorHash,
        createdAt: new Date().toISOString(),
      })
      .catch(() => {});

    res.set('Cache-Control', 'no-store');
    return res.json({
      dataUrl: `data:${avatar.mimeType};base64,${avatar.dataBase64}`,
    });
  } catch (err) {
    console.error('POST /api/lynx-avatar error:', err?.message || err);
    return res.status(502).json({
      error: 'Não foi possível desenhar o boneco agora. Tenta novamente.',
    });
  }
});

async function buildClientBootstrapPayload(timeoutMs = 800) {
  const fetchTask = Promise.all([
    getLisbonPartition(),
    getPublicAppConfig().catch(() => buildPublicConfigResponse({})),
  ])
    .then(([part, appConfig]) => {
      const classicJourney = part.todayJourney ? stripAnswers(part.todayJourney) : null;
      const sub15Raw = pickSub15JourneyForDate(part.all, part.todayLisbonStr) || part.todayJourney;
      const sub15Journey = sub15Raw ? stripAnswers(sub15Raw) : null;
      return {
        todayLisbonStr: part.todayLisbonStr,
        msUntilLisbonMidnight: getMsUntilLisbonMidnight(),
        classicJourney,
        sub15Journey,
        appConfig,
      };
    })
    .catch(() => null);

  return Promise.race([
    fetchTask,
    new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ]);
}

function serializeBootstrapScript(payload) {
  if (!payload || !payload.classicJourney) return '';
  const safeJson = JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return `<script>window.__VOLTINHA_BOOTSTRAP__=${safeJson};</script>`;
}

// Reverse-proxy Firebase Auth handler (/__/auth/* and /__/firebase/*) on voltinha.pt
// so Google Sign-In displays "voltinha.pt" instead of "terriola-pt-game.firebaseapp.com".
const FIREBASE_AUTH_UPSTREAM = `https://${firebaseConfig.projectId || 'terriola-pt-game'}.firebaseapp.com`;
app.all(['/__/auth/*', '/__/firebase/*'], async (req, res) => {
  try {
    const upstreamUrl = `${FIREBASE_AUTH_UPSTREAM}${req.originalUrl}`;
    const fwdHeaders = {};
    for (const h of ['accept', 'accept-language', 'content-type', 'cookie', 'user-agent']) {
      if (req.headers[h]) fwdHeaders[h] = req.headers[h];
    }
    const fetchOpts = {
      method: req.method,
      headers: fwdHeaders,
      redirect: 'manual',
    };
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
      fetchOpts.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    }
    const upstreamRes = await fetch(upstreamUrl, fetchOpts);
    res.status(upstreamRes.status);
    for (const h of ['content-type', 'cache-control', 'location', 'pragma', 'expires']) {
      const val = upstreamRes.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    if (typeof upstreamRes.headers.getSetCookie === 'function') {
      const cookies = upstreamRes.headers.getSetCookie();
      if (cookies.length > 0) res.setHeader('set-cookie', cookies);
    }
    const buf = Buffer.from(await upstreamRes.arrayBuffer());
    return res.send(buf);
  } catch (err) {
    console.error('Firebase auth proxy error:', err);
    return res.status(502).send('Auth proxy error');
  }
});

// Serve built Vite SPA (with dynamic WhatsApp/OG preview for ?desafio= links & instant HTML bootstrap)
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  const indexHtmlPath = path.join(distDir, 'index.html');
  let cachedIndexHtml = null;
  const getIndexHtmlTemplate = () => {
    if (!cachedIndexHtml) {
      cachedIndexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
    }
    return cachedIndexHtml;
  };

  app.use(
    express.static(distDir, {
      index: false,
      setHeaders(res, filePath) {
        const rel = path.relative(distDir, filePath).replace(/\\/g, '/');
        if (rel.startsWith('assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (
          rel.startsWith('images/') ||
          /\.(png|jpg|jpeg|webp|svg|ico|gif)$/i.test(rel)
        ) {
          res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
        }
      },
    })
  );

  app.get('*', async (req, res, next) => {
    if (
      req.path.startsWith('/api/') ||
      req.path.startsWith('/assets/') ||
      req.path.startsWith('/images/') ||
      req.path.startsWith('/__/') ||
      /\.(js|mjs|css|map|png|jpg|jpeg|webp|svg|ico|gif|woff2?|json|webmanifest)$/i.test(req.path)
    ) {
      return res.status(404).end();
    }
    let html = getIndexHtmlTemplate();
    const rawDesafio =
      typeof req.query.desafio === 'string'
        ? req.query.desafio.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
        : '';

    const [bootstrapPayload, challengeSnap] = await Promise.all([
      buildClientBootstrapPayload(),
      rawDesafio && rawDesafio.length >= 4 && rawDesafio.length <= 12
        ? db.collection('challenges').doc(rawDesafio).get().catch((err) => {
            console.warn('OG challenge lookup failed:', err?.message);
            return null;
          })
        : Promise.resolve(null),
    ]);

    if (challengeSnap && challengeSnap.exists) {
      const ch = challengeSnap.data();
      const numStr = String(ch.journeyNumber || ch.journeyId).padStart(3, '0');
      const ogTitle = escapeHtmlAttr(
        `⚔️ ${ch.challengerName} fez ${ch.totalKm} km na Voltinha #${numStr}!`
      );
      const ogDesc = escapeHtmlAttr(
        `Consegues bater os ${ch.totalKm} km de ${ch.challengerName} em "${ch.theme}"? 7 perguntas sobre Portugal em 3 minutos.`
      );
      html = html
        .replace(/<title>[^<]*<\/title>/, `<title>${ogTitle}</title>`)
        .replace(
          /<meta[^>]*property="og:title"[^>]*>/,
          `<meta property="og:title" content="${ogTitle}" />`
        )
        .replace(
          /<meta[^>]*property="og:description"[^>]*>/,
          `<meta property="og:description" content="${ogDesc}" />`
        );
    }

    const bootstrapTag = serializeBootstrapScript(bootstrapPayload);
    if (bootstrapTag) {
      html = html.replace('</head>', `${bootstrapTag}</head>`);
    }

    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.type('html').send(html);
  });
}

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(PORT, HOST, () => {
  console.log(`Voltinha server listening at http://localhost:${PORT}`);
  // Proactively warm Firestore caches on container start so the first visitor hits memory
  getLisbonPartition().catch((err) => {
    console.warn('Warmup journeys cache skipped:', err?.message || err);
  });
  getPublicAppConfig().catch((err) => {
    console.warn('Warmup public config cache skipped:', err?.message || err);
  });
});
