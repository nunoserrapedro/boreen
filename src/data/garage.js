/**
 * Garagem da Voltinha — Unlockable Road Avatars & Collectible Trophy Badges
 * Shared between server.js (authoritative unlock/award logic) and frontend UI.
 */

export const GARAGE_AVATARS = [
  {
    id: 'classic',
    emoji: '',
    name: '4 Latas',
    rarity: 'Padrão',
    unlockHint: 'Disponível para todos os viajantes',
    tier: 0,
  },
  {
    id: 'tram28',
    emoji: '',
    name: 'Elétrico 28',
    rarity: 'Edição Limitada',
    unlockHint: 'Pioneiro de Natal (jogou entre 24 e 31 Dez)',
    tier: 1,
  },
  {
    id: 'vespa',
    emoji: '',
    name: 'Famel XF-17',
    rarity: 'Viajante',
    unlockHint: 'Joga 3 dias ou faz 150+ km numa Voltinha',
    tier: 1,
  },
  {
    id: '2cv',
    emoji: '',
    name: 'Citroën 2CV',
    rarity: 'Clássico',
    unlockHint: 'Joga 5 dias ou faz 300+ km numa Voltinha',
    tier: 1,
  },
  {
    id: 'casal_boss',
    emoji: '',
    name: 'Casal Boss',
    rarity: 'Clássico',
    unlockHint: 'Atinge 1.000 km acumulados ou faz 400+ km numa Voltinha',
    tier: 2,
  },
  {
    id: 'cestos',
    emoji: '',
    name: 'Carro de Cestos',
    rarity: 'Raro',
    unlockHint: 'Acerta uma resposta Lince (100 km), faz Pleno 7/7 ou joga 7 dias',
    tier: 2,
  },
  {
    id: 'umm',
    emoji: '',
    name: 'Jipe UMM',
    rarity: 'Raro',
    unlockHint: 'Entra no Top 5 do Dia no Ranking Geral',
    tier: 2,
  },
  {
    id: 'f1',
    emoji: '',
    name: 'Salto de Fafe',
    rarity: 'Épico',
    unlockHint: 'Alcança o #1 do Dia no Ranking Geral',
    tier: 3,
  },
  {
    id: 'caravela',
    emoji: '',
    name: 'Caravela',
    rarity: 'Épico',
    unlockHint: 'Entra no Top 5 da Semana no Ranking Geral',
    tier: 3,
  },
  {
    id: 'rocket',
    emoji: '',
    name: 'Hidroavião Santa Cruz',
    rarity: 'Lendário',
    unlockHint: 'Alcança o #1 da Semana no Ranking Geral',
    tier: 4,
  },
];

export const GARAGE_AVATAR_MAP = Object.fromEntries(
  GARAGE_AVATARS.map((a) => [a.id, a])
);

export const TROPHY_BADGES = [
  {
    id: 'week_champ',
    emoji: '',
    label: 'Adamastor',
    criterion: '#1 da Semana no Ranking Geral',
    desc: '#1 da Semana no Ranking Geral',
  },
  {
    id: 'day_winner',
    emoji: '',
    label: 'Galo do Dia',
    criterion: '#1 do Dia no Ranking Geral',
    desc: '#1 do Dia no Ranking Geral',
  },
  {
    id: 'top5_week',
    emoji: '',
    label: 'Top 5 Semana',
    desc: 'Ficou no Top 5 da semana',
  },
  {
    id: 'top5_day',
    emoji: '',
    label: 'Top 5 Dia',
    desc: 'Ficou no Top 5 do dia',
  },
  {
    id: 'lynx_hunter',
    emoji: '',
    label: 'Lince 100 km',
    desc: 'Acertou uma resposta raríssima de 100 km',
  },
  {
    id: 'perfect_7',
    emoji: '',
    label: 'Pleno 7/7',
    desc: 'Acertou todas as 7 perguntas numa Voltinha',
  },
  {
    id: 'streak_7',
    emoji: '',
    label: 'Série 7d',
    desc: 'Alcançou 7 dias seguidos a jogar',
  },
  {
    id: 'xmas_pioneer',
    emoji: '',
    label: 'Pioneiro',
    desc: 'Jogou na semana de lançamento (Natal 2026)',
  },
];

export const TROPHY_BADGE_MAP = Object.fromEntries(
  TROPHY_BADGES.map((t) => [t.id, t])
);

export function getAvatarById(id) {
  return GARAGE_AVATAR_MAP[id] || GARAGE_AVATARS[0];
}

/**
 * Given a player's trophy counts and lifetime stats, returns the ordered array
 * of unlocked avatar IDs.
 */
export function computeUnlockedAvatars(trophies = {}, stats = {}) {
  const unlocked = new Set(['classic']);
  const t = trophies || {};
  const daysPlayed = Number(stats.daysPlayed || 0);
  const bestSingleKm = Number(stats.bestSingleKm || 0);
  const allTimeKm = Number(stats.allTimeKm || 0);
  const todayKm = Number(stats.todayKm || 0);

  if ((t.xmas_pioneer || 0) > 0) unlocked.add('tram28');
  if (daysPlayed >= 3 || bestSingleKm >= 150 || todayKm >= 150 || allTimeKm >= 250) {
    unlocked.add('vespa');
  }
  if (daysPlayed >= 5 || bestSingleKm >= 300 || todayKm >= 300 || allTimeKm >= 600) {
    unlocked.add('2cv');
  }
  if (allTimeKm >= 1000 || bestSingleKm >= 400 || todayKm >= 400) {
    unlocked.add('casal_boss');
  }
  if ((t.lynx_hunter || 0) > 0 || (t.perfect_7 || 0) > 0 || (t.streak_7 || 0) > 0 || daysPlayed >= 7) {
    unlocked.add('cestos');
  }
  if ((t.top5_day || 0) > 0 || (t.day_winner || 0) > 0 || (t.top5_week || 0) > 0 || (t.week_champ || 0) > 0) {
    unlocked.add('umm');
  }
  if ((t.day_winner || 0) > 0 || (t.week_champ || 0) > 0) {
    unlocked.add('f1');
  }
  if ((t.top5_week || 0) > 0 || (t.week_champ || 0) > 0) {
    unlocked.add('caravela');
  }
  if ((t.week_champ || 0) > 0) {
    unlocked.add('rocket');
  }

  return GARAGE_AVATARS.map((a) => a.id).filter((id) => unlocked.has(id));
}
