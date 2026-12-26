import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Flame,
  Globe,
  MapPin,
  MessageCircle,
  Plus,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../firebase.js';
import { VOLTINHA_SHARE_SLOGAN, getWhatsAppHref } from './ViralShareAndDuel.jsx';
import { trackEvent } from '../utils/analytics.js';
import { SheepClassicIcon, SheepJovemIcon } from './ModeIcons.jsx';
import {
  getPersistentGuestId,
  loadGuestNickname,
  loadGuestRuns,
  saveGuestNickname,
} from '../utils/guestStorage.js';
import DistrictBattleCard from './DistrictBattleCard.jsx';
import { GARAGE_AVATARS, TROPHY_BADGES, getAvatarById } from '../data/garage.js';
import { GarageVehicleSvg, TrophyBadgeIcon, PixelLockIcon, PixelMedalIcon } from './VoltinhaArt.jsx';
import { DouroRankingScene } from './PortugueseScenes.jsx';

const SUBTAB_KEY = 'voltinha_leagues_subtab_v1';

function getLeagueInviteUrl(code) {
  const origin =
    typeof window !== 'undefined' && window.location.hostname.includes('voltinha.pt')
      ? 'https://voltinha.pt'
      : typeof window !== 'undefined'
        ? window.location.origin
        : 'https://voltinha.pt';
  return `${origin}/?liga=${code}`;
}

const LEAGUE_CATEGORIES = [
  'Vida Portuguesa',
  'Geografia',
  'Música & Entretenimento',
  'História',
  'Desporto',
  'Cultura & Língua',
  'Cultura Geral',
];

const SPECIAL_PACKS = [
  { id: 'vinhos-01', label: '🍷 Vinhos, Castas & Mesa' },
  { id: 'praias-01', label: '🏖️ Praias de Portugal' },
  { id: 'natal-01', label: '🎄 Natal & Consoada' },
];

const NUDGE_OPTIONS = [
  { type: 'clap', emoji: '👏', label: 'Boa!' },
  { type: 'fire', emoji: '🔥', label: 'Máquina!' },
  { type: 'crown', emoji: '👑', label: 'Lenda!' },
  { type: 'turtle', emoji: '🐢', label: 'Devagar…' },
  { type: 'clown', emoji: '🤡', label: 'A sério?!' },
];

function getLeagueWhatsAppHref(leagueName, code, focusLabel = '') {
  const link = getLeagueInviteUrl(code);
  const themeLine = focusLabel && !focusLabel.includes('Todas') ? `\nTema: ${focusLabel}` : '';
  const text = `🏆 Entra na minha liga "${leagueName}" na Voltinha!${themeLine}\nQuanto mais rara a resposta, mais longe viajas por Portugal! 🧭\nCódigo: ${code}\n${link}`;
  return getWhatsAppHref(text);
}

