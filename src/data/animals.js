export const ANIMALS = [
  {
    id: 'pardal',
    name: 'Pardal',
    latin: 'Passer domesticus',
    km: 10,
    emoji: '🐦',
    image: '/images/fauna/pardal.jpg',
    pixelImage: '/images/fauna-pixel/pardal.jpg',
    popImage: '/images/fauna-pop/pardal.jpg',
    popBg: '#DFF3F4',
    rarityLabel: 'Muito comum',
    odds: '1 em 5 ou mais',
    description: 'Uma das respostas mais populares — está em todas as praças de Portugal.',
    color: '#5B7A8C',
    bg: '#EEF4F7',
  },
  {
    id: 'ourico',
    name: 'Ouriço-cacheiro',
    latin: 'Erinaceus europaeus',
    km: 25,
    emoji: '🦔',
    image: '/images/fauna/ourico.jpg',
    pixelImage: '/images/fauna-pixel/ourico.jpg',
    popImage: '/images/fauna-pop/ourico.jpg',
    popBg: '#FFD728',
    rarityLabel: 'Popular',
    odds: 'cerca de 1 em 10',
    description: 'Uma resposta conhecida que bastante gente também disse.',
    color: '#9A6B3F',
    bg: '#F7EFE4',
  },
  {
    id: 'raposa',
    name: 'Raposa-vermelha',
    latin: 'Vulpes vulpes',
    km: 40,
    emoji: '🦊',
    image: '/images/fauna/raposa.jpg',
    pixelImage: '/images/fauna-pixel/raposa.jpg',
    popImage: '/images/fauna-pop/raposa.jpg',
    popBg: '#FF8642',
    rarityLabel: 'Curiosa',
    odds: 'cerca de 1 em 15',
    description: 'Esperto! Só alguns jogadores se lembraram desta.',
    color: '#D95A36',
    bg: '#FCEEE8',
  },
  {
    id: 'lebre',
    name: 'Lebre-ibérica',
    latin: 'Lepus granatensis',
    km: 55,
    emoji: '🐇',
    image: '/images/fauna/lebre.jpg',
    pixelImage: '/images/fauna-pixel/lebre.jpg',
    popImage: '/images/fauna-pop/lebre.jpg',
    popBg: '#F4DFB0',
    rarityLabel: 'Pouco comum',
    odds: 'cerca de 1 em 30',
    description: 'Bem jogado — passa depressa e escapa à maioria.',
    color: '#2B805F',
    bg: '#E8F5EF',
  },
  {
    id: 'lontra',
    name: 'Lontra-europeia',
    latin: 'Lutra lutra',
    km: 75,
    emoji: '🦦',
    image: '/images/fauna/lontra.jpg',
    pixelImage: '/images/fauna-pixel/lontra.jpg',
    popImage: '/images/fauna-pop/lontra.jpg',
    popBg: '#11B5AE',
    rarityLabel: 'Rara',
    odds: 'cerca de 1 em 100',
    description: 'Avistamento raro nos rios portugueses — grande resposta!',
    color: '#0F6B75',
    bg: '#E2F4F6',
  },
  {
    id: 'lince',
    name: 'Lince-ibérico',
    latin: 'Lynx pardinus',
    km: 100,
    emoji: '🐆',
    image: '/images/fauna/lince.jpg',
    pixelImage: '/images/fauna-pixel/lince.jpg',
    popImage: '/images/fauna-pop/lince.jpg',
    popBg: '#FF5A52',
    rarityLabel: 'Raríssima',
    odds: 'menos de 1 em 200',
    description: 'A joia da fauna ibérica! Quase ninguém pensou nisto.',
    color: '#C78A14',
    bg: '#FDF3D7',
  },
];

export const NO_MATCH_ANIMAL = {
  id: 'nenhum',
  name: 'Sem avistamento',
  latin: '',
  km: 0,
  emoji: '⬛',
  image: null,
  pixelImage: null,
  popImage: null,
  popBg: '#EFECE6',
  rarityLabel: 'Sem resposta',
  odds: '',
  description: 'O tempo acabou sem uma resposta na lista.',
  color: '#6E665C',
  bg: '#EFECE6',
};

export const ANIMAL_BY_KM = Object.fromEntries(ANIMALS.map((a) => [a.km, a]));
export const ANIMAL_BY_ID = Object.fromEntries([
  ...ANIMALS.map((a) => [a.id, a]),
  [NO_MATCH_ANIMAL.id, NO_MATCH_ANIMAL],
]);

export function getAnimalForKm(km) {
  return ANIMAL_BY_KM[km] || NO_MATCH_ANIMAL;
}

export function getAnimalImage(animal, theme = 'pixel') {
  if (!animal) return null;
  if (theme === 'pixel' && animal.pixelImage) return animal.pixelImage;
  if (theme === 'pop' && animal.popImage) return animal.popImage;
  return animal.image || null;
}
