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
export function FaunaIcon({ id, size = 40, className = '' }) {
  const s = BASE_SVG_STYLE;

  switch (id) {
    case 'pardal':
      // Pardal (10 km) — plump friendly Portuguese sparrow
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} style={s} aria-hidden="true">
          <circle cx="20" cy="20" r="18" fill="#EEF4F7" stroke="#5B7A8C" strokeWidth="1.4" />
          {/* Tail */}
          <path d="M9 24 L4.5 28.5 L11.5 27.5 Z" fill="#8C6D53" stroke="#1C1B18" strokeWidth="1.25" strokeLinejoin="round" />
          {/* Plump body */}
          <ellipse cx="20" cy="24" rx="10.5" ry="7.8" fill="#E9DEC9" stroke="#1C1B18" strokeWidth="1.3" />
          {/* Brown wing */}
          <path d="M12.5 22.5 C15 19 22 19 24.5 23.5 C21.5 27.5 14 27 12.5 22.5 Z" fill="#A47E5B" stroke="#1C1B18" strokeWidth="1.25" />
          {/* Head */}
          <circle cx="25.5" cy="15.5" r="5.6" fill="#B68E68" stroke="#1C1B18" strokeWidth="1.3" />
          {/* White cheek */}
          <ellipse cx="26.2" cy="17.2" rx="3" ry="2.2" fill="#FFFDF6" />
          {/* Eye */}
          <circle cx="27.3" cy="14.7" r="1.15" fill="#1C1B18" />
          <circle cx="27.7" cy="14.3" r="0.38" fill="#FFFFFF" />
          {/* Beak */}
          <path d="M30.8 15 L35.2 16.4 L30.6 17.8 Z" fill="#F2B705" stroke="#1C1B18" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );

    case 'espertinho':
      // Espertinho (15 km) — cheeky winking fox
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} style={s} aria-hidden="true">
          <circle cx="20" cy="20" r="18" fill="#FFF0F6" stroke="#B83280" strokeWidth="1.4" />
          {/* Ears */}
          <path d="M11 16 L12.5 7.5 L18 13 Z" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M29 16 L27.5 7.5 L22 13 Z" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.3" strokeLinejoin="round" />
          {/* Face */}
          <path d="M10 19 C10 13.5 30 13.5 30 19 C30 26 24 31 20 31 C16 31 10 26 10 19 Z" fill="#E0633C" stroke="#1C1B18" strokeWidth="1.3" />
          {/* Cream cheeks */}
          <path d="M11 21 C13.5 21 17 24 20 30.2 C15 29.8 11 26 11 21 Z" fill="#FFFDF6" />
          <path d="M29 21 C26.5 21 23 24 20 30.2 C25 29.8 29 26 29 21 Z" fill="#FFFDF6" />
          {/* Left eye open, right eye winking */}
          <circle cx="15.8" cy="19.5" r="1.35" fill="#1C1B18" />
          <path d="M22.5 19.6 Q24.5 17.8 26.5 19.6" stroke="#1C1B18" strokeWidth="1.5" strokeLinecap="round" />
          {/* Smirk & nose */}
          <circle cx="20" cy="24.2" r="1.5" fill="#1C1B18" />
          <path d="M18.2 26.8 Q20.8 28.4 23 26.3" stroke="#1C1B18" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    case 'ourico':
      // Ouriço-cacheiro (25 km) — rounded warm hedgehog
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} style={s} aria-hidden="true">
          <circle cx="20" cy="20" r="18" fill="#F7EFE4" stroke="#9A6B3F" strokeWidth="1.4" />
          {/* Spiky shell */}
          <path
            d="M8.5 24 L6.5 19.5 L10 17 L9.5 12.5 L14 12 L16.5 8.5 L20.5 10.5 L24.5 9 L26 13 L30.5 14 L29.5 18.5 L31.5 24 Z"
            fill="#8D613B"
            stroke="#1C1B18"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          {/* Cream face */}
          <path d="M12.5 24 C12.5 18.5 17 15.5 22.5 16.5 C27 17.3 31 20.5 32.5 24.5 C28 28.5 15 28.5 12.5 24 Z" fill="#F2E8D8" stroke="#1C1B18" strokeWidth="1.3" />
          {/* Ear */}
          <circle cx="18" cy="18.2" r="2.1" fill="#E6DAC6" stroke="#1C1B18" strokeWidth="1.2" />
          {/* Eye & nose */}
          <circle cx="25.5" cy="20.6" r="1.3" fill="#1C1B18" />
          <circle cx="25.9" cy="20.2" r="0.4" fill="#FFFFFF" />
          <circle cx="32.4" cy="24.2" r="1.6" fill="#1C1B18" />
          {/* Tiny feet */}
          <ellipse cx="16.5" cy="28" rx="2.2" ry="1.3" fill="#8D613B" stroke="#1C1B18" strokeWidth="1.15" />
          <ellipse cx="24.5" cy="28" rx="2.2" ry="1.3" fill="#8D613B" stroke="#1C1B18" strokeWidth="1.15" />
        </svg>
      );

    case 'raposa':
      // Raposa-vermelha (40 km) — crisp terracotta Iberian fox
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} style={s} aria-hidden="true">
          <circle cx="20" cy="20" r="18" fill="#FCEEE8" stroke="#D95A36" strokeWidth="1.4" />
          {/* Perked ears */}
          <path d="M10.5 17 L12 7.5 L18 13.5 Z" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M12.4 14.5 L13.1 10.2 L16.2 13.4 Z" fill="#FFFDF6" />
          <path d="M29.5 17 L28 7.5 L22 13.5 Z" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M27.6 14.5 L26.9 10.2 L23.8 13.4 Z" fill="#FFFDF6" />
          {/* Head */}
          <path d="M9.5 20 C9.5 13.5 30.5 13.5 30.5 20 C30.5 26.5 23.5 31.2 20 31.2 C16.5 31.2 9.5 26.5 9.5 20 Z" fill="#E0633C" stroke="#1C1B18" strokeWidth="1.3" />
          {/* White cheeks */}
          <path d="M10.5 21.5 C14.5 21.5 17.5 24.5 20 30.4 C15 30 10.5 26.2 10.5 21.5 Z" fill="#FFFDF6" />
          <path d="M29.5 21.5 C25.5 21.5 22.5 24.5 20 30.4 C25 30 29.5 26.2 29.5 21.5 Z" fill="#FFFDF6" />
          {/* Eyes */}
          <circle cx="15.8" cy="20" r="1.4" fill="#1C1B18" />
          <circle cx="24.2" cy="20" r="1.4" fill="#1C1B18" />
          <circle cx="15.3" cy="19.5" r="0.45" fill="#FFFFFF" />
          <circle cx="23.7" cy="19.5" r="0.45" fill="#FFFFFF" />
          {/* Nose */}
          <ellipse cx="20" cy="25.2" rx="1.9" ry="1.4" fill="#1C1B18" />
        </svg>
      );

    case 'lebre':
      // Lebre-ibérica (55 km) — tall-eared Iberian hare
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} style={s} aria-hidden="true">
          <circle cx="20" cy="20" r="18" fill="#E8F5EF" stroke="#2B805F" strokeWidth="1.4" />
          {/* Tall hare ears with dark tips */}
          <ellipse cx="15.2" cy="12" rx="2.7" ry="7.2" transform="rotate(-12 15.2 12)" fill="#D9C5A3" stroke="#1C1B18" strokeWidth="1.25" />
          <ellipse cx="15.4" cy="12.5" rx="1.2" ry="4.5" transform="rotate(-12 15.4 12.5)" fill="#F2E8D8" />
          <ellipse cx="24.8" cy="12" rx="2.7" ry="7.2" transform="rotate(12 24.8 12)" fill="#D9C5A3" stroke="#1C1B18" strokeWidth="1.25" />
          <ellipse cx="24.6" cy="12.5" rx="1.2" ry="4.5" transform="rotate(12 24.6 12.5)" fill="#F2E8D8" />
          {/* Face */}
          <ellipse cx="20" cy="24" rx="8.4" ry="7.6" fill="#E6D5B8" stroke="#1C1B18" strokeWidth="1.3" />
          {/* Cream muzzle */}
          <ellipse cx="20" cy="26.8" rx="4.2" ry="3.1" fill="#FFFDF6" />
          {/* Eyes */}
          <circle cx="16.5" cy="22.4" r="1.4" fill="#1C1B18" />
          <circle cx="23.5" cy="22.4" r="1.4" fill="#1C1B18" />
          <circle cx="16.1" cy="21.9" r="0.45" fill="#FFFFFF" />
          <circle cx="23.1" cy="21.9" r="0.45" fill="#FFFFFF" />
          {/* Pink/dark nose + mouth */}
          <path d="M18.6 25.4 L21.4 25.4 L20 27 Z" fill="#D95A36" stroke="#1C1B18" strokeWidth="1" strokeLinejoin="round" />
          <path d="M18.4 28.4 Q20 29.5 21.6 28.4" stroke="#1C1B18" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'lontra':
      // Lontra-europeia (75 km) — playful river otter
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} style={s} aria-hidden="true">
          <circle cx="20" cy="20" r="18" fill="#E2F4F6" stroke="#0F6B75" strokeWidth="1.4" />
          {/* Small round ears */}
          <circle cx="11.5" cy="15.5" r="2.7" fill="#7C5E44" stroke="#1C1B18" strokeWidth="1.25" />
          <circle cx="28.5" cy="15.5" r="2.7" fill="#7C5E44" stroke="#1C1B18" strokeWidth="1.25" />
          {/* Rounded otter head */}
          <ellipse cx="20" cy="21.5" rx="9.8" ry="8.6" fill="#8C6B4E" stroke="#1C1B18" strokeWidth="1.3" />
          {/* Warm cream muzzle */}
          <ellipse cx="20" cy="24.5" rx="6.2" ry="4.4" fill="#F2E8D8" />
          {/* Eyes */}
          <circle cx="15.8" cy="19.5" r="1.35" fill="#1C1B18" />
          <circle cx="24.2" cy="19.5" r="1.35" fill="#1C1B18" />
          <circle cx="15.4" cy="19.1" r="0.42" fill="#FFFFFF" />
          <circle cx="23.8" cy="19.1" r="0.42" fill="#FFFFFF" />
          {/* Broad otter nose */}
          <ellipse cx="20" cy="22.8" rx="2.6" ry="1.8" fill="#1C1B18" />
          {/* Whiskers */}
          <path d="M14.5 24.4 L10.2 23.6 M14.8 25.8 L10.6 26.6" stroke="#1C1B18" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M25.5 24.4 L29.8 23.6 M25.2 25.8 L29.4 26.6" stroke="#1C1B18" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );

    case 'lince':
      // Lince-ibérico (100 km) — iconic tufted-ear golden Iberian lynx
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} style={s} aria-hidden="true">
          <circle cx="20" cy="20" r="18" fill="#FDF3D7" stroke="#C78A14" strokeWidth="1.5" />
          {/* Ears with signature black lynx tufts */}
          <path d="M11 16 L12.5 8.5 L17.5 13.5 Z" fill="#D99B4E" stroke="#1C1B18" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M12.5 8.5 L11.5 5.6" stroke="#1C1B18" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M29 16 L27.5 8.5 L22.5 13.5 Z" fill="#D99B4E" stroke="#1C1B18" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M27.5 8.5 L28.5 5.6" stroke="#1C1B18" strokeWidth="1.6" strokeLinecap="round" />
          {/* Side beard ruffs */}
          <path d="M9 21 L12 18 L12 27 L9.5 25 Z" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M31 21 L28 18 L28 27 L30.5 25 Z" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.2" strokeLinejoin="round" />
          {/* Head */}
          <ellipse cx="20" cy="21.5" rx="9" ry="8.4" fill="#E4A95B" stroke="#1C1B18" strokeWidth="1.3" />
          {/* Spots on forehead */}
          <circle cx="17.8" cy="15.8" r="0.8" fill="#6E441B" />
          <circle cx="20" cy="15.2" r="0.8" fill="#6E441B" />
          <circle cx="22.2" cy="15.8" r="0.8" fill="#6E441B" />
          {/* Cream muzzle */}
          <ellipse cx="20" cy="25.2" rx="4.5" ry="3.3" fill="#FFFDF6" />
          {/* Sharp golden/dark lynx eyes */}
          <ellipse cx="16" cy="20.4" rx="1.6" ry="1.3" fill="#1C1B18" />
          <ellipse cx="24" cy="20.4" rx="1.6" ry="1.3" fill="#1C1B18" />
          <circle cx="15.6" cy="20" r="0.48" fill="#F2B705" />
          <circle cx="23.6" cy="20" r="0.48" fill="#F2B705" />
          {/* Nose & mouth */}
          <path d="M18.3 23.6 L21.7 23.6 L20 25.4 Z" fill="#C75233" stroke="#1C1B18" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M17.8 27.1 Q20 25.6 22.2 27.1" stroke="#1C1B18" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    default:
      // No match / empty sighting
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} style={s} aria-hidden="true">
          <circle cx="20" cy="20" r="17" fill="#EFECE6" stroke="#9C958B" strokeWidth="1.4" strokeDasharray="3 3" />
          <path d="M14 20 H26" stroke="#6E665C" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}

