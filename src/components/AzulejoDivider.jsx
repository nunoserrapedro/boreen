import React from 'react';

/**
 * Subtle hand-crafted traditional Portuguese cobalt azulejo divider motif.
 */
export default function AzulejoDivider({ label = '' }) {
  return (
    <div className="azulejo-divider" aria-hidden={!label}>
      <span className="azulejo-line" />
      <svg width="26" height="26" viewBox="0 0 26 26" className="azulejo-tile-icon" aria-hidden="true">
        <rect x="2" y="2" width="22" height="22" rx="4" fill="#FFFDF9" stroke="#1E4D7B" strokeWidth="1.4" />
        <path d="M13 5 L16 10 L21 13 L16 16 L13 21 L10 16 L5 13 L10 10 Z" fill="#1E4D7B" fillOpacity="0.88" />
        <circle cx="13" cy="13" r="2.3" fill="#D49B35" />
        <circle cx="5.5" cy="5.5" r="1.1" fill="#1E4D7B" />
        <circle cx="20.5" cy="5.5" r="1.1" fill="#1E4D7B" />
        <circle cx="5.5" cy="20.5" r="1.1" fill="#1E4D7B" />
        <circle cx="20.5" cy="20.5" r="1.1" fill="#1E4D7B" />
      </svg>
      {label && <span className="azulejo-divider-label">{label}</span>}
      <span className="azulejo-line" />
    </div>
  );
}
