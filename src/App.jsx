import React, { Suspense, lazy, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ExternalLink,
  Globe,
  LogIn,
  Moon,
  Sun,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  LanguageProvider,
  detectBrowserEnglish,
  detectUrlLang,
  formatT,
  loadSavedLang,
  localizeJourney,
  saveLang,
} from './i18n/index.jsx';
import {
  OperationType,
  apiFetch,
  auth,
  getFirestoreDb,
  getStandaloneBrowserUrl,
  handleFirestoreError,
  isEmbeddedPreview,
  signInWithGoogle,
  signOutUser,
} from './firebase.js';
import PlayView from './components/PlayView.jsx';
import BombFabOverlay from './components/BombFabOverlay.jsx';
import { NewYearFireworksSalute } from './components/NewYearFireworksSalute.jsx';
import { ANIMALS } from './data/animals.js';
import { FaunaIcon, GarageVehicleSvg, VoltinhaLogoMark } from './components/VoltinhaArt.jsx';
import {
  clearCachedUserRuns,
  clearSyncedGuestRuns,
  getPersistentGuestId,
  loadAuthSessionHint,
  loadGameMode,
  loadGuestRuns,
  loadLocalCompletedRun,
  loadVisualTheme,
  saveAuthSessionHint,
  saveCachedUserRun,
  saveGameMode,
  saveVisualTheme,
} from './utils/guestStorage.js';
import { initGA4, sendTelemetryPing, trackPageView } from './utils/analytics.js';
import { updateFaviconForTheme } from './utils/favicon.js';

const LeaguesView = lazy(() => import('./components/LeaguesView.jsx'));
const LiveRoomView = lazy(() => import('./components/LiveRoomView.jsx'));
const BombPartyView = lazy(() => import('./components/BombPartyView.jsx'));
const GarageModal = lazy(() => import('./components/GarageModal.jsx'));
const LegalPages = lazy(() => import('./components/LegalPages.jsx'));
const ArchiveView = lazy(() =>
  import('./components/ArchiveAndGuideView.jsx').then((m) => ({ default: m.ArchiveView }))
);
const MoreView = lazy(() =>
  import('./components/ArchiveAndGuideView.jsx').then((m) => ({ default: m.MoreView }))
);

function readInitialBootstrap() {
  if (typeof window === 'undefined') return null;
  const b = window.__VOLTINHA_BOOTSTRAP__;
  return b && typeof b === 'object' ? b : null;
}

function pickBootstrapJourney(bootstrap, mode) {
  if (!bootstrap) return null;
  if (mode === 'sub15') return bootstrap.sub15Journey || bootstrap.classicJourney || null;
  return bootstrap.classicJourney || null;
}

const INITIAL_BOOTSTRAP = readInitialBootstrap();
const INITIAL_GAME_MODE = loadGameMode();
const INITIAL_AUTH_HINT = loadAuthSessionHint();
const INITIAL_TODAY_JOURNEY = pickBootstrapJourney(INITIAL_BOOTSTRAP, INITIAL_GAME_MODE);