/**
 * 2. UNIFIED GARAGE VEHICLES (all 7 road avatars in the exact same editorial flat vector style)
 * Replaces PixelCampervanSvg, SurfWagonSvg, and OS emojis (🚗 🚃 🛵 🚙 🏎️ ⛵ 🚀).
 */
export function GarageVehicleSvg({ id = 'classic', width = 46, height = 30, className = '' }) {
  const s = BASE_SVG_STYLE;

  switch (id) {
    case 'tram28':
      return (
        <svg width={width} height={height} viewBox="0 0 48 32" fill="none" className={className} style={s} aria-hidden="true">
          <path d="M24 2.5 L19 7 L29 7 Z" stroke="#1C1B18" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="6" y="7" width="36" height="4" rx="2" fill="#E6DAC6" stroke="#1C1B18" strokeWidth="1.35" />
          <rect x="5" y="11" width="38" height="8" rx="2" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.35" />
          <rect x="9" y="12.5" width="6" height="5" rx="1" fill="#8CD4DE" stroke="#1C1B18" strokeWidth="1" />
          <rect x="17" y="12.5" width="6" height="5" rx="1" fill="#8CD4DE" stroke="#1C1B18" strokeWidth="1" />
          <rect x="25" y="12.5" width="6" height="5" rx="1" fill="#8CD4DE" stroke="#1C1B18" strokeWidth="1" />
          <rect x="33" y="12.5" width="6" height="5" rx="1" fill="#8CD4DE" stroke="#1C1B18" strokeWidth="1" />
          <rect x="5" y="19" width="38" height="7" rx="2" fill="#F2B705" stroke="#1C1B18" strokeWidth="1.35" />
          <line x1="7" y1="22.5" x2="41" y2="22.5" stroke="#D95A36" strokeWidth="1.5" />
          <circle cx="14" cy="27" r="3.2" fill="#1C1B18" stroke="#FFFDF6" strokeWidth="1.1" />
          <circle cx="34" cy="27" r="3.2" fill="#1C1B18" stroke="#FFFDF6" strokeWidth="1.1" />
        </svg>
      );

    case 'vespa':
      return (
        <svg width={width} height={height} viewBox="0 0 48 32" fill="none" className={className} style={s} aria-hidden="true">
          {/* Classic Portuguese Famel XF-17 */}
          {/* Rear & front chrome mudguards */}
          <path d="M5.5 22 C6.5 18.2 10.5 17 15 18.5" stroke="#D8DEE6" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M32 18.5 C36 17.2 40 18.2 41.5 21.5" stroke="#D8DEE6" strokeWidth="1.8" strokeLinecap="round" />
          {/* Spoked wheels */}
          <circle cx="11.5" cy="24.5" r="5" fill="#1C1B18" />
          <circle cx="11.5" cy="24.5" r="3" fill="#B8C4D0" stroke="#1C1B18" strokeWidth="0.9" />
          <circle cx="11.5" cy="24.5" r="1.1" fill="#1C1B18" />
          <circle cx="36.5" cy="24.5" r="5" fill="#1C1B18" />
          <circle cx="36.5" cy="24.5" r="3" fill="#B8C4D0" stroke="#1C1B18" strokeWidth="0.9" />
          <circle cx="36.5" cy="24.5" r="1.1" fill="#1C1B18" />
          {/* Frame & front telescopic fork */}
          <path d="M11.5 24.5 L20 18 L31.5 12.5 L36.5 24.5" stroke="#1C1B18" strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="30.5" y1="11.5" x2="36.5" y2="24.5" stroke="#D8DEE6" strokeWidth="1.4" />
          {/* Exposed finned engine block & horizontal chrome exhaust */}
          <rect x="20.5" y="18.5" width="7.2" height="6" rx="1.2" fill="#9AA5B1" stroke="#1C1B18" strokeWidth="1.15" />
          <line x1="21.5" y1="20.5" x2="26.7" y2="20.5" stroke="#1C1B18" strokeWidth="0.8" />
          <line x1="21.5" y1="22.3" x2="26.7" y2="22.3" stroke="#1C1B18" strokeWidth="0.8" />
          <path d="M9 24.8 H26.5 L29 22.5" stroke="#D8DEE6" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 24.8 H26.5 L29 22.5" stroke="#1C1B18" strokeWidth="0.7" strokeLinecap="round" strokeLinejoin="round" />
          {/* Red side cover */}
          <path d="M14.5 18 H20.5 L19.5 22.2 H15.2 Z" fill="#E8502B" stroke="#1C1B18" strokeWidth="1.1" strokeLinejoin="round" />
          {/* Long flat black seat */}
          <path d="M9 14.5 H22.5 C23.2 14.5 23.6 15.2 23.2 16.8 H8.5 C8 16.2 8.2 14.5 9 14.5 Z" fill="#1C1B18" />
          {/* Angular red XF-17 fuel tank */}
          <path d="M22.5 13.4 L31.5 13 L33 15.4 L30.8 17.5 H22.8 Z" fill="#E8502B" stroke="#1C1B18" strokeWidth="1.2" strokeLinejoin="round" />
          {/* Handlebars & round vintage headlight */}
          <path d="M28.5 10.5 L31.5 11.8" stroke="#1C1B18" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="34.2" cy="13.5" r="2.1" fill="#FFC22E" stroke="#1C1B18" strokeWidth="1.15" />
          {/* Small red taillight */}
          <rect x="6.2" y="15.4" width="2.2" height="2.2" rx="0.5" fill="#E8502B" stroke="#1C1B18" strokeWidth="0.9" />
        </svg>
      );

    case 'umm':
      return (
        <svg width={width} height={height} viewBox="0 0 48 32" fill="none" className={className} style={s} aria-hidden="true">
          {/* Spare tire on back */}
          <rect x="4" y="13" width="3.5" height="9" rx="1.2" fill="#1C1B18" />
          {/* Classic Portuguese boxy 4x4 */}
          <path d="M8 10 H29 L33 16 H42 V24 H8 Z" fill="#2E7D5B" stroke="#1C1B18" strokeWidth="1.4" strokeLinejoin="round" />
          {/* Roof */}
          <rect x="7.5" y="8" width="22.5" height="2.6" rx="1" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.25" />
          {/* Windows */}
          <rect x="11" y="12" width="7" height="5" rx="1" fill="#B9E3EA" stroke="#1C1B18" strokeWidth="1.1" />
          <path d="M20 12 H27.5 L30.5 17 H20 Z" fill="#B9E3EA" stroke="#1C1B18" strokeWidth="1.1" strokeLinejoin="round" />
          {/* Stripe & headlight */}
          <line x1="8" y1="20" x2="41.5" y2="20" stroke="#F2E8D8" strokeWidth="1.6" />
          <circle cx="40.5" cy="18.2" r="1.4" fill="#F2B705" />
          {/* Rugged wheels */}
          <circle cx="15" cy="25.5" r="4.3" fill="#1C1B18" />
          <circle cx="15" cy="25.5" r="1.8" fill="#E6DAC6" />
          <circle cx="34.5" cy="25.5" r="4.3" fill="#1C1B18" />
          <circle cx="34.5" cy="25.5" r="1.8" fill="#E6DAC6" />
        </svg>
      );

    case 'f1':
      return (
        <svg width={width} height={height} viewBox="0 0 48 32" fill="none" className={className} style={s} aria-hidden="true">
          {/* Rear wing */}
          <path d="M6 12 H11 V19 H7 Z" fill="#1C1B18" />
          <rect x="5" y="11" width="7" height="2.4" rx="1" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.2" />
          {/* Sleek body */}
          <path d="M9 19 L17 15 H27 L43 21.5 V24 H9 Z" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.4" strokeLinejoin="round" />
          {/* Driver helmet */}
          <circle cx="22.5" cy="14.2" r="2.6" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.2" />
          <rect x="23" y="13.4" width="2.2" height="1.3" rx="0.5" fill="#1C1B18" />
          {/* Gold racing stripe */}
          <line x1="13" y1="21" x2="38" y2="21.8" stroke="#F2B705" strokeWidth="1.6" strokeLinecap="round" />
          {/* Wheels */}
          <circle cx="14" cy="24.8" r="4.2" fill="#1C1B18" />
          <circle cx="14" cy="24.8" r="1.8" fill="#FFFDF6" />
          <circle cx="35.5" cy="24.8" r="4" fill="#1C1B18" />
          <circle cx="35.5" cy="24.8" r="1.7" fill="#FFFDF6" />
        </svg>
      );

    case 'caravela':
      return (
        <svg width={width} height={height} viewBox="0 0 48 32" fill="none" className={className} style={s} aria-hidden="true">
          {/* Mast */}
          <line x1="24" y1="4" x2="24" y2="21" stroke="#1C1B18" strokeWidth="1.6" strokeLinecap="round" />
          {/* Billowing Portuguese sail */}
          <path d="M24 5.5 C34 8 36 15 24 19.5 Z" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.35" strokeLinejoin="round" />
          {/* Cross of Christ */}
          <path d="M28.2 10.5 V15.5 M26 13 H30.4" stroke="#D95A36" strokeWidth="1.6" strokeLinecap="round" />
          {/* Small rear sail */}
          <path d="M22.5 8.5 C16.5 11 16 15.5 22.5 18.5 Z" fill="#F2E8D8" stroke="#1C1B18" strokeWidth="1.25" strokeLinejoin="round" />
          {/* Wooden hull */}
          <path d="M9 20.5 H39 L34 27.5 H14 Z" fill="#9A6B3F" stroke="#1C1B18" strokeWidth="1.4" strokeLinejoin="round" />
          <line x1="11.5" y1="23.8" x2="36.5" y2="23.8" stroke="#F2B705" strokeWidth="1.4" />
        </svg>
      );

    case 'rocket':
      return (
        <svg width={width} height={height} viewBox="0 0 48 32" fill="none" className={className} style={s} aria-hidden="true">
          {/* Thruster flame */}
          <path d="M9 16 L3 13.5 L6.5 16 L3 18.5 Z" fill="#F2B705" stroke="#D95A36" strokeWidth="1.1" strokeLinejoin="round" />
          {/* Fins */}
          <path d="M12 11 L8 7.5 H16 Z" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.25" strokeLinejoin="round" />
          <path d="M12 21 L8 24.5 H16 Z" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.25" strokeLinejoin="round" />
          {/* Rocket body */}
          <path d="M10 12.5 C16 10.5 32 10.5 41 16 C32 21.5 16 21.5 10 19.5 Z" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.4" strokeLinejoin="round" />
          {/* Nose cone */}
          <path d="M33 12.4 C36.5 13.4 39 14.7 41 16 C39 17.3 36.5 18.6 33 19.6 Z" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.25" />
          {/* Porthole */}
          <circle cx="24" cy="16" r="3" fill="#8CD4DE" stroke="#1C1B18" strokeWidth="1.3" />
        </svg>
      );

    case 'classic':
    default:
      // Classic Voltinha Vintage Coastal Van (matches PortugueseScenes.jsx!)
      return (
        <svg width={width} height={height} viewBox="0 0 48 32" fill="none" className={className} style={s} aria-hidden="true">
          {/* Surfboard on roof */}
          <ellipse cx="22" cy="6.2" rx="11.5" ry="2.2" fill="#F2B705" stroke="#1C1B18" strokeWidth="1.25" />
          <line x1="12" y1="6.2" x2="32" y2="6.2" stroke="#D95A36" strokeWidth="1.1" />
          {/* Upper cream cabin */}
          <path d="M8 17 L10 9.5 H33 L39.5 17 Z" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.35" strokeLinejoin="round" />
          {/* Windows */}
          <rect x="12" y="11" width="7" height="4.8" rx="1" fill="#B9E3EA" stroke="#1C1B18" strokeWidth="1" />
          <rect x="21" y="11" width="6.5" height="4.8" rx="1" fill="#B9E3EA" stroke="#1C1B18" strokeWidth="1" />
          <path d="M29.5 11 H33 L36.8 15.8 H29.5 Z" fill="#B9E3EA" stroke="#1C1B18" strokeWidth="1" strokeLinejoin="round" />
          {/* Lower terracotta body */}
          <rect x="6" y="17" width="36" height="8.5" rx="3" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.35" />
          <line x1="7" y1="20.5" x2="41" y2="20.5" stroke="#FFFDF6" strokeWidth="1.3" />
          <circle cx="40" cy="21" r="1.4" fill="#F2B705" />
          {/* Wheels */}
          <circle cx="15" cy="26" r="3.8" fill="#1C1B18" />
          <circle cx="15" cy="26" r="1.6" fill="#FFFDF6" />
          <circle cx="34" cy="26" r="3.8" fill="#1C1B18" />
          <circle cx="34" cy="26" r="1.6" fill="#FFFDF6" />
        </svg>
      );
  }
}

