import React, { useMemo, useState } from 'react';
import { Globe, MapPin, ZoomIn, ZoomOut } from 'lucide-react';

// Exact equirectangular projection (1000 x 500) shared by both landmass outlines and live pins
const MAP_W = 1000;
const MAP_H = 500;

function project(lat, lng) {
  const x = ((lng + 180) / 360) * MAP_W;
  const y = ((90 - lat) / 180) * MAP_H;
  return [x, y];
}

function polyPath(coords) {
  if (!coords.length) return '';
  return (
    coords
      .map(([lng, lat], idx) => {
        const [x, y] = project(lat, lng);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ') + ' Z'
  );
}

// Accurate simplified [lng, lat] landmass polygons so pins align 1:1 with geography
const LANDMASSES = [
  // North America
  [
    [-168, 66], [-162, 70], [-140, 70], [-125, 70], [-110, 68], [-94, 64], [-80, 62],
    [-64, 60], [-56, 52], [-60, 46], [-67, 45], [-70, 42], [-75, 35], [-81, 25],
    [-83, 29], [-90, 29], [-97, 26], [-97, 20], [-87, 21], [-88, 16], [-83, 10],
    [-78, 8], [-82, 9], [-87, 13], [-93, 15], [-105, 20], [-110, 24], [-117, 32],
    [-124, 40], [-125, 49], [-136, 58], [-152, 60], [-162, 55], [-166, 60],
  ],
  // Greenland
  [
    [-44, 60], [-36, 66], [-22, 70], [-18, 78], [-32, 83], [-52, 82], [-68, 77],
    [-58, 70], [-52, 64],
  ],
  // South America
  [
    [-78, 9], [-72, 12], [-62, 10], [-52, 5], [-48, 0], [-35, -6], [-35, -10],
    [-39, -15], [-41, -22], [-48, -26], [-53, -33], [-58, -38], [-65, -43],
    [-68, -52], [-72, -55], [-75, -48], [-73, -38], [-71, -30], [-70, -18],
    [-77, -12], [-81, -5], [-79, 2],
  ],
  // Continental Europe + Iberia
  [
    [-9.5, 37.0], [-9.2, 41.8], [-8.8, 43.3], [-2.0, 43.4], [-4.8, 48.4], [2.0, 51.0],
    [5.0, 53.3], [8.5, 54.0], [10.0, 57.5], [12.0, 55.5], [15.0, 54.5], [20.0, 55.0],
    [24.0, 59.5], [29.0, 60.5], [22.0, 64.0], [25.0, 66.0], [20.0, 69.5], [28.0, 71.0],
    [32.0, 69.5], [40.0, 67.0], [44.0, 66.0], [52.0, 68.0], [60.0, 68.0], [60.0, 55.0],
    [50.0, 47.0], [42.0, 43.0], [36.0, 45.0], [30.0, 46.5], [28.5, 41.2], [26.0, 40.5],
    [23.5, 37.0], [20.0, 39.5], [18.5, 42.5], [13.5, 45.7], [12.5, 44.0], [16.0, 41.0],
    [18.5, 40.2], [15.8, 38.0], [13.0, 41.3], [9.0, 44.4], [5.0, 43.3], [3.2, 42.3],
    [0.0, 39.0], [-2.0, 36.7], [-5.6, 36.0], [-7.4, 37.2],
  ],
  // Scandinavia (Norway / Sweden)
  [
    [5.0, 60.0], [6.5, 62.5], [11.0, 65.5], [16.0, 69.0], [22.0, 70.5], [28.0, 71.0],
    [24.0, 66.0], [20.0, 63.0], [18.5, 59.5], [16.0, 56.0], [12.5, 56.0], [11.0, 59.0],
    [8.0, 58.0],
  ],
  // Great Britain
  [
    [-5.5, 50.1], [-3.0, 51.3], [-4.5, 53.3], [-5.2, 55.5], [-5.8, 57.8], [-3.0, 58.6],
    [-1.8, 57.5], [-1.5, 55.0], [1.7, 52.5], [1.4, 51.1], [-1.5, 50.7],
  ],
  // Ireland
  [
    [-10.2, 51.6], [-9.8, 53.5], [-8.2, 55.2], [-6.0, 55.0], [-6.1, 53.0], [-6.4, 52.2],
    [-8.5, 51.6],
  ],
  // Iceland
  [
    [-24.0, 64.0], [-23.0, 66.2], [-15.0, 66.2], [-13.8, 64.6], [-19.0, 63.5],
  ],
  // Africa
  [
    [-17.5, 14.7], [-16.0, 21.0], [-13.0, 28.0], [-6.0, 35.8], [3.0, 36.8], [10.5, 37.2],
    [11.5, 33.0], [20.0, 32.5], [25.0, 31.5], [32.5, 31.2], [35.0, 26.0], [38.0, 20.0],
    [43.2, 12.6], [51.2, 11.8], [49.0, 5.0], [41.0, -2.0], [40.5, -10.5], [40.0, -15.5],
    [35.0, -20.0], [32.8, -26.0], [28.0, -33.0], [20.0, -34.8], [18.4, -34.0],
    [15.0, -26.0], [12.0, -17.0], [13.2, -9.0], [9.2, -1.0], [9.5, 4.0], [3.0, 6.4],
    [-4.0, 5.2], [-8.0, 4.5], [-13.0, 9.0], [-16.5, 12.0],
  ],
  // Madagascar
  [
    [44.0, -25.0], [47.0, -25.0], [50.0, -15.5], [49.3, -12.0], [46.5, -15.5], [43.5, -21.0],
  ],
  // Asia + Middle East
  [
    [26.5, 40.5], [36.0, 41.5], [41.5, 41.5], [50.0, 47.0], [60.0, 55.0], [60.0, 68.0],
    [72.0, 72.0], [95.0, 75.0], [120.0, 73.0], [145.0, 71.0], [170.0, 68.0], [178.0, 65.0],
    [162.0, 60.0], [156.0, 51.0], [142.0, 54.0], [135.0, 44.0], [129.0, 35.0], [126.0, 37.5],
    [122.0, 40.0], [118.0, 38.5], [122.0, 31.0], [119.5, 25.0], [114.0, 22.2], [108.0, 21.5],
    [109.2, 12.5], [105.0, 9.0], [100.5, 13.5], [103.8, 1.3], [100.0, 6.0], [97.5, 16.5],
    [92.0, 21.0], [88.0, 22.0], [80.2, 13.0], [77.5, 8.1], [72.8, 19.0], [68.0, 23.5],
    [61.5, 25.2], [56.5, 26.2], [50.0, 29.5], [56.0, 22.5], [52.0, 16.0], [43.5, 12.6],
    [39.0, 21.5], [35.0, 29.5], [35.5, 36.5], [27.0, 37.0],
  ],
  // Japan
  [
    [130.0, 31.5], [135.5, 34.0], [140.5, 35.5], [141.5, 40.5], [145.0, 43.5],
    [141.5, 45.0], [139.5, 40.0], [136.5, 36.5], [131.0, 34.0],
  ],
  // Indonesia / Philippines simplified
  [
    [95.5, 5.5], [105.0, -5.8], [114.5, -8.5], [122.0, -8.5], [118.0, -5.5], [106.0, -2.0],
  ],
  // Australia
  [
    [114.0, -22.0], [122.0, -18.0], [131.0, -12.0], [136.5, -12.5], [142.5, -11.0],
    [146.0, -18.0], [153.5, -28.0], [150.0, -37.5], [141.0, -38.5], [135.5, -34.5],
    [129.0, -32.0], [115.0, -34.0], [113.5, -26.0],
  ],
  // New Zealand
  [
    [167.0, -46.0], [172.0, -43.5], [174.5, -41.0], [178.0, -37.5], [173.5, -35.0],
    [173.0, -39.5], [169.5, -43.0],
  ],
];

// Subtle Portugal highlight silhouette
const PORTUGAL_POLY = [
  [-9.5, 37.0], [-8.9, 38.7], [-9.4, 38.8], [-8.9, 41.1], [-8.8, 41.9],
  [-8.2, 42.1], [-6.6, 41.9], [-6.2, 41.6], [-7.0, 40.2], [-7.5, 38.5],
  [-7.4, 37.2],
];

function countryFlag(code) {
  const cc = String(code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc) || cc === 'XX') return '🌍';
  return String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

export default function LiveWorldMap({ geoMap }) {
  const [windowKey, setWindowKey] = useState('online'); // 'online' | 'h24' | 'd7'
  const [zoomRegion, setZoomRegion] = useState('world'); // 'world' | 'europe'
  const [selectedKey, setSelectedKey] = useState(null);

  const activeData = useMemo(() => {
    if (!geoMap) return { points: [], countries: [], cities: [] };
    return geoMap[windowKey] || { points: [], countries: [], cities: [] };
  }, [geoMap, windowKey]);

  const landmassPaths = useMemo(() => LANDMASSES.map(polyPath), []);
  const portugalPath = useMemo(() => polyPath(PORTUGAL_POLY), []);

  // Europe / Atlantic diaspora zoom viewBox (covers Azores, Madeira, Portugal, UK, France, Switzerland, Luxembourg, Germany)
  const viewBox = zoomRegion === 'europe' ? '400 72 195 110' : `0 0 ${MAP_W} ${MAP_H}`;
  const isZoomed = zoomRegion === 'europe';

  const selectedPoint = useMemo(() => {
    if (!selectedKey) return null;
    return activeData.points.find((p) => p.key === selectedKey) || null;
  }, [activeData.points, selectedKey]);

  const totalMapped = useMemo(
    () => activeData.points.reduce((acc, p) => acc + (p.count || 0), 0),
    [activeData.points]
  );

  return (
    <div className="card stack-md">
      <div className="row-between" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
        <div>
          <strong style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Globe size={17} color="var(--azulejo)" />
            Mapa Global de Jogadores
          </strong>
          <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', marginTop: '0.15rem' }}>
            {windowKey === 'online'
              ? `Localização aproximada dos jogadores ligados agora (${totalMapped} mapeados nos últimos 5 min).`
              : windowKey === 'h24'
                ? `De onde jogaram nas últimas 24 horas (${totalMapped} sessões mapeadas).`
                : `De onde jogaram nos últimos 7 dias (${totalMapped} sessões mapeadas).`}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {[
            ['online', '🟢 Agora (5m)'],
            ['h24', '24h'],
            ['d7', '7 dias'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`btn btn-sm ${windowKey === k ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setWindowKey(k);
                setSelectedKey(null);
              }}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => setZoomRegion((z) => (z === 'world' ? 'europe' : 'world'))}
            title={isZoomed ? 'Ver mapa do mundo inteiro' : 'Focar em Portugal e Europa'}
          >
            {isZoomed ? <ZoomOut size={14} /> : <ZoomIn size={14} />}
            {isZoomed ? 'Mundo' : '🇵🇹 Europa'}
          </button>
        </div>
      </div>

      {/* Interactive SVG World Map */}
      <div
        style={{
          position: 'relative',
          borderRadius: '14px',
          overflow: 'hidden',
          border: '1.5px solid var(--border)',
          background: 'linear-gradient(180deg, #0b2438 0%, #0f3552 55%, #0c2b44 100%)',
        }}
      >
        <svg
          viewBox={viewBox}
          role="img"
          aria-label="Mapa mundial de jogadores ativos da Voltinha"
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            aspectRatio: isZoomed ? '16 / 9' : '2 / 1',
            transition: 'all 0.25s ease',
          }}
          onClick={() => setSelectedKey(null)}
        >
          {/* Subtle latitude / longitude grid */}
          <g stroke="rgba(148, 197, 232, 0.12)" strokeWidth={isZoomed ? 0.35 : 0.7}>
            {[-60, -30, 0, 30, 60].map((lat) => {
              const [, y] = project(lat, 0);
              return <line key={`lat-${lat}`} x1={0} y1={y} x2={MAP_W} y2={y} />;
            })}
            {[-120, -60, 0, 60, 120].map((lng) => {
              const [x] = project(0, lng);
              return <line key={`lng-${lng}`} x1={x} y1={0} x2={x} y2={MAP_H} />;
            })}
          </g>

          {/* Continents */}
          <g fill="#1c4b6e" stroke="#35729e" strokeWidth={isZoomed ? 0.45 : 0.85} strokeLinejoin="round">
            {landmassPaths.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>

          {/* Portugal subtle highlight */}
          <path
            d={portugalPath}
            fill="#287196"
            stroke="#5ed3e6"
            strokeWidth={isZoomed ? 0.65 : 1}
            strokeLinejoin="round"
          />

          {/* Live User Pins */}
          {activeData.points.map((pt) => {
            const [x, y] = project(pt.lat, pt.lng);
            const scale = isZoomed ? 0.42 : 1;
            const baseR = Math.min(11, 4.2 + Math.sqrt(pt.count) * 1.6) * scale;
            const isSelected = selectedKey === pt.key;
            const isOnline = windowKey === 'online';
            const fill = isOnline ? '#22e58b' : '#fbbf24';
            const stroke = isSelected ? '#ffffff' : '#082032';

            return (
              <g
                key={pt.key}
                transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}
                style={{ cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedKey(isSelected ? null : pt.key);
                }}
              >
                {/* Pulsing radar ring for online users */}
                {isOnline && (
                  <circle r={baseR * 2.2} fill="none" stroke="#22e58b" strokeWidth={1.1 * scale} opacity="0.55">
                    <animate
                      attributeName="r"
                      from={(baseR * 1.1).toFixed(2)}
                      to={(baseR * 3.1).toFixed(2)}
                      dur="2.2s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      from="0.75"
                      to="0"
                      dur="2.2s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}

                {/* Glow halo */}
                <circle r={baseR * 1.5} fill={fill} opacity="0.22" />

                {/* Main dot */}
                <circle r={baseR} fill={fill} stroke={stroke} strokeWidth={(isSelected ? 1.8 : 1.1) * scale}>
                  <title>
                    {`${pt.city}, ${pt.country} — ${pt.count} ${pt.count === 1 ? 'jogador' : 'jogadores'}${pt.signedIn ? ` (${pt.signedIn} com conta Google)` : ''}`}
                  </title>
                </circle>

                {/* Count label inside larger dots */}
                {pt.count > 1 && (
                  <text
                    y={baseR * 0.35}
                    textAnchor="middle"
                    fill="#062030"
                    fontWeight="800"
                    fontSize={Math.max(4.5, baseR * 0.95)}
                    style={{ pointerEvents: 'none', userSelect: 'none' }}
                  >
                    {pt.count}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Empty overlay if no geo sessions yet */}
        {activeData.points.length === 0 && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
              padding: '1rem',
            }}
          >
            <div
              style={{
                background: 'rgba(8, 28, 46, 0.85)',
                color: '#e2f1fb',
                padding: '0.55rem 0.95rem',
                borderRadius: '999px',
                fontSize: '0.84rem',
                fontWeight: 600,
                border: '1px solid rgba(94, 211, 230, 0.35)',
                textAlign: 'center',
              }}
            >
              {windowKey === 'online'
                ? 'Sem localizações novas nos últimos 5 min — tenta alternar para 24h ou aguarda novos pings.'
                : 'Ainda sem sessões geolocalizadas neste período (os novos acessos começam a aparecer já).'}
            </div>
          </div>
        )}

        {/* Selected pin details floating pill */}
        {selectedPoint && (
          <div
            style={{
              position: 'absolute',
              left: '0.75rem',
              bottom: '0.75rem',
              background: 'rgba(7, 24, 39, 0.92)',
              color: '#f0f8ff',
              padding: '0.55rem 0.85rem',
              borderRadius: '10px',
              border: '1px solid rgba(94, 211, 230, 0.45)',
              fontSize: '0.84rem',
              boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
              maxWidth: 'calc(100% - 1.5rem)',
            }}
          >
            <div style={{ fontWeight: 700 }}>
              {countryFlag(selectedPoint.countryCode)} {selectedPoint.city}
              {selectedPoint.region && selectedPoint.region !== selectedPoint.city ? `, ${selectedPoint.region}` : ''} · {selectedPoint.country}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#a5d8ef', marginTop: '0.15rem' }}>
              <strong>{selectedPoint.count}</strong> {selectedPoint.count === 1 ? 'utilizador' : 'utilizadores'}
              {selectedPoint.signedIn > 0 ? ` · ${selectedPoint.signedIn} com conta Google` : ''}
            </div>
          </div>
        )}
      </div>

      {/* Country & City breakdown */}
      {(activeData.countries.length > 0 || activeData.cities.length > 0) && (
        <div className="grid-2">
          <div className="card-subtle stack-sm">
            <strong style={{ fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Globe size={14} color="var(--azulejo)" />
              Países ({activeData.countries.length})
            </strong>
            <div className="party-mini-scores">
              {activeData.countries.map((c) => (
                <span key={c.countryCode} className="party-mini-chip">
                  <span>{countryFlag(c.countryCode)} {c.country}</span>
                  <strong>{c.count}</strong>
                </span>
              ))}
            </div>
          </div>

          <div className="card-subtle stack-sm">
            <strong style={{ fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <MapPin size={14} color="var(--azulejo)" />
              Cidades principais
            </strong>
            <div className="party-mini-scores">
              {activeData.cities.map((ci) => (
                <span key={`${ci.city}-${ci.countryCode}`} className="party-mini-chip">
                  <span>{countryFlag(ci.countryCode)} {ci.city}</span>
                  <strong>{ci.count}</strong>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
