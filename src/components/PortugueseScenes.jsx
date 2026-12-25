import React from 'react';
import { GarageVehicleSvg } from './VoltinhaArt.jsx';

/**
 * 4 Slim Artsy Modern Indie Pixel-Art Banners (1/3 shorter, ZERO text over art)
 * -----------------------------------------------------------------------------
 * Chunky visible pixels, flat colour blocks, subtle ordered dithering, lots of empty sky.
 * One subtle Portuguese hint per scene — indie game poster, not tourist postcard:
 *   1. PortugueseRoadScene    (Hoje)    — Open road to the horizon, scooter, small distant lighthouse
 *   2. BombRooftopScene       (Bomba)   — Dusk/night deep-blue rooftops, one tiny yellow tram, lit fuse
 *   3. DouroRankingScene      (Ranking) — Layered terraced hills as colour stripes, one tiny boat
 *   4. LighthouseArchiveScene (Arquivo) — Ocean in horizontal bands, two striped beach huts
 */

export function PortugueseRoadScene({
  km = 0,
  routeName = 'Voltinha por Portugal',
  stepLabel = '',
  variant = 'play', // 'hero-tall' | 'play'
  avatarId = 'classic',
}) {
  const isPlay = variant === 'play';
  const isHeroTall = variant === 'hero-tall';
  const clampedKm = Math.max(0, Math.min(700, Number(km || 0)));
  const pct = isHeroTall ? 24 : Math.max(8, Math.min(88, (clampedKm / 700) * 100));

  return (
    <div className="pt-indie-wrap" aria-label={`Percurso ${routeName}`}>
      <div className={`pt-indie-banner pt-indie-${variant}`}>
        <svg
          className="pt-indie-svg"
          viewBox="0 0 160 40"
          preserveAspectRatio="xMidYMax slice"
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
          {/* Open Atlantic sky in flat bands + subtle pixel dithering */}
          <rect x="0" y="0" width="160" height="18" fill="#0B6FD3" />
          <rect x="0" y="18" width="160" height="5" fill="#2A8AE8" />
          <rect x="0" y="23" width="160" height="4" fill="#68B5F5" />
          {/* Ordered pixel dither dots between sky bands */}
          <g fill="#2A8AE8">
            <rect x="6" y="17" width="2" height="1" />
            <rect x="14" y="17" width="2" height="1" />
            <rect x="26" y="17" width="2" height="1" />
            <rect x="42" y="17" width="2" height="1" />
            <rect x="58" y="17" width="2" height="1" />
            <rect x="74" y="17" width="2" height="1" />
            <rect x="92" y="17" width="2" height="1" />
            <rect x="110" y="17" width="2" height="1" />
            <rect x="128" y="17" width="2" height="1" />
            <rect x="146" y="17" width="2" height="1" />
          </g>
          <g fill="#68B5F5">
            <rect x="10" y="22" width="2" height="1" />
            <rect x="30" y="22" width="2" height="1" />
            <rect x="50" y="22" width="2" height="1" />
            <rect x="70" y="22" width="2" height="1" />
            <rect x="96" y="22" width="2" height="1" />
            <rect x="120" y="22" width="2" height="1" />
            <rect x="142" y="22" width="2" height="1" />
          </g>
          {/* Small warm sunshine-yellow pixel sun */}
          <rect x="124" y="6" width="6" height="6" fill="#FFC22E" />
          <rect x="125" y="5" width="4" height="8" fill="#FFC22E" />
          <rect x="123" y="7" width="8" height="4" fill="#FFC22E" />

          {/* Calm distant horizon bands (sea + pine headland) */}
          <rect x="0" y="27" width="160" height="3" fill="#0B5CA8" />
          <rect x="0" y="29" width="54" height="3" fill="#12995A" />
          <rect x="122" y="27" width="38" height="5" fill="#12995A" />

          {/* Small distant red-and-white striped lighthouse on right headland */}
          <g transform="translate(141, 15)">
            <rect x="1" y="0" width="4" height="2" fill="#E8502B" />
            <rect x="1" y="2" width="4" height="2" fill="#FFC22E" />
            <rect x="1" y="4" width="4" height="2" fill="#FFFBF4" />
            <rect x="1" y="6" width="4" height="2" fill="#E8502B" />
            <rect x="0" y="8" width="6" height="2" fill="#FFFBF4" />
            <rect x="0" y="10" width="6" height="2" fill="#E8502B" />
            <rect x="0" y="12" width="6" height="1" fill="#FFFBF4" />
          </g>

          {/* Open coastal road to the horizon */}
          <rect x="0" y="32" width="160" height="8" fill="#2B303A" />
          <rect x="0" y="32" width="160" height="1" fill="#E8E1D5" />
          <g className="pt-indie-dashes" fill="#FFFBF4" opacity="0.85">
            <rect x="4" y="35" width="7" height="1" />
            <rect x="20" y="35" width="7" height="1" />
            <rect x="36" y="35" width="7" height="1" />
            <rect x="52" y="35" width="7" height="1" />
            <rect x="68" y="35" width="7" height="1" />
            <rect x="84" y="35" width="7" height="1" />
            <rect x="100" y="35" width="7" height="1" />
            <rect x="116" y="35" width="7" height="1" />
            <rect x="132" y="35" width="7" height="1" />
            <rect x="148" y="35" width="7" height="1" />
          </g>
        </svg>

        {/* Terracotta progress trail along road edge (play/summary only) */}
        {isPlay && <div className="pt-indie-trail" style={{ width: `${pct}%` }} />}

        {/* Scooter / equipped vehicle advancing along the road */}
        <div
          className={`pt-indie-vehicle ${isHeroTall ? 'pt-scene-van-cruise' : ''}`}
          style={isHeroTall ? undefined : { left: `${pct}%` }}
          aria-hidden="true"
        >
          <GarageVehicleSvg id={avatarId || 'classic'} width={36} height={23} />
        </div>
      </div>

      {/* Clean unclipped scale tucked neatly BELOW the illustration (zero text over art) */}
      {isPlay && (
        <div className="pt-indie-scale">
          <span>0 km</span>
          <span className="pt-indie-scale-mid">{stepLabel || `${clampedKm} km`}</span>
          <span>700 km</span>
        </div>
      )}
    </div>
  );
}

