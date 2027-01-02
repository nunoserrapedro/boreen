import React, { createContext, useContext, useMemo } from 'react';

export const LANG_STORAGE_KEY = 'voltinha_lang_v1';

export function normalizeLang(val) {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'en' || s.startsWith('en-')) return 'en';
  if (s === 'pt' || s.startsWith('pt-')) return 'pt';
  return '';
}

export function detectUrlLang() {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    return normalizeLang(params.get('lang'));
  } catch {
    return '';
  }
}

export function loadSavedLang() {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeLang(localStorage.getItem(LANG_STORAGE_KEY));
  } catch {
    return '';
  }
}

export function saveLang(lang) {
  const norm = normalizeLang(lang) || 'pt';
  try {
    localStorage.setItem(LANG_STORAGE_KEY, norm);
  } catch {}
  return norm;
}

export function detectBrowserEnglish() {
  if (typeof navigator === 'undefined') return false;
  const langs = Array.isArray(navigator.languages) && navigator.languages.length
    ? navigator.languages
    : [navigator.language || ''];
  const primary = String(langs[0] || '').toLowerCase();
  if (primary.startsWith('pt')) return false;
  return primary.startsWith('en');
}

const CATEGORY_EN = {
  'Vida Portuguesa': 'Portuguese Life',
  'Geografia': 'Geography',
  'Música & Entretenimento': 'Music & Entertainment',
  'História': 'History',
  'Desporto': 'Sports',
  'Cultura & Língua': 'Culture & Language',
  'Cultura Geral': 'General Knowledge',
  'Gastronomia': 'Food & Drink',
  'Natureza': 'Nature',
  'Cinema & TV': 'Film & TV',
};

export function localizeCategory(cat, lang) {
  if (lang !== 'en' || !cat) return cat || '';
  return CATEGORY_EN[cat] || cat;
}

export function localizeQuestion(q, lang) {
  if (!q || lang !== 'en') return q;
  return {
    ...q,
    prompt: q.promptEn || q.prompt,
    ruleNote: q.ruleNoteEn || q.ruleNote,
    hint: q.hintEn || q.hint,
    funFact: q.funFactEn || q.funFact,
    category: localizeCategory(q.category, 'en'),
  };
}

export function localizeJourney(journey, lang) {
  if (!journey || lang !== 'en') return journey;
  return {
    ...journey,
    theme: journey.themeEn || journey.theme,
    title: journey.titleEn || journey.title,
    subtitle: journey.subtitleEn || journey.subtitle,
    questions: Array.isArray(journey.questions)
      ? journey.questions.map((q) => localizeQuestion(q, 'en'))
      : journey.questions,
  };
}

