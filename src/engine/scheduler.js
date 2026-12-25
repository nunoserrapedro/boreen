import { normalizePt } from './matcher.js';

export const DEFAULT_COOLDOWN_DAYS = 14;

export const TOPIC_TAGS = [
  // Vida Portuguesa
  { id: 'vida:doces', category: 'Vida Portuguesa', label: 'Doces & Pastelaria' },
  { id: 'vida:bebidas', category: 'Vida Portuguesa', label: 'Bebidas & Cervejas' },
  { id: 'vida:marcas', category: 'Vida Portuguesa', label: 'Marcas Portuguesas' },
  { id: 'vida:tv', category: 'Vida Portuguesa', label: 'Televisão & Rádio' },
  { id: 'vida:supermercados', category: 'Vida Portuguesa', label: 'Lojas & Supermercados' },
  { id: 'vida:cafe', category: 'Vida Portuguesa', label: 'Cultura de Café' },
  { id: 'vida:gelados', category: 'Vida Portuguesa', label: 'Gelados & Snacks' },
  { id: 'vida:cotidiano', category: 'Vida Portuguesa', label: 'Dia-a-dia & Tradições' },
  { id: 'vida:natal', category: 'Vida Portuguesa', label: 'Natal em Portugal' },
  { id: 'vida:transportes', category: 'Vida Portuguesa', label: 'Transportes & Estações' },
  { id: 'vida:jornais-radio', category: 'Vida Portuguesa', label: 'Jornais & Rádios' },
  { id: 'vida:brincadeiras', category: 'Vida Portuguesa', label: 'Jogos & Brincadeiras' },
  { id: 'vida:petiscos-tasca', category: 'Vida Portuguesa', label: 'Petiscos de Tasca' },
  { id: 'vida:sopas', category: 'Vida Portuguesa', label: 'Sopas Portuguesas' },
  { id: 'vida:passagem-ano', category: 'Vida Portuguesa', label: 'Passagem de Ano' },
  // Geografia
  { id: 'geografia:ilhas', category: 'Geografia', label: 'Ilhas (Açores & Madeira)' },
  { id: 'geografia:concelhos', category: 'Geografia', label: 'Concelhos & Municípios' },
  { id: 'geografia:capitais', category: 'Geografia', label: 'Capitais & Cidades' },
  { id: 'geografia:praias', category: 'Geografia', label: 'Praias' },
  { id: 'geografia:farois', category: 'Geografia', label: 'Cabos & Faróis' },
  { id: 'geografia:en2', category: 'Geografia', label: 'Estradas & Rotas' },
  { id: 'geografia:serras', category: 'Geografia', label: 'Serras & Montanhas' },
  { id: 'geografia:rios', category: 'Geografia', label: 'Rios & Lagoas' },
  { id: 'geografia:lusofonia', category: 'Geografia', label: 'Geografia Lusófona' },
  { id: 'geografia:beira-interior', category: 'Geografia', label: 'Beira Interior & Estrela' },
  { id: 'geografia:concelhos-lisboa', category: 'Geografia', label: 'Concelhos de Lisboa' },
  { id: 'geografia:concelhos-minho', category: 'Geografia', label: 'Concelhos do Minho' },
  { id: 'geografia:cidades-nao-capitais', category: 'Geografia', label: 'Cidades (Não Capitais)' },
  { id: 'geografia:lagoas-barragens', category: 'Geografia', label: 'Lagoas & Barragens' },
  { id: 'geografia:estacoes-metro', category: 'Geografia', label: 'Estações de Metro' },
  { id: 'geografia:concelhos-alentejo', category: 'Geografia', label: 'Concelhos do Alentejo' },
  // Música & Entretenimento
  { id: 'musica:bandas', category: 'Música & Entretenimento', label: 'Bandas & Grupos' },
  { id: 'musica:cancoes', category: 'Música & Entretenimento', label: 'Canções & Álbuns' },
  { id: 'musica:fado', category: 'Música & Entretenimento', label: 'Fado' },
  { id: 'musica:eurovisao', category: 'Música & Entretenimento', label: 'Festival & Eurovisão' },
  { id: 'musica:cinema', category: 'Música & Entretenimento', label: 'Cinema Português' },
  { id: 'musica:atores', category: 'Música & Entretenimento', label: 'Atores & Teatro' },
  { id: 'musica:humor', category: 'Música & Entretenimento', label: 'Humoristas' },
  { id: 'musica:lusofonia', category: 'Música & Entretenimento', label: 'Música Lusófona' },
  { id: 'musica:cantores-solo', category: 'Música & Entretenimento', label: 'Cantores a Solo' },
  { id: 'musica:festivais', category: 'Música & Entretenimento', label: 'Festivais de Música' },
  { id: 'musica:novelas-series', category: 'Música & Entretenimento', label: 'Novelas & Séries PT' },
  { id: 'musica:cancoes-hinos', category: 'Música & Entretenimento', label: 'Clássicos Portugueses' },
  { id: 'musica:apresentadores-realizadores', category: 'Música & Entretenimento', label: 'TV & Cineastas' },
  { id: 'musica:popular-pimba', category: 'Música & Entretenimento', label: 'Música Popular & Arraial' },
  { id: 'musica:hiphop-urbana', category: 'Música & Entretenimento', label: 'Hip-Hop & Música Urbana' },
  // História
  { id: 'historia:reis', category: 'História', label: 'Reis & Monarquia' },
  { id: 'historia:presidentes', category: 'História', label: 'Presidentes da República' },
  { id: 'historia:primeiros-ministros', category: 'História', label: 'Primeiros-Ministros' },
  { id: 'historia:descobrimentos', category: 'História', label: 'Descobrimentos' },
  { id: 'historia:batalhas', category: 'História', label: 'Batalhas & Guerras' },
  { id: 'historia:monumentos', category: 'História', label: 'Monumentos & Património' },
  { id: 'historia:unesco', category: 'História', label: 'Património UNESCO' },
  { id: 'historia:escudo', category: 'História', label: 'Escudo & Curiosidades' },
  { id: 'historia:25-abril', category: 'História', label: '25 de Abril' },
  { id: 'historia:figuras-medievais', category: 'História', label: 'Figuras Medievais & Santos' },
  { id: 'historia:tratados-marcos', category: 'História', label: 'Tratados & Marcos' },
  { id: 'historia:palacios-jardins', category: 'História', label: 'Palácios & Jardins' },
  { id: 'historia:bairros-lisboa-porto', category: 'História', label: 'Bairros de Lisboa & Porto' },
  { id: 'historia:dinastias-provincias', category: 'História', label: 'Dinastias, Ordens & Províncias' },
  { id: 'historia:santuarios-catedrais', category: 'História', label: 'Santuários, Sés & Mosteiros' },
  // Desporto
  { id: 'desporto:selecao', category: 'Desporto', label: 'Seleção Portuguesa' },
  { id: 'desporto:clubes', category: 'Desporto', label: 'Clubes de Futebol' },
  { id: 'desporto:estadios', category: 'Desporto', label: 'Estádios' },
  { id: 'desporto:treinadores', category: 'Desporto', label: 'Treinadores' },
  { id: 'desporto:jogadores', category: 'Desporto', label: 'Futebolistas' },
  { id: 'desporto:olimpicos', category: 'Desporto', label: 'Jogos Olímpicos' },
  { id: 'desporto:modalidades', category: 'Desporto', label: 'Outras Modalidades' },
  { id: 'desporto:ciclismo', category: 'Desporto', label: 'Ciclismo & Volta a Portugal' },
  { id: 'desporto:selecao-estrelas', category: 'Desporto', label: 'Estrelas da Seleção' },
  { id: 'desporto:hoquei-modalidades', category: 'Desporto', label: 'Hóquei, Andebol & Pavilhão' },
  { id: 'desporto:clubes-estrangeiros-pt', category: 'Desporto', label: 'Clubes Estrangeiros c/ Tugas' },
  { id: 'desporto:surf-motores', category: 'Desporto', label: 'Surf & Circuitos' },
  { id: 'desporto:provas-anuais', category: 'Desporto', label: 'Provas Desportivas em PT' },
  { id: 'desporto:lendas-retiradas', category: 'Desporto', label: 'Lendas Retiradas' },
  // Cultura & Língua
  { id: 'cultura:escritores', category: 'Cultura & Língua', label: 'Escritores & Poetas' },
  { id: 'cultura:queijos', category: 'Cultura & Língua', label: 'Queijos & Enchidos' },
  { id: 'cultura:vinhos', category: 'Cultura & Língua', label: 'Vinhos & Regiões' },
  { id: 'cultura:instrumentos', category: 'Cultura & Língua', label: 'Instrumentos Musicais' },
  { id: 'cultura:festas', category: 'Cultura & Língua', label: 'Festas & Romarias' },
  { id: 'cultura:aldeias', category: 'Cultura & Língua', label: 'Aldeias Históricas & Xisto' },
  { id: 'cultura:palavras', category: 'Cultura & Língua', label: 'Língua & Etimologia' },
  { id: 'cultura:lusofonia', category: 'Cultura & Língua', label: 'Cultura Lusófona' },
  { id: 'cultura:proverbios', category: 'Cultura & Língua', label: 'Provérbios Portugueses' },
  { id: 'cultura:enchidos', category: 'Cultura & Língua', label: 'Enchidos & Fumeiro' },
  { id: 'cultura:palavras-unicas', category: 'Cultura & Língua', label: 'Palavras Típicas PT' },
  { id: 'cultura:artesanato', category: 'Cultura & Língua', label: 'Artesanato & Trajes' },
  { id: 'cultura:obras-literarias', category: 'Cultura & Língua', label: 'Livros & Obras Literárias' },
  { id: 'cultura:expressoes-idiomaticas', category: 'Cultura & Língua', label: 'Expressões Idiomáticas' },
  { id: 'cultura:dancas-folclore', category: 'Cultura & Língua', label: 'Danças & Folclore' },
  // Cultura Geral
  { id: 'geral:gastronomia', category: 'Cultura Geral', label: 'Gastronomia Salgada' },
  { id: 'geral:peixes', category: 'Cultura Geral', label: 'Peixes & Marisco' },
  { id: 'geral:arvores', category: 'Cultura Geral', label: 'Flora & Natureza' },
  { id: 'geral:pontes', category: 'Cultura Geral', label: 'Pontes & Engenharia' },
  { id: 'geral:castelos', category: 'Cultura Geral', label: 'Castelos & Fortalezas' },
  { id: 'geral:rios', category: 'Cultura Geral', label: 'Rios' },
  { id: 'geral:serras', category: 'Cultura Geral', label: 'Serras' },
  { id: 'geral:mundo', category: 'Cultura Geral', label: 'Mundo & Lusofonia' },
  { id: 'geral:fauna-selvagem', category: 'Cultura Geral', label: 'Fauna Selvagem de PT' },
  { id: 'geral:parques-naturais', category: 'Cultura Geral', label: 'Parques & Reservas Naturais' },
  { id: 'geral:ciencia-arte', category: 'Cultura Geral', label: 'Ciência, Arquitetura & Arte' },
  { id: 'geral:frutas-dop', category: 'Cultura Geral', label: 'Frutas & Produtos DOP' },
  { id: 'geral:universidades', category: 'Cultura Geral', label: 'Universidades & Politécnicos' },
  { id: 'geral:autoestradas', category: 'Cultura Geral', label: 'Autoestradas & Estradas' },
  { id: 'geral:capitais-ue', category: 'Cultura Geral', label: 'Capitais da UE' },
  { id: 'praias:algarve', category: 'Geografia & Território', label: 'Praias do Algarve' },
  { id: 'praias:surf', category: 'Desporto', label: 'Praias de Surf de PT' },
  { id: 'praias:costa', category: 'Geografia & Território', label: 'Praias da Costa & Vicentina' },
  { id: 'praias:fluviais', category: 'Geografia & Território', label: 'Praias Fluviais' },
  { id: 'praias:ilhas', category: 'Geografia & Território', label: 'Praias das Ilhas & Rias' },
  { id: 'praias:sabores', category: 'Gastronomia', label: 'Sabores de Dia de Praia' },
  { id: 'praias:cultura', category: 'Vida Portuguesa', label: 'Cultura Balnear Portuguesa' },
  { id: 'natal:doces', category: 'Vida Portuguesa', label: 'Doces de Natal' },
  { id: 'natal:ceia', category: 'Vida Portuguesa', label: 'Ceia & Almoço de Natal' },
  { id: 'natal:filmes', category: 'Música & Entretenimento', label: 'Filmes de Natal' },
  { id: 'natal:musicas', category: 'Música & Entretenimento', label: 'Canções de Natal' },
  { id: 'natal:simbolos', category: 'Cultura & Língua', label: 'Presépio & Árvore de Natal' },
  { id: 'natal:bebidas-frutos', category: 'Vida Portuguesa', label: 'Bebidas & Frutos Secos de Natal' },
  { id: 'natal:tradicoes', category: 'Cultura & Língua', label: 'Tradições de Natal em PT' },
  { id: 'cultura:castas-vinho', category: 'Cultura & Língua', label: 'Castas de Vinho Português' },
  { id: 'vinhos:regioes', category: 'Cultura & Língua', label: 'Regiões Vitivinícolas & DOC' },
  { id: 'vinhos:queijos', category: 'Cultura & Língua', label: 'Queijos Tradicionais' },
  { id: 'vinhos:enchidos', category: 'Vida Portuguesa', label: 'Enchidos & Fumeiro' },
  { id: 'vinhos:petiscos', category: 'Vida Portuguesa', label: 'Petiscos de Tasca' },
  { id: 'vinhos:licores', category: 'Vida Portuguesa', label: 'Licores & Aguardentes' },
  { id: 'vinhos:conventuais', category: 'Cultura & Língua', label: 'Doces Conventuais' },
];