/**
 * 2. Bomba Banner — Dusk/night deep-blue rooftops, one tiny moving yellow tram, lit fuse focal point
 */
export function BombRooftopScene() {
  return (
    <div className="pt-indie-banner pt-indie-slim" aria-hidden="true">
      <svg
        className="pt-indie-svg"
        viewBox="0 0 160 36"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
      >
        {/* Deep indigo night sky + warm sunset horizon dithering */}
        <rect x="0" y="0" width="160" height="16" fill="#0D2245" />
        <rect x="0" y="16" width="160" height="6" fill="#183666" />
        <rect x="0" y="22" width="160" height="4" fill="#6F3748" />
        <rect x="0" y="26" width="160" height="4" fill="#C94F32" />
        {/* Pixel dithering */}
        <g fill="#183666">
          <rect x="8" y="15" width="2" height="1" />
          <rect x="24" y="15" width="2" height="1" />
          <rect x="44" y="15" width="2" height="1" />
          <rect x="68" y="15" width="2" height="1" />
          <rect x="92" y="15" width="2" height="1" />
          <rect x="116" y="15" width="2" height="1" />
          <rect x="140" y="15" width="2" height="1" />
        </g>
        {/* 3 tiny pixel stars in empty sky */}
        <rect x="28" y="6" width="1" height="1" fill="#FFC22E" />
        <rect x="118" y="5" width="1" height="1" fill="#FFFBF4" />
        <rect x="132" y="10" width="1" height="1" fill="#FFC22E" />

        {/* Overhead tram wire */}
        <rect x="52" y="24" width="108" height="1" fill="#1E3A66" opacity="0.65" />

        {/* One tiny moving yellow Tram 28 */}
        <g className="pt-indie-tram">
          <rect x="98" y="25" width="4" height="1" fill="#CBD5E1" />
          <rect x="94" y="26" width="12" height="3" fill="#FFFBF4" />
          <rect x="95" y="27" width="3" height="2" fill="#0B6FD3" />
          <rect x="99" y="27" width="3" height="2" fill="#0B6FD3" />
          <rect x="103" y="27" width="2" height="2" fill="#0B6FD3" />
          <rect x="94" y="29" width="12" height="3" fill="#FFC22E" />
          <rect x="96" y="32" width="2" height="1" fill="#16161D" />
          <rect x="102" y="32" width="2" height="1" fill="#16161D" />
        </g>

        {/* Minimalist deep-blue night rooftops */}
        <g fill="#0E1B33">
          <rect x="0" y="27" width="22" height="9" />
          <rect x="4" y="25" width="14" height="2" />
          <rect x="24" y="29" width="26" height="7" />
          <rect x="28" y="27" width="18" height="2" />
          <rect x="52" y="31" width="60" height="5" />
          <rect x="114" y="28" width="20" height="8" />
          <rect x="118" y="26" width="12" height="2" />
          <rect x="136" y="26" width="24" height="10" />
        </g>
        {/* Warm lit windows */}
        <g fill="#FFC22E">
          <rect x="6" y="30" width="2" height="2" />
          <rect x="12" y="30" width="2" height="2" />
          <rect x="122" y="31" width="2" height="2" />
          <rect x="144" y="29" width="2" height="2" />
          <rect x="150" y="29" width="2" height="2" />
        </g>

        {/* Focal point: chunky pixel bomb with burning sparkling fuse */}
        <g transform="translate(56, 12)">
          {/* Curved pixel fuse */}
          <rect x="8" y="4" width="2" height="2" fill="#E8D7B9" />
          <rect x="10" y="2" width="2" height="2" fill="#E8D7B9" />
          {/* Animated lit spark */}
          <g className="bomb-pixel-spark">
            <rect x="12" y="1" width="2" height="2" fill="#FFC22E" />
            <rect x="14" y="0" width="2" height="2" fill="#E8502B" />
            <rect x="11" y="0" width="1" height="1" fill="#FFFBF4" />
            <rect x="14" y="3" width="1" height="1" fill="#FFC22E" />
          </g>
          {/* Cap */}
          <rect x="5" y="6" width="6" height="2" fill="#64748B" />
          {/* Bomb body */}
          <rect x="3" y="8" width="10" height="2" fill="#16161D" />
          <rect x="1" y="10" width="14" height="6" fill="#16161D" />
          <rect x="3" y="16" width="10" height="2" fill="#16161D" />
          {/* Crisp highlight */}
          <rect x="3" y="10" width="2" height="2" fill="#FFFBF4" />
          <rect x="3" y="12" width="1" height="2" fill="#94A3B8" />
          <rect x="11" y="14" width="2" height="2" fill="#E8502B" />
        </g>
      </svg>
    </div>
  );
}

