import React from 'react';

/**
 * 16-bit Pixel Art Portuguese Surf Campervan (Costa Pixel skin)
 */
export function PixelCampervanSvg({ width = 46, height = 30 }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 24 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* Surfboard on roof rack */}
      <rect x="4" y="1" width="13" height="2" fill="#F4B942" />
      <rect x="3" y="2" width="15" height="1" fill="#D95A36" />
      <rect x="6" y="3" width="1" height="1" fill="#1E2D35" />
      <rect x="14" y="3" width="1" height="1" fill="#1E2D35" />
      {/* Van upper cream body */}
      <rect x="3" y="4" width="16" height="4" fill="#FFF8E6" />
      <rect x="2" y="5" width="1" height="3" fill="#1E2D35" />
      <rect x="19" y="5" width="2" height="3" fill="#FFF8E6" />
      {/* Windows */}
      <rect x="4" y="5" width="4" height="3" fill="#77D4DC" />
      <rect x="9" y="5" width="4" height="3" fill="#77D4DC" />
      <rect x="14" y="5" width="5" height="3" fill="#9CE5EB" />
      {/* Lower Atlantic Teal body */}
      <rect x="2" y="8" width="20" height="4" fill="#0F7B82" />
      <rect x="2" y="8" width="20" height="1" fill="#D95A36" />
      {/* Headlight & Bumper */}
      <rect x="21" y="9" width="2" height="2" fill="#FFE066" />
      <rect x="1" y="11" width="22" height="1" fill="#1E2D35" />
      {/* Wheels */}
      <rect x="5" y="11" width="4" height="4" fill="#1E2D35" />
      <rect x="6" y="12" width="2" height="2" fill="#E5E7EB" />
      <rect x="15" y="11" width="4" height="4" fill="#1E2D35" />
      <rect x="16" y="12" width="2" height="2" fill="#E5E7EB" />
    </svg>
  );
}

/**
 * Miniature Yellow Lisbon Tram / Coastal Car (Tabuleiro 3D skin)
 */
export function BoardTramSvg({ width = 46, height = 30 }) {
  return (
    <svg width={width} height={height} viewBox="0 0 48 32" aria-hidden="true">
      {/* Pantograph */}
      <path d="M24 2 L19 7 L29 7 Z" fill="none" stroke="#5A4A35" strokeWidth="1.8" strokeLinejoin="round" />
      {/* Roof */}
      <rect x="6" y="7" width="36" height="4" rx="2" fill="#D8CFC0" stroke="#5A4A35" strokeWidth="1.4" />
      {/* Upper Cream */}
      <rect x="5" y="11" width="38" height="8" rx="2" fill="#FFFDF6" stroke="#5A4A35" strokeWidth="1.4" />
      {/* Windows */}
      <rect x="9" y="12.5" width="6" height="5" rx="1" fill="#8CD4DE" />
      <rect x="17" y="12.5" width="6" height="5" rx="1" fill="#8CD4DE" />
      <rect x="25" y="12.5" width="6" height="5" rx="1" fill="#8CD4DE" />
      <rect x="33" y="12.5" width="6" height="5" rx="1" fill="#8CD4DE" />
      {/* Iconic Carris Yellow lower body */}
      <rect x="5" y="19" width="38" height="7" rx="2" fill="#F2B705" stroke="#5A4A35" strokeWidth="1.4" />
      <line x1="7" y1="22.5" x2="41" y2="22.5" stroke="#CC5632" strokeWidth="1.5" />
      {/* Wheels */}
      <circle cx="14" cy="27" r="3.4" fill="#3B352D" stroke="#FFFDF6" strokeWidth="1.2" />
      <circle cx="34" cy="27" r="3.4" fill="#3B352D" stroke="#FFFDF6" strokeWidth="1.2" />
    </svg>
  );
}

/**
 * Bold Comic-Ink Surf Station Wagon (Surf Pop skin)
 */