const DICT = {
  pt: {
    // Nav & shell
    'nav.today': 'Hoje',
    'nav.bomb': 'Bomba',
    'nav.ranking': 'Ranking',
    'nav.leagues': 'Ligas',
    'nav.menu': 'Menu',
    'nav.archive': 'Arquivo',
    'nav.specials': 'Especiais',
    'nav.garage': 'Garagem',
    'nav.signIn': 'Entrar',
    'nav.profile': 'O Meu Perfil',
    'nav.openGarage': 'Abrir Garagem',
    'nav.closeMenu': 'Fechar menu',
    'nav.traveler': 'Viajante',
    'nav.vehiclesInGarage_one': '{n} veículo na Garagem',
    'nav.vehiclesInGarage_other': '{n} veículos na Garagem',
    'nav.whereTo': 'Para onde vamos?',
    'nav.prefs': 'Preferências de Viagem',
    'nav.sound': 'Efeitos sonoros',
    'nav.soundOn': 'Ligado',
    'nav.soundOff': 'Mudo',
    'nav.theme': 'Aspeto',
    'nav.themeLight': 'Claro',
    'nav.themeDark': 'Escuro',
    'nav.timer': 'Cronómetro',
    'nav.timerOff': 'Desligado',
    'nav.language': 'Idioma',
    'nav.howToPlay': 'Como jogar',
    'nav.suggest': 'Sugerir pergunta',
    'nav.settings': 'Definições',
    'nav.curator': 'Curadoria',
    'nav.privacy': 'Privacidade',
    'nav.terms': 'Termos',
    'nav.contact': 'Contacto',
    'nav.mainNavAria': 'Navegação principal',
    'nav.mobileNavAria': 'Navegação móvel',
    'nav.openGarageAria': 'Abrir Garagem ({n} veículos)',
    'nav.archiveModeBanner': 'A jogar uma Voltinha do Arquivo',
    'nav.backToToday': 'Voltar à Voltinha de Hoje',

    // Language prompt modal
    'langModal.title': 'Bem-vindo à Voltinha · Welcome!',
    'langModal.sub': 'Escolhe o idioma do jogo. Podes mudar a qualquer momento no Menu.',
    'langModal.subEn': 'Choose your language. You can switch anytime in Menu.',
    'langModal.pt': 'Português (PT)',
    'langModal.ptHint': 'Experiência original portuguesa',
    'langModal.en': 'English',
    'langModal.enHint': 'Play Portugal trivia in English',

    // PlayView
    'play.loading': 'A preparar a Voltinha de hoje…',
    'play.modeClassic': 'Clássico',
    'play.modeSub15': 'Júnior · Sub-15',
    'play.todayTag': 'Voltinha de Hoje',
    'play.archiveTag': 'Arquivo',
    'play.startBtn': 'Começar a Voltinha',
    'play.continueBtn': 'Continuar Voltinha',
    'play.viewResultsBtn': 'Ver os meus resultados',
    'play.questionsCount': '7 perguntas · máx. 700 km',
    'play.goalHint': 'Quanto mais rara for a tua resposta certa, mais km ganhas (até 100 km — Lince)!',
    'play.inputPlaceholder': 'Escreve a tua resposta…',
    'play.submitBtn': 'Responder',
    'play.checking': 'A verificar…',
    'play.skipBtn': 'Passar',
    'play.nextBtn': 'Próxima pergunta',
    'play.finishBtn': 'Ver resultado final',
    'play.timeUp': 'Tempo esgotado!',
    'play.invalidAnswer': 'Resposta não aceite',
    'play.validAnswer': 'Boa resposta!',
    'play.appealBtn': 'Devia contar!',
    'play.appealSent': 'Recurso enviado para avaliação',
    'play.resultsTitle': 'Voltinha concluída!',
    'play.shareWhatsApp': 'Partilhar no WhatsApp',
    'play.copyResult': 'Copiar resultado',
    'play.copied': 'Copiado!',
    'play.downloadPostcard': 'Postal',
    'play.playArchive': 'Jogar Voltinhas anteriores no Arquivo',
    'play.signInToSave': 'Entra com Google para guardar a tua pontuação no Ranking e na Garagem',
    'play.nextVoltinhaIn': 'Próxima Voltinha em',
    'play.topAnswers': 'Respostas mais populares vs. mais raras',
    'play.questionOf': 'Pergunta {cur} de {total}',
    'play.shareHeader': 'Voltinha #{num} · {km} km / 700 km',
    'play.shareFooter': 'Joga também em https://voltinha.pt',

    // Bomb Party
    'bomb.title': 'Bomba Voltinha',
    'bomb.subtitle': 'Passa a bomba antes que rebente! Responde com algo que ainda ninguém disse.',
    'bomb.createRoom': 'Criar Mesa',
    'bomb.joinRoom': 'Entrar numa Mesa',
    'bomb.yourName': 'O teu nome',
    'bomb.roomCode': 'Código da Mesa',
    'bomb.myTables': 'As tuas Mesas da Bomba',
    'bomb.savedScore': 'Placar guardado',
    'bomb.rejoin': 'Entrar',
    'bomb.startGame': 'Começar Jogo',
    'bomb.rematch': 'Nova Ronda',
    'bomb.shareLink': 'Convidar Amigos',
    'bomb.leave': 'Sair da Mesa',
    'bomb.howItWorks': 'Como funciona a Bomba',

    // Leagues & Ranking
    'leagues.rankingTitle': 'Ranking Nacional',
    'leagues.privateTitle': 'Ligas Privadas',
    'leagues.myLeagues': 'As Minhas Ligas',
    'leagues.leagueOfLeagues': 'Liga das Ligas',
    'leagues.createLeague': 'Criar Liga',
    'leagues.joinLeague': 'Entrar com Código',
    'leagues.today': 'Hoje',
    'leagues.week': 'Semana',
    'leagues.month': 'Mês',
    'leagues.allTime': 'Sempre',
    'leagues.districts': 'Distritos',

    // Archive & Guide
    'archive.title': 'Arquivo de Voltinhas',
    'archive.play': 'Jogar',
    'archive.played': 'Jogada',
    'guide.howToTitle': 'Como jogar à Voltinha',
    'guide.suggestTitle': 'Sugerir uma pergunta',
    'guide.settingsTitle': 'Perfil & Definições',

    // Garage
    'garage.title': 'A Tua Garagem',
    'garage.vehicles': 'Veículos',
    'garage.trophies': 'Troféus',
    'garage.equipped': 'Equipado',
    'garage.equip': 'Usar este',
    'garage.locked': 'Bloqueado',
    'garage.close': 'Fechar',
  },

  en: {
    // Nav & shell
    'nav.today': 'Today',
    'nav.bomb': 'Bomb',
    'nav.ranking': 'Rankings',
    'nav.leagues': 'Leagues',
    'nav.menu': 'Menu',
    'nav.archive': 'Archive',
    'nav.specials': 'Specials',
    'nav.garage': 'Garage',
    'nav.signIn': 'Sign in',
    'nav.profile': 'My Profile',
    'nav.openGarage': 'Open Garage',
    'nav.closeMenu': 'Close menu',
    'nav.traveler': 'Traveler',
    'nav.vehiclesInGarage_one': '{n} vehicle in Garage',
    'nav.vehiclesInGarage_other': '{n} vehicles in Garage',
    'nav.whereTo': 'Where to?',
    'nav.prefs': 'Travel Preferences',
    'nav.sound': 'Sound effects',
    'nav.soundOn': 'On',
    'nav.soundOff': 'Muted',
    'nav.theme': 'Appearance',
    'nav.themeLight': 'Light',
    'nav.themeDark': 'Dark',
    'nav.timer': 'Timer',
    'nav.timerOff': 'Off',
    'nav.language': 'Language',
    'nav.howToPlay': 'How to play',
    'nav.suggest': 'Suggest question',
    'nav.settings': 'Settings',
    'nav.curator': 'Curator',
    'nav.privacy': 'Privacy',
    'nav.terms': 'Terms',
    'nav.contact': 'Contact',
    'nav.mainNavAria': 'Main navigation',
    'nav.mobileNavAria': 'Mobile navigation',
    'nav.openGarageAria': 'Open Garage ({n} vehicles)',
    'nav.archiveModeBanner': 'Playing an Archive edition',
    'nav.backToToday': 'Back to Today’s Voltinha',

    // Language prompt modal
    'langModal.title': 'Welcome to Voltinha · Bem-vindo!',
    'langModal.sub': 'Choose your language. You can switch anytime in Menu.',
    'langModal.subEn': 'Escolhe o idioma do jogo. Podes mudar quando quiseres no Menu.',
    'langModal.pt': 'Português (PT)',
    'langModal.ptHint': 'Original Portuguese experience',
    'langModal.en': 'English',
    'langModal.enHint': 'Play Portugal trivia in English',

    // PlayView
    'play.loading': 'Preparing today’s Voltinha…',
    'play.modeClassic': 'Classic',
    'play.modeSub15': 'Junior · U15',
    'play.todayTag': 'Today’s Voltinha',
    'play.archiveTag': 'Archive',
    'play.startBtn': 'Start Voltinha',
    'play.continueBtn': 'Continue Voltinha',
    'play.viewResultsBtn': 'View my results',
    'play.questionsCount': '7 questions · max 700 km',
    'play.goalHint': 'The rarer your correct answer, the more km you score (up to 100 km — Lynx)!',
    'play.inputPlaceholder': 'Type your answer (English or Portuguese)…',
    'play.submitBtn': 'Submit',
    'play.checking': 'Checking…',
    'play.skipBtn': 'Skip',
    'play.nextBtn': 'Next question',
    'play.finishBtn': 'See final score',
    'play.timeUp': 'Time’s up!',
    'play.invalidAnswer': 'Answer not accepted',
    'play.validAnswer': 'Great answer!',
    'play.appealBtn': 'Should count!',
    'play.appealSent': 'Appeal sent for review',
    'play.resultsTitle': 'Voltinha complete!',
    'play.shareWhatsApp': 'Share on WhatsApp',
    'play.copyResult': 'Copy result',
    'play.copied': 'Copied!',
    'play.downloadPostcard': 'Postcard',
    'play.playArchive': 'Play past editions in Archive',
    'play.signInToSave': 'Sign in with Google to save your score to Rankings & Garage',
    'play.nextVoltinhaIn': 'Next Voltinha in',
    'play.topAnswers': 'Most popular vs. rarest answers',
    'play.questionOf': 'Question {cur} of {total}',
    'play.shareHeader': 'Voltinha #{num} · {km} km / 700 km',
    'play.shareFooter': 'Play too at https://voltinha.pt/?lang=en',

    // Bomb Party
    'bomb.title': 'Voltinha Bomb',
    'bomb.subtitle': 'Pass the bomb before it blows! Name something nobody else has said yet.',
    'bomb.createRoom': 'Create Table',
    'bomb.joinRoom': 'Join a Table',
    'bomb.yourName': 'Your name',
    'bomb.roomCode': 'Table Code',
    'bomb.myTables': 'Your Bomb Tables',
    'bomb.savedScore': 'Saved scoreboard',
    'bomb.rejoin': 'Join',
    'bomb.startGame': 'Start Game',
    'bomb.rematch': 'New Round',
    'bomb.shareLink': 'Invite Friends',
    'bomb.leave': 'Leave Table',
    'bomb.howItWorks': 'How Bomb works',

    // Leagues & Ranking
    'leagues.rankingTitle': 'National Rankings',
    'leagues.privateTitle': 'Private Leagues',
    'leagues.myLeagues': 'My Leagues',
    'leagues.leagueOfLeagues': 'League of Leagues',
    'leagues.createLeague': 'Create League',
    'leagues.joinLeague': 'Join with Code',
    'leagues.today': 'Today',
    'leagues.week': 'Week',
    'leagues.month': 'Month',
    'leagues.allTime': 'All-Time',
    'leagues.districts': 'Districts',

    // Archive & Guide
    'archive.title': 'Voltinha Archive',
    'archive.play': 'Play',
    'archive.played': 'Played',
    'guide.howToTitle': 'How to play Voltinha',
    'guide.suggestTitle': 'Suggest a question',
    'guide.settingsTitle': 'Profile & Settings',

    // Garage
    'garage.title': 'Your Garage',
    'garage.vehicles': 'Vehicles',
    'garage.trophies': 'Trophies',
    'garage.equipped': 'Equipped',
    'garage.equip': 'Equip',
    'garage.locked': 'Locked',
    'garage.close': 'Close',
  },
};

const LanguageContext = createContext({
  lang: 'pt',
  isEn: false,
  setLang: () => {},
  t: (key) => key,
});

export function formatT(lang, key, vars = {}) {
  const table = DICT[lang] || DICT.pt;
  let str = table[key] ?? DICT.pt[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}

export function LanguageProvider({ lang = 'pt', setLang, children }) {
  const value = useMemo(() => {
    const active = lang === 'en' ? 'en' : 'pt';
    return {
      lang: active,
      isEn: active === 'en',
      setLang,
      t: (key, vars) => formatT(active, key, vars),
    };
  }, [lang, setLang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useI18n() {
  return useContext(LanguageContext);
}
