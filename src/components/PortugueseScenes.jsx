import React from 'react';
import { GarageVehicleSvg } from './VoltinhaArt.jsx';

/**
 * Richly illustrated, atmospheric animated Portuguese landscape scenes
 * inspired by Krillion's living game backdrop, crafted in Voltinha's
 * Apple Warm Paper (Light) & Midnight Obsidian (Dark) palette.
 *
 * 4 distinct above-the-fold scenes — one per main screen:
 *   1. PortugueseRoadScene    (Home / Jogar — Windmill, village, lighthouse & coastal road)
 *   2. BombRooftopScene       (Bomba Voltinha — Lisbon Alfama rooftops, glowing embers & ticking bomb)
 *   3. DouroRankingScene      (Ranking / Ligas — Douro terraced hills, shimmering river & Barco Rabelo)
 *   4. LighthouseArchiveScene (Arquivo / Mais — Atlantic cliffs, Costa Nova stripes & sweeping lighthouse)
 */
export function PortugueseRoadScene({
  km = 0,
  routeName = 'Voltinha por Portugal',
  stepLabel = '',
  variant = 'hero', // 'hero' | 'hero-tall' | 'play'
  avatarId = 'classic',
}) {
  const isPlay = variant === 'play';
  const isHeroTall = variant === 'hero-tall';
  const pct = isHeroTall ? 28 : Math.max(6, Math.min(92, (Number(km || 0) / 700) * 100));

  return (
    <div
      className={`pt-scene-card pt-scene-${variant}`}
      aria-label={`Paisagem portuguesa animada · ${routeName}`}
    >
      {/* Top minimalist HUD overlay (only shown during gameplay/summary, never cluttering the pure Hero) */}
      {isPlay && (
        <div className="pt-scene-hud">
          <span className="pt-scene-hud-left">{km} km</span>
          <span className="pt-scene-hud-right">{stepLabel || routeName}</span>
        </div>
      )}

      {/* Multi-layered illustrated SVG landscape */}
      <svg
        className="pt-scene-svg"
        viewBox="0 0 420 130"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ptSkyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--scene-sky-top)" />
            <stop offset="100%" stopColor="var(--scene-sky-bot)" />
          </linearGradient>
          <radialGradient id="ptSunGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--terracotta)" stopOpacity="0.44" />
            <stop offset="60%" stopColor="var(--ochre)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--ochre)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ptBeamGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFD21E" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#FFD21E" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Sky */}
        <rect x="0" y="0" width="420" height="130" fill="url(#ptSkyGrad)" />

        {/* Subtle twinkling stars (visible mainly in Dark Mode) */}
        <g className="pt-scene-stars">
          <circle cx="48" cy="20" r="1.1" fill="#F5F3EE" />
          <circle cx="118" cy="14" r="0.9" fill="#F5F3EE" />
          <circle cx="195" cy="24" r="1.2" fill="#F5F3EE" />
          <circle cx="268" cy="15" r="0.9" fill="#F5F3EE" />
          <circle cx="322" cy="28" r="1.1" fill="#F5F3EE" />
          <circle cx="385" cy="18" r="1" fill="#F5F3EE" />
        </g>

        {/* Warm Sun / Moon with soft pulsing halo */}
        <g className="pt-scene-sun">
          <circle cx="338" cy="36" r="40" fill="url(#ptSunGlow)" />
          <circle cx="338" cy="36" r="14" fill="var(--scene-sun)" opacity="0.92" />
        </g>

        {/* Soft atmospheric sun rays */}
        <g className="pt-scene-rays" opacity="0.15">
          <polygon points="338,36 244,130 295,130" fill="var(--scene-sun)" />
          <polygon points="338,36 325,130 374,130" fill="var(--scene-sun)" />
        </g>

        {/* Gently drifting layered clouds */}
        <g className="pt-clouds-slow">
          <path d="M36 34 h28 a6 6 0 0 0 0-12 h-4 a9 9 0 0 0-17-2 a6 6 0 0 0-7 14 z" fill="var(--scene-cloud)" opacity="0.72" />
          <path d="M210 28 h34 a5 5 0 0 0 0-10 h-6 a8 8 0 0 0-15-1 a5 5 0 0 0-13 11 z" fill="var(--scene-cloud)" opacity="0.55" />
        </g>
        <g className="pt-clouds-fast">
          <path d="M122 46 h22 a4 4 0 0 0 0-8 h-3 a6 6 0 0 0-12-1 a4 4 0 0 0-7 9 z" fill="var(--scene-cloud)" opacity="0.52" />
          <path d="M366 44 h24 a4 4 0 0 0 0-8 h-4 a6 6 0 0 0-12-1 a4 4 0 0 0-8 9 z" fill="var(--scene-cloud)" opacity="0.45" />
        </g>

        {/* Gliding coastal seagulls */}
        <g className="pt-scene-birds" stroke="var(--ink-soft)" strokeWidth="1.2" fill="none" strokeLinecap="round">
          <path d="M150 36 q4 -4 8 0 q4 -4 8 0" />
          <path d="M174 30 q3 -3 6 0 q3 -3 6 0" opacity="0.7" />
        </g>

        {/* Far rolling hills */}
        <path
          d="M0 90 Q58 58 128 80 T266 72 T372 80 L420 74 L420 130 L0 130 Z"
          fill="var(--scene-hill-far)"
        />

        {/* Traditional Portuguese Windmill (Moinho de Vento) on left hill */}
        <g transform="translate(64, 50)">
          <path d="M4 28 L7 10 L15 10 L18 28 Z" fill="var(--scene-house)" stroke="var(--scene-hill-near)" strokeWidth="0.8" />
          <path d="M6 10 Q11 4 16 10 Z" fill="var(--terracotta)" />
          <rect x="9.5" y="21" width="3" height="7" rx="1" fill="var(--scene-hill-near)" />
          <g className="pt-windmill-blades" transform="translate(11, 11)">
            <line x1="0" y1="-12" x2="0" y2="12" stroke="var(--ink-muted)" strokeWidth="1.2" />
            <line x1="-12" y1="0" x2="12" y2="0" stroke="var(--ink-muted)" strokeWidth="1.2" />
            <polygon points="0,-12 3.2,-9 0,-3" fill="var(--scene-cloud)" opacity="0.85" />
            <polygon points="0,12 -3.2,9 0,3" fill="var(--scene-cloud)" opacity="0.85" />
            <polygon points="12,0 9,3.2 3,0" fill="var(--scene-cloud)" opacity="0.85" />
            <polygon points="-12,0 -9,-3.2 -3,0" fill="var(--scene-cloud)" opacity="0.85" />
            <circle cx="0" cy="0" r="1.5" fill="var(--terracotta)" />
          </g>
        </g>

        {/* Whitewashed Portuguese village silhouettes (center) */}
        <g transform="translate(216, 62)" opacity="0.92">
          <rect x="0" y="10" width="14" height="12" fill="var(--scene-house)" />
          <polygon points="-1,10 7,5 15,10" fill="var(--terracotta)" />
          <rect x="16" y="7" width="12" height="15" fill="var(--scene-house)" />
          <polygon points="15,7 22,2 29,7" fill="var(--terracotta)" />
          <rect x="30" y="12" width="10" height="10" fill="var(--scene-house)" />
          <polygon points="29,12 35,8 41,12" fill="var(--terracotta)" />
          <ellipse cx="47" cy="14" rx="2.6" ry="8" fill="var(--scene-hill-near)" />
        </g>

        {/* Coastal Lighthouse (Farol) on far right cliff with sweeping beam */}
        <g transform="translate(362, 48)">
          <g className="pt-lighthouse-beam" transform="translate(8, 7)">
            <polygon points="0,0 -74,-12 -74,10" fill="url(#ptBeamGrad)" />
          </g>
          <path d="M4 32 L6 10 L10 10 L12 32 Z" fill="var(--scene-house)" />
          <rect x="5" y="15" width="6" height="4" fill="var(--terracotta)" />
          <rect x="4.5" y="23" width="7" height="4" fill="var(--terracotta)" />
          <rect x="5.5" y="6" width="5" height="4" fill="#FFD21E" opacity="0.95" />
          <polygon points="4.5,6 8,2 11.5,6" fill="var(--terracotta)" />
        </g>

        {/* Near hills */}
        <path
          d="M0 100 Q88 80 172 96 T336 90 T420 96 L420 130 L0 130 Z"
          fill="var(--scene-hill-near)"
        />

        {/* Coastal Road Strip */}
        <rect x="0" y="106" width="420" height="24" fill="var(--scene-road)" />
        <line
          className="horizon-road-dashes"
          x1="0"
          y1="118"
          x2="420"
          y2="118"
          stroke="var(--scene-road-dash)"
          strokeWidth="1.6"
          strokeDasharray="10 12"
        />

        {/* Distance ruler ticks (only during active gameplay/summary) */}
        {isPlay && (
          <g fill="var(--ink-soft)" fontSize="6.5" fontWeight="700" opacity="0.72">
            <text x="10" y="126">0 km</text>
            <text x="148" y="126">250 km</text>
            <text x="282" y="126">500 km</text>
            <text x="386" y="126">700</text>
          </g>
        )}
      </svg>

      {/* Terracotta progress trail (only during gameplay/summary) */}
      {isPlay && <div className="pt-scene-trail" style={{ width: `${pct}%` }} />}

      {/* Unified vector vehicle smoothly cruising on the road */}
      <div
        className={`pt-scene-van ${isHeroTall ? 'pt-scene-van-cruise' : ''}`}
        style={isHeroTall ? undefined : { left: `${pct}%` }}
        aria-hidden="true"
      >
        <GarageVehicleSvg id={avatarId || 'classic'} width={42} height={27} />
      </div>
    </div>
  );
}

