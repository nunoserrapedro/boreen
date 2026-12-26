import React, { useState } from 'react';

/**
 * PNG-only banner slots — ZERO CSS/SVG/rectangle drawn illustrations.
 * Renders the user-provided PNG once uploaded under /public/images/banners/*.png;
 * until then, keeps a clean, calm empty space (zero fake SVG art).
 */
function PngBannerSlot({ src, alt, className = '' }) {
  const [missing, setMissing] = useState(false);
  if (missing) return null;
  return (
    <div className={`pt-png-banner-slot ${className}`}>
      <img
        src={src}
        alt={alt}
        className="pt-png-banner-img pt-banner-drift"
        loading="eager"
        onError={() => setMissing(true)}
      />
    </div>
  );
}

const SCENE_VEHICLES = {
  classic: '/images/sprites/veh_famel.png',
  tram28: '/images/sprites/veh_tram28.png',
  vespa: '/images/sprites/veh_famel.png',
  umm: '/images/sprites/veh_umm.png',
  f1: '/images/sprites/veh_fafe.png',
  caravela: '/images/sprites/veh_caravela.png',
  rocket: '/images/sprites/veh_passarola.png',
};

export function PortugueseRoadScene({ km = 0, stepLabel = '', variant = 'play', avatarId = 'vespa' }) {
  const isPlay = variant === 'play';
  const clampedKm = Math.max(0, Math.min(700, Number(km || 0)));
  const pct = Math.max(0, Math.min(100, (clampedKm / 700) * 100));
  const riderPct = Math.max(8, Math.min(92, pct));
  const vehicleSrc = SCENE_VEHICLES[avatarId] || '/images/sprites/veh_famel.png';

  return (
    <div className="pt-png-road-wrap">
      <PngBannerSlot
        src="/images/banners/hoje.jpg"
        alt="Estrada costeira portuguesa com Famel XF-17 e farol"
        className={isPlay ? 'pt-png-banner-play' : 'pt-png-banner-hero'}
      />
      {isPlay && (
        <div className="pt-clean-progress pt-clean-progress-with-rider">
          <div className="pt-progress-rider-track" aria-hidden="true">
            <img
              src={vehicleSrc}
              alt=""
              width={64}
              height={64}
              className="pt-pixel-sprite pt-progress-rider"
              style={{ left: `${riderPct}%` }}
            />
          </div>
          <div className="pt-clean-progress-track">
            <div className="pt-clean-progress-fill" style={{ width: `${pct}%` }} />
          </div>
          <div className="pt-indie-scale">
            <span>0 km</span>
            {stepLabel && <span className="pt-indie-scale-mid">{stepLabel}</span>}
            <span>700 km</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function BombRooftopScene() {
  return <PngBannerSlot src="/images/banners/bomba.jpg" alt="Telhados de Lisboa ao entardecer com elétrico amarelo" className="pt-png-banner-slim" />;
}

export function DouroRankingScene() {
  return <PngBannerSlot src="/images/banners/ranking.jpg" alt="Socalcos do Vale do Douro com barco Rabelo" className="pt-png-banner-slim" />;
}

export function LighthouseArchiveScene() {
  return <PngBannerSlot src="/images/banners/arquivo.jpg" alt="Costa portuguesa com duas casinhas às riscas" className="pt-png-banner-slim" />;
}
