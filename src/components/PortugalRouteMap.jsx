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

  // Compute collision-free label placements across all routes (including tight clusters like Minho & Douro)
  const isMainland = !route.isAbroad && route.id !== 'ilhas';
  const staticObstacles = [
    // Landmark dots
    ...pts.map((p) => ({ x1: p.sx - 6, y1: p.sy - 6, x2: p.sx + 6, y2: p.sy + 6 })),
    // Traveler pulsing marker
    { x1: traveler.sx - 9, y1: traveler.sy - 9, x2: traveler.sx + 9, y2: traveler.sy + 9 },
    // Compass rose (bottom right)
    { x1: 176, y1: 274, x2: 212, y2: 312 },
    // Açores & Madeira insets on mainland routes
    ...(isMainland
      ? [
          { x1: 6, y1: 200, x2: 58, y2: 242 },
          { x1: 6, y1: 242, x2: 58, y2: 280 },
        ]
      : []),
  ];

  const overlaps = (a, b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
  const placedBoxes = [];
  const labelLayouts = new Map();

  // Order top-to-bottom so vertical fanning stays natural and predictable
  const orderedIndices = pts
    .map((p, idx) => ({ idx, sy: p.sy, sx: p.sx }))
    .sort((a, b) => a.sy - b.sy || a.sx - b.sx)
    .map((item) => item.idx);

  const dySteps = [0, -13, 13, -25, 25, -37, 37, -49, 49, -61, 61];
  const dxSteps = [9, 14, 22, 32];

  for (const idx of orderedIndices) {
    const p = pts[idx];
    const estWidth = Math.max(24, p.name.length * 4.55 + 4);
    const estHeight = 11.2;
    const preferRight = p.sx < 108;
    const sides = preferRight ? ['right', 'left'] : ['left', 'right'];

    let best = null;
    for (const dy of dySteps) {
      for (const side of sides) {
        for (const dx of dxSteps) {
          const anchor = side === 'right' ? 'start' : 'end';
          const lx = side === 'right' ? p.sx + dx : p.sx - dx;
          const ly = p.sy + dy + 2.8;
          const box = {
            x1: (side === 'right' ? lx : lx - estWidth) - 2,
            x2: (side === 'right' ? lx + estWidth : lx) + 2,
            y1: ly - estHeight + 1.5,
            y2: ly + 3.5,
          };

          // Keep strictly inside the SVG canvas with safe margin
          if (box.x1 < 4 || box.x2 > 216 || box.y1 < 6 || box.y2 > 314) continue;

          const labelHits = placedBoxes.filter((b) => overlaps(box, b)).length;
          const obstacleHits = staticObstacles.filter((b) => overlaps(box, b)).length;
          const distPenalty = Math.hypot(dx, dy) * 0.1 + (side === sides[0] ? 0 : 1.5);
          const score = labelHits * 1000 + obstacleHits * 200 + distPenalty;

          if (!best || score < best.score) {
            best = { lx, ly, anchor, box, score, dx, dy };
          }
          if (labelHits === 0 && obstacleHits === 0 && dy === 0 && dx === 9) break;
        }
      }
      if (best && best.score < 25) break;
    }

    if (!best) {
      const side = preferRight ? 'right' : 'left';
      const lx = Math.max(8, Math.min(212, side === 'right' ? p.sx + 9 : p.sx - 9));
      const ly = Math.max(14, Math.min(310, p.sy + 3));
      best = {
        lx,
        ly,
        anchor: side === 'right' ? 'start' : 'end',
        box: { x1: lx - 20, x2: lx + 20, y1: ly - 9, y2: ly + 3 },
        dx: 9,
        dy: 0,
      };
    }

    placedBoxes.push(best.box);
    labelLayouts.set(idx, best);
  }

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
        {isMainland ? (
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
        {isMainland && (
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

        {/* 5 Landmarks (dots first, then leader lines + collision-free labels on top) */}
        {pts.map((p, idx) => {
          const reached = clampedKm >= p.km;
          const layout = labelLayouts.get(idx);
          const dist = Math.hypot(layout.lx - p.sx, layout.ly - 2.5 - p.sy);
          const needsLeader = dist > 13;
          const leaderEndX = layout.anchor === 'start' ? layout.lx - 2.5 : layout.lx + 2.5;
          const leaderEndY = layout.ly - 2.4;
          return (
            <g key={p.name}>
              {needsLeader && (
                <line
                  x1={p.sx}
                  y1={p.sy}
                  x2={leaderEndX}
                  y2={leaderEndY}
                  stroke="#0B727A"
                  strokeOpacity="0.45"
                  strokeWidth="0.9"
                />
              )}
              <circle
                cx={p.sx}
                cy={p.sy}
                r={reached ? 4.8 : 3.8}
                fill={reached ? '#E8502B' : '#FFFFFF'}
                stroke={reached ? '#FFFFFF' : '#0B6FD3'}
                strokeWidth={reached ? 1.8 : 1.4}
              />
              <text
                x={layout.lx}
                y={layout.ly}
                textAnchor={layout.anchor}
                fontSize="7.6"
                fontWeight={reached ? '700' : '600'}
                fill={reached ? '#16161D' : '#3C5366'}
                style={{ paintOrder: 'stroke', stroke: '#FFFBF4', strokeWidth: '2.6px', strokeLinejoin: 'round' }}
              >
                {p.name}
              </text>
            </g>
          );
        })}

        {/* Pulsing current traveler marker */}
        <circle cx={traveler.sx} cy={traveler.sy} r="7.5" fill="#EAA01C" fillOpacity="0.34" />
        <circle cx={traveler.sx} cy={traveler.sy} r="4" fill="#0B727A" stroke="#FFFFFF" strokeWidth="1.5" />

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