/**
 * 3. UNIFIED PORTUGUESE BOMB AVATARS (10 custom vector emblems)
 * Backwards-compatible: accepts either emoji ('🐓','🥧',...) or slug ('galo','nata',...).
 */
export function BombAvatarIcon({ avatar = '🐓', size = 26, className = '' }) {
  const s = BASE_SVG_STYLE;
  const key = String(avatar || '🐓').trim();

  if (key === '🐓' || key === 'galo') {
    // Galo de Barcelos
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={s} aria-hidden="true">
        <circle cx="16" cy="16" r="14.5" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.3" />
        <path d="M13 8 C13.5 5.5 16.5 5.5 17 7.5 C18.5 6 21 7.2 19.5 10" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M10 23 C10 16 12 10 17.5 10 C20.5 10 22 12.5 21 16 C23.5 16.5 25 19.5 23 23.5 H10 Z" fill="#1C1B18" />
        <circle cx="16" cy="19.5" r="2.2" fill="#D95A36" />
        <circle cx="18.2" cy="12.8" r="1.1" fill="#FFFDF6" />
        <path d="M21 12.5 L24.5 13.8 L21 15 Z" fill="#F2B705" stroke="#1C1B18" strokeWidth="1" strokeLinejoin="round" />
      </svg>
    );
  }
  if (key === '🥧' || key === 'nata') {
    return <PastelDeNataLifeIcon alive size={size} className={className} />;
  }
  if (key === '🐟' || key === 'sardinha') {
    // Sardinha portuguesa
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={s} aria-hidden="true">
        <circle cx="16" cy="16" r="14.5" fill="#E2F4F6" stroke="#0F6B75" strokeWidth="1.3" />
        <path d="M8 16 L4.5 12 V20 Z" fill="#2A9D8F" stroke="#1C1B18" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M8 16 C12 10.5 22 10.5 27 16 C22 21.5 12 21.5 8 16 Z" fill="#5BA4B5" stroke="#1C1B18" strokeWidth="1.3" />
        <path d="M12 16.5 C15.5 19.5 21 19.5 25.5 16.5" fill="#FFFDF6" opacity="0.7" />
        <circle cx="22.5" cy="15" r="1.2" fill="#1C1B18" />
        <path d="M14 14 V18 M17.5 13.5 V18.5" stroke="#F2B705" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }
  if (key === '🚋' || key === 'eletrico') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={s} aria-hidden="true">
        <circle cx="16" cy="16" r="14.5" fill="#FDF3D7" stroke="#C78A14" strokeWidth="1.3" />
        <path d="M16 6 L13 9 H19 Z" stroke="#1C1B18" strokeWidth="1.2" />
        <rect x="8" y="9.5" width="16" height="7" rx="1.5" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.25" />
        <rect x="10.2" y="11" width="4.5" height="4" rx="0.8" fill="#8CD4DE" />
        <rect x="17.3" y="11" width="4.5" height="4" rx="0.8" fill="#8CD4DE" />
        <rect x="8" y="16.5" width="16" height="6.5" rx="1.5" fill="#F2B705" stroke="#1C1B18" strokeWidth="1.25" />
        <circle cx="12" cy="23.8" r="1.8" fill="#1C1B18" />
        <circle cx="20" cy="23.8" r="1.8" fill="#1C1B18" />
      </svg>
    );
  }
  if (key === '🏄' || key === 'nazare') {
    // Prancha Nazaré + onda
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={s} aria-hidden="true">
        <circle cx="16" cy="16" r="14.5" fill="#E2F4F6" stroke="#0F6B75" strokeWidth="1.3" />
        <ellipse cx="16" cy="15.5" rx="4.2" ry="9.5" transform="rotate(-18 16 15.5)" fill="#F2B705" stroke="#1C1B18" strokeWidth="1.3" />
        <line x1="13" y1="6.8" x2="19" y2="24.2" stroke="#D95A36" strokeWidth="1.4" />
        <path d="M6 22 Q11 18.5 16 22 T26 22" stroke="#0F6B75" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (key === '🎸' || key === 'fado') {
    // Guitarra Portuguesa
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={s} aria-hidden="true">
        <circle cx="16" cy="16" r="14.5" fill="#F7EFE4" stroke="#9A6B3F" strokeWidth="1.3" />
        <line x1="21.5" y1="7" x2="24.5" y2="10" stroke="#1C1B18" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="23" y1="8.5" x2="17" y2="14.5" stroke="#1C1B18" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="13.8" cy="18.2" r="6.6" fill="#D99B4E" stroke="#1C1B18" strokeWidth="1.3" />
        <circle cx="14.2" cy="17.8" r="2" fill="#1C1B18" />
      </svg>
    );
  }
  if (key === '🦊' || key === 'raposa') {
    return <FaunaIcon id="raposa" size={size} className={className} />;
  }
  if (key === '⛵' || key === 'caravela') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={s} aria-hidden="true">
        <circle cx="16" cy="16" r="14.5" fill="#EEF4F7" stroke="#0F6B75" strokeWidth="1.3" />
        <line x1="15.5" y1="6" x2="15.5" y2="20" stroke="#1C1B18" strokeWidth="1.4" />
        <path d="M15.5 7 C23 9.5 23.5 16 15.5 19 Z" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.25" />
        <path d="M18.2 11.5 V15.5 M16.4 13.5 H20" stroke="#D95A36" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M8.5 19.5 H23.5 L21 24.5 H11 Z" fill="#9A6B3F" stroke="#1C1B18" strokeWidth="1.25" strokeLinejoin="round" />
      </svg>
    );
  }
  if (key === '🏰' || key === 'castelo') {
    // Castelo português
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={s} aria-hidden="true">
        <circle cx="16" cy="16" r="14.5" fill="#F7EFE4" stroke="#9A6B3F" strokeWidth="1.3" />
        <path
          d="M9 23.5 V10 H12 V13 H14.5 V10 H17.5 V13 H20 V10 H23 V23.5 Z"
          fill="#E6DAC6"
          stroke="#1C1B18"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path d="M14 23.5 V18.5 C14 17.2 18 17.2 18 18.5 V23.5 Z" fill="#D95A36" stroke="#1C1B18" strokeWidth="1.2" />
      </svg>
    );
  }
  // 🍷 Vinho do Porto
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={s} aria-hidden="true">
      <circle cx="16" cy="16" r="14.5" fill="#FCEEE8" stroke="#9A3B4A" strokeWidth="1.3" />
      <path d="M11 8 H21 L19.8 14.5 C19.3 17.5 12.7 17.5 12.2 14.5 Z" fill="#FFFDF6" stroke="#1C1B18" strokeWidth="1.25" strokeLinejoin="round" />
      <path d="M12.2 12.2 H19.8 L19.3 14.5 C18.8 16.8 13.2 16.8 12.7 14.5 Z" fill="#9A2A3B" />
      <line x1="16" y1="17" x2="16" y2="23.5" stroke="#1C1B18" strokeWidth="1.4" />
      <line x1="12.5" y1="23.5" x2="19.5" y2="23.5" stroke="#1C1B18" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 4. UNIFIED PASTEL DE NATA LIFE TOKEN (Bomba Voltinha lives)
 */