export function SurfWagonSvg({ width = 48, height = 30 }) {
  return (
    <svg width={width} height={height} viewBox="0 0 50 32" aria-hidden="true">
      {/* Surfboard on top */}
      <path d="M8 5 Q24 1 39 5 Q24 8 8 5 Z" fill="#FF5449" stroke="#112233" strokeWidth="2" />
      {/* Cabin */}
      <path d="M8 15 L12 8 L33 8 L39 15 Z" fill="#11B5AE" stroke="#112233" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M13 14 L15 10 L23 10 L23 14 Z" fill="#FFFFFF" stroke="#112233" strokeWidth="1.5" />
      <path d="M25 14 L25 10 L32 10 L35 14 Z" fill="#FFFFFF" stroke="#112233" strokeWidth="1.5" />
      {/* Lower bright yellow woody body */}
      <rect x="4" y="15" width="42" height="9" rx="3.5" fill="#FFD21E" stroke="#112233" strokeWidth="2.4" />
      <rect x="11" y="18" width="22" height="3.5" rx="1" fill="#C97A3E" stroke="#112233" strokeWidth="1.4" />
      {/* Headlight */}
      <circle cx="43.5" cy="19.5" r="2" fill="#FFFFFF" stroke="#112233" strokeWidth="1.4" />
      {/* Wheels */}
      <circle cx="14" cy="25.5" r="4.2" fill="#112233" />
      <circle cx="14" cy="25.5" r="1.8" fill="#FFFFFF" />
      <circle cx="36" cy="25.5" r="4.2" fill="#112233" />
      <circle cx="36" cy="25.5" r="1.8" fill="#FFFFFF" />
    </svg>
  );
}

/**
 * Coastal Lighthouse & Checkered Flag at 700 km finish
 */
export function FinishLighthouseSvg() {
  return (
    <svg width="26" height="34" viewBox="0 0 26 34" aria-hidden="true">
      <rect x="9" y="11" width="8" height="20" rx="1" fill="#FFFFFF" stroke="#1E2D35" strokeWidth="1.6" />
      <rect x="9.8" y="15" width="6.4" height="4" fill="#D95A36" />
      <rect x="9.8" y="23" width="6.4" height="4" fill="#D95A36" />
      <rect x="8" y="8" width="10" height="3.5" rx="1" fill="#F4B942" stroke="#1E2D35" strokeWidth="1.4" />
      <path d="M9 8 L13 3 L17 8 Z" fill="#D95A36" stroke="#1E2D35" strokeWidth="1.4" />
      <rect x="5" y="30" width="16" height="3" rx="1.5" fill="#0F5E63" />
    </svg>
  );
}

/**
 * Full Animated Neo-Brutalist Pop Surf Portuguese Beach Hero Banner (Skin 3: Surf Pop)
 */
