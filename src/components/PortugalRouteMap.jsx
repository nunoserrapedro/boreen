import React from 'react';
import { getRouteById } from '../data/routes.js';
import { GarageVehicleSvg } from './VoltinhaArt.jsx';

/**
 * Crisp 16x16 pixel-art finish flag (Chegada) on Voltinha palette.
 */
function PixelFinishFlag({ size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      shapeRendering="crispEdges"
      style={{ display: 'block', flexShrink: 0, imageRendering: 'pixelated' }}
      aria-hidden="true"
    >
      {/* Pole */}
      <rect x="2" y="2" width="2" height="13" fill="var(--ink, #16161D)" />
      {/* Checkered waving flag */}
      <rect x="4" y="2" width="3" height="3" fill="#E8502B" />
      <rect x="7" y="2" width="3" height="3" fill="#FFFBF4" />
      <rect x="10" y="3" width="3" height="3" fill="#E8502B" />
      <rect x="4" y="5" width="3" height="3" fill="#FFFBF4" />
      <rect x="7" y="5" width="3" height="3" fill="#E8502B" />
      <rect x="10" y="6" width="3" height="3" fill="#FFFBF4" />
      <rect x="4" y="8" width="6" height="1" fill="#16161D" />
    </svg>
  );
}

/**
 * Small 16x16 recognizable pixel-art icon for specific Portuguese stop types.
 * Returns null if no clear iconic match exists (showing only the stop number).
 */
function StopLandmarkPixelIcon({ name = '', note = '' }) {
  const text = `${name} ${note}`.toLowerCase();
  const s = { display: 'block', flexShrink: 0, imageRendering: 'pixelated' };

  // Roman / stone bridge (e.g. Ponte de Lima)
  if (text.includes('ponte')) {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={s} aria-hidden="true">
        <rect x="1" y="7" width="14" height="2" fill="#8B5A2B" />
        <rect x="2" y="9" width="2" height="4" fill="#8B5A2B" />
        <rect x="7" y="9" width="2" height="4" fill="#8B5A2B" />
        <rect x="12" y="9" width="2" height="4" fill="#8B5A2B" />
        <rect x="1" y="13" width="14" height="2" fill="#1B5EB1" />
        <rect x="4" y="13" width="3" height="1" fill="#8CD4DE" />
      </svg>
    );
  }

  // Mountain / National Park (e.g. Peneda-Gerês, Serra da Estrela, Pico)
  if (text.includes('gerês') || text.includes('serra') || text.includes('pico') || text.includes('estrela') || text.includes('parque')) {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={s} aria-hidden="true">
        <rect x="7" y="3" width="2" height="2" fill="#FFFBF4" />
        <rect x="6" y="5" width="4" height="2" fill="#12995A" />
        <rect x="4" y="7" width="8" height="3" fill="#12995A" />
        <rect x="2" y="10" width="12" height="4" fill="#0F7A47" />
        <rect x="10" y="6" width="3" height="2" fill="#12995A" />
      </svg>
    );
  }

  // Castle / Historic birthplace (e.g. Guimarães, Bragança, Marvão, Monsaraz)
  if (text.includes('guimarães') || text.includes('castelo') || text.includes('cidadela') || text.includes('muralha')) {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={s} aria-hidden="true">
        <rect x="3" y="3" width="2" height="2" fill="#8B5A2B" />
        <rect x="7" y="3" width="2" height="2" fill="#8B5A2B" />
        <rect x="11" y="3" width="2" height="2" fill="#8B5A2B" />
        <rect x="3" y="5" width="10" height="8" fill="#C48B4E" />
        <rect x="6" y="9" width="4" height="4" fill="#16161D" />
        <rect x="7" y="6" width="2" height="2" fill="#16161D" />
      </svg>
    );
  }

  // Lighthouse / Cape (e.g. Cabo da Roca, Cabo de São Vicente)
  if (text.includes('farol') || text.includes('cabo')) {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={s} aria-hidden="true">
        <rect x="6" y="2" width="4" height="2" fill="#E8502B" />
        <rect x="6" y="4" width="4" height="2" fill="#FFC22E" />
        <rect x="10" y="4" width="4" height="2" fill="#FFC22E" />
        <rect x="6" y="6" width="4" height="2" fill="#FFFBF4" />
        <rect x="5" y="8" width="6" height="2" fill="#E8502B" />
        <rect x="5" y="10" width="6" height="3" fill="#FFFBF4" />
        <rect x="3" y="13" width="10" height="2" fill="#1B5EB1" />
      </svg>
    );
  }

  // Sea / Coast / Beach (e.g. Viana do Castelo, Nazaré, Ericeira, Foz, Praia, Matosinhos)
  if (text.includes('viana') || text.includes('praia') || text.includes('nazaré') || text.includes('ericeira') || text.includes('foz') || text.includes('surf')) {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" style={s} aria-hidden="true">
        <rect x="10" y="2" width="3" height="3" fill="#FFC22E" />
        <rect x="2" y="8" width="12" height="3" fill="#1B5EB1" />
        <rect x="4" y="8" width="3" height="1" fill="#FFFBF4" />
        <rect x="1" y="11" width="14" height="3" fill="#1B5EB1" />
        <rect x="9" y="11" width="4" height="1" fill="#8CD4DE" />
      </svg>
    );
  }

  return null;
}

