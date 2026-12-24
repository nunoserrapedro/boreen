import React, { useState } from 'react';
import { Bell, CalendarPlus, Check, MessageCircle } from 'lucide-react';
import {
  downloadDailyCalendarReminder,
  isIosNonStandalone,
  isPushSubscribedLocally,
  subscribeToDailyPush,
} from '../utils/reminders.js';

const REMINDER_HOURS = [
  { hour: 9, label: '09:00 Manhã' },
  { hour: 13, label: '13:00 Almoço' },
  { hour: 20, label: '20:00 Noite' },
];

export default function DailyReminderCard({ appConfig = {}, compact = false }) {
  const [hour, setHour] = useState(20);
  const [pushSubscribed, setPushSubscribed] = useState(isPushSubscribedLocally);
  const [pushBusy, setPushBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [calendarDone, setCalendarDone] = useState(false);

  const whatsappChannelUrl = appConfig?.whatsappChannelUrl || '';
  const vapidKey = appConfig?.fcmVapidKey || '';
  const showIosTip = isIosNonStandalone();

  async function handleEnablePush() {
    setPushBusy(true);
    setStatusMsg('');
    try {
      await subscribeToDailyPush({ vapidKey, preferredHour: hour });
      setPushSubscribed(true);
      setStatusMsg('✅ Lembrete diário por notificação push ativado! Avisamos-te quando sair a próxima Voltinha.');
    } catch (err) {
      setStatusMsg(err.message || 'Não foi possível ativar as notificações.');
    } finally {
      setPushBusy(false);
    }
  }

  function handleDownloadCalendar() {
    downloadDailyCalendarReminder({ hour, minute: 0 });
    setCalendarDone(true);
    setStatusMsg(`📅 Lembrete diário às ${String(hour).padStart(2, '0')}:00 descarregado! Abre o ficheiro .ics para adicionar ao teu Calendário.`);
    setTimeout(() => setCalendarDone(false), 3500);
  }

  return (
    <div className={`card reminder-card stack-sm ${compact ? 'compact' : ''}`}>
      <div className="row-between">
        <div>
          <strong style={{ fontSize: '1.02rem' }}>🔔 Nunca percas a Voltinha de amanhã</strong>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginTop: '0.15rem' }}>
            Ativa um lembrete diário gratuito para manteres a tua série viva!
          </p>
        </div>
      </div>

      <div className="reminder-hour-row">
        <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', fontWeight: 700 }}>Hora preferida:</span>
        <div className="subtabs reminder-hour-pills" style={{ width: 'auto' }}>
          {REMINDER_HOURS.map((opt) => (
            <button
              key={opt.hour}
              type="button"
              className={`subtab ${hour === opt.hour ? 'active' : ''}`}
              onClick={() => setHour(opt.hour)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="reminder-actions-row">
        <button
          id="enable-push-reminder-btn"
          type="button"
          className={`btn ${pushSubscribed ? 'btn-secondary' : 'btn-primary'} btn-sm`}
          onClick={handleEnablePush}
          disabled={pushBusy}
        >
          {pushSubscribed ? <Check size={15} /> : <Bell size={15} />}
          {pushBusy ? 'A ativar…' : pushSubscribed ? 'Push ativo ✓' : 'Ativar Notificação Push'}
        </button>

        <button
          id="calendar-reminder-btn"
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleDownloadCalendar}
        >
          {calendarDone ? <Check size={15} /> : <CalendarPlus size={15} />}
          {calendarDone ? 'Calendário descarregado!' : 'Lembrar no Calendário (.ics)'}
        </button>

        {whatsappChannelUrl && (
          <a
            id="whatsapp-channel-btn"
            className="btn btn-whatsapp btn-sm"
            href={whatsappChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle size={15} />
            Canal de WhatsApp
          </a>
        )}
      </div>

      {showIosTip && (
        <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
          📱 <strong>iPhone:</strong> usa o botão <strong>Calendário (.ics)</strong> em 1 toque, ou toca em <em>Partilhar → Adicionar ao Ecrã Principal</em> para ativar notificações push.
        </div>
      )}

      {statusMsg && (
        <div
          style={{
            fontSize: '0.84rem',
            fontWeight: 600,
            color: statusMsg.startsWith('✅') || statusMsg.startsWith('📅') ? 'var(--olive)' : 'var(--terracotta)',
          }}
        >
          {statusMsg}
        </div>
      )}
    </div>
  );
}
