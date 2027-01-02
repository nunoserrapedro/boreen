import React from 'react';

/**
 * Voltinha Unified Editorial Vector Art System
 * --------------------------------------------
 * ONE cohesive Apple-Minimalist Flat Vector SVG design language across the entire app
 * (matching ModeIcons.jsx sheep & PortugueseScenes.jsx van):
 *   - Warm paper cream (#F2E8D8 / #FFFDF6), charcoal ink (#1C1B18), terracotta (#D95A36 / #E0633C),
 *     Atlantic teal (#0F6B75 / #2A9D8F), Lisbon gold (#F2B705), pine green (#2E7D5B).
 *   - Uniform 1.25px–1.5px rounded strokes calibrated for crisp legibility on BOTH Light & Dark themes.
 */

const BASE_SVG_STYLE = {
  flexShrink: 0,
  display: 'inline-block',
  verticalAlign: 'middle',
};

/**
 * 1. UNIFIED PORTUGUESE FAUNA ICONS (all 7 rarity tiers + no-match)
 * Replaces painted watercolor .jpg portraits AND inconsistent OS emojis.
 */
const FAUNA_SPRITES = {
  pardal: '/images/sprites/ani_pardal.png?v=3',
  ourico: '/images/sprites/ani_ourico.png?v=3',
  raposa: '/images/sprites/ani_raposa.png?v=3',
  lebre: '/images/sprites/ani_lebre.png?v=3',
  lontra: '/images/sprites/ani_lontra.png?v=3',
  lince: '/images/sprites/ani_lince.png?v=3',
};

export function FaunaIcon({ id, size = 32, className = '' }) {
  const src = FAUNA_SPRITES[id];
  if (src) {
    const snapped = size >= 56 ? 64 : 32;
    return (
      <img
        src={src}
        alt=""
        width={snapped}
        height={snapped}
        className={`pt-pixel-sprite ${className}`.trim()}
        aria-hidden="true"
      />
    );
  }
  return (
    <span
      className={`pt-fauna-missed-dot ${className}`.trim()}
      aria-hidden="true"
      style={{
        width: 32,
        height: 32,
        borderRadius: 8,
        border: '1px dashed var(--border-strong)',
        color: 'var(--ink-soft)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: '0.85rem',
        flexShrink: 0,
      }}
    >
      —
    </span>
  );
}

/**
 * 2. UNIFIED GARAGE VEHICLES (all 7 road avatars in the exact same editorial flat vector style)
 * Replaces PixelCampervanSvg, SurfWagonSvg, and OS emojis (🚗 🚃 🛵 🚙 🏎️ ⛵ 🚀).
 */
const VEHICLE_SPRITES = {
  classic: '/images/sprites/veh_classic.png?v=3',
  tram28: '/images/sprites/veh_tram28.png?v=3',
  vespa: '/images/sprites/veh_famel.png?v=3',
  '2cv': '/images/sprites/veh_2cv.png?v=1',
  casal_boss: '/images/sprites/veh_casal_boss.png?v=1',
  cestos: '/images/sprites/veh_cestos.png?v=3',
  umm: '/images/sprites/veh_umm.png?v=3',
  f1: '/images/sprites/veh_fafe.png?v=3',
  caravela: '/images/sprites/veh_caravela.png?v=3',
  rocket: '/images/sprites/veh_santacruz.png?v=3',
};

export function GarageVehicleSvg({ id = 'classic', width = 64, height = 64, className = '' }) {
  const src = VEHICLE_SPRITES[id] || VEHICLE_SPRITES.classic;
  // Use crisp integer square display (32px compact in rows/buttons, 64px 1x in Garage/Road)
  const sz = width <= 36 ? 32 : 64;
  return (
    <img
      src={src}
      alt=""
      width={sz}
      height={sz}
      className={`pt-pixel-sprite ${className}`.trim()}
      aria-hidden="true"
    />
  );
}

const TROPHY_SPRITES = {
  week_champ: '/images/sprites/trp_adamastor.png?v=2',
  day_winner: '/images/sprites/trp_day_winner.png?v=2',
  top5_week: '/images/sprites/trp_top5_week.png?v=2',
  top5_day: '/images/sprites/trp_top5_day.png?v=2',
  lynx_hunter: '/images/sprites/trp_lynx_hunter.png?v=2',
  perfect_7: '/images/sprites/trp_perfect_7.png?v=2',
  streak_7: '/images/sprites/trp_streak_7.png?v=2',
  xmas_pioneer: '/images/sprites/trp_xmas_pioneer.png?v=2',
};

