import React, { useEffect, useMemo, useRef } from 'react';
import { getRouteById } from '../data/routes.js';
import {
  ISLAND_POLYS,
  PORTUGAL_MAINLAND_POLY,
  PORTUGAL_RIVERS,
  SPAIN_CONTEXT_POLY,
} from '../data/portugalGeo.js';

const GRID_W = 164;
const GRID_H = 112;

const ROUTE_VEHICLE_SPRITES = {
  classic: '/images/sprites/veh_famel.png',
  tram28: '/images/sprites/veh_tram28.png',
  vespa: '/images/sprites/veh_famel.png',
  umm: '/images/sprites/veh_umm.png',
  f1: '/images/sprites/veh_fafe.png',
  caravela: '/images/sprites/veh_caravela.png',
  rocket: '/images/sprites/veh_passarola.png',
};

const PALETTES = {
  light: {
    sea: '#66A6DC',
    seaWave: '#88BFE8',
    spain: '#E5DEC9',
    land: '#9BC47A',
    landShade: '#88B467',
    coast: '#2C4234',
    river: '#3E84C6',
    roadKerb: '#16161D',
    roadAsphalt: '#4A5162',
    roadDash: '#DDD6C8',
    roadLit: '#E8502B',
    roadDashLit: '#FFC22E',
    insetBg: '#FFFBF4',
    insetSea: '#8BBDE6',
    insetLand: '#9BC47A',
    insetBorder: '#2C4234',
    insetBox: '#E8502B',
  },
  dark: {
    sea: '#172E4F',
    seaWave: '#244572',
    spain: '#222337',
    land: '#2D4D42',
    landShade: '#244036',
    coast: '#7BA898',
    river: '#4D92DE',
    roadKerb: '#0F101A',
    roadAsphalt: '#3A4058',
    roadDash: '#8F96AD',
    roadLit: '#F0643C',
    roadDashLit: '#FFC22E',
    insetBg: '#161626',
    insetSea: '#1C365C',
    insetLand: '#3B6456',
    insetBorder: '#7BA898',
    insetBox: '#F0643C',
  },
};

function computeRegionBounds(landmarks, isIslands) {
  const valid = landmarks.filter((l) => Number.isFinite(l.lat) && Number.isFinite(l.lon));
  if (valid.length === 0) {
    return { minLon: -9.7, maxLon: -6.0, minLat: 36.8, maxLat: 42.3 };
  }

  let minLon = Math.min(...valid.map((l) => l.lon));
  let maxLon = Math.max(...valid.map((l) => l.lon));
  let minLat = Math.min(...valid.map((l) => l.lat));
  let maxLat = Math.max(...valid.map((l) => l.lat));

  const avgLat = (minLat + maxLat) / 2;
  const cosLat = Math.cos((avgLat * Math.PI) / 180);

  // Add breathing room around the route so coastline/rivers & stops are never cramped
  const spanLon = Math.max(isIslands ? 4.0 : 0.75, maxLon - minLon);
  const spanLat = Math.max(isIslands ? 2.8 : 0.52, maxLat - minLat);
  const padLon = spanLon * 0.36;
  const padLat = spanLat * 0.36;

  minLon -= padLon;
  maxLon += padLon;
  minLat -= padLat;
  maxLat += padLat;

  // Match canvas aspect ratio (GRID_W / GRID_H) using real cos(lat) scaling
  const targetRatio = GRID_W / GRID_H;
  const geoW = (maxLon - minLon) * cosLat;
  const geoH = maxLat - minLat;
  const curRatio = geoW / Math.max(0.01, geoH);

  if (curRatio < targetRatio) {
    const neededLon = (geoH * targetRatio) / cosLat;
    const extra = (neededLon - (maxLon - minLon)) / 2;
    minLon -= extra;
    maxLon += extra;
  } else {
    const neededLat = geoW / targetRatio;
    const extra = (neededLat - (maxLat - minLat)) / 2;
    minLat -= extra;
    maxLat += extra;
  }

  return { minLon, maxLon, minLat, maxLat };
}

function projectPoint(lon, lat, bounds) {
  const x = ((lon - bounds.minLon) / (bounds.maxLon - bounds.minLon)) * (GRID_W - 1);
  const y = ((bounds.maxLat - lat) / (bounds.maxLat - bounds.minLat)) * (GRID_H - 1);
  return { x, y };
}

/**
 * Gently separates any two stops that project closer than minDist grid pixels,
 * keeping them inside safe margins while preserving real geographic ordering.
 */
