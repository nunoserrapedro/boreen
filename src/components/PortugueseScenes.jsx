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
  vespa: '/images/sprites/veh_famel_rider.png',
  '2cv': '/images/sprites/veh_2cv.png?v=1',
  casal_boss: '/images/sprites/veh_casal_boss.png?v=1',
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
  onOpenGarage,
}) {
  const isGameplay = variant === 'gameplay';
  const isPlay = variant === 'play';
  const clampedKm = Math.max(0, Math.min(700, Number(km || 0)));
  const animatedKm = useAnimatedNumber(clampedKm, 550);
  const pct = Math.max(0, Math.min(100, (clampedKm / 700) * 100));
  const riderPct = isPlay ? Math.max(10, Math.min(90, pct)) : 22;
  const vehicleSrc = SCENE_VEHICLES[avatarId] || '/images/sprites/veh_famel_rider.png';
  const stops = Array.isArray(landmarks) ? landmarks.slice(0, 5) : [];

  if (isGameplay) {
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
          <div className="pt-gameplay-rider-wrap" style={{ left: `${Math.max(8, Math.min(92, pct))}%` }}>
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
      <div className={`pt-png-banner-slot pt-merged-road-stage ${isPlay ? 'pt-png-banner-play' : 'pt-png-banner-hero'}`}>
        <img
          src="/images/banners/hoje-road-clean.jpg?v=3"
          alt="Estrada costeira portuguesa com Farol do Cabo da Roca"
          className="pt-png-banner-img"
          loading="eager"
        />
        {onOpenGarage ? (
          <button
            type="button"
            className={`pt-merged-road-vehicle-btn ${avatarId === 'vespa' ? 'is-rider' : ''}`}
            style={{ left: `${riderPct}%` }}
            onClick={onOpenGarage}
            title="Abrir Garagem para trocar de veículo"
            aria-label="Abrir Garagem para trocar de veículo"
          >
            <img
              src={vehicleSrc}
              alt=""
              width={64}
              height={64}
              className={`pt-pixel-sprite pt-merged-road-vehicle ${avatarId === 'vespa' ? 'is-rider' : ''}`}
              aria-hidden="true"
            />
          </button>
        ) : (
          <img
            src={vehicleSrc}
            alt=""
            width={64}
            height={64}
            className={`pt-pixel-sprite pt-merged-road-vehicle ${avatarId === 'vespa' ? 'is-rider' : ''}`}
            style={{ left: `${riderPct}%` }}
            aria-hidden="true"
          />
        )}
        {isPlay && (
          <div className="pt-merged-progress-track" aria-hidden="true">
            <div className="pt-merged-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>

      {isPlay && stops.length > 0 && (
        <div className="pt-merged-towns-line" aria-label="Terras do percurso de hoje">
          {stops.map((lm, idx) => {
            const reached = clampedKm >= (lm.km || 0) && (clampedKm > 0 || idx === 0);
            return (
              <React.Fragment key={lm.name || idx}>
                {idx > 0 && <span className="pt-merged-town-sep" aria-hidden="true">·</span>}
                <span className={`pt-merged-town ${reached ? 'reached' : ''}`}>
                  {lm.name}
                </span>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function BombRooftopScene() {
  return <PngBannerSlot src="/images/banners/bomba.jpg" alt="Telhados de Lisboa ao entardecer com elétrico amarelo" className="pt-png-banner-slim pt-png-banner-bomba" />;
}

export function DouroRankingScene() {
  return <PngBannerSlot src="/images/banners/ranking.jpg" alt="Socalcos do Vale do Douro com barco Rabelo" className="pt-png-banner-slim" />;
}

export function LighthouseArchiveScene() {
  return <PngBannerSlot src="/images/banners/arquivo.jpg" alt="Costa portuguesa com duas casinhas às riscas" className="pt-png-banner-slim" />;
}
