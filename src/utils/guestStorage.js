const GUEST_RUNS_KEY = 'voltinha_guest_runs_v1';
const THEME_KEY = 'voltinha_visual_theme_v1';

export const VISUAL_THEMES = [
  {
    id: 'praia',
    name: 'Atlântico & Praia',
    desc: 'Turquesa atlântico, areia clara e coral das falésias do Algarve',
    swatches: ['#0B727A', '#E65A37', '#EAA01C'],
  },
  {
    id: 'eletrico',
    name: 'Lisboa Elétrico',
    desc: 'Azul Tejo profundo, amarelo elétrico e buganvília',
    swatches: ['#14325C', '#E5A800', '#DC3E5A'],
  },
  {
    id: 'azulejo',
    name: 'Azulejo Clássico',
    desc: 'Azul cobalto tradicional e calcário quente',
    swatches: ['#1E4D7B', '#C85A32', '#B8821B'],
  },
];

export function loadVisualTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved && VISUAL_THEMES.some((t) => t.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'praia';
}

export function saveVisualTheme(themeId) {
  try {
    localStorage.setItem(THEME_KEY, themeId);
  } catch {
    // ignore storage errors
  }
}

export function loadGuestRuns() {
  try {
    const raw = localStorage.getItem(GUEST_RUNS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveGuestRun(journey, answers, timerOff = false) {
  if (!journey?.id || !Array.isArray(answers) || answers.length !== 7) return;
  try {
    const current = loadGuestRuns();
    const todayLisbon = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Lisbon',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    current[journey.id] = {
      journeyId: journey.id,
      dateStr: journey.dateStr,
      playedDateStr: todayLisbon,
      answers,
      timerOff: Boolean(timerOff),
      totalKm: answers.reduce((sum, a) => sum + (a?.km || 0), 0),
      completedAt: new Date().toISOString(),
    };
    localStorage.setItem(GUEST_RUNS_KEY, JSON.stringify(current));
  } catch {
    // ignore storage errors
  }
}

export function clearSyncedGuestRuns(syncedIds = []) {
  try {
    const current = loadGuestRuns();
    for (const id of syncedIds) {
      delete current[id];
    }
    if (Object.keys(current).length === 0) {
      localStorage.removeItem(GUEST_RUNS_KEY);
    } else {
      localStorage.setItem(GUEST_RUNS_KEY, JSON.stringify(current));
    }
  } catch {
    // ignore storage errors
  }
}
