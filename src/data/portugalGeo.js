/**
 * Real-world WGS84 geographic contours of Mainland Portugal, Iberian background,
 * major Portuguese rivers, and Madeira/Açores islands.
 * Coordinates are [lon, lat] in decimal degrees for accurate regional zoom projection.
 */

// Accurate ~80-vertex coastline + Spain border polygon of Mainland Portugal [lon, lat]
export const PORTUGAL_MAINLAND_POLY = [
  // North border (Minho river mouth eastward)
  [-8.867, 41.874], // Caminha / Foz do Minho
  [-8.745, 41.936], // Vila Nova de Cerveira
  [-8.644, 42.028], // Valença
  [-8.485, 42.078], // Monção
  [-8.260, 42.114], // Melgaço (northernmost Portugal)
  [-8.175, 42.040], // Castro Laboreiro
  [-8.110, 41.870], // Lindoso / Peneda-Gerês
  [-7.955, 41.780], // Montalegre
  [-7.770, 41.815], // Tourém
  [-7.470, 41.855], // Chaves north
  [-7.185, 41.945], // Vinhais
  [-6.860, 41.995], // Montesinho
  [-6.565, 41.945], // Rio de Onor
  [-6.190, 41.575], // Miranda do Douro (easternmost)
  [-6.270, 41.455], // Picote
  [-6.455, 41.280], // Bemposta
  [-6.785, 41.030], // Freixo de Espada à Cinta
  [-6.925, 41.028], // Barca d'Alva
  [-6.840, 40.780], // Figueira de Castelo Rodrigo
  [-6.810, 40.540], // Vilar Formoso / Almeida
  [-6.870, 40.280], // Sabugal
  [-6.950, 40.020], // Penamacor / Monsanto
  [-7.080, 39.660], // Segura / Tejo border
  [-7.320, 39.430], // Marvão
  [-7.140, 39.040], // Campo Maior
  [-7.020, 38.875], // Elvas / Badajoz
  [-7.285, 38.620], // Juromenha / Guadiana
  [-7.340, 38.350], // Monsaraz / Alqueva
  [-7.040, 38.190], // Barrancos
  [-7.335, 37.980], // Moura / Rosal
  [-7.515, 37.560], // Pomarão / Mértola
  [-7.445, 37.450], // Alcoutim
  [-7.410, 37.175], // Vila Real de Santo António (SE corner)

  // Algarve south coast (east to west)
  [-7.645, 37.115], // Tavira
  [-7.930, 37.010], // Faro / Ria Formosa
  [-8.250, 37.085], // Albufeira
  [-8.535, 37.120], // Portimão
  [-8.675, 37.095], // Lagos
  [-8.996, 37.023], // Cabo de São Vicente (SW corner)

  // Vicentina & Alentejo west coast (south to north)
  [-8.895, 37.315], // Aljezur
  [-8.795, 37.460], // Odeceixe
  [-8.785, 37.725], // Vila Nova de Milfontes
  [-8.875, 37.955], // Sines
  [-8.790, 38.380], // Comporta / Troia
  [-8.895, 38.520], // Setúbal / Arrábida
  [-9.220, 38.415], // Cabo Espichel
  [-9.145, 38.670], // Almada / Costa da Caparica
  [-9.070, 38.765], // Tejo inner bay
  [-9.140, 38.705], // Lisboa
  [-9.420, 38.695], // Cascais
  [-9.499, 38.781], // Cabo da Roca (westernmost Europe)
  [-9.418, 38.965], // Ericeira
  [-9.380, 39.270], // Lourinhã
  [-9.405, 39.360], // Peniche
  [-9.075, 39.605], // Nazaré
  [-8.975, 39.880], // São Pedro de Moel
  [-8.865, 40.148], // Figueira da Foz
  [-8.755, 40.635], // Barra / Aveiro
  [-8.655, 40.910], // Espinho
  [-8.678, 41.148], // Foz do Douro / Porto
  [-8.705, 41.210], // Matosinhos
  [-8.765, 41.380], // Póvoa de Varzim
  [-8.795, 41.535], // Esposende
  [-8.838, 41.693], // Viana do Castelo
  [-8.867, 41.874], // Back to Caminha
];