/**
 * 2. Illustrated animated Lisbon Alfama rooftops + Bomb arena vignette (Bomba Voltinha)
 */
export function BombRooftopScene({ subtitle = '2–10 amigos · 3 vidas · 20s' }) {
  return (
    <div className="pt-bomb-scene" aria-hidden="true">
      <svg className="pt-scene-svg" viewBox="0 0 420 96" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="bombSkyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--scene-bomb-top)" />
            <stop offset="100%" stopColor="var(--scene-bomb-bot)" />
          </linearGradient>
          <radialGradient id="bombCoreGlow" cx="50%" cy="52%" r="45%">
            <stop offset="0%" stopColor="#E0633C" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#E0633C" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="420" height="96" fill="url(#bombSkyGrad)" />
        <ellipse cx="210" cy="52" rx="135" ry="44" fill="url(#bombCoreGlow)" />

        {/* Subtle Portuguese Alfama / Lisbon tiled rooftops silhouette */}
        <path
          d="M0 96 V66 L28 54 L56 66 V58 L82 48 L106 62 V70 H148 V58 L170 52 L192 62 V72 H232 V58 L256 50 L280 64 V54 L312 46 L342 62 V68 H374 V54 L398 48 L420 60 V96 Z"
          fill="var(--scene-hill-near)"
          opacity="0.78"
        />

        {/* Floating warm embers */}
        <g className="pt-bomb-embers">
          <circle cx="154" cy="54" r="1.6" fill="#FFD21E" />
          <circle cx="268" cy="48" r="1.4" fill="#FF6B2B" />
          <circle cx="188" cy="34" r="1.2" fill="#FFFFFF" opacity="0.8" />
          <circle cx="236" cy="30" r="1.5" fill="#FFD21E" />
          <circle cx="132" cy="42" r="1.1" fill="#E0633C" />
          <circle cx="292" cy="38" r="1.2" fill="#FFD21E" />
        </g>

        {/* Center illustrated ticking bomb with animated burning fuse */}
        <g className="pt-bomb-float-icon" transform="translate(192, 22)">
          <path d="M18 12 Q22 3 29 5" stroke="#E6C29F" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <g className="bomb-pixel-spark" transform="translate(29, 5)">
            <circle cx="0" cy="0" r="4.2" fill="#FFD21E" opacity="0.45" />
            <circle cx="0" cy="0" r="2.2" fill="#FFFFFF" />
            <path d="M-4.5 0 H4.5 M0 -4.5 V4.5" stroke="#FF5449" strokeWidth="1.2" strokeLinecap="round" />
          </g>
          <rect x="13.5" y="11" width="9" height="4" rx="1.5" fill="#E6DAC6" stroke="#1C1B18" strokeWidth="1.2" />
          <circle cx="18" cy="27" r="13.5" fill="#1C1B18" stroke="var(--terracotta)" strokeWidth="1.5" />
          <path d="M11.5 21 Q13.5 17.5 17 17" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          <circle cx="18" cy="27" r="3.6" fill="#E0633C" />
        </g>
      </svg>
      <div className="pt-bomb-scene-caption">{subtitle}</div>
    </div>
  );
}

