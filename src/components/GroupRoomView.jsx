import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Copy,
  Crown,
  MessageCircle,
  Play,
  RefreshCw,
  SkipForward,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiFetch } from '../firebase.js';
import { ANIMAL_BY_ID, NO_MATCH_ANIMAL, getAnimalImage } from '../data/animals.js';
import {
  getPersistentGuestId,
  loadGuestNickname,
  saveGuestNickname,
} from '../utils/guestStorage.js';
import { VOLTINHA_SHARE_SLOGAN, getWhatsAppHref } from './ViralShareAndDuel.jsx';
import { CelebrationBurst } from './CelebrationBurst.jsx';
import { playChime, playSoftReject } from '../utils/sound.js';
import { trackEvent } from '../utils/analytics.js';

const RECENT_ROOMS_KEY = 'voltinha_recent_group_rooms_v1';

function loadRecentRooms() {
  try {
    const raw = localStorage.getItem(RECENT_ROOMS_KEY);
    const list = JSON.parse(raw || '[]');
    if (!Array.isArray(list)) return [];
    const now = Date.now();
    return list.filter((r) => r?.code && (!r.expiresAt || Date.parse(r.expiresAt) > now - 24 * 3600 * 1000)).slice(0, 5);
  } catch {
    return [];
  }
}

