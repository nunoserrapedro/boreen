import React from 'react';
import { getRouteById } from '../data/routes.js';

/**
 * Stylized editorial cartographic map of Continental Portugal + Açores & Madeira,
 * highlighting the active daily route and the player's current km progress.
 */
export default function PortugalRouteMap({ routeId, km = 0 }) {
  const route = getRouteById(routeId);
  const clampedKm = Math.max(0, Math.min(700, km));
  const landmarks = route.landmarks || [];

  // Map 0..100 route coords into our 220x320 SVG canvas
  const pts = landmarks.map((lm) => ({
    ...lm,
    sx: 18 + (lm.x / 100) * 184,
    sy: 14 + (lm.y / 100) * 290,
  }));

  // Compute interpolated traveler point along the polyline segments
  let traveler = pts[0] || { sx: 110, sy: 160 };
  const reachedPts = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (clampedKm >= b.km) {
      reachedPts.push(b);
      traveler = b;
    } else if (clampedKm > a.km) {
      const t = (clampedKm - a.km) / Math.max(1, b.km - a.km);
      const mid = { sx: a.sx + (b.sx - a.sx) * t, sy: a.sy + (b.sy - a.sy) * t };
      reachedPts.push(mid);
      traveler = mid;
      break;
    } else {
      break;
    }
  }

  const fullPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.sx.toFixed(1)} ${p.sy.toFixed(1)}`).join(' ');
  const activePath = reachedPts
    .filter(Boolean)
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.sx.toFixed(1)} ${p.sy.toFixed(1)}`)
    .join(' ');

  return (
    <div className="pt-map-card" aria-label={`Mapa da rota ${route.name}`}>
      <svg viewBox="0 0 220 320" className="pt-map-svg" role="img">
        <defs>
          <linearGradient id="oceanGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#DDF3F6" />
            <stop offset="100%" stopColor="#BFE7EE" />
          </linearGradient>
        </defs>

        {/* Atlantic Ocean backdrop */}
        <rect x="0" y="0" width="220" height="320" rx="14" fill="url(#oceanGrad)" />

        {/* Subtle cartographic latitude/longitude lines */}
        <g stroke="#0B727A" strokeOpacity="0.1" strokeWidth="0.7" strokeDasharray="3 4">
          <line x1="0" y1="80" x2="220" y2="80" />
          <line x1="0" y1="160" x2="220" y2="160" />
          <line x1="0" y1="240" x2="220" y2="240" />
          <line x1="75" y1="0" x2="75" y2="320" />
          <line x1="145" y1="0" x2="145" y2="320" />
        </g>

        {/* Stylized Continental Portugal silhouette (or Atlantic arc for Ilhas / Lusofonia) */}
        {!route.isAbroad && route.id !== 'ilhas' ? (
          <path
            d="M 88 22 L 106 18 L 128 24 L 154 20 L 172 34 L 166 56 L 156 76 L 158 106 L 148 134 L 152 158 L 140 174 L 148 198 L 146 226 L 136 254 L 142 276 L 130 292 L 106 296 L 84 300 L 70 296 L 74 272 L 82 246 L 78 220 L 64 198 L 58 186 L 68 176 L 64 152 L 74 128 L 80 100 L 82 72 L 78 44 Z"
            fill="#FFFBF2"
            stroke="#D6C4A1"
            strokeWidth="1.6"
          />
        ) : (
          /* Atlantic islands / Lusofonia stylized landmass badges */
          <g fill="#FFFBF2" stroke="#D6C4A1" strokeWidth="1.4">
            <ellipse cx="64" cy="252" rx="22" ry="11" />
            <ellipse cx="106" cy="208" rx="14" ry="8" />
            <ellipse cx="144" cy="156" rx="24" ry="12" />
            <ellipse cx="172" cy="108" rx="18" ry="10" />
          </g>
        )}

        {/* Inset badges for Açores & Madeira on mainland routes */}
        {!route.isAbroad && route.id !== 'ilhas' && (
          <g>
            <rect x="10" y="204" width="44" height="34" rx="6" fill="#FFFFFF" fillOpacity="0.9" stroke="#0B727A" strokeOpacity="0.24" strokeWidth="0.9" />
            <circle cx="22" cy="218" r="2.2" fill="#D6C4A1" />
            <circle cx="31" cy="221" r="2.6" fill="#D6C4A1" />
            <circle cx="42" cy="224" r="3" fill="#D6C4A1" />
            <text x="32" y="235" textAnchor="middle" fontSize="6.5" fill="#0B727A" fontWeight="600">Açores</text>

            <rect x="10" y="246" width="44" height="30" rx="6" fill="#FFFFFF" fillOpacity="0.9" stroke="#0B727A" strokeOpacity="0.24" strokeWidth="0.9" />
            <ellipse cx="30" cy="259" rx="7" ry="3.2" fill="#D6C4A1" />
            <circle cx="41" cy="254" r="1.8" fill="#D6C4A1" />
            <text x="32" y="272" textAnchor="middle" fontSize="6.5" fill="#0B727A" fontWeight="600">Madeira</text>
          </g>
        )}

        {/* Full route dashed track */}
        <path
          d={fullPath}
          fill="none"
          stroke="#0B727A"
          strokeOpacity="0.34"
          strokeWidth="2.4"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />

        {/* Completed route solid Algarve coral line */}
        {activePath && (
          <path
            d={activePath}
            fill="none"
            stroke="#E65A37"
            strokeWidth="3.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* 5 Landmarks */}
        {pts.map((p, idx) => {
          const reached = clampedKm >= p.km;
          const nearTraveler = Math.hypot(p.sx - traveler.sx, p.sy - traveler.sy) < 30;
          const labelRight = nearTraveler ? p.sx >= traveler.sx : p.sx < 115;
          const prev = idx > 0 ? pts[idx - 1] : null;
          const closeToPrev = prev && Math.abs(p.sy - prev.sy) < 16 && Math.abs(p.sx - prev.sx) < 95;
          const yOffset = nearTraveler
            ? (p.sy >= traveler.sy ? 11 : -7)
            : closeToPrev
              ? (p.sy >= prev.sy ? 9 : -6)
              : 3;
          return (
            <g key={p.name}>
              <circle
                cx={p.sx}
                cy={p.sy}
                r={reached ? 5.2 : 4}
                fill={reached ? '#E8502B' : '#FFFFFF'}
                stroke={reached ? '#FFFFFF' : '#0B6FD3'}
                strokeWidth={reached ? 2 : 1.5}
              />
              <text
                x={labelRight ? p.sx + 9 : p.sx - 9}
                y={p.sy + yOffset}
                textAnchor={labelRight ? 'start' : 'end'}
                fontSize="8.2"
                fontWeight={reached ? '700' : '600'}
                fill={reached ? '#16161D' : '#4B6477'}
                style={{ paintOrder: 'stroke', stroke: '#FFFBF4', strokeWidth: '2.6px', strokeLinejoin: 'round' }}
              >
                {p.name}
              </text>
            </g>
          );
        })}

        {/* Pulsing current traveler marker */}
        <circle cx={traveler.sx} cy={traveler.sy} r="8" fill="#EAA01C" fillOpacity="0.34" />
        <circle cx={traveler.sx} cy={traveler.sy} r="4.2" fill="#0B727A" stroke="#FFFFFF" strokeWidth="1.6" />

        {/* Subtle compass rose */}
        <g transform="translate(192, 294)" opacity="0.65">
          <circle cx="0" cy="0" r="11" fill="#FFFFFF" stroke="#0B727A" strokeWidth="0.8" />
          <path d="M 0 -8 L 2.2 0 L 0 8 L -2.2 0 Z" fill="#0B727A" />
          <path d="M -8 0 L 0 -2.2 L 8 0 L 0 2.2 Z" fill="#E65A37" />
          <text x="0" y="-13" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#0B727A">N</text>
        </g>
      </svg>
    </div>
  );
}