export const TOPIC_TAG_MAP = Object.fromEntries(TOPIC_TAGS.map((t) => [t.id, t]));

export function computePromptHash(prompt) {
  return normalizePt(prompt || '').replace(/\s+/g, ' ').trim();
}

export function inferTopicTag(question) {
  if (question?.topicTag) return question.topicTag;
  const p = normalizePt(question?.prompt || '');
  const cat = question?.category || '';

  if (p.includes('bolo') || p.includes('doce')) return 'vida:doces';
  if (p.includes('gelado')) return 'vida:gelados';
  if (p.includes('cafe')) return 'vida:cafe';
  if (p.includes('supermercado')) return 'vida:supermercados';
  if (p.includes('cerveja') || p.includes('refrigerante')) return 'vida:bebidas';
  if (p.includes('marca')) return 'vida:marcas';
  if (p.includes('televisao') || p.includes('programa')) return 'vida:tv';
  if (p.includes('cplp')) return 'vida:cotidiano';

  if (p.includes('ilha') && p.includes('cabo verde')) return 'geral:mundo';
  if (p.includes('ilha')) return 'geografia:ilhas';
  if (p.includes('en2') || p.includes('estrada nacional')) return 'geografia:en2';
  if (p.includes('concelho')) return 'geografia:concelhos';
  if (p.includes('capital de distrito')) return 'geografia:capitais';
  if (p.includes('capital de estado do brasil')) return 'geografia:lusofonia';
  if (p.includes('praia')) return 'geografia:praias';
  if (p.includes('farol') || p.includes('cabo')) return 'geografia:farois';
  if (p.includes('serra') || p.includes('montanha')) return 'geral:serras';
  if (p.includes('rio')) return 'geral:rios';

  if (p.includes('xutos') || p.includes('cancao')) return 'musica:cancoes';
  if (p.includes('banda') || p.includes('grupo musical')) return 'musica:bandas';
  if (p.includes('fadista')) return 'musica:fado';
  if (p.includes('eurovisao')) return 'musica:eurovisao';
  if (p.includes('filme')) return 'musica:cinema';
  if (p.includes('ator')) return 'musica:atores';
  if (p.includes('humorista')) return 'musica:humor';
  if (p.includes('palop') || p.includes('brasil')) return 'musica:lusofonia';

  if (p.includes('rei') || p.includes('rainha')) return 'historia:reis';
  if (p.includes('presidente')) return 'historia:presidentes';
  if (p.includes('primeiro ministro')) return 'historia:primeiros-ministros';
  if (p.includes('navegador') || p.includes('descobrimentos')) return 'historia:descobrimentos';
  if (p.includes('batalha')) return 'historia:batalhas';
  if (p.includes('unesco')) return 'historia:unesco';
  if (p.includes('monumento')) return 'historia:monumentos';
  if (p.includes('escudo')) return 'historia:escudo';

  if (p.includes('euro 2016') || p.includes('convocatoria')) return 'desporto:selecao';
  if (p.includes('estadio')) return 'desporto:estadios';
  if (p.includes('treinador')) return 'desporto:treinadores';
  if (p.includes('olimpic')) return 'desporto:olimpicos';
  if (p.includes('fora do futebol')) return 'desporto:modalidades';
  if (p.includes('clube')) return 'desporto:clubes';
  if (p.includes('futebolista')) return 'desporto:jogadores';

  if (p.includes('escritor') || p.includes('poeta')) return 'cultura:escritores';
  if (p.includes('queijo')) return 'cultura:queijos';
  if (p.includes('vitivinicola') || p.includes('vinho')) return 'cultura:vinhos';
  if (p.includes('instrumento')) return 'cultura:instrumentos';
  if (p.includes('festa') || p.includes('romaria')) return 'cultura:festas';
  if (p.includes('aldeia')) return 'cultura:aldeias';
  if (p.includes('palavra') || p.includes('arabe')) return 'cultura:palavras';
  if (p.includes('lusofona')) return 'cultura:lusofonia';

  if (p.includes('prato')) return 'geral:gastronomia';
  if (p.includes('peixe') || p.includes('marisco')) return 'geral:peixes';
  if (p.includes('arvore')) return 'geral:arvores';
  if (p.includes('ponte')) return 'geral:pontes';
  if (p.includes('castelo')) return 'geral:castelos';

  if (cat === 'Vida Portuguesa') return 'vida:cotidiano';
  if (cat === 'Geografia') return 'geografia:concelhos';
  if (cat === 'Música & Entretenimento') return 'musica:bandas';
  if (cat === 'História') return 'historia:monumentos';
  if (cat === 'Desporto') return 'desporto:clubes';
  if (cat === 'Cultura & Língua') return 'cultura:palavras';
  return 'geral:mundo';
}