export function TrophyBadgeIcon({ id = 'day_winner', size = 32, className = '' }) {
  const src = TROPHY_SPRITES[id] || TROPHY_SPRITES.day_winner;
  const snapped = size >= 56 ? 64 : 32;
  return (
    <img
      src={src}
      alt=""
      width={snapped}
      height={snapped}
      className={`pt-pixel-sprite ${className}`.trim()}
      aria-hidden="true"
    />
  );
}

const MEDAL_SPRITES = {
  1: '/images/sprites/med_gold.png?v=2',
  2: '/images/sprites/med_silver.png?v=2',
  3: '/images/sprites/med_bronze.png?v=2',
};

export function PixelMedalIcon({ rank = 1, className = '' }) {
  const src = MEDAL_SPRITES[rank];
  if (!src) return <span>{rank}</span>;
  return (
    <img
      src={src}
      alt={`${rank}.º`}
      width={32}
      height={32}
      className={`pt-pixel-sprite ${className}`.trim()}
    />
  );
}

export function PixelLockIcon({ size = 12, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      fill="none"
      shapeRendering="crispEdges"
      className={className}
      style={{ ...BASE_SVG_STYLE, imageRendering: 'pixelated' }}
      aria-hidden="true"
    >
      <rect x="4" y="1" width="4" height="1" fill="currentColor" />
      <rect x="3" y="2" width="1" height="3" fill="currentColor" />
      <rect x="8" y="2" width="1" height="3" fill="currentColor" />
      <rect x="2" y="5" width="8" height="6" fill="currentColor" />
      <rect x="5" y="7" width="2" height="2" fill="var(--surface, #FFFBF4)" />
    </svg>
  );
}

/**
 * 3. UNIFIED PORTUGUESE BOMB AVATARS (10 native 64×64 pixel-art PNG sprites)
 * Backwards-compatible: accepts either emoji ('🐓','🥧',...) or slug ('galo','nata',...).
 */
const BOMB_AVATAR_SPRITES = {
  classic: '/images/sprites/veh_classic.png?v=3',
  tram28: '/images/sprites/veh_tram28.png?v=3',
  vespa: '/images/sprites/veh_famel.png?v=3',
  '2cv': '/images/sprites/veh_2cv.png?v=1',
  casal_boss: '/images/sprites/veh_casal_boss.png?v=1',
  cestos: '/images/sprites/veh_cestos.png?v=3',
  umm: '/images/sprites/veh_umm.png?v=3',
  f1: '/images/sprites/veh_fafe.png?v=3',
  caravela: '/images/sprites/veh_caravela.png?v=3',
  rocket: '/images/sprites/veh_santacruz.png?v=3',
  // Backwards compatibility for previously created rooms
  '🐓': '/images/sprites/av_galo.png?v=2',
  galo: '/images/sprites/av_galo.png?v=2',
  '🥧': '/images/sprites/av_nata.png?v=2',
  nata: '/images/sprites/av_nata.png?v=2',
  '🐟': '/images/sprites/av_sardinha.png?v=2',
  sardinha: '/images/sprites/av_sardinha.png?v=2',
  '🚋': '/images/sprites/veh_tram28.png?v=3',
  eletrico: '/images/sprites/veh_tram28.png?v=3',
  '🏄': '/images/sprites/av_nazare.png?v=2',
  nazare: '/images/sprites/av_nazare.png?v=2',
  '🎸': '/images/sprites/av_fado.png?v=2',
  fado: '/images/sprites/av_fado.png?v=2',
  '🦊': '/images/sprites/av_raposa.png?v=2',
  raposa: '/images/sprites/av_raposa.png?v=2',
  '⛵': '/images/sprites/veh_caravela.png?v=3',
  '🏰': '/images/sprites/av_castelo.png?v=2',
  castelo: '/images/sprites/av_castelo.png?v=2',
  '🍷': '/images/sprites/av_porto.png?v=2',
  porto: '/images/sprites/av_porto.png?v=2',
};