export default function LeaguesView({
  user,
  profile,
  garage = { avatarId: 'classic', unlockedAvatars: ['classic'], trophies: {} },
  onGarageUpdate,
  gameMode = 'classic',
  initialInviteCode = '',
  onRequireSignIn,
  onProfileRefresh,
  onPlaySpecialJourney,
}) {
  const [subtab, setSubtab] = useState(() => {
    if (initialInviteCode) return 'mine';
    try {
      const saved = window.sessionStorage.getItem(SUBTAB_KEY);
      if (saved === 'mine' || saved === 'players' || saved === 'districts' || saved === 'league_of_leagues') return saved;
    } catch {
      // ignore
    }
    return 'players';
  });
  const [myLeagues, setMyLeagues] = useState([]);
  const [globalData, setGlobalData] = useState({ players: [], sub15Players: [], leagueOfLeagues: [] });
  const [rankingDivision, setRankingDivision] = useState(gameMode === 'sub15' ? 'sub15' : 'classic');

  useEffect(() => {
    setRankingDivision(gameMode === 'sub15' ? 'sub15' : 'classic');
  }, [gameMode]);
  const [period, setPeriod] = useState('today'); // 'today' | 'week' | 'month' | 'all' | 'streak'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Create / Join forms
  const [leagueName, setLeagueName] = useState('');
  const [createNick, setCreateNick] = useState(profile?.nickname || '');
  const [focusType, setFocusType] = useState('daily'); // 'daily' | 'special' | 'categories'
  const [focusJourneyId, setFocusJourneyId] = useState('vinhos-01');
  const [focusCategories, setFocusCategories] = useState(['Cultura & Língua']);
  const [creatingLeague, setCreatingLeague] = useState(false);
  const [justCreatedLeague, setJustCreatedLeague] = useState(null);
  const [joinCode, setJoinCode] = useState(initialInviteCode);
  const [joinNick, setJoinNick] = useState(profile?.nickname || '');
  const [joiningLeague, setJoiningLeague] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');
  const [optInNick, setOptInNick] = useState(profile?.nickname || '');
  const [optBusy, setOptBusy] = useState(false);

  // Player nudges / kudos state
  const [activeNudgeKey, setActiveNudgeKey] = useState(null);
  const [nudgeSending, setNudgeSending] = useState(false);
  const [nudgeFeedback, setNudgeFeedback] = useState(null); // { key, text, isError }

  function toggleNudgeRow(rowKey) {
    setActiveNudgeKey((prev) => (prev === rowKey ? null : rowKey));
    setNudgeFeedback((prev) => (prev && prev.key === rowKey ? prev : null));
  }

  async function handleSendNudge(rowKey, toId, toName, type) {
    if (nudgeSending) return;
    setNudgeSending(true);
    setNudgeFeedback(null);
    try {
      const senderName =
        profile?.nickname ||
        user?.displayName ||
        loadGuestNickname() ||
        'Um viajante';
      const res = await apiFetch('/api/nudges/send', {
        method: 'POST',
        body: JSON.stringify({
          toId,
          toName,
          type,
          senderName,
          guestId: user ? undefined : getPersistentGuestId(),
        }),
      });
      const rem = typeof res.remainingToday === 'number' ? ` (${res.remainingToday} restantes hoje)` : '';
      setNudgeFeedback({
        key: rowKey,
        text: `✅ ${res.emoji} Enviado a ${toName}!${rem}`,
        isError: false,
      });
      setTimeout(() => {
        setActiveNudgeKey((curr) => (curr === rowKey ? null : curr));
      }, 2200);
    } catch (err) {
      setNudgeFeedback({
        key: rowKey,
        text: err.message || 'Erro ao enviar reação.',
        isError: true,
      });
    } finally {
      setNudgeSending(false);
    }
  }

  // Garagem da Voltinha state
  const [showGarage, setShowGarage] = useState(false);
  const [equippingAvatar, setEquippingAvatar] = useState('');
  const [garageNotice, setGarageNotice] = useState('');

  async function handleEquipAvatar(avatarId) {
    if (equippingAvatar) return;
    setEquippingAvatar(avatarId);
    setGarageNotice('');
    try {
      const res = await apiFetch('/api/garage/avatar', {
        method: 'POST',
        body: JSON.stringify({
          avatarId,
          guestId: user ? undefined : getPersistentGuestId(),
        }),
      });
      if (res?.ok) {
        onGarageUpdate?.({
          ...garage,
          avatarId: res.avatarId,
          unlockedAvatars: res.unlockedAvatars || garage.unlockedAvatars,
          trophies: res.trophies || garage.trophies,
        });
        const av = getAvatarById(res.avatarId);
        setGarageNotice(`✅ ${av.emoji} ${av.name} equipado na estrada e nos rankings!`);
        // Optimistically update avatar in loaded ranking & league rows
        const actorId = user?.uid || `guest_${getPersistentGuestId()}`;
        setGlobalData((prev) => ({
          ...prev,
          players: (prev.players || []).map((p) =>
            p.id === actorId ? { ...p, avatarId: res.avatarId } : p
          ),
        }));
        setMyLeagues((prev) =>
          prev.map((lg) => ({
            ...lg,
            members: (lg.members || []).map((m) =>
              m.uid === actorId ? { ...m, avatarId: res.avatarId } : m
            ),
          }))
        );
      }
    } catch (err) {
      setGarageNotice(err.message || 'Erro ao equipar veículo.');
    } finally {
      setEquippingAvatar('');
    }
  }

  function renderNudgeBarRow(rowKey, playerObj, colSpan, isMe = false) {
    const toId = playerObj.id || playerObj.uid;
    const toName = playerObj.nickname || 'Viajante';
    const av = getAvatarById(playerObj.avatarId);
    const trophyMap = playerObj.trophies || {};
    const earnedTrophies = TROPHY_BADGES.filter((b) => (trophyMap[b.id] || 0) > 0);
    const fb = nudgeFeedback && nudgeFeedback.key === rowKey ? nudgeFeedback : null;

    return (
      <tr className="nudge-bar-row">
        <td colSpan={colSpan} className="nudge-bar-cell">
          <div className="mini-profile-card">
            <div className="mini-profile-head">
              <span className="mini-profile-avatar" title={av.name}>
                <GarageVehicleSvg id={av.id} width={34} height={22} />
              </span>
              <div className="mini-profile-meta">
                <div className="mini-profile-name-row">
                  <strong>{toName}</strong>
                  <span className="mini-profile-vehicle-tag">{av.name}</span>
                </div>
                <span className="mini-profile-stats">
                  {playerObj.allTimeKm || 0} km totais · {playerObj.daysPlayed || 1}{' '}
                  {(playerObj.daysPlayed || 1) === 1 ? 'dia' : 'dias'}
                  {(playerObj.bestStreak || 0) > 1 ? ` · ${playerObj.bestStreak}d série` : ''}
                </span>
              </div>
            </div>

            {earnedTrophies.length > 0 ? (
              <div className="mini-profile-trophies">
                {earnedTrophies.map((b) => {
                  const count = trophyMap[b.id] || 1;
                  return (
                    <span key={b.id} className="trophy-chip" title={b.desc}>
                      <span className="trophy-chip-icon">
                        <TrophyBadgeIcon id={b.id} size={16} />
                      </span>
                      <span className="trophy-chip-text">
                        <span className="trophy-chip-label">{b.label}</span>
                        {b.criterion && <span className="trophy-chip-criterion">{b.criterion}</span>}
                      </span>
                      {count > 1 && <span className="trophy-chip-count">×{count}</span>}
                    </span>
                  );
                })}
              </div>
            ) : (
              <div className="mini-profile-no-trophies">
                Ainda sem troféus raros — continua na estrada!
              </div>
            )}

            {isMe ? (
              <div style={{ marginTop: '0.2rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowGarage(true);
                    setActiveNudgeKey(null);
                  }}
                >
                  {av.emoji} Abrir a minha Garagem
                </button>
              </div>
            ) : (
              <div className="nudge-bar-inner">
                <span className="nudge-bar-label">Mandar reação a {toName}:</span>
                <div className="nudge-pills">
                  {NUDGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.type}
                      type="button"
                      className="nudge-pill-btn"
                      disabled={nudgeSending}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSendNudge(rowKey, toId, toName, opt.type);
                      }}
                    >
                      <span>{opt.emoji}</span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
                {fb && (
                  <div className={`nudge-feedback ${fb.isError ? 'error' : 'ok'}`}>
                    {fb.text}
                  </div>
                )}
              </div>
            )}
          </div>
        </td>
      </tr>
    );
  }

  function selectSubtab(next) {
    setSubtab(next);
    try {
      window.sessionStorage.setItem(SUBTAB_KEY, next);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (profile?.nickname) {
      if (!createNick) setCreateNick(profile.nickname);
      if (!joinNick) setJoinNick(profile.nickname);
      if (!optInNick) setOptInNick(profile.nickname);
    }
  }, [profile?.nickname]);

  useEffect(() => {
    if (initialInviteCode) {
      setJoinCode(initialInviteCode);
      selectSubtab('mine');
    }
  }, [initialInviteCode]);

  function getLatestGuestAnswers(targetPackId = null) {
    const runs = Object.values(loadGuestRuns() || {});
    if (targetPackId) {
      const exact = runs.find((r) => r?.journeyId === targetPackId && Array.isArray(r?.answers));
      if (exact) return exact.answers;
    }
    const latest = runs
      .filter((r) => Array.isArray(r?.answers) && r.answers.length > 0)
      .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')))[0];
    return latest?.answers || [];
  }

  async function loadLeagues() {
    setLoading(true);
    setError('');
    try {
      const guestId = getPersistentGuestId();
      const hasGuestRun = getLatestGuestAnswers().length > 0;
      const mineUrl = user
        ? '/api/leagues/mine'
        : `/api/leagues/mine?guestId=${encodeURIComponent(guestId)}${hasGuestRun ? '&playedToday=1' : ''}`;
      const garageUrl = user
        ? '/api/garage/me'
        : `/api/garage/me?guestId=${encodeURIComponent(guestId)}`;
      const [gData, mData, garageRes] = await Promise.all([
        apiFetch('/api/leagues/global'),
        apiFetch(mineUrl),
        apiFetch(garageUrl).catch(() => null),
      ]);
      setGlobalData(gData);
      setMyLeagues(mData.leagues || []);
      if (garageRes && garageRes.avatarId) {
        onGarageUpdate?.(garageRes);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const savedGuestNick = loadGuestNickname();
    if (!user && savedGuestNick) {
      if (!createNick) setCreateNick(savedGuestNick);
      if (!joinNick) setJoinNick(savedGuestNick);
    }
    loadLeagues();
  }, [user?.uid]);

  async function handleCreateLeague(e) {
    e.preventDefault();
    setError('');
    if (focusType === 'categories' && focusCategories.length === 0) {
      setError('Escolhe pelo menos uma categoria para a tua liga temática.');
      return;
    }
    const finalNick = (createNick || profile?.nickname || user?.displayName || loadGuestNickname() || '').trim();
    if (finalNick.length < 2) {
      setError('Escreve a tua alcunha (mínimo 2 letras) para criar a liga.');
      return;
    }
    setCreatingLeague(true);
    try {
      if (!user) saveGuestNickname(finalNick);
      const guestId = getPersistentGuestId();
      const res = await apiFetch('/api/leagues', {
        method: 'POST',
        body: JSON.stringify({
          name: leagueName,
          nickname: finalNick,
          guestId: user ? undefined : guestId,
          guestAnswers: user ? undefined : getLatestGuestAnswers(focusType === 'special' ? focusJourneyId : null),
          focusType,
          focusJourneyId: focusType === 'special' ? focusJourneyId : undefined,
          focusCategories: focusType === 'categories' ? focusCategories : undefined,
        }),
      });
      setLeagueName('');
      if (res?.league) {
        setJustCreatedLeague(res.league);
      }
      selectSubtab('mine');
      await loadLeagues();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingLeague(false);
    }
  }

  async function handleJoinLeague(e) {
    e.preventDefault();
    setError('');
    const finalNick = (joinNick || profile?.nickname || user?.displayName || loadGuestNickname() || '').trim();
    if (finalNick.length < 2) {
      setError('Escreve a tua alcunha (mínimo 2 letras) para entrar na liga.');
      return;
    }
    setJoiningLeague(true);
    try {
      if (!user) saveGuestNickname(finalNick);
      const guestId = getPersistentGuestId();
      await apiFetch('/api/leagues/join', {
        method: 'POST',
        body: JSON.stringify({
          inviteCode: joinCode,
          nickname: finalNick,
          guestId: user ? undefined : guestId,
          guestAnswers: user ? undefined : getLatestGuestAnswers(),
        }),
      });
      setJoinCode('');
      selectSubtab('mine');
      await loadLeagues();
    } catch (err) {
      setError(err.message);
    } finally {
      setJoiningLeague(false);
    }
  }

  async function handleToggleGlobalOptIn(optedIn) {
    const activeUser = user || (await onRequireSignIn());
    if (!activeUser) return;
    setOptBusy(true);
    setError('');
    try {
      await apiFetch('/api/leaderboard/opt-in', {
        method: 'POST',
        body: JSON.stringify({
          optedIn,
          nickname: optInNick || profile?.nickname || activeUser.displayName || 'Viajante',
        }),
      });
      onProfileRefresh?.();
      await loadLeagues(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setOptBusy(false);
    }
  }

  function copyInvite(code) {
    const link = getLeagueInviteUrl(code);
    navigator.clipboard?.writeText(link).then(() => {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(''), 2400);
    });
  }

  function sortMembers(members) {
    const list = [...members];
    if (period === 'today') return list.sort((a, b) => (b.todayKm ?? -1) - (a.todayKm ?? -1));
    if (period === 'week') return list.sort((a, b) => b.weekKm - a.weekKm);
    if (period === 'month') return list.sort((a, b) => b.monthKm - a.monthKm);
    return list.sort((a, b) => b.allTimeKm - a.allTimeKm);
  }

  function sortGlobalPlayers(players) {
    const list = [...players];
    if (period === 'today') return list.sort((a, b) => b.todayKm - a.todayKm || b.allTimeKm - a.allTimeKm);
    if (period === 'week') return list.sort((a, b) => b.weekKm - a.weekKm || b.allTimeKm - a.allTimeKm);
    if (period === 'month') return list.sort((a, b) => b.monthKm - a.monthKm || b.allTimeKm - a.allTimeKm);
    if (period === 'streak') return list.sort((a, b) => b.streak - a.streak || b.bestStreak - a.bestStreak);
    return list.sort((a, b) => b.allTimeKm - a.allTimeKm);
  }

  const myGuestDocId = `guest_${getPersistentGuestId()}`;
  const myRankingId = user?.uid || myGuestDocId;
  const activePool =
    rankingDivision === 'sub15' ? globalData.sub15Players || [] : globalData.players || [];
  const sortedGlobal = sortGlobalPlayers(activePool);
  const myGlobalIndex = sortedGlobal.findIndex((p) => p.id === myRankingId);
  const myGlobalEntry = myGlobalIndex >= 0 ? sortedGlobal[myGlobalIndex] : null;

  return (
    <div className="stack-lg">
      <DouroRankingScene subtitle="Ranking Diário & Semanal · Vale do Douro" />
      <div className="row-between">
        <div>
          <h1 style={{ fontSize: '1.85rem' }}>Ranking Geral & Ligas</h1>
          <p style={{ color: 'var(--ink-muted)', fontSize: '0.92rem' }}>
            Classificação geral de todos os jogadores em Portugal, ou cria ligas privadas com família e amigos.
          </p>
        </div>
        {subtab !== 'mine' && (
          <button
            type="button"
            className="btn btn-terracotta btn-sm"
            onClick={() => selectSubtab('mine')}
          >
            <Plus size={16} />
            Criar / Ver Ligas Privadas {myLeagues.length > 0 ? `(${myLeagues.length})` : ''}
          </button>
        )}
      </div>

      <div className="subtabs">
        <button className={`subtab ${subtab === 'players' ? 'active' : ''}`} onClick={() => selectSubtab('players')}>
          <Globe size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
          Ranking Geral
        </button>
        <button className={`subtab ${subtab === 'districts' ? 'active' : ''}`} onClick={() => selectSubtab('districts')}>
          <MapPin size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
          Distritos
        </button>
        <button className={`subtab ${subtab === 'mine' ? 'active' : ''}`} onClick={() => selectSubtab('mine')}>
          <Users size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
          Ligas Privadas {myLeagues.length > 0 ? `(${myLeagues.length})` : ''}
        </button>
        <button className={`subtab ${subtab === 'league_of_leagues' ? 'active' : ''}`} onClick={() => selectSubtab('league_of_leagues')}>
          <Trophy size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
          Liga das Ligas
        </button>
      </div>

      {error && <div className="feedback-box error">{error}</div>}

      {subtab === 'districts' && <DistrictBattleCard user={user} profile={profile} />}

      {subtab === 'mine' && (
        <div className="stack-lg">
          {justCreatedLeague && (
            <div className="card stack-sm" style={{ border: '2px solid var(--olive)', background: 'var(--bg-subtle)' }}>
              <div className="row-between">
                <div>
                  <strong style={{ fontSize: '1.08rem', color: 'var(--olive)' }}>
                    🎉 Liga "{justCreatedLeague.name}" criada com sucesso!
                  </strong>
                  <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', marginTop: '0.15rem' }}>
                    Partilha este link no WhatsApp para convidar família e amigos (código: <strong>{justCreatedLeague.inviteCode}</strong>):
                  </p>
                </div>
                <button
                  type="button"
                  className="duel-dismiss-btn"
                  onClick={() => setJustCreatedLeague(null)}
                  aria-label="Fechar aviso"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="duel-link-pill">
                <code style={{ fontSize: '0.86rem', wordBreak: 'break-all' }}>
                  {getLeagueInviteUrl(justCreatedLeague.inviteCode)}
                </code>
              </div>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <a
                  className="btn btn-whatsapp btn-sm"
                  href={getLeagueWhatsAppHref(justCreatedLeague.name, justCreatedLeague.inviteCode)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={15} />
                  Enviar convite no WhatsApp
                </a>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyInvite(justCreatedLeague.inviteCode)}
                >
                  {copiedCode === justCreatedLeague.inviteCode ? <Check size={15} /> : <Copy size={15} />}
                  {copiedCode === justCreatedLeague.inviteCode ? 'Link copiado!' : 'Copiar link'}
                </button>
              </div>
            </div>
          )}

          {/* Show user's existing leagues FIRST so they are immediately visible when coming back */}
          {!loading && myLeagues.length > 0 && (
            <div className="stack-md">
              <div className="row-between">
                <h2 style={{ fontSize: '1.3rem' }}>As tuas Ligas ({myLeagues.length})</h2>
                <div className="subtabs" style={{ width: 'auto' }}>
                  {[
                    ['today', 'Hoje'],
                    ['week', 'Esta semana'],
                    ['month', 'Este mês'],
                    ['all', 'Desde o início'],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      className={`subtab ${period === key ? 'active' : ''}`}
                      onClick={() => setPeriod(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {myLeagues.map((lg) => (
                <div key={lg.id} className="card stack-md">
                  <div className="row-between">
                    <div>
                      <div className="row" style={{ flexWrap: 'wrap', gap: '0.4rem' }}>
                        <h3 style={{ fontSize: '1.3rem' }}>{lg.name}</h3>
                        {lg.focusLabel && lg.focusType && lg.focusType !== 'daily' && (
                          <span
                            className="category-tag"
                            style={{ fontSize: '0.72rem', padding: '0.18rem 0.55rem' }}
                          >
                            {lg.focusLabel}
                          </span>
                        )}
                        {lg.streakDays >= 3 && (
                          <span className="streak-chip" title="Série coletiva da liga">
                            <Flame size={14} /> {lg.streakDays} dias seguidos
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                        Código: <strong>{lg.inviteCode}</strong> · {lg.memberCount} {lg.memberCount === 1 ? 'membro' : 'membros'}
                      </span>
                    </div>
                    <div className="row" style={{ flexWrap: 'wrap' }}>
                      {lg.focusType === 'special' && lg.focusJourneyId && onPlaySpecialJourney && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onPlaySpecialJourney(lg.focusJourneyId)}
                        >
                          ▶ Jogar este Pack
                        </button>
                      )}
                      <a
                        className="btn btn-whatsapp btn-sm"
                        href={getLeagueWhatsAppHref(lg.name, lg.inviteCode, lg.focusLabel)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle size={15} />
                        Convidar WhatsApp
                      </a>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => copyInvite(lg.inviteCode)}
                      >
                        {copiedCode === lg.inviteCode ? <Check size={15} /> : <Copy size={15} />}
                        {copiedCode === lg.inviteCode ? 'Link copiado!' : 'Copiar link'}
                      </button>
                    </div>
                  </div>

                  {period === 'today' && !lg.finishedToday && lg.focusType !== 'special' && (
                    <div className="banner banner-blue" style={{ fontSize: '0.88rem' }}>
                      Os km de hoje ficam ocultos até terminares a Voltinha de hoje — sem spoilers!
                    </div>
                  )}

                  {lg.members.length > 1 && (
                    <p className="nudge-hint">
                      Toca num jogador para ver troféus e mandar uma reação 👏🔥👑🐢🤡
                    </p>
                  )}

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Jogador</th>
                          <th>{lg.focusType === 'special' ? 'Pontuação' : period === 'today' ? 'Hoje' : period === 'week' ? 'Semana' : period === 'month' ? 'Mês' : 'Total'}</th>
                          <th>Dias</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortMembers(lg.members).map((m, idx) => {
                          const isMe = m.uid === myRankingId;
                          const rowKey = `league_${lg.id}_${m.uid}`;
                          const isExpanded = activeNudgeKey === rowKey;
                          const mAv = getAvatarById(m.avatarId);
                          const val =
                            lg.focusType === 'special'
                              ? `${m.allTimeKm || m.todayKm || 0} km`
                              : period === 'today'
                                ? m.todayKm === null
                                  ? m.playedToday
                                    ? '✓ Jogou'
                                    : '—'
                                  : `${m.todayKm} km`
                                : period === 'week'
                                  ? `${m.weekKm} km`
                                  : period === 'month'
                                    ? `${m.monthKm} km`
                                    : `${m.allTimeKm} km`;
                          return (
                            <React.Fragment key={m.uid}>
                              <tr
                                className={`ranking-row-clickable${isMe ? ' ranking-row-me' : ''}${isExpanded ? ' active' : ''}`}
                                onClick={() => toggleNudgeRow(rowKey)}
                                title={`Toca para ver troféus de ${m.nickname}`}
                              >
                                <td style={{ fontWeight: 700, color: 'var(--ink-muted)' }}>{idx + 1}</td>
                                <td style={{ fontWeight: isMe ? 700 : 500 }}>
                                  <span className="player-avatar-icon" title={mAv.name}>
                                    <GarageVehicleSvg id={mAv.id} width={22} height={15} />
                                  </span>
                                  {m.hasCrown && <Crown size={14} color="var(--ochre)" style={{ marginRight: '0.28rem', verticalAlign: '-2px' }} />}
                                  {m.nickname}
                                  {isMe ? ' (tu)' : ''}
                                </td>
                                <td style={{ fontWeight: 700, color: 'var(--azulejo)' }}>{val}</td>
                                <td style={{ color: 'var(--ink-muted)' }}>{m.daysPlayed}</td>
                              </tr>
                              {isExpanded && renderNudgeBarRow(rowKey, m, 4, isMe)}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {loading && (
            <div className="card">A carregar as tuas ligas…</div>
          )}

          {!user && (
            <div className="banner banner-gold" style={{ fontSize: '0.86rem' }}>
              <span>
                ✨ Podes criar ou entrar em ligas privadas <strong>sem login</strong>! (Entra com Google só se quiseres sincronizar entre telemóvel e computador.)
              </span>
              <button className="btn btn-secondary btn-sm" onClick={onRequireSignIn}>
                Entrar com Google
              </button>
            </div>
          )}

          <div className="grid-2">
            <form className="card stack-sm" onSubmit={handleCreateLeague}>
              <h2 style={{ fontSize: '1.18rem' }}>Criar nova liga privada</h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                Escolhe o nome, o tema (Voltinha diária, pack especial como Vinhos/Castas, ou categorias) e gera logo o link!
              </p>
              <input
                className="input"
                placeholder="Nome da liga (ex: Confraria do Vinho)"
                value={leagueName}
                onChange={(e) => setLeagueName(e.target.value)}
                maxLength={60}
                required
              />
              <input
                className="input"
                placeholder="A tua alcunha na liga"
                value={createNick}
                onChange={(e) => setCreateNick(e.target.value)}
                maxLength={32}
                required
              />

              {/* Thematic focus selector */}
              <div className="stack-sm" style={{ marginTop: '0.15rem' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                  Foco / Tema da Liga
                </span>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {[
                    ['daily', '🧭 Diária (Todas)'],
                    ['special', '🍷 Pack Especial'],
                    ['categories', '🎯 Categorias'],
                  ].map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      className={`btn btn-sm ${focusType === k ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ flex: '1 1 100px', fontSize: '0.78rem', padding: '0.38rem 0.5rem' }}
                      onClick={() => setFocusType(k)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {focusType === 'special' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                    {SPECIAL_PACKS.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        className={`share-quick-chip ${focusJourneyId === sp.id ? 'active' : ''}`}
                        style={{ textAlign: 'left', padding: '0.45rem 0.75rem', fontSize: '0.84rem' }}
                        onClick={() => setFocusJourneyId(sp.id)}
                      >
                        {focusJourneyId === sp.id ? '✓ ' : ''}{sp.label}
                      </button>
                    ))}
                  </div>
                )}

                {focusType === 'categories' && (
                  <div className="share-quick-chips">
                    {LEAGUE_CATEGORIES.map((cat) => {
                      const active = focusCategories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          className={`share-quick-chip ${active ? 'active' : ''}`}
                          onClick={() =>
                            setFocusCategories((prev) =>
                              prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
                            )
                          }
                        >
                          {active ? '✓ ' : ''}{cat}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button type="submit" className="btn btn-primary" disabled={creatingLeague}>
                <Plus size={16} />
                {creatingLeague ? 'A criar liga…' : 'Criar liga e gerar link'}
              </button>
            </form>

            <form className="card stack-sm" onSubmit={handleJoinLeague}>
              <h2 style={{ fontSize: '1.18rem' }}>Entrar numa liga com código</h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                Recebeste um código de convite de 6 letras? Cola-o aqui!
              </p>
              <input
                className="input"
                placeholder="Código de convite (ex: TEJO42)"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                maxLength={10}
                required
              />
              <input
                className="input"
                placeholder="A tua alcunha na liga"
                value={joinNick}
                onChange={(e) => setJoinNick(e.target.value)}
                maxLength={32}
                required
              />
              <button type="submit" className="btn btn-terracotta" disabled={joiningLeague}>
                <UserPlus size={16} />
                {joiningLeague ? 'A entrar…' : 'Entrar com código'}
              </button>
            </form>
          </div>
        </div>
      )}

      {subtab === 'players' && (
        <section className="ranking-flat-section stack-md">
          <div className="row-between" style={{ alignItems: 'center', gap: '0.5rem' }}>
            <h2 style={{ fontSize: '1.2rem', margin: 0 }}>Ranking Geral</h2>
            <div className="row" style={{ gap: '0.5rem' }}>
              {user && profile?.leaderboardOptIn === false ? (
                <>
                  <input
                    className="input"
                    style={{ width: '130px', padding: '0.4rem 0.65rem' }}
                    placeholder="Alcunha pública"
                    value={optInNick}
                    onChange={(e) => setOptInNick(e.target.value)}
                  />
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => handleToggleGlobalOptIn(true)}
                    disabled={optBusy}
                  >
                    Voltar
                  </button>
                </>
              ) : user ? (
                <button
                  type="button"
                  className="bomb-rules-link"
                  onClick={() => handleToggleGlobalOptIn(false)}
                  disabled={optBusy}
                >
                  Ocultar-me
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowGarage((v) => !v)}
              >
                <GarageVehicleSvg id={garage.avatarId} width={32} height={32} />
                <span>{showGarage ? 'Fechar Garagem' : 'Garagem'}</span>
              </button>
            </div>
          </div>

          {myGlobalEntry && (
            <div className="ranking-pinned-bar">
              <span>
                Estás em <strong>#{myGlobalIndex + 1}</strong> de {sortedGlobal.length} ·{' '}
                <strong>
                  {period === 'streak'
                    ? `${myGlobalEntry.streak} dias seguidos`
                    : period === 'today'
                      ? `${myGlobalEntry.todayKm} km hoje`
                      : period === 'week'
                        ? `${myGlobalEntry.weekKm} km esta semana`
                        : period === 'month'
                          ? `${myGlobalEntry.monthKm} km este mês`
                          : `${myGlobalEntry.allTimeKm} km totais`}
                </strong>
              </span>
            </div>
          )}



          {showGarage && (
            <div className="garage-panel stack-sm">
              <button
                type="button"
                className="garage-close-btn"
                onClick={() => setShowGarage(false)}
                aria-label="Fechar Garagem"
              >
                <X size={16} />
              </button>
              <div className="garage-panel-head">
                <strong style={{ fontSize: '1.02rem' }}>A Tua Garagem & Troféus</strong>
                <p style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', margin: '0.16rem 0 0' }}>
                  Escolhe o teu veículo na estrada e no ranking. Sobe ao Top 5 ou #1 para desbloquear modelos raros!
                </p>
              </div>

              {garageNotice && (
                <div className="nudge-feedback ok" style={{ fontSize: '0.82rem' }}>
                  {garageNotice}
                </div>
              )}

              <div className="garage-grid">
                {GARAGE_AVATARS.map((av) => {
                  const unlocked = (garage.unlockedAvatars || ['classic']).includes(av.id);
                  const equipped = (garage.avatarId || 'classic') === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      className={`garage-item ${equipped ? 'equipped' : ''} ${unlocked ? 'unlocked' : 'locked'}`}
                      disabled={!unlocked || equippingAvatar === av.id}
                      onClick={() => unlocked && handleEquipAvatar(av.id)}
                      title={av.unlockHint}
                    >
                      <span className="garage-item-emoji">
                        <GarageVehicleSvg id={av.id} width={64} height={64} />
                      </span>
                      <span className="garage-item-name">{av.name}</span>
                      <span className="garage-item-meta">
                        {equipped ? (
                          '✓ Equipado'
                        ) : unlocked ? (
                          av.rarity
                        ) : (
                          <>
                            <PixelLockIcon size={11} />
                            <span>{av.unlockHint}</span>
                          </>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="garage-trophies-section">
                <span className="nudge-bar-label">Os teus troféus colecionáveis:</span>
                <div className="mini-profile-trophies">
                  {TROPHY_BADGES.map((b) => {
                    const count = garage.trophies?.[b.id] || 0;
                    return (
                      <span
                        key={b.id}
                        className={`trophy-chip ${count > 0 ? 'earned' : 'locked'}`}
                        title={b.desc}
                      >
                        <span className="trophy-chip-icon">
                          <TrophyBadgeIcon id={b.id} size={32} />
                        </span>
                        <span className="trophy-chip-text">
                          <span className="trophy-chip-label">{b.label}</span>
                          {b.criterion && <span className="trophy-chip-criterion">{b.criterion}</span>}
                        </span>
                        {count > 1 && <span className="trophy-chip-count">×{count}</span>}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="mode-toggle-bar" role="tablist" aria-label="Divisão do Ranking">
            <button
              type="button"
              role="tab"
              aria-selected={rankingDivision === 'classic'}
              className={`mode-toggle-btn ${rankingDivision === 'classic' ? 'active' : ''}`}
              onClick={() => setRankingDivision('classic')}
            >
              <SheepClassicIcon size={20} /> Ranking Clássico
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rankingDivision === 'sub15'}
              className={`mode-toggle-btn sub15 ${rankingDivision === 'sub15' ? 'active' : ''}`}
              onClick={() => setRankingDivision('sub15')}
            >
              <SheepJovemIcon size={20} /> Ranking Jovem
            </button>
          </div>

          <div className="subtabs">
            {[
              ['today', 'Hoje'],
              ['week', 'Semana'],
              ['month', 'Mês'],
              ['all', 'Sempre'],
              ['streak', 'Séries'],
            ].map(([key, label]) => (
              <button
                key={key}
                className={`subtab ${period === key ? 'active' : ''}`}
                onClick={() => setPeriod(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {loading ? (
            <p style={{ color: 'var(--ink-muted)' }}>A carregar o Ranking Geral…</p>
          ) : sortedGlobal.length === 0 ? (
            <p style={{ color: 'var(--ink-muted)' }}>
              Ainda ninguém concluiu a Voltinha de hoje no Ranking Geral — joga hoje para inaugurar o pódio de Portugal!
            </p>
          ) : (
            <>
              {(() => {
                const periodTitles = {
                  today: 'de Hoje',
                  week: 'da Semana',
                  month: 'do Mês',
                  all: 'Geral',
                  streak: 'de Séries',
                };
                const divPrefix = rankingDivision === 'sub15' ? '⚡ Ranking Jovem' : '🏆 Ranking';
                const pTitle = periodTitles[period] || 'de Hoje';
                const top5Lines = sortedGlobal
                  .slice(0, 5)
                  .map((p, idx) => {
                    const m = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`;
                    const val =
                      period === 'streak'
                        ? `🔥 ${p.streak} dias`
                        : `${
                            period === 'today'
                              ? p.todayKm
                              : period === 'week'
                                ? p.weekKm
                                : period === 'month'
                                  ? p.monthKm
                                  : p.allTimeKm
                          } km`;
                    return `${m} ${p.nickname} — ${val}`;
                  })
                  .join('\n');
                const myLine =
                  myGlobalEntry && myGlobalIndex >= 5
                    ? `\n📍 A minha posição: #${myGlobalIndex + 1} (${
                        period === 'streak'
                          ? `${myGlobalEntry.streak} dias`
                          : `${
                              period === 'today'
                                ? myGlobalEntry.todayKm
                                : period === 'week'
                                  ? myGlobalEntry.weekKm
                                  : period === 'month'
                                    ? myGlobalEntry.monthKm
                                    : myGlobalEntry.allTimeKm
                            } km`
                      })`
                    : '';
                const rankShareText = `${divPrefix} ${pTitle} · Voltinha\n${top5Lines}${myLine}\n${VOLTINHA_SHARE_SLOGAN}\nhttps://voltinha.pt/?src=wa`;
                return (
                  <div className="row-between" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                    <p className="nudge-hint" style={{ margin: 0 }}>
                      Toca num jogador para ver troféus e enviar reações.
                    </p>
                    <a
                      className="btn btn-whatsapp btn-sm"
                      href={getWhatsAppHref(rankShareText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackEvent('whatsapp_share', {
                          mode: rankingDivision === 'sub15' ? 'sub15' : 'leagues',
                          label: `ranking_${period}`,
                        })
                      }
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
                        <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.76.46 3.48 1.34 5L2 22l5.14-1.35A9.96 9.96 0 0 0 12.03 22c5.52 0 10-4.48 10-10S17.55 2 12.03 2zm5.82 14.13c-.24.68-1.42 1.3-1.96 1.38-.5.08-1.14.11-1.84-.11-.42-.14-.97-.32-1.67-.62-2.94-1.27-4.86-4.24-5.01-4.44-.15-.2-1.2-1.6-1.2-3.05s.76-2.16 1.03-2.46c.27-.3.59-.37.78-.37h.56c.18 0 .42-.07.66.5.24.59.83 2.04.9 2.19.08.15.13.32.02.52-.1.2-.15.32-.3.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.03 1.12 1 2.06 1.31 2.36 1.46.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.39-.25.66-.15.27.1 1.72.81 2.01.96.3.15.49.22.56.34.08.13.08.73-.17 1.41z" />
                      </svg>
                      Partilhar Ranking {pTitle}
                    </a>
                  </div>
                );
              })()}
              <div className="table-wrap ranking-flat-table-wrap">
                <table className="ranking-flat-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Jogador</th>
                      <th style={{ textAlign: 'right' }}>{period === 'streak' ? 'Série' : 'Distância'}</th>
                      <th className="hide-mobile-col">Dias</th>
                      <th className="hide-mobile-col">Melhor série</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedGlobal.map((p, idx) => {
                      const isMe = p.id === myRankingId;
                      const rowKey = `global_${p.id}`;
                      const isExpanded = activeNudgeKey === rowKey;
                      const pAv = getAvatarById(p.avatarId);
                      return (
                        <React.Fragment key={p.id}>
                          <tr
                            className={`ranking-row-clickable${isMe ? ' ranking-row-me' : ''}${isExpanded ? ' active' : ''}`}
                            onClick={() => toggleNudgeRow(rowKey)}
                            title={`Toca para ver troféus de ${p.nickname}`}
                          >
                            <td className="ranking-rank-cell">
                              {idx < 3 ? <PixelMedalIcon rank={idx + 1} /> : <span>{idx + 1}</span>}
                            </td>
                            <td className="ranking-player-cell" style={{ fontWeight: isMe ? 800 : 600 }}>
                              <span className="ranking-player-inline">
                                <span className="player-avatar-icon" title={pAv.name} style={{ marginRight: 0 }}>
                                  <GarageVehicleSvg id={pAv.id} width={32} height={32} />
                                </span>
                                <span className="ranking-player-name">
                                  {p.nickname}{isMe ? ' (tu)' : ''}
                                </span>
                                {p.isGuest && (
                                  <span className="ranking-guest-tag">Convidado</span>
                                )}
                              </span>
                            </td>
                            <td className="ranking-km-cell">
                              {period === 'streak'
                                ? `${p.streak} dias`
                                : period === 'today'
                                  ? `${p.todayKm} km`
                                  : period === 'week'
                                    ? `${p.weekKm} km`
                                    : period === 'month'
                                      ? `${p.monthKm} km`
                                      : `${p.allTimeKm} km`}
                            </td>
                            <td className="hide-mobile-col" style={{ color: 'var(--ink-muted)' }}>{p.daysPlayed || 1}</td>
                            <td className="hide-mobile-col" style={{ color: 'var(--ink-muted)' }}>{p.bestStreak} dias</td>
                          </tr>
                          {isExpanded && renderNudgeBarRow(rowKey, p, 5, isMe)}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {subtab === 'league_of_leagues' && (
        <div className="card stack-md">
          <div>
            <h2 style={{ fontSize: '1.3rem' }}>Liga das Ligas</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
              Ranking das ligas pela sua série coletiva e quilómetros acumulados com temporizador.
            </p>
          </div>
          {globalData.leagueOfLeagues.length === 0 ? (
            <p style={{ color: 'var(--ink-muted)' }}>Ainda não existem ligas registadas — cria a primeira!</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Liga</th>
                    <th>Membros</th>
                    <th>Série atual</th>
                    <th>Melhor série</th>
                    <th>Km totais</th>
                  </tr>
                </thead>
                <tbody>
                  {globalData.leagueOfLeagues.map((l, idx) => (
                    <tr key={l.id}>
                      <td style={{ fontWeight: 700, color: 'var(--ink-muted)' }}>{idx + 1}</td>
                      <td style={{ fontWeight: 600 }}>{l.name}</td>
                      <td>{l.memberCount}</td>
                      <td style={{ fontWeight: 700, color: 'var(--terracotta)' }}>{l.streakDays} dias</td>
                      <td>{l.bestStreakDays} dias</td>
                      <td style={{ fontWeight: 700, color: 'var(--azulejo)' }}>{l.totalTimedKm} km</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
