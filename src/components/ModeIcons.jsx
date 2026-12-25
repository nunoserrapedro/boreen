import React from 'react';

/**
 * Custom minimalist Voltinha mode icons (high-contrast on both Light & Dark themes):
 * - SheepClassicIcon: friendly Portuguese sheep face (focinho) for Clássico
 * - SheepJovemIcon: same sheep wearing cool dark sunglasses for Jovem
 */
export function SheepClassicIcon({ size = 22, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' }}
    >
      {/* Floppy ears (warm cream with dark outline for visibility in both light & dark modes) */}
      <ellipse cx="4.8" cy="14" rx="3.4" ry="2.1" transform="rotate(-22 4.8 14)" fill="#E6DAC6" stroke="#1C1B18" strokeWidth="1.2" />
      <ellipse cx="23.2" cy="14" rx="3.4" ry="2.1" transform="rotate(22 23.2 14)" fill="#E6DAC6" stroke="#1C1B18" strokeWidth="1.2" />
      {/* Sheep face / muzzle */}
      <ellipse cx="14" cy="16.4" rx="7.6" ry="7.6" fill="#F2E8D8" stroke="#1C1B18" strokeWidth="1.25" />
      {/* Fluffy white wool crown */}
      <circle cx="9.1" cy="8.6" r="3.4" fill="#FFFFFF" stroke="#1C1B18" strokeWidth="1.15" />
      <circle cx="14" cy="7" r="3.8" fill="#FFFFFF" stroke="#1C1B18" strokeWidth="1.15" />
      <circle cx="18.9" cy="8.6" r="3.4" fill="#FFFFFF" stroke="#1C1B18" strokeWidth="1.15" />
      <circle cx="11.5" cy="9.2" r="2.8" fill="#FFFFFF" />
      <circle cx="16.5" cy="9.2" r="2.8" fill="#FFFFFF" />
      {/* Friendly dark eyes */}
      <circle cx="11.1" cy="15.2" r="1.3" fill="#1C1B18" />
      <circle cx="16.9" cy="15.2" r="1.3" fill="#1C1B18" />
      <circle cx="10.7" cy="14.7" r="0.45" fill="#FFFFFF" />
      <circle cx="16.5" cy="14.7" r="0.45" fill="#FFFFFF" />
      {/* Cute sheep snout (focinho) */}
      <path
        d="M12.2 19.1 L14 20.4 L15.8 19.1 M14 20.4 V21.7"
        stroke="#1C1B18"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SheepJovemIcon({ size = 22, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' }}
    >
      {/* Floppy ears */}
      <ellipse cx="4.8" cy="14" rx="3.4" ry="2.1" transform="rotate(-22 4.8 14)" fill="#E6DAC6" stroke="#1C1B18" strokeWidth="1.2" />
      <ellipse cx="23.2" cy="14" rx="3.4" ry="2.1" transform="rotate(22 23.2 14)" fill="#E6DAC6" stroke="#1C1B18" strokeWidth="1.2" />
      {/* Sheep face / muzzle */}
      <ellipse cx="14" cy="16.4" rx="7.6" ry="7.6" fill="#F2E8D8" stroke="#1C1B18" strokeWidth="1.25" />
      {/* Fluffy white wool crown */}
      <circle cx="9.1" cy="8.6" r="3.4" fill="#FFFFFF" stroke="#1C1B18" strokeWidth="1.15" />
      <circle cx="14" cy="7" r="3.8" fill="#FFFFFF" stroke="#1C1B18" strokeWidth="1.15" />
      <circle cx="18.9" cy="8.6" r="3.4" fill="#FFFFFF" stroke="#1C1B18" strokeWidth="1.15" />
      <circle cx="11.5" cy="9.2" r="2.8" fill="#FFFFFF" />
      <circle cx="16.5" cy="9.2" r="2.8" fill="#FFFFFF" />
      {/* Cool dark wayfarer sunglasses (óculos escuros) */}
      <rect x="7.1" y="13" width="6" height="4.1" rx="1.2" fill="#111110" stroke="#E0633C" strokeWidth="1" />
      <rect x="14.9" y="13" width="6" height="4.1" rx="1.2" fill="#111110" stroke="#E0633C" strokeWidth="1" />
      <line x1="13.1" y1="14.6" x2="14.9" y2="14.6" stroke="#E0633C" strokeWidth="1.2" />
      {/* Crisp lens glint */}
      <line x1="8.6" y1="14.1" x2="10.2" y2="15.8" stroke="#FFFFFF" strokeWidth="0.95" strokeLinecap="round" opacity="0.9" />
      <line x1="16.4" y1="14.1" x2="18" y2="15.8" stroke="#FFFFFF" strokeWidth="0.95" strokeLinecap="round" opacity="0.9" />
      {/* Cool sheep snout + confident smirk */}
      <path
        d="M12.3 19.6 L14 20.7 L16.2 19.1"
        stroke="#1C1B18"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
