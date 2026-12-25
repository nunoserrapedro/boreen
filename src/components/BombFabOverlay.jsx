import React, { useState } from 'react';
import { playChime } from '../utils/sound.js';

const PIXEL_PARTICLES = [
  { dx: '-76px', dy: '-56px', color: '#FFD21E', size: 10 },
  { dx: '74px', dy: '-58px', color: '#FF5449', size: 11 },
  { dx: '-84px', dy: '14px', color: '#FF8C1A', size: 9 },
  { dx: '86px', dy: '16px', color: '#FFD21E', size: 10 },
  { dx: '-46px', dy: '-84px', color: '#FF3B30', size: 10 },
  { dx: '44px', dy: '-86px', color: '#FFF066', size: 9 },
  { dx: '-58px', dy: '62px', color: '#FF5449', size: 9 },
  { dx: '60px', dy: '60px', color: '#FF8C1A', size: 10 },
  { dx: '0px', dy: '-92px', color: '#FFFFFF', size: 8 },
  { dx: '-24px', dy: '78px', color: '#FFD21E', size: 9 },
  { dx: '28px', dy: '76px', color: '#FF3B30', size: 8 },
  { dx: '0px', dy: '0px', color: '#FFF066', size: 15 },
];

/**
 * Floating animated pixel-art Bomb circle overlay.
 * Tapping it triggers a retro pixel explosion before launching Bomba Voltinha!
 */
export default function BombFabOverlay({ onLaunch, soundEnabled = true }) {
  const [exploding, setExploding] = useState(false);

  function handleTap() {
    if (exploding) return;
    setExploding(true);
    playChime(100, soundEnabled);
    setTimeout(() => {
      onLaunch?.();
      setExploding(false);
    }, 460);
  }

  return (
    <div className={`bomb-fab-wrap ${exploding ? 'is-exploding' : ''}`}>
      <button
        type="button"
        className="bomb-fab-btn"
        onClick={handleTap}
        aria-label="Jogar Bomba Voltinha (Novo modo)"
        title="💣 Novo: Jogar Bomba Voltinha!"
      >
        {/* Pixel-art Bomb SVG */}
        <svg
          viewBox="0 0 24 24"
          width="48"
          height="48"
          shapeRendering="crispEdges"
          aria-hidden="true"
          className="bomb-pixel-svg"
        >
          {/* Fuse stem */}
          <rect x="11" y="4" width="2" height="2" fill="#E6C29F" />
          <rect x="13" y="2" width="2" height="2" fill="#E6C29F" />
          {/* Animated pixel spark */}
          <g className="bomb-pixel-spark">
            <rect x="15" y="1" width="2" height="2" fill="#FFD21E" />
            <rect x="17" y="0" width="2" height="2" fill="#FF5449" />
            <rect x="16" y="3" width="2" height="2" fill="#FFFFFF" />
          </g>
          {/* Bomb cap */}
          <rect x="9" y="6" width="6" height="2" fill="#475569" />
          {/* Bomb body (pixel circle) */}
          <rect x="7" y="8" width="10" height="2" fill="#111827" />
          <rect x="5" y="10" width="14" height="2" fill="#111827" />
          <rect x="4" y="12" width="16" height="5" fill="#111827" />
          <rect x="5" y="17" width="14" height="2" fill="#111827" />
          <rect x="7" y="19" width="10" height="2" fill="#111827" />
          {/* Pixel specular shine */}
          <rect x="7" y="11" width="2" height="2" fill="#FFFFFF" />
          <rect x="6" y="13" width="2" height="2" fill="#94A3B8" />
          {/* Subtle red hot glow on bottom right */}
          <rect x="15" y="16" width="2" height="2" fill="#FF5449" />
        </svg>

        {!exploding && <span className="bomb-fab-badge">NOVO</span>}

        {exploding && (
          <>
            <span className="bomb-shockwave" aria-hidden="true" />
            <span className="bomb-boom-text" aria-hidden="true">BOOM!</span>
            {PIXEL_PARTICLES.map((p, idx) => (
              <span
                key={idx}
                className="bomb-pixel-particle"
                aria-hidden="true"
                style={{
                  '--dx': p.dx,
                  '--dy': p.dy,
                  background: p.color,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                }}
              />
            ))}
          </>
        )}
      </button>
    </div>
  );
}