// Neighbouring Spain landmass polygon (Galicia, León, Extremadura, Andalucía) for regional zoom context
export const SPAIN_CONTEXT_POLY = [
  [-9.30, 43.40],
  [-5.00, 43.40],
  [-5.00, 36.40],
  [-7.410, 37.175], // VRSA
  [-7.445, 37.450],
  [-7.515, 37.560],
  [-7.335, 37.980],
  [-7.040, 38.190],
  [-7.340, 38.350],
  [-7.285, 38.620],
  [-7.020, 38.875],
  [-7.140, 39.040],
  [-7.320, 39.430],
  [-7.080, 39.660],
  [-6.950, 40.020],
  [-6.870, 40.280],
  [-6.810, 40.540],
  [-6.840, 40.780],
  [-6.925, 41.028],
  [-6.785, 41.030],
  [-6.455, 41.280],
  [-6.270, 41.455],
  [-6.190, 41.575],
  [-6.565, 41.945],
  [-6.860, 41.995],
  [-7.185, 41.945],
  [-7.470, 41.855],
  [-7.770, 41.815],
  [-7.955, 41.780],
  [-8.110, 41.870],
  [-8.175, 42.040],
  [-8.260, 42.114],
  [-8.485, 42.078],
  [-8.644, 42.028],
  [-8.745, 41.936],
  [-8.867, 41.874],
  [-8.890, 42.120], // Baiona / Vigo coast
  [-8.820, 42.400], // Pontevedra
  [-9.100, 42.780], // Finisterre
  [-9.30, 43.40],
];

// Major Portuguese rivers [lon, lat] polylines (real courses)
export const PORTUGAL_RIVERS = [
  // Rio Minho
  [[-8.867, 41.874], [-8.745, 41.936], [-8.644, 42.028], [-8.485, 42.078], [-8.260, 42.114]],
  // Rio Lima
  [[-8.838, 41.693], [-8.710, 41.718], [-8.584, 41.767], [-8.420, 41.805], [-8.200, 41.860]],
  // Rio Cávado
  [[-8.795, 41.535], [-8.620, 41.555], [-8.426, 41.595], [-8.240, 41.675], [-8.060, 41.735]],
  // Rio Ave
  [[-8.745, 41.345], [-8.550, 41.365], [-8.340, 41.435], [-8.180, 41.515]],
  // Rio Douro
  [[-8.678, 41.148], [-8.450, 41.075], [-8.120, 41.095], [-7.787, 41.163], [-7.547, 41.190], [-7.120, 41.155], [-6.925, 41.028], [-6.785, 41.030], [-6.455, 41.280], [-6.190, 41.575]],
  // Rio Mondego
  [[-8.865, 40.148], [-8.650, 40.180], [-8.410, 40.203], [-8.120, 40.340], [-7.780, 40.460], [-7.580, 40.420]],
  // Rio Tejo
  [[-9.140, 38.705], [-9.030, 38.800], [-8.860, 39.040], [-8.686, 39.236], [-8.420, 39.420], [-8.197, 39.466], [-7.780, 39.560], [-7.480, 39.650], [-7.080, 39.660]],
  // Rio Sado
  [[-8.895, 38.520], [-8.680, 38.440], [-8.510, 38.375], [-8.360, 38.120], [-8.260, 37.820]],
  // Rio Guadiana
  [[-7.410, 37.175], [-7.445, 37.450], [-7.661, 37.638], [-7.560, 37.940], [-7.480, 38.200], [-7.340, 38.350], [-7.285, 38.620], [-7.020, 38.875]],
];

// Madeira & Azores simplified real island polygons for the "Ilhas Atlânticas" route
export const ISLAND_POLYS = [
  // Madeira
  [[-17.26, 32.82], [-16.95, 32.86], [-16.69, 32.74], [-16.88, 32.63], [-17.18, 32.72]],
  // Porto Santo
  [[-16.39, 33.04], [-16.29, 33.09], [-16.31, 33.03]],
  // São Miguel (Açores)
  [[-25.86, 37.86], [-25.55, 37.83], [-25.14, 37.84], [-25.15, 37.72], [-25.67, 37.73]],
  // Pico (Açores)
  [[-28.54, 38.53], [-28.03, 38.41], [-28.18, 38.38], [-28.52, 38.45]],
  // Faial
  [[-28.83, 38.60], [-28.60, 38.61], [-28.62, 38.52], [-28.78, 38.53]],
  // Terceira
  [[-27.38, 38.79], [-27.04, 38.75], [-27.08, 38.64], [-27.34, 38.67]],
];
