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

function getNotificationPermissionSafe() {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'default';
  return Notification.permission || 'default';
}

function getDeviceReenableHint() {
  if (typeof navigator === 'undefined') {
    return 'Clica no ícone à esquerda de voltinha.pt na barra do endereço → Permissões → Notificações → Permitir.';
  }
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'No iPhone: vai a Definições → Notificações → Voltinha e ativa "Permitir Notificações" (ou usa o botão Calendário em 1 toque acima).';
  }
  if (/Android/i.test(ua)) {
    return 'No telemóvel (Chrome): toca no ícone ⚙️ / 🔒 ao lado de voltinha.pt na barra de topo → Permissões → Notificações → Permitir e recarrega a página.';
  }
  return 'No navegador: clica no ícone ⚙️ / 🔒 à esquerda de voltinha.pt na barra de endereço → ativa Notificações e recarrega a página.';
}

export default function DailyReminderCard({ appConfig = {}, compact = false }) {
  const [hour, setHour] = useState(20);
  const [pushSubscribed, setPushSubscribed] = useState(isPushSubscribedLocally);
  const [pushBusy, setPushBusy] = useState(false);
  const [permState, setPermState] = useState(getNotificationPermissionSafe);
  const [statusMsg, setStatusMsg] = useState('');
  const [calendarDone, setCalendarDone] = useState(false);

  const whatsappChannelUrl = appConfig?.whatsappChannelUrl || '';
  const vapidKey = appConfig?.fcmVapidKey || '';
  const showIosTip = isIosNonStandalone();
  const isDenied = permState === 'denied';

  async function handleEnablePush() {
    setPushBusy(true);
    setStatusMsg('');
    try {
      await subscribeToDailyPush({ vapidKey, preferredHour: hour });
      setPermState(getNotificationPermissionSafe());
      setPushSubscribed(true);
      setStatusMsg('✅ Lembrete diário por notificação push ativado! Avisamos-te quando sair a próxima Voltinha.');
    } catch (err) {
      setPermState(getNotificationPermissionSafe());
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
    <details className={`card voltinha-accordion voltinha-accordion-card reminder-accordion ${compact ? 'compact' : ''}`}>
      <summary className="voltinha-accordion-summary">
        <span>Lembrar-me amanhã</span>
      </summary>
      <div className="voltinha-accordion-body stack-sm">
        <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', margin: 0 }}>
          Ativa um lembrete diário gratuito para manteres a tua série viva.
        </p>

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
          id="calendar-reminder-btn"
          type="button"
          className={`btn ${isDenied || showIosTip ? 'btn-primary' : 'btn-secondary'} btn-sm`}
          onClick={handleDownloadCalendar}
        >
          {calendarDone ? <Check size={15} /> : <CalendarPlus size={15} />}
          {calendarDone ? 'Calendário descarregado!' : 'Lembrar no Calendário (.ics)'}
        </button>

        <button
          id="enable-push-reminder-btn"
          type="button"
          className={`btn ${pushSubscribed || isDenied || showIosTip ? 'btn-secondary' : 'btn-primary'} btn-sm`}
          onClick={handleEnablePush}
          disabled={pushBusy}
        >
          {pushSubscribed ? <Check size={15} /> : <Bell size={15} />}
          {pushBusy
            ? 'A ativar…'
            : pushSubscribed
              ? 'Push ativo ✓'
              : isDenied
                ? 'Tentar Push novamente'
                : 'Ativar Notificação Push'}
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

      {isDenied && (
        <div
          style={{
            fontSize: '0.8rem',
            lineHeight: 1.4,
            color: 'var(--ink)',
            background: 'var(--bg-subtle)',
            border: '1px solid var(--border)',
            borderRadius: '8px',
            padding: '0.55rem 0.7rem',
          }}
        >
          <strong>Notificações bloqueadas neste navegador.</strong>{' '}
          {getDeviceReenableHint()}{' '}
          <strong>Mais rápido:</strong> usa o botão <em>Lembrar no Calendário (.ics)</em> acima (sem permissões).
        </div>
      )}

      {showIosTip && !isDenied && (
        <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
          <strong>iPhone:</strong> usa o botão <strong>Calendário (.ics)</strong> em 1 toque, ou toca em <em>Partilhar → Adicionar ao Ecrã Principal</em> para ativar notificações push.
        </div>
      )}

      {statusMsg && !isDenied && (
        <div
          style={{
            fontSize: '0.84rem',
            fontWeight: 600,
            color: statusMsg.includes('ativado') || statusMsg.includes('descarregado') ? 'var(--olive)' : 'var(--terracotta)',
          }}
        >
          {statusMsg}
        </div>
      )}
      </div>
    </details>
  );
}
