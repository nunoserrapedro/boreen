import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Crown,
  MessageCircle,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { ANIMAL_BY_ID, NO_MATCH_ANIMAL, getAnimalImage } from '../data/animals.js';
import { apiFetch } from '../firebase.js';
import { playChime, playSoftReject } from '../utils/sound.js';
import { CelebrationBurst } from './CelebrationBurst.jsx';
import {
  VOLTINHA_SHARE_SLOGAN,
  buildEmojiString,
  getWhatsAppHref,
} from './ViralShareAndDuel.jsx';
import { trackEvent } from '../utils/analytics.js';
import GroupRoomView from './GroupRoomView.jsx';

const PLAYER_COLORS = [
  '#c84b31',
  '#1e5b88',
  '#2d7a47',
  '#b45309',
  '#7c3aed',
  '#be185d',
  '#0f766e',
  '#4338ca',
  '#d97706',
  '#0369a1',
];

const TIMER_OPTIONS = [
  { value: 30, label: '30 segundos' },
  { value: 60, label: '60 segundos' },
];

export default function FamilyPartyView({
  journeys = [],
  user,
  profile,
  visualTheme = 'pixel',
  soundEnabled = true,
  initialGroupCode = '',
  onConsumeGroupCode,
  onBack,
}) {
  const [groupMode, setGroupMode] = useState('remote'); // 'remote' (24h multi-device) | 'pass' (same phone)
  const [phase, setPhase] = useState('setup'); // 'setup' | 'handoff' | 'turn' | 'turn_result' | 'round_recap' | 'podium'
  const [playerNames, setPlayerNames] = useState(['Jogador 1', 'Jogador 2', 'Jogador 3']);
  const [selectedJourneyId, setSelectedJourneyId] = useState('natal-01');
  const [timerSec, setTimerSec] = useState(30);
  const [playedPackIds, setPlayedPackIds] = useState([]);

  const [journey, setJourney] = useState(null);
  const [loadingJourney, setLoadingJourney] = useState(false);
  const [setupError, setSetupError] = useState('');

  useEffect(() => {
    if (initialGroupCode) {
      setGroupMode('remote');
    }
  }, [initialGroupCode]);

  // Active game state
  const [players, setPlayers] = useState([]); // [{ id, name, color, totalKm, answers: [] }]
  const [qIndex, setQIndex] = useState(0);
  const [turnOrder, setTurnOrder] = useState([]); // indices into players for current question
  const [turnPos, setTurnPos] = useState(0); // 0 .. players.length - 1
  const [roundResults, setRoundResults] = useState([]); // [{ playerIdx, matched, canonicalName, km, animal }]

  // Per-turn state
  const [timeLeft, setTimeLeft] = useState(60);
  const [input, setInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [lastTurnResult, setLastTurnResult] = useState(null);

  const inputRef = useRef(null);

  // Build ordered pack list: Especial Natal first, then Especial Vinhos, Especial Praias, then today & archive
  const packOptions = useMemo(() => {
    const map = new Map();
    map.set('natal-01', {
      id: 'natal-01',
      title: '🎄 Especial Natal & Consoada',
      subtitle: 'Doces, Ceia, Filmes, Músicas, Presépio e Tradições',
      badge: 'Recomendado',
    });
    map.set('vinhos-01', {
      id: 'vinhos-01',
      title: '🍷 Especial Vinhos, Castas & Mesa',
      subtitle: 'Castas de vinho, DOCs, Queijos, Enchidos, Petiscos e Licores',
      badge: 'Novo',
    });
    map.set('praias-01', {
      id: 'praias-01',
      title: '🏖️ Especial Praias de Portugal',
      subtitle: 'Algarve, Surf, Costa Vicentina e Cultura Balnear',
      badge: 'Especial',
    });
    map.set('sub15-08', {
      id: 'sub15-08',
      title: '🎒 Voltinha Jovem · Música, Moda & Gaming',
      subtitle: 'Música, Sapatilhas, Videojogos, Gelados, Dinossauros e Super-Heróis',
      badge: 'Jovem',
    });
    for (const j of journeys || []) {
      if (!j?.id || map.has(j.id)) continue;
      const numStr = j.isSub15
        ? (j.badgeLabel || `Jovem #${j.number}`)
        : j.number
          ? `#${String(j.number).padStart(3, '0')}`
          : j.badgeLabel || '';
      map.set(j.id, {
        id: j.id,
        title: `${j.isSub15 ? '🎒 ' : j.isToday ? '🧭 Hoje · ' : ''}${j.theme || j.routeName || j.id}`,
        subtitle: `${numStr} · ${j.routeName || 'Portugal'}`,
        badge: j.isSub15 ? 'Jovem' : j.isToday ? 'Hoje' : 'Arquivo',
      });
    }
    return Array.from(map.values());
  }, [journeys]);

  // Timer tick during active turn
  useEffect(() => {
    if (phase !== 'turn' || timerSec <= 0) return;
    if (timeLeft <= 0) {
      finishCurrentTurn({
        matched: false,
        canonicalName: null,
        km: 0,
        animal: NO_MATCH_ANIMAL,
      });
      return;
    }
    const id = setTimeout(() => {
      setTimeLeft((t) => Math.max(0, Number((t - 0.25).toFixed(2))));
    }, 250);
    return () => clearTimeout(id);
  }, [phase, timerSec, timeLeft]);

  useEffect(() => {
    if (phase === 'turn') {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [phase, turnPos, qIndex]);

  function addPlayerSlot() {
    if (playerNames.length >= 10) return;
    setPlayerNames((prev) => [...prev, `Jogador ${prev.length + 1}`]);
  }

  function removePlayerSlot(idx) {
    if (playerNames.length <= 2) return;
    setPlayerNames((prev) => prev.filter((_, i) => i !== idx));
  }

  function updatePlayerName(idx, value) {
    setPlayerNames((prev) => prev.map((n, i) => (i === idx ? value : n)));
  }

  function buildTurnOrder(count, roundIdx) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push((roundIdx + i) % count);
    }
    return arr;
  }

  async function startGame(e) {
    e?.preventDefault?.();
    const cleaned = playerNames
      .map((n, i) => n.trim() || `Jogador ${i + 1}`)
      .slice(0, 10);
    if (cleaned.length < 2) {
      setSetupError('Adiciona pelo menos 2 jogadores.');
      return;
    }

    setSetupError('');
    setLoadingJourney(true);
    try {
      const data = await apiFetch(`/api/journeys/${encodeURIComponent(selectedJourneyId)}/play?party=1`);
      if (!data?.journey?.questions?.length) {
        throw new Error('Não foi possível carregar este tema.');
      }
      const initialPlayers = cleaned.map((name, idx) => ({
        id: idx,
        name,
        color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
        totalKm: 0,
        answers: [],
      }));
      setJourney(data.journey);
      setPlayers(initialPlayers);
      setQIndex(0);
      setTurnOrder(buildTurnOrder(initialPlayers.length, 0));
      setTurnPos(0);
      setRoundResults([]);
      setFeedback(null);
      setInput('');
      setLastTurnResult(null);
      setPlayedPackIds((prev) => (prev.includes(selectedJourneyId) ? prev : [...prev, selectedJourneyId]));
      trackEvent('family_started', { mode: 'family', label: selectedJourneyId });
      setPhase('handoff');
    } catch (err) {
      setSetupError(err.message || 'Erro ao iniciar o modo família.');
    } finally {
      setLoadingJourney(false);
    }
  }

  const currentQuestion = journey?.questions?.[qIndex] || null;
  const activePlayerIdx = turnOrder[turnPos] ?? 0;
  const activePlayer = players[activePlayerIdx] || null;

  function beginTurn() {
    setTimeLeft(timerSec > 0 ? timerSec : 0);
    setInput('');
    setFeedback(null);
    setLastTurnResult(null);
    setPhase('turn');
  }

  function finishCurrentTurn(result) {
    const pIdx = activePlayerIdx;
    // Play a neutral sound so nobody around the table can guess the km tier!
    if (result.matched) {
      playChime(25, soundEnabled);
    } else {
      playSoftReject(soundEnabled);
    }

    // Store secretly in roundResults; scores are only committed & revealed together at round_recap
    setRoundResults((prev) => [...prev, { playerIdx: pIdx, ...result }]);
    setLastTurnResult(result);
    setInput('');
    setFeedback(null);
    setPhase('turn_result');
  }

  async function submitPartyGuess(rawText) {
    const guess = (rawText ?? input).trim();
    if (!guess || submitting || phase !== 'turn' || !journey) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/journeys/${journey.id}/check`, {
        method: 'POST',
        body: JSON.stringify({ questionIndex: qIndex, answer: guess }),
      });

      if (res.status === 'matched') {
        finishCurrentTurn({
          matched: true,
          canonicalName: res.canonicalName,
          km: res.km,
          animal: res.animal,
        });
      } else if (res.status === 'did_you_mean') {
        playSoftReject(soundEnabled);
        setFeedback({ type: 'did_you_mean', suggestions: res.suggestions || [] });
      } else if (res.status === 'near_miss' || res.status === 'disambiguate') {
        playSoftReject(soundEnabled);
        setFeedback({ type: 'info', message: res.message });
      } else {
        playSoftReject(soundEnabled);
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

  function advanceAfterTurn() {
    const nextPos = turnPos + 1;
    if (nextPos < turnOrder.length) {
      setTurnPos(nextPos);
      setPhase('handoff');
    } else {
      // Group reveal! Commit all secret round results into players' totals right now
      const resultByPlayer = new Map(roundResults.map((r) => [r.playerIdx, r]));
      const bestKm = roundResults.reduce((max, r) => Math.max(max, r.km || 0), 0);
      if (bestKm > 0) playChime(bestKm, soundEnabled);

      setPlayers((prev) =>
        prev.map((p, idx) => {
          const r = resultByPlayer.get(idx);
          if (!r) return p;
          return {
            ...p,
            totalKm: p.totalKm + (r.km || 0),
            answers: [
              ...p.answers,
              {
                questionIndex: qIndex,
                matched: r.matched,
                canonicalName: r.canonicalName,
                km: r.km || 0,
                animalId: r.animal?.id || 'nenhum',
              },
            ],
          };
        })
      );
      setPhase('round_recap');
    }
  }

  function advanceAfterRound() {
    const nextQ = qIndex + 1;
    if (nextQ >= (journey?.questions?.length || 7)) {
      setPhase('podium');
    } else {
      setQIndex(nextQ);
      setTurnOrder(buildTurnOrder(players.length, nextQ));
      setTurnPos(0);
      setRoundResults([]);
      setPhase('handoff');
    }
  }

  function playAnotherRound() {
    const nextPack = packOptions.find((p) => !playedPackIds.includes(p.id));
    if (nextPack) setSelectedJourneyId(nextPack.id);
    setPhase('setup');
  }

  const standings = useMemo(
    () => [...players].sort((a, b) => b.totalKm - a.totalKm),
    [players]
  );

  // ========================
  // SETUP SCREEN & MODE SWITCHER
  // ========================
  const modeToggleBar = (
    <div className="mode-toggle-bar" role="tablist" aria-label="Modo de Voltinha em Grupo">
      <button
        type="button"
        role="tab"
        aria-selected={groupMode === 'remote'}
        className={`mode-toggle-btn ${groupMode === 'remote' ? 'active' : ''}`}
        onClick={() => setGroupMode('remote')}
      >
        📱 Cada um no seu telemóvel <span className="mode-toggle-tag">24h</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={groupMode === 'pass'}
        className={`mode-toggle-btn ${groupMode === 'pass' ? 'active' : ''}`}
        onClick={() => setGroupMode('pass')}
      >
        🤝 No mesmo telemóvel
      </button>
    </div>
  );

  if (groupMode === 'remote') {
    return (
      <div className="stack-md">
        {modeToggleBar}
        <GroupRoomView
          journeys={journeys}
          user={user}
          profile={profile}
          visualTheme={visualTheme}
          soundEnabled={soundEnabled}
          initialGroupCode={initialGroupCode}
          onConsumeGroupCode={onConsumeGroupCode}
          onBack={onBack}
        />
      </div>
    );
  }

  if (phase === 'setup') {
    return (
      <div className="stack-lg">
        {modeToggleBar}
        <div className="natal-party-header card">
          <div className="row-between" style={{ marginBottom: '0.4rem' }}>
            <span className="natal-kicker">👥 VOLTINHA EM GRUPO · NO MESMO TELEMÓVEL</span>
            {onBack && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
                <ArrowLeft size={15} />
                Voltar
              </button>
            )}
          </div>
          <h1 style={{ fontSize: '1.75rem', lineHeight: 1.15 }}>
            Voltinha em Grupo — 2 a 10 Jogadores
          </h1>
          <p style={{ color: 'var(--ink-muted)', marginTop: '0.3rem', fontSize: '0.94rem' }}>
            Todos respondem <strong>em segredo</strong> às mesmas 7 perguntas no mesmo telemóvel — pode-se repetir respostas e <strong>tudo é revelado em grupo no fim de cada ronda!</strong>
          </p>
        </div>

        <form className="card stack-md" onSubmit={startGame}>
          <div className="stack-sm">
            <div className="row-between">
              <h2 style={{ fontSize: '1.15rem' }}>1. Quem está à mesa? ({playerNames.length}/10)</h2>
              {playerNames.length < 10 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={addPlayerSlot}
                >
                  <Plus size={15} />
                  Adicionar jogador
                </button>
              )}
            </div>

            <div className="party-players-grid">
              {playerNames.map((name, idx) => (
                <div key={idx} className="party-player-input-row">
                  <span
                    className="party-color-dot"
                    style={{ background: PLAYER_COLORS[idx % PLAYER_COLORS.length] }}
                  >
                    {idx + 1}
                  </span>
                  <input
                    className="input"
                    value={name}
                    maxLength={22}
                    placeholder={`Jogador ${idx + 1}`}
                    onChange={(e) => updatePlayerName(idx, e.target.value)}
                  />
                  {playerNames.length > 2 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => removePlayerSlot(idx)}
                      aria-label={`Remover ${name}`}
                      style={{ padding: '0.4rem' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="stack-sm">
            <h2 style={{ fontSize: '1.15rem' }}>2. Escolhe o tema da ronda</h2>
            <div className="party-pack-grid">
              {packOptions.slice(0, 8).map((pack) => {
                const selected = selectedJourneyId === pack.id;
                const alreadyPlayed = playedPackIds.includes(pack.id);
                return (
                  <button
                    key={pack.id}
                    type="button"
                    className={`party-pack-card ${selected ? 'selected' : ''}`}
                    onClick={() => setSelectedJourneyId(pack.id)}
                  >
                    <div className="row-between" style={{ width: '100%' }}>
                      <strong style={{ fontSize: '0.94rem', textAlign: 'left' }}>{pack.title}</strong>
                      <span className="party-pack-badge">
                        {alreadyPlayed ? '✓ Jogado' : pack.badge}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', textAlign: 'left' }}>
                      {pack.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="stack-sm">
            <h2 style={{ fontSize: '1.15rem' }}>3. Tempo por resposta</h2>
            <div className="subtabs">
              {TIMER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`subtab ${timerSec === opt.value ? 'active' : ''}`}
                  onClick={() => setTimerSec(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {setupError && <div className="feedback-box error">{setupError}</div>}

          <button
            id="start-family-party-btn"
            type="submit"
            className="btn btn-terracotta btn-lg"
            disabled={loadingJourney}
            style={{ width: '100%' }}
          >
            <Play size={19} />
            {loadingJourney ? 'A preparar a ronda…' : `Começar Jogo (${playerNames.length} jogadores)`}
          </button>
        </form>
      </div>
    );
  }

  // ========================
  // HANDOFF SCREEN (Pass the phone!)
  // ========================
  if (phase === 'handoff' && activePlayer) {
    return (
      <div className="stack-lg">
        <div className="card party-handoff-card stack-md" style={{ textAlign: 'center' }}>
          <div className="row-between">
            <span className="category-tag">
              Pergunta {qIndex + 1} de {journey?.questions?.length || 7} · {currentQuestion?.category}
            </span>
            <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', fontWeight: 700 }}>
              Vez {turnPos + 1}/{players.length}
            </span>
          </div>

          <div
            className="party-big-avatar"
            style={{ background: activePlayer.color }}
          >
            {activePlayer.name.slice(0, 1).toUpperCase()}
          </div>

          <div>
            <div style={{ fontSize: '0.86rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--ink-muted)', fontWeight: 800 }}>
              Passa o telemóvel a
            </div>
            <h1 style={{ fontSize: '2rem', marginTop: '0.15rem' }}>{activePlayer.name}</h1>
            <div style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', marginTop: '0.25rem' }}>
              🤫 Responde em segredo — os km só são revelados quando todos terminarem!
            </div>
          </div>

          <button
            id="party-ready-btn"
            type="button"
            className="btn btn-terracotta btn-lg"
            onClick={beginTurn}
            style={{ width: '100%' }}
          >
            <Sparkles size={19} />
            Sou {activePlayer.name} — Ver pergunta!
            <ArrowRight size={18} />
          </button>
        </div>

        <div className="card stack-sm">
          <strong style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>Placar antes desta pergunta</strong>
          <div className="party-mini-scores">
            {standings.map((p, idx) => (
              <div key={p.id} className="party-mini-chip">
                <span className="party-mini-dot" style={{ background: p.color }} />
                <span>
                  {idx === 0 && p.totalKm > 0 ? '👑 ' : ''}
                  {p.name}
                </span>
                <strong>{p.totalKm} km</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ========================
  // ACTIVE TURN (with inline sticky timer!)
  // ========================
  if (phase === 'turn' && activePlayer && currentQuestion) {
    const pctTime = timerSec > 0 ? (timeLeft / timerSec) * 100 : 100;
    const timerClass = timerSec > 0 ? (timeLeft <= 10 ? 'urgent' : timeLeft <= 20 ? 'warn' : '') : '';

    return (
      <div className="card stack-md play-question-card">
        <div className="row-between">
          <span className="party-turn-badge" style={{ background: activePlayer.color }}>
            <Users size={14} />
            Vez de {activePlayer.name}
          </span>
          <span className="category-tag">
            Pergunta {qIndex + 1}/{journey.questions.length}
          </span>
        </div>

        <h2 className="question-prompt">{currentQuestion.prompt}</h2>
        <p className="question-rule">{currentQuestion.ruleNote}</p>

        <div className={`answer-dock ${timerClass}`}>
          {timerSec > 0 && (
            <div className="inline-timer-row" aria-live="polite">
              <div className="timer-bar-outer" style={{ flex: 1 }}>
                <div className={`timer-bar-inner ${timerClass}`} style={{ width: `${pctTime}%` }} />
              </div>
              <span className={`inline-timer-pill ${timerClass}`}>
                <Clock size={15} />
                {Math.ceil(timeLeft)}s
              </span>
            </div>
          )}

          <form
            className="answer-form"
            onSubmit={(e) => {
              e.preventDefault();
              submitPartyGuess(input);
            }}
          >
            <input
              ref={inputRef}
              id="party-answer-input"
              className="input answer-input"
              type="text"
              autoComplete="off"
              autoCorrect="off"
              placeholder={`${activePlayer.name}, resposta secreta…`}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={submitting}
            />
            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={submitting || !input.trim()}
            >
              Enviar
            </button>
          </form>
        </div>

        <div className="row-between">
          <span style={{ fontSize: '0.8rem', color: 'var(--ink-soft)' }}>
            🤫 Modo secreto · Respostas erradas não penalizam!
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() =>
              finishCurrentTurn({
                matched: false,
                canonicalName: null,
                km: 0,
                animal: NO_MATCH_ANIMAL,
              })
            }
          >
            Passar vez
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
                      onClick={() => submitPartyGuess(sug)}
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <span>{feedback.message}</span>
            )}
          </div>
        )}
      </div>
    );
  }

  // ========================
  // TURN RESULT (Secret lock — no spoilers before group reveal!)
  // ========================
  if (phase === 'turn_result' && activePlayer && lastTurnResult) {
    const isLastInRound = turnPos + 1 >= turnOrder.length;
    const nextPlayer = !isLastInRound ? players[turnOrder[turnPos + 1]] : null;

    return (
      <div className="card party-handoff-card stack-md" style={{ textAlign: 'center' }}>
        <div
          className="party-big-avatar"
          style={{ background: lastTurnResult.matched ? 'var(--olive)' : 'var(--ink-soft)' }}
        >
          {lastTurnResult.matched ? '🤫' : '⏱️'}
        </div>

        <div>
          <span className="category-tag">
            Pergunta {qIndex + 1} de {journey?.questions?.length || 7} · {turnPos + 1}/{players.length}
          </span>
          <h2 style={{ fontSize: '1.5rem', marginTop: '0.35rem' }}>
            {lastTurnResult.matched
              ? `${activePlayer.name}, resposta guardada em segredo!`
              : `${activePlayer.name}, vez registada!`}
          </h2>
          <p style={{ fontSize: '0.9rem', color: 'var(--ink-muted)', marginTop: '0.25rem' }}>
            {isLastInRound
              ? 'Já responderam todos! Juntem-se à volta do ecrã para revelar as respostas e os km.'
              : 'Os km e a resposta ficam secretos até todos responderem.'}
          </p>
        </div>

        <button
          id="party-next-turn-btn"
          type="button"
          className="btn btn-terracotta btn-lg"
          onClick={advanceAfterTurn}
          style={{ width: '100%' }}
        >
          {isLastInRound
            ? '🎉 Revelar respostas e km de todos!'
            : `Passar telemóvel a ${nextPlayer?.name}`}
          <ArrowRight size={17} />
        </button>
      </div>
    );
  }

  // ========================
  // ROUND RECAP (Group Reveal!)
  // ========================
  if (phase === 'round_recap') {
    const sortedRound = [...roundResults].sort((a, b) => (b.km || 0) - (a.km || 0));
    const isFinalRound = qIndex + 1 >= (journey?.questions?.length || 7);
    const bestRoundKm = sortedRound[0]?.km || 0;
    const answerCounts = {};
    for (const r of roundResults) {
      if (r.matched && r.canonicalName) {
        const k = r.canonicalName.toLowerCase();
        answerCounts[k] = (answerCounts[k] || 0) + 1;
      }
    }

    return (
      <div className="card stack-md" style={{ position: 'relative', overflow: 'hidden' }}>
        <CelebrationBurst km={bestRoundKm} />
        <div>
          <span className="category-tag">
            🎉 Revelação em Grupo · Pergunta {qIndex + 1} de {journey?.questions?.length || 7}
          </span>
          <h2 style={{ fontSize: '1.35rem', marginTop: '0.25rem' }}>{currentQuestion?.prompt}</h2>
        </div>

        <div className="stack-sm">
          {sortedRound.map((r, idx) => {
            const p = players[r.playerIdx];
            const animal = r.animal || NO_MATCH_ANIMAL;
            const isSharedAnswer =
              r.matched && r.canonicalName && (answerCounts[r.canonicalName.toLowerCase()] || 0) > 1;
            return (
              <div
                key={idx}
                className="party-recap-row"
                style={{ borderLeft: `5px solid ${p?.color || 'var(--azulejo)'}` }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <strong>{p?.name}</strong>
                    {isSharedAnswer && (
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '0.08rem 0.42rem',
                          borderRadius: '999px',
                          background: 'var(--ochre-soft)',
                          color: 'var(--ink)',
                        }}
                      >
                        🤝 Igual!
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                    {r.matched ? `${animal.emoji} ${r.canonicalName} (${animal.name})` : '⬛ Sem resposta'}
                  </div>
                </div>
                <span className="km-badge" style={{ background: animal.color, color: '#fff' }}>
                  +{r.km || 0} km
                </span>
              </div>
            );
          })}
        </div>

        <div className="stack-sm" style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--border)' }}>
          <strong style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>Classificação geral da mesa</strong>
          <div className="party-mini-scores">
            {standings.map((p, idx) => (
              <div key={p.id} className="party-mini-chip">
                <span>{idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`}</span>
                <span>{p.name}</span>
                <strong>{p.totalKm} km</strong>
              </div>
            ))}
          </div>
        </div>

        <button
          id="party-next-round-btn"
          type="button"
          className="btn btn-terracotta btn-lg"
          onClick={advanceAfterRound}
          style={{ width: '100%' }}
        >
          {isFinalRound ? 'Ver Pódio Final do Grupo 🏆' : `Próxima pergunta (${qIndex + 2}/${journey.questions.length})`}
          <ArrowRight size={18} />
        </button>
      </div>
    );
  }

  // ========================
  // FINAL PODIUM
  // ========================
  const winner = standings[0];
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://voltinha.pt';
  const shareLines = standings
    .map((p, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`;
      const hits = p.answers.filter((a) => a?.matched).length;
      return `${medal} ${p.name}: ${p.totalKm} km (${hits}/${p.answers.length || 7})`;
    })
    .join('\n');
  const shareUrl =
    typeof window !== 'undefined' && window.location.hostname.includes('voltinha.pt')
      ? 'https://voltinha.pt'
      : origin;
  const familyShareText = `🇵🇹 Voltinha em Grupo · ${journey?.theme || 'Voltinha'}\n${VOLTINHA_SHARE_SLOGAN}\n${shareLines}\n${shareUrl}`;

  return (
    <div className="stack-lg">
      <div className="card stack-md" style={{ position: 'relative', overflow: 'hidden', textAlign: 'center' }}>
        <CelebrationBurst km={100} />
        <span className="natal-kicker" style={{ margin: '0 auto' }}>
          🏆 PÓDIO DO GRUPO · {journey?.theme || 'VOLTINHA'}
        </span>
        <h1 style={{ fontSize: '2rem', lineHeight: 1.15 }}>
          <Crown size={28} color="var(--ochre)" style={{ verticalAlign: '-4px', marginRight: '0.4rem' }} />
          {winner?.name} venceu com {winner?.totalKm} km!
        </h1>

        <div className="stack-sm" style={{ textAlign: 'left' }}>
          {standings.map((p, idx) => {
            const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
            const hits = p.answers.filter((a) => a?.matched).length;
            return (
              <div
                key={p.id}
                className={`party-podium-row ${idx === 0 ? 'winner' : ''}`}
                style={{ borderLeft: `6px solid ${p.color}` }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                  <span style={{ fontSize: '1.35rem', fontWeight: 800, minWidth: '30px' }}>{medal}</span>
                  <div>
                    <strong style={{ fontSize: '1.05rem' }}>{p.name}</strong>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', marginTop: '0.1rem' }}>
                      {hits}/{p.answers.length || 7} respostas certas
                    </div>
                  </div>
                </div>
                <span className="km-badge" style={{ background: p.color, color: '#fff', fontSize: '1rem' }}>
                  {p.totalKm} km
                </span>
              </div>
            );
          })}
        </div>

        <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.5rem' }}>
          <button
            type="button"
            className="btn btn-terracotta btn-lg"
            onClick={playAnotherRound}
          >
            <RotateCcw size={18} />
            Jogar outra ronda (novo tema)
          </button>
          <a
            className="btn btn-whatsapp btn-lg"
            href={getWhatsAppHref(familyShareText)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle size={18} />
            Partilhar no WhatsApp
          </a>
          {onBack && (
            <button type="button" className="btn btn-secondary" onClick={onBack}>
              <ArrowLeft size={16} />
              Voltar ao início
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
