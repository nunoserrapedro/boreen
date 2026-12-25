import React, { useState } from 'react';
import { createPortal } from 'react-dom';

const PIXEL_DEBRIS = [
  { dx: '-42vw', dy: '-26vh', rot: '-220deg', color: '#FFD21E', size: 18, delay: 0 },
  { dx: '38vw', dy: '-28vh', rot: '240deg', color: '#FF5449', size: 20, delay: 10 },
  { dx: '-46vw', dy: '14vh', rot: '-180deg', color: '#FF8C1A', size: 16, delay: 20 },
  { dx: '44vw', dy: '18vh', rot: '190deg', color: '#FFD21E', size: 18, delay: 15 },
  { dx: '-26vw', dy: '-38vh', rot: '-300deg', color: '#E11D48', size: 20, delay: 5 },
  { dx: '24vw', dy: '-40vh', rot: '290deg', color: '#FFF066', size: 16, delay: 25 },
  { dx: '-36vw', dy: '38vh', rot: '-260deg', color: '#FF5449', size: 18, delay: 15 },
  { dx: '34vw', dy: '42vh', rot: '210deg', color: '#FF8C1A', size: 20, delay: 10 },
  { dx: '0vw', dy: '-44vh', rot: '180deg', color: '#FFFFFF', size: 14, delay: 0 },
  { dx: '-14vw', dy: '46vh', rot: '-190deg', color: '#FFD21E', size: 16, delay: 20 },
  { dx: '16vw', dy: '48vh', rot: '250deg', color: '#E11D48', size: 15, delay: 5 },
  { dx: '-54vw', dy: '-6vh', rot: '-320deg', color: '#111827', size: 14, delay: 30 },
  { dx: '52vw', dy: '-4vh', rot: '310deg', color: '#111827', size: 14, delay: 25 },
  { dx: '-20vw', dy: '-18vh', rot: '-140deg', color: '#FFF066', size: 22, delay: 0 },
  { dx: '18vw', dy: '-16vh', rot: '150deg', color: '#FF6B2B', size: 22, delay: 0 },
  { dx: '-24vw', dy: '22vh', rot: '-210deg', color: '#FFFFFF', size: 15, delay: 15 },
  { dx: '22vw', dy: '24vh', rot: '200deg', color: '#FFD21E', size: 17, delay: 10 },
  { dx: '-64vw', dy: '28vh', rot: '-270deg', color: '#FF5449', size: 16, delay: 35 },
  { dx: '-58vw', dy: '-34vh', rot: '-240deg', color: '#FFD21E', size: 14, delay: 30 },
  { dx: '-48vw', dy: '52vh', rot: '-180deg', color: '#FF8C1A', size: 16, delay: 20 },
  { dx: '-8vw', dy: '62vh', rot: '-160deg', color: '#E11D48', size: 18, delay: 25 },
  { dx: '-30vw', dy: '58vh', rot: '-290deg', color: '#FFF066', size: 15, delay: 30 },
  { dx: '-70vw', dy: '4vh', rot: '-340deg', color: '#FFFFFF', size: 14, delay: 40 },
  { dx: '-12vw', dy: '-26vh', rot: '120deg', color: '#111827', size: 12, delay: 20 },
  { dx: '12vw', dy: '34vh', rot: '-130deg', color: '#111827', size: 13, delay: 18 },
  { dx: '-34vw', dy: '-8vh', rot: '200deg', color: '#FF3B30', size: 19, delay: 8 },
  { dx: '-44vw', dy: '30vh', rot: '-250deg', color: '#FFD21E', size: 15, delay: 22 },
  { dx: '-20vw', dy: '42vh', rot: '260deg', color: '#FF6B2B', size: 18, delay: 12 },
];

function playExplosionSound(enabled) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // 1. Sub-bass punch drop
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    oscGain.gain.setValueAtTime(0.32, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.48);

    // 2. Filtered noise blast
    const bufferSize = Math.floor(ctx.sampleRate * 0.52);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.35);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.5);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.45, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.54);

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 650);
  } catch {
    // AudioContext blocked or unavailable
  }
}

/**
 * Floating animated pixel-art Bomb circle overlay.
 * Tapping triggers a full-screen arcade explosion (screen shake, flash,
 * multi-ring shockwave, 28 flying pixel debris blocks, BOOM! stamp & boom audio)
 * before launching Bomba Voltinha!
 */
export default function BombFabOverlay({ onLaunch, soundEnabled = true }) {
  const [explosion, setExplosion] = useState(null);

  function handleTap(e) {
    if (explosion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2);
    const y = Math.round(rect.top + rect.height / 2);

    setExplosion({ x, y });
    playExplosionSound(soundEnabled);

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([45, 25, 95]);
      } catch {
        // ignore
      }
    }

    document.body.classList.add('bomb-screen-shake');
    setTimeout(() => {
      document.body.classList.remove('bomb-screen-shake');
    }, 500);

    setTimeout(() => {
      onLaunch?.();
      setExplosion(null);
    }, 640);
  }

  return (
    <>
      <div className={`bomb-fab-wrap ${explosion ? 'is-exploding' : ''}`}>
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

          {!explosion && <span className="bomb-fab-badge">NOVO</span>}
        </button>
      </div>

      {explosion &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="bomb-fullscreen-blast" aria-hidden="true">
            <div className="bomb-screen-flash" />
            <div
              className="bomb-origin-burst"
              style={{ left: `${explosion.x}px`, top: `${explosion.y}px` }}
            >
              <span className="bomb-ring-mega bomb-ring-1" />
              <span className="bomb-ring-mega bomb-ring-2" />
              <span className="bomb-ring-mega bomb-ring-3" />
              {PIXEL_DEBRIS.map((p, idx) => (
                <span
                  key={idx}
                  className="bomb-debris-pixel"
                  style={{
                    '--dx': p.dx,
                    '--dy': p.dy,
                    '--rot': p.rot,
                    background: p.color,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    animationDelay: `${p.delay}ms`,
                  }}
                />
              ))}
            </div>
            <div className="bomb-mega-boom">💥 BOOM!</div>
          </div>,
          document.body
        )}
    </>
  );
}
