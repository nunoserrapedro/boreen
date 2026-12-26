import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import {
  Archive,
  BookOpen,
  Compass,
  ExternalLink,
  Menu,
  Moon,
  Radio,
  Sparkles,
  Sun,
  Trophy,
  User,
  X,
  Zap,
} from 'lucide-react';
import {
  OperationType,
  apiFetch,
  auth,
  db,
  getStandaloneBrowserUrl,
  handleFirestoreError,
  isEmbeddedPreview,
  signInWithGoogle,
  signOutUser,
} from './firebase.js';
import PlayView from './components/PlayView.jsx';
import LeaguesView from './components/LeaguesView.jsx';
import LiveRoomView from './components/LiveRoomView.jsx';
import BombPartyView from './components/BombPartyView.jsx';
import BombFabOverlay from './components/BombFabOverlay.jsx';
import GarageModal from './components/GarageModal.jsx';
import { ArchiveView, MoreView } from './components/ArchiveAndGuideView.jsx';
import LegalPages from './components/LegalPages.jsx';
import { ANIMALS } from './data/animals.js';
import { FaunaIcon, MinimalistBombIcon, VoltinhaLogoMark } from './components/VoltinhaArt.jsx';
import {
  VISUAL_THEMES,
  clearSyncedGuestRuns,
  getPersistentGuestId,
  loadGameMode,
  loadGuestRuns,
  loadVisualTheme,
  saveGameMode,
  saveVisualTheme,
} from './utils/guestStorage.js';
import { initGA4, sendTelemetryPing, trackPageView } from './utils/analytics.js';
import { updateFaviconForTheme } from './utils/favicon.js';

