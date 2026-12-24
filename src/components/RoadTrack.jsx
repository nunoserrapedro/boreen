import React from 'react';
import { MapPin } from 'lucide-react';
import { getRouteById } from '../data/routes.js';

export default function RoadTrack({ routeId, km = 0, travelerEmoji = '🧭', compact = false }) {
  const route = getRouteById(routeId);
  const clampedKm = Math.max(0, Math.min(700, km));
  const pct = (clampedKm / 700) * 100;

  let currentLandmark = route.landmarks[0];
  let nextLandmark = route.landmarks[1];
  for (let i = 0; i < route.landmarks.length; i++) {
    if (clampedKm >= route.landmarks[i].km) {
      currentLandmark = route.landmarks[i];
      nextLandmark = route.landmarks[i + 1] || null;
    }
  }

  return (
    <div className="road-panel">
      <div className="road-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--ink-muted)', fontSize: '0.8rem', fontWeight: 600 }}>
            <MapPin size={14} color={route.accent} />
            <span>{route.name}</span>
          </div>
          {!compact && (
            <div style={{ fontSize: '0.82rem', color: 'var(--ink-soft)', marginTop: '0.1rem' }}>
              {nextLandmark
                ? `Passaste ${currentLandmark.name} · Faltam ${nextLandmark.km - clampedKm} km até ${nextLandmark.name}`
                : `Chegaste ao destino final: ${currentLandmark.name}!`}
            </div>
          )}
        </div>
        <div className="road-km">{clampedKm} km</div>
      </div>

      <div className="road-track-wrap">
        <div className="road-rail">
          <div className="road-fill" style={{ width: `${pct}%` }} />
          <div className="road-traveler" style={{ left: `${pct}%` }} aria-hidden="true">
            {travelerEmoji}
          </div>

          {route.landmarks.map((lm, idx) => {
            const leftPct = (lm.km / 700) * 100;
            const reached = clampedKm >= lm.km;
            const posClass = idx === 0 ? 'first' : idx === route.landmarks.length - 1 ? 'last' : '';
            return (
              <div
                key={lm.name}
                className={`road-landmark ${reached ? 'reached' : ''} ${posClass}`}
                style={{ left: `${leftPct}%` }}
                title={`${lm.name} (${lm.km} km) — ${lm.note}`}
              >
                <div className="road-dot" />
                <div className="road-landmark-label">
                  {lm.name}
                  <span className="road-landmark-km">{lm.km} km</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
