import React from 'react';

/**
 * Richly illustrated, atmospheric animated Portuguese landscape scenes
 * inspired by Krillion's living game backdrop, crafted in Voltinha's
 * Apple Warm Paper (Light) & Midnight Obsidian (Dark) palette.
 */
export function PortugueseRoadScene({
  km = 0,
  routeName = 'Voltinha por Portugal',
  stepLabel = '',
  variant = 'hero', // 'hero' | 'play'
}) {
  const pct = Math.max(6, Math.min(92, (Number(km || 0) / 700) * 100));
  const isPlay = variant === 'play';

  return (
    <div
      className={`pt-scene-card pt-scene-${variant}`}
      aria-label={`Paisagem portuguesa animada · ${km} km`}
    >
      {/* Top minimalist HUD overlay */}
      <div className="pt-scene-hud">
        <span className="pt-scene-hud-left">
          {isPlay ? `${km} km` : routeName}
        </span>
        <span className="pt-scene-hud-right">
          {stepLabel || (isPlay ? routeName : '0 → 700 km')}
        </span>
      </div>

      {/* Multi-layered illustrated SVG landscape */}
      <svg
        className="pt-scene-svg"
        viewBox="0 0 420 120"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ptSkyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--scene-sky-top)" />
            <stop offset="100%" stopColor="var(--scene-sky-bot)" />
          </linearGradient>
          <radialGradient id="ptSunGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--terracotta)" stopOpacity="0.42" />
            <stop offset="60%" stopColor="var(--ochre)" stopOpacity="0.14" />
            <stop offset="100%" stopColor="var(--ochre)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ptBeamGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFD21E" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFD21E" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Sky */}
        <rect x="0" y="0" width="420" height="120" fill="url(#ptSkyGrad)" />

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
          <circle cx="338" cy="34" r="36" fill="url(#ptSunGlow)" />
          <circle cx="338" cy="34" r="13" fill="var(--scene-sun)" opacity="0.92" />
        </g>

        {/* Soft atmospheric sun rays */}
        <g className="pt-scene-rays" opacity="0.14">
          <polygon points="338,34 250,120 295,120" fill="var(--scene-sun)" />
          <polygon points="338,34 325,120 368,120" fill="var(--scene-sun)" />
        </g>

        {/* Gently drifting layered clouds */}
        <g className="pt-clouds-slow">
          <path d="M36 32 h28 a6 6 0 0 0 0-12 h-4 a9 9 0 0 0-17-2 a6 6 0 0 0-7 14 z" fill="var(--scene-cloud)" opacity="0.7" />
          <path d="M210 26 h34 a5 5 0 0 0 0-10 h-6 a8 8 0 0 0-15-1 a5 5 0 0 0-13 11 z" fill="var(--scene-cloud)" opacity="0.55" />
        </g>
        <g className="pt-clouds-fast">
          <path d="M122 44 h22 a4 4 0 0 0 0-8 h-3 a6 6 0 0 0-12-1 a4 4 0 0 0-7 9 z" fill="var(--scene-cloud)" opacity="0.5" />
          <path d="M366 42 h24 a4 4 0 0 0 0-8 h-4 a6 6 0 0 0-12-1 a4 4 0 0 0-8 9 z" fill="var(--scene-cloud)" opacity="0.45" />
        </g>

        {/* Gliding coastal seagulls */}
        <g className="pt-scene-birds" stroke="var(--ink-soft)" strokeWidth="1.2" fill="none" strokeLinecap="round">
          <path d="M150 34 q4 -4 8 0 q4 -4 8 0" />
          <path d="M174 28 q3 -3 6 0 q3 -3 6 0" opacity="0.7" />
        </g>

        {/* Far rolling hills (Serra / Douro) */}
        <path
          d="M0 84 Q58 52 128 74 T266 66 T372 74 L420 68 L420 120 L0 120 Z"
          fill="var(--scene-hill-far)"
        />

        {/* Traditional Portuguese Windmill (Moinho de Vento) on left hill */}
        <g transform="translate(68, 44)">
          <path d="M4 28 L7 10 L15 10 L18 28 Z" fill="var(--scene-house)" stroke="var(--scene-hill-near)" strokeWidth="0.8" />
          <path d="M6 10 Q11 4 16 10 Z" fill="var(--terracotta)" />
          <rect x="9.5" y="21" width="3" height="7" rx="1" fill="var(--scene-hill-near)" />
          {/* Spinning windmill sails */}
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
        <g transform="translate(216, 56)" opacity="0.9">
          <rect x="0" y="10" width="14" height="12" fill="var(--scene-house)" />
          <polygon points="-1,10 7,5 15,10" fill="var(--terracotta)" />
          <rect x="16" y="7" width="12" height="15" fill="var(--scene-house)" />
          <polygon points="15,7 22,2 29,7" fill="var(--terracotta)" />
          <rect x="30" y="12" width="10" height="10" fill="var(--scene-house)" />
          <polygon points="29,12 35,8 41,12" fill="var(--terracotta)" />
          {/* Cypress tree */}
          <ellipse cx="47" cy="14" rx="2.6" ry="8" fill="var(--scene-hill-near)" />
        </g>

        {/* Coastal Lighthouse (Farol) on far right cliff with sweeping beam */}
        <g transform="translate(362, 42)">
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
          d="M0 94 Q88 74 172 90 T336 84 T420 90 L420 120 L0 120 Z"
          fill="var(--scene-hill-near)"
        />

        {/* Coastal Road Strip */}
        <rect x="0" y="98" width="420" height="22" fill="var(--scene-road)" />
        <line
          className="horizon-road-dashes"
          x1="0"
          y1="109"
          x2="420"
          y2="109"
          stroke="var(--scene-road-dash)"
          strokeWidth="1.6"
          strokeDasharray="10 12"
        />

        {/* Distance ruler ticks (like Krillion's depth scale) */}
        <g fill="var(--ink-soft)" fontSize="6.5" fontWeight="700" opacity="0.72">
          <text x="10" y="117">0 km</text>
          <text x="148" y="117">250 km</text>
          <text x="282" y="117">500 km</text>
          <text x="386" y="117">700</text>
        </g>
      </svg>

      {/* Terracotta progress trail */}
      <div className="pt-scene-trail" style={{ width: `${pct}%` }} />

      {/* Custom illustrated vintage Portuguese Voltinha Campervan driving along the road */}
      <div className="pt-scene-van" style={{ left: `${pct}%` }} aria-hidden="true">
        <svg width="36" height="22" viewBox="0 0 36 22" fill="none">
          {/* Headlight glow (especially crisp in Dark Mode) */}
          <polygon className="pt-van-headlight" points="32,12 44,8 44,18 32,15" fill="#FFD21E" opacity="0.28" />
          {/* Surfboard on roof */}
          <rect x="7" y="1.5" width="16" height="2.4" rx="1.2" fill="#E0A638" />
          {/* Van body */}
          <path d="M3 16 V7 C3 5 4.8 4 7 4 H25 C28 4 31 7 32 10.5 V16 Z" fill="var(--terracotta)" />
          {/* Cream top half */}
          <path d="M3 10.5 V7 C3 5 4.8 4 7 4 H25 C27.8 4 30.2 6.5 31.4 10.5 Z" fill="#F7F5F0" />
          {/* Windows */}
          <rect x="6" y="5.8" width="5.5" height="4" rx="1" fill="#2A343D" />
          <rect x="13" y="5.8" width="6" height="4" rx="1" fill="#2A343D" />
          <path d="M20.5 5.8 H25 C26.8 5.8 28.4 7.4 29.2 9.8 H20.5 Z" fill="#2A343D" />
          {/* Headlight */}
          <circle cx="31.5" cy="13" r="1.3" fill="#FFD21E" />
          {/* Wheels */}
          <circle cx="9.5" cy="17" r="3.4" fill="#1C1B18" />
          <circle cx="9.5" cy="17" r="1.4" fill="#F7F5F0" />
          <circle cx="25.5" cy="17" r="3.4" fill="#1C1B18" />
          <circle cx="25.5" cy="17" r="1.4" fill="#F7F5F0" />
        </svg>
      </div>
    </div>
  );
}