export default function App() {
  const [tab, setTab] = useState('today'); // 'today' | 'archive' | 'leagues' | 'live' | 'more' | 'privacy' | 'terms' | 'contact'
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [visualTheme, setVisualTheme] = useState(loadVisualTheme);
  const [gameMode, setGameMode] = useState(loadGameMode); // 'classic' | 'sub15'
  const [guestSyncNotice, setGuestSyncNotice] = useState('');
  const [profile, setProfile] = useState({
    textSize: 'standard',
    timerEnabled: true,
    soundEnabled: true,
  });
  const [myRunsCount, setMyRunsCount] = useState(0);
  const [appConfig, setAppConfig] = useState({});

  // Journey state
  const [todayJourney, setTodayJourney] = useState(null);
  const [todayRun, setTodayRun] = useState(null);
  const [msUntilMidnight, setMsUntilMidnight] = useState(null);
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

  useEffect(() => {
    const active = visualTheme || 'board';
    document.documentElement.setAttribute('data-theme', active);
    saveVisualTheme(active);
    updateFaviconForTheme(active);
  }, [visualTheme]);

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
      setTab('leagues');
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

    const unsubAuth = onAuthStateChanged(auth, (u) => {
      unsubProfile?.();
      unsubRuns?.();
      unsubProfile = null;
      unsubRuns = null;

      setUser(u);
      setAuthReady(true);

      if (u) {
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

        const profileRef = doc(db, 'userProfiles', u.uid);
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

        const runsQ = query(collection(db, 'journeyRuns'), where('ownerId', '==', u.uid));
        unsubRuns = onSnapshot(
          runsQ,
          (snap) => {
            setMyRunsCount(snap.size);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'journeyRuns')
        );
      } else {
        setIsAdmin(false);
        setTodayRun(null);
        setApprovedAppeals([]);
        setMyRunsCount(0);
      }
    });

    return () => {
      unsubAuth();
      unsubProfile?.();
      unsubRuns?.();
    };
  }, []);

  async function fetchGameData(modeOverride) {
    try {
      const activeMode = modeOverride || gameMode || 'classic';
      const guestId = getPersistentGuestId();
      const inboxUrl = user
        ? '/api/nudges/inbox'
        : `/api/nudges/inbox?guestId=${encodeURIComponent(guestId)}`;
      const garageUrl = user
        ? '/api/garage/me'
        : `/api/garage/me?guestId=${encodeURIComponent(guestId)}`;
      const todayUrl = activeMode === 'sub15' ? '/api/journeys/today?mode=sub15' : '/api/journeys/today';
      const [todayRes, listRes, cfgRes, nudgeRes, garageRes] = await Promise.all([
        apiFetch(todayUrl),
        apiFetch('/api/journeys'),
        apiFetch('/api/config').catch(() => ({})),
        apiFetch(inboxUrl).catch(() => ({ nudges: [] })),
        apiFetch(garageUrl).catch(() => null),
      ]);
      setTodayJourney(todayRes.journey);
      setTodayRun(todayRes.existingRun || null);
      setMsUntilMidnight(todayRes.msUntilLisbonMidnight ?? null);
      setIsAdmin(Boolean(todayRes.isAdmin));
      setApprovedAppeals(todayRes.newlyApprovedAppeals || []);
      setNudges(Array.isArray(nudgeRes?.nudges) ? nudgeRes.nudges : []);
      if (garageRes && garageRes.avatarId) {
        setGarage(garageRes);
      }
      setArchiveList(listRes.journeys || []);
      setAppConfig(cfgRes || {});
    } catch (err) {
      console.error('Failed loading Terriola journeys:', err);
    }
  }

  function handleChangeGameMode(nextMode) {
    const clean = nextMode === 'sub15' ? 'sub15' : 'classic';
    setGameMode(clean);
    saveGameMode(clean);
    setActiveArchiveJourney(null);
    setActiveArchiveRun(null);
    fetchGameData(clean);
  }

  useEffect(() => {
    if (!authReady) return;
    fetchGameData(gameMode);
  }, [authReady, user?.uid]);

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
      const profileRef = doc(db, 'userProfiles', user.uid);
      try {
        await setDoc(
          profileRef,
          {
            ownerId: user.uid,
            nickname: next.nickname || user.displayName || 'Viajante',
            district: next.district || '',
            textSize: next.textSize || 'standard',
            timerEnabled: next.timerEnabled ?? true,
            soundEnabled: next.soundEnabled ?? true,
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
      const data = await apiFetch(`/api/journeys/${journeyId}/play`);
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
    <div>
      <div className="azulejo-strip" />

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

          <nav className="nav-tabs" aria-label="Navegação principal">
            <button
              className={`nav-btn ${tab === 'today' ? 'active' : ''}`}
              onClick={() => {
                setActiveArchiveJourney(null);
                navigateTab('today');
              }}
            >
              <Compass size={16} />
              Hoje
            </button>
            <button
              className={`nav-btn ${tab === 'family' ? 'active' : ''}`}
              onClick={() => navigateTab('family')}
            >
              <MinimalistBombIcon size={17} />
              Bomba
              <span className="nav-novo-pill">Novo</span>
            </button>
            <button
              className={`nav-btn ${tab === 'leagues' ? 'active' : ''}`}
              onClick={() => navigateTab('leagues')}
            >
              <Trophy size={16} />
              Ranking
            </button>
            <button
              className={`nav-btn ${tab === 'archive' ? 'active' : ''}`}
              onClick={() => navigateTab('archive')}
            >
              <Archive size={16} />
              Arquivo
            </button>
            <button
              className={`nav-btn ${tab === 'live' ? 'active' : ''}`}
              onClick={() => navigateTab('live')}
            >
              <Radio size={16} />
              Ao Vivo
            </button>
            <button
              className={`nav-btn ${tab === 'more' ? 'active' : ''}`}
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={16} />
              Menu
            </button>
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
                title={user.email || ''}
              >
                <img
                  src="/images/sprites/ico_profile.png"
                  alt=""
                  width={20}
                  height={20}
                  className="pt-pixel-sprite header-micro-sprite"
                  aria-hidden="true"
                />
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

      <main className={`container ${tab === 'leagues' || tab === 'live' ? 'container-wide' : ''}`}>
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
            journey={showingArchiveGame ? activeArchiveJourney : todayJourney}
            existingRun={showingArchiveGame ? activeArchiveRun : todayRun}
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
            onPlayPraias={() => handleOpenArchivePlay('praias-01')}
            onPlayNatal={() => handleOpenArchivePlay('natal-01')}
            onOpenBomb={() => navigateTab('family')}
            onOpenRanking={() => navigateTab('leagues')}
            onOpenGarage={() => setGarageModalOpen(true)}
            onOpenMenu={() => setMenuOpen(true)}
            onRequireSignIn={handleSignIn}
            onGameplayActiveChange={setIsPlayingDaily}
            onRunSaved={(run, updatedProfile, wasArchive) => {
              if (updatedProfile) setProfile((p) => ({ ...p, ...updatedProfile }));
              if (wasArchive) {
                setActiveArchiveRun(run);
              } else {
                setTodayRun(run);
              }
              fetchGameData();
            }}
            onBackToToday={() => setActiveArchiveJourney(null)}
          />
        )}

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

        {tab === 'leagues' && (
          <LeaguesView
            user={user}
            profile={profile}
            garage={garage}
            onGarageUpdate={setGarage}
            gameMode={gameMode}
            initialInviteCode={initialLeagueCode}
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
            onSignOut={signOutUser}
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

      <nav className="mobile-nav" aria-label="Navegação móvel">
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
                Hoje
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
                  <span className="mobile-nav-novo">Novo</span>
                </span>
                Bomba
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
                Ranking
              </button>
              <button
                className={`mobile-nav-btn ${tab === 'archive' ? 'active' : ''}`}
                onClick={() => navigateTab('archive')}
              >
                <img
                  src={navSrc('arquivo', tab === 'archive')}
                  alt=""
                  width={32}
                  height={32}
                  className="pt-pixel-sprite pt-nav-sprite"
                  aria-hidden="true"
                />
                Arquivo
              </button>
              <button
                className={`mobile-nav-btn ${tab === 'more' || menuOpen ? 'active' : ''}`}
                onClick={() => setMenuOpen(true)}
              >
                <img
                  src={navSrc('menu', tab === 'more' || menuOpen)}
                  alt=""
                  width={32}
                  height={32}
                  className="pt-pixel-sprite pt-nav-sprite"
                  aria-hidden="true"
                />
                Menu
              </button>
            </>
          );
        })()}
      </nav>

      {/* Krillion-style Apple-minimalist Slide-Over Menu (hides all secondary details cleanly) */}
      {menuOpen && (
        <div
          className="voltinha-menu-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Voltinha"
          onClick={() => setMenuOpen(false)}
        >
          <div className="voltinha-menu-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="row-between" style={{ paddingBottom: '0.65rem', borderBottom: '1px solid var(--border)' }}>
              <strong style={{ fontSize: '1.08rem', fontFamily: 'var(--font-display)' }}>Menu · Voltinha</strong>
              <button
                type="button"
                className="duel-dismiss-btn"
                onClick={() => setMenuOpen(false)}
                aria-label="Fechar menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className="stack-sm">
              <div className="menu-section-label">Como jogar</div>
              <div className="menu-howto-card">
                <p><strong>1.</strong> 7 perguntas diárias sobre Portugal ({gameMode === 'sub15' ? '45s' : '30s'} cada).</p>
                <p><strong>2.</strong> <strong>Evita o óbvio:</strong> respostas raras valem até <strong>100 km</strong> (Lince-ibérico)!</p>
                <p><strong>3.</strong> Soma até <strong>700 km</strong> e compara no Ranking.</p>
                <div className="menu-fauna-strip" aria-label="Escala dos 6 animais">
                  {ANIMALS.filter((a) => a.id !== 'espertinho').map((a) => (
                    <div key={a.id} className="menu-fauna-pill" title={`${a.name} · ${a.km} km`}>
                      <FaunaIcon id={a.id} size={24} />
                      <span>{a.km}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="stack-sm">
              <div className="menu-section-label">Modos e Especiais</div>
              <button
                type="button"
                className="menu-nav-row"
                onClick={() => {
                  setMenuOpen(false);
                  navigateTab('family');
                }}
              >
                <span>Bomba Voltinha (2–10 amigos)</span>
                <span className="menu-row-sub">Ao vivo</span>
              </button>
              <button
                type="button"
                className="menu-nav-row"
                onClick={() => {
                  setMenuOpen(false);
                  handleOpenArchivePlay('natal-01');
                }}
              >
                <span>Especial Natal</span>
                <span className="menu-row-sub">Jogar</span>
              </button>
              <button
                type="button"
                className="menu-nav-row"
                onClick={() => {
                  setMenuOpen(false);
                  handleOpenArchivePlay('praias-01');
                }}
              >
                <span>Especial Praias</span>
                <span className="menu-row-sub">Jogar</span>
              </button>
              <button
                type="button"
                className="menu-nav-row"
                onClick={() => {
                  setMenuOpen(false);
                  navigateTab('archive');
                }}
              >
                <span>Arquivo de Voltinhas</span>
                <span className="menu-row-sub">Ver todos</span>
              </button>
              <button
                type="button"
                className="menu-nav-row"
                onClick={() => {
                  setMenuOpen(false);
                  navigateTab('leagues');
                }}
              >
                <span>Ranking, Ligas e Garagem</span>
                <span className="menu-row-sub">Abrir</span>
              </button>
              <button
                type="button"
                className="menu-nav-row"
                onClick={() => {
                  setMenuOpen(false);
                  navigateTab('more');
                }}
              >
                <span>Guia completo e Definições</span>
                <span className="menu-row-sub">Abrir</span>
              </button>
            </div>

            <div className="stack-sm">
              <div className="menu-section-label">Aparência</div>
              <button
                type="button"
                className="menu-nav-row"
                onClick={() => setVisualTheme(visualTheme === 'dark' ? 'board' : 'dark')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                  {visualTheme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                  {visualTheme === 'dark' ? 'Mudar para Modo Claro' : 'Modo Entardecer (Escuro)'}
                </span>
                <span className="menu-row-sub">{visualTheme === 'dark' ? 'Entardecer' : 'Claro'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <GarageModal
        open={garageModalOpen}
        user={user}
        garage={garage}
        onGarageUpdate={setGarage}
        onClose={() => setGarageModalOpen(false)}
      />
    </div>
  );
}