export function PastelDeNataLifeIcon({ alive = true, size = 20, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      style={{ ...BASE_SVG_STYLE, opacity: alive ? 1 : 0.28, filter: alive ? 'none' : 'grayscale(1)' }}
      aria-hidden="true"
    >
      {/* Flaky pastry cup */}
      <path d="M5.5 14 L8.5 22.5 C11.5 24 16.5 24 19.5 22.5 L22.5 14 Z" fill="#C98A42" stroke="#1C1B18" strokeWidth="1.3" strokeLinejoin="round" />
      {/* Top golden custard oval */}
      <ellipse cx="14" cy="13.2" rx="9.2" ry="5.2" fill="#F2B705" stroke="#1C1B18" strokeWidth="1.3" />
      <ellipse cx="14" cy="13.2" rx="6.8" ry="3.4" fill="#FCE07A" />
      {/* Signature caramelized blister spots */}
      <ellipse cx="11.5" cy="12.6" rx="1.6" ry="0.9" fill="#8C4B1F" opacity="0.8" />
      <ellipse cx="16.4" cy="13.8" rx="1.9" ry="1" fill="#7A3E17" opacity="0.8" />
      <circle cx="14.5" cy="11.6" r="0.8" fill="#8C4B1F" opacity="0.7" />
    </svg>
  );
}