export function BombAvatarIcon({ avatar = 'vespa', size = 32, className = '' }) {
  const key = String(avatar || 'vespa').trim();
  const src = BOMB_AVATAR_SPRITES[key] || BOMB_AVATAR_SPRITES.vespa;
  const sz = size >= 56 ? 64 : size >= 38 ? 40 : 32;
  return (
    <img
      src={src}
      alt=""
      width={sz}
      height={sz}
      className={`pt-pixel-sprite ${className}`.trim()}
      aria-hidden="true"
    />
  );
}

/**
 * 4. UNIFIED PASTEL DE NATA LIFE TOKEN (native 64×64 pixel-art PNG sprite)
 */
export function PastelDeNataLifeIcon({ alive = true, size = 32, className = '' }) {
  const snapped = size <= 20 ? 16 : 32;
  return (
    <img
      src="/images/sprites/ico_nata.png?v=2"
      alt=""
      width={snapped}
      height={snapped}
      className={`pt-pixel-sprite ${className}`.trim()}
      style={{ opacity: alive ? 1 : 0.28, filter: alive ? undefined : 'grayscale(1)' }}
      aria-hidden="true"
    />
  );
}

/**
 * 5. UNIFIED PIXEL BOMB & STREAK ICONS + OFFICIAL WHATSAPP MARK
 */
export function MinimalistBombIcon({ size = 32, className = '' }) {
  return (
    <img
      src="/images/sprites/ico_bomb.png?v=3"
      alt=""
      width={size}
      height={size}
      className={className}
      style={{ width: size, height: size, objectFit: 'contain', imageRendering: 'auto' }}
      aria-hidden="true"
    />
  );
}

export function PixelStreakIcon({ size = 32, className = '' }) {
  const snapped = size <= 20 ? 16 : 32;
  return (
    <img
      src="/images/sprites/ico_streak.png?v=2"
      alt=""
      width={snapped}
      height={snapped}
      className={`pt-pixel-sprite ${className}`.trim()}
      aria-hidden="true"
    />
  );
}

export function WhatsAppMark({ size = 16, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      style={BASE_SVG_STYLE}
      aria-hidden="true"
    >
      <path d="M12.031 2C6.508 2 2.016 6.492 2.016 12.016c0 1.766.461 3.489 1.336 5.008L2 22l5.109-1.339a9.975 9.975 0 0 0 4.922 1.297h.004c5.522 0 10.015-4.492 10.015-10.015 0-2.676-1.043-5.192-2.936-7.084A9.95 9.95 0 0 0 12.031 2zm5.826 14.234c-.246.695-1.434 1.328-1.988 1.406-.512.074-1.16.105-1.871-.121-.434-.137-.988-.32-1.699-.629-2.988-1.289-4.938-4.293-5.086-4.492-.148-.199-1.215-1.617-1.215-3.082 0-1.469.77-2.191 1.043-2.488.273-.297.598-.371.797-.371.199 0 .398.004.57.012.184.008.43-.07.672.512.246.594.844 2.063.918 2.211.074.148.125.324.023.523-.098.199-.148.324-.297.496-.148.172-.312.387-.445.52-.148.148-.305.309-.129.609.172.297.77 1.27 1.652 2.055 1.137 1.012 2.094 1.324 2.391 1.473.297.148.473.125.648-.074.172-.199.742-.867.941-1.164.199-.297.398-.246.672-.148.273.098 1.738.82 2.035.969.297.148.496.223.57.348.074.125.074.719-.172 1.414z" />
    </svg>
  );
}

/**
 * 6. OFFICIAL VOLTINHA BRAND MARK — Famel XF-17 + sputtering exhaust VOLTINHA on azulejo blue
 */
export function VoltinhaLogoMark({ size = 36, className = '' }) {
  return (
    <img
      src="/images/voltinha-logo.png?v=3"
      alt=""
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.22),
        objectFit: 'cover',
        display: 'block',
        flexShrink: 0,
      }}
    />
  );
}

/**
 * 7. OFFICIAL VOLTINHA HORIZONTAL WORDMARK — Sputtering-exhaust VOLTINHA + Famel XF-17
 */
export function VoltinhaWordmark({ className = '' }) {
  return (
    <img
      src="/images/voltinha-wordmark.png?v=3"
      alt="Voltinha"
      width={120}
      height={44}
      className={`brand-wordmark-img ${className}`.trim()}
      decoding="async"
    />
  );
}