export function PopSurfHeroSvg() {
  return (
    <svg
      viewBox="0 0 800 260"
      className="pop-surf-svg-wrap"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Praia portuguesa estilo Pop Surf com barracas às riscas da Costa Nova, ondas turquesa e pranchas de surf"
    >
      {/* Sky */}
      <rect width="800" height="260" fill="#B8ECFA" />
      {/* Fluffy comic clouds */}
      <g fill="#FFFFFF" stroke="#112233" strokeWidth="2.5">
        <path d="M72 64 C72 48 92 42 104 52 C112 36 140 38 146 54 C162 52 172 64 168 74 L74 74 C66 74 66 64 72 64 Z" />
        <path d="M460 54 C460 40 480 36 490 45 C498 30 526 34 530 48 C544 46 554 58 548 66 L462 66 Z" />
      </g>

      {/* Spinning Pop Sun */}
      <g className="pop-sun-spin">
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
          <line
            key={deg}
            x1="705"
            y1="20"
            x2="705"
            y2="34"
            stroke="#112233"
            strokeWidth="3"
            strokeLinecap="round"
            transform={`rotate(${deg} 705 62)`}
          />
        ))}
      </g>
      <circle cx="705" cy="62" r="24" fill="#FFD21E" stroke="#112233" strokeWidth="3" />

      {/* Flying seagulls */}
      <g className="pop-gull-float" fill="none" stroke="#112233" strokeWidth="2.6" strokeLinecap="round">
        <path d="M595 58 Q604 48 612 58 Q620 48 629 58" />
        <path d="M638 82 Q645 74 651 82 Q657 74 664 82" />
      </g>

      {/* Golden Algarve / Vicentina Headland Cliffs */}
      <path
        d="M0 156 L0 92 L58 84 L126 106 L184 128 L208 156 Z"
        fill="#F0B15A"
        stroke="#112233"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M0 92 L58 84 L126 106 L82 112 L24 104 Z" fill="#46A673" stroke="#112233" strokeWidth="2.5" />

      <path
        d="M610 154 L668 118 L738 96 L800 92 L800 156 Z"
        fill="#F0B15A"
        stroke="#112233"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M668 118 L738 96 L800 92 L800 108 L724 114 Z" fill="#46A673" stroke="#112233" strokeWidth="2.5" />

      {/* Deep Ocean + Animated Turquoise Waves */}
      <rect x="0" y="138" width="800" height="58" fill="#11B5AE" stroke="#112233" strokeWidth="3" />
      <g className="pop-wave-anim">
        <path
          d="M-20 162 Q35 144 90 162 T200 162 T310 162 T420 162 T530 162 T640 162 T750 162 T860 162 L860 202 L-20 202 Z"
          fill="#47D8CE"
          stroke="#112233"
          strokeWidth="3"
        />
        <path
          d="M-20 182 Q45 168 110 182 T240 182 T370 182 T500 182 T630 182 T760 182 T860 182"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </g>

      {/* Sunlit Portuguese Beach Sand */}
      <path
        d="M0 198 Q220 184 420 196 T800 192 L800 260 L0 260 Z"
        fill="#FCE9BE"
        stroke="#112233"
        strokeWidth="3"
      />

      {/* Costa Nova Striped Beach Tents (Barracas de Praia) */}
      <g transform="translate(46, 152)">
        <polygon points="0,30 32,4 64,30" fill="#11B5AE" stroke="#112233" strokeWidth="2.6" strokeLinejoin="round" />
        <rect x="5" y="30" width="54" height="44" fill="#FFFFFF" stroke="#112233" strokeWidth="2.6" />
        <rect x="16" y="30" width="10" height="44" fill="#11B5AE" />
        <rect x="38" y="30" width="10" height="44" fill="#11B5AE" />
      </g>
      <g transform="translate(122, 160)">
        <polygon points="0,28 30,4 60,28" fill="#FFD21E" stroke="#112233" strokeWidth="2.6" strokeLinejoin="round" />
        <rect x="4" y="28" width="52" height="42" fill="#FFFFFF" stroke="#112233" strokeWidth="2.6" />
        <rect x="15" y="28" width="10" height="42" fill="#FFD21E" />
        <rect x="35" y="28" width="10" height="42" fill="#FFD21E" />
      </g>
      <g transform="translate(194, 166)">
        <polygon points="0,26 28,4 56,26" fill="#FF5449" stroke="#112233" strokeWidth="2.6" strokeLinejoin="round" />
        <rect x="4" y="26" width="48" height="40" fill="#FFFFFF" stroke="#112233" strokeWidth="2.6" />
        <rect x="14" y="26" width="9" height="40" fill="#FF5449" />
        <rect x="33" y="26" width="9" height="40" fill="#FF5449" />
      </g>

      {/* Surfboards planted in the sand on the right */}
      <g transform="translate(698, 148)">
        <ellipse cx="14" cy="48" rx="13" ry="44" transform="rotate(-12 14 48)" fill="#FFD21E" stroke="#112233" strokeWidth="2.8" />
        <line x1="8" y1="8" x2="20" y2="88" stroke="#11B5AE" strokeWidth="5" />
        <ellipse cx="42" cy="44" rx="14" ry="48" transform="rotate(8 42 44)" fill="#FF5449" stroke="#112233" strokeWidth="2.8" />
        <line x1="46" y1="0" x2="38" y2="88" stroke="#FFFFFF" strokeWidth="4.5" />
      </g>
    </svg>
  );
}
