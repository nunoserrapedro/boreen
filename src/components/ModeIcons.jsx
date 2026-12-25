import React from 'react';

/**
 * Custom minimalist Voltinha mode icons:
 * - SheepClassicIcon: friendly Portuguese sheep face (focinho) for Clássico
 * - SheepJovemIcon: same sheep wearing cool dark sunglasses for Jovem
 */
export function SheepClassicIcon({ size = 20, className = '' }) {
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
      <ellipse cx="5.2" cy="14" rx="3.4" ry="2" transform="rotate(-22 5.2 14)" fill="#3A3630" />
      <ellipse cx="22.8" cy="14" rx="3.4" ry="2" transform="rotate(22 22.8 14)" fill="#3A3630" />
      {/* Sheep face / muzzle */}
      <ellipse cx="14" cy="16.2" rx="7.6" ry="7.8" fill="#3A3630" />
      {/* Fluffy wool crown */}
      <circle cx="9.2" cy="8.8" r="3.4" fill="#F7F5F0" stroke="#3A3630" strokeWidth="1.2" />
      <circle cx="14" cy="7.2" r="3.8" fill="#F7F5F0" stroke="#3A3630" strokeWidth="1.2" />
      <circle cx="18.8" cy="8.8" r="3.4" fill="#F7F5F0" stroke="#3A3630" strokeWidth="1.2" />
      <circle cx="11.5" cy="9.4" r="2.7" fill="#F7F5F0" />
      <circle cx="16.5" cy="9.4" r="2.7" fill="#F7F5F0" />
      {/* Friendly eyes */}
      <circle cx="11.1" cy="15.2" r="1.25" fill="#F7F5F0" />
      <circle cx="16.9" cy="15.2" r="1.25" fill="#F7F5F0" />
      <circle cx="11.4" cy="14.9" r="0.45" fill="#1C1B18" />
      <circle cx="17.2" cy="14.9" r="0.45" fill="#1C1B18" />
      {/* Cute sheep snout (focinho) */}
      <path
        d="M12.3 19.2 L14 20.5 L15.7 19.2 M14 20.5 V21.8"
        stroke="#F7F5F0"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SheepJovemIcon({ size = 20, className = '' }) {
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
      <ellipse cx="5.2" cy="14" rx="3.4" ry="2" transform="rotate(-22 5.2 14)" fill="#3A3630" />
      <ellipse cx="22.8" cy="14" rx="3.4" ry="2" transform="rotate(22 22.8 14)" fill="#3A3630" />
      {/* Sheep face / muzzle */}
      <ellipse cx="14" cy="16.2" rx="7.6" ry="7.8" fill="#3A3630" />
      {/* Fluffy wool crown */}
      <circle cx="9.2" cy="8.8" r="3.4" fill="#F7F5F0" stroke="#3A3630" strokeWidth="1.2" />
      <circle cx="14" cy="7.2" r="3.8" fill="#F7F5F0" stroke="#3A3630" strokeWidth="1.2" />
      <circle cx="18.8" cy="8.8" r="3.4" fill="#F7F5F0" stroke="#3A3630" strokeWidth="1.2" />
      <circle cx="11.5" cy="9.4" r="2.7" fill="#F7F5F0" />
      <circle cx="16.5" cy="9.4" r="2.7" fill="#F7F5F0" />
      {/* Cool dark sunglasses (óculos escuros) */}
      <rect x="7.4" y="13.2" width="5.7" height="3.8" rx="1.2" fill="#0B0B0A" stroke="#E0633C" strokeWidth="0.9" />
      <rect x="14.9" y="13.2" width="5.7" height="3.8" rx="1.2" fill="#0B0B0A" stroke="#E0633C" strokeWidth="0.9" />
      <line x1="13.1" y1="14.6" x2="14.9" y2="14.6" stroke="#E0633C" strokeWidth="1.1" />
      {/* Crisp lens glint */}
      <line x1="8.7" y1="14.2" x2="10.1" y2="15.7" stroke="#FFFFFF" strokeWidth="0.85" strokeLinecap="round" opacity="0.85" />
      <line x1="16.2" y1="14.2" x2="17.6" y2="15.7" stroke="#FFFFFF" strokeWidth="0.85" strokeLinecap="round" opacity="0.85" />
      {/* Cool sheep snout + slight smirk */}
      <path
        d="M12.4 19.6 L14 20.7 L16 19.3"
        stroke="#F7F5F0"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