function separateCloseNodes(rawNodes, minDist = 18) {
  const pts = rawNodes.map((n) => ({
    ...n,
    x: Math.max(16, Math.min(GRID_W - 16, n.x)),
    y: Math.max(16, Math.min(GRID_H - 16, n.y)),
  }));

  for (let iter = 0; iter < 18; iter++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[j].x - pts[i].x;
        const dy = pts[j].y - pts[i].y;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d < minDist) {
          const push = (minDist - d) / 2 + 0.5;
          const ux = dx / d;
          const uy = dy / d;
          pts[i].x = Math.max(15, Math.min(GRID_W - 15, pts[i].x - ux * push));
          pts[i].y = Math.max(15, Math.min(GRID_H - 15, pts[i].y - uy * push));
          pts[j].x = Math.max(15, Math.min(GRID_W - 15, pts[j].x + ux * push));
          pts[j].y = Math.max(15, Math.min(GRID_H - 15, pts[j].y + uy * push));
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return pts.map((p) => ({ ...p, x: Math.round(p.x), y: Math.round(p.y) }));
}

function buildRoadSpine(nodes) {
  const spine = [];
  const stepsPerSeg = 18;
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    // Slight natural road bend perpendicular to segment
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const bend = Math.min(7, len * 0.14) * (i % 2 === 0 ? 1 : -1);
    const cx = mx + (-dy / len) * bend;
    const cy = my + (dx / len) * bend;

    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const omt = 1 - t;
      const px = omt * omt * a.x + 2 * omt * t * cx + t * t * b.x;
      const py = omt * omt * a.y + 2 * omt * t * cy + t * t * b.y;
      const segKm = a.km + (b.km - a.km) * t;
      spine.push({ x: Math.round(px), y: Math.round(py), km: segKm });
    }
  }
  if (nodes.length > 0) {
    const last = nodes[nodes.length - 1];
    spine.push({ x: last.x, y: last.y, km: last.km });
  }
  return spine;
}