/**
 * 3. Illustrated animated Douro Valley & Barco Rabelo scene (Ranking / Ligas)
 */
export function DouroRankingScene({ subtitle = 'Ranking Diário & Semanal · Portugal' }) {
  return (
    <div className="pt-scene-card pt-scene-banner" aria-hidden="true">
      <svg className="pt-scene-svg" viewBox="0 0 420 96" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="douroSkyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--scene-sky-top)" />
            <stop offset="100%" stopColor="var(--scene-sky-bot)" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="420" height="96" fill="url(#douroSkyGrad)" />

        {/* Warm Sun */}
        <g className="pt-scene-sun">
          <circle cx="84" cy="28" r="24" fill="var(--ochre)" opacity="0.16" />
          <circle cx="84" cy="28" r="11" fill="var(--scene-sun)" opacity="0.92" />
        </g>

        {/* Drifting clouds */}
        <g className="pt-clouds-slow">
          <path d="M164 24 h30 a5 5 0 0 0 0-10 h-5 a7 7 0 0 0-14-1 a5 5 0 0 0-11 11 z" fill="var(--scene-cloud)" opacity="0.65" />
          <path d="M320 28 h24 a4 4 0 0 0 0-8 h-4 a6 6 0 0 0-11-1 a4 4 0 0 0-9 9 z" fill="var(--scene-cloud)" opacity="0.55" />
        </g>

        {/* Douro Valley terraced vineyards */}
        <path d="M0 64 Q76 34 166 56 T334 44 L420 56 V96 H0 Z" fill="var(--scene-hill-far)" />
        <path d="M18 58 Q88 42 152 58" stroke="var(--scene-hill-near)" strokeWidth="1.2" fill="none" opacity="0.55" />
        <path d="M235 54 Q312 38 398 54" stroke="var(--scene-hill-near)" strokeWidth="1.2" fill="none" opacity="0.55" />
        <path d="M0 72 Q105 56 218 68 T420 64 V96 H0 Z" fill="var(--scene-hill-near)" />

        {/* Douro River */}
        <rect x="0" y="70" width="420" height="26" fill="var(--azulejo)" opacity="0.22" />
        <g className="pt-river-waves" stroke="var(--scene-cloud)" strokeWidth="1.3" fill="none" opacity="0.55">
          <path d="M16 80 Q32 76 48 80 T80 80" />
          <path d="M150 86 Q168 82 186 86 T222 86" />
          <path d="M296 79 Q314 75 332 79 T368 79" />
        </g>

        {/* Gently bobbing Barco Rabelo */}
        <g className="pt-boat-bob" transform="translate(242, 46)">
          <line x1="20" y1="4" x2="20" y2="22" stroke="#1C1B18" strokeWidth="1.4" />
          <path d="M20 6 C30 9 31 16 20 19.5 Z" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.2" />
          <path d="M7 22 H34 L29 27.5 H12 Z" fill="#9A6B3F" stroke="#1C1B18" strokeWidth="1.3" strokeLinejoin="round" />
          <rect x="14" y="19" width="5" height="3.2" rx="0.8" fill="#D95A36" stroke="#1C1B18" strokeWidth="0.9" />
          <rect x="20" y="19" width="5" height="3.2" rx="0.8" fill="#D95A36" stroke="#1C1B18" strokeWidth="0.9" />
        </g>
      </svg>
      <div className="pt-bomb-scene-caption">{subtitle}</div>
    </div>
  );
}