/**
 * 5. UNIFIED MINIMALIST EDITORIAL BOMB ICON (replaces 8-bit pixel bomb in BombFabOverlay)
 */
export function MinimalistBombIcon({ size = 40, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} style={BASE_SVG_STYLE} aria-hidden="true">
      {/* Curved fuse */}
      <path d="M23 11 C25 7.5 29.5 6.5 32.5 8.5" stroke="#FFFDF6" strokeWidth="2.2" strokeLinecap="round" />
      {/* Spark star */}
      <circle cx="33.5" cy="9" r="3.2" fill="#F2B705" />
      <circle cx="33.5" cy="9" r="1.4" fill="#FFFDF6" />
      {/* Collar */}
      <rect x="16.5" y="10.5" width="7" height="3.8" rx="1.2" fill="#E6DAC6" stroke="#1C1B18" strokeWidth="1.3" />
      {/* Bomb sphere */}
      <circle cx="19" cy="23.5" r="11.5" fill="#1C1B18" stroke="#FFFDF6" strokeWidth="1.3" />
      {/* Crisp highlight */}
      <path d="M13.5 18.5 C14.8 16.5 17 15.8 18.8 16.2" stroke="#FFFDF6" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
      {/* Terracotta accent band */}
      <circle cx="19" cy="23.5" r="3.6" fill="#E0633C" />
    </svg>
  );
}

/**
 * 6. OFFICIAL VOLTINHA BRAND MARK — Approved Famel XF-17 + cream V on azulejo blue
 */
export function VoltinhaLogoMark({ size = 36, className = '' }) {
  return (
    <img
      src="/images/voltinha-logo.png"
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