/**
 * Vertical winding pixel-art road representing today's Portuguese route.
 * Works dynamically with any daily route from routes.js, zero nested cards,
 * full Light & Dark mode support, and zero horizontal overflow at 360px.
 */
export default function PortugalRouteMap({ routeId, km = 0 }) {
  const route = getRouteById(routeId);
  const landmarks = route.landmarks || [];
  const maxKm = landmarks[landmarks.length - 1]?.km || 700;
  const clampedKm = Math.max(0, Math.min(maxKm, km));
  const hasPlayed = clampedKm > 0;

  // Vertical pixel-art winding road geometry (each stop spaced 56px apart)
  const rowStep = 56;
  const topPad = 28;
  const count = Math.max(2, landmarks.length);
  const svgHeight = topPad * 2 + (count - 1) * rowStep;
  const svgWidth = 88;

  // Gentle winding S-curve x-positions along the 88px vertical road lane
  const xPattern = [44, 60, 30, 60, 44];
  const nodes = landmarks.map((lm, idx) => ({
    ...lm,
    idx,
    x: xPattern[idx % xPattern.length],
    y: topPad + idx * rowStep,
  }));

  // Build dense pixel-stepped spine points between consecutive stops
  const spine = [];
  const stepsPerSeg = 14;
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      // Smooth cosine S-bend quantized to 2px pixel steps
      const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
      const px = Math.round((a.x + (b.x - a.x) * ease) / 2) * 2;
      const py = Math.round((a.y + (b.y - a.y) * t) / 2) * 2;
      const segKm = a.km + (b.km - a.km) * t;
      spine.push({ x: px, y: py, km: segKm });
    }
  }
  if (nodes.length > 0) {
    const last = nodes[nodes.length - 1];
    spine.push({ x: last.x, y: last.y, km: last.km });
  }

  // Find current Famel XF-17 position along the winding road
  let bikePos = nodes[0] || { x: 44, y: topPad };
  if (hasPlayed && spine.length > 0) {
    bikePos = spine[0];
    for (let i = 0; i < spine.length; i++) {
      if (clampedKm >= spine[i].km) {
        bikePos = spine[i];
      } else {
        break;
      }
    }
  }

  return (
    <div className="pt-pixel-road" aria-label={`Estrada do percurso ${route.name}`}>
      {/* Left column: vertical winding pixel-art road with Famel XF-17 & finish flag */}
      <div className="pt-pixel-road-lane" style={{ height: `${svgHeight}px` }}>
        <svg
          width={svgWidth}
          height={svgHeight}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          fill="none"
          shapeRendering="crispEdges"
          className="pt-pixel-road-svg"
          role="img"
          aria-hidden="true"
        >
          {/* Base road kerb / outline */}
          {spine.map((pt, i) => (
            <rect
              key={`k-${i}`}
              x={pt.x - 10}
              y={pt.y - 4}
              width="20"
              height="8"
              className="pt-road-kerb"
            />
          ))}

          {/* Unreached road asphalt */}
          {spine.map((pt, i) => (
            <rect
              key={`a-${i}`}
              x={pt.x - 8}
              y={pt.y - 3}
              width="16"
              height="6"
              className={hasPlayed && pt.km <= clampedKm ? 'pt-road-lit' : 'pt-road-asphalt'}
            />
          ))}

          {/* Dashed pixel centre line */}
          {spine.map((pt, i) =>
            i % 3 === 1 ? (
              <rect
                key={`d-${i}`}
                x={pt.x - 1}
                y={pt.y - 2}
                width="2"
                height="4"
                className={hasPlayed && pt.km <= clampedKm ? 'pt-road-dash-lit' : 'pt-road-dash'}
              />
            ) : null
          )}

          {/* 5 pixel stop beacons on the road */}
          {nodes.map((n, idx) => {
            const isStart = idx === 0;
            const isReached = hasPlayed ? clampedKm >= n.km : isStart;
            return (
              <g key={n.name}>
                <rect
                  x={n.x - 6}
                  y={n.y - 6}
                  width="12"
                  height="12"
                  className={isReached ? 'pt-road-node-lit' : 'pt-road-node'}
                />
                <rect
                  x={n.x - 3}
                  y={n.y - 3}
                  width="6"
                  height="6"
                  className={isReached ? 'pt-road-node-core-lit' : 'pt-road-node-core'}
                />
              </g>
            );
          })}
        </svg>

        {/* Famel XF-17 pixel motorcycle (1x 64x64) — starts at Paragem 1, advances along road with km */}
        <div
          className="pt-pixel-road-bike"
          style={{
            left: `${bikePos.x}px`,
            top: `${bikePos.y}px`,
          }}
          title={hasPlayed ? `Famel XF-17 · ${clampedKm} km` : 'Partida · Famel XF-17'}
        >
          <img
            src="/images/sprites/veh_famel.png"
            alt=""
            width={64}
            height={64}
            className="pt-pixel-sprite"
            aria-hidden="true"
          />
        </div>

        {/* Finish flag (1x 32x32) at the final stop (Chegada) */}
        {nodes.length > 0 && (
          <div
            className="pt-pixel-road-flag"
            style={{
              left: `${nodes[nodes.length - 1].x + 12}px`,
              top: `${nodes[nodes.length - 1].y - 20}px`,
            }}
            title="Chegada"
          >
            <img
              src="/images/sprites/ico_flag.png"
              alt=""
              width={32}
              height={32}
              className="pt-pixel-sprite"
              aria-hidden="true"
            />
          </div>
        )}
      </div>

      {/* Right column: 5 numbered stops, one name per line */}
      <ol className="pt-pixel-road-stops">
        {nodes.map((n, idx) => {
          const isStart = idx === 0;
          const isFinish = idx === nodes.length - 1;
          const isReached = hasPlayed ? clampedKm >= n.km : false;
          const isLit = isReached || (isStart && !hasPlayed);
          return (
            <li
              key={n.name}
              className={`pt-pixel-stop-row ${isReached ? 'reached' : ''} ${isStart ? 'is-start' : ''} ${isFinish ? 'is-finish' : ''}`}
              style={{ height: `${rowStep}px` }}
            >
              <span className={`pt-pixel-stop-num ${isLit ? 'lit' : ''}`}>
                {idx + 1}
              </span>
              <div className="pt-pixel-stop-info">
                <div className="pt-pixel-stop-name-line">
                  <span className="pt-pixel-stop-name">{n.name}</span>
                </div>
                <span className="pt-pixel-stop-km">
                  {isStart ? 'Partida · 0 km' : isFinish ? `Chegada · ${n.km} km` : `${n.km} km`}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
