import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Check,
  ExternalLink,
  RefreshCw,
  Send,
  Smartphone,
  Monitor,
  Users,
} from 'lucide-react';
import { apiFetch } from '../firebase.js';
import { initGA4 } from '../utils/analytics.js';
import LiveWorldMap from './LiveWorldMap.jsx';

const MODE_LABELS = {
  today: '🧭 Voltinha de Hoje',
  family: '👥 Voltinha em Grupo',
  natal: '✨ Especial Natal',
  praias: '🏖️ Especial Praias',
  vinhos: '🍷 Especial Vinhos',
  leagues: '🏆 Ranking & Ligas',
  archive: '📚 Arquivo',
  live: '📡 Ao Vivo',
  more: '⚙️ Mais',
};

export default function TrafficDashboard({ appConfig = {}, onConfigSaved }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [ga4Input, setGa4Input] = useState(appConfig.ga4MeasurementId || '');
  const [ga4Saving, setGa4Saving] = useState(false);
  const [ga4Status, setGa4Status] = useState('');

  // Reminders admin state (FCM VAPID key + WhatsApp Channel + Push broadcast)
  const [vapidInput, setVapidInput] = useState(appConfig.fcmVapidKey || '');
  const [waChannelInput, setWaChannelInput] = useState(appConfig.whatsappChannelUrl || '');
  const [remSaving, setRemSaving] = useState(false);
  const [remStatus, setRemStatus] = useState('');
  const [pushCount, setPushCount] = useState(0);
  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [pushSending, setPushSending] = useState(false);
  const [pushSendResult, setPushSendResult] = useState('');

  useEffect(() => {
    setGa4Input(appConfig.ga4MeasurementId || '');
    setVapidInput(appConfig.fcmVapidKey || '');
    setWaChannelInput(appConfig.whatsappChannelUrl || '');
  }, [appConfig.ga4MeasurementId, appConfig.fcmVapidKey, appConfig.whatsappChannelUrl]);

  async function loadTraffic(silent = false) {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [res, remStats] = await Promise.all([
        apiFetch('/api/curator/traffic'),
        apiFetch('/api/curator/reminders/stats').catch(() => ({ activeSubscribers: 0 })),
      ]);
      setData(res);
      setPushCount(remStats.activeSubscribers || 0);
    } catch (err) {
      setError(err.message || 'Erro ao carregar tráfego.');
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    loadTraffic(false);
    const iv = setInterval(() => loadTraffic(true), 30000);
    return () => clearInterval(iv);
  }, []);

  async function handleSaveGa4(e) {
    e.preventDefault();
    setGa4Saving(true);
    setGa4Status('');
    const trimmed = ga4Input.trim().toUpperCase();
    if (trimmed && !/^(G|GTM)-[A-Z0-9]{4,20}$/.test(trimmed)) {
      setGa4Status('Formato inválido. Usa um ID do tipo G-XXXXXXXXXX ou GTM-XXXXXXXX (ou deixa vazio para desligar).');
      setGa4Saving(false);
      return;
    }
    try {
      const res = await apiFetch('/api/curator/config', {
        method: 'POST',
        body: JSON.stringify({ ga4MeasurementId: trimmed, ga4Only: true }),
      });
      if (res?.config) {
        onConfigSaved?.(res.config);
        if (res.config.ga4MeasurementId) {
          initGA4(res.config.ga4MeasurementId);
          setGa4Status(`✅ Google Analytics 4 ligado (${res.config.ga4MeasurementId})! Já está a recolher eventos em tempo real.`);
        } else {
          setGa4Status('GA4 desativado.');
        }
      }
    } catch (err) {
      setGa4Status(err.message || 'Erro ao guardar GA4.');
    } finally {
      setGa4Saving(false);
    }
  }

  const maxHourly = Math.max(1, ...(data?.hourly24h || []).map((b) => b.visitors));
  const totalDevices = (data?.deviceBreakdown24h?.mobile || 0) + (data?.deviceBreakdown24h?.desktop || 0);
  const mobilePct = totalDevices > 0 ? Math.round(((data?.deviceBreakdown24h?.mobile || 0) / totalDevices) * 100) : 0;

  return (
    <div className="stack-md">
      {/* Online Now Hero Card */}
      <div className="card stack-md">
        <div className="row-between">
          <div>
            <span className="traffic-live-pill">
              <span className="traffic-live-dot" />
              AO VIVO · ATUALIZA A CADA 30s
            </span>
            <h2 style={{ fontSize: '1.35rem', marginTop: '0.35rem' }}>
              Tráfego & Jogadores da Voltinha
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => loadTraffic(false)}
            disabled={loading}
          >
            <RefreshCw size={15} />
            {loading ? 'A atualizar…' : 'Atualizar'}
          </button>
        </div>

        {error && <div className="feedback-box error">{error}</div>}

        {data && (
          <>
            <div className="traffic-online-banner">
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
                <span className="traffic-online-number">{data.onlineNow.visitors}</span>
                <span style={{ fontWeight: 700, fontSize: '1.02rem' }}>
                  {data.onlineNow.visitors === 1 ? 'utilizador online agora' : 'utilizadores online agora'}
                </span>
                <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                  (últimos 5 min · {data.onlineNow.signedIn} com conta Google)
                </span>
              </div>
              {Object.keys(data.onlineNow.byMode || {}).length > 0 && (
                <div className="party-mini-scores" style={{ marginTop: '0.45rem' }}>
                  {Object.entries(data.onlineNow.byMode).map(([m, count]) => (
                    <span key={m} className="party-mini-chip">
                      <span>{MODE_LABELS[m] || m}</span>
                      <strong>{count}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* 4 Time-Window Cards: 1h, 5h, 24h, 7d */}
            <div className="traffic-windows-grid">
              {[
                ['h1', 'Última 1 hora'],
                ['h5', 'Últimas 5 horas'],
                ['h24', 'Últimas 24 horas'],
                ['d7', 'Últimos 7 dias'],
              ].map(([key, label]) => {
                const w = data.windows?.[key] || {};
                return (
                  <div key={key} className="traffic-window-card">
                    <div className="traffic-window-label">{label}</div>
                    <div className="traffic-window-main">
                      <Users size={18} color="var(--azulejo)" />
                      <strong>{w.visitors ?? 0}</strong>
                      <span>únicos</span>
                    </div>
                    <div className="traffic-window-stats">
                      <div>▶ Iniciadas: <strong>{w.journeysStarted ?? 0}</strong></div>
                      <div>🏁 Concluídas: <strong>{w.journeysCompleted ?? 0}</strong></div>
                      <div>👥 Grupo: <strong>{w.familyGames ?? 0}</strong></div>
                      <div>💬 WhatsApp: <strong>{w.whatsappShares ?? 0}</strong></div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 24h Hourly Bar Chart */}
            <div className="stack-sm">
              <div className="row-between">
                <strong style={{ fontSize: '0.92rem' }}>
                  <BarChart3 size={15} style={{ verticalAlign: '-2px', marginRight: '0.35rem' }} />
                  Atividade hora a hora (últimas 24h · hora de Lisboa)
                </strong>
                <span style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
                  Atualizado: {new Date(data.generatedAt).toLocaleTimeString('pt-PT')}
                </span>
              </div>
              <div className="traffic-chart-wrap" aria-label="Gráfico de visitantes por hora nas últimas 24 horas">
                {(data.hourly24h || []).map((b, i) => {
                  const pct = Math.max(b.visitors > 0 ? 10 : 3, Math.round((b.visitors / maxHourly) * 100));
                  return (
                    <div
                      key={i}
                      className="traffic-bar-col"
                      title={`${b.hourLabel}: ${b.visitors} visitantes · ${b.events} eventos`}
                    >
                      <span className="traffic-bar-val">{b.visitors > 0 ? b.visitors : ''}</span>
                      <div className="traffic-bar-fill" style={{ height: `${pct}%` }} />
                      <span className="traffic-bar-label">{i % 3 === 0 || i === 23 ? b.hourLabel : ''}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Device & Mode breakdown (24h) */}
            <div className="grid-2">
              <div className="card-subtle stack-sm">
                <strong style={{ fontSize: '0.9rem' }}>Dispositivos (últimas 24h)</strong>
                <div className="row-between" style={{ fontSize: '0.86rem' }}>
                  <span>
                    <Smartphone size={14} style={{ verticalAlign: '-2px', marginRight: '0.25rem' }} />
                    Telemóvel: <strong>{data.deviceBreakdown24h?.mobile || 0}</strong> ({mobilePct}%)
                  </span>
                  <span>
                    <Monitor size={14} style={{ verticalAlign: '-2px', marginRight: '0.25rem' }} />
                    Desktop: <strong>{data.deviceBreakdown24h?.desktop || 0}</strong> ({totalDevices ? 100 - mobilePct : 0}%)
                  </span>
                </div>
                <div className="timer-bar-outer">
                  <div className="timer-bar-inner" style={{ width: `${mobilePct}%`, background: 'var(--azulejo)' }} />
                </div>
              </div>

              <div className="card-subtle stack-sm">
                <strong style={{ fontSize: '0.9rem' }}>Modos mais jogados (últimas 24h)</strong>
                <div className="party-mini-scores">
                  {Object.keys(data.modeBreakdown24h || {}).length === 0 ? (
                    <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>Sem dados ainda nas últimas 24h.</span>
                  ) : (
                    Object.entries(data.modeBreakdown24h)
                      .sort((a, b) => b[1] - a[1])
                      .map(([m, count]) => (
                        <span key={m} className="party-mini-chip">
                          <span>{MODE_LABELS[m] || m}</span>
                          <strong>{count}</strong>
                        </span>
                      ))
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Global Live Players Map */}
      {data && <LiveWorldMap geoMap={data.geoMap} />}

      {/* Google Analytics 4 (GA4) Configuration Card */}
      <form className="card stack-md" onSubmit={handleSaveGa4}>
        <div className="row-between">
          <div>
            <h2 style={{ fontSize: '1.22rem' }}>
              <Activity size={18} style={{ verticalAlign: '-3px', marginRight: '0.4rem' }} />
              Ligação Google Analytics 4 (GA4)
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
              Cola aqui o teu ID do Google Analytics 4 (G-XXXXXXXXXX) ou Google Tag Manager (GTM-XXXXXXXX) para ativar relatórios completos em tempo real sem precisar de novo deploy.
            </p>
          </div>
          <span
            className="km-badge"
            style={{
              background: appConfig.ga4MeasurementId ? '#dcfce7' : 'var(--bg-subtle)',
              color: appConfig.ga4MeasurementId ? '#166534' : 'var(--ink-muted)',
            }}
          >
            {appConfig.ga4MeasurementId ? `✓ Ativo (${appConfig.ga4MeasurementId})` : 'Por configurar'}
          </span>
        </div>

        <div className="duel-creator-form">
          <input
            id="ga4-measurement-input"
            className="input"
            placeholder="G-XXXXXXXXXX ou GTM-XXXXXXXX"
            value={ga4Input}
            onChange={(e) => setGa4Input(e.target.value)}
            maxLength={32}
            style={{ flex: '1 1 220px' }}
          />
          <button type="submit" className="btn btn-primary" disabled={ga4Saving}>
            <Check size={16} />
            {ga4Saving ? 'A guardar…' : 'Guardar GA4'}
          </button>
          <a
            className="btn btn-secondary"
            href="https://analytics.google.com/"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={15} />
            Abrir GA4
          </a>
        </div>

        {ga4Status && (
          <div style={{ fontSize: '0.86rem', fontWeight: 700, color: ga4Status.startsWith('✅') ? 'var(--olive)' : 'var(--terracotta)' }}>
            {ga4Status}
          </div>
        )}
      </form>

      {/* Daily Reminders Config (WhatsApp Channel + FCM Push Broadcast) */}
      <div className="card stack-md">
        <div className="row-between">
          <div>
            <h2 style={{ fontSize: '1.22rem' }}>
              <Bell size={18} style={{ verticalAlign: '-3px', marginRight: '0.4rem' }} />
              Lembretes Diários (Push FCM & Canal de WhatsApp)
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
              Cola o link do teu Canal de WhatsApp e a Web Push VAPID key do Firebase para ativar lembretes diários sem precisar de novo deploy.
            </p>
          </div>
          <span className="km-badge" style={{ background: 'var(--azulejo-soft)', color: 'var(--azulejo-dark)' }}>
            {pushCount} {pushCount === 1 ? 'subscritor Push' : 'subscritores Push'}
          </span>
        </div>

        <form
          className="stack-sm"
          onSubmit={async (e) => {
            e.preventDefault();
            setRemSaving(true);
            setRemStatus('');
            try {
              const res = await apiFetch('/api/curator/config', {
                method: 'POST',
                body: JSON.stringify({
                  remindersOnly: true,
                  fcmVapidKey: vapidInput.trim(),
                  whatsappChannelUrl: waChannelInput.trim(),
                }),
              });
              if (res?.config) {
                onConfigSaved?.(res.config);
                setRemStatus('✅ Definições de lembretes guardadas e ativas!');
              }
            } catch (err) {
              setRemStatus(err.message || 'Erro ao guardar lembretes.');
            } finally {
              setRemSaving(false);
            }
          }}
        >
          <div className="grid-2">
            <label className="stack-sm">
              <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Link do Canal de WhatsApp</span>
              <input
                className="input"
                placeholder="https://whatsapp.com/channel/..."
                value={waChannelInput}
                onChange={(e) => setWaChannelInput(e.target.value)}
              />
            </label>
            <label className="stack-sm">
              <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Firebase Web Push VAPID Key</span>
              <input
                className="input"
                placeholder="BEl62iUYgUivxIkv69yViEuiBIa..."
                value={vapidInput}
                onChange={(e) => setVapidInput(e.target.value)}
              />
            </label>
          </div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={remSaving}>
              <Check size={15} />
              {remSaving ? 'A guardar…' : 'Guardar Lembretes'}
            </button>
            <a
              className="btn btn-secondary btn-sm"
              href="https://console.firebase.google.com/project/terriola-pt-game/settings/cloudmessaging"
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={14} />
              Obter VAPID Key no Firebase
            </a>
          </div>
          {remStatus && (
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: remStatus.startsWith('✅') ? 'var(--olive)' : 'var(--terracotta)' }}>
              {remStatus}
            </div>
          )}
        </form>

        <form
          className="card-subtle stack-sm"
          onSubmit={async (e) => {
            e.preventDefault();
            setPushSending(true);
            setPushSendResult('');
            try {
              const res = await apiFetch('/api/curator/reminders/send', {
                method: 'POST',
                body: JSON.stringify({ title: pushTitle, body: pushBody }),
              });
              setPushSendResult(
                `✅ Enviado a ${res.sent} subscritores (ignorados ${res.skippedAlreadyPlayed} que já jogaram hoje${res.failed ? `, ${res.failed} falharam` : ''}).`
              );
              loadTraffic(true);
            } catch (err) {
              setPushSendResult(err.message || 'Erro ao enviar notificações.');
            } finally {
              setPushSending(false);
            }
          }}
        >
          <strong style={{ fontSize: '0.92rem' }}>Enviar Push de Lembrete Agora (só para quem ainda não jogou hoje)</strong>
          <div className="grid-2">
            <input
              className="input"
              placeholder="Título (opcional — usa o tema de hoje por defeito)"
              value={pushTitle}
              onChange={(e) => setPushTitle(e.target.value)}
              maxLength={80}
            />
            <input
              className="input"
              placeholder="Mensagem (opcional)"
              value={pushBody}
              onChange={(e) => setPushBody(e.target.value)}
              maxLength={180}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-terracotta btn-sm" disabled={pushSending || pushCount === 0}>
              <Send size={14} />
              {pushSending ? 'A enviar…' : `Enviar Push (${pushCount})`}
            </button>
          </div>
          {pushSendResult && (
            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: pushSendResult.startsWith('✅') ? 'var(--olive)' : 'var(--terracotta)' }}>
              {pushSendResult}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
