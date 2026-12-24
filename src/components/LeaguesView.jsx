import React, { useEffect, useState } from 'react';
import { Check, Copy, Crown, Flame, Globe, Plus, Trophy, UserPlus, Users } from 'lucide-react';
import { apiFetch } from '../firebase.js';

export default function LeaguesView({
  user,
  profile,
  initialInviteCode = '',
  onRequireSignIn,
  onProfileRefresh,
}) {
  const [subtab, setSubtab] = useState(initialInviteCode ? 'mine' : 'players'); // 'players' | 'mine' | 'league_of_leagues'
  const [myLeagues, setMyLeagues] = useState([]);
  const [globalData, setGlobalData] = useState({ players: [], leagueOfLeagues: [] });
  const [period, setPeriod] = useState('today'); // 'today' | 'week' | 'month' | 'all' | 'streak'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Create / Join forms
  const [leagueName, setLeagueName] = useState('');
  const [createNick, setCreateNick] = useState(profile?.nickname || '');
  const [joinCode, setJoinCode] = useState(initialInviteCode);
  const [joinNick, setJoinNick] = useState(profile?.nickname || '');
  const [copiedCode, setCopiedCode] = useState('');
  const [optInNick, setOptInNick] = useState(profile?.nickname || '');
  const [optBusy, setOptBusy] = useState(false);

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
      setSubtab('mine');
    }
  }, [initialInviteCode]);

  async function loadLeagues() {
    setLoading(true);
    setError('');
    try {
      const [gData, mData] = await Promise.all([
        apiFetch('/api/leagues/global'),
        user ? apiFetch('/api/leagues/mine') : Promise.resolve({ leagues: [] }),
      ]);
      setGlobalData(gData);
      setMyLeagues(mData.leagues || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLeagues();
  }, [user?.uid]);

  async function handleCreateLeague(e) {
    e.preventDefault();
    setError('');
    const activeUser = user || (await onRequireSignIn());
    if (!activeUser) return;
    try {
      await apiFetch('/api/leagues', {
        method: 'POST',
        body: JSON.stringify({
          name: leagueName,
          nickname: createNick || activeUser.displayName || 'Viajante',
        }),
      });
      setLeagueName('');
      await loadLeagues();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleJoinLeague(e) {
    e.preventDefault();
    setError('');
    const activeUser = user || (await onRequireSignIn());
    if (!activeUser) return;
    try {
      await apiFetch('/api/leagues/join', {
        method: 'POST',
        body: JSON.stringify({
          inviteCode: joinCode,
          nickname: joinNick || activeUser.displayName || 'Viajante',
        }),
      });
      setJoinCode('');
      await loadLeagues();
    } catch (err) {
      setError(err.message);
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
      await loadLeagues();
    } catch (err) {
      setError(err.message);
    } finally {
      setOptBusy(false);
    }
  }

  function copyInvite(code) {
    const link = `${window.location.origin}/?liga=${code}`;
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

  const sortedGlobal = sortGlobalPlayers(globalData.players || []);
  const myGlobalIndex = user ? sortedGlobal.findIndex((p) => p.id === user.uid) : -1;
  const myGlobalEntry = myGlobalIndex >= 0 ? sortedGlobal[myGlobalIndex] : null;

  return (
    <div className="stack-lg">
      <div className="row-between">
        <div>
          <h1 style={{ fontSize: '1.85rem' }}>Ranking Geral & Ligas</h1>
          <p style={{ color: 'var(--ink-muted)', fontSize: '0.92rem' }}>
            Classificação geral de todos os jogadores em Portugal, ou cria ligas privadas com família e amigos.
          </p>
        </div>
        <div className="subtabs">
          <button className={`subtab ${subtab === 'players' ? 'active' : ''}`} onClick={() => setSubtab('players')}>
            <Globe size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
            Ranking Geral
          </button>
          <button className={`subtab ${subtab === 'mine' ? 'active' : ''}`} onClick={() => setSubtab('mine')}>
            <Users size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
            Ligas Privadas
          </button>
          <button className={`subtab ${subtab === 'league_of_leagues' ? 'active' : ''}`} onClick={() => setSubtab('league_of_leagues')}>
            <Trophy size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
            Liga das Ligas
          </button>
        </div>
      </div>

      {error && <div className="feedback-box error">{error}</div>}

      {subtab === 'mine' && (
        <div className="stack-lg">
          <div className="grid-2">
            <form className="card stack-sm" onSubmit={handleCreateLeague}>
              <h2 style={{ fontSize: '1.18rem' }}>Criar nova liga</h2>
              <input
                className="input"
                placeholder="Nome da liga (ex: Família Silva, Escritório)"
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
              <button type="submit" className="btn btn-primary">
                <Plus size={16} />
                Criar liga
              </button>
            </form>

            <form className="card stack-sm" onSubmit={handleJoinLeague}>
              <h2 style={{ fontSize: '1.18rem' }}>Entrar numa liga</h2>
              <input
                className="input"
                placeholder="Código de convite (6 letras, ex: TEJO42)"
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
              <button type="submit" className="btn btn-terracotta">
                <UserPlus size={16} />
                Entrar com código
              </button>
            </form>
          </div>

          {!user ? (
            <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
              <p style={{ color: 'var(--ink-muted)', marginBottom: '1rem' }}>
                Inicia sessão com Google para ver e sincronizar as tuas ligas privadas em todos os dispositivos.
              </p>
              <button className="btn btn-primary" onClick={onRequireSignIn}>
                Iniciar sessão com Google
              </button>
            </div>
          ) : loading ? (
            <div className="card">A carregar ligas…</div>
          ) : myLeagues.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
              Ainda não pertences a nenhuma liga. Cria uma acima e partilha o link no WhatsApp!
            </div>
          ) : (
            <div className="stack-md">
              <div className="subtabs">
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

              {myLeagues.map((lg) => (
                <div key={lg.id} className="card stack-md">
                  <div className="row-between">
                    <div>
                      <div className="row">
                        <h3 style={{ fontSize: '1.35rem' }}>{lg.name}</h3>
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
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => copyInvite(lg.inviteCode)}
                    >
                      {copiedCode === lg.inviteCode ? <Check size={15} /> : <Copy size={15} />}
                      {copiedCode === lg.inviteCode ? 'Link copiado!' : 'Copiar convite'}
                    </button>
                  </div>

                  {period === 'today' && !lg.finishedToday && (
                    <div className="banner banner-blue" style={{ fontSize: '0.88rem' }}>
                      Os km de hoje ficam ocultos até terminares a jornada de hoje — sem spoilers!
                    </div>
                  )}

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Jogador</th>
                          <th>{period === 'today' ? 'Hoje' : period === 'week' ? 'Semana' : period === 'month' ? 'Mês' : 'Total'}</th>
                          <th>Dias</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortMembers(lg.members).map((m, idx) => {
                          const val =
                            period === 'today'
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
                            <tr key={m.uid}>
                              <td style={{ fontWeight: 700, color: 'var(--ink-muted)' }}>{idx + 1}</td>
                              <td style={{ fontWeight: m.uid === user.uid ? 700 : 500 }}>
                                {m.hasCrown && <Crown size={15} color="var(--ochre)" style={{ marginRight: '0.35rem', verticalAlign: '-2px' }} />}
                                {m.nickname}
                                {m.uid === user.uid ? ' (tu)' : ''}
                              </td>
                              <td style={{ fontWeight: 700, color: 'var(--azulejo)' }}>{val}</td>
                              <td style={{ color: 'var(--ink-muted)' }}>{m.daysPlayed}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subtab === 'players' && (
        <div className="card stack-md">
          <div className="row-between">
            <div>
              <h2 style={{ fontSize: '1.35rem' }}>Ranking Geral de Portugal</h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
                Classificação aberta fora de ligas privadas. Todos os jogadores com sessão iniciada entram automaticamente (apenas jornadas com temporizador).
              </p>
            </div>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {!user ? (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={onRequireSignIn}
                >
                  Entrar no Ranking com Google
                </button>
              ) : profile?.leaderboardOptIn === false ? (
                <>
                  <input
                    className="input"
                    style={{ width: '150px', padding: '0.45rem 0.7rem' }}
                    placeholder="Alcunha pública"
                    value={optInNick}
                    onChange={(e) => setOptInNick(e.target.value)}
                  />
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => handleToggleGlobalOptIn(true)}
                    disabled={optBusy}
                  >
                    Voltar ao Ranking
                  </button>
                </>
              ) : (
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleToggleGlobalOptIn(false)}
                  disabled={optBusy}
                >
                  Ocultar-me do Ranking
                </button>
              )}
            </div>
          </div>

          {myGlobalEntry && (
            <div className="banner banner-gold" style={{ fontSize: '0.92rem' }}>
              <span>
                🏅 Estás em <strong>#{myGlobalIndex + 1}</strong> de {sortedGlobal.length}{' '}
                {sortedGlobal.length === 1 ? 'jogador' : 'jogadores'} ·{' '}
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

          <div className="subtabs">
            {[
              ['today', 'Hoje'],
              ['week', 'Semana'],
              ['month', 'Mês'],
              ['all', 'Desde o início'],
              ['streak', 'Série mais longa'],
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
              Ainda ninguém concluiu a jornada de hoje no Ranking Geral — joga hoje para inaugurar o pódio de Portugal!
            </p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Jogador</th>
                    <th>{period === 'streak' ? 'Série' : 'Distância'}</th>
                    <th>Dias</th>
                    <th>Melhor série</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedGlobal.map((p, idx) => {
                    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}`;
                    const isMe = p.id === user?.uid;
                    return (
                      <tr key={p.id} className={isMe ? 'ranking-row-me' : ''}>
                        <td style={{ fontWeight: 800, color: 'var(--ink-muted)' }}>{medal}</td>
                        <td style={{ fontWeight: isMe ? 800 : 600 }}>
                          {p.nickname}
                          {isMe ? ' (tu)' : ''}
                        </td>
                        <td style={{ fontWeight: 800, color: 'var(--azulejo)' }}>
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
                        <td style={{ color: 'var(--ink-muted)' }}>{p.daysPlayed || 1}</td>
                        <td style={{ color: 'var(--ink-muted)' }}>{p.bestStreak} dias</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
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
