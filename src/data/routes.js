export const ROUTES = {
  en2: {
    id: 'en2',
    dayOfWeek: 1, // Segunda
    dayLabel: 'Segunda-feira',
    name: 'Estrada Nacional 2',
    subtitle: 'De Chaves a Faro pela mítica espinha dorsal de Portugal',
    accent: '#C85A32',
    landmarks: [
      { name: 'Chaves', km: 0, note: 'Quilómetro Zero no Alto Tâmega', x: 58, y: 12, lat: 41.740, lon: -7.471 },
      { name: 'Lamego', km: 120, note: 'Santuário dos Remédios & Douro', x: 52, y: 26, lat: 41.097, lon: -7.810 },
      { name: 'Abrantes', km: 280, note: 'Coração do Ribatejo sobre o Tejo', x: 47, y: 50, lat: 39.466, lon: -8.197 },
      { name: 'Aljustrel', km: 450, note: 'Planície dourada do Baixo Alentejo', x: 46, y: 74, lat: 37.878, lon: -8.165 },
      { name: 'Faro', km: 700, note: 'Ria Formosa & meta final no Algarve', x: 54, y: 92, lat: 37.019, lon: -7.930 },
    ],
  },
  costa_vicentina: {
    id: 'costa_vicentina',
    dayOfWeek: 2, // Terça
    dayLabel: 'Terça-feira',
    name: 'Costa Atlântica & Vicentina',
    subtitle: 'Falésias, faróis e vento salgado do Minho a Sagres',
    accent: '#1E4D7B',
    landmarks: [
      { name: 'Caminha', km: 0, note: 'Foz do Rio Minho', x: 38, y: 10, lat: 41.875, lon: -8.839 },
      { name: 'Nazaré', km: 120, note: 'Canhão da Nazaré & ondas gigantes', x: 31, y: 44, lat: 39.601, lon: -9.070 },
      { name: 'Cabo da Roca', km: 280, note: 'Onde a terra acaba e o mar começa', x: 26, y: 58, lat: 38.781, lon: -9.499 },
      { name: 'Vila Nova de Milfontes', km: 450, note: 'Foz do Mira na Costa Vicentina', x: 35, y: 78, lat: 37.724, lon: -8.783 },
      { name: 'Cabo de São Vicente', km: 700, note: 'Extremo sudoeste da Europa', x: 33, y: 93, lat: 37.023, lon: -8.996 },
    ],
  },
  douro: {
    id: 'douro',
    dayOfWeek: 3, // Quarta
    dayLabel: 'Quarta-feira',
    name: 'Vale do Douro & Trás-os-Montes',
    subtitle: 'Socalcos de vinha, rabelos e serras transmontanas',
    accent: '#7A3E48',
    landmarks: [
      { name: 'Foz do Douro', km: 0, note: 'Onde o Douro encontra o Atlântico', x: 36, y: 25, lat: 41.148, lon: -8.675 },
      { name: 'Peso da Régua', km: 120, note: 'Capital internacional da vinha e do vinho', x: 52, y: 24, lat: 41.163, lon: -7.787 },
      { name: 'Pinhão', km: 280, note: 'Azulejos na estação e curvas do rio', x: 61, y: 22, lat: 41.190, lon: -7.547 },
      { name: 'Miranda do Douro', km: 450, note: 'Arribas do Douro e língua mirandesa', x: 78, y: 16, lat: 41.497, lon: -6.273 },
      { name: 'Bragança', km: 700, note: 'Cidadela medieval no alto de Trás-os-Montes', x: 72, y: 10, lat: 41.806, lon: -6.757 },
    ],
  },
  beiras: {
    id: 'beiras',
    dayOfWeek: 4, // Quinta
    dayLabel: 'Quinta-feira',
    name: 'Beiras & Serra da Estrela',
    subtitle: 'Da ria aos píncaros de granito e aldeias históricas',
    accent: '#3D6B4F',
    landmarks: [
      { name: 'Aveiro', km: 0, note: 'Moliceiros e canais da Ria', x: 35, y: 33, lat: 40.641, lon: -8.654 },
      { name: 'Coimbra', km: 120, note: 'Universidade secular sobre o Mondego', x: 40, y: 40, lat: 40.203, lon: -8.410 },
      { name: 'Torre da Estrela', km: 280, note: '1993 m — o ponto mais alto do continente', x: 58, y: 36, lat: 40.322, lon: -7.613 },
      { name: 'Monsanto', km: 450, note: 'A aldeia mais portuguesa de Portugal', x: 68, y: 44, lat: 40.039, lon: -7.115 },
      { name: 'Marvão', km: 700, note: 'Ninho de águias sobre a raia alentejana', x: 64, y: 54, lat: 39.394, lon: -7.377 },
    ],
  },
  alentejo: {
    id: 'alentejo',
    dayOfWeek: 5, // Sexta
    dayLabel: 'Sexta-feira',
    name: 'Tejo & Alentejo Profundo',
    subtitle: 'Casas caiadas, sobreiros, cante e castelos de xisto',
    accent: '#B8821B',
    landmarks: [
      { name: 'Lisboa', km: 0, note: 'Terreiro do Paço junto ao Tejo', x: 31, y: 59, lat: 38.708, lon: -9.136 },
      { name: 'Santarém', km: 120, note: 'Varanda do Ribatejo', x: 39, y: 51, lat: 39.236, lon: -8.686 },
      { name: 'Évora', km: 280, note: 'Templo Romano e praças património mundial', x: 54, y: 63, lat: 38.571, lon: -7.909 },
      { name: 'Monsaraz', km: 450, note: 'Vila muralhada sobre o Alqueva', x: 66, y: 66, lat: 38.443, lon: -7.380 },
      { name: 'Mértola', km: 700, note: 'Vila Museu nas margens do Guadiana', x: 58, y: 80, lat: 37.638, lon: -7.661 },
    ],
  },
  minho: {
    id: 'minho',
    dayOfWeek: 6, // Sábado
    dayLabel: 'Sábado',
    name: 'Minho Histórico & Gerês',
    subtitle: 'Berço da nação, pontes romanas e lagoas da serra',
    accent: '#2D7A5E',
    landmarks: [
      { name: 'Viana do Castelo', km: 0, note: 'Monte de Santa Luzia e filigrana', x: 36, y: 14, lat: 41.693, lon: -8.833 },
      { name: 'Ponte de Lima', km: 120, note: 'A vila mais antiga de Portugal', x: 41, y: 14, lat: 41.767, lon: -8.584 },
      { name: 'Braga', km: 280, note: 'Bom Jesus e escadórios barrocos', x: 44, y: 18, lat: 41.545, lon: -8.426 },
      { name: 'Guimarães', km: 450, note: 'Aqui nasceu Portugal', x: 46, y: 21, lat: 41.442, lon: -8.296 },
      { name: 'Peneda-Gerês', km: 700, note: 'O único Parque Nacional de Portugal', x: 49, y: 11, lat: 41.775, lon: -8.155 },
    ],
  },
  ilhas: {
    id: 'ilhas',
    dayOfWeek: 0, // Domingo
    dayLabel: 'Domingo',
    name: 'Ilhas Atlânticas',
    subtitle: 'Da laurissilva da Madeira ao vulcão do Pico nos Açores',
    accent: '#1B6B7A',
    isIslands: true,
    landmarks: [
      { name: 'Funchal', km: 0, note: 'Baía em anfiteatro na Madeira', x: 24, y: 82, lat: 32.650, lon: -16.908 },
      { name: 'Pico do Arieiro', km: 120, note: 'Acima do mar de nuvens', x: 36, y: 74, lat: 32.735, lon: -16.929 },
      { name: 'Porto Santo', km: 280, note: 'Nove quilómetros de areia dourada', x: 48, y: 66, lat: 33.062, lon: -16.336 },
      { name: 'Ponta Delgada', km: 450, note: 'Portas da Cidade em São Miguel', x: 64, y: 50, lat: 37.741, lon: -25.676 },
      { name: 'Montanha do Pico', km: 700, note: '2351 m — o ponto mais alto de Portugal', x: 78, y: 34, lat: 38.469, lon: -28.399 },
    ],
  },
  praias: {
    id: 'praias',
    dayOfWeek: -1,
    dayLabel: 'Especial Praias',
    name: 'Rota das Praias de Portugal',
    subtitle: 'Das ondas da Nazaré e Ericeira às falésias douradas da Costa Vicentina e Algarve',
    accent: '#0B727A',
    landmarks: [
      { name: 'Matosinhos', km: 0, note: 'Surf no Norte & peixe grelhado à beira-mar', x: 35, y: 24, lat: 41.182, lon: -8.689 },
      { name: 'Nazaré', km: 120, note: 'Praia do Norte & ondas gigantes do Canhão', x: 31, y: 44, lat: 39.601, lon: -9.070 },
      { name: 'Ericeira', km: 280, note: 'Reserva Mundial de Surf & Ribeira d’Ilhas', x: 27, y: 55, lat: 38.963, lon: -9.416 },
      { name: 'Comporta', km: 450, note: 'Dunas infinitas, pinhais e mar cristalino', x: 35, y: 66, lat: 38.379, lon: -8.786 },
      { name: 'Praia da Marinha', km: 700, note: 'Falésias douradas & arcos de calcário do Algarve', x: 45, y: 92, lat: 37.090, lon: -8.412 },
    ],
  },
  lusofonia: {
    id: 'lusofonia',
    dayOfWeek: -1,
    dayLabel: 'Voltinha Pelo Mundo',
    name: 'Rota da Lusofonia',
    subtitle: 'Um voo de Lisboa através do Atlântico pelos países da língua portuguesa',
    accent: '#8E4A85',
    isAbroad: true,
    landmarks: [
      { name: 'Aeroporto de Lisboa', km: 0, note: 'Partida rumo ao Atlântico', x: 22, y: 30, lat: 38.774, lon: -9.134 },
      { name: 'Mindelo (Cabo Verde)', km: 120, note: 'Morna, Baía do Porto Grande', x: 38, y: 45, lat: 16.890, lon: -24.980 },
      { name: 'Salvador da Bahia', km: 280, note: 'Pelourinho e história partilhada', x: 52, y: 62, lat: -12.971, lon: -38.501 },
      { name: 'Ilha de Moçambique', km: 450, note: 'Património no Índico', x: 68, y: 50, lat: -15.034, lon: 40.736 },
      { name: 'Macau', km: 700, note: 'Ruínas de São Paulo e pastéis de nata', x: 82, y: 36, lat: 22.198, lon: 113.543 },
    ],
  },
};

export const ROUTE_LIST = Object.values(ROUTES);

export function getRouteById(routeId) {
  return ROUTES[routeId] || ROUTES.en2;
}