/**
 * 3. Ranking Banner — Layered terraced Douro hills as flat colour stripes, one tiny gliding boat
 */
export function DouroRankingScene() {
  return (
    <div className="pt-indie-banner pt-indie-slim" aria-hidden="true">
      <svg
        className="pt-indie-svg"
        viewBox="0 0 160 36"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
      >
        {/* Lots of calm empty warm-blue sky */}
        <rect x="0" y="0" width="160" height="14" fill="#0B6FD3" />
        <rect x="0" y="14" width="160" height="4" fill="#3C95EC" />
        <rect x="18" y="4" width="5" height="5" fill="#FFC22E" />

        {/* Layered terraced hills as flat horizontal colour stripes */}
        <rect x="0" y="18" width="160" height="3" fill="#12995A" />
        <rect x="0" y="21" width="160" height="3" fill="#1CB069" />
        <rect x="0" y="24" width="160" height="3" fill="#0E7C48" />
        {/* Subtle terrace contour steps */}
        <rect x="0" y="16" width="56" height="2" fill="#12995A" />
        <rect x="96" y="16" width="64" height="2" fill="#12995A" />

        {/* Calm Atlantic-blue Douro river strip */}
        <rect x="0" y="27" width="160" height="9" fill="#0B6FD3" />
        <rect x="0" y="31" width="160" height="5" fill="#0958AA" />

        {/* One tiny gliding Rabelo boat */}
        <g className="pt-indie-boat">
          <rect x="78" y="20" width="1" height="8" fill="#16161D" />
          <rect x="79" y="21" width="5" height="5" fill="#FFFBF4" />
          <rect x="84" y="22" width="2" height="3" fill="#FFFBF4" />
          <rect x="73" y="28" width="13" height="2" fill="#E8502B" />
          <rect x="75" y="30" width="9" height="1" fill="#16161D" />
        </g>
      </svg>
    </div>
  );
}

/**
 * 4. Arquivo Banner — Ocean in horizontal bands, two tiny striped beach huts, lots of empty sky
 */
export function LighthouseArchiveScene() {
  return (
    <div className="pt-indie-banner pt-indie-slim" aria-hidden="true">
      <svg
        className="pt-indie-svg"
        viewBox="0 0 160 36"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
      >
        {/* Lots of calm empty sky */}
        <rect x="0" y="0" width="160" height="16" fill="#0B6FD3" />
        <rect x="0" y="16" width="160" height="4" fill="#4BA3F2" />

        {/* Ocean in crisp horizontal bands */}
        <rect x="0" y="20" width="160" height="4" fill="#0854A5" />
        <rect x="0" y="24" width="160" height="4" fill="#1384D6" />
        <rect x="0" y="28" width="160" height="2" fill="#FFFBF4" opacity="0.85" />

        {/* Warm sand strip */}
        <rect x="0" y="30" width="160" height="6" fill="#FFE08A" />

        {/* Two tiny Costa Nova striped beach huts */}
        <g transform="translate(26, 21)">
          <rect x="1" y="0" width="8" height="2" fill="#E8502B" />
          <rect x="0" y="2" width="10" height="8" fill="#FFFBF4" />
          <rect x="2" y="2" width="2" height="8" fill="#0B6FD3" />
          <rect x="6" y="2" width="2" height="8" fill="#0B6FD3" />
        </g>
        <g transform="translate(42, 22)">
          <rect x="1" y="0" width="8" height="2" fill="#E8502B" />
          <rect x="0" y="2" width="10" height="7" fill="#FFFBF4" />
          <rect x="2" y="2" width="2" height="7" fill="#FFC22E" />
          <rect x="6" y="2" width="2" height="7" fill="#FFC22E" />
        </g>
      </svg>
    </div>
  );
}