function saveRecentRoom(room) {
  if (!room?.code) return;
  try {
    const prev = loadRecentRooms().filter((r) => r.code !== room.code);
    const next = [
      {
        code: room.code,
        theme: room.journeyTheme || 'Voltinha em Grupo',
        expiresAt: room.expiresAt || '',
      },
      ...prev,
    ].slice(0, 5);
    localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function formatRemaining24h(ms) {
  if (!ms || ms <= 0) return 'Encerrada (24h)';
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${Math.max(1, m)} min`;
}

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
  visualTheme = 'board',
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

  const [phase, setPhase] = useState('lobby'); // 'lobby' | 'ready' | 'playing' | 'reveal_q' | 'standings'
  const [nickname, setNickname] = useState(defaultNick);
  const [joinCode, setJoinCode] = useState(initialGroupCode || '');
  const [selectedJourneyId, setSelectedJourneyId] = useState('today');
  const [timerSec, setTimerSec] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [recentRooms, setRecentRooms] = useState(loadRecentRooms);
  const [showAllPacks, setShowAllPacks] = useState(false);

  // Loaded room data
  const [roomData, setRoomData] = useState(null); // { session, journey, isExpired, msRemaining, myResult, standings }
  const [refreshing, setRefreshing] = useState(false);

  // Active gameplay state
  const [qIndex, setQIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [input, setInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [currentReveal, setCurrentReveal] = useState(null);
  const [submittingFinal, setSubmittingFinal] = useState(false);
  const [selectedQTab, setSelectedQTab] = useState(0);

  const inputRef = useRef(null);

  useEffect(() => {
    if (defaultNick && !nickname) setNickname(defaultNick);
  }, [defaultNick]);

  const packOptions = useMemo(() => {
    const list = [
      { id: 'today', title: '🧭 Voltinha de Hoje', subtitle: 'As 7 perguntas do dia em Portugal', badge: 'Hoje' },
      { id: 'natal-01', title: '🎄 Especial Natal & Consoada', subtitle: 'Doces, Ceia, Filmes, Músicas e Tradições', badge: 'Especial' },
      { id: 'vinhos-01', title: '🍷 Especial Vinhos, Castas & Mesa', subtitle: 'Castas, DOCs, Queijos, Enchidos e Petiscos', badge: 'Especial' },
      { id: 'praias-01', title: '🏖️ Especial Praias de Portugal', subtitle: 'Algarve, Surf, Costa Vicentina e Ilhas', badge: 'Especial' },
      { id: 'sub15-08', title: '🎒 Voltinha Jovem · Música, Moda & Gaming', subtitle: 'Música, Sapatilhas, Jogos, Gelados e Super-Heróis', badge: 'Jovem' },
    ];
    const seen = new Set(list.map((x) => x.id));
    for (const j of journeys || []) {
      if (!j?.id || seen.has(j.id) || j.isToday) continue;
      seen.add(j.id);
      list.push({
        id: j.id,
        title: `${j.isSub15 ? '🎒 ' : ''}${j.theme || j.routeName || j.id}`,
        subtitle: `${j.badgeLabel || `#${String(j.number || '').padStart(3, '0')}`} · ${j.routeName || 'Portugal'}`,
        badge: j.isSub15 ? 'Jovem' : 'Arquivo',
      });
    }
    return list.slice(0, 12);
  }, [journeys]);

  async function openRoomByCode(rawCode, { silent = false } = {}) {
    const clean = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean) {
      setError('Escreve o código de 6 letras da sala.');
      return;
    }
    if (!silent) setBusy(true);
    else setRefreshing(true);
    setError('');
    try {
      const guestId = getPersistentGuestId();
      const url = user
        ? `/api/group-sessions/${encodeURIComponent(clean)}`
        : `/api/group-sessions/${encodeURIComponent(clean)}?guestId=${encodeURIComponent(guestId)}`;
      const data = await apiFetch(url);
      setRoomData(data);
      saveRecentRoom(data.session);
      setRecentRooms(loadRecentRooms());
      if (data.myResult || data.isExpired) {
        setPhase('standings');
      } else if (phase === 'lobby') {
        setPhase('ready');
      }
    } catch (err) {
      if (!silent) setError(err.message || 'Não foi possível abrir esta sala.');
    } finally {
      setBusy(false);
      setRefreshing(false);
    }
  }

  // Auto-open if arrived via ?grupo=CODIGO
  useEffect(() => {
    if (initialGroupCode) {
      setJoinCode(initialGroupCode);
      openRoomByCode(initialGroupCode);
      onConsumeGroupCode?.();
    }
  }, [initialGroupCode]);

  // Auto-refresh standings every 15s while on ready or standings screen
  useEffect(() => {
    if ((phase !== 'standings' && phase !== 'ready') || !roomData?.session?.code) return;
    const iv = setInterval(() => {
      if (document.visibilityState === 'visible') {
        openRoomByCode(roomData.session.code, { silent: true });
      }
    }, 15000);
    return () => clearInterval(iv);
  }, [phase, roomData?.session?.code]);

  async function handleCreateRoom(e) {
    e.preventDefault();
    const cleanNick = nickname.trim();
    if (cleanNick.length < 2) {
      setError('Escreve a tua alcunha (mínimo 2 letras) para criar a sala.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (!user) saveGuestNickname(cleanNick);
      const data = await apiFetch('/api/group-sessions', {
        method: 'POST',
        body: JSON.stringify({
          nickname: cleanNick,
          journeyId: selectedJourneyId,
          timerSec,
          guestId: user ? undefined : getPersistentGuestId(),
        }),
      });
      setRoomData(data);
      saveRecentRoom(data.session);
      setRecentRooms(loadRecentRooms());
      setPhase('ready');
    } catch (err) {
      setError(err.message || 'Erro ao criar sala.');
    } finally {
      setBusy(false);
    }
  }

  function handleJoinSubmit(e) {
    e.preventDefault();
    if (nickname.trim().length >= 2 && !user) {
      saveGuestNickname(nickname.trim());
    }
    openRoomByCode(joinCode);
  }

  function startPlayingRoom() {
    const cleanNick = nickname.trim();
    if (cleanNick.length < 2) {
      setError('Escreve a tua alcunha (mínimo 2 letras) antes de começar!');
      return;
    }
    if (!user) saveGuestNickname(cleanNick);
    setError('');
    setAnswers([]);
    setQIndex(0);
    setInput('');
    setFeedback(null);
    setCurrentReveal(null);
    setTimeLeft(roomData?.session?.timerSec || 30);
    setPhase('playing');
    setTimeout(() => inputRef.current?.focus(), 60);
  }

  // Countdown during active question
  useEffect(() => {
    if (phase !== 'playing') return;
    if (timeLeft <= 0) {
      recordQuestionResult({
        questionIndex: qIndex,
        matched: false,
        answerText: '',
        canonicalName: null,
        km: 0,
        animal: NO_MATCH_ANIMAL,
        timedOut: true,
      });
      return;
    }
    const t = setTimeout(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, timeLeft, qIndex, soundEnabled]);

  function recordQuestionResult(entry) {
    const nextAnswers = [...answers, entry];
    setAnswers(nextAnswers);
    setCurrentReveal(entry);
    setPhase('reveal_q');
  }

  async function handleCheckAnswer(e) {
    e.preventDefault();
    if (checking || phase !== 'playing' || !roomData?.journey) return;
    const trimmed = input.trim();
    if (!trimmed) return;
    setChecking(true);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/journeys/${roomData.journey.id}/check`, {
        method: 'POST',
        body: JSON.stringify({ questionIndex: qIndex, answer: trimmed }),
      });
      if (res.status === 'matched') {
        playChime(res.km, soundEnabled);
        recordQuestionResult({
          questionIndex: qIndex,
          matched: true,
          answerText: trimmed,
          canonicalName: res.canonicalName,
          km: res.km,
          kmSeal: res.kmSeal,
          animal: res.animal,
        });
      } else if (res.status === 'near_miss') {
        playSoftReject(soundEnabled);
        setFeedback({ type: 'warn', text: res.reason });
      } else {
        playSoftReject(soundEnabled);
        setFeedback({ type: 'error', text: 'Não está na lista — tenta outra resposta!' });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Erro ao verificar resposta.' });
    } finally {
      setChecking(false);
    }
  }

  async function advanceQuestion() {
    const totalQ = roomData?.journey?.questions?.length || 7;
    if (qIndex + 1 < totalQ) {
      setQIndex((prev) => prev + 1);
      setInput('');
      setFeedback(null);
      setCurrentReveal(null);
      setTimeLeft(roomData?.session?.timerSec || 30);
      setPhase('playing');
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      // Submit final run to group session!
      setSubmittingFinal(true);
      setError('');
      try {
        const res = await apiFetch(`/api/group-sessions/${roomData.session.code}/submit`, {
          method: 'POST',
          body: JSON.stringify({
            nickname: nickname.trim() || defaultNick || 'Viajante',
            guestId: user ? undefined : getPersistentGuestId(),
            answers: answers.map((a) => ({
              answerText: a.answerText || a.canonicalName || '',
              canonicalName: a.canonicalName || null,
              km: a.km || 0,
              kmSeal: a.kmSeal || '',
            })),
          }),
        });
        setRoomData((prev) => ({
          ...prev,
          session: res.session || prev.session,
          myResult: res.myResult,
          standings: res.standings || [],
          msRemaining: res.msRemaining ?? prev.msRemaining,
          isExpired: Boolean(res.isExpired),
        }));
        setPhase('standings');
      } catch (err) {
        setError(err.message || 'Erro ao guardar o teu resultado.');
        setPhase('standings');
      } finally {
        setSubmittingFinal(false);
      }
    }
  }

  function copyInvite(code) {
    const link = getGroupInviteUrl(code);
    navigator.clipboard?.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    });
  }

  // ========================
  // PHASE: LOBBY (CREATE OR JOIN)
  // ========================
  if (phase === 'lobby') {
    const visiblePacks = showAllPacks ? packOptions : packOptions.slice(0, 4);
    const hiddenPackCount = Math.max(0, packOptions.length - visiblePacks.length);

    return (
      <div className="stack-md">
        <div className="card stack-sm">
          <div className="row-between">
            <span className="category-tag">🏆 COMPETIÇÃO PRIVADA · 24H</span>
            {onBack && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
                <ArrowLeft size={14} />
                Voltar
              </button>
            )}
          </div>
          <h1 style={{ fontSize: '1.45rem', lineHeight: 1.18 }}>
            Jogo Privado só para o teu grupo
          </h1>
          <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
            Uma ronda privada de <strong>7 perguntas</strong> só para quem convidardes no WhatsApp. <strong>Não precisam de jogar ao mesmo tempo</strong> nem criar conta!
          </p>

          <div className="intro-goal-box" style={{ marginTop: '0.2rem' }}>
            <div className="intro-steps-grid">
              <div className="intro-step">
                <span className="intro-step-num">1</span>
                <div>
                  <strong>Escolhes o tema</strong>
                  <span>Hoje, Natal, Vinhos, Praias ou Jovem.</span>
                </div>
              </div>
              <div className="intro-step">
                <span className="intro-step-num">2</span>
                <div>
                  <strong>Mandas no WhatsApp</strong>
                  <span>Só entra quem tiver o teu link ou código.</span>
                </div>
              </div>
              <div className="intro-step">
                <span className="intro-step-num">3</span>
                <div>
                  <strong>Pódio do grupo (24h)</strong>
                  <span>Cada um joga à sua hora e vê as respostas de todos no fim!</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {error && <div className="feedback-box error">{error}</div>}

        <div className="grid-2">
          <form className="card stack-sm" onSubmit={handleCreateRoom}>
            <h2 style={{ fontSize: '1.18rem' }}>🚀 Criar Jogo Privado (24h)</h2>

            <input
              className="input"
              placeholder="A tua alcunha (ex: Tiago)"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={28}
              required
            />

            <div className="stack-sm">
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                1. Escolhe o tema do desafio
              </span>
              <div className="group-pack-list" style={{ maxHeight: showAllPacks ? '260px' : 'none' }}>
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
                2. Tempo por pergunta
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
              {busy ? 'A criar jogo…' : 'Criar Jogo Privado & Gerar Link'}
            </button>
          </form>

          <div className="stack-md">
            <form className="card stack-sm" onSubmit={handleJoinSubmit}>
              <h2 style={{ fontSize: '1.15rem' }}>🔑 Já tens um código?</h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                Se um amigo criou um jogo privado, cola o código de 6 letras aqui para entrar.
              </p>
              <input
                className="input"
                placeholder="Código (ex: TEJO42)"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                maxLength={8}
                required
                style={{ letterSpacing: '0.12em', fontWeight: 800, textTransform: 'uppercase' }}
              />
              <input
                className="input"
                placeholder="A tua alcunha (ex: Maria)"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={28}
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Play size={16} />
                {busy ? 'A abrir jogo…' : 'Entrar no Jogo'}
              </button>
            </form>

            {recentRooms.length > 0 && (
              <div className="card stack-sm">
                <strong style={{ fontSize: '0.94rem' }}>🕒 Os teus jogos recentes</strong>
                <div className="stack-sm">
                  {recentRooms.map((r) => (
                    <button
                      key={r.code}
                      type="button"
                      className="group-pack-row"
                      onClick={() => openRoomByCode(r.code)}
                    >
                      <div style={{ textAlign: 'left' }}>
                        <strong>{r.code}</strong> · <span style={{ fontSize: '0.84rem' }}>{r.theme}</span>
                      </div>
                      <span className="party-pack-badge">Abrir →</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const sess = roomData?.session;
  const journey = roomData?.journey;
  const standings = roomData?.standings || [];
  const isExpired = Boolean(roomData?.isExpired);
  const inviteUrl = sess ? getGroupInviteUrl(sess.code) : '';
  const inviteWhatsAppText = sess
    ? `🏆 Desafio privado para o nosso grupo! (7 perguntas · ${sess.timerSec}s)\nTema: ${sess.journeyTheme}\nCada um joga no seu telemóvel quando quiser nas próximas 24h — no fim vemos o pódio e as respostas de todos!\n👉 Entra aqui (sem login): ${inviteUrl}`
    : '';

  // ========================
  // PHASE: READY (SHARE CODE & START PLAYING)
  // ========================
  if (phase === 'ready' && sess && journey) {
    return (
      <div className="card stack-md">
        <div className="row-between">
          <span className="category-tag">🏆 JOGO PRIVADO · ABERTO 24H</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setPhase('lobby');
              setRoomData(null);
            }}
          >
            <ArrowLeft size={14} />
            Outros jogos
          </button>
        </div>

        <div className="group-code-hero">
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
            Código do Desafio Privado
          </span>
          <div className="group-code-big">{sess.code}</div>
          <div style={{ fontSize: '0.92rem', fontWeight: 700 }}>{sess.journeyTheme}</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
            <Clock size={12} style={{ verticalAlign: '-2px', marginRight: '0.25rem' }} />
            Aberto durante <strong>{formatRemaining24h(roomData.msRemaining)}</strong> · ⏱️ {sess.timerSec}s por pergunta · Criado por {sess.hostName}
          </div>
        </div>

        <div className="viral-share-layout">
          <a
            className="btn btn-whatsapp viral-whatsapp-primary"
            href={getWhatsAppHref(inviteWhatsAppText)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent('whatsapp_share', { mode: 'group_room', label: sess.code })}
          >
            <MessageCircle size={17} />
            Mandar Convite no WhatsApp
          </a>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              trackEvent('copy_share', { mode: 'group_room', label: sess.code });
              copyInvite(sess.code);
            }}
            style={{ width: '100%' }}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Link copiado!' : 'Copiar link de convite'}
          </button>
        </div>

        {standings.length > 0 && (
          <div className="banner banner-blue" style={{ fontSize: '0.86rem' }}>
            <span>
              👥 <strong>{standings.length}</strong> {standings.length === 1 ? 'jogador já terminou' : 'jogadores já terminaram'}:{' '}
              {standings.map((s) => s.nickname).join(', ')} (os km revelam-se assim que jogares!)
            </span>
          </div>
        )}

        {error && <div className="feedback-box error">{error}</div>}

        <div className="stack-sm">
          <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
            A tua alcunha nesta sala
          </label>
          <input
            className="input"
            placeholder="Escreve a tua alcunha"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={28}
          />
          <button
            type="button"
            className="btn btn-terracotta btn-lg"
            onClick={startPlayingRoom}
            style={{ width: '100%' }}
          >
            <Play size={18} />
            Jogar Agora (7 perguntas · {sess.timerSec}s)
          </button>
        </div>
      </div>
    );
  }

  // ========================
  // PHASE: PLAYING OR REVEAL_Q
  // ========================
  if ((phase === 'playing' || phase === 'reveal_q') && sess && journey) {
    const q = journey.questions[qIndex];
    const maxSec = sess.timerSec || 30;
    const pctTime = (timeLeft / maxSec) * 100;
    const timerClass = timeLeft <= 10 ? 'urgent' : timeLeft <= 20 ? 'warn' : '';
    const revAnimal = currentReveal?.animal || NO_MATCH_ANIMAL;
    const revSprite = getAnimalImage(revAnimal, visualTheme);

    return (
      <div className="card stack-md">
        <div className="row-between">
          <span className="category-tag">
            👥 Sala {sess.code} · Pergunta {qIndex + 1} de {journey.questions.length}
          </span>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--azulejo)' }}>
            {answers.reduce((s, a) => s + (a.km || 0), 0)} km
          </span>
        </div>

        <div className="stack-sm">
          <span className="category-tag" style={{ width: 'fit-content' }}>{q.category}</span>
          <h2 style={{ fontSize: '1.35rem', lineHeight: 1.25 }}>{q.prompt}</h2>
          {q.ruleNote && (
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', margin: 0 }}>{q.ruleNote}</p>
          )}
        </div>

        {phase === 'playing' ? (
          <div className="stack-sm">
            <div className={`answer-dock boreen-input-dock ${timerClass}`}>
              <form className="boreen-dock-form" onSubmit={handleCheckAnswer}>
                <div
                  className={`boreen-ring-wrap ${timerClass}`}
                  aria-live="polite"
                  title={`${timeLeft}s restantes`}
                >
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
                  <span className={`boreen-ring-num ${timerClass}`}>{timeLeft}</span>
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
                <button type="submit" className="btn btn-primary boreen-dock-go" disabled={checking || !input.trim()}>
                  {checking ? '…' : 'Ir'}
                </button>
              </form>
            </div>

            {feedback && (
              <div className={`feedback-box ${feedback.type}`}>{feedback.text}</div>
            )}

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  recordQuestionResult({
                    questionIndex: qIndex,
                    matched: false,
                    answerText: '',
                    canonicalName: null,
                    km: 0,
                    animal: NO_MATCH_ANIMAL,
                  })
                }
              >
                <SkipForward size={14} />
                Passar
              </button>
            </div>
          </div>
        ) : (
          <div className="stack-md" style={{ textAlign: 'center', position: 'relative' }}>
            {currentReveal?.matched && <CelebrationBurst km={currentReveal.km} />}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem' }}>
              {revSprite && (
                <img
                  src={revSprite}
                  alt={revAnimal.name}
                  style={{ width: '76px', height: '76px', borderRadius: '16px', objectFit: 'cover' }}
                />
              )}
              <strong style={{ fontSize: '1.25rem' }}>
                {currentReveal?.matched
                  ? `${revAnimal.emoji} ${currentReveal.canonicalName} (+${currentReveal.km} km)`
                  : currentReveal?.timedOut
                    ? '⏰ Tempo esgotado (0 km)'
                    : 'Sem resposta (0 km)'}
              </strong>
              <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                {revAnimal.name} · {revAnimal.rarityLabel}
              </span>
            </div>

            <button
              type="button"
              className="btn btn-terracotta btn-lg"
              onClick={advanceQuestion}
              disabled={submittingFinal}
              style={{ width: '100%' }}
            >
              {submittingFinal
                ? 'A guardar resultado no grupo…'
                : qIndex + 1 < journey.questions.length
                  ? `Próxima pergunta (${qIndex + 2}/${journey.questions.length})`
                  : 'Ver Pódio da Sala 🏆'}
              <ArrowRight size={18} />
            </button>
          </div>
        )}
      </div>
    );
  }

  // ========================
  // PHASE: STANDINGS (LIVE 24H GROUP PODIUM + ANSWERS BY QUESTION)
  // ========================
  const winner = standings[0];
  const podiumShareLines = standings
    .slice(0, 8)
    .map((p, idx) => {
      const m = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`;
      return `${m} ${p.nickname}: ${p.totalKm ?? 0} km (${p.hits ?? 0}/7)`;
    })
    .join('\n');
  const podiumWhatsAppText = sess
    ? `🏆 Voltinha em Grupo (${sess.code}) · ${sess.journeyTheme}\n${podiumShareLines}\n${VOLTINHA_SHARE_SLOGAN}\nEntra também: ${inviteUrl}`
    : '';

  return (
    <div className="stack-lg">
      {error && <div className="feedback-box error">{error}</div>}

      <div className="card stack-md">
        <div className="row-between">
          <div>
            <span className="category-tag">
              👥 SALA {sess?.code} · {isExpired ? 'ENCERRADA (24H)' : `ABERTA ${formatRemaining24h(roomData?.msRemaining)}`}
            </span>
            <h2 style={{ fontSize: '1.45rem', marginTop: '0.3rem' }}>
              {winner ? (
                <>
                  <Crown size={20} color="var(--ochre)" style={{ verticalAlign: '-3px', marginRight: '0.35rem' }} />
                  {winner.nickname} lidera com {winner.totalKm} km!
                </>
              ) : (
                'Pódio da Sala'
              )}
            </h2>
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', margin: '0.15rem 0 0' }}>
              {sess?.journeyTheme} · {standings.length} {standings.length === 1 ? 'jogador' : 'jogadores'}
            </p>
          </div>
          <div className="row" style={{ gap: '0.35rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => openRoomByCode(sess?.code, { silent: true })}
              disabled={refreshing}
            >
              <RefreshCw size={14} />
              {refreshing ? '…' : 'Atualizar'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setPhase('lobby');
                setRoomData(null);
              }}
            >
              Nova sala
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Jogador</th>
                <th>Distância</th>
                <th>Certas</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((p, idx) => {
                const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}`;
                const isMe = roomData?.myResult?.actorId === p.actorId;
                return (
                  <tr key={p.actorId} className={isMe ? 'ranking-row-me' : ''}>
                    <td style={{ fontWeight: 800, color: 'var(--ink-muted)' }}>{medal}</td>
                    <td style={{ fontWeight: isMe ? 800 : 600 }}>
                      {p.nickname}
                      {isMe ? ' (tu)' : ''}
                    </td>
                    <td style={{ fontWeight: 800, color: 'var(--azulejo)' }}>{p.totalKm ?? 0} km</td>
                    <td style={{ color: 'var(--ink-muted)' }}>{p.hits ?? 0}/7</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="viral-share-layout">
          <a
            className="btn btn-whatsapp viral-whatsapp-primary"
            href={getWhatsAppHref(podiumWhatsAppText)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle size={17} />
            {isExpired ? 'Partilhar Pódio no WhatsApp' : 'Convidar / Partilhar no WhatsApp'}
          </a>
          {!isExpired && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => copyInvite(sess?.code)}
              style={{ width: '100%' }}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Link copiado!' : `Copiar link de convite (${sess?.code})`}
            </button>
          )}
        </div>
      </div>

      {/* Answer breakdown by question */}
      {journey?.questions?.length > 0 && standings.length > 0 && (
        <div className="card stack-md">
          <div>
            <h3 style={{ fontSize: '1.15rem' }}>👀 Respostas do Grupo por Pergunta</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', margin: '0.1rem 0 0' }}>
              Vê o que cada pessoa respondeu em cada uma das 7 perguntas!
            </p>
          </div>
          <div className="subtabs">
            {journey.questions.map((q, idx) => (
              <button
                key={idx}
                type="button"
                className={`subtab ${selectedQTab === idx ? 'active' : ''}`}
                onClick={() => setSelectedQTab(idx)}
              >
                P{idx + 1}
              </button>
            ))}
          </div>
          <div className="stack-sm">
            <strong style={{ fontSize: '0.96rem' }}>
              {selectedQTab + 1}. {journey.questions[selectedQTab]?.prompt}
            </strong>
            {standings.map((p) => {
              const ans = p.answers?.[selectedQTab];
              const animal = ans?.matched ? ANIMAL_BY_ID[ans.animalId] || NO_MATCH_ANIMAL : NO_MATCH_ANIMAL;
              return (
                <div key={p.actorId} className="group-answer-row">
                  <span style={{ fontWeight: 700 }}>{p.nickname}</span>
                  <span>
                    {ans?.matched ? (
                      <>
                        {animal.emoji} <strong>{ans.canonicalName}</strong>{' '}
                        <span style={{ color: 'var(--azulejo)', fontWeight: 800 }}>+{ans.km} km</span>
                      </>
                    ) : (
                      <span style={{ color: 'var(--ink-muted)' }}>Sem resposta (0 km)</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