function drawPoly(ctx, poly, bounds, fill, stroke = null) {
  if (!poly || poly.length < 3) return;
  ctx.beginPath();
  poly.forEach(([lon, lat], idx) => {
    const p = projectPoint(lon, lat, bounds);
    if (idx === 0) ctx.moveTo(Math.round(p.x), Math.round(p.y));
    else ctx.lineTo(Math.round(p.x), Math.round(p.y));
  });
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawInsetPortugal(ctx, bounds, pal, corner = 'bl') {
  const iw = 28;
  const ih = 42;
  const pad = 5;
  const ix = corner === 'br' || corner === 'tr' ? GRID_W - iw - pad : pad;
  const iy = corner === 'tr' || corner === 'tl' ? pad : GRID_H - ih - pad;

  // Frame
  ctx.fillStyle = pal.insetSea;
  ctx.fillRect(ix, iy, iw, ih);

  const ptBounds = { minLon: -9.85, maxLon: -5.95, minLat: 36.75, maxLat: 42.35 };
  const proj = (lon, lat) => ({
    x: ix + 2 + ((lon - ptBounds.minLon) / (ptBounds.maxLon - ptBounds.minLon)) * (iw - 4),
    y: iy + 2 + ((ptBounds.maxLat - lat) / (ptBounds.maxLat - ptBounds.minLat)) * (ih - 4),
  });

  // Portugal silhouette
  ctx.beginPath();
  PORTUGAL_MAINLAND_POLY.forEach(([lon, lat], idx) => {
    const p = proj(lon, lat);
    if (idx === 0) ctx.moveTo(Math.round(p.x), Math.round(p.y));
    else ctx.lineTo(Math.round(p.x), Math.round(p.y));
  });
  ctx.closePath();
  ctx.fillStyle = pal.insetLand;
  ctx.fill();
  ctx.strokeStyle = pal.insetBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Highlight rectangle showing today's zoomed region
  const tl = proj(Math.max(ptBounds.minLon, bounds.minLon), Math.min(ptBounds.maxLat, bounds.maxLat));
  const br = proj(Math.min(ptBounds.maxLon, bounds.maxLon), Math.max(ptBounds.minLat, bounds.minLat));
  const rx = Math.round(tl.x);
  const ry = Math.round(tl.y);
  const rw = Math.max(5, Math.round(br.x - tl.x));
  const rh = Math.max(5, Math.round(br.y - tl.y));
  ctx.fillStyle = 'rgba(232, 80, 43, 0.28)';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = pal.insetBox;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  // Outer pixel frame
  ctx.strokeStyle = pal.insetBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(ix + 0.5, iy + 0.5, iw - 1, ih - 1);
}

/**
 * Combined Pixel-Art Regional Map + Pixel Road for "Percurso de hoje".
 * Uses real WGS84 Portuguese coastline, borders, rivers & coordinates.
 * Works dynamically with any daily route, Light & Dark themes, zero nested cards.
 */
export default function PortugalRouteMap({
  routeId,
  km = 0,
  visualTheme = 'praia',
  avatarId = 'vespa',
}) {
  const canvasRef = useRef(null);
  const route = getRouteById(routeId);
  const landmarks = route.landmarks || [];
  const maxKm = landmarks[landmarks.length - 1]?.km || 700;
  const clampedKm = Math.max(0, Math.min(maxKm, km));
  const hasPlayed = clampedKm > 0;
  const isDark =
    visualTheme === 'dark' ||
    (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark');

  const isIslands = Boolean(route.isIslands);
  const isAbroad = Boolean(route.isAbroad);

  const { bounds, nodes, spine, bikePos, insetCorner } = useMemo(() => {
    const b = computeRegionBounds(landmarks, isIslands || isAbroad);
    const projected = landmarks.map((lm, idx) => {
      const p =
        Number.isFinite(lm.lat) && Number.isFinite(lm.lon)
          ? projectPoint(lm.lon, lm.lat, b)
          : { x: (lm.x / 100) * GRID_W, y: (lm.y / 100) * GRID_H };
      return { ...lm, idx, x: p.x, y: p.y };
    });
    const separated = separateCloseNodes(projected, 18);
    const sp = buildRoadSpine(separated);

    let bike = separated[0] || { x: 24, y: 56 };
    if (hasPlayed && sp.length > 0) {
      bike = sp[0];
      for (let i = 0; i < sp.length; i++) {
        if (clampedKm >= sp[i].km) bike = sp[i];
        else break;
      }
    }

    // Pick the cleanest corner for the mini-Portugal inset (furthest from the 5 stops)
    const corners = [
      { id: 'bl', x: 18, y: GRID_H - 24 },
      { id: 'br', x: GRID_W - 18, y: GRID_H - 24 },
      { id: 'tl', x: 18, y: 24 },
      { id: 'tr', x: GRID_W - 18, y: 24 },
    ];
    let bestCorner = 'bl';
    let bestScore = -1;
    for (const c of corners) {
      const minD = Math.min(...separated.map((n) => Math.hypot(n.x - c.x, n.y - c.y)));
      if (minD > bestScore) {
        bestScore = minD;
        bestCorner = c.id;
      }
    }

    return { bounds: b, nodes: separated, spine: sp, bikePos: bike, insetCorner: bestCorner };
  }, [routeId, landmarks, isIslands, isAbroad, hasPlayed, clampedKm]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pal = isDark ? PALETTES.dark : PALETTES.light;
    ctx.imageSmoothingEnabled = false;

    // 1. Atlantic Ocean background + subtle pixel wave dashes
    ctx.fillStyle = pal.sea;
    ctx.fillRect(0, 0, GRID_W, GRID_H);
    ctx.fillStyle = pal.seaWave;
    for (let y = 8; y < GRID_H - 6; y += 12) {
      for (let x = (y % 24 === 8 ? 6 : 16); x < GRID_W - 8; x += 26) {
        ctx.fillRect(x, y, 5, 1);
      }
    }

    // 2. Real geographic landmass & rivers
    if (!isAbroad) {
      if (isIslands) {
        for (const poly of ISLAND_POLYS) {
          drawPoly(ctx, poly, bounds, pal.land, pal.coast);
        }
      } else {
        // Neighboring Spain tint
        drawPoly(ctx, SPAIN_CONTEXT_POLY, bounds, pal.spain, null);
        // Real Mainland Portugal polygon
        drawPoly(ctx, PORTUGAL_MAINLAND_POLY, bounds, pal.land, pal.coast);

        // Subtle pixel rivers clipped inside Portugal
        ctx.save();
        ctx.beginPath();
        PORTUGAL_MAINLAND_POLY.forEach(([lon, lat], idx) => {
          const p = projectPoint(lon, lat, bounds);
          if (idx === 0) ctx.moveTo(Math.round(p.x), Math.round(p.y));
          else ctx.lineTo(Math.round(p.x), Math.round(p.y));
        });
        ctx.closePath();
        ctx.clip();

        ctx.strokeStyle = pal.river;
        ctx.lineWidth = 1.5;
        for (const river of PORTUGAL_RIVERS) {
          ctx.beginPath();
          river.forEach(([lon, lat], idx) => {
            const p = projectPoint(lon, lat, bounds);
            if (idx === 0) ctx.moveTo(Math.round(p.x), Math.round(p.y));
            else ctx.lineTo(Math.round(p.x), Math.round(p.y));
          });
          ctx.stroke();
        }
        ctx.restore();

        // Re-stroke crisp coastline/border on top
        drawPoly(ctx, PORTUGAL_MAINLAND_POLY, bounds, null, pal.coast);
      }
    }

    // 3. Pixel-art road connecting the 5 stops in order (kerb -> asphalt -> dashes)
    for (const pt of spine) {
      ctx.fillStyle = pal.roadKerb;
      ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
    }
    for (const pt of spine) {
      const lit = hasPlayed && pt.km <= clampedKm;
      ctx.fillStyle = lit ? pal.roadLit : pal.roadAsphalt;
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }
    spine.forEach((pt, idx) => {
      if (idx % 3 === 1) {
        const lit = hasPlayed && pt.km <= clampedKm;
        ctx.fillStyle = lit ? pal.roadDashLit : pal.roadDash;
        ctx.fillRect(pt.x, pt.y, 1, 1);
      }
    });

    // 4. Mini-silhouette of Portugal in the cleanest corner (for mainland routes)
    if (!isAbroad && !isIslands) {
      drawInsetPortugal(ctx, bounds, pal, insetCorner);
    }
  }, [bounds, spine, isDark, isIslands, isAbroad, hasPlayed, clampedKm, insetCorner]);

  const vehicleSrc = ROUTE_VEHICLE_SPRITES[avatarId] || '/images/sprites/veh_famel.png';
  const finishNode = nodes[nodes.length - 1];

  return (
    <div className="pt-geo-route" aria-label={`Mapa e percurso ${route.name}`}>
      {/* Zoomed real-geography pixel map with road, 1-5 number badges, Famel & finish flag */}
      <div className="pt-geo-map-frame">
        <canvas
          ref={canvasRef}
          width={GRID_W}
          height={GRID_H}
          className="pt-geo-canvas"
          aria-hidden="true"
        />

        {/* Number-only markers 1..5 (zero names on the map) */}
        {nodes.map((n, idx) => {
          const isStart = idx === 0;
          const isReached = hasPlayed ? clampedKm >= n.km : isStart;
          return (
            <span
              key={n.name}
              className={`pt-geo-pin ${isReached ? 'reached' : ''}`}
              style={{
                left: `${(n.x / GRID_W) * 100}%`,
                top: `${(n.y / GRID_H) * 100}%`,
              }}
              aria-hidden="true"
            >
              {idx + 1}
            </span>
          );
        })}

        {/* Finish flag at stop 5 */}
        {finishNode && (
          <img
            src="/images/sprites/ico_flag.png"
            alt="Chegada"
            width={32}
            height={32}
            className="pt-pixel-sprite pt-geo-flag"
            style={{
              left: `${(finishNode.x / GRID_W) * 100}%`,
              top: `${(finishNode.y / GRID_H) * 100}%`,
            }}
          />
        )}

        {/* Famel XF-17 (or equipped vehicle) at start, advancing along road by km */}
        <img
          src={vehicleSrc}
          alt="Famel XF-17 no percurso"
          width={32}
          height={32}
          className="pt-pixel-sprite pt-geo-vehicle"
          style={{
            left: `${(bikePos.x / GRID_W) * 100}%`,
            top: `${(bikePos.y / GRID_H) * 100}%`,
          }}
        />
      </div>

      {/* Compact flat stop list below map: number, name, km */}
      <ol className="pt-geo-stop-list">
        {nodes.map((n, idx) => {
          const isStart = idx === 0;
          const isReached = hasPlayed ? clampedKm >= n.km : isStart;
          return (
            <li key={n.name} className={`pt-geo-stop-row ${isReached ? 'reached' : ''}`}>
              <span className={`pt-geo-stop-num ${isReached ? 'reached' : ''}`}>{idx + 1}</span>
              <span className="pt-geo-stop-name">{n.name}</span>
              <span className="pt-geo-stop-km">{n.km} km</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