/**
 * 4. Illustrated animated Portuguese Coast & Costa Nova Lighthouse scene (Arquivo / Mais)
 */
export function LighthouseArchiveScene({ subtitle = 'Arquivo de Viagens · Portugal' }) {
  return (
    <div className="pt-scene-card pt-scene-banner" aria-hidden="true">
      <svg className="pt-scene-svg" viewBox="0 0 420 96" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="coastSkyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--scene-sky-top)" />
            <stop offset="100%" stopColor="var(--scene-sky-bot)" />
          </linearGradient>
          <linearGradient id="coastBeamGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFD21E" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#FFD21E" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="420" height="96" fill="url(#coastSkyGrad)" />

        {/* Gliding seagulls */}
        <g className="pt-scene-birds" stroke="var(--ink-soft)" strokeWidth="1.2" fill="none" strokeLinecap="round">
          <path d="M108 26 q4 -4 8 0 q4 -4 8 0" />
          <path d="M132 20 q3 -3 6 0 q3 -3 6 0" opacity="0.7" />
        </g>

        {/* Atlantic ocean strip */}
        <rect x="0" y="68" width="420" height="28" fill="var(--azulejo)" opacity="0.2" />
        <g className="pt-river-waves" stroke="var(--scene-cloud)" strokeWidth="1.4" fill="none" opacity="0.6">
          <path d="M22 79 Q42 74 62 79 T102 79" />
          <path d="M174 84 Q194 79 214 84 T254 84" />
        </g>

        {/* Costa Nova striped beach houses on left */}
        <g transform="translate(36, 46)">
          <rect x="0" y="10" width="22" height="16" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.1" />
          <rect x="4" y="10" width="4" height="16" fill="#0F6B75" />
          <rect x="13" y="10" width="4" height="16" fill="#0F6B75" />
          <polygon points="-2,10 11,2 24,10" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.1" />

          <rect x="28" y="12" width="20" height="14" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.1" />
          <rect x="32" y="12" width="4" height="14" fill="#F2B705" />
          <rect x="40" y="12" width="4" height="14" fill="#F2B705" />
          <polygon points="26,12 38,5 50,12" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.1" />
        </g>

        {/* Right cliff + striped lighthouse with sweeping beam */}
        <path d="M276 96 L310 62 L420 56 V96 Z" fill="var(--scene-hill-near)" />
        <g transform="translate(332, 16)">
          <g className="pt-lighthouse-beam" transform="translate(10, 10)">
            <polygon points="0,0 -110,-16 -110,16" fill="url(#coastBeamGrad)" />
          </g>
          <path d="M4 44 L7 14 L13 14 L16 44 Z" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.2" />
          <rect x="6" y="21" width="8" height="5" fill="#D95A36" />
          <rect x="5" y="31" width="10" height="5" fill="#D95A36" />
          <rect x="6.5" y="9" width="7" height="5" fill="#F2B705" stroke="#1C1B18" strokeWidth="1.1" />
          <polygon points="5,9 10,3 15,9" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.1" />
        </g>
      </svg>
      <div className="pt-bomb-scene-caption">{subtitle}</div>
    </div>
  );
}