export function daysApartAbs(dateA, dateB) {
  if (!dateA || !dateB) return 9999;
  const a = new Date(`${dateA}T00:00:00Z`);
  const b = new Date(`${dateB}T00:00:00Z`);
  return Math.abs(Math.round((b - a) / 86400000));
}

export function getSuggestedRouteForDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return 'en2';
  const dow = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
  const map = {
    1: 'en2',
    2: 'costa_vicentina',
    3: 'douro',
    4: 'beiras',
    5: 'alentejo',
    6: 'minho',
    0: 'ilhas',
  };
  return map[dow] || 'en2';
}

export function addDaysToDateStr(dateStr, days = 1) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Given all journeys and today's Europe/Lisbon YYYY-MM-DD date string,
 * resolves which journey is active today, which are past archive journeys,
 * and which are future scheduled journeys (hidden from players until Lisbon midnight).
 */
export function partitionJourneysByLisbonDate(allJourneys, todayLisbonStr) {
  const sorted = [...allJourneys].sort((a, b) =>
    (a.dateStr || '').localeCompare(b.dateStr || '') || (a.number || 0) - (b.number || 0)
  );

  const liveOrPast = sorted.filter((j) => (j.dateStr || '') <= todayLisbonStr);
  const upcoming = sorted.filter((j) => (j.dateStr || '') > todayLisbonStr);

  // Exact match for todayLisbonStr among regular daily journeys wins; special & sub15 editions never hijack Today
  const dailyLiveOrPast = liveOrPast.filter((j) => !j.isSpecial && !j.isSub15);
  const exactToday = dailyLiveOrPast.find((j) => j.dateStr === todayLisbonStr);
  const todayJourney =
    exactToday ||
    dailyLiveOrPast[dailyLiveOrPast.length - 1] ||
    liveOrPast[liveOrPast.length - 1] ||
    sorted[sorted.length - 1] ||
    null;
  const pastJourneys = liveOrPast.filter((j) => todayJourney && j.id !== todayJourney.id).reverse();

  return {
    todayJourney,
    pastJourneys,
    upcomingJourneys: upcoming,
    allVisibleJourneys: todayJourney ? [todayJourney, ...pastJourneys] : [],
  };
}

