import React, { useState } from 'react';
import { useAnimatedNumber } from './CelebrationBurst.jsx';

/**
 * PNG-only banner slots — ZERO CSS/SVG/rectangle drawn illustrations.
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
  classic: '/images/sprites/veh_classic.png?v=3',
  tram28: '/images/sprites/veh_tram28.png?v=3',
  vespa: '/images/sprites/veh_famel.png?v=3',
  cestos: '/images/sprites/veh_cestos.png?v=3',
  umm: '/images/sprites/veh_umm.png?v=3',
  f1: '/images/sprites/veh_fafe.png?v=3',
  caravela: '/images/sprites/veh_caravela.png?v=3',
  rocket: '/images/sprites/veh_santacruz.png?v=3',
};

export function PortugueseRoadScene({
  km = 0,
  stepLabel = '',
  routeName = '',
  landmarks = [],
  isDriving = false,
  lastDeltaKm = 0,
  variant = 'play',
  avatarId = 'vespa',
}) {
  const isGameplay = variant === 'gameplay';
  const isPlay = variant === 'play';
  const clampedKm = Math.max(0, Math.min(700, Number(km || 0)));
  const animatedKm = useAnimatedNumber(clampedKm, 550);
  const pct = Math.max(0, Math.min(100, (clampedKm / 700) * 100));
  const riderPct = Math.max(8, Math.min(92, pct));
  const vehicleSrc = SCENE_VEHICLES[avatarId] || '/images/sprites/veh_famel.png';

  if (isGameplay) {
    const stops = Array.isArray(landmarks) ? landmarks.slice(0, 5) : [];
    const nextStop = stops.find((lm) => clampedKm < (lm.km || 0));
    return (
      <section
        className={`pt-gameplay-road ${isDriving ? 'is-driving' : 'is-advancing'}`}
        aria-label={`Estrada ${routeName || 'da Voltinha'}: ${clampedKm} de 700 km`}
      >
        <div className="pt-gameplay-road-head">
          <span className="pt-gameplay-road-title">
            {routeName || 'Percurso de hoje'}
            {nextStop ? ` · próx. ${nextStop.name}` : ''}
          </span>
          <span className="pt-gameplay-road-km-group">
            {lastDeltaKm > 0 && (
              <span
                key={`${clampedKm}-${lastDeltaKm}`}
                className={`pt-km-delta-inline ${lastDeltaKm >= 75 ? 'rare' : ''}`}
              >
                +{lastDeltaKm} km
              </span>
            )}
            <span className="pt-gameplay-road-km">
              {animatedKm} <span className="pt-gameplay-road-max">/ 700 km</span>
            </span>
          </span>
        </div>

        <div className="pt-gameplay-stage">
          {/* Pixel vehicle riding along the road and advancing after each answer */}
          <div className="pt-gameplay-rider-wrap" style={{ left: `${riderPct}%` }}>
            <img
              src={vehicleSrc}
              alt=""
              width={64}
              height={64}
              className={`pt-pixel-sprite pt-gameplay-rider ${isDriving ? 'riding' : ''}`}
              aria-hidden="true"
            />
          </div>

          {/* Pixel finish flag */}
          <img
            src="/images/sprites/ico_flag.png"
            alt=""
            width={32}
            height={32}
            className="pt-pixel-sprite pt-gameplay-flag"
            aria-hidden="true"
          />

          {/* Asphalt road strip with moving dashes and progress fill */}
          <div className="pt-gameplay-asphalt">
            <div className="pt-gameplay-asphalt-fill" style={{ width: `${pct}%` }} />
            <div className="pt-gameplay-dashes" aria-hidden="true" />
            {stops.map((lm, idx) => {
              const stopPct = Math.max(4, Math.min(96, ((lm.km || idx * 175) / 700) * 100));
              const reached = clampedKm >= (lm.km || 0) && (clampedKm > 0 || idx === 0);
              return (
                <span
                  key={lm.name || idx}
                  className={`pt-gameplay-milestone ${reached ? 'reached' : ''}`}
                  style={{ left: `${stopPct}%` }}
                  title={`${lm.name} (${lm.km} km)`}
                />
              );
            })}
          </div>
        </div>

        <div className="pt-indie-scale">
          <span>{stops[0]?.name || '0 km'}</span>
          {stepLabel && <span className="pt-indie-scale-mid">{stepLabel}</span>}
          <span>{stops[stops.length - 1]?.name || '700 km'}</span>
        </div>
      </section>
    );
  }

  return (
    <div className="pt-png-road-wrap">
      <PngBannerSlot
        src="/images/banners/hoje.jpg?v=2"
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
