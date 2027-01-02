import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Compass,
  Flag,
  Lightbulb,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Waves,
  Zap,
} from 'lucide-react';
import { ANIMALS, ANIMAL_BY_ID, NO_MATCH_ANIMAL, getAnimalForKm } from '../data/animals.js';
import { FaunaIcon } from './VoltinhaArt.jsx';
import { useI18n } from '../i18n/index.jsx';
import { apiFetch } from '../firebase.js';
import { playChime, playSoftReject } from '../utils/sound.js';
import {
  getPersistentGuestId,
  loadGuestNickname,
  loadSavedDistrict,
  saveGuestNickname,
  saveGuestRun,
} from '../utils/guestStorage.js';
import { getAnonSessionId, trackEvent } from '../utils/analytics.js';
import RoadTrack from './RoadTrack.jsx';
import { SheepClassicIcon, SheepJovemIcon } from './ModeIcons.jsx';
import { PortugueseRoadScene } from './PortugueseScenes.jsx';
import AzulejoDivider from './AzulejoDivider.jsx';
import { AdSenseSlot, BicaSupportCard, PartiuBrPromoCard } from './MonetizationWidgets.jsx';
import { PopSurfHeroSvg } from './GameIcons.jsx';
import { CelebrationBurst, useAnimatedNumber } from './CelebrationBurst.jsx';
import { triggerNewYearSalute } from './NewYearFireworksSalute.jsx';
import {
  BanterIntroBanner,
  BanterVerdictCard,
  ChallengeIntroBanner,
  DuelComparisonCard,
  ViralSharePanel,
} from './ViralShareAndDuel.jsx';

const PortugalRouteMap = lazy(() => import('./PortugalRouteMap.jsx'));
const DailyReminderCard = lazy(() => import('./DailyReminderCard.jsx'));
const LynxCelebrationModal = lazy(() => import('./LynxCelebrationModal.jsx'));

const QUESTION_SECONDS = 30;
const SUB15_QUESTION_SECONDS = 45;
const IN_PROGRESS_KEY = 'voltinha_inprogress_v1';

function loadInProgressRun(journeyId) {
  if (!journeyId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(IN_PROGRESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed?.journeyId !== journeyId ||
      !Array.isArray(parsed.answers) ||
      parsed.answers.length === 0 ||
      parsed.answers.length > 7
    ) {
      return null;
    }
    if (Date.now() - Number(parsed.savedAt || 0) > 18 * 3600 * 1000) {
      localStorage.removeItem(IN_PROGRESS_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveInProgressRun(journeyId, answers) {
  if (!journeyId || typeof localStorage === 'undefined') return;
  try {
    if (!Array.isArray(answers) || answers.length === 0 || answers.length > 7) {
      localStorage.removeItem(IN_PROGRESS_KEY);
      return;
    }
    localStorage.setItem(
      IN_PROGRESS_KEY,
      JSON.stringify({ journeyId, qIndex: answers.length, answers, savedAt: Date.now() })
    );
  } catch {}
}

function clearInProgressRun(journeyId) {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(IN_PROGRESS_KEY);
    if (!raw) return;
    if (!journeyId || JSON.parse(raw)?.journeyId === journeyId) {
      localStorage.removeItem(IN_PROGRESS_KEY);
    }
  } catch {}
}

const Q_DEADLINE_KEY = 'voltinha_q_deadline_v1';

function loadQuestionDeadline(journeyId, qIdx) {
  if (!journeyId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(Q_DEADLINE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.journeyId !== journeyId || data.qIdx !== qIdx) return null;
    const deadlineMs = Number(data.deadlineMs);
    const savedAt = Number(data.savedAt || 0);
    // Expire stale deadlines older than 10 minutes
    if (!Number.isFinite(deadlineMs) || Date.now() - savedAt > 10 * 60 * 1000) return null;
    return deadlineMs;
  } catch {
    return null;
  }
}

function saveQuestionDeadline(journeyId, qIdx, deadlineMs) {
  if (!journeyId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      Q_DEADLINE_KEY,
      JSON.stringify({ journeyId, qIdx, deadlineMs, savedAt: Date.now() })
    );
  } catch {}
}

function clearQuestionDeadline() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(Q_DEADLINE_KEY);
  } catch {}
}