/**
 * Computes which topicTags are currently on cooldown for a target dateStr.
 */
export function getTopicCooldownMap(targetDateStr, existingJourneys, cooldownDays = DEFAULT_COOLDOWN_DAYS) {
  const cooldownMap = {};
  for (const j of existingJourneys || []) {
    const gap = daysApartAbs(j.dateStr, targetDateStr);
    if (gap > cooldownDays) continue;
    for (const q of j.questions || []) {
      const tag = inferTopicTag(q);
      if (!cooldownMap[tag] || gap < cooldownMap[tag].daysApart) {
        cooldownMap[tag] = {
          tag,
          daysApart: gap,
          journeyNumber: j.number,
          dateStr: j.dateStr,
          prompt: q.prompt,
        };
      }
    }
  }
  return cooldownMap;
}

/**
 * Validates a candidate journey before scheduling:
 * - Date format & uniqueness
 * - All 7 questions present with >= 5 answers and valid km tiers
 * - Hard block on exact prompt duplicates across ALL history
 * - Cooldown warnings/blocks on topicTags used within `cooldownDays`
 */
export function validateCandidateJourney(
  { dateStr, questions, allowCooldownOverride = false },
  existingJourneys,
  cooldownDays = DEFAULT_COOLDOWN_DAYS
) {
  const errors = [];
  const warnings = [];

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) {
    errors.push('Indica uma data válida no formato AAAA-MM-DD.');
  } else {
    const dateTaken = (existingJourneys || []).find((j) => j.dateStr === dateStr);
    if (dateTaken) {
      errors.push(`Já existe a Jornada #${String(dateTaken.number).padStart(3, '0')} agendada para ${dateStr}.`);
    }
  }

  if (!Array.isArray(questions) || questions.length !== 7) {
    errors.push('Cada jornada tem de ter exatamente 7 perguntas (uma por categoria).');
    return { valid: false, errors, warnings };
  }

  // Build historical promptHash index
  const seenPrompts = new Map();
  for (const j of existingJourneys || []) {
    for (const q of j.questions || []) {
      const h = q.promptHash || computePromptHash(q.prompt);
      if (h) seenPrompts.set(h, { number: j.number, dateStr: j.dateStr, prompt: q.prompt });
    }
  }

  const cooldownMap = getTopicCooldownMap(dateStr, existingJourneys, cooldownDays);
  const localHashes = new Set();
  const localTags = new Set();
  const validKms = new Set([10, 25, 40, 55, 75, 100]);

  questions.forEach((q, idx) => {
    const num = idx + 1;
    const prompt = String(q?.prompt || '').trim();
    const hash = computePromptHash(prompt);
    const tag = inferTopicTag(q);

    if (prompt.length < 8) {
      errors.push(`Pergunta ${num}: escreve um enunciado com pelo menos 8 caracteres.`);
    } else if (seenPrompts.has(hash)) {
      const prev = seenPrompts.get(hash);
      errors.push(
        `Pergunta ${num} é duplicada da Jornada #${String(prev.number).padStart(3, '0')} (${prev.dateStr}): "${prev.prompt}".`
      );
    } else if (localHashes.has(hash)) {
      errors.push(`Pergunta ${num} repete outra pergunta dentro desta mesma jornada.`);
    }
    if (hash) localHashes.add(hash);

    if (localTags.has(tag)) {
      warnings.push(`Pergunta ${num}: tema "${TOPIC_TAG_MAP[tag]?.label || tag}" repetido na mesma jornada.`);
    }
    localTags.add(tag);

    if (cooldownMap[tag]) {
      const conflict = cooldownMap[tag];
      const msg = `Pergunta ${num} ("${TOPIC_TAG_MAP[tag]?.label || tag}") foi usada há ${conflict.daysApart} dia(s) na Jornada #${String(conflict.journeyNumber).padStart(3, '0')} (${conflict.dateStr}).`;
      if (allowCooldownOverride) {
        warnings.push(msg);
      } else {
        errors.push(`${msg} (Cooldown mínimo: ${cooldownDays} dias.)`);
      }
    }

    const ans = Array.isArray(q?.answers) ? q.answers : [];
    if (ans.length < 5) {
      errors.push(`Pergunta ${num}: adiciona pelo menos 5 respostas válidas (tem ${ans.length}).`);
    } else {
      const badKm = ans.find((a) => !validKms.has(Number(a.km)));
      if (badKm) {
        errors.push(`Pergunta ${num}: distância inválida (${badKm.km} km) em "${badKm.name}". Usa 10, 25, 40, 55, 75 ou 100.`);
      }
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
