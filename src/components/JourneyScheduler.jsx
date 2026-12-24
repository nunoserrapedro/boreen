import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { CATEGORIES } from '../data/journeys.js';
import { ROUTE_LIST } from '../data/routes.js';
import { TOPIC_TAGS, TOPIC_TAG_MAP, getSuggestedRouteForDate } from '../engine/scheduler.js';
import { apiFetch } from '../firebase.js';

function createEmptyQuestions() {
  return CATEGORIES.map((category) => {
    const firstTag = TOPIC_TAGS.find((t) => t.category === category)?.id || 'vida:cotidiano';
    return {
      category,
      topicTag: firstTag,
      prompt: '',
      ruleNote: '',
      suggestedBy: '',
      sourceSuggestionId: '',
      isPerson: false,
      answersRaw: '',
    };
  });
}

function parseAnswersRaw(raw) {
  return String(raw || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|').map((p) => p.trim());
      const name = parts[0] || '';
      const km = Number(parts[1]) || 40;
      const aliases = parts[2]
        ? parts[2]
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean)
        : [];
      return { name, km, aliases };
    })
    .filter((a) => a.name.length > 0);
}

export default function JourneyScheduler({ importedSuggestion, onClearImport, onJourneyScheduled }) {
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cooldownDays, setCooldownDays] = useState(14);
  const [dateStr, setDateStr] = useState('');
  const [routeId, setRouteId] = useState('en2');
  const [theme, setTheme] = useState('');
  const [allowOverride, setAllowOverride] = useState(false);
  const [questions, setQuestions] = useState(createEmptyQuestions);

  const [validation, setValidation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  async function loadSchedule(targetDate = '', cd = cooldownDays) {
    setLoading(true);
    setErrorMsg('');
    try {
      const qs = new URLSearchParams();
      if (targetDate) qs.set('date', targetDate);
      qs.set('cooldown', String(cd));
      const data = await apiFetch(`/api/curator/schedule?${qs.toString()}`);
      setSchedule(data);
      if (!targetDate) {
        setDateStr(data.nextAvailableDate);
        setRouteId(data.suggestedRouteId);
      } else {
        setRouteId(data.suggestedRouteId);
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSchedule('', cooldownDays);
  }, []);

  // Import a community UGC suggestion directly into the matching category slot with author credit
  useEffect(() => {
    if (!importedSuggestion) return;
    const catIdx = CATEGORIES.indexOf(importedSuggestion.category);
    const targetIdx = catIdx >= 0 ? catIdx : 0;
    const rawLines = (importedSuggestion.exampleAnswers || '')
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name, i) => `${name} | ${[10, 25, 40, 55, 75, 100][Math.min(5, i)]}`)
      .join('\n');

    const creditParts = [importedSuggestion.authorName, importedSuggestion.district]
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    const creditLabel = creditParts.join(' · ');

    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === targetIdx
          ? {
              ...q,
              prompt: importedSuggestion.prompt || q.prompt,
              ruleNote: importedSuggestion.ruleNote || q.ruleNote,
              suggestedBy: creditLabel || q.suggestedBy,
              sourceSuggestionId: importedSuggestion.id || '',
              answersRaw: rawLines || q.answersRaw,
            }
          : q
      )
    );
    setStatusMsg(
      `Sugestão promovida para a Pergunta ${targetIdx + 1} (${CATEGORIES[targetIdx]})${creditLabel ? ` com crédito "${creditLabel}"` : ''}!`
    );
    onClearImport?.();
  }, [importedSuggestion]);

  function handleDateChange(nextDate) {
    setDateStr(nextDate);
    setValidation(null);
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      setRouteId(getSuggestedRouteForDate(nextDate));
      loadSchedule(nextDate, cooldownDays);
    }
  }

  function handleCooldownChange(nextCd) {
    setCooldownDays(nextCd);
    setValidation(null);
    loadSchedule(dateStr, nextCd);
  }

  function updateQuestion(idx, partial) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...partial } : q)));
    setValidation(null);
  }

  function buildPayload() {
    return {
      dateStr,
      routeId,
      theme: theme.trim(),
      isAbroad: routeId === 'lusofonia',
      cooldownDays,
      allowCooldownOverride: allowOverride,
      questions: questions.map((q) => ({
        category: q.category,
        topicTag: q.topicTag,
        prompt: q.prompt.trim(),
        ruleNote: q.ruleNote.trim(),
        suggestedBy: (q.suggestedBy || '').trim(),
        sourceSuggestionId: q.sourceSuggestionId || '',
        isPerson: q.isPerson,
        answers: parseAnswersRaw(q.answersRaw),
      })),
    };
  }

  async function handleValidate() {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await apiFetch('/api/curator/journeys/validate', {
        method: 'POST',
        body: JSON.stringify(buildPayload()),
      });
      setValidation(res);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSchedule(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await apiFetch('/api/curator/journeys', {
        method: 'POST',
        body: JSON.stringify(buildPayload()),
      });
      setStatusMsg(
        `Jornada #${String(res.journey.number).padStart(3, '0')} agendada para ${res.journey.dateStr} (abre à meia-noite de Lisboa)!`
      );
      setQuestions(createEmptyQuestions());
      setTheme('');
      setValidation(null);
      await loadSchedule('', cooldownDays);
      onJourneyScheduled?.();
    } catch (err) {
      setErrorMsg(err.message);
      await handleValidate();
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteUpcoming(id) {
    if (!window.confirm(`Remover a jornada futura #${id}?`)) return;
    try {
      await apiFetch(`/api/curator/journeys/${id}`, { method: 'DELETE' });
      await loadSchedule(dateStr, cooldownDays);
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  const cooldownMap = schedule?.cooldownMap || {};
  const cooldownEntries = Object.values(cooldownMap).sort((a, b) => a.daysApart - b.daysApart);

  return (
    <div className="stack-md">
      {/* Rollover status & upcoming queue */}
      <div className="card stack-md">
        <div className="row-between">
          <div>
            <span className="category-tag">
              <Clock size={14} /> Meia-noite de Lisboa · Hoje: {schedule?.todayLisbonStr || '…'}
            </span>
            <h2 style={{ fontSize: '1.3rem', marginTop: '0.2rem' }}>Fila de Jornadas Agendadas</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
              Jornadas futuras ficam ocultas para os jogadores até às <strong>00:00 (hora de Lisboa)</strong> da data agendada.
            </p>
          </div>
          <span className="km-badge" style={{ background: 'var(--azulejo-soft)', color: 'var(--azulejo)' }}>
            {schedule?.upcomingJourneys?.length || 0} agendada(s)
          </span>
        </div>

        {loading && !schedule ? (
          <p style={{ color: 'var(--ink-muted)' }}>A carregar agenda…</p>
        ) : (
          <div className="stack-sm">
            {schedule?.todayJourney && (
              <div className="card-subtle row-between">
                <div>
                  <span className="km-badge" style={{ background: 'var(--olive-soft)', color: 'var(--olive)', marginRight: '0.5rem' }}>
                    Em direto hoje
                  </span>
                  <strong>
                    #{String(schedule.todayJourney.number).padStart(3, '0')} · {schedule.todayJourney.dateStr}
                  </strong>{' '}
                  — {schedule.todayJourney.theme} ({schedule.todayJourney.routeName})
                </div>
                <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  {schedule.todayJourney.totalPlayers} viajantes
                </span>
              </div>
            )}

            {(schedule?.upcomingJourneys || []).length === 0 ? (
              <div className="card-subtle" style={{ color: 'var(--ink-muted)', fontSize: '0.88rem' }}>
                Ainda não há jornadas futuras agendadas. Usa o agendador abaixo para preparar amanhã ({schedule?.nextAvailableDate})!
              </div>
            ) : (
              schedule.upcomingJourneys.map((j) => (
                <div key={j.id} className="card-subtle row-between">
                  <div>
                    <span className="km-badge" style={{ background: 'var(--ochre-soft)', color: '#7c550b', marginRight: '0.5rem' }}>
                      Agendada
                    </span>
                    <strong>
                      #{String(j.number).padStart(3, '0')} · {j.dateStr}
                    </strong>{' '}
                    — {j.theme} ({j.routeName})
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)', marginTop: '0.2rem' }}>
                      Temas: {j.questions.map((q) => TOPIC_TAG_MAP[q.topicTag]?.label || q.topicTag).join(' · ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleDeleteUpcoming(j.id)}
                    title="Remover rascunho futuro"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Topic Cooldown Radar */}
      <div className="card stack-sm">
        <div className="row-between">
          <div>
            <h3 style={{ fontSize: '1.15rem' }}>Radar de Cooldown para {dateStr || 'próxima data'}</h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              Temas usados nos últimos {cooldownDays} dias (evita repetir sub-temas demasiado próximos):
            </p>
          </div>
          <select
            className="select"
            style={{ width: 'auto', padding: '0.35rem 0.7rem' }}
            value={cooldownDays}
            onChange={(e) => handleCooldownChange(Number(e.target.value))}
          >
            <option value={7}>Cooldown: 7 dias</option>
            <option value={14}>Cooldown: 14 dias</option>
            <option value={30}>Cooldown: 30 dias</option>
          </select>
        </div>

        {cooldownEntries.length === 0 ? (
          <p style={{ fontSize: '0.86rem', color: 'var(--olive)', fontWeight: 600 }}>
            Todos os temas estão livres para {dateStr}!
          </p>
        ) : (
          <div className="answer-tier-grid">
            {cooldownEntries.map((c) => (
              <span
                key={c.tag}
                className="answer-chip"
                style={{ background: 'var(--ochre-soft)', borderColor: 'rgba(184,130,27,0.35)' }}
                title={`Usado em #${String(c.journeyNumber).padStart(3, '0')} (${c.dateStr}): ${c.prompt}`}
              >
                ⏳ {TOPIC_TAG_MAP[c.tag]?.label || c.tag} · há {c.daysApart}d (#{String(c.journeyNumber).padStart(3, '0')})
              </span>
            ))}
          </div>
        )}
      </div>

      {/* New Journey Builder */}
      <form className="card stack-md" onSubmit={handleSchedule}>
        <div className="row-between">
          <div>
            <h2 style={{ fontSize: '1.3rem' }}>Agendar Nova Jornada (7 Perguntas)</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
              Valida automaticamente duplicados em todo o histórico e o cooldown de {cooldownDays} dias por tema.
            </p>
          </div>
        </div>

        <div className="grid-3">
          <label className="stack-sm">
            <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>
              <Calendar size={14} style={{ verticalAlign: '-2px', marginRight: '0.25rem' }} />
              Data (hora de Lisboa)
            </span>
            <input
              type="date"
              className="input"
              value={dateStr}
              onChange={(e) => handleDateChange(e.target.value)}
              required
            />
          </label>
          <label className="stack-sm">
            <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Estrada da semana</span>
            <select className="select" value={routeId} onChange={(e) => setRouteId(e.target.value)}>
              {ROUTE_LIST.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.dayLabel}: {r.name}
                </option>
              ))}
            </select>
          </label>
          <label className="stack-sm">
            <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Título / Tema do dia</span>
            <input
              className="input"
              placeholder="Ex: Natal no Alentejo"
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              maxLength={120}
            />
          </label>
        </div>

        <div className="stack-sm">
          {questions.map((q, idx) => {
            const catTags = TOPIC_TAGS.filter((t) => t.category === q.category);
            const conflict = cooldownMap[q.topicTag];
            const parsedCount = parseAnswersRaw(q.answersRaw).length;

            return (
              <div key={q.category} className="card-subtle stack-sm">
                <div className="row-between">
                  <span className="category-tag">
                    {idx + 1}. {q.category}
                  </span>
                  <div className="row">
                    {conflict ? (
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--terracotta)' }}>
                        ⚠️ Tema em cooldown (há {conflict.daysApart}d · #{String(conflict.journeyNumber).padStart(3, '0')})
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--olive)' }}>
                        ✓ Tema livre
                      </span>
                    )}
                    <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      {parsedCount} respostas
                    </span>
                  </div>
                </div>

                <div className="grid-2">
                  <input
                    className="input"
                    placeholder={`Enunciado da pergunta ${idx + 1}…`}
                    value={q.prompt}
                    onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                    required
                  />
                  <select
                    className="select"
                    value={q.topicTag}
                    onChange={(e) => updateQuestion(idx, { topicTag: e.target.value })}
                  >
                    {catTags.map((t) => (
                      <option key={t.id} value={t.id}>
                        {cooldownMap[t.id] ? `⏳ ${t.label} (há ${cooldownMap[t.id].daysApart}d)` : `✓ ${t.label}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid-2">
                  <input
                    className="input"
                    placeholder="Regra curta (ex: Qualquer concelho do distrito de Braga)"
                    value={q.ruleNote}
                    onChange={(e) => updateQuestion(idx, { ruleNote: e.target.value })}
                  />
                  <input
                    className="input"
                    placeholder="Crédito do jogador (ex: João · Coimbra — opcional)"
                    value={q.suggestedBy || ''}
                    onChange={(e) => updateQuestion(idx, { suggestedBy: e.target.value })}
                    maxLength={80}
                  />
                </div>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', whiteSpace: 'nowrap' }}>
                  <input
                    type="checkbox"
                    checked={q.isPerson}
                    onChange={(e) => updateQuestion(idx, { isPerson: e.target.checked })}
                  />
                  Nomes de pessoas (apelido único conta)
                </label>

                <textarea
                  className="textarea"
                  style={{ minHeight: '76px', fontFamily: 'monospace', fontSize: '0.84rem' }}
                  placeholder={'Uma resposta por linha: Nome | km (10,25,40,55,75,100) | alcunha1, alcunha2\nEx: Pastel de Nata | 10 | pastel de belém, nata'}
                  value={q.answersRaw}
                  onChange={(e) => updateQuestion(idx, { answersRaw: e.target.value })}
                />
              </div>
            );
          })}
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
          <input
            type="checkbox"
            checked={allowOverride}
            onChange={(e) => setAllowOverride(e.target.checked)}
          />
          Permitir exceção de cooldown (ex: edição especial temática — duplicados exatos continuam sempre bloqueados)
        </label>

        {validation && (
          <div className={`feedback-box ${validation.valid ? 'info' : 'error'}`}>
            <div style={{ fontWeight: 700, marginBottom: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              {validation.valid ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              {validation.valid ? 'Pronta a agendar — zero conflitos!' : 'Corrige estes pontos antes de agendar:'}
            </div>
            {validation.errors?.length > 0 && (
              <ul style={{ margin: '0.25rem 0 0 1.2rem', padding: 0 }}>
                {validation.errors.map((er, i) => <li key={i}>{er}</li>)}
              </ul>
            )}
            {validation.warnings?.length > 0 && (
              <ul style={{ margin: '0.35rem 0 0 1.2rem', padding: 0, color: '#7c550b' }}>
                {validation.warnings.map((w, i) => <li key={i}>Aviso: {w}</li>)}
              </ul>
            )}
          </div>
        )}

        {errorMsg && <div className="feedback-box error">{errorMsg}</div>}
        {statusMsg && <div className="feedback-box info" style={{ color: 'var(--olive)', fontWeight: 600 }}>{statusMsg}</div>}

        <div className="row">
          <button type="button" className="btn btn-secondary" onClick={handleValidate} disabled={busy}>
            <ShieldCheck size={16} />
            Verificar duplicados & cooldown
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Plus size={16} />
            {busy ? 'A agendar…' : `Agendar para ${dateStr || 'data escolhida'}`}
          </button>
        </div>
      </form>
    </div>
  );
}
