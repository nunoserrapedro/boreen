import React from 'react';
import { getRouteById } from '../data/routes.js';
import { useAnimatedNumber } from './CelebrationBurst.jsx';

const ROUTE_VEHICLE_SPRITES = {
  classic: '/images/sprites/veh_classic.png?v=3',
  tram28: '/images/sprites/veh_tram28.png?v=3',
  vespa: '/images/sprites/veh_famel.png?v=3',
  '2cv': '/images/sprites/veh_2cv.png?v=1',
  casal_boss: '/images/sprites/veh_casal_boss.png?v=1',
  cestos: '/images/sprites/veh_cestos.png?v=3',
  umm: '/images/sprites/veh_umm.png?v=3',
  f1: '/images/sprites/veh_fafe.png?v=3',
  caravela: '/images/sprites/veh_caravela.png?v=3',
  rocket: '/images/sprites/veh_santacruz.png?v=3',
};

/**
 * Clean horizontal asphalt road progress block for "Percurso de hoje".
 * Displays route title + km pill, asphalt road with one dot per stop at its real km position,
 * full-size 64×64 Famel XF-17 (or equipped vehicle), finish flag, and only start / next stop / finish below.
 */
export default function PortugalRouteMap({ routeId, km = 0, avatarId = 'vespa' }) {
  const route = getRouteById(routeId);
  const landmarks = route.landmarks || [];
  const startStop = landmarks[0];
  const endStop = landmarks[landmarks.length - 1];
  const startName = startStop?.name || 'Partida';
  const endName = endStop?.name || 'Chegada';
  const maxKm = endStop?.km || 700;
  const clampedKm = Math.max(0, Math.min(maxKm, Number(km || 0)));
  const animatedKm = useAnimatedNumber(clampedKm, 500);
  const hasPlayed = clampedKm > 0;
  const fillPct = Math.max(0, Math.min(100, (clampedKm / maxKm) * 100));
  const riderPct = Math.max(11, Math.min(89, fillPct));
  const vehicleSrc = ROUTE_VEHICLE_SPRITES[avatarId] || '/images/sprites/veh_famel.png';

  // Next upcoming intermediate stop (or arrival if near end)
  const nextStop =
    landmarks.find((lm, idx) => idx > 0 && (lm.km || 0) > clampedKm) ||
    landmarks[Math.min(1, landmarks.length - 1)];

  return (
    <div className="pt-hroad" aria-label={`Percurso ${route.name}: ${clampedKm} de ${maxKm} km`}>
      <div className="pt-hroad-head">
        <span className="pt-hroad-name">{route.name}</span>
        <span className="pt-hroad-pill">
          {animatedKm} / {maxKm} km
        </span>
      </div>

      <div className="pt-hroad-stage">
        <div className="pt-hroad-rider-wrap" style={{ left: `${riderPct}%` }}>
          {hasPlayed && <span className="pt-hroad-bubble">{animatedKm} km</span>}
          <img
            src={vehicleSrc}
            alt=""
            width={64}
            height={64}
            className="pt-pixel-sprite pt-hroad-vehicle"
            aria-hidden="true"
          />
        </div>

        <img
          src="/images/sprites/ico_flag.png"
          alt=""
          width={32}
          height={32}
          className="pt-pixel-sprite pt-hroad-flag"
          aria-hidden="true"
        />

        <div className="pt-hroad-asphalt">
          <div className="pt-hroad-fill" style={{ width: `${fillPct}%` }} />
          <div className="pt-hroad-dashes" aria-hidden="true" />
          {/* One dot per stop at its exact real km position */}
          {landmarks.map((lm, idx) => {
            const rawPct = ((lm.km || 0) / maxKm) * 100;
            const posPct = Math.max(4, Math.min(96, rawPct));
            const reached = hasPlayed ? clampedKm >= (lm.km || 0) : idx === 0;
            return (
              <span
                key={lm.name || idx}
                className={`pt-hroad-milestone-dot ${reached ? 'reached' : ''}`}
                style={{ left: `${posPct}%` }}
                title={`${lm.name} (${lm.km} km)`}
              />
            );
          })}
        </div>
      </div>

      {/* Below road: only Start, Next stop, and Finish */}
      <div className="pt-hroad-stops-3">
        <span className="pt-hroad-stop-start">{startName}</span>
        {nextStop && nextStop.name !== endName && (
          <span className="pt-hroad-stop-next">
            Próx. {nextStop.name}
          </span>
        )}
        <span className="pt-hroad-stop-end">{endName}</span>
      </div>
    </div>
  );
}
