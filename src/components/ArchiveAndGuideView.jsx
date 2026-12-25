import React, { useEffect, useState } from 'react';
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
  X,
} from 'lucide-react';
import { ANIMALS } from '../data/animals.js';
import { FaunaIcon } from './VoltinhaArt.jsx';
import { LighthouseArchiveScene } from './PortugueseScenes.jsx';
import { ROUTE_LIST } from '../data/routes.js';
import { CATEGORIES } from '../data/journeys.js';
import { apiFetch } from '../firebase.js';
import AzulejoDivider from './AzulejoDivider.jsx';
import { AdSenseSlot, BicaSupportCard } from './MonetizationWidgets.jsx';
import JourneyScheduler from './JourneyScheduler.jsx';
import TrafficDashboard from './TrafficDashboard.jsx';
import DailyReminderCard from './DailyReminderCard.jsx';
import { VISUAL_THEMES } from '../utils/guestStorage.js';

export function ArchiveView({ journeys, user, appConfig = {}, onRequireSignIn, onPlayArchive }) {
  const [inspecting, setInspecting] = useState(null);
  const [loadingInspect, setLoadingInspect] = useState(false);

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
        <div className="row-between">
          <div>
            <span className="category-tag">
              Arquivo · {inspecting.journey.badgeLabel || `Voltinha #${String(inspecting.journey.number).padStart(3, '0')}`}
            </span>
            <h1 style={{ fontSize: '1.7rem' }}>{inspecting.journey.theme || inspecting.journey.route?.name}</h1>
          </div>
          <button className="btn btn-secondary" onClick={() => setInspecting(null)}>
            Voltar ao arquivo
          </button>
        </div>
        {inspecting.questions.map((q) => (
          <div key={q.index} className="card stack-sm">
            <div className="category-tag">{q.index + 1}. {q.category}</div>
            <h3 style={{ fontSize: '1.15rem' }}>{q.prompt}</h3>
            <div className="answer-tier-grid">
              {q.answers.map((a) => (
                <span key={a.name} className="answer-chip">
                  {a.animal.emoji} {a.name}{' '}
                  <strong style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                    {a.km} km{a.percent !== null && a.percent !== undefined ? ` · ${a.percent}%` : ''}
                  </strong>
                </span>
              ))}
            </div>
          </div>
        ))}
        <AdSenseSlot config={appConfig} placement="archive" />
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <LighthouseArchiveScene subtitle="Arquivo & Edições Especiais · Costa Nova" />
      <div>
        <h1 style={{ fontSize: '1.85rem' }}>Voltinhas Anteriores & Especiais</h1>
        <p style={{ color: 'var(--ink-muted)', fontSize: '0.94rem' }}>
          Joga o Especial Praias gratuitamente, recupera qualquer dia que tenhas perdido (com conta Google) ou explora todas as respostas.
        </p>
      </div>

      {loadingInspect && <div className="card">A carregar respostas…</div>}

      <div className="stack-sm">
        {(journeys || []).map((j) => (
          <div key={j.id} className="card row-between" style={{ padding: '1.1rem 1.25rem' }}>
            <div>
              <div className="row">
                <span className="category-tag">
                  {j.badgeLabel ? j.badgeLabel : `#${String(j.number).padStart(3, '0')} · ${j.dateStr}`}
                </span>
                {j.isToday && (
                  <span className="km-badge" style={{ background: 'var(--terracotta-soft)', color: 'var(--terracotta-dark)' }}>
                    Hoje
                  </span>
                )}
                {j.isSpecial && (
                  <span
                    className="km-badge"
                    style={
                      j.isSub15
                        ? { background: 'var(--olive-soft)', color: 'var(--olive)' }
                        : { background: 'var(--azulejo-soft)', color: 'var(--azulejo)' }
                    }
                  >
                    {j.isSub15
                      ? '⚡ Pack Jovem'
                      : j.id === 'natal-01'
                        ? '🎄 Especial'
                        : j.id === 'vinhos-01'
                          ? '🍷 Especial'
                          : '🏖️ Especial'}
                  </span>
                )}
                {j.isAbroad && (
                  <span className="km-badge" style={{ background: 'var(--azulejo-soft)', color: 'var(--azulejo)' }}>
                    Pelo Mundo
                  </span>
                )}
                {j.completed && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: 'var(--olive)', fontSize: '0.82rem', fontWeight: 700 }}>
                    <CheckCircle2 size={15} /> Concluída
                  </span>
                )}
              </div>
              <h3 style={{ fontSize: '1.18rem', marginTop: '0.2rem' }}>{j.theme || j.routeName}</h3>
              <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                {j.routeName} · {j.totalPlayers} {j.totalPlayers === 1 ? 'viajante' : 'viajantes'}
              </div>
            </div>

            <div className="row">
              {!j.isToday && (
                <button className="btn btn-secondary btn-sm" onClick={() => openAnswers(j.id)}>
                  <Eye size={15} />
                  Respostas
                </button>
              )}
              {!j.isToday && (
                <button className="btn btn-primary btn-sm" onClick={() => handlePlay(j)}>
                  <Play size={15} />
                  {j.completed ? 'Ver resultado' : 'Jogar'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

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
  const [missedList, setMissedList] = useState([]);
  const [missedKmChoice, setMissedKmChoice] = useState({});
  const [missedAliasTarget, setMissedAliasTarget] = useState({});
  const [missedStatusMsg, setMissedStatusMsg] = useState('');
  const [curatorLoading, setCuratorLoading] = useState(false);
  const [appealKmChoice, setAppealKmChoice] = useState({});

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
  }, [profile?.nickname, profile?.district]);

  async function loadCurator() {
    if (!isAdmin) return;
    setCuratorLoading(true);
    try {
      const [overview, missedRes] = await Promise.all([
        apiFetch('/api/curator/overview'),
        apiFetch('/api/curator/missed').catch(() => ({ missed: [] })),
      ]);
      setCuratorData(overview);
      setMissedList(missedRes.missed || []);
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
    await apiFetch(`/api/curator/suggestions/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    await loadCurator();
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
              Tráfego & Jogadores
            </button>
            <button
              className={`subtab ${curatorSubtab === 'scheduler' ? 'active' : ''}`}
              onClick={() => setCuratorSubtab('scheduler')}
            >
              <Calendar size={14} style={{ verticalAlign: '-2px', marginRight: '0.3rem' }} />
              Agendador & Cooldown
            </button>
            <button
              className={`subtab ${curatorSubtab === 'reviews' ? 'active' : ''}`}
              onClick={() => setCuratorSubtab('reviews')}
            >
              Pedidos & Sugestões ({curatorData.appeals.filter((a) => a.status === 'pending').length + curatorData.suggestions.filter((s) => s.status === 'pending').length})
            </button>
            <button
              className={`subtab ${curatorSubtab === 'missed' ? 'active' : ''}`}
              onClick={() => setCuratorSubtab('missed')}
            >
              Radar de Falhas ({missedList.length})
            </button>
            <button
              className={`subtab ${curatorSubtab === 'monetization' ? 'active' : ''}`}
              onClick={() => setCuratorSubtab('monetization')}
            >
              AdSense & Bica
            </button>
          </div>

          {curatorSubtab === 'traffic' && (
            <TrafficDashboard appConfig={appConfig} onConfigSaved={onConfigSaved} />
          )}

          {curatorSubtab === 'scheduler' && (
            <JourneyScheduler
              importedSuggestion={importedSuggestion}
              onClearImport={() => setImportedSuggestion(null)}
              onJourneyScheduled={onJourneyScheduled}
            />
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
                <h2 style={{ fontSize: '1.3rem' }}>Sugestões de Perguntas da Comunidade ({curatorData.suggestions.length})</h2>
                {curatorData.suggestions.length === 0 ? (
                  <p style={{ color: 'var(--ink-muted)' }}>Sem sugestões submetidas ainda.</p>
                ) : (
                  curatorData.suggestions.map((sg) => (
                    <div key={sg.id} className="card-subtle stack-sm">
                      <div className="row-between">
                        <span className="category-tag">{sg.category} · {sg.authorName || 'Anónimo'} {sg.district ? `(${sg.district})` : ''}</span>
                        <span className="km-badge" style={{ background: 'var(--azulejo-soft)', color: 'var(--azulejo)' }}>{sg.status}</span>
                      </div>
                      <strong>{sg.prompt}</strong>
                      {sg.ruleNote && <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{sg.ruleNote}</div>}
                      {sg.exampleAnswers && <div style={{ fontSize: '0.82rem', color: 'var(--ink-soft)' }}>Exemplos: {sg.exampleAnswers}</div>}
                      <div className="row">
                        <button
                          className="btn btn-terracotta btn-sm"
                          onClick={() => {
                            setImportedSuggestion(sg);
                            setCuratorSubtab('scheduler');
                          }}
                        >
                          <Calendar size={14} /> Promover para Agenda (+ crédito)
                        </button>
                        {sg.status === 'pending' && (
                          <>
                            <button className="btn btn-primary btn-sm" onClick={() => handleSuggestionStatus(sg.id, 'approved')}>
                              Aprovar
                            </button>
                            <button className="btn btn-secondary btn-sm" onClick={() => handleSuggestionStatus(sg.id, 'rejected')}>
                              Arquivar
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
