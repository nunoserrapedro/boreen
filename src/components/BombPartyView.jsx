import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Check, Lightbulb, Play, RotateCcw, Send, Users } from 'lucide-react';
import { apiFetch } from '../firebase.js';
import { localizeCategory, useI18n } from '../i18n/index.jsx';
import { playChime, playSoftReject } from '../utils/sound.js';
import { loadGuestNickname, saveGuestNickname } from '../utils/guestStorage.js';
import { trackEvent } from '../utils/analytics.js';
import { SheepClassicIcon, SheepJovemIcon } from './ModeIcons.jsx';
import { BombRooftopScene } from './PortugueseScenes.jsx';
import {
  BombAvatarIcon,
  MinimalistBombIcon,
  PastelDeNataLifeIcon,
  PixelMedalIcon,
  PixelStreakIcon,
  WhatsAppMark,
} from './VoltinhaArt.jsx';

const STORAGE_KEY = 'voltinha_bomb_room_v1';
const RECENT_PROMPTS_KEY = 'voltinha_bomb_seen_v1';

function loadRecentBombPrompts() {
  try {
    const raw = localStorage.getItem(RECENT_PROMPTS_KEY);
    const arr = JSON.parse(raw || '[]');
    return Array.isArray(arr) ? arr.slice(-55) : [];
  } catch {
    return [];
  }
}

function recordRecentBombPrompt(prompt) {
  const clean = String(prompt || '').trim();
  if (!clean) return;
  try {
    const prev = loadRecentBombPrompts();
    const next = [...prev.filter((p) => p !== clean), clean].slice(-55);
    localStorage.setItem(RECENT_PROMPTS_KEY, JSON.stringify(next));
  } catch {}
}

const BOMB_SHARDS = [
  { dx: '-46vw', dy: '-38vh', rot: '-260deg', color: '#FFD21E', size: 18, delay: 0 },
  { dx: '44vw', dy: '-36vh', rot: '250deg', color: '#FF5449', size: 20, delay: 10 },
  { dx: '-50vw', dy: '12vh', rot: '-190deg', color: '#FF8C1A', size: 16, delay: 15 },
  { dx: '48vw', dy: '16vh', rot: '210deg', color: '#FFD21E', size: 18, delay: 12 },
  { dx: '-28vw', dy: '-44vh', rot: '-310deg', color: '#E11D48', size: 20, delay: 5 },
  { dx: '26vw', dy: '-46vh', rot: '295deg', color: '#FFF066', size: 16, delay: 20 },
  { dx: '-40vw', dy: '42vh', rot: '-270deg', color: '#FF5449', size: 19, delay: 10 },
  { dx: '38vw', dy: '44vh', rot: '230deg', color: '#FF8C1A', size: 20, delay: 8 },
  { dx: '0vw', dy: '-48vh', rot: '180deg', color: '#FFFFFF', size: 15, delay: 0 },
  { dx: '-16vw', dy: '48vh', rot: '-195deg', color: '#FFD21E', size: 17, delay: 18 },
  { dx: '18vw', dy: '50vh', rot: '255deg', color: '#E11D48', size: 16, delay: 6 },
  { dx: '-54vw', dy: '-10vh', rot: '-330deg', color: '#FFFFFF', size: 14, delay: 25 },
  { dx: '54vw', dy: '-8vh', rot: '320deg', color: '#FFFFFF', size: 14, delay: 22 },
  { dx: '-22vw', dy: '-20vh', rot: '-145deg', color: '#FFF066', size: 22, delay: 0 },
  { dx: '20vw', dy: '-18vh', rot: '155deg', color: '#FF6B2B', size: 22, delay: 0 },
  { dx: '-26vw', dy: '24vh', rot: '-215deg', color: '#FFFFFF', size: 16, delay: 14 },
  { dx: '24vw', dy: '26vh', rot: '205deg', color: '#FFD21E', size: 18, delay: 10 },
  { dx: '-42vw', dy: '26vh', rot: '-265deg', color: '#E11D48', size: 17, delay: 28 },
  { dx: '42vw', dy: '-24vh', rot: '245deg', color: '#FFD21E', size: 15, delay: 26 },
  { dx: '-12vw', dy: '38vh', rot: '-165deg', color: '#FF8C1A', size: 17, delay: 18 },
  { dx: '12vw', dy: '-36vh', rot: '175deg', color: '#FF5449', size: 19, delay: 12 },
  { dx: '-34vw', dy: '4vh', rot: '-290deg', color: '#111827', size: 14, delay: 20 },
  { dx: '34vw', dy: '6vh', rot: '280deg', color: '#111827', size: 14, delay: 20 },
  { dx: '-8vw', dy: '-28vh', rot: '130deg', color: '#FFFFFF', size: 13, delay: 15 },
];