/**
 * Illustrated animated Portuguese rooftop / bomb arena vignette for Bomba Voltinha
 * Create/Join & Lobby screens.
 */
export function BombRooftopScene({ subtitle = '2–10 amigos · 3 🥧 vidas · 20s' }) {
  return (
    <div className="pt-bomb-scene" aria-hidden="true">
      <svg className="pt-scene-svg" viewBox="0 0 420 82" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="bombSkyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--scene-bomb-top)" />
            <stop offset="100%" stopColor="var(--scene-bomb-bot)" />
          </linearGradient>
          <radialGradient id="bombCoreGlow" cx="50%" cy="55%" r="45%">
            <stop offset="0%" stopColor="#E0633C" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#E0633C" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="420" height="82" fill="url(#bombSkyGrad)" />
        <ellipse cx="210" cy="46" rx="120" ry="42" fill="url(#bombCoreGlow)" />

        {/* Subtle Portuguese Alfama / Lisbon tiled rooftops silhouette */}
        <path
          d="M0 82 V58 L28 46 L56 58 V50 L82 42 L106 54 V62 H148 V52 L170 46 L192 54 V64 H232 V52 L256 44 L280 56 V48 L312 40 L342 54 V60 H374 V48 L398 42 L420 52 V82 Z"
          fill="var(--scene-hill-near)"
          opacity="0.72"
        />

        {/* Floating warm embers */}
        <g className="pt-bomb-embers">
          <circle cx="164" cy="48" r="1.6" fill="#FFD21E" />
          <circle cx="258" cy="42" r="1.4" fill="#FF6B2B" />
          <circle cx="188" cy="30" r="1.2" fill="#FFFFFF" opacity="0.8" />
          <circle cx="236" cy="26" r="1.5" fill="#FFD21E" />
          <circle cx="140" cy="36" r="1.1" fill="#E0633C" />
          <circle cx="282" cy="34" r="1.2" fill="#FFD21E" />
        </g>

        {/* Center illustrated ticking bomb with animated burning fuse */}
        <g className="pt-bomb-float-icon" transform="translate(192, 16)">
          {/* Fuse */}
          <path d="M18 12 Q22 3 29 5" stroke="#E6C29F" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          {/* Animated spark */}
          <g className="bomb-pixel-spark" transform="translate(29, 5)">
            <circle cx="0" cy="0" r="4.2" fill="#FFD21E" opacity="0.45" />
            <circle cx="0" cy="0" r="2.2" fill="#FFFFFF" />
            <path d="M-4.5 0 H4.5 M0 -4.5 V4.5" stroke="#FF5449" strokeWidth="1.2" strokeLinecap="round" />
          </g>
          {/* Bomb cap & body */}
          <rect x="13.5" y="11" width="9" height="4" rx="1.5" fill="#57534E" />
          <circle cx="18" cy="27" r="13.5" fill="#1C1B18" stroke="var(--terracotta)" strokeWidth="1.5" />
          <path d="M11.5 21 Q13.5 17.5 17 17" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
        </g>
      </svg>
      <div className="pt-bomb-scene-caption">{subtitle}</div>
    </div>
  );
}
