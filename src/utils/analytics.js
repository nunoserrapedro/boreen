import { apiFetch } from '../firebase.js';

const SESSION_KEY = 'voltinha_anon_session_id';
const IGNORE_TELEMETRY_KEY = 'voltinha_ignore_telemetry';
let ga4LoadedId = '';

export function isTelemetryIgnoredLocally() {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(IGNORE_TELEMETRY_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTelemetryIgnoredLocally(ignore = true) {
  if (typeof window === 'undefined') return;
  try {
    if (ignore) {
      window.localStorage.setItem(IGNORE_TELEMETRY_KEY, '1');
    } else {
      window.localStorage.removeItem(IGNORE_TELEMETRY_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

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
  if (typeof window === 'undefined' || isTelemetryIgnoredLocally()) return;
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
  if (isTelemetryIgnoredLocally()) return;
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
  if (isTelemetryIgnoredLocally()) return;
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', eventType, {
      event_category: 'voltinha_game',
      event_label: label || mode,
      game_mode: mode,
    });
  }
  sendTelemetryPing({ event: eventType, mode });
}

const SOURCE_KEY = 'voltinha_traffic_source_v1';

export function detectTrafficSource() {
  if (typeof window === 'undefined') return 'direct';
  try {
    const existing = window.sessionStorage.getItem(SOURCE_KEY);
    if (existing && /^[a-z0-9_-]{2,24}$/.test(existing)) return existing;

    const params = new URLSearchParams(window.location.search);
    let source = '';
    if (params.get('grupo')) source = 'grupo';
    else if (params.get('desafio')) source = 'desafio';
    else if (params.get('liga')) source = 'liga';
    else {
      const utm = String(params.get('utm_source') || params.get('src') || '')
        .trim()
        .toLowerCase();
      if (utm) {
        if (utm === 'wa' || utm.includes('whatsapp')) source = 'whatsapp';
        else if (utm.includes('reddit')) source = 'reddit';
        else if (utm === 'ig' || utm.includes('instagram')) source = 'instagram';
        else if (utm === 'x' || utm.includes('twitter')) source = 'twitter';
        else if (utm === 'fb' || utm.includes('facebook')) source = 'facebook';
        else if (utm.includes('tiktok')) source = 'tiktok';
        else if (utm.includes('linkedin')) source = 'linkedin';
        else if (/^[a-z0-9_-]{2,20}$/.test(utm)) source = utm;
      }
    }

    if (!source && document.referrer) {
      try {
        const host = new URL(document.referrer).hostname.toLowerCase();
        if (host.includes('voltinha.pt') || host.includes('terriola')) {
          source = 'direct';
        } else if (host.includes('reddit.com') || host === 'redd.it') {
          source = 'reddit';
        } else if (host.includes('whatsapp.com') || host === 'wa.me') {
          source = 'whatsapp';
        } else if (host === 't.co' || host.includes('twitter.com') || host.includes('x.com')) {
          source = 'twitter';
        } else if (host.includes('instagram.com')) {
          source = 'instagram';
        } else if (host.includes('facebook.com') || host === 'fb.me') {
          source = 'facebook';
        } else if (host.includes('tiktok.com')) {
          source = 'tiktok';
        } else if (host.includes('linkedin.com')) {
          source = 'linkedin';
        } else if (
          host.includes('google.') ||
          host.includes('bing.') ||
          host.includes('duckduckgo.') ||
          host.includes('ecosia.')
        ) {
          source = 'google';
        } else {
          source = 'other';
        }
      } catch {
        source = 'direct';
      }
    }

    const finalSource = source || 'direct';
    window.sessionStorage.setItem(SOURCE_KEY, finalSource);
    return finalSource;
  } catch {
    return 'direct';
  }
}

export function sendTelemetryPing({ event = null, mode = 'today' } = {}) {
  if (typeof window === 'undefined' || isTelemetryIgnoredLocally()) return;
  const sessionId = getAnonSessionId();
  const device = detectDeviceType();
  const source = detectTrafficSource();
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
      source,
      tz,
    }),
  })
    .then((res) => {
      if (res?.ignored) setTelemetryIgnoredLocally(true);
    })
    .catch(() => {});
}
