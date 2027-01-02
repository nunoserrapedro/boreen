import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Eye,
  Flame,
  Lightbulb,
  LogOut,
  Play,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { ANIMALS } from '../data/animals.js';
import { FaunaIcon } from './VoltinhaArt.jsx';
import { LighthouseArchiveScene } from './PortugueseScenes.jsx';
import { ROUTE_LIST } from '../data/routes.js';
import { CATEGORIES } from '../data/categories.js';
import { addDaysToDateStr } from '../engine/scheduler.js';
import { apiFetch } from '../firebase.js';
import { useI18n } from '../i18n/index.jsx';
import AzulejoDivider from './AzulejoDivider.jsx';
import { AdSenseSlot, BicaSupportCard } from './MonetizationWidgets.jsx';
import DailyReminderCard from './DailyReminderCard.jsx';
import { VISUAL_THEMES } from '../utils/guestStorage.js';

const JourneyScheduler = lazy(() => import('./JourneyScheduler.jsx'));
const TrafficDashboard = lazy(() => import('./TrafficDashboard.jsx'));

const PT_SHORT_MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function formatArchiveDatePt(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateStr || '';
  const day = Number(m[3]);
  const monthIdx = Number(m[2]) - 1;
  if (!day || monthIdx < 0 || monthIdx > 11) return dateStr;
  return `${day} ${PT_SHORT_MONTHS[monthIdx]}`;
}

function formatSuggestionCredit(sg) {
  const saved = String(sg?.suggestedBy || '').trim();
  if (saved) return saved;
  const name = String(sg?.authorName || '').trim();
  const dist = String(sg?.district || '').trim();
  if (name && dist) return `${name} · ${dist}`;
  if (name) return name;
  if (dist) return `Viajante de ${dist}`;
  return '';
}

