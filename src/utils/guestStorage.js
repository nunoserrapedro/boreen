const GUEST_RUNS_KEY = 'voltinha_guest_runs_v1';
const THEME_KEY = 'voltinha_game_skin_v5';

export const VISUAL_THEMES = [
  {
    id: 'board',
    icon: '☀️',
    name: 'Minimalista',
    desc: 'Papel quente português, linhas finas estilo Apple e um único tom terracota',
    swatches: ['#F7F5F0', '#1C1B18', '#C44B27'],
  },
  {
    id: 'dark',
    icon: '🌙',
    name: 'Escuro',
    desc: 'Versão noturna do Minimalista — preto carvão Apple, bordas finas e terracota quente',
    swatches: ['#111110', '#1C1B19', '#E0633C'],
  },
  {
    id: 'pop',
    icon: '🏄',
    name: 'Surf Pop',
    desc: 'Poster de surf neo-brutalista, contornos gráficos, amarelo sol e stickers',
    swatches: ['#FFD21E', '#11B5AE', '#FF5449'],
  },
];

export function loadVisualTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved && VISUAL_THEMES.some((t) => t.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'board';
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

const GUEST_ID_KEY = 'voltinha_guest_id_v1';
const GUEST_NICK_KEY = 'voltinha_guest_nick_v1';

export function getPersistentGuestId() {
  if (typeof window === 'undefined') return 'vg_ssr_guest_01';
  try {
    let gid = localStorage.getItem(GUEST_ID_KEY);
    if (!gid || !/^vg_[a-zA-Z0-9_-]{8,48}$/.test(gid)) {
      gid = `vg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(GUEST_ID_KEY, gid);
    }
    return gid;
  } catch {
    return `vg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function loadGuestNickname() {
  try {
    return localStorage.getItem(GUEST_NICK_KEY) || '';
  } catch {
    return '';
  }
}

export function saveGuestNickname(nick) {
  try {
    const clean = String(nick || '').trim().slice(0, 24);
    if (clean) localStorage.setItem(GUEST_NICK_KEY, clean);
  } catch {
    // ignore storage errors
  }
}

const DISTRICT_KEY = 'voltinha_district_v1';

export function loadSavedDistrict() {
  try {
    return localStorage.getItem(DISTRICT_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSavedDistrict(districtId) {
  try {
    const clean = String(districtId || '').trim();
    if (clean) localStorage.setItem(DISTRICT_KEY, clean);
  } catch {
    // ignore storage errors
  }
}

const GAME_MODE_KEY = 'voltinha_game_mode_v1';

export function loadGameMode() {
  try {
    const v = localStorage.getItem(GAME_MODE_KEY);
    return v === 'sub15' ? 'sub15' : 'classic';
  } catch {
    return 'classic';
  }
}

export function saveGameMode(mode) {
  try {
    localStorage.setItem(GAME_MODE_KEY, mode === 'sub15' ? 'sub15' : 'classic');
  } catch {
    // ignore storage errors
  }
}
