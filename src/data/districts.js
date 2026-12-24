// Official 18 districts of mainland Portugal + 2 Autonomous Regions + Diaspora
export const MACRO_REGIONS = [
  { id: 'norte', name: 'Norte', emoji: '⛰️', color: '#0F5E63' },
  { id: 'centro', name: 'Centro', emoji: '🌲', color: '#2B805F' },
  { id: 'sul', name: 'Lisboa & Sul', emoji: '☀️', color: '#D95A36' },
  { id: 'ilhas', name: 'Ilhas', emoji: '🌋', color: '#257582' },
  { id: 'diaspora', name: 'Diáspora', emoji: '🌍', color: '#C58A17' },
];

export const DISTRICTS = [
  // Norte
  { id: 'porto', name: 'Porto', region: 'norte' },
  { id: 'braga', name: 'Braga', region: 'norte' },
  { id: 'viana-do-castelo', name: 'Viana do Castelo', region: 'norte' },
  { id: 'vila-real', name: 'Vila Real', region: 'norte' },
  { id: 'braganca', name: 'Bragança', region: 'norte' },
  // Centro
  { id: 'aveiro', name: 'Aveiro', region: 'centro' },
  { id: 'coimbra', name: 'Coimbra', region: 'centro' },
  { id: 'viseu', name: 'Viseu', region: 'centro' },
  { id: 'leiria', name: 'Leiria', region: 'centro' },
  { id: 'santarem', name: 'Santarém', region: 'centro' },
  { id: 'castelo-branco', name: 'Castelo Branco', region: 'centro' },
  { id: 'guarda', name: 'Guarda', region: 'centro' },
  // Lisboa & Sul
  { id: 'lisboa', name: 'Lisboa', region: 'sul' },
  { id: 'setubal', name: 'Setúbal', region: 'sul' },
  { id: 'faro', name: 'Faro (Algarve)', region: 'sul' },
  { id: 'evora', name: 'Évora', region: 'sul' },
  { id: 'beja', name: 'Beja', region: 'sul' },
  { id: 'portalegre', name: 'Portalegre', region: 'sul' },
  // Ilhas
  { id: 'acores', name: 'Açores', region: 'ilhas' },
  { id: 'madeira', name: 'Madeira', region: 'ilhas' },
  // Diáspora
  { id: 'diaspora', name: 'Diáspora (Estrangeiro)', region: 'diaspora' },
];

export const DISTRICT_BY_ID = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));
export const MACRO_REGION_BY_ID = Object.fromEntries(MACRO_REGIONS.map((r) => [r.id, r]));

export function isValidDistrictId(id) {
  return Boolean(id && DISTRICT_BY_ID[id]);
}