function TabLoadingFallback() {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '2.2rem', color: 'var(--ink-muted)' }}>
      A carregar…
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState('today'); // 'today' | 'archive' | 'leagues' | 'live' | 'more' | 'privacy' | 'terms' | 'contact'
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [visualTheme, setVisualTheme] = useState(loadVisualTheme);
  const [lang, setLang] = useState(() => {
    const fromUrl = detectUrlLang();
    if (fromUrl) {
      saveLang(fromUrl);
      return fromUrl;
    }
    return loadSavedLang() || 'pt';
  });
  const [showLangPrompt, setShowLangPrompt] = useState(false);
  const [gameMode, setGameMode] = useState(INITIAL_GAME_MODE); // 'classic' | 'sub15'
  const [guestSyncNotice, setGuestSyncNotice] = useState('');
  const [profile, setProfile] = useState({
    textSize: 'standard',
    timerEnabled: true,
    soundEnabled: true,
  });
  const [myRunsCount, setMyRunsCount] = useState(0);
  const [appConfig, setAppConfig] = useState(() => INITIAL_BOOTSTRAP?.appConfig || {});

  // Journey state (instantly hydrated from server HTML bootstrap + local completed-run cache)
  const [todayJourney, setTodayJourney] = useState(() => INITIAL_TODAY_JOURNEY);
  const [todayRun, setTodayRun] = useState(() =>
    loadLocalCompletedRun(INITIAL_TODAY_JOURNEY?.id, { allowUserCache: INITIAL_AUTH_HINT })
  );
  const [todayRunChecked, setTodayRunChecked] = useState(() => !INITIAL_AUTH_HINT);
  const [msUntilMidnight, setMsUntilMidnight] = useState(
    () => INITIAL_BOOTSTRAP?.msUntilLisbonMidnight ?? null
  );
  const [isAdmin, setIsAdmin] = useState(false);
  const [approvedAppeals, setApprovedAppeals] = useState([]);
  const [nudges, setNudges] = useState([]);
  const [garage, setGarage] = useState({ avatarId: 'classic', unlockedAvatars: ['classic'], trophies: {} });
  const [garageModalOpen, setGarageModalOpen] = useState(false);
  const [archiveList, setArchiveList] = useState([]);

  // Playing an archive journey
  const [activeArchiveJourney, setActiveArchiveJourney] = useState(null);
  const [activeArchiveRun, setActiveArchiveRun] = useState(null);

  // Auth popup fallback banner
  const [authPopupError, setAuthPopupError] = useState('');
  const [initialLeagueCode, setInitialLeagueCode] = useState('');
  const [initialBombCode, setInitialBombCode] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [isPlayingDaily, setIsPlayingDaily] = useState(false);
  const [activeChallenge, setActiveChallenge] = useState(null);
  const [challengeNotice, setChallengeNotice] = useState('');
  const [banterChallenge, setBanterChallenge] = useState(null);

  const t = (key, vars) => formatT(lang, key, vars);

  useEffect(() => {
    const active = visualTheme || 'board';
    document.documentElement.setAttribute('data-theme', active);
    saveVisualTheme(active);
    updateFaviconForTheme(active);
  }, [visualTheme]);

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'pt-PT';
  }, [lang]);

  // First-visit language chooser: ask once when IP is outside Portugal or browser language is English
  useEffect(() => {
    if (detectUrlLang() || loadSavedLang()) return;
    if (detectBrowserEnglish()) {
      setShowLangPrompt(true);
      return;
    }
    let cancelled = false;
    const tz = (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      } catch {
        return '';
      }
    })();
    apiFetch(`/api/locale-hint?tz=${encodeURIComponent(tz)}`)
      .then((res) => {
        if (!cancelled && res?.suggestLanguagePrompt) {
          setShowLangPrompt(true);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Initialize Google Analytics 4 whenever a Measurement ID is configured
  useEffect(() => {
    if (appConfig?.ga4MeasurementId) {
      initGA4(appConfig.ga4MeasurementId);
    }
  }, [appConfig?.ga4MeasurementId]);

  // Track active tab + 90-second live presence heartbeat (while tab is visible)
  useEffect(() => {
    const activeMode =
      tab === 'today' && activeArchiveJourney?.id === 'natal-01'
        ? 'natal'
        : tab === 'today' && activeArchiveJourney?.id === 'praias-01'
          ? 'praias'
          : tab === 'today' && activeArchiveJourney?.id === 'vinhos-01'
            ? 'vinhos'
            : tab === 'today' && (activeArchiveJourney?.isSub15 || (!activeArchiveJourney && gameMode === 'sub15'))
              ? 'sub15'
              : tab === 'today' && activeArchiveJourney
                ? 'archive'
                : tab;
    trackPageView(activeMode);
    const iv = setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendTelemetryPing({ mode: activeMode });
      }
    }, 90000);
    return () => clearInterval(iv);
  }, [tab, activeArchiveJourney?.id, gameMode, user?.uid]);

  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    if (path === '/privacidade') setTab('privacy');
    else if (path === '/termos') setTab('terms');
    else if (path === '/contacto') setTab('contact');

    const params = new URLSearchParams(window.location.search);
    const liga = params.get('liga');
    if (liga) {
      setInitialLeagueCode(liga.toUpperCase());
      setTab('my_leagues');
    }

    const grupo = params.get('grupo');
    if (grupo) {
      setTab('family');
    }

    if (params.has('bomba')) {
      const rawBomb = String(params.get('bomba') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (rawBomb && rawBomb !== 'NOVO' && rawBomb !== '1' && rawBomb !== 'TRUE') {
        setInitialBombCode(rawBomb);
      } else {
        setInitialBombCode('');
      }
      setTab('family');
    }

    const desafio = params.get('desafio');
    if (desafio) {
      const cleanCode = desafio.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (cleanCode) {
        apiFetch(`/api/challenges/${cleanCode}`)
          .then((res) => {
            if (res?.challenge) {
              setActiveChallenge(res.challenge);
              setTab('today');
            }
          })
          .catch((err) => {
            setChallengeNotice(err.message || 'Não foi possível encontrar este desafio.');
          });
      }
    } else {
      const kmRaw = Number(params.get('km'));
      if (Number.isFinite(kmRaw) && kmRaw > 0 && kmRaw <= 700) {
        const vsRaw = String(params.get('vs') || '').trim().slice(0, 24);
        const jRaw = Number(params.get('j') || 0);
        setBanterChallenge({
          challengerName: vsRaw || '',
          totalKm: Math.round(kmRaw),
          journeyNumber: Number.isFinite(jRaw) && jRaw > 0 ? Math.round(jRaw) : null,
        });
      }
    }
  }, []);

  // If the incoming 1v1 challenge targets an archive journey (not today's), open that exact journey automatically
  useEffect(() => {
    if (!activeChallenge || !todayJourney) return;
    if (activeChallenge.journeyId === todayJourney.id) return;
    if (activeArchiveJourney?.id === activeChallenge.journeyId) return;

    apiFetch(`/api/journeys/${activeChallenge.journeyId}/play?challenge=${encodeURIComponent(activeChallenge.code)}`)
      .then((data) => {
        setActiveArchiveJourney(data.journey);
        setActiveArchiveRun(data.existingRun || null);
      })
      .catch(() => {});
  }, [activeChallenge?.code, activeChallenge?.journeyId, todayJourney?.id, activeArchiveJourney?.id]);

  function dismissChallenge() {
    setActiveChallenge(null);
    setChallengeNotice('');
    if (window.location.search.includes('desafio=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }

  function navigateTab(nextTab) {
    setTab(nextTab);
    const pathMap = {
      privacy: '/privacidade',
      terms: '/termos',
      contact: '/contacto',
    };
    const nextPath = pathMap[nextTab] || '/';
    if (window.location.pathname !== nextPath) {
      window.history.replaceState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  useEffect(() => {
    document.documentElement.setAttribute('data-text-size', profile?.textSize || 'standard');
  }, [profile?.textSize]);

  useEffect(() => {
    let unsubProfile = null;
    let unsubRuns = null;
    let authSeq = 0;

    const unsubAuth = onAuthStateChanged(auth, (u) => {
      authSeq += 1;
      const mySeq = authSeq;
      unsubProfile?.();
      unsubRuns?.();
      unsubProfile = null;
      unsubRuns = null;

      setUser(u);
      setAuthReady(true);

      if (u) {
        saveAuthSessionHint(true);
        setTodayRunChecked(false);

        // Automatic Guest -> Google Sync for any journeys completed before sign-in
        const guestMap = loadGuestRuns();
        const guestList = Object.values(guestMap);
        if (guestList.length > 0) {
          apiFetch('/api/sync-guest-runs', {
            method: 'POST',
            body: JSON.stringify({ runs: guestList }),
          })
            .then((res) => {
              if (res?.syncedIds?.length) {
                clearSyncedGuestRuns(res.syncedIds);
                if (res.syncedCount > 0) {
                  setGuestSyncNotice(
                    `Sincronizámos ${res.syncedCount} ${res.syncedCount === 1 ? 'jornada que jogaste' : 'jornadas que jogaste'} como convidado para a tua conta Google!`
                  );
                }
                fetchGameData();
              }
            })
            .catch(() => {});
        }

        // Load firebase/firestore SDK only when a Google user is signed in
        Promise.all([import('firebase/firestore'), getFirestoreDb()])
          .then(([{ collection, doc, onSnapshot, query, where }, fsDb]) => {
            if (mySeq !== authSeq) return;
            const profileRef = doc(fsDb, 'userProfiles', u.uid);
            unsubProfile = onSnapshot(
              profileRef,
              (snap) => {
                if (snap.exists()) {
                  setProfile((prev) => ({ ...prev, ...snap.data() }));
                } else {
                  setProfile((prev) => ({
                    ...prev,
                    ownerId: u.uid,
                    nickname: u.displayName || u.email?.split('@')[0] || 'Viajante',
                  }));
                }
              },
              (err) => handleFirestoreError(err, OperationType.GET, `userProfiles/${u.uid}`)
            );

            const runsQ = query(collection(fsDb, 'journeyRuns'), where('ownerId', '==', u.uid));
            unsubRuns = onSnapshot(
              runsQ,
              (snap) => {
                setMyRunsCount(snap.size);
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'journeyRuns')
            );
          })
          .catch((err) => {
            console.error('Failed loading Firestore client SDK:', err);
          });
      } else {
        saveAuthSessionHint(false);
        clearCachedUserRuns();
        setIsAdmin(false);
        setTodayRun((prev) =>
          prev?.isGuestLocalRun
            ? prev
            : loadLocalCompletedRun(pickBootstrapJourney(INITIAL_BOOTSTRAP, loadGameMode())?.id, {
                allowUserCache: false,
              })
        );
        setTodayRunChecked(true);
        setApprovedAppeals([]);
        setMyRunsCount(0);
      }
    });

    return () => {
      authSeq += 1;
      unsubAuth();
      unsubProfile?.();
      unsubRuns?.();
    };
  }, []);

  async function fetchTodayJourney(modeOverride, langOverride) {
    try {
      const activeMode = modeOverride || gameMode || 'classic';
      const activeLang = langOverride || lang || 'pt';
      const qs = new URLSearchParams();
      if (activeMode === 'sub15') qs.set('mode', 'sub15');
      if (activeLang === 'en') qs.set('lang', 'en');
      const query = qs.toString();
      const todayUrl = query ? `/api/journeys/today?${query}` : '/api/journeys/today';
      const todayRes = await apiFetch(todayUrl);
      const j = todayRes.journey;
      setTodayJourney(j);
      if (todayRes.existingRun) {
        saveCachedUserRun(j?.id, todayRes.existingRun, auth.currentUser?.uid || '');
        setTodayRun(todayRes.existingRun);
      } else if (!auth.currentUser) {
        setTodayRun(loadLocalCompletedRun(j?.id, { allowUserCache: false }));
      } else {
        setTodayRun(null);
      }
      setMsUntilMidnight(todayRes.msUntilLisbonMidnight ?? null);
      setIsAdmin(Boolean(todayRes.isAdmin));
      setApprovedAppeals(todayRes.newlyApprovedAppeals || []);
    } catch (err) {
      console.error('Failed loading today Voltinha:', err);
    } finally {
      setTodayRunChecked(true);
    }
  }

  function handleChangeLang(nextLang) {
    const clean = saveLang(nextLang);
    setLang(clean);
    setShowLangPrompt(false);
    handleSaveSettings({ lang: clean });
    if (clean === 'en') {
      fetchTodayJourney(gameMode, 'en');
      if (activeArchiveJourney?.id) {
        apiFetch(`/api/journeys/${activeArchiveJourney.id}/play?lang=en`)
          .then((data) => {
            if (data?.journey) setActiveArchiveJourney(data.journey);
          })
          .catch(() => {});
      }
    }
  }

  async function fetchArchiveList() {
    try {
      const listRes = await apiFetch('/api/journeys');
      setArchiveList(listRes.journeys || []);
    } catch (err) {
      console.error('Failed loading archive list:', err);
    }
  }

  function fetchSecondaryData({ includeConfig = false } = {}) {
    const isSignedIn = Boolean(auth.currentUser);
    const guestId = getPersistentGuestId();
    const inboxUrl = isSignedIn
      ? '/api/nudges/inbox'
      : `/api/nudges/inbox?guestId=${encodeURIComponent(guestId)}`;
    const garageUrl = isSignedIn
      ? '/api/garage/me'
      : `/api/garage/me?guestId=${encodeURIComponent(guestId)}`;

    if (includeConfig || !appConfig?.percentThreshold) {
      apiFetch('/api/config')
        .then((cfgRes) => {
          if (cfgRes && Object.keys(cfgRes).length > 0) setAppConfig(cfgRes);
        })
        .catch(() => {});
    }

    apiFetch(inboxUrl)
      .then((nudgeRes) => {
        setNudges(Array.isArray(nudgeRes?.nudges) ? nudgeRes.nudges : []);
      })
      .catch(() => {});

    apiFetch(garageUrl)
      .then((garageRes) => {
        if (garageRes && garageRes.avatarId) {
          setGarage(garageRes);
        }
      })
      .catch(() => {});
  }

  async function fetchGameData(modeOverride) {
    fetchSecondaryData();
    if (tab === 'archive' || tab === 'live' || archiveList.length > 0) {
      fetchArchiveList();
    }
    await fetchTodayJourney(modeOverride, lang);
  }

  function handleChangeGameMode(nextMode) {
    const clean = nextMode === 'sub15' ? 'sub15' : 'classic';
    setGameMode(clean);
    saveGameMode(clean);
    setActiveArchiveJourney(null);
    setActiveArchiveRun(null);
    const instant = pickBootstrapJourney(INITIAL_BOOTSTRAP, clean);
    if (instant) {
      setTodayJourney(instant);
      const cached = loadLocalCompletedRun(instant.id, {
        allowUserCache: Boolean(user || INITIAL_AUTH_HINT),
      });
      setTodayRun(cached);
      if (user && !cached) {
        setTodayRunChecked(false);
      }
    } else if (user) {
      setTodayRunChecked(false);
    }
    fetchTodayJourney(clean, lang);
  }

  async function handleSignOut() {
    clearCachedUserRuns();
    saveAuthSessionHint(false);
    setTodayRun(null);
    await signOutUser();
  }

  // If HTML bootstrap wasn't injected (e.g. Vite dev server) OR user is in EN mode, fetch today's journey immediately
  useEffect(() => {
    if (!INITIAL_BOOTSTRAP?.classicJourney || lang === 'en') {
      fetchTodayJourney(gameMode, lang);
    }
  }, []);

  // Once auth resolves, hydrate user-specific run/appeals/garage/nudges progressively without blocking Hero
  useEffect(() => {
    if (!authReady) return;
    if (user || !INITIAL_BOOTSTRAP?.classicJourney || lang === 'en') {
      fetchTodayJourney(gameMode, lang);
    } else {
      setTodayRunChecked(true);
    }
    fetchSecondaryData();
  }, [authReady, user?.uid]);

  // Load Archive list lazily only when opening Archive or Live tabs
  useEffect(() => {
    if (!authReady) return;
    if (tab === 'archive' || tab === 'live') {
      fetchArchiveList();
    }
  }, [tab, authReady, user?.uid]);

  // Silently auto-heal or refresh FCM push subscriptions for browsers that already granted permission
  // (e.g. users who clicked "Ativar" before VAPID key was set, or guests who later signed in)
  useEffect(() => {
    if (!authReady || !appConfig?.fcmVapidKey) return undefined;
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return undefined;
    if (Notification.permission !== 'granted') return undefined;

    const timer = setTimeout(() => {
      const runSync = () => {
        import('./utils/reminders.js')
          .then(({ syncExistingPushSubscription }) =>
            syncExistingPushSubscription({
              vapidKey: appConfig.fcmVapidKey,
              userUid: user?.uid || '',
            })
          )
          .catch(() => {});
      };
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(runSync, { timeout: 5000 });
      } else {
        runSync();
      }
    }, 2800);

    return () => clearTimeout(timer);
  }, [authReady, appConfig?.fcmVapidKey, user?.uid]);

  async function handleSignIn() {
    setAuthPopupError('');
    try {
      const u = await signInWithGoogle();
      return u;
    } catch (err) {
      const code = err?.code || '';
      if (
        isEmbeddedPreview() ||
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setAuthPopupError(
          'O início de sessão com Google requer uma janela de navegador dedicada (não bloqueada por pop-ups).'
        );
      } else {
        setAuthPopupError(err?.message || 'Não foi possível iniciar sessão.');
      }
      return null;
    }
  }

  async function handleSaveSettings(partial) {
    const next = { ...profile, ...partial };
    setProfile(next);

    if (user) {
      try {
        const [{ doc, setDoc }, fsDb] = await Promise.all([
          import('firebase/firestore'),
          getFirestoreDb(),
        ]);
        const profileRef = doc(fsDb, 'userProfiles', user.uid);
        await setDoc(
          profileRef,
          {
            ownerId: user.uid,
            nickname: next.nickname || user.displayName || 'Viajante',
            district: next.district || '',
            textSize: next.textSize || 'standard',
            timerEnabled: next.timerEnabled ?? true,
            soundEnabled: next.soundEnabled ?? true,
            lang: next.lang || lang || 'pt',
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `userProfiles/${user.uid}`);
      }
    }
  }

  async function handleOpenArchivePlay(journeyId) {
    try {
      const url = lang === 'en' ? `/api/journeys/${journeyId}/play?lang=en` : `/api/journeys/${journeyId}/play`;
      const data = await apiFetch(url);
      setActiveArchiveJourney(data.journey);
      setActiveArchiveRun(data.existingRun || null);
      navigateTab('today');
    } catch (err) {
      alert(err.message);
    }
  }

  async function dismissApprovedAppeals() {
    const ids = approvedAppeals.map((a) => a.id);
    setApprovedAppeals([]);
    if (ids.length > 0 && user) {
      await apiFetch('/api/appeals/ack', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }).catch(() => {});
    }
  }

  async function dismissNudges() {
    setNudges([]);
    await apiFetch('/api/nudges/seen', {
      method: 'POST',
      body: JSON.stringify({
        guestId: user ? undefined : getPersistentGuestId(),
      }),
    }).catch(() => {});
  }

  const showingArchiveGame = tab === 'today' && Boolean(activeArchiveJourney);

  return (
    <LanguageProvider lang={lang} setLang={handleChangeLang}>
    <div>
      <div className="azulejo-strip" />
      <NewYearFireworksSalute todayLisbonStr={todayJourney?.dateStr} />

      <header className="topbar">
        <div className="topbar-inner">
          <button
            className="brand"
            onClick={() => {
              setActiveArchiveJourney(null);
              navigateTab('today');
            }}
          >
            <VoltinhaLogoMark size={44} />
            <span>
              <span className="brand-title">Voltinha</span>
            </span>
          </button>

          <nav className="nav-tabs" aria-label={t('nav.mainNavAria')}>
            {(() => {
              const inact = visualTheme === 'dark' ? 'inactive_dark' : 'inactive_light';
              const navSrc = (key, active) =>
                `/images/sprites/nav_${key}_${active ? 'active' : inact}.png`;
              return (
                <>
                  <button
                    className={`nav-btn ${tab === 'today' ? 'active' : ''}`}
                    onClick={() => {
                      setActiveArchiveJourney(null);
                      navigateTab('today');
                    }}
                  >
                    <img
                      src={navSrc('hoje', tab === 'today')}
                      alt=""
                      width={22}
                      height={22}
                      className="pt-pixel-sprite nav-desktop-sprite"
                      aria-hidden="true"
                    />
                    {t('nav.today')}
                  </button>
                  <button
                    className={`nav-btn nav-btn-bomba ${tab === 'family' ? 'active' : ''}`}
                    onClick={() => navigateTab('family')}
                  >
                    <img
                      src={navSrc('bomba', tab === 'family')}
                      alt=""
                      width={22}
                      height={22}
                      className="pt-pixel-sprite nav-desktop-sprite"
                      aria-hidden="true"
                    />
                    {t('nav.bomb')}
                  </button>
                  <button
                    className={`nav-btn ${tab === 'leagues' ? 'active' : ''}`}
                    onClick={() => navigateTab('leagues')}
                  >
                    <img
                      src={navSrc('ranking', tab === 'leagues')}
                      alt=""
                      width={22}
                      height={22}
                      className="pt-pixel-sprite nav-desktop-sprite"
                      aria-hidden="true"
                    />
                    {t('nav.ranking')}
                  </button>
                  <button
                    className={`nav-btn ${tab === 'my_leagues' ? 'active' : ''}`}
                    onClick={() => navigateTab('my_leagues')}
                  >
                    <img
                      src={navSrc('amigos', tab === 'my_leagues')}
                      alt=""
                      width={22}
                      height={22}
                      className="pt-pixel-sprite nav-desktop-sprite"
                      aria-hidden="true"
                    />
                    {t('nav.leagues')}
                  </button>
                  <button
                    className={`nav-btn ${tab === 'more' || tab === 'archive' || menuOpen ? 'active' : ''}`}
                    onClick={() => setMenuOpen(true)}
                  >
                    <img
                      src={navSrc('menu', tab === 'more' || tab === 'archive' || menuOpen)}
                      alt=""
                      width={22}
                      height={22}
                      className="pt-pixel-sprite nav-desktop-sprite"
                      aria-hidden="true"
                    />
                    {t('nav.menu')}
                  </button>
                </>
              );
            })()}
          </nav>

          <div className="nav-actions">
            {user && (profile?.streak || 0) > 0 && (
              <span
                className="streak-chip streak-chip-discrete"
                title={`Melhor série: ${profile?.bestStreak || profile.streak} dias · Folgas guardadas: ${profile?.restDaysBanked || 0}/2`}
              >
                <img
                  src="/images/sprites/ico_streak.png"
                  alt=""
                  width={20}
                  height={20}
                  className="pt-pixel-sprite header-micro-sprite"
                  aria-hidden="true"
                />
                <span>{profile.streak}</span>
              </span>
            )}
            {user ? (
              <button
                className="header-user-btn header-user-discrete"
                onClick={() => navigateTab('more')}
                title={`A tua conta · ${user.email || ''}`}
              >
                <span className="header-user-avatar-chip" aria-hidden="true">
                  <GarageVehicleSvg
                    id={garage.avatarId}
                    width={26}
                    height={26}
                    className="header-user-vehicle-img"
                  />
                </span>
                <span className="header-user-name">
                  {(profile?.nickname || user.displayName || 'Conta').split(' ')[0]}
                </span>
              </button>
            ) : (
              <button id="header-signin-btn" className="btn btn-primary btn-sm" onClick={handleSignIn}>
                <span className="signin-desktop-label">Entrar com Google</span>
                <span className="signin-mobile-label">Entrar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className={`container ${tab === 'leagues' || tab === 'my_leagues' || tab === 'live' ? 'container-wide' : ''}`}>
        {authPopupError && (
          <div className="banner banner-gold" style={{ marginBottom: '1rem' }} role="alert">
            <span>{authPopupError}</span>
            <a
              className="btn btn-primary btn-sm"
              href={getStandaloneBrowserUrl()}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={14} />
              Open in Browser to Sign In
            </a>
          </div>
        )}

        {approvedAppeals.length > 0 && (
          <div className="banner banner-gold" style={{ marginBottom: '1rem' }}>
            <div>
              <strong>Boas notícias!</strong> A tua resposta{' '}
              {approvedAppeals.map((a) => `"${a.submittedText}" (+${a.awardedKm} km)`).join(', ')} foi
              adicionada à lista e os teus quilómetros foram atualizados!
            </div>
            <button className="btn btn-secondary btn-sm" onClick={dismissApprovedAppeals}>
              Fantástico!
            </button>
          </div>
        )}

        {nudges.length > 0 && (
          <div className="banner banner-gold nudge-inbox-banner" style={{ marginBottom: '1rem' }} role="status">
            <div className="nudge-inbox-content">
              <strong>
                {nudges.length === 1 ? 'Recebeste uma reação no ranking!' : `Recebeste ${nudges.length} reações no ranking!`}
              </strong>
              <div className="nudge-inbox-list">
                {nudges.slice(0, 5).map((n) => (
                  <span key={n.id} className="nudge-inbox-chip">
                    {n.emoji} <strong>{n.fromName}</strong>: “{n.label}”
                  </span>
                ))}
                {nudges.length > 5 && (
                  <span className="nudge-inbox-chip">+{nudges.length - 5} mais</span>
                )}
              </div>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={dismissNudges}>
              OK
            </button>
          </div>
        )}

        {guestSyncNotice && (
          <div className="banner banner-gold" style={{ marginBottom: '1rem' }}>
            <span>🎉 {guestSyncNotice}</span>
            <button className="btn btn-secondary btn-sm" onClick={() => setGuestSyncNotice('')}>
              Ótimo!
            </button>
          </div>
        )}

        {challengeNotice && (
          <div className="banner banner-blue" style={{ marginBottom: '1rem' }}>
            <span>{challengeNotice}</span>
            <button className="btn btn-secondary btn-sm" onClick={dismissChallenge}>
              Fechar
            </button>
          </div>
        )}

        {tab === 'today' && (
          <PlayView
            journey={localizeJourney(showingArchiveGame ? activeArchiveJourney : todayJourney, lang)}
            existingRun={showingArchiveGame ? activeArchiveRun : todayRun}
            checkingExistingRun={
              !showingArchiveGame &&
              !todayRun &&
              ((INITIAL_AUTH_HINT && !authReady) || (Boolean(user) && !todayRunChecked))
            }
            isArchivePlay={showingArchiveGame}
            msUntilMidnight={showingArchiveGame ? null : msUntilMidnight}
            user={user}
            profile={profile}
            appConfig={appConfig}
            visualTheme={visualTheme}
            avatarId={garage.avatarId}
            gameMode={gameMode}
            onChangeGameMode={handleChangeGameMode}
            activeChallenge={activeChallenge}
            onDismissChallenge={dismissChallenge}
            banterChallenge={banterChallenge}
            onDismissBanter={() => setBanterChallenge(null)}
            onPlayPraias={() => handleOpenArchivePlay('praias-01')}
            onPlayNatal={() => handleOpenArchivePlay('natal-01')}
            onOpenBomb={() => navigateTab('family')}
            onOpenRanking={() => navigateTab('leagues')}
            onOpenArchive={() => navigateTab('archive')}
            onOpenGarage={() => setGarageModalOpen(true)}
            onOpenMenu={() => setMenuOpen(true)}
            onRequireSignIn={handleSignIn}
            onGameplayActiveChange={setIsPlayingDaily}
            onRunSaved={(run, updatedProfile, wasArchive) => {
              if (updatedProfile) setProfile((p) => ({ ...p, ...updatedProfile }));
              if (wasArchive) {
                setActiveArchiveRun(run);
              } else {
                if (run && !run.isGuestLocalRun && todayJourney?.id) {
                  saveCachedUserRun(todayJourney.id, run, user?.uid || '');
                }
                setTodayRun(run);
              }
              if (!run?.isGuestLocalRun) {
                fetchGameData();
              }
            }}
            onBackToToday={() => setActiveArchiveJourney(null)}
          />
        )}

        {tab !== 'today' && (
          <Suspense fallback={<TabLoadingFallback />}>
            {tab === 'family' && (
              <BombPartyView initialCode={initialBombCode} profile={profile} />
            )}

            {tab === 'archive' && (
              <ArchiveView
                journeys={archiveList}
                user={user}
                appConfig={appConfig}
                onRequireSignIn={handleSignIn}
                onPlayArchive={handleOpenArchivePlay}
              />
            )}

            {(tab === 'leagues' || tab === 'my_leagues') && (
              <LeaguesView
                user={user}
                profile={profile}
                garage={garage}
                onGarageUpdate={setGarage}
                gameMode={gameMode}
                initialInviteCode={initialLeagueCode}
                forcedSubtab={tab === 'my_leagues' ? 'mine' : 'players'}
                onRequireSignIn={handleSignIn}
                onProfileRefresh={fetchGameData}
                onPlaySpecialJourney={handleOpenArchivePlay}
              />
            )}

            {tab === 'live' && (
              <LiveRoomView
                user={user}
                journeys={archiveList}
                onRequireSignIn={handleSignIn}
              />
            )}

            {tab === 'more' && (
              <MoreView
                user={user}
                profile={{ ...profile, journeysCompleted: profile?.journeysCompleted || myRunsCount }}
                isAdmin={isAdmin}
                appConfig={appConfig}
                visualTheme={visualTheme}
                onChangeVisualTheme={setVisualTheme}
                onConfigSaved={(nextCfg) => setAppConfig((prev) => ({ ...prev, ...nextCfg }))}
                onJourneyScheduled={fetchGameData}
                onRequireSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onSaveSettings={handleSaveSettings}
              />
            )}
            {(tab === 'privacy' || tab === 'terms' || tab === 'contact') && (
              <LegalPages
                page={tab}
                onBack={() => navigateTab('today')}
                onOpenSuggest={() => navigateTab('more')}
              />
            )}
          </Suspense>
        )}

        {tab !== 'family' && (
        <footer className="site-footer" aria-label="Informações legais">
          <div className="site-footer-links">
            <a
              href="/privacidade"
              onClick={(e) => {
                e.preventDefault();
                navigateTab('privacy');
              }}
            >
              Privacidade & Cookies
            </a>
            <span>·</span>
            <a
              href="/termos"
              onClick={(e) => {
                e.preventDefault();
                navigateTab('terms');
              }}
            >
              Termos de Utilização
            </a>
            <span>·</span>
            <a
              href="/contacto"
              onClick={(e) => {
                e.preventDefault();
                navigateTab('contact');
              }}
            >
              Contacto
            </a>
            <span>·</span>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigateTab('more');
              }}
            >
              Como jogar
            </a>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
            © {new Date().getFullYear()} Voltinha · voltinha.pt · Feito em Portugal
          </div>
        </footer>
        )}
        {tab !== 'family' && !(tab === 'today' && isPlayingDaily) && (
          <BombFabOverlay
            onLaunch={() => navigateTab('family')}
            soundEnabled={profile?.soundEnabled !== false}
          />
        )}
      </main>

      <nav className="mobile-nav" aria-label={t('nav.mobileNavAria')}>
        {(() => {
          const inact = visualTheme === 'dark' ? 'inactive_dark' : 'inactive_light';
          const navSrc = (key, active) =>
            `/images/sprites/nav_${key}_${active ? 'active' : inact}.png`;
          return (
            <>
              <button
                className={`mobile-nav-btn ${tab === 'today' ? 'active' : ''}`}
                onClick={() => {
                  setActiveArchiveJourney(null);
                  navigateTab('today');
                }}
              >
                <img
                  src={navSrc('hoje', tab === 'today')}
                  alt=""
                  width={32}
                  height={32}
                  className="pt-pixel-sprite pt-nav-sprite"
                  aria-hidden="true"
                />
                {t('nav.today')}
              </button>
              <button
                className={`mobile-nav-btn mobile-nav-bomb ${tab === 'family' ? 'active' : ''}`}
                onClick={() => navigateTab('family')}
              >
                <span className="mobile-nav-icon-wrap">
                  <img
                    src={navSrc('bomba', tab === 'family')}
                    alt=""
                    width={32}
                    height={32}
                    className="pt-pixel-sprite pt-nav-sprite"
                    aria-hidden="true"
                  />
                  <span className="mobile-nav-novo">{lang === 'en' ? 'New' : 'Novo'}</span>
                </span>
                {t('nav.bomb')}
              </button>
              <button
                className={`mobile-nav-btn ${tab === 'leagues' ? 'active' : ''}`}
                onClick={() => navigateTab('leagues')}
              >
                <img
                  src={navSrc('ranking', tab === 'leagues')}
                  alt=""
                  width={32}
                  height={32}
                  className="pt-pixel-sprite pt-nav-sprite"
                  aria-hidden="true"
                />
                {t('nav.ranking')}
              </button>
              <button
                className={`mobile-nav-btn ${tab === 'my_leagues' ? 'active' : ''}`}
                onClick={() => navigateTab('my_leagues')}
              >
                <img
                  src={navSrc('amigos', tab === 'my_leagues')}
                  alt=""
                  width={32}
                  height={32}
                  className="pt-pixel-sprite pt-nav-sprite"
                  aria-hidden="true"
                />
                {t('nav.leagues')}
              </button>
              <button
                className={`mobile-nav-btn ${tab === 'more' || tab === 'archive' || menuOpen ? 'active' : ''}`}
                onClick={() => setMenuOpen(true)}
              >
                <img
                  src={navSrc('menu', tab === 'more' || tab === 'archive' || menuOpen)}
                  alt=""
                  width={32}
                  height={32}
                  className="pt-pixel-sprite pt-nav-sprite"
                  aria-hidden="true"
                />
                {t('nav.menu')}
              </button>
            </>
          );
        })()}
      </nav>

      {/* Voltinha Road-Trip Slide-Over Menu Drawer */}
      {menuOpen && (
        <div
          className="voltinha-menu-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Voltinha"
          onClick={() => setMenuOpen(false)}
        >
          <div className="voltinha-menu-drawer" onClick={(e) => e.stopPropagation()}>
            {/* 1. Simple Drawer Header */}
            <div className="vmenu-head">
              <span className="vmenu-head-title">{t('nav.menu')}</span>
              <button
                type="button"
                className="duel-dismiss-btn"
                onClick={() => setMenuOpen(false)}
                aria-label={t('nav.closeMenu')}
              >
                <X size={18} />
              </button>
            </div>

            {/* 2. Voltinha Road-Trip Pass (Vehicle + Account + Garage) */}
            <div className="vmenu-pass-card">
              <div className="vmenu-pass-top">
                <div className="vmenu-pass-veh">
                  <GarageVehicleSvg id={garage.avatarId} width={38} height={38} />
                </div>
                <div className="vmenu-pass-meta">
                  <span className="vmenu-pass-name">
                    {user
                      ? (profile?.nickname || user.displayName || t('nav.traveler')).split(' ')[0]
                      : t('nav.traveler')}
                  </span>
                  <span className="vmenu-pass-sub">
                    {t(
                      (garage.unlockedAvatars || []).length === 1
                        ? 'nav.vehiclesInGarage_one'
                        : 'nav.vehiclesInGarage_other',
                      { n: (garage.unlockedAvatars || []).length }
                    )}
                  </span>
                </div>
              </div>
              <div className="vmenu-pass-actions">
                <button
                  type="button"
                  className="vmenu-pass-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    setGarageModalOpen(true);
                  }}
                >
                  {t('nav.openGarage')}
                </button>
                {user ? (
                  <button
                    type="button"
                    className="vmenu-pass-btn"
                    onClick={() => {
                      setMenuOpen(false);
                      navigateTab('more');
                    }}
                  >
                    {t('nav.profile')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="vmenu-pass-btn is-primary"
                    onClick={() => {
                      setMenuOpen(false);
                      handleSignIn();
                    }}
                  >
                    <LogIn size={14} aria-hidden="true" />
                    <span>{t('nav.signIn')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* 3. 2x3 Pixel-Art Destinations Grid */}
            <div className="stack-xs">
              <div className="menu-section-label">{t('nav.whereTo')}</div>
              <div className="vmenu-dest-grid">
                <button
                  type="button"
                  className={`vmenu-dest-tile ${tab === 'today' && !activeArchiveJourney ? 'is-active' : ''}`}
                  onClick={() => {
                    setMenuOpen(false);
                    setActiveArchiveJourney(null);
                    navigateTab('today');
                  }}
                >
                  <img
                    src="/images/sprites/nav_hoje_active.png"
                    alt=""
                    width={24}
                    height={24}
                    className="pt-pixel-sprite"
                    aria-hidden="true"
                  />
                  <span>{t('nav.today')}</span>
                </button>

                <button
                  type="button"
                  className={`vmenu-dest-tile ${tab === 'archive' ? 'is-active' : ''}`}
                  onClick={() => {
                    setMenuOpen(false);
                    navigateTab('archive');
                  }}
                >
                  <img
                    src="/images/sprites/nav_arquivo_active.png"
                    alt=""
                    width={24}
                    height={24}
                    className="pt-pixel-sprite"
                    aria-hidden="true"
                  />
                  <span>{t('nav.archive')}</span>
                </button>

                <button
                  type="button"
                  className={`vmenu-dest-tile ${tab === 'family' ? 'is-active' : ''}`}
                  onClick={() => {
                    setMenuOpen(false);
                    navigateTab('family');
                  }}
                >
                  <img
                    src="/images/sprites/nav_bomba_active.png"
                    alt=""
                    width={24}
                    height={24}
                    className="pt-pixel-sprite"
                    aria-hidden="true"
                  />
                  <span>{t('nav.bomb')}</span>
                </button>

                <button
                  type="button"
                  className={`vmenu-dest-tile ${tab === 'my_leagues' ? 'is-active' : ''}`}
                  onClick={() => {
                    setMenuOpen(false);
                    navigateTab('my_leagues');
                  }}
                >
                  <img
                    src="/images/sprites/nav_amigos_active.png"
                    alt=""
                    width={24}
                    height={24}
                    className="pt-pixel-sprite"
                    aria-hidden="true"
                  />
                  <span>{t('nav.leagues')}</span>
                </button>

                <button
                  type="button"
                  className={`vmenu-dest-tile ${tab === 'leagues' ? 'is-active' : ''}`}
                  onClick={() => {
                    setMenuOpen(false);
                    navigateTab('leagues');
                  }}
                >
                  <img
                    src="/images/sprites/nav_ranking_active.png"
                    alt=""
                    width={24}
                    height={24}
                    className="pt-pixel-sprite"
                    aria-hidden="true"
                  />
                  <span>{t('nav.ranking')}</span>
                </button>

                <button
                  type="button"
                  className="vmenu-dest-tile"
                  onClick={() => {
                    setMenuOpen(false);
                    handleOpenArchivePlay('natal-01');
                  }}
                >
                  <img
                    src="/images/sprites/trp_xmas_pioneer.png"
                    alt=""
                    width={24}
                    height={24}
                    className="pt-pixel-sprite"
                    aria-hidden="true"
                  />
                  <span>{t('nav.specials')}</span>
                </button>
              </div>
            </div>

            {/* 4. Inline Travel Preferences Switches */}
            <div className="stack-xs">
              <div className="menu-section-label">{t('nav.prefs')}</div>
              <div className="vmenu-prefs-box" role="group" aria-label={t('nav.prefs')}>
                <button
                  type="button"
                  className="vmenu-pref-row"
                  aria-pressed={lang === 'en'}
                  onClick={() => handleChangeLang(lang === 'en' ? 'pt' : 'en')}
                >
                  <span className="vmenu-pref-left">
                    <Globe size={16} />
                    <span>{t('nav.language')}</span>
                  </span>
                  <span className={`vmenu-pref-state ${lang === 'en' ? 'is-on' : ''}`}>
                    {lang === 'en' ? 'English' : 'Português'}
                  </span>
                </button>

                <button
                  type="button"
                  className="vmenu-pref-row"
                  aria-pressed={profile?.soundEnabled !== false}
                  onClick={() => {
                    const nextSound = !(profile?.soundEnabled !== false);
                    try {
                      localStorage.setItem('voltinha_sound_muted_v1', nextSound ? '0' : '1');
                    } catch {}
                    handleSaveSettings({ soundEnabled: nextSound });
                  }}
                >
                  <span className="vmenu-pref-left">
                    {profile?.soundEnabled !== false ? <Volume2 size={16} /> : <VolumeX size={16} />}
                    <span>{t('nav.sound')}</span>
                  </span>
                  <span className={`vmenu-pref-state ${profile?.soundEnabled !== false ? 'is-on' : ''}`}>
                    {profile?.soundEnabled !== false ? t('nav.soundOn') : t('nav.soundOff')}
                  </span>
                </button>

                <button
                  type="button"
                  className="vmenu-pref-row"
                  aria-pressed={visualTheme === 'dark'}
                  onClick={() => setVisualTheme(visualTheme === 'dark' ? 'board' : 'dark')}
                >
                  <span className="vmenu-pref-left">
                    {visualTheme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
                    <span>{t('nav.theme')}</span>
                  </span>
                  <span className={`vmenu-pref-state ${visualTheme === 'dark' ? 'is-on' : ''}`}>
                    {visualTheme === 'dark' ? t('nav.themeDark') : t('nav.themeLight')}
                  </span>
                </button>

                <button
                  type="button"
                  className="vmenu-pref-row"
                  aria-pressed={profile?.timerEnabled ?? true}
                  onClick={() => handleSaveSettings({ timerEnabled: !(profile?.timerEnabled ?? true) })}
                >
                  <span className="vmenu-pref-left">
                    <Timer size={16} />
                    <span>{t('nav.timer')}</span>
                  </span>
                  <span className={`vmenu-pref-state ${(profile?.timerEnabled ?? true) ? 'is-on' : ''}`}>
                    {(profile?.timerEnabled ?? true)
                      ? `${gameMode === 'sub15' ? '45s' : '30s'}`
                      : t('nav.timerOff')}
                  </span>
                </button>
              </div>
            </div>

            {/* 5. Compact Utility Pills + Subtle Legal Line */}
            <div className="vmenu-footer">
              <div className="vmenu-help-pills">
                <button
                  type="button"
                  className="vmenu-help-pill"
                  onClick={() => {
                    setMenuOpen(false);
                    navigateTab('more');
                  }}
                >
                  {t('nav.howToPlay')}
                </button>
                <button
                  type="button"
                  className="vmenu-help-pill"
                  onClick={() => {
                    setMenuOpen(false);
                    navigateTab('more');
                  }}
                >
                  {t('nav.suggest')}
                </button>
                <button
                  type="button"
                  className="vmenu-help-pill"
                  onClick={() => {
                    setMenuOpen(false);
                    navigateTab('more');
                  }}
                >
                  {isAdmin ? t('nav.curator') : t('nav.settings')}
                </button>
              </div>

              <div className="vmenu-legal-row">
                <button
                  type="button"
                  className="vmenu-legal-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    navigateTab('privacy');
                  }}
                >
                  {t('nav.privacy')}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className="vmenu-legal-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    navigateTab('terms');
                  }}
                >
                  {t('nav.terms')}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className="vmenu-legal-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    navigateTab('contact');
                  }}
                >
                  {t('nav.contact')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* First-visit Language Chooser Modal (for non-PT IPs or EN browsers) */}
      {showLangPrompt && (
        <div
          className="vlang-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Language / Idioma"
        >
          <div className="vlang-modal">
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <VoltinhaLogoMark size={40} />
            </div>
            <h2 className="vlang-title">{t('langModal.title')}</h2>
            <p className="vlang-sub">
              {t('langModal.sub')}
              <br />
              <span style={{ opacity: 0.8 }}>{t('langModal.subEn')}</span>
            </p>
            <div className="vlang-options">
              <button
                type="button"
                className="vlang-btn"
                onClick={() => handleChangeLang('pt')}
              >
                <span>
                  <span className="vlang-btn-title">{t('langModal.pt')}</span>
                  <span className="vlang-btn-sub">{t('langModal.ptHint')}</span>
                </span>
                <span className="vlang-code">PT</span>
              </button>
              <button
                type="button"
                className="vlang-btn"
                onClick={() => handleChangeLang('en')}
              >
                <span>
                  <span className="vlang-btn-title">{t('langModal.en')}</span>
                  <span className="vlang-btn-sub">{t('langModal.enHint')}</span>
                </span>
                <span className="vlang-code">EN</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {garageModalOpen && (
        <Suspense fallback={null}>
          <GarageModal
            open
            user={user}
            garage={garage}
            onGarageUpdate={setGarage}
            onClose={() => setGarageModalOpen(false)}
          />
        </Suspense>
      )}
    </div>
    </LanguageProvider>
  );
}
