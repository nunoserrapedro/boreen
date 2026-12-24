import React, { useEffect, useState } from 'react';

const CONFETTI_COLORS_BY_TIER = {
  100: ['#FFD21E', '#FF5449', '#0F7B82', '#FFFFFF', '#F4B942', '#11B5AE'],
  75: ['#11B5AE', '#FFD21E', '#0F5E63', '#FFFFFF', '#5EEAD4'],
  55: ['#2B805F', '#F4B942', '#A7F3D0', '#FFFFFF'],
};

const PARTICLES = [
  { tx: '-140px', ty: '-85px', rot: '220deg' },
  { tx: '-110px', ty: '-120px', rot: '-180deg' },
  { tx: '-70px', ty: '-130px', rot: '140deg' },
  { tx: '-30px', ty: '-145px', rot: '-260deg' },
  { tx: '25px', ty: '-140px', rot: '290deg' },
  { tx: '72px', ty: '-125px', rot: '-150deg' },
  { tx: '115px', ty: '-105px', rot: '210deg' },
  { tx: '148px', ty: '-75px', rot: '-240deg' },
  { tx: '-155px', ty: '-25px', rot: '170deg' },
  { tx: '155px', ty: '-20px', rot: '-190deg' },
  { tx: '-120px', ty: '35px', rot: '250deg' },
  { tx: '125px', ty: '40px', rot: '-210deg' },
  { tx: '-85px', ty: '-55px', rot: '310deg' },
  { tx: '88px', ty: '-58px', rot: '-300deg' },
  { tx: '-42px', ty: '-95px', rot: '185deg' },
  { tx: '46px', ty: '-92px', rot: '-175deg' },
  { tx: '-15px', ty: '-65px', rot: '120deg' },
  { tx: '18px', ty: '-72px', rot: '-130deg' },
];

/**
 * Arcade celebration particle burst rendered when a player hits a rare sighting (55, 75, or 100 km).
 */
export function CelebrationBurst({ km = 0 }) {
  if (km < 55) return null;
  const palette = CONFETTI_COLORS_BY_TIER[km] || CONFETTI_COLORS_BY_TIER[55];
  const count = km >= 100 ? PARTICLES.length : km >= 75 ? 14 : 10;

  return (
    <div className="celebration-burst" aria-hidden="true">
      {PARTICLES.slice(0, count).map((p, idx) => (
        <span
          key={idx}
          className="confetti-piece"
          style={{
            background: palette[idx % palette.length],
            '--tx': p.tx,
            '--ty': p.ty,
            '--rot': p.rot,
            animationDelay: `${(idx % 4) * 35}ms`,
            borderRadius: idx % 3 === 0 ? '50%' : '2px',
          }}
        />
      ))}
    </div>
  );
}

/**
 * Smooth arcade odometer roll-up hook for km score readouts.
 */
export function useAnimatedNumber(target, durationMs = 520) {
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    const startVal = display;
    const diff = target - startVal;
    if (diff === 0) return;

    let rafId = 0;
    const t0 = performance.now();
    function tick(now) {
      const p = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(startVal + diff * eased));
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      }
    }
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  return display;
}
