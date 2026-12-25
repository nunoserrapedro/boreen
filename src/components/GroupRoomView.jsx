import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Crown,
  Lock,
  MessageCircle,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiFetch } from '../firebase.js';
import { SheepClassicIcon, SheepJovemIcon } from './ModeIcons.jsx';
import { ANIMAL_BY_ID, NO_MATCH_ANIMAL } from '../data/animals.js';
import {
  getPersistentGuestId,
  loadGuestNickname,
  saveGuestNickname,
} from '../utils/guestStorage.js';
import { VOLTINHA_SHARE_SLOGAN, getWhatsAppHref } from './ViralShareAndDuel.jsx';
import { CelebrationBurst } from './CelebrationBurst.jsx';
import { playChime, playSoftReject } from '../utils/sound.js';
import { trackEvent } from '../utils/analytics.js';

function getGroupInviteUrl(code) {
  const origin =
    typeof window !== 'undefined' && window.location.hostname.includes('voltinha.pt')
      ? 'https://voltinha.pt'
      : typeof window !== 'undefined'
        ? window.location.origin
        : 'https://voltinha.pt';
  return `${origin}/?grupo=${code}`;
}

export default function GroupRoomView({
  journeys = [],
  user,
  profile,
  soundEnabled = true,
  initialGroupCode = '',
  onConsumeGroupCode,
  onBack,
}) {
  const defaultNick =
    profile?.nickname ||
    user?.displayName?.split(' ')[0] ||
    loadGuestNickname() ||
    '';

  const [nickname, setNickname] = useState(defaultNick);
  const [joinCode, setJoinCode] = useState(initialGroupCode || '');
  const [groupDivision, setGroupDivision] = useState('classic'); // 'classic' | 'sub15'
  const [selectedJourneyId, setSelectedJourneyId] = useState('natal-01');
  const [nextRoundDivision, setNextRoundDivision] = useState('classic');
  const [nextRoundJourneyId, setNextRoundJourneyId] = useState('vinhos-01');
  const [resetScoresNextRound, setResetScoresNextRound] = useState(false);
  const [timerSec, setTimerSec] = useState(30);
  const [showAllPacks, setShowAllPacks] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  // Live synchronized room state from /api/group-live/*
  const [liveState, setLiveState] = useState(null); // { serverNowMs, room, isHost, joined, myAnswer, currentQuestion, players }
  const [clockOffsetMs, setClockOffsetMs] = useState(0); // serverNowMs - Date.now()
  const [secondsLeft, setSecondsLeft] = useState(30);

  // Active question input
  const [input, setInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type, text, suggestions }

  const inputRef = useRef(null);
  const lastQKeyRef = useRef('');

  const { classicPacks, sub15Packs } = useMemo(() => {
    const classicMap = new Map();
    const sub15Map = new Map();

    classicMap.set('natal-01', {
      id: 'natal-01',
      title: '🎄 Especial Natal & Consoada',
      subtitle: 'Doces, Ceia, Filmes, Músicas, Presépio e Tradições',
      badge: 'Recomendado',
    });
    classicMap.set('vinhos-01', {
      id: 'vinhos-01',
      title: '🍷 Especial Vinhos, Castas & Mesa',
      subtitle: 'Castas, DOCs, Queijos, Enchidos, Petiscos e Doces',
      badge: 'Especial',
    });
    classicMap.set('praias-01', {
      id: 'praias-01',
      title: '🏖️ Especial Praias de Portugal',
      subtitle: 'Algarve, Surf, Costa Vicentina e Cultura Balnear',
      badge: 'Especial',
    });
    classicMap.set('today', {
      id: 'today',
      title: '🧭 Voltinha de Hoje',
      subtitle: 'As 7 perguntas do dia em Portugal',
      badge: 'Hoje',
    });

    sub15Map.set('sub15-08', {
      id: 'sub15-08',
      title: '⚡ Música, Moda & Gaming',
      subtitle: 'Música, Sapatilhas, Videojogos, Gelados e Super-Heróis',
      badge: 'Favorito',
    });

    for (const j of journeys || []) {
      if (!j?.id) continue;
      if (j.isSub15) {
        if (sub15Map.has(j.id)) continue;
        sub15Map.set(j.id, {
          id: j.id,
          title: `⚡ ${j.theme || j.badgeLabel || `Voltinha Jovem #${j.number}`}`,
          subtitle: `${(j.badgeLabel || `Jovem #${j.number}`).replace('🎒 ', '⚡ ')} · ${j.routeName || 'Jovem'}`,
          badge: 'Jovem',
        });
      } else {
        if (classicMap.has(j.id)) continue;
        const numStr = j.number ? `#${String(j.number).padStart(3, '0')}` : j.badgeLabel || '';
        classicMap.set(j.id, {
          id: j.id,
          title: j.theme || j.routeName || j.id,
          subtitle: `${numStr} · ${j.routeName || 'Portugal'}`,
          badge: 'Arquivo',
        });
      }
    }
    return {
      classicPacks: Array.from(classicMap.values()),
      sub15Packs: Array.from(sub15Map.values()),
    };
  }, [journeys]);

  const packOptions = groupDivision === 'sub15' ? sub15Packs : classicPacks;
  const nextRoundPackOptions = nextRoundDivision === 'sub15' ? sub15Packs : classicPacks;

  useEffect(() => {
    if (!nickname && defaultNick) setNickname(defaultNick);
  }, [defaultNick]);

  useEffect(() => {
    if (initialGroupCode) {
      setJoinCode(initialGroupCode.toUpperCase());
      onConsumeGroupCode?.();
    }
  }, [initialGroupCode]);

  function applyLivePayload(res) {
    if (!res?.room) return;
    if (res.serverNowMs) {
      setClockOffsetMs(res.serverNowMs - Date.now());
    }
    setLiveState(res);
  }

  // Poll live room every 1.5s while connected
  const activeCode = liveState?.room?.code || '';
  useEffect(() => {
    if (!activeCode) return;
    let cancelled = false;
    const guestId = getPersistentGuestId();
    const poll = async () => {
      try {
        const res = await apiFetch(
          `/api/group-live/${encodeURIComponent(activeCode)}?guestId=${encodeURIComponent(guestId)}`
        );
        if (!cancelled && res?.room) {
          applyLivePayload(res);
        }
      } catch {
        // ignore transient network glitches
      }
    };
    const iv = setInterval(poll, 1500);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
  }, [activeCode]);

  // Synchronized countdown timer (250ms tick against server questionEndsAtMs)
  const roomStatus = liveState?.room?.status || '';
  const questionEndsAtMs = liveState?.room?.questionEndsAtMs || 0;
  const currentQKey = liveState?.room
    ? `${liveState.room.roundNumber}_${liveState.room.qIndex}`
    : '';

  useEffect(() => {
    if (currentQKey && currentQKey !== lastQKeyRef.current) {
      lastQKeyRef.current = currentQKey;
      setInput('');
      setFeedback(null);
      if (roomStatus === 'question') {
        setTimeout(() => inputRef.current?.focus(), 80);
      }
    }
  }, [currentQKey, roomStatus]);

  useEffect(() => {
    if (roomStatus !== 'question' || !questionEndsAtMs) return;
    const tick = () => {
      const approxServerNow = Date.now() + clockOffsetMs;
      const rem = Math.max(0, Math.ceil((questionEndsAtMs - approxServerNow) / 1000));
      setSecondsLeft(rem);
    };
    tick();
    const iv = setInterval(tick, 250);
    return () => clearInterval(iv);
  }, [roomStatus, questionEndsAtMs, clockOffsetMs]);

  // Pick a fresh unplayed theme automatically when podium appears
  useEffect(() => {
    if (roomStatus === 'podium' && liveState?.room) {
      const played = liveState.room.playedJourneyIds || [];
      const next = packOptions.find((p) => !played.includes(p.id) && p.id !== 'today');
      if (next) setNextRoundJourneyId(next.id);
    }
  }, [roomStatus, liveState?.room?.roundNumber]);

  async function handleCreateRoom(e) {
    e.preventDefault();
    const cleanNick = nickname.trim();
    if (cleanNick.length < 2) {
      setError('Escreve a tua alcunha (mínimo 2 letras).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      saveGuestNickname(cleanNick);
      const res = await apiFetch('/api/group-live', {
        method: 'POST',
        body: JSON.stringify({
          journeyId: selectedJourneyId,
          timerSec,
          nickname: cleanNick,
          guestId: getPersistentGuestId(),
        }),
      });
      trackEvent('group_room_created', { mode: 'group_room', label: res.room?.code });
      applyLivePayload(res);
    } catch (err) {
      setError(err.message || 'Erro ao criar mesa ao vivo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinRoom(e) {
    e.preventDefault();
    const cleanCode = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const cleanNick = nickname.trim();
    if (cleanCode.length < 4) {
      setError('Escreve o código de 6 letras da mesa.');
      return;
    }
    if (cleanNick.length < 2) {
      setError('Escreve a tua alcunha (mínimo 2 letras).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      saveGuestNickname(cleanNick);
      const res = await apiFetch(`/api/group-live/${encodeURIComponent(cleanCode)}/join`, {
        method: 'POST',
        body: JSON.stringify({
          nickname: cleanNick,
          guestId: getPersistentGuestId(),
        }),
      });
      trackEvent('group_room_joined', { mode: 'group_room', label: cleanCode });
      applyLivePayload(res);
    } catch (err) {
      setError(err.message || 'Não foi possível entrar nesta mesa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleHostAction(endpoint, body = {}) {
    if (!activeCode) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch(`/api/group-live/${encodeURIComponent(activeCode)}/${endpoint}`, {
        method: 'POST',
        body: JSON.stringify({
          ...body,
          guestId: getPersistentGuestId(),
        }),
      });
      applyLivePayload(res);
    } catch (err) {
      setError(err.message || 'Erro ao avançar o jogo.');
    } finally {
      setBusy(false);
    }
  }

  async function submitAnswer(rawText, isPass = false) {
    if (!activeCode || checking) return;
    const text = String(rawText ?? input).trim();
    if (!isPass && !text) return;
    setChecking(true);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/group-live/${encodeURIComponent(activeCode)}/answer`, {
        method: 'POST',
        body: JSON.stringify({
          answer: text,
          pass: isPass,
          guestId: getPersistentGuestId(),
        }),
      });
      if (res.checkStatus === 'locked' || res.checkStatus === 'already_revealed') {
        if (!isPass) playChime(40, soundEnabled);
        else playSoftReject(soundEnabled);
        applyLivePayload(res);
        setInput('');
      } else {
        playSoftReject(soundEnabled);
        setFeedback({
          type: res.checkStatus === 'near_miss' || res.checkStatus === 'did_you_mean' ? 'warn' : 'error',
          text: res.message || 'Não está na lista — tenta outra resposta!',
          suggestions: res.suggestions || [],
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Erro ao enviar resposta.' });
    } finally {
      setChecking(false);
    }
  }

  function copyInvite(code) {
    const link = getGroupInviteUrl(code);
    navigator.clipboard?.writeText(link).then(() => {
      trackEvent('copy_share', { mode: 'group_room', label: code });
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    });
  }

  // =========================================================================
  // SCREEN 1: ENTRY (CREATE OR JOIN LIVE TABLE)
  // =========================================================================
  if (!liveState?.room) {
    const visiblePacks = showAllPacks ? packOptions : packOptions.slice(0, 4);
    const hiddenPackCount = Math.max(0, packOptions.length - visiblePacks.length);

    return (
      <div className="stack-md">
        <div className="card stack-sm">
          <div className="row-between">
            <span className="category-tag">👥 JOGO AO VIVO · À VOLTA DA MESA</span>
            {onBack && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
                <ArrowLeft size={14} />
                Voltar
              </button>
            )}
          </div>
          <h1 style={{ fontSize: '1.5rem' }}>
            Voltinha em Grupo — Ao Vivo
          </h1>
          <p style={{ fontSize: '0.9rem', color: 'var(--ink-muted)' }}>
            Todos jogam <strong>ao mesmo tempo, cada um no seu telemóvel</strong>. A mesma pergunta e o mesmo relógio aparecem em sincronia, e no fim de cada ronda revelam-se as respostas de toda a mesa!
          </p>

          <div className="intro-goal-box" style={{ marginTop: '0.2rem' }}>
            <div className="intro-steps-grid">
              <div className="intro-step">
                <span className="intro-step-num">1</span>
                <div>
                  <strong>Cria uma mesa</strong>
                  <span>Gera um código de 6 letras sem precisar de login.</span>
                </div>
              </div>
              <div className="intro-step">
                <span className="intro-step-num">2</span>
                <div>
                  <strong>Todos entram no telemóvel</strong>
                  <span>Com o código ou link no WhatsApp.</span>
                </div>
              </div>
              <div className="intro-step">
                <span className="intro-step-num">3</span>
                <div>
                  <strong>Mesma pergunta ao vivo</strong>
                  <span>Respondem em segredo e revelam tudo juntos!</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {error && <div className="feedback-box error">{error}</div>}

        <div className="grid-2">
          {/* JOIN CARD (shown first if arriving via ?grupo=CODE, otherwise side-by-side) */}
          <form
            className="card stack-sm"
            onSubmit={handleJoinRoom}
            style={{ order: joinCode ? -1 : 1 }}
          >
            <h2 style={{ fontSize: '1.18rem' }}>🔑 Entrar numa Mesa</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              Alguém à mesa já criou o jogo? Escreve o código de 6 letras e a tua alcunha.
            </p>
            <input
              className="input"
              placeholder="Código da mesa (ex: TEJO42)"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              maxLength={8}
              required
              style={{
                letterSpacing: joinCode ? '0.14em' : 'normal',
                fontWeight: joinCode ? 800 : 500,
                textTransform: joinCode ? 'uppercase' : 'none',
              }}
            />
            <input
              className="input"
              placeholder="A tua alcunha (ex: Maria)"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={10}
              required
            />
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Play size={16} />
              {busy ? 'A entrar na mesa…' : 'Entrar na Mesa'}
            </button>
          </form>

          {/* CREATE CARD */}
          <form className="card stack-sm" onSubmit={handleCreateRoom}>
            <h2 style={{ fontSize: '1.18rem' }}>🚀 Criar Nova Mesa</h2>

            <input
              className="input"
              placeholder="A tua alcunha (ex: Nuno)"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={10}
              required
            />

            <div className="stack-sm">
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                1. Versão & Tema da 1.ª ronda (7 perguntas)
              </span>
              <div className="mode-toggle-bar" role="tablist" aria-label="Versão do jogo em grupo">
                <button
                  type="button"
                  role="tab"
                  aria-selected={groupDivision === 'classic'}
                  className={`mode-toggle-btn ${groupDivision === 'classic' ? 'active' : ''}`}
                  onClick={() => {
                    setGroupDivision('classic');
                    setShowAllPacks(false);
                    if (classicPacks[0]) setSelectedJourneyId(classicPacks[0].id);
                  }}
                >
                  <SheepClassicIcon size={20} /> Clássico
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={groupDivision === 'sub15'}
                  className={`mode-toggle-btn sub15 ${groupDivision === 'sub15' ? 'active' : ''}`}
                  onClick={() => {
                    setGroupDivision('sub15');
                    setShowAllPacks(false);
                    if (sub15Packs[0]) setSelectedJourneyId(sub15Packs[0].id);
                  }}
                >
                  <SheepJovemIcon size={20} /> Jovem
                </button>
              </div>
              <div className="group-pack-list" style={{ maxHeight: showAllPacks ? '250px' : 'none' }}>
                {visiblePacks.map((pk) => (
                  <button
                    key={pk.id}
                    type="button"
                    className={`group-pack-row ${selectedJourneyId === pk.id ? 'selected' : ''}`}
                    onClick={() => setSelectedJourneyId(pk.id)}
                  >
                    <div style={{ minWidth: 0, textAlign: 'left' }}>
                      <strong style={{ fontSize: '0.88rem', display: 'block' }}>{pk.title}</strong>
                      <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>{pk.subtitle}</span>
                    </div>
                    <span className="party-pack-badge">{pk.badge}</span>
                  </button>
                ))}
              </div>
              {packOptions.length > 4 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowAllPacks((v) => !v)}
                  style={{ alignSelf: 'flex-start' }}
                >
                  {showAllPacks ? 'Mostrar menos temas' : `Ver outros temas (+${hiddenPackCount})`}
                </button>
              )}
            </div>

            <div className="stack-sm">
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                2. Tempo por pergunta (para todos)
              </span>
              <div className="subtabs">
                {[30, 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className={`subtab ${timerSec === sec ? 'active' : ''}`}
                    onClick={() => setTimerSec(sec)}
                  >
                    ⏱️ {sec} segundos
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" className="btn btn-terracotta" disabled={busy}>
              <Sparkles size={16} />
              {busy ? 'A criar mesa…' : 'Criar Mesa & Gerar Código'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const { room, isHost, myAnswer, currentQuestion, players = [] } = liveState;
  const inviteUrl = getGroupInviteUrl(room.code);
  const inviteWhatsAppText = `👥 Entra na nossa Voltinha em Grupo AO VIVO!\nTema: ${room.journeyTheme} (7 perguntas · ${room.timerSec}s)\nCódigo: ${room.code}\n👉 Entra aqui no teu telemóvel: ${inviteUrl}`;

  // =========================================================================
  // SCREEN 2: WAITING LOBBY (SYNCHRONIZED LIVE PLAYER LIST)
  // =========================================================================
  if (room.status === 'lobby') {
    return (
      <div className="card stack-md">
        <div className="row-between">
          <span className="category-tag">👥 MESA AO VIVO · À ESPERA DE JOGADORES</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setLiveState(null)}
          >
            <ArrowLeft size={14} />
            Sair
          </button>
        </div>

        <div className="group-code-hero">
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
            Código da Mesa
          </span>
          <div className="group-code-big">{room.code}</div>
          <div style={{ fontSize: '0.92rem', fontWeight: 700 }}>{room.journeyTheme}</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
            ⏱️ {room.timerSec}s por pergunta · Anfitrião: <strong>{room.hostName}</strong>
          </div>
        </div>

        <div className="viral-share-layout">
          <a
            className="btn btn-whatsapp viral-whatsapp-primary"
            href={getWhatsAppHref(inviteWhatsAppText)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent('whatsapp_share', { mode: 'group_room', label: room.code })}
          >
            <MessageCircle size={17} />
            Mandar Código no WhatsApp
          </a>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => copyInvite(room.code)}
            style={{ width: '100%' }}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Link copiado!' : 'Copiar link da mesa'}
          </button>
        </div>

        <div className="card-subtle stack-sm">
          <div className="row-between">
            <strong style={{ fontSize: '0.92rem' }}>
              <Users size={15} style={{ verticalAlign: '-2px', marginRight: '0.35rem' }} />
              Jogadores à mesa ({players.length})
            </strong>
            <span style={{ fontSize: '0.76rem', color: 'var(--olive)', fontWeight: 700 }}>
              ● Ao vivo
            </span>
          </div>
          <div className="party-mini-scores">
            {players.map((p) => (
              <span key={p.actorId} className="party-mini-chip">
                <span>{p.isHost ? '👑 ' : ''}{p.nickname}</span>
              </span>
            ))}
          </div>
        </div>

        {error && <div className="feedback-box error">{error}</div>}

        {isHost ? (
          <button
            type="button"
            className="btn btn-terracotta btn-lg"
            disabled={busy}
            onClick={() => handleHostAction('start')}
            style={{ width: '100%' }}
          >
            <Play size={18} />
            {busy ? 'A arrancar…' : `Começar Jogo para Todos (${players.length} ${players.length === 1 ? 'jogador' : 'jogadores'})`}
          </button>
        ) : (
          <div className="banner banner-blue" style={{ justifyContent: 'center', textAlign: 'center' }}>
            <span>
              ⏳ Estás na mesa! A aguardar que <strong>{room.hostName}</strong> carregue em Começar…
            </span>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SCREEN 3: LIVE SYNCHRONIZED QUESTION (SAME QUESTION & TIMER FOR EVERYONE)
  // =========================================================================
  if (room.status === 'question' && currentQuestion) {
    const maxSec = room.timerSec || 30;
    const pctTime = (secondsLeft / maxSec) * 100;
    const timerClass = secondsLeft <= 8 ? 'urgent' : secondsLeft <= 15 ? 'warn' : '';

    return (
      <div className="card stack-md">
        <div className="row-between">
          <span className="category-tag">
            Ronda {room.roundNumber} · Pergunta {room.qIndex + 1} de {room.totalQuestions}
          </span>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--azulejo)' }}>
            ✓ {room.readyCount}/{room.playerCount} prontos
          </span>
        </div>

        <div className="stack-sm">
          <span className="category-tag" style={{ width: 'fit-content' }}>
            {currentQuestion.category}
          </span>
          <h2 style={{ fontSize: '1.38rem', lineHeight: 1.22 }}>{currentQuestion.prompt}</h2>
          {currentQuestion.ruleNote && (
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{currentQuestion.ruleNote}</p>
          )}
        </div>

        {myAnswer ? (
          <div className="card-subtle stack-sm" style={{ textAlign: 'center', padding: '1.1rem' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', fontWeight: 800, fontSize: '1.02rem', color: 'var(--olive)' }}>
              <Lock size={17} />
              {myAnswer.passed ? 'Passaste esta pergunta' : 'Resposta trancada em segredo!'}
            </div>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
              A aguardar os restantes jogadores ({room.readyCount}/{room.playerCount}) · ⏱️ {secondsLeft}s
            </p>
            <div className="party-mini-scores" style={{ justifyContent: 'center', marginTop: '0.25rem' }}>
              {players.map((p) => (
                <span key={p.actorId} className="party-mini-chip">
                  <span>{p.locked ? '✅ ' : '⏳ '}{p.nickname}</span>
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="stack-sm">
            <div className={`answer-dock boreen-input-dock ${timerClass}`}>
              <form
                className="boreen-dock-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  submitAnswer(input, false);
                }}
              >
                <div className={`boreen-ring-wrap ${timerClass}`} aria-live="polite">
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
                  <span className={`boreen-ring-num ${timerClass}`}>{secondsLeft}</span>
                </div>
                <input
                  ref={inputRef}
                  className="input answer-input"
                  placeholder="Escreve a tua resposta…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck="false"
                  disabled={checking}
                />
                <button
                  type="submit"
                  className="btn btn-primary boreen-dock-go"
                  disabled={checking || !input.trim()}
                >
                  {checking ? '…' : 'Ir'}
                </button>
              </form>
            </div>

            {feedback && (
              <div className={`feedback-box ${feedback.type} stack-sm`}>
                <div>{feedback.text}</div>
                {Array.isArray(feedback.suggestions) && feedback.suggestions.length > 0 && (
                  <div className="row" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
                    {feedback.suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => submitAnswer(s, false)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="row-between">
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                Mesa <strong>{room.code}</strong>
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={checking}
                onClick={() => submitAnswer('', true)}
              >
                <SkipForward size={14} />
                Passar
              </button>
            </div>
          </div>
        )}

        {isHost && (
          <div className="row" style={{ justifyContent: 'flex-end', borderTop: '1px solid var(--border)', paddingTop: '0.6rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => handleHostAction('reveal')}
            >
              Revelar respostas agora
            </button>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SCREEN 4: GROUP REVEAL AFTER EACH QUESTION
  // =========================================================================
  if (room.status === 'reveal' && currentQuestion) {
    const byRoundScore = [...players].sort(
      (a, b) => (b.currentAnswer?.km || 0) - (a.currentAnswer?.km || 0)
    );
    const isLastQ = room.qIndex + 1 >= room.totalQuestions;

    return (
      <div className="card stack-md" style={{ position: 'relative' }}>
        {myAnswer?.matched && <CelebrationBurst km={myAnswer.km} />}
        <div className="row-between">
          <span className="category-tag">
            🎉 REVELAÇÃO · PERGUNTA {room.qIndex + 1}/{room.totalQuestions}
          </span>
          <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', fontWeight: 700 }}>
            Mesa {room.code}
          </span>
        </div>

        <h2 style={{ fontSize: '1.2rem' }}>{currentQuestion.prompt}</h2>

        <div className="stack-sm">
          {byRoundScore.map((p) => {
            const ans = p.currentAnswer;
            const animal = ans?.animalId ? ANIMAL_BY_ID[ans.animalId] : NO_MATCH_ANIMAL;
            return (
              <div key={p.actorId} className="group-answer-row">
                <div>
                  <strong>{p.nickname}</strong>
                  <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    {ans?.matched
                      ? `${animal?.emoji || ans.emoji || '✨'} ${ans.canonicalName}`
                      : ans?.passed
                        ? 'Passou'
                        : 'Sem resposta'}
                  </div>
                </div>
                <span
                  className="recap-km-pill"
                  style={{ background: ans?.matched ? animal?.color || 'var(--azulejo)' : 'var(--ink-soft)' }}
                >
                  +{ans?.km || 0} km
                </span>
              </div>
            );
          })}
        </div>

        <div className="card-subtle stack-sm">
          <strong style={{ fontSize: '0.88rem' }}>🏆 Classificação da Mesa (Ronda {room.roundNumber})</strong>
          <div className="party-mini-scores">
            {players.map((p, idx) => (
              <span key={p.actorId} className="party-mini-chip">
                <span>
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`} {p.nickname}
                </span>
                <strong>{p.totalKm} km</strong>
              </span>
            ))}
          </div>
        </div>

        {error && <div className="feedback-box error">{error}</div>}

        {isHost ? (
          <button
            type="button"
            className="btn btn-terracotta btn-lg"
            disabled={busy}
            onClick={() => handleHostAction('next')}
            style={{ width: '100%' }}
          >
            {busy
              ? 'A avançar…'
              : isLastQ
                ? 'Ver Pódio Final 🏆'
                : `Próxima Pergunta (${room.qIndex + 2}/${room.totalQuestions})`}
            <ArrowRight size={18} />
          </button>
        ) : (
          <div className="banner banner-blue" style={{ justifyContent: 'center', textAlign: 'center' }}>
            <span>
              ⏳ A aguardar que <strong>{room.hostName}</strong> avance para {isLastQ ? 'o pódio final' : 'a próxima pergunta'}…
            </span>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SCREEN 5: FINAL PODIUM + PLAY ANOTHER ROUND IN THE SAME TABLE SESSION
  // =========================================================================
  const winner = players[0];
  const podiumLines = players
    .slice(0, 10)
    .map((p, i) => `${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`} ${p.nickname}: ${p.totalKm} km`)
    .join('\n');
  const podiumWhatsApp = `🏆 Voltinha em Grupo (${room.code}) · ${room.journeyTheme}\n${podiumLines}\n${VOLTINHA_SHARE_SLOGAN}\nhttps://voltinha.pt`;

  return (
    <div className="stack-md">
      <div className="card stack-md" style={{ position: 'relative' }}>
        <CelebrationBurst km={100} />
        <div className="row-between">
          <span className="category-tag">🏆 PÓDIO FINAL · RONDA {room.roundNumber}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setLiveState(null)}
          >
            Sair da mesa
          </button>
        </div>

        {winner && (
          <div className="group-code-hero">
            <Crown size={26} color="var(--ochre)" />
            <strong style={{ fontSize: '1.35rem' }}>{winner.nickname} lidera a mesa!</strong>
            <span style={{ fontSize: '0.92rem', color: 'var(--ink-muted)' }}>
              {winner.totalKm} km acumulados · {room.journeyTheme}
            </span>
          </div>
        )}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Jogador</th>
                <th>Total</th>
                <th>Certas</th>
              </tr>
            </thead>
            <tbody>
              {players.map((p, idx) => (
                <tr key={p.actorId}>
                  <td>{idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}</td>
                  <td><strong>{p.nickname}</strong></td>
                  <td><strong>{p.totalKm} km</strong></td>
                  <td>{p.hits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <a
          className="btn btn-whatsapp viral-whatsapp-primary"
          href={getWhatsAppHref(podiumWhatsApp)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent('whatsapp_share', { mode: 'group_room', label: room.code })}
        >
          <MessageCircle size={17} />
          Partilhar Pódio no WhatsApp
        </a>
      </div>

      {isHost ? (
        <div className="card stack-sm">
          <h2 style={{ fontSize: '1.15rem' }}>🔄 Jogar Outra Ronda na Mesma Mesa</h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
            Todos continuam ligados sem precisar de novo código — escolhe o próximo tema e arranca!
          </p>

          <div className="mode-toggle-bar" role="tablist" aria-label="Versão da próxima ronda">
            <button
              type="button"
              role="tab"
              aria-selected={nextRoundDivision === 'classic'}
              className={`mode-toggle-btn ${nextRoundDivision === 'classic' ? 'active' : ''}`}
              onClick={() => {
                setNextRoundDivision('classic');
                if (classicPacks[0]) setNextRoundJourneyId(classicPacks[0].id);
              }}
            >
              <SheepClassicIcon size={20} /> Clássico
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={nextRoundDivision === 'sub15'}
              className={`mode-toggle-btn sub15 ${nextRoundDivision === 'sub15' ? 'active' : ''}`}
              onClick={() => {
                setNextRoundDivision('sub15');
                if (sub15Packs[0]) setNextRoundJourneyId(sub15Packs[0].id);
              }}
            >
              <SheepJovemIcon size={20} /> Jovem
            </button>
          </div>

          <div className="group-pack-list" style={{ maxHeight: '210px' }}>
            {nextRoundPackOptions.slice(0, 12).map((pk) => {
              const alreadyPlayed = (room.playedJourneyIds || []).includes(pk.id);
              return (
                <button
                  key={pk.id}
                  type="button"
                  className={`group-pack-row ${nextRoundJourneyId === pk.id ? 'selected' : ''}`}
                  onClick={() => setNextRoundJourneyId(pk.id)}
                >
                  <div style={{ minWidth: 0, textAlign: 'left' }}>
                    <strong style={{ fontSize: '0.86rem', display: 'block' }}>{pk.title}</strong>
                    <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>{pk.subtitle}</span>
                  </div>
                  <span className="party-pack-badge">{alreadyPlayed ? '✓ Jogado' : pk.badge}</span>
                </button>
              );
            })}
          </div>

          <div className="subtabs">
            <button
              type="button"
              className={`subtab ${!resetScoresNextRound ? 'active' : ''}`}
              onClick={() => setResetScoresNextRound(false)}
            >
              Acumular km da sessão
            </button>
            <button
              type="button"
              className={`subtab ${resetScoresNextRound ? 'active' : ''}`}
              onClick={() => setResetScoresNextRound(true)}
            >
              Recomeçar do zero
            </button>
          </div>

          {error && <div className="feedback-box error">{error}</div>}

          <button
            type="button"
            className="btn btn-terracotta btn-lg"
            disabled={busy}
            onClick={() =>
              handleHostAction('new-round', {
                journeyId: nextRoundJourneyId,
                timerSec: room.timerSec,
                resetScores: resetScoresNextRound,
              })
            }
            style={{ width: '100%' }}
          >
            <RotateCcw size={17} />
            {busy ? 'A iniciar nova ronda…' : `Começar Ronda ${room.roundNumber + 1} para Todos`}
          </button>
        </div>
      ) : (
        <div className="banner banner-blue" style={{ justifyContent: 'center', textAlign: 'center' }}>
          <span>
            ⏳ A aguardar se <strong>{room.hostName}</strong> inicia uma nova ronda nesta mesa…
          </span>
        </div>
      )}
    </div>
  );
}
