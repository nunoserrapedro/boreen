import React, { useEffect, useRef, useState } from 'react';
import { Copy, Check, HelpCircle, MessageCircle, Play, RotateCcw, Send, Users } from 'lucide-react';
import { apiFetch } from '../firebase.js';
import { playChime, playSoftReject } from '../utils/sound.js';
import { loadGuestNickname, saveGuestNickname } from '../utils/guestStorage.js';
import { trackEvent } from '../utils/analytics.js';

const STORAGE_KEY = 'voltinha_bomb_room_v1';

const BOMB_RULES = [
  {
    icon: '❤️',
    title: '3 vidas · Último sobrevivente',
    text: 'Não há número fixo de rondas — joga-se até sobrar 1 jogador. Se o tempo acabar contigo, perdes 1 ❤️ (0 ❤️ = eliminado).',
  },
  {
    icon: '💣',
    title: 'Passa a bomba sem repetir',
    text: 'Escreve uma resposta válida para passar a bomba. Cada passe encurta o tempo (-0,5s até 7s) e não podes repetir respostas.',
  },
  {
    icon: '⚡',
    title: 'Resposta rara recupera +1 ❤️',
    text: 'Acertar numa resposta rara (75–100 km) devolve-te 1 coração (até ao máximo de 3 ❤️).',
  },
  {
    icon: '🔄',
    title: 'Nova pergunta após cada BOOM',
    text: 'Sempre que a bomba explode, muda a categoria e a bomba passa ao próximo jogador vivo.',
  },
];

function BombRulesBox({ compact = false }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: compact ? '0.45rem' : '0.55rem',
        padding: compact ? '0.7rem 0.8rem' : '0',
        borderRadius: compact ? '12px' : '0',
        background: compact ? 'var(--bg-subtle)' : 'transparent',
        border: compact ? '1px solid var(--border)' : 'none',
      }}
    >
      {BOMB_RULES.map((r) => (
        <div
          key={r.title}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.55rem',
            padding: compact ? '0.15rem 0' : '0.62rem 0.72rem',
            borderRadius: compact ? '0' : '12px',
            background: compact ? 'transparent' : 'var(--bg-subtle)',
            border: compact ? 'none' : '1px solid var(--border)',
          }}
        >
          <span style={{ fontSize: '0.95rem', lineHeight: 1.25, flexShrink: 0 }}>{r.icon}</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink)', lineHeight: 1.25 }}>
              {r.title}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', lineHeight: 1.35, marginTop: '0.12rem' }}>
              {r.text}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function loadSavedBombSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.savedAt && Date.now() - parsed.savedAt > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveBombSession(data) {
  try {
    if (!data) {
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, savedAt: Date.now() }));
    }
  } catch {}
}

