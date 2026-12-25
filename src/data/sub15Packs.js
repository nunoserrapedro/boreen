import { SUB15_JOURNEYS } from './sub15Journeys.js';

const sub15ById = new Map(SUB15_JOURNEYS.map((j) => [j.id, j]));

function pickQ(journeyId, qIdx) {
  const q = sub15ById.get(journeyId)?.questions?.[qIdx];
  if (!q) throw new Error(`Missing Sub-15 question ${journeyId}[${qIdx}]`);
  return {
    ...q,
    answers: (q.answers || []).map((a) => ({ ...a })),
  };
}

export const SUB15_PACKS = [
  {
    id: 'pack-jovem-gaming',
    number: 951,
    date: '2026-12-25',
    routeId: 'costa-vicentina',
    theme: 'Pack Gaming, YouTube & Fantasia',
    badgeLabel: '🎮 Pack Gaming',
    isSpecial: true,
    isSub15: true,
    isThemedPack: true,
    questions: [
      pickQ('sub15-08', 2), // Videojogo famoso
      pickQ('sub15-09', 2), // Personagem de videojogos
      pickQ('sub15-10', 2), // YouTuber / streamer PT
      pickQ('sub15-10', 4), // Consola / tecnologia
      pickQ('sub15-08', 6), // Super-herói ou vilão
      pickQ('sub15-09', 6), // Criatura mágica ou mitológica
      pickQ('sub15-06', 5), // Filme de animação / desenho animado
    ],
  },
  {
    id: 'pack-jovem-futebol',
    number: 952,
    date: '2026-12-25',
    routeId: 'rota-dos-castelos',
    theme: 'Pack Futebol & Desporto',
    badgeLabel: '⚽ Pack Futebol',
    isSpecial: true,
    isSub15: true,
    isThemedPack: true,
    questions: [
      pickQ('sub15-01', 0), // Jogador da Seleção PT
      pickQ('sub15-02', 0), // Clube português
      pickQ('sub15-10', 6), // Grande clube europeu/mundial
      pickQ('sub15-07', 0), // Termo/regra de futebol
      pickQ('sub15-04', 0), // Estádio em Portugal
      pickQ('sub15-05', 0), // Atleta português famoso
      pickQ('sub15-03', 0), // Desporto / modalidade
    ],
  },
  {
    id: 'pack-jovem-musica',
    number: 953,
    date: '2026-12-25',
    routeId: 'caminho-do-tejo',
    theme: 'Pack Música, Moda & Lifestyle',
    badgeLabel: '🎧 Pack Música & Moda',
    isSpecial: true,
    isSub15: true,
    isThemedPack: true,
    questions: [
      pickQ('sub15-08', 0), // Cantor/banda internacional
      pickQ('sub15-03', 5), // Cantor/banda portuguesa
      pickQ('sub15-10', 0), // Género musical
      pickQ('sub15-09', 0), // Festival / palco em Portugal
      pickQ('sub15-08', 1), // Marca de sapatilhas / ténis
      pickQ('sub15-09', 1), // Marca / loja de roupa
      pickQ('sub15-10', 1), // Peça de roupa ou acessório
    ],
  },
];
