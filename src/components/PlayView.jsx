import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Compass,
  Flag,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  Users,
  Waves,
  Zap,
} from 'lucide-react';
import { ANIMALS, ANIMAL_BY_ID, NO_MATCH_ANIMAL, getAnimalImage } from '../data/animals.js';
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
import PortugalRouteMap from './PortugalRouteMap.jsx';
import AzulejoDivider from './AzulejoDivider.jsx';
import { AdSenseSlot, BicaSupportCard } from './MonetizationWidgets.jsx';
import { PopSurfHeroSvg } from './GameIcons.jsx';
import { CelebrationBurst, useAnimatedNumber } from './CelebrationBurst.jsx';
import {
  ChallengeIntroBanner,
  DuelComparisonCard,
  ViralSharePanel,
} from './ViralShareAndDuel.jsx';
import DailyReminderCard from './DailyReminderCard.jsx';
import BombFabOverlay from './BombFabOverlay.jsx';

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
      parsed.answers.length >= 7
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
    if (!Array.isArray(answers) || answers.length === 0 || answers.length >= 7) {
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
  onPlayPraias,
  onPlayNatal,
  onOpenFamilyParty,
  onOpenBomb,
  onOpenRanking,
  onRequireSignIn,
  onRunSaved,
  onBackToToday,
}) {
  const isSub15 = Boolean(journey?.isSub15 || (!isArchivePlay && gameMode === 'sub15'));
  const questionSeconds = isSub15 ? SUB15_QUESTION_SECONDS : QUESTION_SECONDS;
  const timerEnabled = profile?.timerEnabled ?? true;
  const soundEnabled = profile?.soundEnabled ?? true;
  const matchingChallenge =
    activeChallenge && activeChallenge.journeyId === journey?.id ? activeChallenge : null;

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
  const [tabHidden, setTabHidden] = useState(false);
  const [interruptedRun, setInterruptedRun] = useState(() =>
    !existingRun ? loadInProgressRun(journey?.id) : null
  );
  const [input, setInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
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
  const [savedToAccount, setSavedToAccount] = useState(Boolean(existingRun));
  const [guestNick, setGuestNick] = useState(loadGuestNickname);
  const [guestRankSaving, setGuestRankSaving] = useState(false);
  const [guestRankSaved, setGuestRankSaved] = useState(null); // { nickname, todayKm }
  const [guestRankError, setGuestRankError] = useState('');

  const inputRef = useRef(null);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVis = () => setTabHidden(Boolean(document.hidden));
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (existingRun) {
      setAnswers(existingRun.answers || []);
      setPhase('summary');
      setSavedToAccount(true);
      setInterruptedRun(null);
      clearInProgressRun(journey?.id);
    } else {
      setAnswers([]);
      setQIndex(0);
      const saved = loadInProgressRun(journey?.id);
      setInterruptedRun(saved);
      const hasChallengeForThisJourney = Boolean(
        activeChallenge && activeChallenge.journeyId === journey?.id
      );
      setPhase(isArchivePlay && !hasChallengeForThisJourney && !saved ? 'playing' : 'intro');
      setSavedToAccount(false);
    }
    setRevealData(null);
    setFeedback(null);
    setInput('');
    setSubmitting(false);
    setTimeLeft(questionSeconds);
  }, [journey?.id, existingRun?.completedAt, isArchivePlay, activeChallenge?.code]);

  useEffect(() => {
    if (!journey?.id || existingRun) return;
    if ((phase === 'playing' || phase === 'reveal_q') && answers.length > 0 && answers.length < journey.questions.length) {
      saveInProgressRun(journey.id, answers);
    }
  }, [journey?.id, phase, answers, existingRun]);

  useEffect(() => {
    if (phase !== 'playing' || !timerEnabled || tabHidden) return;
    if (timeLeft <= 0) {
      handleTimeout();
      return;
    }
    const id = setTimeout(() => setTimeLeft((t) => Math.max(0, Number((t - 0.25).toFixed(2)))), 250);
    return () => clearTimeout(id);
  }, [phase, timerEnabled, timeLeft, tabHidden]);

  useEffect(() => {
    if (phase === 'playing') {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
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
    const nextAnswers = [...answers, missRecord];
    setAnswers(nextAnswers);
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
        setAnswers((prev) => [...prev, record]);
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
        apiFetch(`/api/journeys/${journey.id}/record-guest`, {
          method: 'POST',
          body: JSON.stringify({
            sessionId: getAnonSessionId(),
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
    if (!clean) return;
    setAppealStatus('🤖 A verificar com o Juiz IA…');
    try {
      const res = await apiFetch('/api/appeals', {
        method: 'POST',
        body: JSON.stringify({
          journeyId: journey.id,
          questionIndex: qIdxOverride,
          submittedText: clean,
        }),
      });
      setAppealStatus(res.message || 'Pedido enviado para curadoria!');
      if (res.instantApproved && phase === 'playing' && qIdxOverride === qIndex) {
        submitGuess(res.answer?.name || clean);
      }
    } catch (err) {
      setAppealStatus(err.message);
    }
  }

  // ========================
  // INTRO SCREEN
  // ========================
  if (phase === 'intro') {
    const numStr = String(journey.number).padStart(3, '0');
    const heroImg =
      visualTheme === 'board'
        ? '/images/hero-isometric-board.jpg'
        : '/images/hero-pixel-coast.jpg';
    const heroAlt =
      visualTheme === 'board'
        ? 'Diorama isométrico da costa portuguesa com elétrico amarelo, farol e praia algarvia'
        : 'Praia portuguesa em pixel art com falésias douradas, guarda-sóis às riscas e carrinha vintage';

    return (
      <div className="stack-lg">
        {matchingChallenge && (
          <ChallengeIntroBanner
            challenge={matchingChallenge}
            onAccept={startJourney}
            onDismiss={onDismissChallenge}
          />
        )}

        <div className="card hero-card hero-card-clean">
          <div className="hero-art hero-art-compact">
            {visualTheme === 'pop' ? (
              <PopSurfHeroSvg />
            ) : (
              <img src={heroImg} alt={heroAlt} />
            )}
            <div className="hero-art-overlay">
              <span className="hero-kicker">
                {journey.badgeLabel ? journey.badgeLabel : `Voltinha #${numStr}`} · {journey.route?.dayLabel || 'Hoje'}
              </span>
              <h1>{journey.theme || journey.route?.name}</h1>
            </div>
          </div>

          <div className="hero-body stack-md">
            {!isArchivePlay && !matchingChallenge && onChangeGameMode && (
              <div className="mode-toggle-bar" role="tablist" aria-label="Versão do jogo">
                <button
                  type="button"
                  role="tab"
                  aria-selected={gameMode !== 'sub15'}
                  className={`mode-toggle-btn ${gameMode !== 'sub15' ? 'active' : ''}`}
                  onClick={() => onChangeGameMode('classic')}
                >
                  <SheepClassicIcon size={20} /> Clássico
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={gameMode === 'sub15'}
                  className={`mode-toggle-btn sub15 ${gameMode === 'sub15' ? 'active' : ''}`}
                  onClick={() => onChangeGameMode('sub15')}
                >
                  <SheepJovemIcon size={20} /> Jovem
                </button>
              </div>
            )}

            <div className="hero-cta-block">
              {interruptedRun ? (
                <>
                  <button
                    id="resume-journey-btn"
                    className="btn btn-terracotta btn-lg hero-play-btn"
                    onClick={resumeInterruptedJourney}
                  >
                    <Compass size={20} />
                    Continuar da Pergunta {Math.min(interruptedRun.answers.length + 1, journey.questions.length)}/{journey.questions.length} ({interruptedRun.answers.reduce((s, a) => s + (a?.km || 0), 0)} km)
                    <ArrowRight size={18} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={startJourney}
                    style={{ alignSelf: 'center' }}
                  >
                    <RotateCcw size={14} />
                    Recomeçar do início
                  </button>
                </>
              ) : (
                <button
                  id="start-journey-btn"
                  className="btn btn-terracotta btn-lg hero-play-btn"
                  onClick={startJourney}
                >
                  <Compass size={20} />
                  {matchingChallenge
                    ? 'Aceitar desafio e começar'
                    : isSub15
                      ? 'Jogar Voltinha Jovem'
                      : journey.isSpecial
                        ? `Começar ${journey.badgeLabel || 'Edição Especial'}`
                        : 'Jogar a Voltinha de hoje'}
                  <ArrowRight size={18} />
                </button>
              )}
              <span className="hero-play-meta">
                {timerEnabled ? `⏱️ ${questionSeconds}s por pergunta` : '🌿 Sem temporizador'} · {isSub15 ? 'Música, Moda, Gaming, Desporto e Portugal' : 'Grátis e sem login'}
              </span>
            </div>

            <div className="intro-goal-box" aria-label="Objetivo do jogo">
              <div className="intro-goal-title">
                {isSub15
                  ? '⚡ Voltinha Jovem: perguntas divertidas (Música, Moda, Gaming, Desporto & Portugal)!'
                  : '🎯 Objetivo: pensa fora da caixa e faz o máximo de km por Portugal!'}
              </div>
              <div className="intro-steps-grid">
                <div className="intro-step">
                  <span className="intro-step-num">1</span>
                  <div>
                    <strong>7 perguntas sobre Portugal</strong>
                    <span>Tens {questionSeconds}s para cada uma.</span>
                  </div>
                </div>
                <div className="intro-step">
                  <span className="intro-step-num">2</span>
                  <div>
                    <strong>Evita o óbvio</strong>
                    <span>Ex.: <em>Pastel de Nata</em> = 10 km · <em>Abade de Priscos</em> = 75 km!</span>
                  </div>
                </div>
                <div className="intro-step">
                  <span className="intro-step-num">3</span>
                  <div>
                    <strong>Viaja mais longe</strong>
                    <span>Soma até 700 km e compara com amigos.</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {!journey.isSpecial && (onOpenBomb || onOpenFamilyParty || onPlayNatal || onPlayPraias) && (
          <div className="intro-quick-links">
            {onOpenBomb && (
              <button
                id="open-bomb-party-btn"
                type="button"
                className="intro-quick-link-pill"
                onClick={onOpenBomb}
              >
                💣 Bomba (2–10 amigos)
              </button>
            )}
            {onOpenFamilyParty && (
              <button
                id="open-family-party-btn"
                type="button"
                className="intro-quick-link-pill"
                onClick={onOpenFamilyParty}
              >
                👥 Voltinha em Grupo (2–10)
              </button>
            )}
            {onPlayNatal && (
              <button
                id="play-natal-special-btn"
                type="button"
                className="intro-quick-link-pill"
                onClick={onPlayNatal}
              >
                ✨ Especial Natal
              </button>
            )}
            {onPlayPraias && (
              <button
                id="play-praias-special-btn"
                type="button"
                className="intro-quick-link-pill"
                onClick={onPlayPraias}
              >
                🏖️ Especial Praias
              </button>
            )}
          </div>
        )}
        {onOpenBomb && <BombFabOverlay onLaunch={onOpenBomb} soundEnabled={soundEnabled} />}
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
      <div className="stack-md">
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

        <div className="play-roadtrack-wrap">
          <RoadTrack routeId={journey.routeId} km={totalKm} visualTheme={visualTheme} avatarId={avatarId} compact />
        </div>

        {/* Sleek living minimalist Portuguese horizon strip (visible on mobile & desktop) */}
        <div className="living-horizon-strip" aria-label={`Progresso da viagem: ${totalKm} km`}>
          <div className="living-horizon-hud">
            <span className="living-horizon-km">{totalKm} km</span>
            <span className="living-horizon-meta">
              {journey.route?.name || 'Voltinha'} · P{qIndex + 1}/{journey.questions.length}
            </span>
          </div>
          <svg
            className="living-horizon-svg"
            viewBox="0 0 360 44"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {/* Gently drifting clouds */}
            <g className="horizon-clouds">
              <rect x="28" y="7" width="26" height="4" rx="2" fill="currentColor" opacity="0.12" />
              <rect x="34" y="4" width="14" height="4" rx="2" fill="currentColor" opacity="0.1" />
              <rect x="165" y="10" width="32" height="4" rx="2" fill="currentColor" opacity="0.1" />
              <rect x="280" y="6" width="22" height="4" rx="2" fill="currentColor" opacity="0.12" />
            </g>
            {/* Minimalist rolling Portuguese coastal hills */}
            <path
              d="M0 32 Q45 20 95 28 T195 25 T295 29 T360 22 L360 44 L0 44 Z"
              fill="currentColor"
              opacity="0.06"
            />
            <path
              d="M0 35 Q70 27 140 33 T270 30 T360 34 L360 44 L0 44 Z"
              fill="currentColor"
              opacity="0.09"
            />
            {/* Road base & animated dashes */}
            <line x1="0" y1="38" x2="360" y2="38" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2" />
            <line
              className="horizon-road-dashes"
              x1="0"
              y1="38"
              x2="360"
              y2="38"
              stroke="currentColor"
              strokeOpacity="0.35"
              strokeWidth="1.5"
              strokeDasharray="8 10"
            />
          </svg>
          {/* Terracotta progress trail + gliding car */}
          <div
            className="living-horizon-trail"
            style={{ width: `${Math.max(4, Math.min(96, (totalKm / 700) * 100))}%` }}
          />
          <span
            className="living-horizon-car"
            style={{ left: `${Math.max(4, Math.min(93, (totalKm / 700) * 100))}%` }}
            aria-hidden="true"
          >
            🚗
          </span>
        </div>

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
                  <span>
                    {ans.matched ? ANIMAL_BY_ID[ans.animalId]?.emoji : '⬛'} {ans.km}
                  </span>
                ) : (
                  <span>{idx + 1}</span>
                )}
              </div>
            );
          })}
        </div>

        <div className="card stack-md play-question-card">
          <div className="row-between" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
            <span className="category-tag">
              Pergunta {qIndex + 1} de {journey.questions.length} · {currentQuestion.category}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {!timerEnabled && (
                <span style={{ fontSize: '0.82rem', color: 'var(--olive)', fontWeight: 600 }}>
                  🌿 Sem temporizador
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  if (answers.length === 0 || window.confirm('Recomeçar a Voltinha desde a Pergunta 1?')) {
                    startJourney();
                  }
                }}
                title="Recomeçar desde a Pergunta 1"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.28rem',
                  background: 'transparent',
                  border: '1px solid var(--border)',
                  borderRadius: '999px',
                  padding: '0.22rem 0.55rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: 'var(--ink-muted)',
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={12} />
                Recomeçar
              </button>
            </div>
          </div>

          <h2 className="question-prompt">{currentQuestion.prompt}</h2>
          <p className="question-rule">{currentQuestion.ruleNote}</p>
          {currentQuestion.suggestedBy && (
            <span className="author-credit-chip">
              💡 Pergunta sugerida por {currentQuestion.suggestedBy}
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
                    <div className={`boreen-ring-wrap ${timerClass}`} aria-live="polite" title={`${Math.ceil(timeLeft)}s restantes`}>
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
                    placeholder="A tua resposta…"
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
                    Ir
                  </button>
                </form>
              </div>

              <div className="row-between" style={{ gap: '0.4rem' }}>
                <span style={{ fontSize: '0.79rem', color: 'var(--ink-soft)', lineHeight: 1.3 }}>
                  {qIndex === 0
                    ? '💡 Escreve 1 resposta válida — quanto menos óbvia, mais km! Errar não penaliza.'
                    : 'Respostas erradas não penalizam — tenta até acertar!'}
                </span>
                <button
                  id="skip-question-btn"
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ flexShrink: 0, padding: '0.28rem 0.55rem', fontSize: '0.78rem' }}
                  onClick={handleTimeout}
                >
                  Passar
                </button>
              </div>

              {feedback && (
                <div className={`feedback-box feedback-shake ${feedback.type === 'no_match' ? 'error' : 'info'}`}>
                  {feedback.type === 'did_you_mean' ? (
                    <div>
                      <strong>Quis dizer…?</strong>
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
                    </div>
                  ) : (
                    <div className="row-between">
                      <span>{feedback.message}</span>
                      {feedback.type === 'no_match' && lastRejectedText && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleAppeal(lastRejectedText)}
                        >
                          <Flag size={14} />
                          Isso devia contar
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
              className="reveal-card"
              style={{
                background: visualTheme === 'pop' && revAnimal?.popBg ? revAnimal.popBg : revAnimal?.bg || 'var(--bg-subtle)',
                borderColor: visualTheme === 'pop' ? '#112233' : revAnimal?.color || 'var(--border)',
              }}
            >
              <CelebrationBurst km={currentReveal?.matched ? currentReveal.km : 0} />
              <div className="reveal-animal-head">
                {getAnimalImage(revAnimal, visualTheme) ? (
                  <img src={getAnimalImage(revAnimal, visualTheme)} alt={revAnimal.name} className="fauna-reveal-img" />
                ) : (
                  <div className="reveal-emoji">{revAnimal?.emoji}</div>
                )}
                <div style={{ flex: 1 }}>
                  <div className="row-between">
                    <h3 style={{ fontSize: '1.35rem' }}>
                      {currentReveal?.matched ? currentReveal.canonicalName : 'Tempo esgotado!'}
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
                      ? `(${currentReveal.percent.toLocaleString('pt-PT')}% dos jogadores deram esta resposta.)`
                      : currentReveal?.matched
                        ? `(Raridade estimada: ${revAnimal?.odds}.)`
                        : ''}
                  </p>
                </div>
              </div>

              {/* 6-tier visual rarity ladder (teaches the rarity mechanic visually on Q1!) */}
              <div className="reveal-fauna-ladder" aria-label="Escala de raridade de 10 a 100 km">
                {ANIMALS.map((tier) => {
                  const earned = currentReveal?.matched && revAnimal?.id === tier.id;
                  return (
                    <div
                      key={tier.id}
                      className={`reveal-ladder-item ${earned ? 'earned' : ''}`}
                      style={earned ? { borderColor: tier.color, background: 'var(--surface)' } : undefined}
                      title={`${tier.name} · ${tier.rarityLabel} (+${tier.km} km)`}
                    >
                      <span className="reveal-ladder-emoji">{tier.emoji}</span>
                      <span className="reveal-ladder-km">{tier.km}</span>
                    </div>
                  );
                })}
              </div>

              {!currentReveal?.matched && currentReveal?.submittedText && (
                <div className="row-between" style={{ paddingTop: '0.35rem', borderTop: '1px solid var(--border)' }}>
                  <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                    Tentaste: <strong>{currentReveal.submittedText}</strong>
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleAppeal(currentReveal.submittedText)}
                  >
                    <Flag size={14} />
                    Isso devia contar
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
                  Total acumulado: <strong>{animatedTotalKm} km</strong>
                </span>
                <button
                  id="next-question-btn"
                  className="btn btn-primary"
                  onClick={goNextQuestion}
                >
                  {qIndex + 1 < journey.questions.length ? 'Próxima pergunta' : 'Ver resultado final'}
                  <ArrowRight size={17} />
                </button>
              </div>
            </div>
          )}
        </div>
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
  const percentileBetter =
    scoreDist.length >= 3
      ? Math.round((scoreDist.filter((s) => s < totalKm).length / scoreDist.length) * 100)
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

      <div className="card stack-md summary-hero-card">
        <div className="summary-hero-head">
          <span className="category-tag summary-hero-eyebrow">
            {journey.badgeLabel
              ? (journey.theme || journey.route?.name || journey.badgeLabel)
              : `Voltinha #${numStr} · ${journey.theme || journey.route?.name}`}
          </span>
          <h1 className="summary-km-title">
            {animatedTotalKm} km <span className="summary-km-sub">percorridos</span>
          </h1>
          <div className="summary-meta-row">
            {percentileBetter !== null && (
              <span className="summary-percentile-pill">
                🏆 Melhor do que <strong>{percentileBetter}%</strong> {isArchivePlay ? 'nesta voltinha' : 'hoje'}
              </span>
            )}
            {!isArchivePlay && midnightSec !== null && (
              <span className="summary-countdown-pill">
                <Clock size={12} />
                Próxima em <strong>{formatCountdown(midnightSec)}</strong>
              </span>
            )}
          </div>
          <div className="row summary-desktop-shortcuts" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.2rem' }}>
            {onOpenRanking && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOpenRanking}
              >
                <Trophy size={14} />
                Ranking
              </button>
            )}
            {onOpenFamilyParty && (
              <div className="family-tooltip-wrap">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onOpenFamilyParty}
                  aria-describedby="family-summary-tooltip"
                >
                  <Users size={14} />
                  Grupo
                </button>
                <div id="family-summary-tooltip" className="family-tooltip-card below align-right" role="tooltip">
                  <strong>Passa o Telemóvel (2–10 jogadores)</strong>
                  <p>
                    Joguem juntos em segredo no mesmo telemóvel e revelem as respostas e km em grupo no fim de cada ronda!
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <ViralSharePanel
          journey={journey}
          answers={answers}
          totalKm={totalKm}
          streak={profile?.streak || 0}
          timerOff={!timerEnabled}
          user={user}
          profile={profile}
          activeChallenge={matchingChallenge}
        />

        <div className="recap-grid">
          {answers.map((a, idx) => {
            const animal = a?.matched ? ANIMAL_BY_ID[a.animalId] || NO_MATCH_ANIMAL : NO_MATCH_ANIMAL;
            const sprite = getAnimalImage(animal, visualTheme);
            const isMissed = !a?.matched;
            return (
              <button
                key={idx}
                type="button"
                className={`recap-card ${isMissed ? 'missed' : ''}`}
                style={{
                  '--recap-accent': animal.color,
                  '--recap-bg': visualTheme === 'pop' && animal.popBg ? animal.popBg : animal.bg,
                }}
                title={`${idx + 1}. ${a.category} — ${a.prompt}`}
                onClick={() => {
                  setExplorerTab(idx);
                  document.getElementById('answer-explorer-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                <div className="recap-card-left">
                  {sprite ? (
                    <img src={sprite} alt={animal.name} className="recap-fauna-img" />
                  ) : (
                    <span className="recap-missed-dot" aria-hidden="true">—</span>
                  )}
                  <div className="recap-card-text">
                    <span className="recap-card-cat">
                      {idx + 1} · {a.category}
                    </span>
                    <span className="recap-card-ans">
                      {a.matched ? a.canonicalName : 'Sem resposta'}
                      {a.retroactive ? ' ✨' : ''}
                    </span>
                  </div>
                </div>
                <span className="recap-km-pill" style={{ background: animal.color }}>
                  +{a.km} km
                </span>
              </button>
            );
          })}
        </div>

        {!user && !isArchivePlay && timerEnabled && (
          <div className="banner banner-gold stack-sm" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            {guestRankSaved ? (
              <div className="row-between" style={{ gap: '0.5rem' }}>
                <span>
                  {isSub15 ? '⚡' : '🏆'} No <strong>{isSub15 ? 'Ranking Jovem' : 'Ranking Geral'}</strong> como <strong>{guestRankSaved.nickname}</strong> ({guestRankSaved.todayKm} km)!
                </span>
                {onOpenRanking && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={onOpenRanking}>
                    Ver Ranking
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleGuestRankSubmit} className="stack-sm">
                <div>
                  <strong>{isSub15 ? '⚡ Entra no Ranking Jovem (sem login)' : '🏆 Entra no Ranking Geral (sem login)'}</strong>
                </div>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <input
                    id="guest-ranking-nick-input"
                    type="text"
                    className="input"
                    maxLength={24}
                    placeholder="A tua alcunha (ex: Maria)"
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
                    {guestRankSaving ? 'A entrar…' : 'Entrar'}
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

        <div className="summary-route-grid">
          <div className="stack-md">
            <RoadTrack routeId={journey.routeId} km={totalKm} visualTheme={visualTheme} avatarId={avatarId} />
          </div>
          <PortugalRouteMap routeId={journey.routeId} km={totalKm} />
        </div>

        <DailyReminderCard appConfig={appConfig} compact />
      </div>

      {/* Post-game Bomba Voltinha CTA — keeps players playing with friends after finishing today's journey */}
      {onOpenBomb && (
        <button
          type="button"
          className="district-battle-slim-cta"
          onClick={onOpenBomb}
        >
          <span>
            💣 <strong>Queres continuar?</strong> Joga a <strong>Bomba Voltinha</strong> com amigos (2–10 telemóveis)
          </span>
          <ArrowRight size={15} style={{ flexShrink: 0 }} />
        </button>
      )}

      {/* Tasteful Support & Post-Game AdSense / Sponsor Slot */}
      <BicaSupportCard config={appConfig} compact />
      <AdSenseSlot config={appConfig} placement="results" />

      {revealData?.whatPortugalSaid && (
        <div className="card stack-md">
          <div className="row-between">
            <div className="row">
              <Sparkles size={19} color="var(--ochre)" />
              <h2 style={{ fontSize: '1.3rem' }}>O que Portugal disse</h2>
            </div>
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-soft)' }}>
              {hasRealPercents
                ? `${revealData.journey.totalPlayers} viajantes · % reais ativos`
                : `Raridade pré-definida (% reais ativam a partir de ${revealData.journey.percentThreshold || 30} jogadores)`}
            </span>
          </div>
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
      )}

      {/* Answer Explorer — Anti-cheat curated view today (Top 5 + mine + 2 rare highlights); full explorer unlocked in Archive */}
      <div className="card stack-md" id="answer-explorer-card" style={{ userSelect: 'none', WebkitUserSelect: 'none' }}>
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
                          <span>{tier.animal?.emoji}</span>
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
      {onOpenBomb && <BombFabOverlay onLaunch={onOpenBomb} soundEnabled={soundEnabled} />}
    </div>
  );
}