export default function BombPartyView({ initialCode = '', profile }) {
  const normInitial = String(initialCode || '').trim().toUpperCase();
  const saved = loadSavedBombSession();
  const canResumeSaved = Boolean(saved?.code && saved?.playerId && (!normInitial || saved.code === normInitial));
  const [roomCode, setRoomCode] = useState(canResumeSaved ? saved.code : '');
  const [playerId, setPlayerId] = useState(canResumeSaved ? saved.playerId : '');
  const [room, setRoom] = useState(null);

  // Create / Join form state
  const [nickname, setNickname] = useState(() => profile?.nickname || loadGuestNickname() || '');
  const [joinCode, setJoinCode] = useState(normInitial || '');
  const [division, setDivision] = useState('sub15'); // Default Jovem Sub-15 for instant teen/family energy!
  const [baseSeconds, setBaseSeconds] = useState(12);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [showRules, setShowRules] = useState(false);

  // Active gameplay state
  const [guess, setGuess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [timeLeft, setTimeLeft] = useState(12);
  const clockOffsetRef = useRef(0);
  const inputRef = useRef(null);
  const lastEventAtRef = useRef(0);
  const timeoutPolledForRef = useRef(0);

  const isMyTurn = Boolean(room?.status === 'playing' && room?.activePlayerId === playerId);
  const mePlayer = (room?.players || []).find((p) => p.id === playerId) || null;

  // Sync URL ?bomba=CODE if user opens a new invite link while saved in another room
  useEffect(() => {
    if (!normInitial) return;
    setJoinCode(normInitial);
    if (roomCode && roomCode !== normInitial) {
      saveBombSession(null);
      setRoom(null);
      setRoomCode('');
      setPlayerId('');
    }
  }, [normInitial, roomCode]);

  // Poll room state every 1.2s when inside a room
  useEffect(() => {
    if (!roomCode || !playerId) return undefined;
    let active = true;

    async function poll() {
      try {
        const res = await apiFetch(`/api/bomb/${encodeURIComponent(roomCode)}`);
        if (!active || !res?.room) return;
        const stillMember = (res.room.players || []).some((p) => p.id === playerId);
        if (!stillMember) {
          saveBombSession(null);
          setRoom(null);
          setJoinCode(roomCode);
          setRoomCode('');
          setPlayerId('');
          return;
        }
        if (res.room.serverNowMs) {
          clockOffsetRef.current = res.room.serverNowMs - Date.now();
        }
        if (res.room.lastEvent?.at && res.room.lastEvent.at !== lastEventAtRef.current) {
          lastEventAtRef.current = res.room.lastEvent.at;
          if (res.room.lastEvent.type === 'boom') playSoftReject(true);
          else if (res.room.lastEvent.type === 'rare_pass') playChime(100, true);
          else if (res.room.lastEvent.type === 'pass') playChime(40, true);
        }
        setRoom(res.room);
      } catch (err) {
        if (active && /não encontrada|expirou/i.test(err.message || '')) {
          saveBombSession(null);
          setRoom(null);
          setRoomCode('');
          setPlayerId('');
          setError(err.message);
        }
      }
    }

    poll();
    const iv = setInterval(poll, 1200);
    return () => {
      active = false;
      clearInterval(iv);
    };
  }, [roomCode, playerId]);

  // Smooth countdown timer synced to serverNowMs + instant poll at 0s
  useEffect(() => {
    if (room?.status !== 'playing' || !room?.turnEndsAtMs) return undefined;
    const endsAt = room.turnEndsAtMs;
    const tick = () => {
      const serverNow = Date.now() + clockOffsetRef.current;
      const rem = Math.max(0, (endsAt - serverNow) / 1000);
      setTimeLeft(rem);
      if (rem === 0 && timeoutPolledForRef.current !== endsAt && roomCode) {
        timeoutPolledForRef.current = endsAt;
        apiFetch(`/api/bomb/${encodeURIComponent(roomCode)}`)
          .then((res) => {
            if (res?.room) setRoom(res.room);
          })
          .catch(() => {});
      }
    };
    tick();
    const iv = setInterval(tick, 100);
    return () => clearInterval(iv);
  }, [room?.status, room?.turnEndsAtMs, roomCode]);

  // Autofocus input & subtle haptic buzz when the bomb lands on us!
  useEffect(() => {
    if (isMyTurn) {
      setFeedback(null);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(35);
        } catch {}
      }
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isMyTurn, room?.turnEndsAtMs]);

  async function handleCreate(e) {
    e.preventDefault();
    const clean = nickname.trim();
    if (clean.length < 2) {
      setError('Escreve a tua alcunha (mínimo 2 letras).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      saveGuestNickname(clean);
      const res = await apiFetch('/api/bomb/create', {
        method: 'POST',
        body: JSON.stringify({ nickname: clean, division, baseSeconds, startingLives: 3 }),
      });
      setPlayerId(res.playerId);
      setRoomCode(res.room.code);
      setRoom(res.room);
      saveBombSession({ code: res.room.code, playerId: res.playerId });
      trackEvent('bomb_room_created', { mode: division });
    } catch (err) {
      setError(err.message || 'Erro ao criar sala Bomba.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin(e) {
    e.preventDefault();
    const clean = nickname.trim();
    const code = joinCode.trim().toUpperCase();
    if (clean.length < 2 || code.length < 4) {
      setError('Preenche o código da sala e a tua alcunha.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      saveGuestNickname(clean);
      const res = await apiFetch(`/api/bomb/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        body: JSON.stringify({ nickname: clean }),
      });
      setPlayerId(res.playerId);
      setRoomCode(res.room.code);
      setRoom(res.room);
      saveBombSession({ code: res.room.code, playerId: res.playerId });
      trackEvent('bomb_room_joined', { mode: res.room.division });
    } catch (err) {
      setError(err.message || 'Não foi possível entrar na sala.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStart() {
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch(`/api/bomb/${encodeURIComponent(roomCode)}/start`, {
        method: 'POST',
        body: JSON.stringify({ playerId }),
      });
      setRoom(res.room);
      setGuess('');
      setFeedback(null);
    } catch (err) {
      setError(err.message || 'Erro ao lançar a Bomba.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitGuess(textOverride) {
    const text = String(textOverride ?? guess).trim();
    if (!text || submitting || !isMyTurn) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/bomb/${encodeURIComponent(roomCode)}/answer`, {
        method: 'POST',
        body: JSON.stringify({ playerId, answer: text }),
      });
      if (res.status === 'matched') {
        playChime(res.km || 40, true);
        setGuess('');
        setFeedback(null);
        if (res.room) setRoom(res.room);
      } else {
        playSoftReject(true);
        setFeedback({
          type: res.status === 'already_used' ? 'warn' : 'error',
          message: res.message || 'Tenta outra resposta!',
          suggestions: res.suggestions || [],
        });
        setGuess('');
        setTimeout(() => inputRef.current?.focus(), 40);
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  function handleLeave() {
    saveBombSession(null);
    setRoom(null);
    setRoomCode('');
    setPlayerId('');
    setGuess('');
    setFeedback(null);
    setError('');
  }

  async function handleKickPlayer(targetPlayerId) {
    if (!roomCode || !playerId || !targetPlayerId || targetPlayerId === playerId) return;
    try {
      const res = await apiFetch(`/api/bomb/${encodeURIComponent(roomCode)}/kick`, {
        method: 'POST',
        body: JSON.stringify({ playerId, targetPlayerId }),
      });
      if (res?.room) setRoom(res.room);
    } catch (err) {
      setError(err.message || 'Erro ao remover jogador.');
    }
  }

  // ==========================
  // 1. CREATE / JOIN SCREEN
  // ==========================
  if (!room) {
    return (
      <div className="stack-md">
        <div className="card stack-sm">
          <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
            <span className="category-tag">
              💣 MODO ELIMINAÇÃO · 2 A 10 AMIGOS
            </span>
          </div>
          <h2 style={{ fontSize: '1.32rem', margin: 0 }}>Bomba Voltinha</h2>
          <BombRulesBox />
        </div>

        {error && (
          <div className="card" style={{ borderColor: 'var(--terracotta)', color: 'var(--terracotta-dark)', fontWeight: 600 }}>
            {error}
          </div>
        )}

        <div className="grid-2" style={{ alignItems: 'start' }}>
          {/* CREATE BOMB ROOM */}
          <form className="card stack-sm" onSubmit={handleCreate} style={{ order: joinCode ? 2 : 0 }}>
            <h3 style={{ fontSize: '1.15rem', margin: 0 }}>💣 Criar Sala Bomba</h3>
            <input
              className="input"
              placeholder="A tua alcunha (ex: Diogo)"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={24}
              required
            />
            <div className="mode-toggle-bar" role="tablist" aria-label="Temas da Bomba">
              <button
                type="button"
                className={`mode-toggle-btn sub15 ${division === 'sub15' ? 'active' : ''}`}
                onClick={() => setDivision('sub15')}
              >
                🎒 Jovem <span className="mode-toggle-tag">Sub-15</span>
              </button>
              <button
                type="button"
                className={`mode-toggle-btn ${division === 'classic' ? 'active' : ''}`}
                onClick={() => setDivision('classic')}
              >
                🧭 Clássico
              </button>
            </div>
            <div className="row" style={{ gap: '0.4rem' }}>
              {[12, 15].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`btn btn-sm ${baseSeconds === sec ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setBaseSeconds(sec)}
                  style={{ flex: 1 }}
                >
                  ⏱️ {sec}s por jogada
                </button>
              ))}
            </div>
            <button type="submit" className="btn btn-terracotta" disabled={busy}>
              <Play size={16} />
              {busy ? 'A criar sala…' : 'Criar Sala Bomba'}
            </button>
          </form>

          {/* JOIN BOMB ROOM */}
          <form className="card stack-sm" onSubmit={handleJoin} style={{ order: joinCode ? -1 : 1 }}>
            <h3 style={{ fontSize: '1.15rem', margin: 0 }}>🔑 Entrar com Código</h3>
            <input
              className="input"
              placeholder="Código da Bomba (ex: BM4K9P)"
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
              placeholder="A tua alcunha (ex: Inês)"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={24}
              required
            />
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Users size={16} />
              {busy ? 'A entrar…' : 'Entrar na Bomba'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ==========================
  // 2. LOBBY SCREEN
  // ==========================
  const inviteUrl = `https://voltinha.pt/?bomba=${room.code}`;
  const waInviteHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    `💣 Entra na minha Bomba Voltinha (${room.division === 'sub15' ? 'Jovem Sub-15' : 'Clássico'})!\nCódigo: ${room.code}\n${inviteUrl}`
  )}`;

  if (room.status === 'lobby') {
    return (
      <div className="card stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
          <span className="category-tag">
            💣 SALA BOMBA · {room.division === 'sub15' ? 'JOVEM SUB-15' : 'CLÁSSICO'}
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLeave}>
            Sair
          </button>
        </div>

        <div style={{ textAlign: 'center', padding: '0.6rem 0' }}>
          <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Código da Sala
          </div>
          <div style={{ fontSize: '2.2rem', fontWeight: 800, letterSpacing: '0.16em', color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
            {room.code}
          </div>
          <div className="row" style={{ justifyContent: 'center', gap: '0.5rem', marginTop: '0.6rem', flexWrap: 'wrap' }}>
            <a
              href={waInviteHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-whatsapp btn-sm"
            >
              <MessageCircle size={15} />
              Convidar no WhatsApp
            </a>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                navigator.clipboard?.writeText(inviteUrl);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 2000);
              }}
            >
              {copiedCode ? <Check size={14} /> : <Copy size={14} />}
              {copiedCode ? 'Link copiado!' : 'Copiar link'}
            </button>
          </div>
        </div>

        <div className="stack-sm">
          <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
            Jogadores na sala ({room.players.length}/10)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {room.players.map((p) => (
              <span
                key={p.id}
                className="km-badge"
                style={{
                  background: p.id === playerId ? 'var(--terracotta-soft)' : 'var(--bg-subtle)',
                  color: p.id === playerId ? 'var(--terracotta)' : 'var(--ink)',
                  border: p.id === playerId ? '1px solid rgba(196, 75, 39, 0.28)' : '1px solid var(--border)',
                  padding: '0.34rem 0.72rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <span>
                  {p.id === room.hostPlayerId ? '👑 ' : ''}
                  {p.name}
                </span>
                {p.id !== playerId && (
                  <button
                    type="button"
                    onClick={() => handleKickPlayer(p.id)}
                    title={`Remover ${p.name}`}
                    aria-label={`Remover ${p.name}`}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: '0 0.1rem',
                      color: 'var(--ink-soft)',
                      cursor: 'pointer',
                      fontSize: '0.88rem',
                      lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>

        <div className="stack-xs">
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Como funciona
          </div>
          <BombRulesBox compact />
        </div>

        {error && <div style={{ color: 'var(--terracotta-dark)', fontWeight: 700, fontSize: '0.86rem' }}>{error}</div>}

        <button
          type="button"
          className="btn btn-terracotta btn-lg"
          onClick={handleStart}
          disabled={busy || room.players.length < 2}
        >
          💣 {room.players.length < 2 ? 'À espera de pelo menos 2 jogadores…' : 'Lançar a Bomba!'}
        </button>
      </div>
    );
  }

  // ==========================
  // 3. FINISHED SCREEN
  // ==========================
  if (room.status === 'finished') {
    const sorted = [...(room.players || [])].sort(
      (a, b) => Number(b.alive) - Number(a.alive) || b.wins - a.wins || b.totalPasses - a.totalPasses
    );
    const waWinText = `💣 Bomba Voltinha · Partida #${room.roundNumber}\n👑 Vencedor: ${room.winnerName || sorted[0]?.name}!\n${sorted
      .slice(0, 5)
      .map((p, i) => `${i + 1}. ${p.name} (${p.totalPasses} passes${p.rareSaves ? ` · ⚡${p.rareSaves}` : ''})`)
      .join('\n')}\nJoga grátis em https://voltinha.pt/?src=wa`;

    return (
      <div className="card stack-md" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '2.4rem', lineHeight: 1 }}>👑</div>
        <h2 style={{ fontSize: '1.45rem', margin: 0 }}>
          {room.winnerName ? `${room.winnerName} sobreviveu à Bomba!` : 'Fim da Partida!'}
        </h2>
        {room.lastEvent?.message && (
          <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', margin: 0 }}>{room.lastEvent.message}</p>
        )}

        <div className="stack-sm" style={{ textAlign: 'left' }}>
          {sorted.map((p, idx) => (
            <div
              key={p.id}
              className="row-between"
              style={{
                padding: '0.62rem 0.85rem',
                borderRadius: '12px',
                background: idx === 0 ? 'var(--terracotta-soft)' : 'var(--bg-subtle)',
                border: idx === 0 ? '1px solid rgba(196, 75, 39, 0.25)' : '1px solid var(--border)',
              }}
            >
              <strong>
                {idx === 0 ? '👑 ' : `${idx + 1}. `}
                {p.name} {p.id === playerId ? '(Tu)' : ''}
              </strong>
              <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                {p.totalPasses} passes {p.rareSaves > 0 ? `· ⚡${p.rareSaves}` : ''} · 🏆 {p.wins}
              </span>
            </div>
          ))}
        </div>

        <div className="stack-sm">
          <a
            href={`https://api.whatsapp.com/send?text=${encodeURIComponent(waWinText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-whatsapp"
          >
            <MessageCircle size={16} />
            Partilhar resultado no WhatsApp
          </a>
          <button type="button" className="btn btn-terracotta" onClick={handleStart} disabled={busy}>
            <RotateCcw size={16} />
            {busy ? 'A lançar…' : '💣 Nova Partida!'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLeave}>
            Sair da sala
          </button>
        </div>
      </div>
    );
  }

  // ==========================
  // 4. ACTIVE BOMB GAMEPLAY
  // ==========================
  const activePlayer = room.players.find((p) => p.id === room.activePlayerId);
  const aliveCount = (room.players || []).filter((p) => p.alive).length;
  const urgent = timeLeft <= 4;
  const maxSec = Math.max(1, room.currentTurnSec || room.baseSeconds || 12);
  const fusePct = Math.max(0, Math.min(100, (timeLeft / maxSec) * 100));

  return (
    <div className="stack-md">
      {/* Live players & hearts bar */}
      <div className="card" style={{ padding: '0.75rem 0.9rem' }}>
        <div className="row-between" style={{ marginBottom: '0.55rem', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-soft)', letterSpacing: '0.05em' }}>
            SALA {room.code} · {aliveCount} {aliveCount === 1 ? 'VIVO' : 'VIVOS'} · ❤️ = VIDAS
          </span>
          <div className="row" style={{ gap: '0.35rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowRules((v) => !v)}
              style={{ padding: '0.24rem 0.55rem', fontSize: '0.76rem', minHeight: '28px' }}
              title="Como funciona a Bomba"
            >
              <HelpCircle size={13} />
              Regras
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleLeave}
              style={{ padding: '0.24rem 0.6rem', fontSize: '0.76rem', minHeight: '28px' }}
            >
              Sair
            </button>
          </div>
        </div>
        {showRules && (
          <div style={{ marginBottom: '0.6rem' }}>
            <BombRulesBox compact />
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', justifyContent: 'center' }}>
          {room.players.map((p) => {
            const isActive = p.id === room.activePlayerId;
            return (
              <div
                key={p.id}
                style={{
                  padding: '0.32rem 0.66rem',
                  borderRadius: '999px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  border: isActive ? '1.5px solid var(--terracotta)' : '1px solid var(--border)',
                  background: !p.alive ? 'var(--bg-subtle)' : isActive ? 'var(--terracotta-soft)' : 'var(--surface)',
                  color: !p.alive ? 'var(--ink-soft)' : isActive ? 'var(--terracotta)' : 'var(--ink)',
                  textDecoration: !p.alive ? 'line-through' : 'none',
                }}
              >
                {isActive ? '💣 ' : ''}
                {p.name}{' '}
                <span>{p.alive ? '❤️'.repeat(p.lives) : '💀'}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Prompt + Bomb Countdown */}
      <div
        className="card stack-md"
        style={{
          borderColor: isMyTurn ? (urgent ? 'var(--danger)' : 'var(--terracotta)') : 'var(--border)',
          borderWidth: isMyTurn ? '1.5px' : '1px',
          background: 'var(--surface)',
        }}
      >
        <div className="row-between" style={{ gap: '0.5rem' }}>
          <span className="category-tag">
            {room.currentQuestion?.category || 'Bomba'} · Último sobrevivente
          </span>
          <span
            style={{
              fontWeight: 800,
              fontSize: '1.15rem',
              fontVariantNumeric: 'tabular-nums',
              color: urgent ? 'var(--danger)' : 'var(--ink)',
            }}
          >
            💣 {Math.ceil(timeLeft)}s
          </span>
        </div>

        {/* Minimalist 4px fuse countdown bar */}
        <div
          style={{
            height: '4px',
            borderRadius: '999px',
            background: 'var(--bg-subtle)',
            overflow: 'hidden',
            marginTop: '-0.35rem',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${fusePct}%`,
              background: urgent ? 'var(--danger)' : 'var(--terracotta)',
              transition: 'width 0.12s linear, background-color 0.2s ease',
            }}
          />
        </div>

        <h2 style={{ fontSize: '1.28rem', margin: 0 }}>{room.currentQuestion?.prompt}</h2>
        {room.currentQuestion?.ruleNote && (
          <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', margin: 0 }}>
            {room.currentQuestion.ruleNote}
          </p>
        )}

        {mePlayer && !mePlayer.alive ? (
          <div
            style={{
              padding: '0.85rem',
              borderRadius: '12px',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              textAlign: 'center',
              fontWeight: 600,
              fontSize: '0.9rem',
              color: 'var(--ink-muted)',
            }}
          >
            💀 Foste eliminado(a) — a assistir ao duelo final ({activePlayer?.name || '…'} tem a bomba).
          </div>
        ) : isMyTurn ? (
          <div className="stack-sm">
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--terracotta)' }}>
              A bomba está contigo — escreve uma resposta sem repetir:
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitGuess();
              }}
              style={{ display: 'flex', gap: '0.45rem' }}
            >
              <input
                ref={inputRef}
                className="input"
                placeholder="Escreve rápido…"
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                disabled={submitting}
                autoComplete="off"
                style={{ flex: 1, fontSize: '16px' }}
              />
              <button type="submit" className="btn btn-terracotta" disabled={submitting || !guess.trim()}>
                <Send size={16} />
              </button>
            </form>
            {feedback && (
              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--danger)' }}>
                {feedback.message}
                {(feedback.suggestions || []).length > 0 && (
                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                    {feedback.suggestions.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleSubmitGuess(sug)}
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              padding: '0.85rem',
              borderRadius: '12px',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              textAlign: 'center',
              fontWeight: 600,
              fontSize: '0.92rem',
              color: 'var(--ink-muted)',
            }}
          >
            A bomba está nas mãos de <strong style={{ color: 'var(--ink)' }}>{activePlayer?.name || '…'}</strong> — prepara a tua resposta.
          </div>
        )}

        {room.lastEvent?.message && (
          <div
            style={{
              fontSize: '0.84rem',
              fontWeight: 600,
              padding: '0.5rem 0.75rem',
              borderRadius: '10px',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              borderLeft: `3px solid ${
                room.lastEvent.type === 'boom'
                  ? 'var(--danger)'
                  : room.lastEvent.type === 'rare_pass'
                    ? 'var(--terracotta)'
                    : 'var(--olive)'
              }`,
              color: 'var(--ink)',
            }}
          >
            {room.lastEvent.message}
          </div>
        )}

        {(room.usedAnswers || []).length > 0 && (
          <div className="stack-xs">
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-soft)', fontWeight: 700 }}>
              Já ditas nesta ronda ({room.usedAnswers.length}):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
              {room.usedAnswers.slice(-14).map((ans) => (
                <span
                  key={ans}
                  style={{
                    fontSize: '0.78rem',
                    padding: '0.18rem 0.5rem',
                    borderRadius: '999px',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  {ans}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