function playBombExplosionSound() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Deep sub-bass boom
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.5);
    oscGain.gain.setValueAtTime(0.36, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.56);

    // Filtered explosion blast + shatter crackle
    const bufferSize = Math.floor(ctx.sampleRate * 0.62);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.25);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.6);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.5, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.64);

    setTimeout(() => ctx.close().catch(() => {}), 750);
  } catch {
    // ignore if audio blocked
  }
}

function BombExplosionOverlay({ blast }) {
  if (!blast || typeof document === 'undefined') return null;
  const isElim = Boolean(blast.eliminated);
  return createPortal(
    <div className="bomb-fullscreen-blast" aria-hidden="true">
      <div className="bomb-screen-flash" />
      {/* Full-screen shatter crack lines */}
      <svg className="bomb-shatter-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        <g stroke="#FFFFFF" strokeWidth="0.55" fill="none" strokeLinecap="square">
          <polyline points="50,50 42,35 28,22 10,8" />
          <polyline points="50,50 61,34 78,18 94,4" />
          <polyline points="50,50 66,46 84,54 100,62" />
          <polyline points="50,50 58,68 72,82 88,98" />
          <polyline points="50,50 41,66 26,84 12,100" />
          <polyline points="50,50 32,54 14,48 0,40" />
          <polyline points="50,50 48,26 52,12 46,0" />
          <polyline points="50,50 53,74 47,89 52,100" />
          <polyline points="42,35 55,28 61,34 68,46 58,68 41,66 32,54 42,35" strokeWidth="0.38" opacity="0.85" />
          <polyline points="28,22 48,14 78,18 84,54 72,82 26,84 14,48 28,22" strokeWidth="0.28" opacity="0.65" />
        </g>
      </svg>
      <div className="bomb-origin-burst" style={{ left: '50%', top: '48%' }}>
        <span className="bomb-ring-mega bomb-ring-1" />
        <span className="bomb-ring-mega bomb-ring-2" />
        <span className="bomb-ring-mega bomb-ring-3" />
        {BOMB_SHARDS.map((p, idx) => (
          <span
            key={idx}
            className="bomb-debris-pixel"
            style={{
              '--dx': p.dx,
              '--dy': p.dy,
              '--rot': p.rot,
              background: p.color,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDelay: `${p.delay}ms`,
            }}
          />
        ))}
      </div>
      {blast.playerName && (
        <div className="bomb-mega-boom">
          <div className="bomb-mega-sub" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            {isElim ? (
              <span>{blast.playerName} · Eliminado</span>
            ) : (
              <>
                <span>{blast.playerName} · -1</span>
                <PastelDeNataLifeIcon alive size={16} />
              </>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}

const BOMB_RULES = [
  {
    kind: 'nata',
    title: '3 Pastéis de Nata · Último sobrevivente',
    text: 'Cada jogador começa com 3 pastéis de nata (vidas). Não há número fixo de rondas — se o tempo acabar contigo, perdes 1 vida (0 = eliminado).',
  },
  {
    kind: 'bomb',
    title: '20 segundos · Passa sem repetir',
    text: 'Escreve uma resposta válida para passar a bomba. Cada passe encurta o tempo (-0,5s até 8s) e não podes repetir respostas.',
  },
  {
    kind: 'streak',
    title: 'Só um Lince (100 km) recupera +1 nata',
    text: 'Não recuperas vidas com respostas normais — só uma resposta raríssima de Lince (100 km) devolve 1 Pastel de Nata (até ao máximo de 3).',
  },
  {
    kind: 'round',
    title: 'Nova pergunta após cada explosão',
    text: 'Sempre que a bomba explode, muda a categoria e a bomba passa ao próximo jogador vivo.',
  },
];

function BombRuleIcon({ kind }) {
  if (kind === 'nata') return <PastelDeNataLifeIcon alive size={16} />;
  if (kind === 'bomb') return <MinimalistBombIcon size={32} className="bomb-rule-sprite" />;
  if (kind === 'streak') return <PixelStreakIcon size={16} />;
  return <RotateCcw size={16} style={{ color: 'var(--azulejo)', flexShrink: 0 }} />;
}

function BombRulesBox({ compact = false }) {
  return (
    <div className={`bomb-rules-flat ${compact ? 'compact' : ''}`}>
      {BOMB_RULES.map((r) => (
        <div key={r.title} className="bomb-rules-row">
          <span className="bomb-rules-icon">
            <BombRuleIcon kind={r.kind} />
          </span>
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

const AVATAR_KEY = 'voltinha_pt_avatar_v1';

const PT_AVATARS = [
  { icon: 'classic', label: '4 Latas' },
  { icon: 'tram28', label: 'Elétrico' },
  { icon: 'vespa', label: 'Famel' },
  { icon: '2cv', label: '2CV' },
  { icon: 'casal_boss', label: 'Casal' },
  { icon: 'cestos', label: 'Cestos' },
  { icon: 'umm', label: 'UMM' },
  { icon: 'f1', label: 'Fafe' },
  { icon: 'caravela', label: 'Caravela' },
  { icon: 'rocket', label: 'Santa Cruz' },
];

function loadSavedAvatar() {
  try {
    const saved = localStorage.getItem(AVATAR_KEY);
    if (saved && PT_AVATARS.some((a) => a.icon === saved)) return saved;
  } catch {}
  return 'vespa';
}

function saveAvatar(icon) {
  try {
    localStorage.setItem(AVATAR_KEY, icon);
  } catch {}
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

const BOMB_CLIENT_KEY = 'voltinha_bomb_client_id_v1';
const BOMB_TABLES_KEY = 'voltinha_bomb_tables_v1';

function getBombClientId() {
  try {
    let id = localStorage.getItem(BOMB_CLIENT_KEY);
    if (!id) {
      id = `bc_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      localStorage.setItem(BOMB_CLIENT_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

function loadSavedBombTables() {
  try {
    const raw = localStorage.getItem(BOMB_TABLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((t) => t && typeof t.code === 'string' && t.code.length >= 4).slice(0, 5);
  } catch {
    return [];
  }
}

function upsertSavedBombTable(room) {
  if (!room?.code) return loadSavedBombTables();
  try {
    const prev = loadSavedBombTables().filter((t) => t.code !== room.code);
    const entry = {
      code: room.code,
      division: room.division || 'sub15',
      totalGames: room.totalGames || 0,
      players: (room.players || []).map((p) => ({
        name: p.name,
        wins: p.wins || 0,
        gamesPlayed: p.gamesPlayed || 0,
      })),
      updatedAt: Date.now(),
    };
    const next = [entry, ...prev].slice(0, 5);
    localStorage.setItem(BOMB_TABLES_KEY, JSON.stringify(next));
    return next;
  } catch {
    return loadSavedBombTables();
  }
}

function removeSavedBombTable(code) {
  try {
    const next = loadSavedBombTables().filter((t) => t.code !== code);
    localStorage.setItem(BOMB_TABLES_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export default function BombPartyView({ initialCode = '', profile }) {
  const { isEn, lang } = useI18n();
  const normInitial = String(initialCode || '').trim().toUpperCase();
  const saved = loadSavedBombSession();
  const [savedTables, setSavedTables] = useState(() => loadSavedBombTables());
  const canResumeSaved = Boolean(saved?.code && saved?.playerId && (!normInitial || saved.code === normInitial));
  const [roomCode, setRoomCode] = useState(canResumeSaved ? saved.code : '');
  const [playerId, setPlayerId] = useState(canResumeSaved ? saved.playerId : '');
  const [room, setRoom] = useState(null);

  // Create / Join form state
  const [nickname, setNickname] = useState(() =>
    String(profile?.nickname || loadGuestNickname() || '').replace(/\s+/g, ' ').trim().slice(0, 12)
  );
  const nicknameTouchedRef = useRef(false);
  const [avatar, setAvatar] = useState(() => loadSavedAvatar());
  const [joinCode, setJoinCode] = useState(normInitial || '');
  const [division, setDivision] = useState('sub15'); // Default Jovem Sub-15 for instant teen/family energy!
  const [baseSeconds] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [entryTab, setEntryTab] = useState(normInitial ? 'join' : 'create');
  const [boomBlast, setBoomBlast] = useState(null);

  // Sync signed-in profile nickname if it arrives after mount and user hasn't typed yet
  useEffect(() => {
    if (nicknameTouchedRef.current) return;
    const profNick = String(profile?.nickname || '').replace(/\s+/g, ' ').trim().slice(0, 12);
    if (profNick && !nickname) {
      setNickname(profNick);
    }
  }, [profile?.nickname, nickname]);

  // Active gameplay state
  const [guess, setGuess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [timeLeft, setTimeLeft] = useState(20);
  const clockOffsetRef = useRef(0);
  const inputRef = useRef(null);
  const lastEventAtRef = useRef(0);
  const timeoutPolledForRef = useRef(0);

  const isMyTurn = Boolean(room?.status === 'playing' && room?.activePlayerId === playerId);
  const mePlayer = (room?.players || []).find((p) => p.id === playerId) || null;

  // Trigger dramatic full-screen shake + shatter + explosion on every fresh BOOM event!
  useEffect(() => {
    const ev = room?.lastEvent;
    if (!ev?.at || ev.at === lastEventAtRef.current) return;
    lastEventAtRef.current = ev.at;

    // Ignore stale events older than 8s when first joining/reloading a room
    const serverNow = Date.now() + clockOffsetRef.current;
    if (serverNow - ev.at > 8000) return;

    if (ev.type === 'boom') {
      const eliminated = /eliminado|💀/i.test(ev.message || '');
      playBombExplosionSound();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate([70, 30, 120]);
        } catch {}
      }
      document.body.classList.remove('bomb-screen-shake');
      // Force reflow so rapid consecutive shakes re-trigger cleanly
      void document.body.offsetWidth;
      document.body.classList.add('bomb-screen-shake');
      setBoomBlast({ at: ev.at, playerName: ev.playerName || '', eliminated });
      const t1 = setTimeout(() => document.body.classList.remove('bomb-screen-shake'), 560);
      const t2 = setTimeout(() => setBoomBlast(null), 820);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    } else if (ev.type === 'rare_pass') {
      playChime(100, true);
    } else if (ev.type === 'pass') {
      playChime(40, true);
    }
    return undefined;
  }, [room?.lastEvent?.at]);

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
        const q = lang === 'en' ? '?lang=en' : '';
        const res = await apiFetch(`/api/bomb/${encodeURIComponent(roomCode)}${q}`);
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
  }, [roomCode, playerId, lang]);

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
        const q = lang === 'en' ? '?lang=en' : '';
        apiFetch(`/api/bomb/${encodeURIComponent(roomCode)}${q}`)
          .then((res) => {
            if (res?.room) setRoom(res.room);
          })
          .catch(() => {});
      }
    };
    tick();
    const iv = setInterval(tick, 100);
    return () => clearInterval(iv);
  }, [room?.status, room?.turnEndsAtMs, roomCode, lang]);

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

  // Remember seen prompts locally so consecutive rooms never repeat the same questions
  useEffect(() => {
    if (room?.currentQuestion?.prompt) {
      recordRecentBombPrompt(room.currentQuestion.prompt);
    }
  }, [room?.currentQuestion?.prompt]);

  async function handleCreate(e) {
    e.preventDefault();
    const clean = nickname.replace(/\s+/g, ' ').trim().slice(0, 12);
    if (clean.length < 2) {
      setError('Escreve a tua alcunha (mínimo 2 letras).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      saveGuestNickname(clean);
      saveAvatar(avatar);
      const res = await apiFetch('/api/bomb/create', {
        method: 'POST',
        body: JSON.stringify({
          nickname: clean,
          avatar,
          clientId: getBombClientId(),
          division,
          baseSeconds,
          startingLives: 3,
          recentPrompts: loadRecentBombPrompts(),
        }),
      });
      setPlayerId(res.playerId);
      setRoomCode(res.room.code);
      setRoom(res.room);
      saveBombSession({ code: res.room.code, playerId: res.playerId, nickname: clean });
      trackEvent('bomb_room_created', { mode: division });
    } catch (err) {
      setError(err.message || 'Erro ao criar sala Bomba.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (room?.code) {
      setSavedTables(upsertSavedBombTable(room));
    }
  }, [room]);

  async function handleQuickRejoin(targetCode) {
    const code = String(targetCode || '').trim().toUpperCase();
    const clean =
      nickname.replace(/\s+/g, ' ').trim().slice(0, 12) ||
      String(profile?.nickname || '').replace(/\s+/g, ' ').trim().slice(0, 12);
    if (clean.length < 2) {
      setJoinCode(code);
      setEntryTab('join');
      setError('Escreve a tua alcunha (mínimo 2 letras) para voltar à mesa.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      saveGuestNickname(clean);
      saveAvatar(avatar);
      const res = await apiFetch(`/api/bomb/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        body: JSON.stringify({ nickname: clean, avatar, clientId: getBombClientId() }),
      });
      setPlayerId(res.playerId);
      setRoomCode(res.room.code);
      setRoom(res.room);
      saveBombSession({ code: res.room.code, playerId: res.playerId, nickname: clean });
      trackEvent('bomb_room_joined', { mode: res.room.division });
    } catch (err) {
      if (String(err?.message || '').includes('não encontrada') || String(err?.message || '').includes('expirou')) {
        setSavedTables(removeSavedBombTable(code));
      }
      setError(err.message || 'Não foi possível voltar à mesa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin(e) {
    e.preventDefault();
    const clean = nickname.replace(/\s+/g, ' ').trim().slice(0, 12);
    const code = joinCode.trim().toUpperCase();
    if (clean.length < 2 || code.length < 4) {
      setError('Preenche o código da sala e a tua alcunha.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      saveGuestNickname(clean);
      saveAvatar(avatar);
      const res = await apiFetch(`/api/bomb/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        body: JSON.stringify({ nickname: clean, avatar, clientId: getBombClientId() }),
      });
      setPlayerId(res.playerId);
      setRoomCode(res.room.code);
      setRoom(res.room);
      saveBombSession({ code: res.room.code, playerId: res.playerId, nickname: clean });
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
  // 1. CREATE / JOIN SCREEN (Ultra-clean, 50% lighter density)
  // ==========================
  if (!room) {
    const activeTab = joinCode && normInitial ? 'join' : entryTab;
    return (
      <div className="bomb-stage-wrap">
        <div className="bomb-stage-hud" style={{ paddingTop: '0.2rem' }}>
          <h1 style={{ fontSize: '1.45rem', margin: 0, letterSpacing: '-0.02em', lineHeight: 1.15 }}>Bomba Voltinha</h1>
          <button
            type="button"
            className="krillion-link-btn"
            onClick={() => setShowRules((v) => !v)}
          >
            {showRules ? 'Fechar' : 'Como jogar'}
          </button>
        </div>

        {showRules && <BombRulesBox compact />}

        <BombRooftopScene subtitle="2–10 amigos · 3 vidas · 20s" />

        {savedTables.length > 0 && (
          <section className="card stack-sm" style={{ padding: '0.85rem 1rem' }}>
            <div className="row-between" style={{ gap: '0.5rem' }}>
              <strong style={{ fontSize: '0.9rem', color: 'var(--ink)' }}>
                As tuas Mesas da Bomba
              </strong>
              <span style={{ fontSize: '0.74rem', color: 'var(--ink-soft)' }}>
                Placar guardado
              </span>
            </div>
            <div className="stack-xs">
              {savedTables.map((t) => {
                const topScores = [...(t.players || [])]
                  .sort((a, b) => (b.wins || 0) - (a.wins || 0))
                  .slice(0, 4)
                  .map((p) => `${p.name} ${p.wins || 0}`)
                  .join(' · ');
                return (
                  <div
                    key={t.code}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.5rem 0.65rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '0.86rem', letterSpacing: '0.06em', fontVariantNumeric: 'tabular-nums' }}>
                          {t.code}
                        </strong>
                        <span style={{ fontSize: '0.72rem', color: 'var(--ink-soft)' }}>
                          {t.division === 'sub15' ? 'Júnior' : 'Clássico'}
                          {t.totalGames > 0 ? ` · ${t.totalGames} ${t.totalGames === 1 ? 'jogo' : 'jogos'}` : ''}
                        </span>
                      </div>
                      {topScores && (
                        <div
                          style={{
                            fontSize: '0.76rem',
                            color: 'var(--ink-muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {topScores}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
                        onClick={() => handleQuickRejoin(t.code)}
                        disabled={busy}
                      >
                        Voltar →
                      </button>
                      <button
                        type="button"
                        className="duel-dismiss-btn"
                        aria-label={`Remover mesa ${t.code}`}
                        title="Remover da lista"
                        onClick={() => setSavedTables(removeSavedBombTable(t.code))}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {error && (
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--danger)', padding: '0 0.25rem' }}>
            {error}
          </div>
        )}

        <section className="bomb-setup-flat stack-sm">
          <div className="stack-xs">
            <label
              htmlFor="bomb-nick-input"
              style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink)' }}
            >
              O teu nome
            </label>
            <input
              id="bomb-nick-input"
              className="input"
              placeholder="Alcunha (máx. 10 letras)"
              value={nickname}
              onChange={(e) => {
                nicknameTouchedRef.current = true;
                setNickname(e.target.value.slice(0, 12));
              }}
              maxLength={12}
              required
            />
          </div>

          <div className="pt-avatar-grid pt-avatar-grid-compact" role="radiogroup" aria-label="Avatar português">
            {PT_AVATARS.map((a) => {
              const selected = avatar === a.icon;
              return (
                <button
                  key={a.label}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={a.label}
                  className={`pt-avatar-tile pt-avatar-tile-round ${selected ? 'selected' : ''}`}
                  onClick={() => {
                    setAvatar(a.icon);
                    saveAvatar(a.icon);
                  }}
                  title={a.label}
                >
                  <BombAvatarIcon avatar={a.icon} size={40} />
                  <span className="pt-avatar-micro-label">{a.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mode-toggle-bar" role="tablist" aria-label="Criar ou Entrar na Bomba">
            <button
              type="button"
              className={`mode-toggle-btn ${activeTab === 'create' ? 'active' : ''}`}
              onClick={() => setEntryTab('create')}
            >
              Criar Sala
            </button>
            <button
              type="button"
              className={`mode-toggle-btn ${activeTab === 'join' ? 'active' : ''}`}
              onClick={() => setEntryTab('join')}
            >
              Entrar
            </button>
          </div>

          {activeTab === 'create' ? (
            <form className="stack-sm" onSubmit={handleCreate}>
              <div className="mode-toggle-bar" role="tablist" aria-label="Temas da Bomba">
                <button
                  type="button"
                  className={`mode-toggle-btn sub15 ${division === 'sub15' ? 'active' : ''}`}
                  onClick={() => setDivision('sub15')}
                >
                  <SheepJovemIcon size={19} />
                  Júnior
                </button>
                <button
                  type="button"
                  className={`mode-toggle-btn ${division === 'classic' ? 'active' : ''}`}
                  onClick={() => setDivision('classic')}
                >
                  <SheepClassicIcon size={19} />
                  Clássico
                </button>
              </div>

              <button type="submit" className="btn btn-terracotta btn-lg" disabled={busy}>
                <Play size={15} />
                {busy ? 'A criar…' : 'Criar Sala'}
              </button>
            </form>
          ) : (
            <form className="stack-sm" onSubmit={handleJoin}>
              <input
                id="bomb-code-input"
                className="input"
                placeholder="Código da sala (ex: BM4K9P)"
                aria-label="Código da sala"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                maxLength={8}
                required
                style={{
                  letterSpacing: joinCode ? '0.16em' : 'normal',
                  fontWeight: joinCode ? 800 : 500,
                  textTransform: joinCode ? 'uppercase' : 'none',
                  textAlign: 'center',
                }}
              />
              <button type="submit" className="btn btn-terracotta btn-lg" disabled={busy}>
                <Users size={15} />
                {busy ? 'A entrar…' : 'Entrar na Sala'}
              </button>
            </form>
          )}
        </section>
      </div>
    );
  }

  // ==========================
  // 2. LOBBY SCREEN
  // ==========================
  const inviteUrl = `https://voltinha.pt/?bomba=${room.code}${isEn ? '&lang=en' : ''}`;
  const waInviteHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    isEn
      ? `💣 Join my Voltinha Bomb table (${room.division === 'sub15' ? 'Junior' : 'Classic'})!\nCode: ${room.code}\n${inviteUrl}`
      : `💣 Entra na minha Bomba Voltinha (${room.division === 'sub15' ? 'Júnior' : 'Clássico'})!\nCódigo: ${room.code}\n${inviteUrl}`
  )}`;

  if (room.status === 'lobby') {
    return (
      <section className="bomb-lobby-flat stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
          <span className="category-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <MinimalistBombIcon size={32} className="bomb-inline-sprite" />
            <span>
              {isEn
                ? `BOMB TABLE · ${room.division === 'sub15' ? 'JUNIOR' : 'CLASSIC'}`
                : `SALA BOMBA · ${room.division === 'sub15' ? 'JÚNIOR' : 'CLÁSSICO'}`}
            </span>
          </span>
          <div className="row" style={{ gap: '0.55rem' }}>
            <button
              type="button"
              className="krillion-link-btn"
              onClick={() => setShowRules((v) => !v)}
            >
              {showRules ? (isEn ? 'Hide rules' : 'Fechar regras') : (isEn ? 'How to play' : 'Como jogar')}
            </button>
            <button type="button" className="krillion-link-btn" onClick={handleLeave}>
              {isEn ? 'Leave' : 'Sair'}
            </button>
          </div>
        </div>

        {showRules && <BombRulesBox compact />}

        <div style={{ textAlign: 'center', padding: '0.25rem 0' }}>
          <div
            style={{
              fontSize: '0.72rem',
              color: 'var(--ink-muted)',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            <span>Código da Sala · 3</span>
            <PastelDeNataLifeIcon alive size={16} />
            <span>· 20s</span>
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: 800, letterSpacing: '0.16em', color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
            {room.code}
          </div>
          <div className="row" style={{ justifyContent: 'center', gap: '0.65rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
            <a
              href={waInviteHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-whatsapp btn-sm"
            >
              <WhatsAppMark size={15} />
              Convidar no WhatsApp
            </a>
            <button
              type="button"
              className="krillion-link-btn"
              onClick={() => {
                navigator.clipboard?.writeText(inviteUrl);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 2000);
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
            >
              {copiedCode ? <Check size={14} /> : <Copy size={14} />}
              {copiedCode ? 'Link copiado' : 'Copiar link'}
            </button>
          </div>
        </div>

        <div className="stack-sm">
          <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
            Jogadores na sala ({room.players.length}/10)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {room.players.map((p) => (
              <span
                key={p.id}
                className="km-badge"
                style={{
                  background: p.id === playerId ? 'var(--terracotta-soft)' : 'var(--surface)',
                  color: p.id === playerId ? 'var(--terracotta)' : 'var(--ink)',
                  border: p.id === playerId ? '1px solid rgba(232, 80, 43, 0.35)' : '1px solid var(--border)',
                  padding: '0.3rem 0.65rem',
                  fontSize: '0.84rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <BombAvatarIcon avatar={p.avatar || '🐓'} size={32} className="bomb-chip-avatar" />
                  <span>{p.name}</span>
                  {p.id === room.hostPlayerId && (
                    <span className="ranking-guest-tag">Anfitrião</span>
                  )}
                </span>
                {room.hostPlayerId === playerId && p.id !== playerId && (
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
                      fontSize: '0.9rem',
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

        {error && <div style={{ color: 'var(--terracotta-dark)', fontWeight: 700, fontSize: '0.84rem' }}>{error}</div>}

        {room.hostPlayerId === playerId ? (
          <button
            type="button"
            className="btn btn-terracotta btn-lg"
            onClick={handleStart}
            disabled={busy || room.players.length < 2}
          >
            <MinimalistBombIcon size={32} className="bomb-btn-sprite" />
            <span>{room.players.length < 2 ? 'À espera de pelo menos 2 jogadores…' : 'Lançar a Bomba!'}</span>
          </button>
        ) : (
          <div
            style={{
              textAlign: 'center',
              fontSize: '0.86rem',
              color: 'var(--ink-muted)',
              padding: '0.6rem 0.75rem',
              borderTop: '1px solid var(--border)',
              fontWeight: 600,
            }}
          >
            À espera que {(room.players || []).find((p) => p.id === room.hostPlayerId)?.name || 'o anfitrião'} lance a Bomba…
          </div>
        )}
      </section>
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
      .map((p, i) => `${i + 1}. ${p.avatar || '🐓'} ${p.name} (${p.totalPasses} ${p.totalPasses === 1 ? 'passe' : 'passes'}${p.rareSaves ? ` · ⚡${p.rareSaves}` : ''})`)
      .join('\n')}\nJoga grátis em https://voltinha.pt/?src=wa`;

    return (
      <>
        <BombExplosionOverlay blast={boomBlast} />
        <section className="bomb-finished-flat stack-md" style={{ textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <PixelMedalIcon rank={1} />
          </div>
          <h2 style={{ fontSize: '1.35rem', margin: 0 }}>
            {room.winnerName ? `${room.winnerName} sobreviveu à Bomba!` : 'Fim da Partida!'}
          </h2>
          {room.lastEvent?.message && (
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', margin: 0 }}>{room.lastEvent.message}</p>
          )}

          <div className="bomb-standings-flat" style={{ textAlign: 'left' }}>
            <div className="row-between" style={{ padding: '0 0.25rem 0.45rem', fontSize: '0.76rem', color: 'var(--ink-soft)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              <span>Placar acumulado · Mesa {room.code}</span>
              <span>{room.totalGames || room.roundNumber || 1} {(room.totalGames || room.roundNumber || 1) === 1 ? 'jogo' : 'jogos'}</span>
            </div>
            {sorted.map((p, idx) => (
              <div
                key={p.id}
                className={`bomb-standing-row ${idx === 0 ? 'winner' : ''}`}
              >
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
                  <span style={{ width: '32px', display: 'inline-flex', justifyContent: 'center', flexShrink: 0 }}>
                    {idx < 3 ? <PixelMedalIcon rank={idx + 1} /> : `${idx + 1}.`}
                  </span>
                  <BombAvatarIcon avatar={p.avatar || '🐓'} size={32} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.name} {p.id === playerId ? '(Tu)' : ''}
                  </span>
                </strong>
                <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                  <span>
                    <strong style={{ color: 'var(--ink)' }}>{p.wins}V</strong>/{p.gamesPlayed || room.totalGames || 1}J
                  </span>
                  <span>· {p.totalPasses} {p.totalPasses === 1 ? 'passe' : 'passes'}</span>
                  {p.rareSaves > 0 && (
                    <>
                      <span>·</span>
                      <PixelStreakIcon size={16} />
                      <span>{p.rareSaves}</span>
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>

          {Array.isArray(room.matchHistory) && room.matchHistory.length > 1 && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: '0.35rem',
                fontSize: '0.74rem',
                color: 'var(--ink-muted)',
              }}
            >
              {room.matchHistory.slice(-6).map((m, i) => (
                <span
                  key={`${m.round}-${i}`}
                  style={{
                    padding: '0.18rem 0.5rem',
                    borderRadius: '999px',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                  }}
                >
                  #{m.round} <strong>{m.winnerName || '—'}</strong>
                </span>
              ))}
            </div>
          )}

          <div className="stack-sm">
            {(room.players || []).some((p) => p.id === playerId) ? (
              <button type="button" className="btn btn-terracotta btn-lg" onClick={handleStart} disabled={busy}>
                <RotateCcw size={16} />
                {busy ? 'A lançar…' : 'Nova Partida nesta Mesa'}
              </button>
            ) : (
              <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                À espera da próxima partida…
              </div>
            )}
            <div className="row" style={{ justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(waWinText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="krillion-link-btn"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', color: '#128C7E' }}
              >
                <WhatsAppMark size={15} />
                Partilhar no WhatsApp
              </a>
              <button type="button" className="krillion-link-btn" onClick={handleLeave}>
                Sair da sala
              </button>
            </div>
          </div>
        </section>
      </>
    );
  }

  // ==========================
  // 4. ACTIVE BOMB GAMEPLAY (Apple-Minimalist Game Stage)
  // ==========================
  const activePlayer = room.players.find((p) => p.id === room.activePlayerId);
  const aliveCount = (room.players || []).filter((p) => p.alive).length;
  const urgent = timeLeft <= 4;
  const maxSec = Math.max(1, room.currentTurnSec || room.baseSeconds || 20);
  const fusePct = Math.max(0, Math.min(100, (timeLeft / maxSec) * 100));
  const ringR = 38;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - fusePct / 100);

  return (
    <div className="bomb-stage-wrap">
      <BombExplosionOverlay blast={boomBlast} />

      {/* 1. Borderless 1-line top HUD */}
      <div className="bomb-stage-hud">
        <span className="bomb-hud-meta">
          {room.code} · {aliveCount} {aliveCount === 1 ? 'vivo' : 'vivos'}
        </span>
        <div className="bomb-hud-actions">
          <button
            type="button"
            className="krillion-link-btn"
            onClick={() => setShowRules((v) => !v)}
          >
            {showRules ? 'Fechar' : 'Regras'}
          </button>
          <span className="bomb-hud-sep" aria-hidden="true">·</span>
          <button
            type="button"
            className="krillion-link-btn"
            onClick={handleLeave}
          >
            Sair
          </button>
        </div>
      </div>

      {showRules && <BombRulesBox compact />}

      {/* 2. Compact player strip (no outer card box) */}
      <div className="bomb-players-strip">
        {room.players.map((p) => {
          const isActive = p.id === room.activePlayerId;
          return (
            <div
              key={p.id}
              className={`bomb-player-chip ${isActive ? 'active' : ''} ${!p.alive ? 'dead' : ''}`}
            >
              {isActive && <span className="bomb-chip-dot" aria-hidden="true" />}
              <BombAvatarIcon avatar={p.avatar || '🐓'} size={32} className="bomb-chip-avatar" />
              <span className="bomb-chip-name">{p.name}</span>
              <span
                className="bomb-chip-hearts"
                aria-label={`${p.lives} pastéis de nata`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}
              >
                {p.alive
                  ? Array.from({ length: room.startingLives || 3 }).map((_, idx) => (
                      <PastelDeNataLifeIcon key={idx} alive={idx < p.lives} size={16} />
                    ))
                  : '✕'}
              </span>
            </div>
          );
        })}
      </div>

      {/* 3. Single Hero Stage Card (zero nested boxes) */}
      <div className={`card bomb-hero-stage ${isMyTurn ? 'my-turn' : ''} ${urgent ? 'is-urgent' : ''}`}>
        <div className="bomb-stage-cat">
          {localizeCategory(room.currentQuestion?.category || (isEn ? 'Bomb' : 'Bomba'), lang)}
        </div>

        <h2 className="bomb-stage-prompt">
          {isEn
            ? room.currentQuestion?.promptEn || room.currentQuestion?.prompt
            : room.currentQuestion?.prompt}
        </h2>
        {(room.currentQuestion?.ruleNoteEn || room.currentQuestion?.ruleNote) && (
          <p className="bomb-stage-hint">
            {isEn
              ? room.currentQuestion?.ruleNoteEn || room.currentQuestion?.ruleNote
              : room.currentQuestion?.ruleNote}
          </p>
        )}
        {room.currentQuestion?.suggestedBy && (
          <span className="author-credit-chip" style={{ alignSelf: 'center', marginBottom: '0.35rem' }}>
            <Lightbulb size={13} />
            {isEn
              ? `Question suggested by ${room.currentQuestion.suggestedBy}`
              : `Pergunta sugerida por ${room.currentQuestion.suggestedBy}`}
          </span>
        )}

        {/* Centerpiece: Animated Circular Fuse Dial */}
        <div className={`bomb-dial-wrap ${urgent ? 'urgent' : ''} ${isMyTurn ? 'mine' : ''}`}>
          <svg className="bomb-dial-svg" viewBox="0 0 88 88" aria-hidden="true">
            <circle className="bomb-dial-track" cx="44" cy="44" r={ringR} />
            <circle
              className="bomb-dial-prog"
              cx="44"
              cy="44"
              r={ringR}
              strokeDasharray={ringC}
              strokeDashoffset={ringOffset}
            />
          </svg>
          <div className="bomb-dial-core">
            <span className="bomb-dial-sec">{Math.ceil(timeLeft)}</span>
            <span className="bomb-dial-unit">seg</span>
          </div>
        </div>

        {/* Turn Interaction */}
        {mePlayer && !mePlayer.alive ? (
          <p className="bomb-status-line">
            Eliminado · a bomba está com <strong>{activePlayer?.name || '…'}</strong>
          </p>
        ) : isMyTurn ? (
          <div className="bomb-turn-input-wrap">
            <div className="bomb-turn-label">É a tua vez — passa a bomba!</div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitGuess();
              }}
              className="bomb-input-row"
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
                <Send size={15} />
              </button>
            </form>
            {feedback && (
              <div className="bomb-feedback-line">
                {feedback.message}
                {(feedback.suggestions || []).length > 0 && (
                  <div className="bomb-sugs-row">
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
          <p className="bomb-status-line">
            Com <strong>{activePlayer?.name || '…'}</strong> · prepara a tua resposta
          </p>
        )}

        {/* Hairline footer: last pass + used words (no extra cards) */}
        {(room.lastEvent?.message || (room.usedAnswers || []).length > 0) && (
          <div className="bomb-stage-footer">
            {room.lastEvent?.message && (
              <div className={`bomb-event-ticker type-${room.lastEvent.type || 'pass'}`}>
                {room.lastEvent.message}
              </div>
            )}
            {(room.usedAnswers || []).length > 0 && (
              <div className="bomb-used-row">
                <span className="bomb-used-label">Já ditas:</span>
                {room.usedAnswers.slice(-12).map((ans) => (
                  <span key={ans} className="bomb-used-chip">{ans}</span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
