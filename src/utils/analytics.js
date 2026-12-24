import { apiFetch } from '../firebase.js';

const SESSION_KEY = 'voltinha_anon_session_id';
let ga4LoadedId = '';

export function getAnonSessionId() {
  if (typeof window === 'undefined') return 'ssr_session_01';
  try {
    let sid = window.sessionStorage.getItem(SESSION_KEY);
    if (!sid || !/^[a-zA-Z0-9_-]{8,64}$/.test(sid)) {
      sid = `vs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(SESSION_KEY, sid);
    }
    return sid;
  } catch {
    return `vs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function detectDeviceType() {
  if (typeof window === 'undefined') return 'desktop';
  return window.innerWidth <= 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '')
    ? 'mobile'
    : 'desktop';
}

/**
 * Dynamically loads Google Analytics 4 (gtag.js) when a valid Measurement ID (G-XXXXXXXXXX) is configured.
 */
export function initGA4(measurementId) {
  if (typeof window === 'undefined') return;
  const cleanId = String(measurementId || '').trim().toUpperCase();
  if (!cleanId || !/^(G|GTM)-[A-Z0-9]{4,20}$/.test(cleanId)) return;
  if (ga4LoadedId === cleanId) return;
  ga4LoadedId = cleanId;

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
  }
  window.gtag('js', new Date());
  if (cleanId.startsWith('G-')) {
    window.gtag('config', cleanId, {
      send_page_view: true,
      anonymize_ip: true,
    });
  }

  const isGtm = cleanId.startsWith('GTM-');
  const scriptSrc = isGtm
    ? `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(cleanId)}`
    : `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanId)}`;

  if (!document.querySelector(`script[src*="${cleanId}"]`)) {
    const script = document.createElement('script');
    script.async = true;
    script.src = scriptSrc;
    script.setAttribute('data-ga4-id', cleanId);
    document.head.appendChild(script);
  }
}

export function trackPageView(tabName) {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', 'page_view', {
      page_title: `Voltinha · ${tabName}`,
      page_location: window.location.href,
      page_path: window.location.pathname,
    });
  }
  sendTelemetryPing({ mode: tabName });
}

export function trackEvent(eventType, { mode = 'today', label = '' } = {}) {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', eventType, {
      event_category: 'voltinha_game',
      event_label: label || mode,
      game_mode: mode,
    });
  }
  sendTelemetryPing({ event: eventType, mode });
}

export function sendTelemetryPing({ event = null, mode = 'today' } = {}) {
  if (typeof window === 'undefined') return;
  const sessionId = getAnonSessionId();
  const device = detectDeviceType();
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    tz = '';
  }
  apiFetch('/api/telemetry/ping', {
    method: 'POST',
    body: JSON.stringify({
      sessionId,
      event,
      mode,
      device,
      tz,
    }),
  }).catch(() => {});
}