function formatCountdown(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const r = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${r}`;
}

export default function PlayView({
  journey,
  existingRun,
  checkingExistingRun = false,
  isArchivePlay = false,
  msUntilMidnight = null,
  user,
  profile,
  appConfig = {},
  visualTheme = 'pixel',
  avatarId = 'classic',
  gameMode = 'classic',
  onChangeGameMode,
  activeChallenge = null,
  onDismissChallenge,
  banterChallenge = null,
  onDismissBanter,
  onPlayPraias,
  onPlayNatal,
  onOpenFamilyParty,
  onOpenBomb,
  onOpenRanking,
  onOpenArchive,
  onOpenGarage,
  onOpenMenu,
  onRequireSignIn,
  onRunSaved,
  onBackToToday,
  onGameplayActiveChange,
}) {
  const { isEn } = useI18n();
  const isSub15 = Boolean(journey?.isSub15 || (!isArchivePlay && gameMode === 'sub15'));
  const questionSeconds = isSub15 ? SUB15_QUESTION_SECONDS : QUESTION_SECONDS;
  const timerEnabled = profile?.timerEnabled ?? true;
  const [soundMuted, setSoundMuted] = useState(() => {
    try {
      return localStorage.getItem('voltinha_sound_muted_v1') === '1';
    } catch {
      return false;
    }
  });
  const soundEnabled = (profile?.soundEnabled ?? true) && !soundMuted;
  function toggleSoundMute() {
    setSoundMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('voltinha_sound_muted_v1', next ? '1' : '0');
      } catch {}
      return next;
    });
  }
  const matchingChallenge =
    activeChallenge && activeChallenge.journeyId === journey?.id ? activeChallenge : null;
  const matchingBanter =
    !matchingChallenge &&
    banterChallenge &&
    (!banterChallenge.journeyNumber || Number(banterChallenge.journeyNumber) === Number(journey?.number))
      ? banterChallenge
      : null;

  const [phase, setPhase] = useState(existingRun ? 'summary' : 'intro');
  const [midnightSec, setMidnightSec] = useState(msUntilMidnight ? Math.round(msUntilMidnight / 1000) : null);

  useEffect(() => {
    if (!msUntilMidnight) return;
    setMidnightSec(Math.round(msUntilMidnight / 1000));
    const iv = setInterval(() => {
      setMidnightSec((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(iv);
  }, [msUntilMidnight]);
  const [qIndex, setQIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(questionSeconds);
  const [interruptedRun, setInterruptedRun] = useState(() =>
    !existingRun ? loadInProgressRun(journey?.id) : null
  );
  const [input, setInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [appealing, setAppealing] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [lastRejectedText, setLastRejectedText] = useState('');
  const [appealStatus, setAppealStatus] = useState('');
  const [answers, setAnswers] = useState(existingRun?.answers || []);
  const [currentReveal, setCurrentReveal] = useState(null);

  const [revealData, setRevealData] = useState(null);
  const [loadingReveal, setLoadingReveal] = useState(false);
  const [answerSearch, setAnswerSearch] = useState('');
  const [explorerTab, setExplorerTab] = useState(0);
  const [savingRun, setSavingRun] = useState(false);
  const [savedToAccount, setSavedToAccount] = useState(
    Boolean(existingRun && !existingRun.isGuestLocalRun)
  );
  const [guestNick, setGuestNick] = useState(loadGuestNickname);
  const [guestRankSaving, setGuestRankSaving] = useState(false);
  const [guestRankSaved, setGuestRankSaved] = useState(null); // { nickname, todayKm }
  const [guestRankError, setGuestRankError] = useState('');
  const [showQuickGuide, setShowQuickGuide] = useState(false);
  const [routeMapOpen, setRouteMapOpen] = useState(false);
  const [lynxModalData, setLynxModalData] = useState(null);

  const inputRef = useRef(null);
  const deadlineRef = useRef(null);
  const submitPauseStartRef = useRef(null);
  const timedOutKeyRef = useRef('');

  useEffect(() => {
    if (existingRun) {
      setAnswers(existingRun.answers || []);
      setPhase('summary');
      setSavedToAccount(!existingRun.isGuestLocalRun);
      setInterruptedRun(null);
      clearInProgressRun(journey?.id);
      clearQuestionDeadline();
    } else {
      const saved = loadInProgressRun(journey?.id);
      const qCount = journey?.questions?.length || 7;
      const isRecentReturn =
        saved && Date.now() - Number(saved.savedAt || 0) < 10 * 60 * 1000;

      if (saved && saved.answers.length >= qCount) {
        // Player answered Q7 (e.g. shared Lince on Q7) and mobile OS reloaded the tab:
        // restore all 7 answers and open summary cleanly instead of losing the run.
        setAnswers(saved.answers);
        setQIndex(qCount - 1);
        setInterruptedRun(null);
        clearInProgressRun(journey?.id);
        clearQuestionDeadline();
        setPhase('summary');
        setSavedToAccount(false);
        if (user) {
          persistCompletedRun(saved.answers, user);
        } else {
          saveGuestRun(journey, saved.answers, !timerEnabled);
          const localGuestRun = {
            journeyId: journey?.id,
            answers: saved.answers,
            totalKm: saved.answers.reduce((s, a) => s + (a?.km || 0), 0),
            timerOff: !timerEnabled,
            completedAt: new Date().toISOString(),
            isGuestLocalRun: true,
          };
          onRunSaved?.(localGuestRun, null, isArchivePlay);
        }
      } else if (isRecentReturn && saved.answers.length > 0) {
        // Player just returned from WhatsApp / Camera mid-game: resume directly on next question
        setAnswers(saved.answers);
        setQIndex(Math.min(saved.answers.length, qCount - 1));
        setInterruptedRun(null);
        setPhase('playing');
        setSavedToAccount(false);
      } else {
        setAnswers([]);
        setQIndex(0);
        setInterruptedRun(saved);
        const hasChallengeForThisJourney = Boolean(
          activeChallenge && activeChallenge.journeyId === journey?.id
        );
        setPhase(isArchivePlay && !hasChallengeForThisJourney && !saved ? 'playing' : 'intro');
        setSavedToAccount(false);
      }
    }
    setRevealData(null);
    setFeedback(null);
    setInput('');
    setSubmitting(false);
    setAppealing(false);
    setTimeLeft(questionSeconds);
  }, [journey?.id, existingRun?.completedAt, isArchivePlay, activeChallenge?.code]);

  useEffect(() => {
    if (!journey?.id || existingRun) return;
    if ((phase === 'playing' || phase === 'reveal_q') && answers.length > 0 && answers.length <= journey.questions.length) {
      saveInProgressRun(journey.id, answers);
    }
  }, [journey?.id, phase, answers, existingRun]);

  // Initialize or restore wall-clock deadline when entering a timed question
  useEffect(() => {
    if (phase !== 'playing' || !timerEnabled || !journey?.id) {
      deadlineRef.current = null;
      submitPauseStartRef.current = null;
      if (phase === 'reveal_q' || phase === 'summary') {
        clearQuestionDeadline();
      }
      return;
    }
    const existingDeadline = loadQuestionDeadline(journey.id, qIndex);
    const deadlineMs = existingDeadline ?? Date.now() + questionSeconds * 1000;
    deadlineRef.current = deadlineMs;
    saveQuestionDeadline(journey.id, qIndex, deadlineMs);
    timedOutKeyRef.current = '';
    setTimeLeft(Math.max(0, Number(((deadlineMs - Date.now()) / 1000).toFixed(2))));
  }, [phase, timerEnabled, journey?.id, qIndex, questionSeconds]);

  const isValidating = submitting || appealing;

  // Pause wall-clock ONLY during active server/AI Judge validation or appeal so honest players aren't penalized
  useEffect(() => {
    if (phase !== 'playing' || !timerEnabled || !deadlineRef.current) {
      submitPauseStartRef.current = null;
      return;
    }
    if (isValidating) {
      if (!submitPauseStartRef.current) {
        submitPauseStartRef.current = Date.now();
      }
    } else if (submitPauseStartRef.current) {
      const pausedMs = Math.max(0, Date.now() - submitPauseStartRef.current);
      submitPauseStartRef.current = null;
      deadlineRef.current += pausedMs;
      if (journey?.id) {
        saveQuestionDeadline(journey.id, qIndex, deadlineRef.current);
      }
    }
  }, [isValidating, phase, timerEnabled, journey?.id, qIndex]);

  // Wall-clock countdown: keeps ticking even when the user switches tabs/apps to Google
  useEffect(() => {
    if (phase !== 'playing' || !timerEnabled || isValidating || !journey?.id) return undefined;

    const tick = () => {
      if (!deadlineRef.current) return;
      const remaining = Math.max(0, (deadlineRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        const key = `${journey.id}:${qIndex}`;
        if (timedOutKeyRef.current !== key) {
          timedOutKeyRef.current = key;
          clearQuestionDeadline();
          setTimeLeft(0);
          handleTimeout();
        }
        return;
      }
      setTimeLeft(Number(remaining.toFixed(2)));
    };

    tick();
    const id = setInterval(tick, 150);
    const onResume = () => tick();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onResume);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onResume);
    }
    return () => {
      clearInterval(id);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onResume);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onResume);
      }
    };
  }, [phase, timerEnabled, isValidating, journey?.id, qIndex]);

  useEffect(() => {
    const active = phase === 'playing' || phase === 'reveal_q';
    onGameplayActiveChange?.(active);
    return () => onGameplayActiveChange?.(false);
  }, [phase, onGameplayActiveChange]);

  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const focusAndScroll = () => {
      const el = inputRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {
        el.focus();
      }
    };
    const t1 = setTimeout(focusAndScroll, 60);
    const t2 = setTimeout(focusAndScroll, 240);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [phase, qIndex]);

  useEffect(() => {
    if (phase !== 'summary' || !journey?.id) return;
    let active = true;
    setLoadingReveal(true);
    apiFetch(`/api/journeys/${journey.id}/reveal?finished=1`)
      .then((data) => {
        if (active) setRevealData(data);
      })
      .catch((err) => console.error('Reveal error:', err))
      .finally(() => {
        if (active) setLoadingReveal(false);
      });
    return () => {
      active = false;
    };
  }, [phase, journey?.id, savedToAccount]);

  const totalKm = useMemo(
    () => answers.reduce((sum, a) => sum + (a?.km || 0), 0),
    [answers]
  );
  const animatedTotalKm = useAnimatedNumber(totalKm);

  const lastEmoji = useMemo(() => {
    for (let i = answers.length - 1; i >= 0; i--) {
      if (answers[i]?.matched) {
        return ANIMAL_BY_ID[answers[i].animalId]?.emoji || '🧭';
      }
    }
    return '🧭';
  }, [answers]);

  if (!journey) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '2.5rem' }}>
        <p style={{ color: 'var(--ink-muted)' }}>A preparar a estrada de hoje…</p>
      </div>
    );
  }

  const currentQuestion = journey.questions[qIndex];

  function startJourney() {
    clearInProgressRun(journey?.id);
    clearQuestionDeadline();
    setInterruptedRun(null);
    setAnswers([]);
    setQIndex(0);
    setTimeLeft(questionSeconds);
    setInput('');
    setSubmitting(false);
    setFeedback(null);
    setCurrentReveal(null);
    setLastRejectedText('');
    setAppealStatus('');
    setPhase('playing');
    const mode =
      journey?.isSub15
        ? 'sub15'
        : journey?.id === 'natal-01'
          ? 'natal'
          : journey?.id === 'praias-01'
            ? 'praias'
            : journey?.id === 'vinhos-01'
              ? 'vinhos'
              : isArchivePlay
                ? 'archive'
                : 'today';
    trackEvent('journey_started', { mode, label: journey?.id });
  }

  function resumeInterruptedJourney() {
    if (!interruptedRun) {
      startJourney();
      return;
    }
    setAnswers(interruptedRun.answers || []);
    setQIndex(Math.min(interruptedRun.answers.length, journey.questions.length - 1));
    setTimeLeft(questionSeconds);
    setInput('');
    setSubmitting(false);
    setFeedback(null);
    setCurrentReveal(null);
    setLastRejectedText('');
    setAppealStatus('');
    setInterruptedRun(null);
    setPhase('playing');
  }

  function upsertAnswerRecord(prev, record) {
    const filtered = (Array.isArray(prev) ? prev : []).filter(
      (a) => a?.questionIndex !== record.questionIndex
    );
    return [...filtered, record].sort((a, b) => a.questionIndex - b.questionIndex);
  }

  function handleTimeout() {
    if (phase !== 'playing') return;
    playSoftReject(soundEnabled);
    const missRecord = {
      questionIndex: qIndex,
      category: currentQuestion.category,
      prompt: currentQuestion.prompt,
      answerText: lastRejectedText || input.trim(),
      canonicalName: null,
      km: 0,
      animalId: 'nenhum',
      matched: false,
    };
    setAnswers((prev) => upsertAnswerRecord(prev, missRecord));
    setCurrentReveal({
      matched: false,
      animal: NO_MATCH_ANIMAL,
      km: 0,
      canonicalName: null,
      submittedText: lastRejectedText || input.trim(),
    });
    setPhase('reveal_q');
  }

  async function submitGuess(rawText) {
    const guess = (rawText ?? input).trim();
    if (!guess || submitting || phase !== 'playing') return;
    setSubmitting(true);
    setFeedback(null);
    setAppealStatus('');

    try {
      const res = await apiFetch(`/api/journeys/${journey.id}/check`, {
        method: 'POST',
        timeoutMs: 16000,
        body: JSON.stringify({ questionIndex: qIndex, answer: guess }),
      });

      if (res.status === 'matched') {
        playChime(res.km, soundEnabled);
        const record = {
          questionIndex: qIndex,
          category: currentQuestion.category,
          prompt: currentQuestion.prompt,
          answerText: guess,
          canonicalName: res.canonicalName,
          km: res.km,
          kmSeal: res.kmSeal || null,
          animalId: res.animal.id,
          matched: true,
        };
        setAnswers((prev) => upsertAnswerRecord(prev, record));
        setCurrentReveal({
          matched: true,
          animal: res.animal,
          km: res.km,
          canonicalName: res.canonicalName,
          otherCount: res.otherCount || 0,
          percent: res.percent ?? null,
          totalPlayers: res.totalPlayers || 0,
        });
        setInput('');
        setLastRejectedText('');
        setPhase('reveal_q');
        if (res.km >= 100) {
          const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' });
          let alreadyPoppedToday = false;
          try {
            alreadyPoppedToday = localStorage.getItem('voltinha_first_lynx_date_v1') === todayKey;
          } catch {}
          const alreadyHadLynxInRun = answers.some((a) => a?.matched && a.km >= 100);
          if (!alreadyPoppedToday && !alreadyHadLynxInRun) {
            try {
              localStorage.setItem('voltinha_first_lynx_date_v1', todayKey);
            } catch {}
            const cat = currentQuestion.category;
            setTimeout(() => {
              setLynxModalData({ category: cat });
            }, 550);
          }
        }
      } else if (res.status === 'did_you_mean') {
        playSoftReject(soundEnabled);
        setLastRejectedText(guess);
        setFeedback({
          type: 'did_you_mean',
          suggestions: res.suggestions || [],
        });
      } else if (res.status === 'near_miss' || res.status === 'disambiguate') {
        playSoftReject(soundEnabled);
        setLastRejectedText(guess);
        setFeedback({
          type: 'info',
          message: res.message,
        });
      } else {
        playSoftReject(soundEnabled);
        setLastRejectedText(guess);
        setFeedback({
          type: 'no_match',
          message: `"${guess}" não está na lista — tenta outra!`,
        });
        setInput('');
        inputRef.current?.focus();
      }
    } catch (err) {
      setFeedback({ type: 'info', message: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  async function persistCompletedRun(finalAnswers, currentUser) {
    if (!currentUser) return;
    setSavingRun(true);
    try {
      const res = await apiFetch(`/api/journeys/${journey.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({
          answers: finalAnswers,
          timerOff: !timerEnabled,
          guestId: getPersistentGuestId(),
          districtId: loadSavedDistrict() || undefined,
        }),
      });
      setSavedToAccount(true);
      onRunSaved?.(res.run, res.profile, isArchivePlay);
    } catch (err) {
      console.error('Failed to persist run:', err);
    } finally {
      setSavingRun(false);
    }
  }

  async function handleGuestRankSubmit(e) {
    e.preventDefault();
    const clean = guestNick.trim();
    if (clean.length < 2) {
      setGuestRankError('Escreve uma alcunha com pelo menos 2 letras.');
      return;
    }
    setGuestRankSaving(true);
    setGuestRankError('');
    try {
      const res = await apiFetch('/api/leaderboard/guest-submit', {
        method: 'POST',
        body: JSON.stringify({
          guestId: getPersistentGuestId(),
          nickname: clean,
          journeyId: journey.id,
          answers,
          timerOff: !timerEnabled,
        }),
      });
      saveGuestNickname(clean);
      setGuestRankSaved(res.entry || { nickname: clean, todayKm: totalKm });
    } catch (err) {
      setGuestRankError(err.message || 'Erro ao entrar no Ranking.');
    } finally {
      setGuestRankSaving(false);
    }
  }

  async function goNextQuestion() {
    const nextIdx = qIndex + 1;
    if (nextIdx >= journey.questions.length) {
      clearInProgressRun(journey?.id);
      setPhase('summary');
      triggerNewYearSalute();
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      const mode =
        journey?.isSub15
          ? 'sub15'
          : journey?.id === 'natal-01'
            ? 'natal'
            : journey?.id === 'praias-01'
              ? 'praias'
              : journey?.id === 'vinhos-01'
                ? 'vinhos'
                : isArchivePlay
                  ? 'archive'
                  : 'today';
      trackEvent('journey_completed', { mode, label: journey?.id });
      if (user && !savedToAccount) {
        await persistCompletedRun(answers, user);
      } else if (!user) {
        saveGuestRun(journey, answers, !timerEnabled);
        const localGuestRun = {
          journeyId: journey?.id,
          answers,
          totalKm: answers.reduce((s, a) => s + (a?.km || 0), 0),
          timerOff: !timerEnabled,
          completedAt: new Date().toISOString(),
          isGuestLocalRun: true,
        };
        onRunSaved?.(localGuestRun, null, isArchivePlay);
        apiFetch(`/api/journeys/${journey.id}/record-guest`, {
          method: 'POST',
          body: JSON.stringify({
            sessionId: getAnonSessionId(),
            guestId: getPersistentGuestId(),
            answers,
          }),
        }).catch(() => {});
      }
    } else {
      setQIndex(nextIdx);
      setTimeLeft(questionSeconds);
      setInput('');
      setFeedback(null);
      setLastRejectedText('');
      setAppealStatus('');
      setCurrentReveal(null);
      setPhase('playing');
    }
  }

  async function handleSaveWithSignIn() {
    const signedIn = await onRequireSignIn();
    if (signedIn) {
      await persistCompletedRun(answers, signedIn);
    }
  }

  async function handleAppeal(textToAppeal, qIdxOverride = qIndex) {
    const clean = String(textToAppeal || '').trim();
    if (!clean || appealing) return;
    setAppealing(true);
    setAppealStatus('🤖 A verificar com o Juiz IA…');
    try {
      const res = await apiFetch('/api/appeals', {
        method: 'POST',
        timeoutMs: 16000,
        body: JSON.stringify({
          journeyId: journey.id,
          questionIndex: qIdxOverride,
          submittedText: clean,
        }),
      });
      setAppealStatus(res.message || 'Pedido enviado para curadoria!');
      if (res.instantApproved) {
        const targetQ = journey?.questions?.[qIdxOverride] || currentQuestion;
        const awardedKm = Number(res.km ?? res.answer?.km) || 75;
        const awardedCanonical = res.canonicalName || res.answer?.name || clean;
        const awardedAnimal = res.animal || getAnimalForKm(awardedKm);
        const record = {
          questionIndex: qIdxOverride,
          category: targetQ?.category || '',
          prompt: targetQ?.prompt || '',
          answerText: clean,
          canonicalName: awardedCanonical,
          km: awardedKm,
          kmSeal: res.kmSeal || null,
          animalId: awardedAnimal.id,
          matched: true,
        };

        playChime(awardedKm, soundEnabled);
        setAnswers((prev) => upsertAnswerRecord(prev, record));

        if (qIdxOverride === qIndex && (phase === 'playing' || phase === 'reveal_q')) {
          setCurrentReveal({
            matched: true,
            animal: awardedAnimal,
            km: awardedKm,
            canonicalName: awardedCanonical,
            otherCount: res.otherCount || 0,
            percent: res.percent ?? null,
            totalPlayers: res.totalPlayers || 0,
          });
          setInput('');
          setFeedback(null);
          setLastRejectedText('');
          setPhase('reveal_q');

          if (awardedKm >= 100) {
            const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' });
            let alreadyPoppedToday = false;
            try {
              alreadyPoppedToday = localStorage.getItem('voltinha_first_lynx_date_v1') === todayKey;
            } catch {}
            const alreadyHadLynxInRun = answers.some((a) => a?.matched && a.km >= 100);
            if (!alreadyPoppedToday && !alreadyHadLynxInRun) {
              try {
                localStorage.setItem('voltinha_first_lynx_date_v1', todayKey);
              } catch {}
              const cat = targetQ?.category || '';
              setTimeout(() => {
                setLynxModalData({ category: cat });
              }, 550);
            }
          }
        }
      }
    } catch (err) {
      setAppealStatus(err.message);
    } finally {
      setAppealing(false);
    }
  }

  // ========================
  // INTRO SCREEN (Krillion-inspired immediate standalone hero)
  // ========================
  if (phase === 'intro') {
    const numStr = String(journey.number).padStart(3, '0');

    return (
      <div className="stack-lg">
        {matchingChallenge && (
          <ChallengeIntroBanner
            challenge={matchingChallenge}
            onAccept={startJourney}
            onDismiss={onDismissChallenge}
          />
        )}

        {matchingBanter && (
          <BanterIntroBanner
            banter={matchingBanter}
            onPlay={startJourney}
            onDismiss={onDismissBanter}
          />
        )}

        <section className="home-hero-flat">
          {(() => {
            const normJunior = (s) =>
              String(s || '')
                .replace(/\(\s*Jovem\s*\)/gi, '(Júnior)')
                .replace(/\bJovem\b/gi, 'Júnior');
            const displayBadge = journey.badgeLabel ? normJunior(journey.badgeLabel) : `Voltinha #${numStr}`;
            const displayTheme = normJunior(journey.theme || journey.route?.name || '');
            return (
              <>
                <div className="home-hero-head">
                  <span className="category-tag" style={{ display: 'inline-block', marginBottom: '0.3rem' }}>
                    {displayBadge} · {journey.route?.dayLabel || 'Hoje'}
                  </span>
                  <h1 className="home-hero-title">
                    {displayTheme}
                  </h1>
                </div>

                <PortugueseRoadScene
                  km={0}
                  routeName={displayBadge}
                  stepLabel={journey.route?.dayLabel || 'Hoje'}
                  variant="hero-tall"
                  avatarId={avatarId}
                  onOpenGarage={onOpenGarage}
                />
              </>
            );
          })()}

          <div className="home-hero-controls stack-md">
            {!isArchivePlay && !matchingChallenge && onChangeGameMode && (
              <div className="mode-toggle-bar" role="tablist" aria-label={isEn ? 'Game version' : 'Versão do jogo'}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={gameMode !== 'sub15'}
                  className={`mode-toggle-btn ${gameMode !== 'sub15' ? 'active' : ''}`}
                  onClick={() => onChangeGameMode('classic')}
                >
                  <SheepClassicIcon size={20} /> {isEn ? 'Classic' : 'Clássico'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={gameMode === 'sub15'}
                  className={`mode-toggle-btn sub15 ${gameMode === 'sub15' ? 'active' : ''}`}
                  onClick={() => onChangeGameMode('sub15')}
                >
                  <SheepJovemIcon size={20} /> {isEn ? 'Junior' : 'Júnior'}
                </button>
              </div>
            )}

            <div className="hero-cta-block">
              {checkingExistingRun ? (
                <button
                  id="checking-journey-btn"
                  type="button"
                  className="btn btn-secondary btn-lg hero-play-btn hero-play-standalone"
                  disabled
                  aria-busy="true"
                >
                  {isEn ? 'Checking your Voltinha…' : 'A verificar a tua Voltinha…'}
                </button>
              ) : interruptedRun ? (
                <>
                  <button
                    id="resume-journey-btn"
                    className="btn btn-terracotta btn-lg hero-play-btn hero-play-standalone"
                    onClick={resumeInterruptedJourney}
                  >
                    <Compass size={20} />
                    {isEn ? 'Continue' : 'Continuar'} ({Math.min(interruptedRun.answers.length + 1, journey.questions.length)}/{journey.questions.length})
                    <ArrowRight size={18} />
                  </button>
                </>
              ) : (
                <button
                  id="start-journey-btn"
                  className="btn btn-terracotta btn-lg hero-play-btn hero-play-standalone"
                  onClick={startJourney}
                >
                  {matchingChallenge
                    ? (isEn ? 'Accept challenge' : 'Aceitar desafio')
                    : isSub15
                      ? (isEn ? 'Play Junior Voltinha' : 'Jogar Voltinha Júnior')
                      : journey.isSpecial
                        ? `${isEn ? 'Play' : 'Jogar'} ${String(journey.badgeLabel || (isEn ? 'Special' : 'Especial')).replace(/\bJovem\b/gi, isEn ? 'Junior' : 'Júnior')}`
                        : (isEn ? 'Play today' : 'Jogar hoje')}
                  <span aria-hidden="true">→</span>
                </button>
              )}

              <div className="hero-micro-footer">
                <span>
                  {isEn
                    ? `7 questions · ${timerEnabled ? `${questionSeconds}s` : 'untimed'} · no sign-up`
                    : `7 perguntas · ${timerEnabled ? `${questionSeconds}s` : 'sem relógio'} · sem registo`}
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className="bomb-rules-link"
                  aria-expanded={showQuickGuide}
                  onClick={() => setShowQuickGuide((v) => !v)}
                >
                  {showQuickGuide ? (isEn ? 'Close' : 'Fechar') : (isEn ? 'How to play' : 'Como jogar')}
                </button>
              </div>

              {showQuickGuide && (
                <ol className="quick-guide-3lines" aria-label={isEn ? 'How to play in 3 steps' : 'Como jogar em 3 passos'}>
                  {isEn ? (
                    <>
                      <li><strong>7 questions about Portugal</strong> — you have {timerEnabled ? `${questionSeconds}s` : 'unlimited time'} per question, and wrong guesses don’t penalize you.</li>
                      <li><strong>Rarer correct answers score more km</strong> — from 10 km (Sparrow) up to 100 km (Iberian Lynx). English or Portuguese answers accepted!</li>
                      <li><strong>Play in one tap, no account needed</strong> — sign in only if you want to save your streak and join leagues.</li>
                    </>
                  ) : (
                    <>
                      <li><strong>7 perguntas sobre Portugal</strong> — tens {timerEnabled ? `${questionSeconds}s` : 'tempo livre'} por pergunta e errar não penaliza.</li>
                      <li><strong>Respostas menos óbvias valem mais km</strong> — de 10 km (Pardal) até 100 km (Lince).</li>
                      <li><strong>Joga já num toque, sem conta</strong> — entra só se quiseres guardar a série e jogar em ligas.</li>
                    </>
                  )}
                </ol>
              )}
            </div>
          </div>
        </section>

        {/* Collapsed single-line "Percurso de hoje" with arrow (no map) */}
        <details
          className="voltinha-accordion home-route-accordion"
          onToggle={(e) => {
            if (e.currentTarget.open) setRouteMapOpen(true);
          }}
        >
          <summary className="voltinha-accordion-summary">
            <span>{isEn ? 'Today’s route' : 'Percurso de hoje'}</span>
          </summary>
          <div className="voltinha-accordion-body">
            {routeMapOpen && (
              <Suspense fallback={<div style={{ padding: '1rem', textAlign: 'center', color: 'var(--ink-muted)' }}>{isEn ? 'Loading route…' : 'A carregar percurso…'}</div>}>
                <PortugalRouteMap
                  routeId={journey.routeId}
                  avatarId={avatarId}
                  km={
                    interruptedRun
                      ? interruptedRun.answers.reduce((s, a) => s + (a?.km || 0), 0)
                      : 0
                  }
                />
              </Suspense>
            )}
          </div>
        </details>

        {!isArchivePlay && onOpenArchive && (
          <div style={{ textAlign: 'center', paddingTop: '0.2rem' }}>
            <button
              type="button"
              className="krillion-link-btn"
              style={{ fontSize: '0.82rem', color: 'var(--ink-soft)' }}
              onClick={onOpenArchive}
            >
              {isEn ? 'Browse past editions in Archive →' : 'Ver Arquivo de Voltinhas anteriores →'}
            </button>
          </div>
        )}

      </div>
    );
  }

  // ========================
  // ACTIVE GAMEPLAY + REVEAL (strictly ad-free!)
  // ========================
  if (phase === 'playing' || phase === 'reveal_q') {
    const pctTime = (timeLeft / questionSeconds) * 100;
    const timerClass = timeLeft <= 10 ? 'urgent' : timeLeft <= 20 ? 'warn' : '';
    const revAnimal = currentReveal?.animal;

    return (
      <div className="stack-md gameplay-stage-wrap">
        {matchingChallenge && (
          <div className="duel-target-pill">
            ⚔️ Meta do duelo: bater os {matchingChallenge.totalKm} km de {matchingChallenge.challengerName}
          </div>
        )}
        {isArchivePlay && (
          <div className="banner banner-blue">
            <span>
              <strong>{journey.badgeLabel || 'Arquivo'}:</strong>{' '}
              {journey.badgeLabel
                ? journey.theme || journey.route?.name
                : `Voltinha #${String(journey.number).padStart(3, '0')} (não conta para a série nem ligas)`}
            </span>
            <button className="btn btn-secondary btn-sm" onClick={onBackToToday}>
              Voltar a hoje
            </button>
          </div>
        )}

        {/* Animated pixel road with equipped vehicle riding during each question & advancing after each answer */}
        <PortugueseRoadScene
          km={totalKm}
          routeName={journey.route?.name || 'Voltinha'}
          landmarks={journey.route?.landmarks || []}
          stepLabel={`P${qIndex + 1}/${journey.questions.length}`}
          isDriving={phase === 'playing'}
          lastDeltaKm={phase === 'reveal_q' && currentReveal?.matched ? currentReveal.km : 0}
          variant="gameplay"
          avatarId={avatarId}
        />

        <div className="q-dots" aria-label="Progresso das 7 perguntas">
          {journey.questions.map((q, idx) => {
            const ans = answers[idx];
            const isCur = idx === qIndex && phase === 'playing';
            return (
              <div
                key={idx}
                className={`q-dot-cell ${isCur ? 'current' : ''} ${ans ? 'done' : ''}`}
              >
                {ans ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                    <FaunaIcon id={ans.matched ? ans.animalId : 'nenhum'} size={32} className="q-dot-fauna" /> {ans.km}
                  </span>
                ) : (
                  <span>{idx + 1}</span>
                )}
              </div>
            );
          })}
        </div>

        <div className="card stack-md play-question-card">
          <div className="row-between" style={{ gap: '0.35rem', flexWrap: 'nowrap', alignItems: 'center' }}>
            <span className="category-tag" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
              P{qIndex + 1}/{journey.questions.length} · {currentQuestion.category}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
              {!timerEnabled && (
                <span style={{ fontSize: '0.8rem', color: 'var(--olive)', fontWeight: 600 }}>
                  Sem temporizador
                </span>
              )}
              <button
                type="button"
                className="gameplay-mini-btn"
                onClick={toggleSoundMute}
                aria-label={soundEnabled ? 'Silenciar som' : 'Ativar som'}
                aria-pressed={!soundEnabled}
                title={soundEnabled ? 'Som ligado (tocar para silenciar)' : 'Som silenciado (tocar para ativar)'}
              >
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>{soundEnabled ? (isEn ? 'Sound' : 'Som') : (isEn ? 'Muted' : 'Mudo')}</span>
              </button>
            </div>
          </div>

          <h2 className="question-prompt">{currentQuestion.prompt}</h2>
          <p className="question-rule">{currentQuestion.ruleNote}</p>
          {currentQuestion.suggestedBy && (
            <span className="author-credit-chip">
              <Lightbulb size={13} />
              {isEn ? `Question suggested by ${currentQuestion.suggestedBy}` : `Pergunta sugerida por ${currentQuestion.suggestedBy}`}
            </span>
          )}

          {phase === 'playing' ? (
            <div className="stack-sm">
              <div className={`answer-dock boreen-input-dock ${timerClass}`}>
                <form
                  className="boreen-dock-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitGuess(input);
                  }}
                >
                  {timerEnabled && (
                    <div className={`boreen-ring-wrap ${timerClass}`} aria-live="polite" title={`${Math.ceil(timeLeft)}s`}>
                      <svg viewBox="0 0 44 44" className="boreen-ring-svg">
                        <circle cx="22" cy="22" r="18" className="boreen-ring-track" />
                        <circle
                          cx="22"
                          cy="22"
                          r="18"
                          className={`boreen-ring-prog ${timerClass}`}
                          strokeDasharray={2 * Math.PI * 18}
                          strokeDashoffset={(2 * Math.PI * 18) * (1 - Math.max(0, Math.min(1, pctTime / 100)))}
                        />
                      </svg>
                      <span className={`boreen-ring-num ${timerClass}`}>{Math.ceil(timeLeft)}</span>
                    </div>
                  )}
                  <input
                    ref={inputRef}
                    id="answer-input"
                    className="input answer-input"
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    placeholder={isEn ? 'Your answer (EN or PT)…' : 'A tua resposta…'}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    disabled={submitting}
                  />
                  <button
                    id="submit-answer-btn"
                    type="submit"
                    className="btn btn-primary boreen-go-btn"
                    disabled={submitting || !input.trim()}
                  >
                    {isEn ? 'Go' : 'Ir'}
                  </button>
                </form>
              </div>

              <div className="row-between" style={{ gap: '0.4rem' }}>
                <span style={{ fontSize: '0.79rem', color: 'var(--ink-soft)', lineHeight: 1.3 }}>
                  {isEn
                    ? (qIndex === 0
                        ? 'Type 1 valid answer (English or Portuguese) — rarer answers score more km! Wrong guesses don’t penalize.'
                        : 'Wrong guesses don’t penalize — keep trying!')
                    : (qIndex === 0
                        ? 'Escreve 1 resposta válida — quanto menos óbvia, mais km! Errar não penaliza.'
                        : 'Respostas erradas não penalizam — tenta até acertar!')}
                </span>
                <button
                  id="skip-question-btn"
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ flexShrink: 0, padding: '0.28rem 0.55rem', fontSize: '0.78rem' }}
                  onClick={handleTimeout}
                >
                  {isEn ? 'Skip' : 'Passar'}
                </button>
              </div>

              {feedback && (
                <div className={`feedback-box feedback-shake ${feedback.type === 'no_match' ? 'error' : 'info'}`}>
                  {feedback.type === 'did_you_mean' ? (
                    <div className="stack-xs">
                      <strong>{isEn ? 'Did you mean…?' : 'Quis dizer…?'}</strong>
                      <div className="suggestion-pills">
                        {feedback.suggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            className="suggestion-pill"
                            onClick={() => submitGuess(sug)}
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                      {lastRejectedText && (
                        <div className="row-between" style={{ marginTop: '0.4rem', paddingTop: '0.35rem', borderTop: '1px solid var(--border)' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                            {isEn ? `Did you mean "${lastRejectedText}"?` : `Era mesmo «${lastRejectedText}»?`}
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={appealing}
                            onClick={() => handleAppeal(lastRejectedText)}
                          >
                            <Flag size={14} />
                            {appealing ? (isEn ? 'Checking…' : 'A verificar…') : (isEn ? 'Should count!' : 'Isso devia contar')}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="row-between">
                      <span>{feedback.message}</span>
                      {feedback.type === 'no_match' && lastRejectedText && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={appealing}
                          onClick={() => handleAppeal(lastRejectedText)}
                        >
                          <Flag size={14} />
                          {appealing ? (isEn ? 'Checking…' : 'A verificar…') : (isEn ? 'Should count!' : 'Isso devia contar')}
                        </button>
                      )}
                    </div>
                  )}
                  {appealStatus && (
                    <div style={{ marginTop: '0.5rem', fontSize: '0.84rem', fontWeight: 600, color: 'var(--olive)' }}>
                      {appealStatus}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div
              className={`reveal-card ${currentReveal?.matched && currentReveal.km >= 75 ? 'reveal-card-rare' : ''}`}
              style={{
                borderColor: revAnimal?.color || 'var(--border)',
              }}
            >
              <CelebrationBurst km={currentReveal?.matched ? currentReveal.km : 0} />
              {currentReveal?.matched && currentReveal.km >= 75 && (
                <div className="rare-sighting-banner">
                  <span>
                    {currentReveal.km >= 100
                      ? (isEn ? 'Ultra-rare answer! +100 km' : 'Resposta raríssima! +100 km')
                      : (isEn ? 'Rare answer! +75 km' : 'Resposta rara! +75 km')}
                  </span>
                  {currentReveal.km >= 100 && (
                    <button
                      type="button"
                      className="lynx-banner-btn"
                      onClick={() => setLynxModalData({ category: currentQuestion.category })}
                    >
                      {isEn ? 'Card & Selfie' : 'Cartão & Selfie'}
                    </button>
                  )}
                </div>
              )}
              <div className="reveal-animal-head">
                <FaunaIcon
                  id={revAnimal?.id || 'nenhum'}
                  size={64}
                  className={`fauna-reveal-svg ${currentReveal?.matched && currentReveal.km >= 75 ? 'rare-pop' : ''}`}
                />
                <div style={{ flex: 1 }}>
                  <div className="row-between">
                    <h3 style={{ fontSize: '1.35rem' }}>
                      {currentReveal?.matched ? currentReveal.canonicalName : (isEn ? 'Time’s up!' : 'Tempo esgotado!')}
                    </h3>
                    <span
                      className="km-badge"
                      style={{
                        background: revAnimal?.color,
                        color: '#ffffff',
                      }}
                    >
                      +{currentReveal?.km || 0} km
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, color: visualTheme === 'pop' ? '#112233' : revAnimal?.color, fontSize: '0.92rem' }}>
                    {revAnimal?.name}
                    {revAnimal?.latin ? ` (${revAnimal.latin})` : ''} · {revAnimal?.rarityLabel}
                  </div>
                  <p style={{ fontSize: '0.88rem', color: visualTheme === 'pop' ? '#1c2d3d' : 'var(--ink-muted)', marginTop: '0.25rem' }}>
                    {revAnimal?.description}{' '}
                    {currentReveal?.matched && currentReveal.percent !== null && currentReveal.percent !== undefined
                      ? (isEn
                          ? `(${currentReveal.percent.toLocaleString('en-GB')}% of players gave this answer.)`
                          : `(${currentReveal.percent.toLocaleString('pt-PT')}% dos jogadores deram esta resposta.)`)
                      : currentReveal?.matched
                        ? (isEn ? `(Estimated rarity: ${revAnimal?.odds}.)` : `(Raridade estimada: ${revAnimal?.odds}.)`)
                        : ''}
                  </p>
                </div>
              </div>

              {/* 6-tier visual rarity ladder (teaches the rarity mechanic visually on Q1!) */}
              <div className="reveal-fauna-ladder" aria-label={isEn ? 'Rarity scale from 10 to 100 km' : 'Escala de raridade de 10 a 100 km'}>
                {ANIMALS.map((tier) => {
                  const earned = currentReveal?.matched && revAnimal?.id === tier.id;
                  return (
                    <div
                      key={tier.id}
                      className={`reveal-ladder-item ${earned ? 'earned' : ''}`}
                      style={earned ? { borderColor: tier.color, background: 'var(--surface)' } : undefined}
                      title={`${tier.name} · ${tier.rarityLabel} (+${tier.km} km)`}
                    >
                      <span className="reveal-ladder-emoji">
                        <FaunaIcon id={tier.id} size={22} />
                      </span>
                      <span className="reveal-ladder-km">{tier.km}</span>
                    </div>
                  );
                })}
              </div>

              {!currentReveal?.matched && currentReveal?.submittedText && (
                <div className="row-between" style={{ paddingTop: '0.35rem', borderTop: '1px solid var(--border)' }}>
                  <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                    {isEn ? 'You tried:' : 'Tentaste:'} <strong>{currentReveal.submittedText}</strong>
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={appealing}
                    onClick={() => handleAppeal(currentReveal.submittedText)}
                  >
                    <Flag size={14} />
                    {appealing ? (isEn ? 'Checking…' : 'A verificar…') : (isEn ? 'Should count!' : 'Isso devia contar')}
                  </button>
                </div>
              )}

              {appealStatus && (
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--olive)' }}>
                  {appealStatus}
                </div>
              )}

              <div className="row-between">
                <span style={{ fontSize: '0.84rem', color: visualTheme === 'pop' ? '#112233' : 'var(--ink-muted)' }}>
                  {isEn ? 'Running total:' : 'Total acumulado:'} <strong>{animatedTotalKm} km</strong>
                </span>
                <button
                  id="next-question-btn"
                  className="btn btn-primary"
                  onClick={goNextQuestion}
                >
                  {qIndex + 1 < journey.questions.length
                    ? (isEn ? 'Next question' : 'Próxima pergunta')
                    : (isEn ? 'See final score' : 'Ver resultado final')}
                  <ArrowRight size={17} />
                </button>
              </div>
            </div>
          )}
        </div>

        {lynxModalData && (
          <Suspense fallback={null}>
            <LynxCelebrationModal
              open
              journey={journey}
              category={lynxModalData.category || ''}
              playerName={profile?.nickname || user?.displayName || guestNick || ''}
              avatarId={avatarId}
              onClose={() => setLynxModalData(null)}
            />
          </Suspense>
        )}
      </div>
    );
  }

  // ========================
  // SUMMARY & ANSWER EXPLORER (with Portugal map, thresholded %, Bica, and post-game AdSense slot)
  // ========================
  const numStr = String(journey.number).padStart(3, '0');
  const searchNorm = answerSearch.trim().toLowerCase();
  const hasRealPercents =
    (revealData?.journey?.totalPlayers || 0) >= (revealData?.journey?.percentThreshold || 30);
  const scoreDist = Array.isArray(revealData?.scoreDistribution) ? revealData.scoreDistribution : [];
  const totalPool = scoreDist.length;
  const rankPos = totalPool >= 1 ? scoreDist.filter((s) => s > totalKm).length + 1 : null;
  const percentileBetter =
    totalPool >= 3
      ? Math.round(
          (scoreDist.filter((s) => s < totalKm).length / totalPool) * 100
        )
      : null;

  return (
    <div className="stack-lg">
      {isArchivePlay && (
        <div className="banner banner-blue">
          <span>
            <strong>{journey.badgeLabel || `Voltinha do Arquivo #${numStr}`}</strong> concluída!
          </span>
          <button className="btn btn-secondary btn-sm" onClick={onBackToToday}>
            Voltar à Voltinha de hoje
          </button>
        </div>
      )}

      {matchingChallenge && (
        <DuelComparisonCard
          challenge={matchingChallenge}
          myAnswers={answers}
          myTotalKm={totalKm}
          journey={journey}
        />
      )}

      {matchingBanter && (
        <BanterVerdictCard
          banter={matchingBanter}
          myTotalKm={totalKm}
          myAnswers={answers}
          journey={journey}
          myName={(profile?.nickname || user?.displayName || guestNick || '').split(' ')[0] || ''}
        />
      )}

      <div className="summary-hero-open stack-md">
        <div className="summary-hero-head">
          <h1 className="summary-km-title">
            {animatedTotalKm} km
          </h1>
          {percentileBetter !== null ? (
            <div className="summary-percentile-headline">
              {isEn ? (
                <>
                  You went further than <strong>{percentileBetter}%</strong> of {isArchivePlay ? 'players on this edition' : 'today’s players'}.
                </>
              ) : (
                <>
                  Foste mais longe que <strong>{percentileBetter}%</strong> dos jogadores {isArchivePlay ? 'nesta voltinha' : 'de hoje'}.
                </>
              )}
            </div>
          ) : null}
          {rankPos !== null ? (
            <div className="summary-rank-line">
              #{rankPos} {isEn ? 'of' : 'de'} {totalPool}
              {!isArchivePlay && midnightSec !== null ? ` · ${isEn ? 'Next in' : 'Próxima em'} ${formatCountdown(midnightSec)}` : ''}
            </div>
          ) : loadingReveal ? (
            <div className="summary-rank-line" style={{ opacity: 0.7 }}>
              {isEn ? 'Calculating your rank…' : 'A calcular a tua posição…'}
            </div>
          ) : !isArchivePlay && midnightSec !== null ? (
            <div className="summary-countdown-line">
              {isEn ? 'Next in' : 'Próxima em'} {formatCountdown(midnightSec)}
            </div>
          ) : null}
        </div>

        <ViralSharePanel
          journey={journey}
          answers={answers}
          totalKm={totalKm}
          streak={profile?.streak || 0}
          timerOff={!timerEnabled}
          user={user}
          profile={profile}
          avatarId={avatarId}
          activeChallenge={matchingChallenge}
          rank={rankPos}
          totalPlayers={totalPool}
          percentile={percentileBetter}
        />

        <PortugueseRoadScene
          km={animatedTotalKm}
          routeName={journey.route?.name || 'Voltinha'}
          landmarks={journey.route?.landmarks || []}
          stepLabel=""
          variant="play"
          avatarId={avatarId}
          onOpenGarage={onOpenGarage}
        />
      </div>

      <section className="hoje-results-flat">
        {(() => {
          const lynxHit = answers.find((a) => a?.matched && a.km >= 100);
          if (!lynxHit) return null;
          return (
            <button
              type="button"
              className="lynx-results-strip"
              onClick={() => setLynxModalData({ category: lynxHit.category })}
            >
              <FaunaIcon id="lince" size={32} />
              <div className="lynx-results-strip-text">
                <strong>{isEn ? 'You spotted the Iberian Lynx (+100 km)!' : 'Avistaste o Lince-ibérico (+100 km)!'}</strong>
                <span>{isEn ? 'Open collector card & pixel-art selfie' : 'Abrir cartão colecionador & selfie em pixel art'}</span>
              </div>
              <span className="lynx-results-strip-cta">{isEn ? 'Open →' : 'Abrir →'}</span>
            </button>
          );
        })()}
        <div className="hoje-answer-list">
          {answers.map((a, idx) => {
            const animal = a?.matched ? ANIMAL_BY_ID[a.animalId] || NO_MATCH_ANIMAL : NO_MATCH_ANIMAL;
            const isMissed = !a?.matched;
            const darkColorMap = {
              pardal: '#8CC8FF',
              ourico: '#E6BC8A',
              raposa: '#FF8A65',
              lebre: '#68D391',
              lontra: '#5CE1E6',
              lince: '#FFC22E',
            };
            const darkFg = isMissed ? '#B8B2C7' : darkColorMap[animal.id] || '#FFC22E';
            return (
              <button
                key={idx}
                type="button"
                className={`hoje-answer-row ${isMissed ? 'missed' : ''}`}
                title={`${idx + 1}. ${a.category} — ${a.prompt}`}
                onClick={() => {
                  setExplorerTab(idx);
                  const el = document.getElementById('answer-explorer-card');
                  if (el) {
                    el.open = true;
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
              >
                <FaunaIcon id={animal.id} size={32} />
                <div className="hoje-answer-text">
                  <span className="hoje-answer-main">
                    {a.matched ? a.canonicalName : (isEn ? 'No answer' : 'Sem resposta')}
                  </span>
                  <span className="hoje-answer-sub">
                    {idx + 1} · {a.category}
                  </span>
                </div>
                <span
                  className={`hoje-km-pill ${isMissed ? 'missed' : ''}`}
                  style={{
                    '--km-bg-light': isMissed ? '#f4efe4' : animal.bg,
                    '--km-fg-light': isMissed ? '#524e46' : animal.color,
                    '--km-fg-dark': darkFg,
                    '--km-bd': isMissed ? 'var(--border)' : `${animal.color}48`,
                  }}
                >
                  +{a.km} km
                </span>
              </button>
            );
          })}
        </div>

        {!user && !isArchivePlay && timerEnabled && (
          <div className="banner banner-gold stack-sm" style={{ flexDirection: 'column', alignItems: 'stretch', margin: '16px 0 0' }}>
            {guestRankSaved ? (
              <div className="row-between" style={{ gap: '0.5rem' }}>
                <span>
                  {isEn ? (
                    <>
                      On the <strong>{isSub15 ? 'Junior Ranking' : 'National Ranking'}</strong> as <strong>{guestRankSaved.nickname}</strong> ({guestRankSaved.todayKm} km)!
                    </>
                  ) : (
                    <>
                      No <strong>{isSub15 ? 'Ranking Júnior' : 'Ranking Geral'}</strong> como <strong>{guestRankSaved.nickname}</strong> ({guestRankSaved.todayKm} km)!
                    </>
                  )}
                </span>
                {onOpenRanking && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={onOpenRanking}>
                    {isEn ? 'View Rankings' : 'Ver Ranking'}
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleGuestRankSubmit} className="stack-sm">
                <div>
                  <strong>
                    {isEn
                      ? (isSub15 ? 'Join the Junior Ranking (no login)' : 'Join the National Ranking (no login)')
                      : (isSub15 ? 'Entra no Ranking Júnior (sem login)' : 'Entra no Ranking Geral (sem login)')}
                  </strong>
                </div>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <input
                    id="guest-ranking-nick-input"
                    type="text"
                    className="input"
                    maxLength={24}
                    placeholder={isEn ? 'Your nickname (e.g. Alex)' : 'A tua alcunha (ex: Maria)'}
                    value={guestNick}
                    onChange={(e) => setGuestNick(e.target.value)}
                    style={{ flex: '1 1 150px', padding: '0.45rem 0.7rem' }}
                  />
                  <button
                    id="guest-ranking-submit-btn"
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={guestRankSaving}
                  >
                    {guestRankSaving ? (isEn ? 'Joining…' : 'A entrar…') : (isEn ? 'Join' : 'Entrar')}
                  </button>
                </div>
                {guestRankError && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--terracotta)', fontWeight: 600 }}>
                    {guestRankError}
                  </div>
                )}
              </form>
            )}
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', paddingTop: '0.25rem', borderTop: '1px solid rgba(0,0,0,0.08)' }}>
              <span>Guardar série e entrar em ligas privadas?</span>
              <button
                id="save-run-signin-btn"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleSaveWithSignIn}
                disabled={savingRun}
              >
                {savingRun ? 'A guardar…' : 'Entrar com Google'}
              </button>
            </div>
          </div>
        )}

        {!user && (isArchivePlay || !timerEnabled) && (
          <div className="banner banner-gold">
            <div>
              <strong>Guarda o teu progresso e série diária!</strong>
            </div>
            <button
              id="save-run-signin-btn"
              className="btn btn-primary btn-sm"
              onClick={handleSaveWithSignIn}
              disabled={savingRun}
            >
              {savingRun ? 'A guardar…' : 'Guardar com Google'}
            </button>
          </div>
        )}

      </section>

      <div className="results-accordions-group">
        <Suspense fallback={null}>
          <DailyReminderCard appConfig={appConfig} compact />
        </Suspense>

      {revealData?.whatPortugalSaid && (
        <details className="card voltinha-accordion voltinha-accordion-card">
          <summary className="voltinha-accordion-summary">
            <span>O que Portugal disse</span>
          </summary>
          <div className="voltinha-accordion-body stack-md">
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-soft)' }}>
              {hasRealPercents
                ? `${revealData.journey.totalPlayers} viajantes · % reais ativos`
                : `Raridade pré-definida (% reais ativam a partir de ${revealData.journey.percentThreshold || 30} jogadores)`}
            </span>
          <div className="grid-3">
            <div className="stat-tile">
              <div className="stat-label">Avistamento mais raro</div>
              <div className="stat-value" style={{ fontSize: '1.15rem', marginTop: '0.2rem' }}>
                {revealData.whatPortugalSaid.rarestSighting
                  ? `${revealData.whatPortugalSaid.rarestSighting.name} (${revealData.whatPortugalSaid.rarestSighting.km} km)`
                  : 'Sê o primeiro a descobrir!'}
              </div>
              {revealData.whatPortugalSaid.rarestSighting && (
                <>
                  {revealData.whatPortugalSaid.rarestSighting.spottedBy && (
                    <div
                      style={{
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        color: 'var(--azulejo)',
                        marginTop: '0.22rem',
                      }}
                    >
                      🔍 Por {revealData.whatPortugalSaid.rarestSighting.spottedBy}
                      {revealData.whatPortugalSaid.rarestSighting.count > 1
                        ? ` (+${revealData.whatPortugalSaid.rarestSighting.count - 1})`
                        : ''}
                    </div>
                  )}
                  <div className="stat-label" style={{ marginTop: '0.2rem' }}>
                    {revealData.whatPortugalSaid.rarestSighting.prompt}
                  </div>
                </>
              )}
            </div>
            <div className="stat-tile">
              <div className="stat-label">Resposta mais popular</div>
              <div className="stat-value" style={{ fontSize: '1.15rem', marginTop: '0.2rem' }}>
                {revealData.whatPortugalSaid.mostPopular
                  ? `${revealData.whatPortugalSaid.mostPopular.name}${
                      revealData.whatPortugalSaid.mostPopular.percent !== null &&
                      revealData.whatPortugalSaid.mostPopular.percent !== undefined
                        ? ` (${revealData.whatPortugalSaid.mostPopular.percent.toLocaleString('pt-PT')}%)`
                        : ` (${revealData.whatPortugalSaid.mostPopular.count}×)`
                    }`
                  : 'Ainda a aquecer…'}
              </div>
              {revealData.whatPortugalSaid.mostPopular && (
                <div className="stat-label" style={{ marginTop: '0.2rem' }}>
                  {revealData.whatPortugalSaid.mostPopular.prompt}
                </div>
              )}
            </div>
            <div className="stat-tile">
              <div className="stat-label">Mais tentada (fora da lista)</div>
              <div className="stat-value" style={{ fontSize: '1.15rem', marginTop: '0.2rem' }}>
                {revealData.whatPortugalSaid.mostTriedInvalid
                  ? `"${revealData.whatPortugalSaid.mostTriedInvalid.text}" (${revealData.whatPortugalSaid.mostTriedInvalid.count}×)`
                  : 'Nenhuma armadilha ainda'}
              </div>
              {revealData.whatPortugalSaid.mostTriedInvalid && (
                <div className="stat-label" style={{ marginTop: '0.2rem' }}>
                  {revealData.whatPortugalSaid.mostTriedInvalid.prompt}
                </div>
              )}
            </div>
          </div>
          </div>
        </details>
      )}

      {/* Answer Explorer — Collapsed by default on Hoje; open in Archive */}
      <details
        className="card voltinha-accordion voltinha-accordion-card"
        id="answer-explorer-card"
        open={isArchivePlay || undefined}
        style={{ userSelect: 'none', WebkitUserSelect: 'none' }}
      >
        <summary className="voltinha-accordion-summary">
          <span>{isArchivePlay ? 'Respostas que contavam' : 'Estatísticas e destaques de hoje'}</span>
        </summary>
        <div className="voltinha-accordion-body stack-md">
        <div className="row-between" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ fontSize: '1.22rem' }}>
              {isArchivePlay ? 'Respostas que contavam' : 'Destaques de hoje'}
            </h2>
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', margin: 0 }}>
              {isArchivePlay
                ? 'Agrupadas por raridade (10 a 100 km). Escolhe uma pergunta ou pesquisa.'
                : 'Top 5 mais populares, a tua resposta e 2 achados raros. 🔒 Lista completa desbloqueia amanhã no Arquivo.'}
            </p>
          </div>
          {isArchivePlay && (
            <div style={{ position: 'relative', minWidth: '200px', flex: '0 1 250px' }}>
              <Search
                size={15}
                style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-soft)' }}
              />
              <input
                className="input"
                style={{ paddingLeft: '2.1rem', paddingTop: '0.42rem', paddingBottom: '0.42rem', fontSize: '0.86rem' }}
                placeholder="Pesquisar resposta…"
                value={answerSearch}
                onChange={(e) => setAnswerSearch(e.target.value)}
              />
            </div>
          )}
        </div>

        {!loadingReveal && (revealData?.questions || []).length > 0 && !(isArchivePlay && searchNorm) && (
          <div className="explorer-q-tabs" role="tablist" aria-label="Escolher pergunta">
            {(revealData.questions || []).map((q) => {
              const myAns = answers[q.index];
              const active = explorerTab === q.index;
              return (
                <button
                  key={q.index}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`explorer-q-tab ${active ? 'active' : ''}`}
                  onClick={() => setExplorerTab(q.index)}
                >
                  <span>P{q.index + 1}</span>
                  <span className="explorer-q-km">
                    {myAns?.matched ? `+${myAns.km}` : '0'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {loadingReveal ? (
          <p style={{ color: 'var(--ink-muted)' }}>A carregar destaques…</p>
        ) : (
          (revealData?.questions || [])
            .filter((q) => (isArchivePlay && searchNorm ? true : q.index === explorerTab))
            .map((q) => {
              const myAnswerName = answers[q.index]?.canonicalName;
              const hasPositivePct = q.answers.some((a) => (a.percent || 0) > 0);
              const activeSearch = isArchivePlay ? searchNorm : '';
              const playedPool = hasPositivePct
                ? q.answers.filter((a) => (a.percent || 0) > 0 || a.name === myAnswerName)
                : q.answers;

              let filtered;
              if (isArchivePlay) {
                filtered = activeSearch
                  ? q.answers.filter(
                      (a) =>
                        a.name.toLowerCase().includes(activeSearch) ||
                        (a.aliases || []).some((al) => al.toLowerCase().includes(activeSearch))
                    )
                  : playedPool;
              } else {
                // Today's live game: Top 5 most popular + user's own answer + up to 2 rare highlights (anti-cheat)
                const picked = new Map();
                const byPopularity = [...playedPool].sort(
                  (a, b) => (b.percent || 0) - (a.percent || 0) || a.km - b.km || a.name.localeCompare(b.name, 'pt')
                );
                for (const a of byPopularity.slice(0, 5)) {
                  picked.set(a.name, a);
                }
                if (myAnswerName) {
                  const mine = q.answers.find((a) => a.name === myAnswerName);
                  if (mine) picked.set(mine.name, mine);
                }
                const rareCandidates = playedPool
                  .filter((a) => !picked.has(a.name) && a.km >= 55)
                  .sort((a, b) => b.km - a.km || (a.percent || 0) - (b.percent || 0) || a.name.localeCompare(b.name, 'pt'));
                for (const r of rareCandidates.slice(0, 2)) {
                  picked.set(r.name, r);
                }
                filtered = Array.from(picked.values());
              }

              if (activeSearch && filtered.length === 0) return null;

              // Group answers cleanly by km tier (10 -> 100, including 15 km Espertinho!) so emojis & km aren't repeated on every chip
              const tiers = [10, 15, 25, 40, 55, 75, 100]
                .map((kmVal) => ({
                  km: kmVal,
                  animal: ANIMALS.find((an) => an.km === kmVal),
                  items: filtered.filter((a) => a.km === kmVal),
                }))
                .filter((t) => t.items.length > 0);

              return (
                <div key={q.index} className="explorer-question-box stack-sm">
                  <div className="row-between" style={{ gap: '0.4rem' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>
                      {q.index + 1}. {q.prompt}
                    </div>
                    <span style={{ fontSize: '0.76rem', color: 'var(--ink-soft)', whiteSpace: 'nowrap' }}>
                      {isArchivePlay
                        ? `${filtered.length} ${filtered.length === 1 ? 'resposta' : 'respostas'}`
                        : `Top ${filtered.length} destaques`}
                    </span>
                  </div>
                  {q.suggestedBy && (
                    <span className="author-credit-chip">
                      <Lightbulb size={13} />
                      Pergunta sugerida por {q.suggestedBy}
                    </span>
                  )}

                  <div className="explorer-tiers-list">
                    {tiers.map((tier) => (
                      <div key={tier.km} className="explorer-tier-row">
                        <div
                          className="explorer-tier-badge"
                          style={{
                            borderColor: tier.animal?.color || 'var(--border)',
                            color: tier.animal?.color || 'var(--ink)',
                            background: tier.animal?.bg || 'var(--bg-subtle)',
                          }}
                        >
                          <FaunaIcon id={tier.animal?.id || 'pardal'} size={18} />
                          <strong>{tier.km} km</strong>
                          <span className="explorer-tier-label">{tier.animal?.rarityLabel}</span>
                        </div>
                        <div className="explorer-word-flow">
                          {tier.items.map((a) => {
                            const isMine = a.name === myAnswerName;
                            const showPct = a.percent !== null && a.percent !== undefined && a.percent > 0;
                            return (
                              <span
                                key={a.name}
                                className={`explorer-word-chip ${isMine ? 'mine' : ''}`}
                                title={`${a.name} · ${a.km} km${showPct ? ` · ${a.percent}% dos jogadores` : ''}`}
                              >
                                {a.name}
                                {isMine ? ' ✓' : ''}
                                {showPct && (
                                  <span className="explorer-word-pct">{a.percent}%</span>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
        )}
        </div>
      </details>
      </div>

      <BicaSupportCard config={appConfig} compact />
      <PartiuBrPromoCard />
      <AdSenseSlot config={appConfig} placement="results" />

      {lynxModalData && (
        <Suspense fallback={null}>
          <LynxCelebrationModal
            open
            journey={journey}
            category={lynxModalData.category || ''}
            playerName={profile?.nickname || user?.displayName || guestNick || ''}
            avatarId={avatarId}
            onClose={() => setLynxModalData(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
