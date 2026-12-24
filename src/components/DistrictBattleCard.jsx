import React, { useEffect, useMemo, useState } from 'react';
import { Check, MapPin, MessageCircle, Trophy } from 'lucide-react';
import { apiFetch } from '../firebase.js';
import { DISTRICTS, DISTRICT_BY_ID, MACRO_REGIONS } from '../data/districts.js';
import {
  getPersistentGuestId,
  loadGuestRuns,
  loadSavedDistrict,
  saveSavedDistrict,
} from '../utils/guestStorage.js';
import { getWhatsAppHref } from './ViralShareAndDuel.jsx';

const DISTRICTS_BY_REGION = MACRO_REGIONS.map((reg) => ({
  ...reg,
  items: DISTRICTS.filter((d) => d.region === reg.id),
}));

export default function DistrictBattleCard({
  compact = false,
  journey = null,
  answers = [],
  totalKm = 0,
  user = null,
  profile = null,
  onOpenFullBattle = null,
}) {
  const initialDistrict = profile?.district || loadSavedDistrict() || '';
  const [selectedDistrict, setSelectedDistrict] = useState(initialDistrict);
  const [votedDistrict, setVotedDistrict] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [battle, setBattle] = useState(null); // { todayDate, today, allTime }
  const [loading, setLoading] = useState(true);

  // Full view controls
  const [scope, setScope] = useState('today'); // 'today' | 'allTime'
  const [sortBy, setSortBy] = useState('km'); // 'km' | 'avgKm'

  useEffect(() => {
    if (profile?.district && !selectedDistrict) {
      setSelectedDistrict(profile.district);
    }
  }, [profile?.district]);

  useEffect(() => {
    let active = true;
    apiFetch('/api/districts/battle')
      .then((res) => {
        if (active) setBattle(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleVote(districtIdToUse) {
    const dId = districtIdToUse || selectedDistrict;
    if (!dId) {
      setError('Escolhe primeiro o teu distrito ou região.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      let effectiveAnswers = Array.isArray(answers) && answers.length > 0 ? answers : [];
      if (!user && effectiveAnswers.length === 0) {
        const guestRuns = Object.values(loadGuestRuns() || {});
        const latestGuest = guestRuns
          .filter((r) => Array.isArray(r?.answers) && r.answers.length > 0)
          .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')))[0];
        if (latestGuest) effectiveAnswers = latestGuest.answers;
      }
      const res = await apiFetch('/api/districts/vote', {
        method: 'POST',
        body: JSON.stringify({
          districtId: dId,
          guestId: user ? undefined : getPersistentGuestId(),
          journeyId: journey?.id,
          answers: effectiveAnswers,
        }),
      });
      saveSavedDistrict(dId);
      setSelectedDistrict(dId);
      setVotedDistrict(dId);
      setBattle({
        todayDate: res.todayDate,
        today: res.today,
        allTime: res.allTime,
      });
    } catch (err) {
      setError(err.message || 'Erro ao registar o teu distrito.');
    } finally {
      setSubmitting(false);
    }
  }

  const activeScope = scope === 'allTime' ? battle?.allTime : battle?.today;
  const activeRegions = useMemo(() => {
    const regs = (activeScope?.regions || []).filter((r) => r.players > 0 || r.km > 0);
    return regs.length > 0 ? regs : MACRO_REGIONS.slice(0, 4).map((r) => ({ ...r, km: 0, players: 0, avgKm: 0 }));
  }, [activeScope]);

  const maxRegionMetric = Math.max(
    1,
    ...activeRegions.map((r) => (sortBy === 'avgKm' ? r.avgKm : r.km))
  );

  const sortedDistricts = useMemo(() => {
    const list = [...(activeScope?.districts || [])];
    if (sortBy === 'avgKm') {
      return list.sort((a, b) => b.avgKm - a.avgKm || b.km - a.km);
    }
    return list.sort((a, b) => b.km - a.km || b.avgKm - a.avgKm);
  }, [activeScope, sortBy]);

  const myDistrictId = votedDistrict || selectedDistrict;
  const myDistrictMeta = myDistrictId ? DISTRICT_BY_ID[myDistrictId] : null;
  const myTodayRankIdx = (battle?.today?.districts || []).findIndex((d) => d.id === myDistrictId);
  const myTodayStats = myTodayRankIdx >= 0 ? battle.today.districts[myTodayRankIdx] : null;

  const numStr = String(journey?.number || 1).padStart(3, '0');
  const battleShareText = myDistrictMeta
    ? `🗺️ Batalha dos Distritos · Voltinha #${numStr}\nSomei ${totalKm} km por ${myDistrictMeta.name}${myTodayRankIdx >= 0 ? ` (#${myTodayRankIdx + 1} hoje em Portugal!)` : ''}!\nQuem ajuda a defender o nosso distrito hoje? 🇵🇹\nhttps://voltinha.pt`
    : `🗺️ Batalha dos Distritos na Voltinha!\nQual é o distrito que mais sabe sobre Portugal hoje? 🇵🇹\nhttps://voltinha.pt`;

  // ========================
  // COMPACT MODE (Post-game Summary card)
  // ========================
  if (compact) {
    const topToday = (battle?.today?.districts || []).slice(0, 5);
    const todayRegions = (battle?.today?.regions || []).filter((r) => r.players > 0);
    const maxTodayRegKm = Math.max(1, ...todayRegions.map((r) => r.km));

    return (
      <div className="card-subtle stack-sm" id="district-battle-summary-card">
        <div className="row-between" style={{ gap: '0.4rem' }}>
          <strong style={{ fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <MapPin size={15} color="var(--terracotta)" />
            🗺️ Batalha dos Distritos (Norte vs Sul vs Ilhas)
          </strong>
          {onOpenFullBattle && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ padding: '0.26rem 0.58rem', fontSize: '0.76rem' }}
              onClick={onOpenFullBattle}
            >
              Ver tabela
            </button>
          )}
        </div>

        {/* 1-click picker */}
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            id="district-battle-select"
            className="select"
            value={selectedDistrict}
            onChange={(e) => setSelectedDistrict(e.target.value)}
            aria-label="Escolhe o teu distrito"
            style={{ flex: '1 1 170px', padding: '0.48rem 0.7rem', fontSize: '0.88rem' }}
          >
            <option value="">Escolhe o teu distrito…</option>
            {DISTRICTS_BY_REGION.map((grp) => (
              <optgroup key={grp.id} label={`${grp.emoji} ${grp.name}`}>
                {grp.items.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <button
            id="district-battle-vote-btn"
            type="button"
            className="btn btn-terracotta btn-sm"
            onClick={() => handleVote(selectedDistrict)}
            disabled={submitting || !selectedDistrict}
          >
            {submitting
              ? 'A somar…'
              : votedDistrict === selectedDistrict && votedDistrict
                ? `✓ ${totalKm} km somados`
                : `Somar ${totalKm} km`}
          </button>
        </div>

        {error && (
          <div style={{ fontSize: '0.8rem', color: 'var(--terracotta)', fontWeight: 600 }}>
            {error}
          </div>
        )}

        {votedDistrict && myDistrictMeta && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              flexWrap: 'wrap',
              background: 'rgba(15, 94, 99, 0.08)',
              padding: '0.48rem 0.7rem',
              borderRadius: '10px',
              fontSize: '0.84rem',
            }}
          >
            <span>
              <Check size={14} style={{ verticalAlign: '-2px', marginRight: '0.25rem', color: 'var(--azulejo)' }} />
              <strong>{myDistrictMeta.name}</strong>
              {myTodayStats
                ? ` está em #${myTodayRankIdx + 1} hoje (${myTodayStats.km} km · ${myTodayStats.players} ${myTodayStats.players === 1 ? 'jogador' : 'jogadores'})`
                : ' recebeu os teus km!'}
            </span>
            <a
              className="btn btn-whatsapp btn-sm"
              style={{ padding: '0.28rem 0.62rem', fontSize: '0.78rem' }}
              href={getWhatsAppHref(battleShareText)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={13} />
              Chamar malta do distrito
            </a>
          </div>
        )}

        {/* Live regional bars */}
        {todayRegions.length > 0 && (
          <div style={{ display: 'grid', gap: '0.32rem', marginTop: '0.15rem' }}>
            {todayRegions.map((reg) => {
              const pct = Math.max(10, Math.round((reg.km / maxTodayRegKm) * 100));
              return (
                <div key={reg.id} style={{ display: 'grid', gridTemplateColumns: '106px 1fr auto', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem' }}>
                  <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {reg.emoji} {reg.name}
                  </span>
                  <div style={{ height: '9px', background: 'var(--bg-subtle)', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: reg.color, borderRadius: '999px', transition: 'width 0.35s ease' }} />
                  </div>
                  <strong style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--ink-muted)' }}>
                    {reg.km} km
                  </strong>
                </div>
              );
            })}
          </div>
        )}

        {/* Top 5 districts pills */}
        {topToday.length > 0 && (
          <div className="party-mini-scores" style={{ marginTop: '0.1rem' }}>
            {topToday.map((d, i) => {
              const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
              const isMine = d.id === myDistrictId;
              return (
                <span
                  key={d.id}
                  className="party-mini-chip"
                  style={isMine ? { borderColor: 'var(--azulejo)', background: 'rgba(15,94,99,0.1)' } : undefined}
                >
                  <span>{medal} {d.name}</span>
                  <strong>{d.km} km</strong>
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ========================
  // FULL MODE (Ranking → 🗺️ Distritos tab)
  // ========================
  return (
    <div className="card stack-md">
      <div className="row-between" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem' }}>🗺️ Batalha dos Distritos</h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
            Norte vs Centro vs Lisboa & Sul vs Ilhas — que distrito sabe mais sobre Portugal? Os km de cada jogador somam ao vivo!
          </p>
        </div>
        <a
          className="btn btn-whatsapp btn-sm"
          href={getWhatsAppHref(battleShareText)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={15} />
          Desafiar o teu distrito
        </a>
      </div>

      {/* 1-click District Selector directly inside Ranking → Distritos */}
      <div className="card-subtle stack-sm">
        <div style={{ fontSize: '0.88rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <MapPin size={15} color="var(--terracotta)" />
          {votedDistrict && myDistrictMeta
            ? `A representar ${myDistrictMeta.name} hoje!`
            : 'Escolhe o teu distrito para somar os teus km de hoje:'}
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            id="district-battle-full-select"
            className="select"
            value={selectedDistrict}
            onChange={(e) => setSelectedDistrict(e.target.value)}
            aria-label="Escolhe o teu distrito"
            style={{ flex: '1 1 180px', padding: '0.48rem 0.7rem', fontSize: '0.88rem' }}
          >
            <option value="">Escolhe o teu distrito…</option>
            {DISTRICTS_BY_REGION.map((grp) => (
              <optgroup key={grp.id} label={`${grp.emoji} ${grp.name}`}>
                {grp.items.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <button
            id="district-battle-full-vote-btn"
            type="button"
            className={`btn btn-sm ${votedDistrict && votedDistrict === selectedDistrict ? 'btn-secondary' : 'btn-terracotta'}`}
            onClick={() => handleVote()}
            disabled={submitting || !selectedDistrict}
          >
            {submitting ? (
              'A registar…'
            ) : votedDistrict && votedDistrict === selectedDistrict ? (
              <>
                <Check size={14} /> Registado!
              </>
            ) : (
              'Somar os meus km'
            )}
          </button>
        </div>
        {error && (
          <div style={{ fontSize: '0.8rem', color: 'var(--terracotta)', fontWeight: 600 }}>
            {error}
          </div>
        )}
      </div>

      {/* Scope & Sort toggles */}
      <div className="row-between" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
        <div className="subtabs">
          <button
            type="button"
            className={`subtab ${scope === 'today' ? 'active' : ''}`}
            onClick={() => setScope('today')}
          >
            Hoje ({battle?.today?.totalPlayers || 0} jog.)
          </button>
          <button
            type="button"
            className={`subtab ${scope === 'allTime' ? 'active' : ''}`}
            onClick={() => setScope('allTime')}
          >
            Desde o início ({battle?.allTime?.totalPlayers || 0} jog.)
          </button>
        </div>

        <div className="subtabs">
          <button
            type="button"
            className={`subtab ${sortBy === 'km' ? 'active' : ''}`}
            onClick={() => setSortBy('km')}
          >
            Total km
          </button>
          <button
            type="button"
            className={`subtab ${sortBy === 'avgKm' ? 'active' : ''}`}
            onClick={() => setSortBy('avgKm')}
          >
            Média km/jog.
          </button>
        </div>
      </div>

      {/* Macro-Regions Scoreboard */}
      <div className="card-subtle stack-sm">
        <strong style={{ fontSize: '0.9rem' }}>
          <Trophy size={15} style={{ verticalAlign: '-2px', marginRight: '0.35rem', color: 'var(--ochre)' }} />
          Norte vs Centro vs Lisboa & Sul vs Ilhas
        </strong>
        <div style={{ display: 'grid', gap: '0.5rem' }}>
          {activeRegions.map((reg, idx) => {
            const val = sortBy === 'avgKm' ? reg.avgKm : reg.km;
            const pct = val > 0 ? Math.max(8, Math.round((val / maxRegionMetric) * 100)) : 2;
            return (
              <div key={reg.id} style={{ display: 'grid', gap: '0.2rem' }}>
                <div className="row-between" style={{ fontSize: '0.84rem' }}>
                  <span style={{ fontWeight: 700 }}>
                    {idx === 0 && val > 0 ? '👑 ' : ''}{reg.emoji} {reg.name}
                    <span style={{ fontWeight: 500, color: 'var(--ink-soft)', marginLeft: '0.35rem' }}>
                      ({reg.players} {reg.players === 1 ? 'jogador' : 'jogadores'})
                    </span>
                  </span>
                  <strong style={{ color: reg.color, fontVariantNumeric: 'tabular-nums' }}>
                    {sortBy === 'avgKm' ? `${reg.avgKm} km/jog.` : `${reg.km} km`}
                  </strong>
                </div>
                <div style={{ height: '12px', background: 'var(--bg-subtle)', borderRadius: '999px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: reg.color,
                      borderRadius: '999px',
                      transition: 'width 0.35s ease',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Full Districts Table */}
      {loading ? (
        <p style={{ color: 'var(--ink-muted)' }}>A carregar a Batalha dos Distritos…</p>
      ) : sortedDistricts.length === 0 ? (
        <p style={{ color: 'var(--ink-muted)' }}>
          Ainda nenhum distrito pontuou {scope === 'today' ? 'hoje' : ''} — termina a Voltinha de hoje e escolhe o teu distrito acima para inaugurar o mapa!
        </p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Distrito / Região</th>
                <th>Total km</th>
                <th className="hide-mobile-col">Média</th>
                <th className="hide-mobile-col">Jogadores</th>
              </tr>
            </thead>
            <tbody>
              {sortedDistricts.map((d, idx) => {
                const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}`;
                const isMine = d.id === myDistrictId;
                return (
                  <tr key={d.id} className={isMine ? 'ranking-row-me' : ''}>
                    <td style={{ fontWeight: 800, color: 'var(--ink-muted)' }}>{medal}</td>
                    <td style={{ fontWeight: isMine ? 800 : 600 }}>
                      {d.name}
                      {isMine ? ' (o teu)' : ''}
                    </td>
                    <td style={{ fontWeight: 800, color: 'var(--azulejo)', whiteSpace: 'nowrap' }}>{d.km} km</td>
                    <td className="hide-mobile-col" style={{ fontWeight: 700, color: 'var(--ink-muted)' }}>{d.avgKm} km</td>
                    <td className="hide-mobile-col" style={{ color: 'var(--ink-muted)' }}>{d.players}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
