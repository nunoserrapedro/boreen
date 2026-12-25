import React from 'react';
import { getRouteById } from '../data/routes.js';
import { getAvatarById } from '../data/garage.js';
import {
  BoardTramSvg,
  FinishLighthouseSvg,
  PixelCampervanSvg,
  SurfWagonSvg,
} from './GameIcons.jsx';
import { useAnimatedNumber } from './CelebrationBurst.jsx';

/**
 * Scenic animated coastal road progress bar.
 * Features a skin-matched animated vehicle (or the player's equipped rare Garage vehicle)
 * smoothly driving from 0 km to 700 km along Portugal's daily route.
 */
export default function RoadTrack({
  routeId,
  km = 0,
  compact = false,
  visualTheme = 'pixel',
  avatarId = 'classic',
}) {
  const route = getRouteById(routeId);
  const clampedKm = Math.max(0, Math.min(700, km));
  const animatedKm = useAnimatedNumber(clampedKm);
  const pct = Math.max(4, Math.min(94, (clampedKm / 700) * 100));
  const fillPct = Math.max(0, Math.min(100, (clampedKm / 700) * 100));
  const landmarks = route.landmarks || [];
  const startLabel = landmarks[0]?.name || 'Partida';
  const endLabel = landmarks[landmarks.length - 1]?.name || 'Meta';
  const customAvatar = avatarId && avatarId !== 'classic' ? getAvatarById(avatarId) : null;

  const Vehicle =
    visualTheme === 'board'
      ? BoardTramSvg
      : visualTheme === 'pop'
        ? SurfWagonSvg
        : PixelCampervanSvg;

  return (
    <div className="scenic-road-wrap" aria-label={`Progresso na ${route.name}: ${clampedKm} de 700 km`}>
      <div className="scenic-road-header">
        <span style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--ink)' }}>
          {route.name}
        </span>
        <span
          className="km-badge"
          style={{
            background: 'var(--azulejo)',
            color: visualTheme === 'pop' ? '#112233' : '#ffffff',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {animatedKm} / 700 km
        </span>
      </div>

      <div className="scenic-road-endpoints">
        <span>📍 {startLabel}</span>
        <span>🏁 {endLabel}</span>
      </div>

      <div className="scenic-asphalt">
        <div className="scenic-asphalt-fill" style={{ width: `${fillPct}%` }} />
        <div className="scenic-asphalt-dashes" />

        {/* Live km speech bubble above vehicle */}
        {clampedKm > 0 && (
          <div className="scenic-km-bubble" style={{ left: `${pct}%` }}>
            {animatedKm} km
          </div>
        )}

        {/* Animated vehicle smoothly driving across Portugal */}
        <div className="scenic-vehicle" style={{ left: `${pct}%` }}>
          {customAvatar ? (
            <span
              className={`scenic-custom-vehicle${customAvatar.id === 'rocket' ? ' no-flip' : ''}`}
              title={customAvatar.name}
            >
              {customAvatar.emoji}
            </span>
          ) : (
            <Vehicle />
          )}
        </div>

        {/* Coastal lighthouse finish */}
        <div className="scenic-finish-flag">
          <FinishLighthouseSvg />
        </div>
      </div>

      {!compact && landmarks.length > 0 && (
        <div className="scenic-landmarks-row">
          {landmarks.map((lm) => {
            const reached = clampedKm >= lm.km;
            return (
              <span
                key={lm.name}
                className={`scenic-landmark-item ${reached ? 'reached' : ''}`}
                title={`${lm.name} (${lm.km} km) — ${lm.note}`}
              >
                {reached ? '● ' : '○ '}
                {lm.name}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