export function ArchiveView({ journeys, user, appConfig = {}, onRequireSignIn, onPlayArchive }) {
  const { isEn } = useI18n();
  const [inspecting, setInspecting] = useState(null);
  const [loadingInspect, setLoadingInspect] = useState(false);
  const [archiveFilter, setArchiveFilter] = useState('all'); // 'all' | 'classic' | 'sub15' | 'special'

  async function openAnswers(journeyId) {
    setLoadingInspect(true);
    try {
      const data = await apiFetch(`/api/journeys/${journeyId}/reveal`);
      setInspecting(data);
    } catch (err) {
      alert(err.message);
    } finally {
      setLoadingInspect(false);
    }
  }

  async function handlePlay(j) {
    if (j.isSpecial || j.isSub15) {
      onPlayArchive(j.id);
      return;
    }
    const activeUser = user || (await onRequireSignIn());
    if (!activeUser) return;
    onPlayArchive(j.id);
  }

  if (inspecting) {
    return (
      <div className="stack-md">
        <div className="row-between" style={{ alignItems: 'flex-start', gap: '0.5rem' }}>
          <div style={{ minWidth: 0 }}>
            <span className="category-tag">
              Arquivo · {String(inspecting.journey.badgeLabel || `Voltinha #${String(inspecting.journey.number).padStart(3, '0')}`).replace(/\bJovem\b/gi, 'Júnior')}
            </span>
            <h1 style={{ fontSize: '1.4rem', margin: '0.25rem 0 0' }}>
              {String(inspecting.journey.theme || inspecting.journey.route?.name || '').replace(/\bJovem\b/gi, 'Júnior')}
            </h1>
          </div>
          <button type="button" className="krillion-link-btn" onClick={() => setInspecting(null)} style={{ flexShrink: 0, paddingTop: '0.25rem' }}>
            Voltar
          </button>
        </div>
        <section className="archive-inspect-flat">
          {inspecting.questions.map((q) => (
            <div key={q.index} className="archive-inspect-item stack-sm">
              <div className="category-tag">{q.index + 1}. {q.category}</div>
              <h3 style={{ fontSize: '1.05rem', margin: 0 }}>{q.prompt}</h3>
              {q.suggestedBy && (
                <span className="author-credit-chip">
                  <Lightbulb size={13} />
                  Pergunta sugerida por {q.suggestedBy}
                </span>
              )}
              <div className="answer-tier-grid">
                {q.answers.map((a) => (
                  <span key={a.name} className="answer-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <FaunaIcon id={a.animal?.id} size={32} />
                    <span>{a.name}</span>
                    <strong style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                      {a.km} km{a.percent !== null && a.percent !== undefined ? ` · ${a.percent}%` : ''}
                    </strong>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </section>
        <AdSenseSlot config={appConfig} placement="archive" />
      </div>
    );
  }

  const filteredJourneys = (journeys || []).filter((j) => {
    if (archiveFilter === 'classic') return !j.isSub15 && !j.isSpecial;
    if (archiveFilter === 'sub15') return Boolean(j.isSub15);
    if (archiveFilter === 'special') return Boolean(j.isSpecial);
    return true;
  });

  return (
    <div className="stack-md">
      <div className="stack-xs">
        <h1 style={{ fontSize: '1.45rem', margin: 0 }}>Arquivo</h1>
        <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', margin: 0 }}>
          Edições anteriores e packs especiais.
        </p>
      </div>
      <LighthouseArchiveScene />

      <div className="ranking-period-bar" role="tablist" aria-label="Filtrar arquivo">
        {[
          ['all', 'Todos'],
          ['classic', 'Clássico'],
          ['sub15', 'Júnior'],
          ['special', 'Especiais'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={archiveFilter === key}
            className={`ranking-period-btn ${archiveFilter === key ? 'active' : ''}`}
            onClick={() => setArchiveFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {loadingInspect && <div style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', padding: '0.35rem 0' }}>A carregar respostas…</div>}

      <section className="archive-flat-list" aria-label="Lista de edições do arquivo">
        {filteredJourneys.map((j) => {
          const rawPrefix = j.badgeLabel ? j.badgeLabel : `#${String(j.number).padStart(3, '0')}`;
          const editionPrefix = String(rawPrefix)
            .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
            .replace(/Sub-?15/gi, 'Júnior')
            .replace(/\bJovem\b/gi, 'Júnior')
            .trim();
          let cleanTitle = String((isEn && j.themeEn) || j.theme || j.routeName || '')
            .replace(/\s*\((?:Sub-?15|Jovem|Júnior)\)/gi, '')
            .replace(/Sub-?15/gi, isEn ? 'Junior' : 'Júnior')
            .replace(/\bJovem\b/gi, isEn ? 'Junior' : 'Júnior')
            .trim();
          if (/^(?:Júnior|Junior)\b/i.test(editionPrefix)) {
            cleanTitle = cleanTitle.replace(/\s+(?:Júnior|Junior)$/i, '').trim();
          }
          const showPlayers = Number(j.totalPlayers || 0) >= 5;
          const dateLabel = j.dateStr ? formatArchiveDatePt(j.dateStr) : j.routeName || '';

          return (
            <div
              key={j.id}
              className="archive-flat-row"
              role={!j.isToday ? 'button' : undefined}
              tabIndex={!j.isToday ? 0 : undefined}
              onClick={() => !j.isToday && handlePlay(j)}
              onKeyDown={(e) => {
                if (!j.isToday && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  handlePlay(j);
                }
              }}
            >
              <div className="archive-compact-top">
                <h3 className="archive-compact-title">
                  <span className="archive-compact-num">{editionPrefix}</span>
                  <span> · {cleanTitle}</span>
                </h3>
                {j.isToday ? (
                  <span className="km-badge" style={{ background: 'var(--terracotta-soft)', color: 'var(--terracotta)', fontSize: '0.72rem' }}>
                    {isEn ? 'Today' : 'Hoje'}
                  </span>
                ) : !j.completed ? (
                  <span className="archive-play-pill">{isEn ? 'Play →' : 'Jogar →'}</span>
                ) : null}
              </div>
              <div className="archive-compact-foot">
                <span className="archive-meta-line">
                  {j.completed ? (
                    <span className="archive-done-tag">{isEn ? '✓ Completed' : '✓ Concluída'}</span>
                  ) : j.isToday ? (
                    isEn ? 'Live today' : 'Em curso hoje'
                  ) : (
                    dateLabel
                  )}
                  {showPlayers ? ` · ${j.totalPlayers} viajantes` : ''}
                </span>
                {!j.isToday && j.completed && (
                  <button
                    type="button"
                    className="archive-answers-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      openAnswers(j.id);
                    }}
                  >
                    Respostas
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      <AdSenseSlot config={appConfig} placement="archive" />
    </div>
  );
}

export function MoreView({
  user,
  profile,
  isAdmin,
  appConfig = {},
  visualTheme = 'praia',
  onChangeVisualTheme,
  onConfigSaved,
  onJourneyScheduled,
  onRequireSignIn,
  onSignOut,
  onSaveSettings,
}) {
  const [section, setSection] = useState('guide');
  const [curatorSubtab, setCuratorSubtab] = useState('traffic'); // 'traffic' | 'scheduler' | 'reviews' | 'missed' | 'monetization'
  const [importedSuggestion, setImportedSuggestion] = useState(null);

  // Suggest form
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [prompt, setPrompt] = useState('');
  const [ruleNote, setRuleNote] = useState('');
  const [exampleAnswers, setExampleAnswers] = useState('');
  const [authorName, setAuthorName] = useState(profile?.nickname || '');
  const [district, setDistrict] = useState(profile?.district || '');
  const [suggestMsg, setSuggestMsg] = useState('');
  const [submittingSuggest, setSubmittingSuggest] = useState(false);

  // Settings local fields
  const [nickInput, setNickInput] = useState(profile?.nickname || '');
  const [districtInput, setDistrictInput] = useState(profile?.district || '');
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Curator state
  const [curatorData, setCuratorData] = useState({ appeals: [], suggestions: [] });
  const [curatorSchedule, setCuratorSchedule] = useState(null);
  const [missedList, setMissedList] = useState([]);
  const [missedKmChoice, setMissedKmChoice] = useState({});
  const [missedAliasTarget, setMissedAliasTarget] = useState({});
  const [missedStatusMsg, setMissedStatusMsg] = useState('');
  const [curatorLoading, setCuratorLoading] = useState(false);
  const [appealKmChoice, setAppealKmChoice] = useState({});
  const [suggestionBusyId, setSuggestionBusyId] = useState('');
  const [suggestionNotice, setSuggestionNotice] = useState('');
  const [publishOpenId, setPublishOpenId] = useState('');
  const [publishDate, setPublishDate] = useState('');
  const [publishSlotIndex, setPublishSlotIndex] = useState(0);
  const [publishCredit, setPublishCredit] = useState('');

  // Curator monetization form
  const [cfgForm, setCfgForm] = useState({
    adsenseClient: appConfig.adsenseClient || '',
    adsenseSlot: appConfig.adsenseSlot || '',
    bicaUrl: appConfig.bicaUrl || '',
    mbwayNote: appConfig.mbwayNote || '',
    sponsorName: appConfig.sponsorName || '',
    sponsorTagline: appConfig.sponsorTagline || '',
    sponsorUrl: appConfig.sponsorUrl || '',
  });
  const [cfgSavedMsg, setCfgSavedMsg] = useState('');

  useEffect(() => {
    setCfgForm({
      adsenseClient: appConfig.adsenseClient || '',
      adsenseSlot: appConfig.adsenseSlot || '',
      bicaUrl: appConfig.bicaUrl || '',
      mbwayNote: appConfig.mbwayNote || '',
      sponsorName: appConfig.sponsorName || '',
      sponsorTagline: appConfig.sponsorTagline || '',
      sponsorUrl: appConfig.sponsorUrl || '',
    });
  }, [appConfig]);

  useEffect(() => {
    setNickInput(profile?.nickname || '');
    setDistrictInput(profile?.district || '');
    if (profile?.nickname && !authorName) setAuthorName(profile.nickname);
    if (profile?.district && !district) setDistrict(profile.district);
  }, [profile?.nickname, profile?.district]);

  async function loadCurator() {
    if (!isAdmin) return;
    setCuratorLoading(true);
    try {
      const [overview, missedRes, scheduleRes] = await Promise.all([
        apiFetch('/api/curator/overview'),
        apiFetch('/api/curator/missed').catch(() => ({ missed: [] })),
        apiFetch('/api/curator/schedule').catch(() => null),
      ]);
      setCuratorData(overview);
      setMissedList(missedRes.missed || []);
      if (scheduleRes) setCuratorSchedule(scheduleRes);
    } catch (err) {
      console.error(err);
    } finally {
      setCuratorLoading(false);
    }
  }

  async function handleResolveMissed(item, action) {
    const key = `${item.journeyId}_${item.questionIndex}_${item.text}`;
    setMissedStatusMsg('');
    try {
      const body = {
        journeyId: item.journeyId,
        questionIndex: item.questionIndex,
        rawText: item.text,
        action,
      };
      if (action === 'add_answer') {
        body.km = missedKmChoice[key] || 75;
        body.canonicalName = item.text;
      } else if (action === 'add_alias') {
        body.targetAnswerName = missedAliasTarget[key] || item.existingAnswers?.[0] || '';
      }
      const res = await apiFetch('/api/curator/missed/resolve', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setMissedStatusMsg(res.message || 'Atualizado!');
      await loadCurator();
    } catch (err) {
      setMissedStatusMsg(err.message);
    }
  }

  useEffect(() => {
    if (section === 'curator' && isAdmin) {
      loadCurator();
    }
  }, [section, isAdmin]);

  async function handleSuggestSubmit(e) {
    e.preventDefault();
    setSuggestMsg('');
    const activeUser = user || (await onRequireSignIn());
    if (!activeUser) return;
    setSubmittingSuggest(true);
    try {
      await apiFetch('/api/suggestions', {
        method: 'POST',
        body: JSON.stringify({ category, prompt, ruleNote, exampleAnswers, authorName, district }),
      });
      setPrompt('');
      setRuleNote('');
      setExampleAnswers('');
      setSuggestMsg('Obrigado! A tua sugestão entrou na fila da curadoria da Voltinha.');
    } catch (err) {
      setSuggestMsg(err.message);
    } finally {
      setSubmittingSuggest(false);
    }
  }

  async function handleReviewAppeal(appealId, decision) {
    const km = appealKmChoice[appealId] || 75;
    await apiFetch(`/api/curator/appeals/${appealId}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, km }),
    });
    await loadCurator();
  }

  async function handleSuggestionStatus(id, status) {
    setSuggestionBusyId(id);
    setSuggestionNotice('');
    try {
      const res = await apiFetch(`/api/curator/suggestions/${id}/status`, {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify({ status }),
      });
      if (status === 'approved') {
        const count = res?.suggestion?.calibratedAnswers?.length || 0;
        const lynx = (res?.suggestion?.calibratedAnswers || []).filter((a) => Number(a.km) >= 100).length;
        setSuggestionNotice(
          res?.calibrationWarning
            ? `Sugestão aprovada com ${count} respostas (aviso IA: ${res.calibrationWarning}).`
            : `Sugestão aprovada e calibrada com ${count} respostas (${lynx} ${lynx === 1 ? 'Lince' : 'Linces'}). Pronta para promover para a Agenda!`
        );
      }
      await loadCurator();
    } catch (err) {
      setSuggestionNotice(err.message || 'Erro ao atualizar sugestão.');
    } finally {
      setSuggestionBusyId('');
    }
  }

  async function handleCalibrateSuggestion(id) {
    setSuggestionBusyId(id);
    setSuggestionNotice('');
    try {
      const res = await apiFetch(`/api/curator/suggestions/${id}/calibrate`, {
        method: 'POST',
        timeoutMs: 25000,
      });
      const count = res?.suggestion?.calibratedAnswers?.length || 0;
      const lynx = (res?.suggestion?.calibratedAnswers || []).filter((a) => Number(a.km) >= 100).length;
      setSuggestionNotice(
        res?.calibrationWarning
          ? `Lista recalibrada com ${count} respostas (aviso IA: ${res.calibrationWarning}).`
          : `Lista calibrada com IA: ${count} respostas (${lynx} ${lynx === 1 ? 'Lince' : 'Linces'}).`
      );
      await loadCurator();
    } catch (err) {
      setSuggestionNotice(err.message || 'Erro ao calibrar lista.');
    } finally {
      setSuggestionBusyId('');
    }
  }

  function getTomorrowLisbonStr() {
    const baseToday = curatorSchedule?.todayLisbonStr || new Date().toISOString().slice(0, 10);
    return addDaysToDateStr(baseToday, 1);
  }

  function getDefaultSlotForSuggestion(sg, dateStr) {
    const upcoming = curatorSchedule?.upcomingJourneys || [];
    const matchJourney = upcoming.find((j) => j.dateStr === dateStr);
    if (matchJourney && Array.isArray(matchJourney.questions)) {
      const idx = matchJourney.questions.findIndex((q) => q.category === sg.category);
      if (idx >= 0) return idx;
    }
    const catIdx = CATEGORIES.indexOf(sg.category);
    return catIdx >= 0 ? catIdx : 0;
  }

  function openPublishDrawer(sg) {
    if (publishOpenId === sg.id) {
      setPublishOpenId('');
      return;
    }
    const tomorrow = getTomorrowLisbonStr();
    const upcoming = curatorSchedule?.upcomingJourneys || [];
    const defaultDate =
      sg.scheduledDateStr && sg.scheduledDateStr >= tomorrow
        ? sg.scheduledDateStr
        : upcoming[0]?.dateStr || tomorrow;
    setPublishOpenId(sg.id);
    setPublishDate(defaultDate);
    setPublishSlotIndex(
      Number.isInteger(sg.scheduledSlotIndex) && sg.scheduledDateStr === defaultDate
        ? sg.scheduledSlotIndex
        : getDefaultSlotForSuggestion(sg, defaultDate)
    );
    setPublishCredit(formatSuggestionCredit(sg));
  }

  async function handlePublishSuggestion(sg) {
    if (!publishDate) return;
    setSuggestionBusyId(sg.id);
    setSuggestionNotice('');
    try {
      const res = await apiFetch(`/api/curator/suggestions/${sg.id}/publish`, {
        method: 'POST',
        timeoutMs: 28000,
        body: JSON.stringify({
          dateStr: publishDate,
          slotIndex: publishSlotIndex,
          suggestedBy: publishCredit.trim(),
        }),
      });
      const numLabel = `#${String(res.journey?.number || 0).padStart(3, '0')}`;
      const creditNote = res.suggestedBy ? ` com crédito "${res.suggestedBy}"` : '';
      const warnNote = res.calibrationWarning ? ` (aviso IA: ${res.calibrationWarning})` : '';
      if (res.action === 'replaced') {
        setSuggestionNotice(
          `Publicada em ${res.journey.dateStr} (${numLabel} · P${res.slotIndex + 1} ${res.category})${creditNote}! Substituiu: "${res.replacedPrompt}".${warnNote}`
        );
      } else {
        setSuggestionNotice(
          `Publicada em ${res.journey.dateStr} (${numLabel} · P${res.slotIndex + 1} ${res.category})${creditNote}! O Autopiloto preencheu automaticamente as outras 6 perguntas.${warnNote}`
        );
      }
      setPublishOpenId('');
      await loadCurator();
      onJourneyScheduled?.();
    } catch (err) {
      setSuggestionNotice(err.message || 'Erro ao publicar sugestão na data futura.');
    } finally {
      setSuggestionBusyId('');
    }
  }

  async function handleSaveCuratorConfig(e) {
    e.preventDefault();
    setCfgSavedMsg('');
    try {
      const res = await apiFetch('/api/curator/config', {
        method: 'POST',
        body: JSON.stringify(cfgForm),
      });
      onConfigSaved?.(res.config);
      setCfgSavedMsg('Configuração de monetização e apoio guardada!');
    } catch (err) {
      setCfgSavedMsg(err.message);
    }
  }

  async function handleSaveAccountSettings(e) {
    e.preventDefault();
    await onSaveSettings({
      nickname: nickInput.trim().slice(0, 40) || 'Viajante',
      district: districtInput.trim().slice(0, 60),
    });
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2000);
  }

  return (
    <div className="stack-lg">
      <LighthouseArchiveScene subtitle="Como jogar · Guia & Definições" />
      <div className="row-between">
        <h1 style={{ fontSize: '1.85rem' }}>Mais sobre a Voltinha</h1>
        <div className="subtabs">
          <button className={`subtab ${section === 'guide' ? 'active' : ''}`} onClick={() => setSection('guide')}>
            <BookOpen size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
            Como jogar
          </button>
          <button className={`subtab ${section === 'suggest' ? 'active' : ''}`} onClick={() => setSection('suggest')}>
            <Lightbulb size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
            Sugerir pergunta
          </button>
          <button className={`subtab ${section === 'settings' ? 'active' : ''}`} onClick={() => setSection('settings')}>
            <Settings size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
            Definições
          </button>
          {isAdmin && (
            <button className={`subtab ${section === 'curator' ? 'active' : ''}`} onClick={() => setSection('curator')}>
              <ShieldCheck size={15} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
              Curadoria
            </button>
          )}
        </div>
      </div>

      {section === 'guide' && (
        <div className="stack-md">
          <div className="card stack-sm">
            <h2 style={{ fontSize: '1.3rem' }}>As regras em 30 segundos</h2>
            <p style={{ color: 'var(--ink-muted)' }}>
              Todos os dias há uma nova Voltinha pela estrada portuguesa com <strong>7 perguntas</strong> sobre temas como
              <em> Vida Portuguesa, Geografia, Música & Entretenimento, História, Desporto, Cultura & Língua e Cultura Geral</em>.
            </p>
            <p style={{ color: 'var(--ink-muted)' }}>
              Tens <strong>30 segundos</strong> por pergunta e respostas erradas não tiram pontos. A primeira resposta certa na lista fica registada — e quanto mais rara for, mais quilómetros fazes! Acentos, maiúsculas, artigos iniciais (<em>o/a</em>) e abreviaturas (<em>S./D.</em>) são perdoados automaticamente.
            </p>
            <p style={{ color: 'var(--ink-muted)' }}>
              <strong>Dias de descanso:</strong> Com conta Google, 7 dias seguidos guardam 1 dia de descanso (até ao máximo de 2). Se falhares um dia, um dia de descanso protege automaticamente a tua série!
            </p>
          </div>

          <AzulejoDivider label="Fauna Portuguesa" />

          <div className="card stack-md">
            <h2 style={{ fontSize: '1.3rem' }}>Os 6 animais da Voltinha</h2>
            <div className="grid-2">
              {ANIMALS.map((a) => (
                <div key={a.id} className="fauna-card-pt" style={{ background: a.bg }}>
                  <FaunaIcon id={a.id} size={46} />
                  <div>
                    <div style={{ fontWeight: 700 }}>{a.name} · {a.km} km</div>
                    <div style={{ fontSize: '0.78rem', color: a.color, fontStyle: 'italic' }}>{a.latin}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: '0.15rem' }}>{a.odds} · {a.description}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card stack-md">
            <h2 style={{ fontSize: '1.3rem' }}>As estradas da semana</h2>
            <div className="stack-sm">
              {ROUTE_LIST.map((r) => (
                <div key={r.id} className="card-subtle">
                  <div className="row-between">
                    <strong>{r.dayLabel}: {r.name}</strong>
                    <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>{r.subtitle}</span>
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginTop: '0.25rem' }}>
                    {r.landmarks.map((lm) => `${lm.name} (${lm.km} km)`).join(' → ')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <BicaSupportCard config={appConfig} />
        </div>
      )}

      {section === 'suggest' && (
        <form className="card stack-md" onSubmit={handleSuggestSubmit}>
          <div>
            <h2 style={{ fontSize: '1.3rem' }}>Sugerir uma pergunta para a Voltinha</h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
              As melhores perguntas têm dezenas de respostas certas possíveis e dão para pensar em 30 segundos. Se a tua entrar no jogo, aparece o teu nome e distrito!
            </p>
          </div>

          <div className="grid-2">
            <label className="stack-sm">
              <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>Categoria</span>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="stack-sm">
              <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>O teu nome & distrito (opcional)</span>
              <div className="row">
                <input className="input" placeholder="Primeiro nome" value={authorName} onChange={(e) => setAuthorName(e.target.value)} maxLength={40} />
                <input className="input" placeholder="Distrito (ex: Braga)" value={district} onChange={(e) => setDistrict(e.target.value)} maxLength={60} />
              </div>
            </label>
          </div>

          <label className="stack-sm">
            <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>Pergunta</span>
            <input
              className="input"
              placeholder='Ex: "Diz uma expressão idiomática portuguesa com animais"'
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              maxLength={200}
              required
            />
          </label>

          <label className="stack-sm">
            <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>Regra curta (o que conta?)</span>
            <input
              className="input"
              placeholder="Ex: Qualquer provérbio ou dito popular português."
              value={ruleNote}
              onChange={(e) => setRuleNote(e.target.value)}
              maxLength={200}
            />
          </label>

          <label className="stack-sm">
            <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>Exemplos de respostas (comuns e raras)</span>
            <textarea
              className="textarea"
              placeholder="Ex: Cão que ladra não morde, A cavalo dado não se olha o dente…"
              value={exampleAnswers}
              onChange={(e) => setExampleAnswers(e.target.value)}
              maxLength={500}
            />
          </label>

          <div className="row-between">
            <button type="submit" className="btn btn-primary" disabled={submittingSuggest}>
              <Lightbulb size={17} />
              {submittingSuggest ? 'A enviar…' : 'Enviar sugestão'}
            </button>
            {suggestMsg && <span style={{ fontWeight: 600, color: 'var(--olive)', fontSize: '0.9rem' }}>{suggestMsg}</span>}
          </div>
        </form>
      )}

      {section === 'settings' && (
        <div className="stack-md">
          <div className="card stack-md">
            <h2 style={{ fontSize: '1.3rem' }}>Estilo Visual do Jogo</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
              Alterna entre 3 universos visuais completos — muda o cenário, os ícones da fauna, o veículo na estrada e o Postal PNG!
            </p>
            <div className="grid-3">
              {VISUAL_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`theme-swatch-card ${visualTheme === t.id ? 'active' : ''}`}
                  onClick={() => onChangeVisualTheme?.(t.id)}
                >
                  <div className="row-between">
                    <span style={{ fontSize: '1.25rem' }}>{t.icon}</span>
                    <div className="theme-swatch-dots">
                      {t.swatches.map((hex) => (
                        <span key={hex} style={{ background: hex }} />
                      ))}
                    </div>
                  </div>
                  <strong style={{ fontSize: '0.94rem' }}>{t.name}</strong>
                  <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{t.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="card stack-md">
            <h2 style={{ fontSize: '1.3rem' }}>Preferências & Acessibilidade</h2>

            <div className="row-between">
              <div>
                <strong>Tamanho do texto</strong>
                <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>Aumenta a legibilidade das perguntas e botões.</div>
              </div>
              <div className="subtabs">
                {[
                  ['standard', 'Normal'],
                  ['large', 'Grande'],
                  ['largest', 'Muito grande'],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    className={`subtab ${(profile?.textSize || 'standard') === val ? 'active' : ''}`}
                    onClick={() => onSaveSettings({ textSize: val })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="row-between" style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
              <div>
                <strong>Temporizador de 30 segundos</strong>
                <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                  Sem temporizador manténs a série, mas não contas para a Liga dos Jogadores.
                </div>
              </div>
              <button
                className={`btn btn-sm ${(profile?.timerEnabled ?? true) ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => onSaveSettings({ timerEnabled: !(profile?.timerEnabled ?? true) })}
              >
                {(profile?.timerEnabled ?? true) ? 'Ligado (30s)' : 'Desligado (relaxado)'}
              </button>
            </div>

            <div className="row-between" style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
              <div>
                <strong>Efeitos sonoros subtis</strong>
                <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>Pequenos sons ao avistar um animal.</div>
              </div>
              <button
                className={`btn btn-sm ${(profile?.soundEnabled ?? true) ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => onSaveSettings({ soundEnabled: !(profile?.soundEnabled ?? true) })}
              >
                {(profile?.soundEnabled ?? true) ? 'Ligado' : 'Silencioso'}
              </button>
            </div>
          </div>

          <BicaSupportCard config={appConfig} />

          <div className="card stack-md">
            <h2 style={{ fontSize: '1.3rem' }}>A tua conta & estatísticas</h2>
            {!user ? (
              <div className="row-between">
                <p style={{ color: 'var(--ink-muted)' }}>
                  Inicia sessão com Google para sincronizar a tua série, dias de descanso e ligas entre telemóvel e computador.
                </p>
                <button className="btn btn-primary" onClick={onRequireSignIn}>
                  Iniciar sessão com Google
                </button>
              </div>
            ) : (
              <div className="stack-md">
                <div className="grid-3">
                  <div className="stat-tile">
                    <div className="stat-label">Série atual</div>
                    <div className="stat-value">
                      <Flame size={20} color="var(--terracotta)" style={{ verticalAlign: '-2px' }} /> {profile?.streak || 0} dias
                    </div>
                  </div>
                  <div className="stat-tile">
                    <div className="stat-label">Dias de descanso</div>
                    <div className="stat-value">{profile?.restDaysBanked || 0} / 2</div>
                  </div>
                  <div className="stat-tile">
                    <div className="stat-label">Total percorrido</div>
                    <div className="stat-value">{profile?.totalKm || 0} km</div>
                  </div>
                </div>

                <form className="grid-2" onSubmit={handleSaveAccountSettings}>
                  <input
                    className="input"
                    placeholder="Alcunha"
                    value={nickInput}
                    onChange={(e) => setNickInput(e.target.value)}
                    maxLength={40}
                  />
                  <input
                    className="input"
                    placeholder="Distrito (opcional)"
                    value={districtInput}
                    onChange={(e) => setDistrictInput(e.target.value)}
                    maxLength={60}
                  />
                  <div className="row">
                    <button type="submit" className="btn btn-primary btn-sm">
                      {settingsSaved ? <Check size={15} /> : null}
                      {settingsSaved ? 'Guardado!' : 'Guardar perfil'}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={onSignOut}>
                      <LogOut size={15} />
                      Terminar sessão
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          <DailyReminderCard appConfig={appConfig} />
        </div>
      )}

      {section === 'curator' && isAdmin && (
        <div className="stack-md">
          <div className="subtabs">
            <button
              className={`subtab ${curatorSubtab === 'traffic' ? 'active' : ''}`}
              onClick={() => setCuratorSubtab('traffic')}
            >
              <BarChart3 size={14} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
              Tráfego
            </button>
            <button
              className={`subtab ${curatorSubtab === 'scheduler' ? 'active' : ''}`}
              onClick={() => setCuratorSubtab('scheduler')}
            >
              <Calendar size={14} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
              Agendador
            </button>
            <button
              className={`subtab ${curatorSubtab === 'reviews' ? 'active' : ''}`}
              onClick={() => setCuratorSubtab('reviews')}
            >
              Pedidos ({curatorData.appeals.filter((a) => a.status === 'pending').length + curatorData.suggestions.filter((s) => s.status === 'pending').length})
            </button>
            <button
              className={`subtab ${curatorSubtab === 'missed' ? 'active' : ''}`}
              onClick={() => setCuratorSubtab('missed')}
            >
              Radar ({missedList.length})
            </button>
            <button
              className={`subtab ${curatorSubtab === 'monetization' ? 'active' : ''}`}
              onClick={() => setCuratorSubtab('monetization')}
            >
              AdSense & Bica
            </button>
          </div>

          {curatorSubtab === 'traffic' && (
            <Suspense fallback={<div className="card" style={{ padding: '1.5rem', color: 'var(--ink-muted)' }}>A carregar tráfego…</div>}>
              <TrafficDashboard appConfig={appConfig} onConfigSaved={onConfigSaved} />
            </Suspense>
          )}

          {curatorSubtab === 'scheduler' && (
            <Suspense fallback={<div className="card" style={{ padding: '1.5rem', color: 'var(--ink-muted)' }}>A carregar agendamento…</div>}>
              <JourneyScheduler
                importedSuggestion={importedSuggestion}
                onClearImport={() => setImportedSuggestion(null)}
                onJourneyScheduled={onJourneyScheduled}
              />
            </Suspense>
          )}

          {curatorSubtab === 'missed' && (
            <div className="card stack-md">
              <div>
                <h2 style={{ fontSize: '1.3rem' }}>Radar de Respostas Quase Certas ({missedList.length})</h2>
                <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
                  Respostas rejeitadas mais digitadas pelos jogadores (mesmo sem clicarem em "Isso devia contar"). Adiciona como alcunha ou nova resposta em 1 clique!
                </p>
              </div>
              {missedStatusMsg && (
                <div className="banner banner-blue" style={{ padding: '0.6rem 0.9rem', fontSize: '0.86rem' }}>
                  <span>{missedStatusMsg}</span>
                </div>
              )}
              {curatorLoading ? (
                <p>A analisar respostas falhadas…</p>
              ) : missedList.length === 0 ? (
                <p style={{ color: 'var(--ink-muted)' }}>
                  Nenhuma resposta rejeitada frequente nas jornadas recentes. Tudo limpo!
                </p>
              ) : (
                missedList.map((item) => {
                  const key = `${item.journeyId}_${item.questionIndex}_${item.text}`;
                  return (
                    <div key={key} className="card-subtle stack-sm">
                      <div className="row-between">
                        <div>
                          <strong style={{ fontSize: '1rem' }}>"{item.text}"</strong>{' '}
                          <span className="km-badge" style={{ background: 'var(--terracotta-soft)', color: 'var(--terracotta-dark)' }}>
                            {item.count}× tentada
                          </span>
                          <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', marginTop: '0.15rem' }}>
                            {item.badgeLabel || `Jornada #${String(item.journeyNumber).padStart(3, '0')}`} · P{item.questionIndex + 1}: {item.prompt}
                          </div>
                        </div>
                      </div>

                      <div className="row" style={{ flexWrap: 'wrap', gap: '0.45rem' }}>
                        <select
                          className="select"
                          style={{ width: 'auto', padding: '0.32rem 0.55rem', fontSize: '0.84rem' }}
                          value={missedKmChoice[key] || 55}
                          onChange={(e) => setMissedKmChoice({ ...missedKmChoice, [key]: Number(e.target.value) })}
                        >
                          {ANIMALS.map((a) => (
                            <option key={a.km} value={a.km}>
                              {a.emoji} {a.km} km
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-terracotta btn-sm"
                          onClick={() => handleResolveMissed(item, 'add_answer')}
                        >
                          + Adicionar como nova resposta
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleResolveMissed(item, 'dismiss')}
                        >
                          <X size={14} /> Ignorar
                        </button>
                      </div>

                      <div className="row" style={{ flexWrap: 'wrap', gap: '0.4rem', paddingTop: '0.3rem', borderTop: '1px dashed var(--border)' }}>
                        <select
                          className="select"
                          style={{ flex: '1 1 180px', padding: '0.3rem 0.55rem', fontSize: '0.8rem' }}
                          value={missedAliasTarget[key] || ''}
                          onChange={(e) => setMissedAliasTarget({ ...missedAliasTarget, [key]: e.target.value })}
                        >
                          <option value="">Ou juntar como sinónimo de…</option>
                          {(item.existingAnswers || []).map((ansName) => (
                            <option key={ansName} value={ansName}>
                              Sinónimo de: {ansName}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={!missedAliasTarget[key]}
                          onClick={() => handleResolveMissed(item, 'add_alias')}
                        >
                          <Check size={14} /> Guardar sinónimo
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {curatorSubtab === 'monetization' && (
            <form className="card stack-md" onSubmit={handleSaveCuratorConfig}>
              <div>
                <h2 style={{ fontSize: '1.3rem' }}>Monetização: AdSense, "Paga uma bica" & Patrocínios</h2>
                <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
                  Configura aqui o teu Google AdSense (`ca-pub-...`), link Revolut / Buy Me a Coffee / MB Way ou um patrocinador português local. Os anúncios só aparecem nos resultados finais e no arquivo.
                </p>
              </div>
              <div className="grid-2">
                <label className="stack-sm">
                  <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Google AdSense Client ID</span>
                  <input
                    className="input"
                    placeholder="ca-pub-xxxxxxxxxxxxxxxx"
                    value={cfgForm.adsenseClient}
                    onChange={(e) => setCfgForm({ ...cfgForm, adsenseClient: e.target.value })}
                  />
                </label>
                <label className="stack-sm">
                  <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Google AdSense Slot ID</span>
                  <input
                    className="input"
                    placeholder="1234567890"
                    value={cfgForm.adsenseSlot}
                    onChange={(e) => setCfgForm({ ...cfgForm, adsenseSlot: e.target.value })}
                  />
                </label>
                <label className="stack-sm">
                  <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Link "Paga uma bica" (Revolut / BuyMeACoffee / Stripe)</span>
                  <input
                    className="input"
                    placeholder="https://revolut.me/..."
                    value={cfgForm.bicaUrl}
                    onChange={(e) => setCfgForm({ ...cfgForm, bicaUrl: e.target.value })}
                  />
                </label>
                <label className="stack-sm">
                  <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>MB Way (opcional — exibido como botão copiar)</span>
                  <input
                    className="input"
                    placeholder="Ex: 912 345 678 ou @voltinha"
                    value={cfgForm.mbwayNote}
                    onChange={(e) => setCfgForm({ ...cfgForm, mbwayNote: e.target.value })}
                  />
                </label>
                <label className="stack-sm">
                  <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Patrocinador Local (substitui AdSense se preenchido)</span>
                  <input
                    className="input"
                    placeholder="Ex: Delta Cafés"
                    value={cfgForm.sponsorName}
                    onChange={(e) => setCfgForm({ ...cfgForm, sponsorName: e.target.value })}
                  />
                </label>
                <label className="stack-sm">
                  <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Link do Patrocinador</span>
                  <input
                    className="input"
                    placeholder="https://..."
                    value={cfgForm.sponsorUrl}
                    onChange={(e) => setCfgForm({ ...cfgForm, sponsorUrl: e.target.value })}
                  />
                </label>
              </div>
              <label className="stack-sm">
                <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Frase curta do Patrocinador</span>
                <input
                  className="input"
                  placeholder="Ex: O café que acompanha a tua Voltinha todos os dias."
                  value={cfgForm.sponsorTagline}
                  onChange={(e) => setCfgForm({ ...cfgForm, sponsorTagline: e.target.value })}
                />
              </label>
              <div className="row-between">
                <button type="submit" className="btn btn-primary">Guardar configuração</button>
                {cfgSavedMsg && <span style={{ color: 'var(--olive)', fontWeight: 600, fontSize: '0.88rem' }}>{cfgSavedMsg}</span>}
              </div>
            </form>
          )}

          {curatorSubtab === 'reviews' && (
            <div className="stack-md">
              <div className="card stack-md">
                <h2 style={{ fontSize: '1.3rem' }}>Pedidos "Isso devia contar" ({curatorData.appeals.filter((a) => a.status === 'pending').length} pendentes)</h2>
                {curatorLoading ? (
                  <p>A carregar…</p>
                ) : curatorData.appeals.length === 0 ? (
                  <p style={{ color: 'var(--ink-muted)' }}>Nenhum pedido de revisão ainda.</p>
                ) : (
                  curatorData.appeals.map((ap) => (
                    <div key={ap.id} className="card-subtle stack-sm">
                      <div className="row-between">
                        <div>
                          <strong>"{ap.submittedText}"</strong> · Jornada #{String(ap.journeyNumber).padStart(3, '0')} (P{ap.questionIndex + 1})
                          <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>{ap.questionPrompt}</div>
                        </div>
                        <span className="km-badge" style={{ background: ap.status === 'approved' ? 'var(--olive-soft)' : ap.status === 'rejected' ? 'var(--danger-soft)' : 'var(--ochre-soft)', color: 'var(--ink)' }}>
                          {ap.status}
                        </span>
                      </div>
                      {ap.status === 'pending' && (
                        <div className="row">
                          <select
                            className="select"
                            style={{ width: 'auto', padding: '0.35rem 0.6rem' }}
                            value={appealKmChoice[ap.id] || 75}
                            onChange={(e) => setAppealKmChoice({ ...appealKmChoice, [ap.id]: Number(e.target.value) })}
                          >
                            {ANIMALS.map((a) => (
                              <option key={a.km} value={a.km}>{a.emoji} {a.km} km ({a.name})</option>
                            ))}
                          </select>
                          <button className="btn btn-primary btn-sm" onClick={() => handleReviewAppeal(ap.id, 'approved')}>
                            <Check size={14} /> Aprovar & creditar km
                          </button>
                          <button className="btn btn-secondary btn-sm" onClick={() => handleReviewAppeal(ap.id, 'rejected')}>
                            <X size={14} /> Recusar
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="card stack-md">
                <div>
                  <h2 style={{ fontSize: '1.3rem' }}>Sugestões de Perguntas da Comunidade ({curatorData.suggestions.length})</h2>
                  <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginTop: '0.15rem' }}>
                    Escolhe uma data futura para substituir diretamente uma pergunta existente (ou criar o dia com o Autopiloto) com crédito automático para quem sugeriu.
                  </p>
                </div>
                {suggestionNotice && (
                  <div className="banner banner-blue" style={{ padding: '0.6rem 0.9rem', fontSize: '0.86rem' }}>
                    <span>{suggestionNotice}</span>
                  </div>
                )}
                {curatorData.suggestions.length === 0 ? (
                  <p style={{ color: 'var(--ink-muted)' }}>Sem sugestões submetidas ainda.</p>
                ) : (
                  curatorData.suggestions.map((sg) => {
                    const calAnswers = Array.isArray(sg.calibratedAnswers) ? sg.calibratedAnswers : [];
                    const calLynx = calAnswers.filter((a) => Number(a.km) >= 100).length;
                    const isBusy = suggestionBusyId === sg.id;
                    const isPublishOpen = publishOpenId === sg.id;
                    const displayPrompt = sg.calibratedPrompt || sg.prompt;
                    const displayRule = sg.calibratedRuleNote || sg.ruleNote;
                    const creditLabel = formatSuggestionCredit(sg);
                    const tomorrowStr = getTomorrowLisbonStr();
                    const upcomingJourneys = curatorSchedule?.upcomingJourneys || [];

                    // Build quick-pick future dates (scheduled upcoming journeys first, plus next 4 future days)
                    const quickDates = [];
                    const seenQuick = new Set();
                    for (const uj of upcomingJourneys.slice(0, 5)) {
                      if (uj.dateStr && !seenQuick.has(uj.dateStr)) {
                        seenQuick.add(uj.dateStr);
                        quickDates.push({
                          dateStr: uj.dateStr,
                          label: `${formatArchiveDatePt(uj.dateStr)} (#${String(uj.number).padStart(3, '0')})`,
                          existing: uj,
                        });
                      }
                    }
                    for (let offset = 0; offset < 5 && quickDates.length < 5; offset++) {
                      const d = addDaysToDateStr(tomorrowStr, offset);
                      if (!seenQuick.has(d)) {
                        seenQuick.add(d);
                        quickDates.push({
                          dateStr: d,
                          label: `${formatArchiveDatePt(d)} (novo)`,
                          existing: null,
                        });
                      }
                    }

                    const targetJourney = isPublishOpen
                      ? upcomingJourneys.find((j) => j.dateStr === publishDate) || null
                      : null;
                    const replacedSlot = targetJourney?.questions?.[publishSlotIndex] || null;
                    const targetCategoryLabel =
                      replacedSlot?.category || CATEGORIES[publishSlotIndex] || sg.category;

                    return (
                      <div key={sg.id} className="card-subtle stack-sm">
                        <div className="row-between" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                          <span className="category-tag">
                            {sg.category} · {sg.authorName || 'Anónimo'} {sg.district ? `(${sg.district})` : ''}
                          </span>
                          <div className="row" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
                            {sg.status === 'scheduled' && sg.scheduledDateStr && (
                              <span className="km-badge" style={{ background: 'var(--olive-soft)', color: 'var(--olive)' }}>
                                Agendada · {sg.scheduledDateStr}
                                {sg.scheduledJourneyNumber
                                  ? ` (#${String(sg.scheduledJourneyNumber).padStart(3, '0')}${
                                      Number.isInteger(sg.scheduledSlotIndex) ? ` · P${sg.scheduledSlotIndex + 1}` : ''
                                    })`
                                  : ''}
                              </span>
                            )}
                            {calAnswers.length > 0 && (
                              <span className="km-badge" style={{ background: 'var(--ochre-soft)', color: '#6b490a' }}>
                                {calAnswers.length} resp. · {calLynx} {calLynx === 1 ? 'Lince' : 'Linces'}
                              </span>
                            )}
                            <span className="km-badge" style={{ background: 'var(--azulejo-soft)', color: 'var(--azulejo)' }}>
                              {sg.status}
                            </span>
                          </div>
                        </div>

                        <strong>{displayPrompt}</strong>
                        {displayRule && <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{displayRule}</div>}
                        {creditLabel && (
                          <span className="author-credit-chip">
                            <Lightbulb size={13} />
                            Pergunta sugerida por {creditLabel}
                          </span>
                        )}

                        {calAnswers.length > 0 ? (
                          <details style={{ fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
                            <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--ink-muted)' }}>
                              Ver lista calibrada ({calAnswers.length} respostas)
                            </summary>
                            <div className="answer-tier-grid" style={{ marginTop: '0.45rem' }}>
                              {calAnswers.map((a) => (
                                <span key={a.name} className="answer-chip" style={{ fontSize: '0.78rem' }}>
                                  {a.name} <strong>({a.km} km)</strong>
                                </span>
                              ))}
                            </div>
                          </details>
                        ) : (
                          sg.exampleAnswers && (
                            <div style={{ fontSize: '0.82rem', color: 'var(--ink-soft)' }}>Exemplos: {sg.exampleAnswers}</div>
                          )
                        )}

                        <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                          {sg.status !== 'rejected' && (
                            <button
                              type="button"
                              className={`btn btn-sm ${sg.status === 'scheduled' ? 'btn-secondary' : 'btn-primary'}`}
                              disabled={isBusy}
                              onClick={() => openPublishDrawer(sg)}
                            >
                              <Calendar size={14} />
                              {isPublishOpen
                                ? 'Fechar publicação'
                                : sg.status === 'scheduled'
                                  ? 'Alterar data futura'
                                  : sg.status === 'pending'
                                    ? 'Aprovar e publicar em data futura'
                                    : 'Publicar numa data futura'}
                            </button>
                          )}
                          {sg.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={isBusy}
                                onClick={() => handleSuggestionStatus(sg.id, 'approved')}
                              >
                                <Sparkles size={14} />
                                {isBusy ? 'A calibrar…' : 'Só aprovar e calibrar'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={isBusy}
                                onClick={() => handleSuggestionStatus(sg.id, 'rejected')}
                              >
                                Arquivar
                              </button>
                            </>
                          )}
                          {sg.status !== 'rejected' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={isBusy}
                              onClick={() => handleCalibrateSuggestion(sg.id)}
                            >
                              <Sparkles size={14} />
                              {isBusy ? 'A calibrar…' : calAnswers.length > 0 ? 'Recalibrar IA' : 'Calibrar IA'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={isBusy}
                            onClick={() => {
                              setImportedSuggestion(sg);
                              setCuratorSubtab('scheduler');
                            }}
                            title="Abrir no editor completo de 7 perguntas"
                          >
                            Editar no Agendador
                          </button>
                        </div>

                        {isPublishOpen && (
                          <div
                            className="stack-sm"
                            style={{
                              marginTop: '0.45rem',
                              padding: '0.85rem',
                              borderRadius: '12px',
                              border: '1px solid rgba(31, 95, 139, 0.25)',
                              background: 'var(--bg-card)',
                            }}
                          >
                            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                              Publicar numa data futura (substitui 1 pergunta)
                            </div>

                            {quickDates.length > 0 && (
                              <div className="row" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
                                {quickDates.map((qd) => (
                                  <button
                                    key={qd.dateStr}
                                    type="button"
                                    className={`subtab ${publishDate === qd.dateStr ? 'active' : ''}`}
                                    style={{ fontSize: '0.78rem', padding: '0.25rem 0.6rem' }}
                                    onClick={() => {
                                      setPublishDate(qd.dateStr);
                                      setPublishSlotIndex(getDefaultSlotForSuggestion(sg, qd.dateStr));
                                    }}
                                  >
                                    {qd.label}
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="grid-2">
                              <label className="stack-sm">
                                <span style={{ fontWeight: 600, fontSize: '0.82rem' }}>Data futura (hora de Lisboa)</span>
                                <input
                                  type="date"
                                  className="input"
                                  min={tomorrowStr}
                                  value={publishDate}
                                  onChange={(e) => {
                                    const nextD = e.target.value;
                                    setPublishDate(nextD);
                                    setPublishSlotIndex(getDefaultSlotForSuggestion(sg, nextD));
                                  }}
                                />
                              </label>
                              <label className="stack-sm">
                                <span style={{ fontWeight: 600, fontSize: '0.82rem' }}>Crédito exibido aos jogadores</span>
                                <input
                                  className="input"
                                  placeholder="Ex: João · Coimbra"
                                  value={publishCredit}
                                  onChange={(e) => setPublishCredit(e.target.value)}
                                  maxLength={80}
                                />
                              </label>
                            </div>

                            {targetJourney ? (
                              <label className="stack-sm">
                                <span style={{ fontWeight: 600, fontSize: '0.82rem' }}>
                                  Pergunta a substituir na Jornada #{String(targetJourney.number).padStart(3, '0')} ({targetJourney.dateStr})
                                </span>
                                <select
                                  className="select"
                                  value={publishSlotIndex}
                                  onChange={(e) => setPublishSlotIndex(Number(e.target.value))}
                                >
                                  {(targetJourney.questions || []).map((jq, idx) => (
                                    <option key={idx} value={idx}>
                                      P{idx + 1} · {jq.category} — {jq.prompt}
                                      {jq.suggestedBy ? ` [Crédito: ${jq.suggestedBy}]` : ''}
                                    </option>
                                  ))}
                                </select>
                                {replacedSlot && (
                                  <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                                    Vai substituir <strong>P{publishSlotIndex + 1} ({replacedSlot.category})</strong>: "{replacedSlot.prompt}"
                                    {replacedSlot.suggestedBy && (
                                      <span style={{ color: 'var(--terracotta)', fontWeight: 600 }}>
                                        {' '}· Atenção: esta pergunta já tem crédito de {replacedSlot.suggestedBy}.
                                      </span>
                                    )}
                                  </div>
                                )}
                              </label>
                            ) : (
                              <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                                Ainda não existe jornada agendada para <strong>{publishDate || 'esta data'}</strong>. Ao publicar, o Autopiloto cria automaticamente as outras 6 perguntas auditadas e coloca esta em <strong>P{publishSlotIndex + 1} ({targetCategoryLabel})</strong>.
                              </div>
                            )}

                            {publishCredit.trim() && (
                              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <span>Pré-visualização no jogo:</span>
                                <span className="author-credit-chip">
                                  <Lightbulb size={13} />
                                  Pergunta sugerida por {publishCredit.trim()}
                                </span>
                              </div>
                            )}

                            <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="btn btn-terracotta btn-sm"
                                disabled={isBusy || !publishDate || publishDate < tomorrowStr}
                                onClick={() => handlePublishSuggestion(sg)}
                              >
                                <CheckCircle2 size={15} />
                                {isBusy
                                  ? calAnswers.length < 5
                                    ? 'A calibrar IA e publicar…'
                                    : 'A publicar…'
                                  : targetJourney
                                    ? `Substituir em ${publishDate} (#${String(targetJourney.number).padStart(3, '0')})`
                                    : `Publicar em ${publishDate} (com Autopiloto)`}
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={isBusy}
                                onClick={() => setPublishOpenId('')}
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
