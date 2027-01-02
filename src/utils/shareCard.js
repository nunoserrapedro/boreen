import { getRouteById } from '../data/routes.js';

const PNG_W = 1080;
const PNG_H = 1350;
const GIF_W = 540;
const GIF_H = 675;
const GIF_FRAMES = 22;
const GIF_DELAY_MS = 160;

const POSTAL_FAUNA_SPRITES = {
  pardal: '/images/sprites/ani_pardal.png?v=3',
  ourico: '/images/sprites/ani_ourico.png?v=3',
  raposa: '/images/sprites/ani_raposa.png?v=3',
  lebre: '/images/sprites/ani_lebre.png?v=3',
  lontra: '/images/sprites/ani_lontra.png?v=3',
  lince: '/images/sprites/ani_lince.png?v=3',
};

const POSTAL_VEHICLE_SPRITES = {
  classic: '/images/sprites/veh_famel_rider.png',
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

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(ctx, img, x, y, w, h, alignY = 0.5) {
  if (!img || !img.width || !img.height) return;
  const srcRatio = img.width / img.height;
  const dstRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (srcRatio > dstRatio) {
    sw = img.height * dstRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / dstRatio;
    sy = (img.height - sh) * alignY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapLines(ctx, text, maxW, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return ['VOLTINHA'];
  const lines = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${cur} ${words[i]}`;
    if (ctx.measureText(test).width <= maxW) {
      cur = test;
    } else {
      lines.push(cur);
      cur = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [cur, ...words.slice(i + 1)].join(' ');
        cur = rest;
        break;
      }
    }
  }
  lines.push(cur);
  return lines.slice(0, maxLines);
}

function drawFestivalLaurel(ctx, cx, cy, line1, line2, color = '#FFC22E') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 4;

  // Left & right laurel arcs with leaves
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 62, side === -1 ? Math.PI * 0.68 : -Math.PI * 0.25, side === -1 ? Math.PI * 1.25 : Math.PI * 0.32);
    ctx.stroke();

    for (let k = 0; k < 5; k++) {
      const a = side === -1 ? Math.PI * (0.76 + k * 0.11) : Math.PI * (0.24 - k * 0.11);
      const lx = cx + Math.cos(a) * 63;
      const ly = cy + Math.sin(a) * 63;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a + side * 0.55);
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 32px Georgia, "Times New Roman", serif';
  ctx.fillText(line1, cx, line2 ? cy - 11 : cy);
  if (line2) {
    ctx.font = '800 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(line2, cx, cy + 19);
  }
  ctx.restore();
}

function drawPixelSeagull(ctx, x, y, phase, scale = 1) {
  // phase in [0, 2*PI): smoothly flaps wings up, mid, down
  const flap = Math.sin(phase);
  const wingY = Math.round(flap * 10 * scale);
  const s = 4 * scale;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Crisp pixel-art seagull silhouette (dark outline + bright white body/wings)
  ctx.strokeStyle = '#16161D';
  ctx.lineWidth = Math.max(2, 2.2 * scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outline wings
  ctx.beginPath();
  ctx.moveTo(-6 * s, wingY - s * 0.5);
  ctx.quadraticCurveTo(-2.5 * s, -2.2 * s + wingY * 0.4, 0, 0);
  ctx.quadraticCurveTo(2.5 * s, -2.2 * s + wingY * 0.4, 6 * s, wingY - s * 0.5);
  ctx.stroke();

  // Inner bright white wings
  ctx.strokeStyle = '#FFFDF9';
  ctx.lineWidth = Math.max(1.5, 1.5 * scale);
  ctx.beginPath();
  ctx.moveTo(-5.5 * s, wingY - s * 0.4);
  ctx.quadraticCurveTo(-2.4 * s, -1.9 * s + wingY * 0.4, 0, 0);
  ctx.quadraticCurveTo(2.4 * s, -1.9 * s + wingY * 0.4, 5.5 * s, wingY - s * 0.4);
  ctx.stroke();

  ctx.restore();
}

function drawFaunaRow(ctx, answers, loaded, startX, centerY, iconSize, gap) {
  const list = Array.isArray(answers) ? answers.slice(0, 7) : [];
  for (let i = 0; i < 7; i++) {
    const a = list[i];
    const x = startX + i * (iconSize + gap);
    const y = centerY - iconSize / 2;
    const spriteUrl = a?.matched ? POSTAL_FAUNA_SPRITES[a.animalId] : null;
    const sp = spriteUrl ? loaded.get(spriteUrl) : null;
    if (sp) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sp, x, y, iconSize, iconSize);
      ctx.restore();
    } else {
      // Subtle empty stop dot for missed answer
      ctx.save();
      ctx.fillStyle = 'rgba(22, 22, 29, 0.14)';
      ctx.beginPath();
      ctx.arc(x + iconSize / 2, centerY, iconSize * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

/**
 * Determine which cinema poster style to show for a given journey/day.
 * Alternates cleanly every 24 hours: odd editions -> Road Movie, even editions -> Vintage 60s.
 */
export function getPostalVariantForJourney(journey, variantOverride = null) {
  if (variantOverride === 'road_movie' || variantOverride === 'vintage_60s') {
    return variantOverride;
  }
  const num = Number(journey?.number || 0);
  if (num > 0) {
    return num % 2 === 1 ? 'road_movie' : 'vintage_60s';
  }
  const dayNum = Math.floor(Date.now() / 86400000);
  return dayNum % 2 === 1 ? 'road_movie' : 'vintage_60s';
}

/**
 * Draw Poster 1: "Road Movie Português" (1080×1350 coordinate space, scales cleanly to 540×675 GIF)
 * Animated: cruising vehicle along the coastal horizon, gentle suspension bounce, drifting clouds,
 * subtle exhaust puffs, and pulsing golden lighthouse beacon.
 */
function drawRoadMovieFrame(ctx, state, t) {
  const {
    numStr,
    titleText,
    totalKm,
    answers,
    rank,
    totalPlayers,
    percentile,
    loaded,
    vehicleSrc,
  } = state;

  // 1. Warm vintage cinema poster paper border
  ctx.fillStyle = '#F4EFE4';
  ctx.fillRect(0, 0, PNG_W, PNG_H);

  const m = 34;
  const posterX = m;
  const posterY = m;
  const posterW = PNG_W - m * 2;
  const posterH = 928;

  ctx.save();
  ctx.beginPath();
  ctx.rect(posterX, posterY, posterW, posterH);
  ctx.clip();

  // 2. Seamless full-bleed coastal road scene with soft upper twilight-sky vignette for title contrast
  const bgImg = loaded.get('/images/banners/hoje-road-clean.jpg?v=3');
  if (bgImg) {
    // Stretch top sky smoothly into the upper 36% and draw the road/coast cleanly in the lower 64%
    const sceneH = 600;
    const sceneY = posterY + posterH - sceneH;
    // Sample top sky band cleanly to eliminate any horizontal seam
    ctx.drawImage(bgImg, 0, 0, bgImg.width, 60, posterX, posterY, posterW, sceneY - posterY + 8);
    drawCoverImage(ctx, bgImg, posterX, sceneY, posterW, sceneH, 1.0);
    // Gentle twilight atmospheric veil across top sky so credits & title stay ultra-legible
    const topVeil = ctx.createLinearGradient(0, posterY, 0, posterY + 390);
    topVeil.addColorStop(0, 'rgba(32, 56, 98, 0.42)');
    topVeil.addColorStop(0.55, 'rgba(232, 236, 240, 0.28)');
    topVeil.addColorStop(1, 'rgba(232, 236, 240, 0)');
    ctx.fillStyle = topVeil;
    ctx.fillRect(posterX, posterY, posterW, 390);
  } else {
    ctx.fillStyle = '#5D99D6';
    ctx.fillRect(posterX, posterY, posterW, posterH);
  }

  // 3. Animated drifting clouds in the middle sky
  const cloudDrift = t * 140;
  ctx.fillStyle = 'rgba(255, 251, 244, 0.55)';
  const drawCloud = (cx, cy, cw, ch) => {
    drawRoundedRect(ctx, cx, cy, cw, ch, ch / 2);
    ctx.fill();
    drawRoundedRect(ctx, cx + cw * 0.18, cy - ch * 0.45, cw * 0.52, ch * 0.75, ch / 2);
    ctx.fill();
  };
  drawCloud(posterX + ((90 + cloudDrift) % (posterW + 160)) - 120, posterY + 470, 118, 20);
  drawCloud(posterX + ((620 + cloudDrift * 0.75) % (posterW + 160)) - 120, posterY + 430, 96, 16);

  // 4. Animated golden lighthouse beacon beam (pulses gently on the cliff lighthouse)
  const beaconPulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2));
  const lhX = posterX + posterW * 0.735;
  const lhY = posterY + posterH - 224;
  const beamGrad = ctx.createRadialGradient(lhX, lhY, 4, lhX, lhY, 105);
  beamGrad.addColorStop(0, `rgba(255, 224, 110, ${beaconPulse.toFixed(2)})`);
  beamGrad.addColorStop(0.5, `rgba(255, 194, 46, ${(beaconPulse * 0.35).toFixed(2)})`);
  beamGrad.addColorStop(1, 'rgba(255, 194, 46, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.arc(lhX, lhY, 105, 0, Math.PI * 2);
  ctx.fill();

  // 5. Animated cruising Famel + rider (from logo) along the coastal asphalt road (slow, calm cruise)
  const vehImg = loaded.get(vehicleSrc);
  const roadY = posterY + posterH - 134;
  // Gentle continuous cruise across the road
  const cruiseX = posterX - 150 + t * (posterW + 280);
  const bounce = Math.sin(t * Math.PI * 10) * 2.5;

  // Subtle exhaust puffs trailing behind the rear pipe
  for (let p = 0; p < 3; p++) {
    const puffAge = (t * 3 + p / 3) % 1;
    const px = cruiseX - 4 - puffAge * 52;
    const py = roadY + 76 - puffAge * 14 + Math.sin(puffAge * 6) * 2.5;
    const pr = 4 + puffAge * 9;
    ctx.fillStyle = `rgba(255, 251, 244, ${((1 - puffAge) * 0.42).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground shadow under cruising vehicle
  ctx.fillStyle = 'rgba(22, 22, 29, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cruiseX + 86, roadY + 104, 62, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  if (vehImg) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(vehImg, Math.round(cruiseX), Math.round(roadY - 58 + bounce), 172, 172);
    ctx.restore();
  }

  // 6. Top cinema credits line + small golden festival laurel badge
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 251, 244, 0.92)';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(`UM JOGO DIÁRIO SOBRE PORTUGAL · EDIÇÃO #${numStr}`, PNG_W / 2, posterY + 46);

  if (rank && totalPlayers) {
    drawFestivalLaurel(ctx, posterX + posterW - 92, posterY + 92, `#${rank}`, `DE ${totalPlayers}`, '#FFE082');
  } else if (percentile !== null && percentile !== undefined) {
    drawFestivalLaurel(ctx, posterX + posterW - 92, posterY + 92, `TOP`, `${Math.max(1, 100 - percentile)}%`, '#FFE082');
  }

  // 7. Approved Voltinha sputtering-exhaust wordmark + editorial movie title
  const logoImg = loaded.get('/images/voltinha-wordmark.png?v=3');
  if (logoImg) {
    const badgeW = 248;
    const badgeH = 65;
    const badgeX = PNG_W / 2 - badgeW / 2;
    const badgeY = posterY + 90;
    ctx.save();
    drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 16);
    ctx.fillStyle = '#1E4D7B';
    ctx.fill();
    ctx.clip();
    const imgRatio = logoImg.width / Math.max(1, logoImg.height);
    const drawH = badgeH;
    const drawW = Math.min(badgeW, Math.round(drawH * imgRatio));
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(logoImg, PNG_W / 2 - drawW / 2, badgeY, drawW, drawH);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 251, 244, 0.65)';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 16);
    ctx.stroke();
  }

  ctx.save();
  ctx.fillStyle = '#FFFBF4';
  ctx.shadowColor = 'rgba(16, 30, 56, 0.42)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.font = '900 84px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleLines = wrapLines(ctx, titleText.toUpperCase(), posterW - 120, 2);
  const titleStartY = titleLines.length === 1 ? posterY + 258 : posterY + 236;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, PNG_W / 2, titleStartY + idx * 88);
  });
  ctx.restore();

  ctx.restore(); // end poster art clip

  // 8. Bottom Cinema Billing Block (Score + 7 Fauna Stars + Tagline + Credits)
  const botY = posterY + posterH + 22;

  // Bold score on left
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#182233';
  ctx.font = '900 76px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${totalKm} km`, posterX + 8, botY + 62);

  // 7 crisp pixel fauna icons aligned right
  const iconSz = 78;
  const iconGap = 10;
  const rowW = 7 * iconSz + 6 * iconGap;
  drawFaunaRow(ctx, answers, loaded, posterX + posterW - rowW, botY + 62, iconSz, iconGap);

  // Hairline divider
  ctx.strokeStyle = 'rgba(24, 34, 51, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(posterX + 8, botY + 136);
  ctx.lineTo(posterX + posterW - 8, botY + 136);
  ctx.stroke();

  // Tagline explaining the game lightly
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#182233';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('7 perguntas sobre Portugal · Evita o óbvio · Vai mais longe.', PNG_W / 2, botY + 190);

  // Condensed cinema credits footer
  ctx.fillStyle = '#57544C';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('GRÁTIS  ·  2 MINUTOS  ·  SEM REGISTO  ·  VOLTINHA.PT', PNG_W / 2, botY + 244);
}

/**
 * Draw Poster 2: "Poster Vintage de Turismo Anos 60"
 * Animated: 3 gliding/flapping pixel seagulls across the coastal sky, shimmering Atlantic wave
 * sparkles, pulsing lighthouse beam, and cruising vehicle on the winding road.
 */
function drawVintage60sFrame(ctx, state, t) {
  const {
    numStr,
    totalKm,
    answers,
    rank,
    totalPlayers,
    landmarks,
    loaded,
    vehicleSrc,
  } = state;

  // 1. Warm limestone cream poster paper
  ctx.fillStyle = '#FFFBF4';
  ctx.fillRect(0, 0, PNG_W, PNG_H);

  // 2. Classic 1960s Azulejo + Golden Yellow + Terracotta geometric corner frame
  const b1 = 26;
  const b2 = 42;
  ctx.strokeStyle = '#1B5EB0';
  ctx.lineWidth = 5;
  ctx.strokeRect(b1, b1, PNG_W - b1 * 2, PNG_H - b1 * 2);

  ctx.strokeStyle = '#FFC22E';
  ctx.lineWidth = 4;
  ctx.strokeRect(b2, b2, PNG_W - b2 * 2, PNG_H - b2 * 2);

  // Terracotta geometric corner tiles
  const sq = 26;
  ctx.fillStyle = '#E8502B';
  ctx.fillRect(b1 - 2, b1 - 2, sq, sq);
  ctx.fillRect(PNG_W - b1 - sq + 2, b1 - 2, sq, sq);
  ctx.fillRect(b1 - 2, PNG_H - b1 - sq + 2, sq, sq);
  ctx.fillRect(PNG_W - b1 - sq + 2, PNG_H - b1 - sq + 2, sq, sq);

  // 3. Scenic vintage foreground Famel + rider + winding coastal road backdrop
  const artX = 60;
  const artY = 128;
  const artW = PNG_W - 120;
  const artH = 740;

  ctx.save();
  drawRoundedRect(ctx, artX, artY, artW, artH, 16);
  ctx.clip();

  const bgImg = loaded.get('/images/banners/postal-vintage-bg.jpg?v=3');
  if (bgImg) {
    drawCoverImage(ctx, bgImg, artX, artY, artW, artH, 0.5);
  } else {
    ctx.fillStyle = '#89B8DF';
    ctx.fillRect(artX, artY, artW, artH);
  }

  // 4. 5 numbered map pins along the left-side winding road (completely clear of foreground Famel + rider)
  const pinCoords = [
    [0.24, 0.30],
    [0.34, 0.36],
    [0.40, 0.44],
    [0.24, 0.54],
    [0.19, 0.69],
  ];
  const stops = Array.isArray(landmarks) && landmarks.length >= 2 ? landmarks : [];
  pinCoords.forEach(([pxRel, pyRel], idx) => {
    const px = artX + artW * pxRel;
    const py = artY + artH * pyRel;
    const stopKm = stops[idx]?.km ?? idx * 175;
    const reached = totalKm >= stopKm;

    ctx.fillStyle = reached ? '#E8502B' : '#1B5EB0';
    ctx.strokeStyle = '#FFFBF4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), px, py + 1);

    if (idx === 0 && stops[0]?.name) {
      ctx.font = '800 19px system-ui, -apple-system, sans-serif';
      const lbl = stops[0].name;
      const lw = ctx.measureText(lbl).width + 20;
      ctx.fillStyle = 'rgba(255, 251, 244, 0.94)';
      drawRoundedRect(ctx, px + 24, py - 15, lw, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#16161D';
      ctx.textAlign = 'left';
      ctx.fillText(lbl, px + 34, py + 1);
    }
    if (idx === 4 && stops[stops.length - 1]?.name) {
      ctx.font = '800 19px system-ui, -apple-system, sans-serif';
      const lbl = stops[stops.length - 1].name;
      const lw = ctx.measureText(lbl).width + 20;
      ctx.fillStyle = 'rgba(255, 251, 244, 0.94)';
      drawRoundedRect(ctx, px + 24, py - 15, lw, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#16161D';
      ctx.textAlign = 'left';
      ctx.fillText(lbl, px + 34, py + 1);
    }
  });

  ctx.restore(); // end scenic clip

  // Subtle frame around scenic window
  ctx.strokeStyle = '#1B5EB0';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, artX, artY, artW, artH, 16);
  ctx.stroke();

  // 5. Vintage Top Ribbon Banner ("VOLTINHA · ESTREIA DE HOJE #002")
  const ribY = 80;
  const ribW = 790;
  const ribH = 74;
  const ribX = (PNG_W - ribW) / 2;

  ctx.fillStyle = '#E8502B';
  ctx.strokeStyle = '#16161D';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ribX - 52, ribY + 14);
  ctx.lineTo(ribX + 18, ribY + 14);
  ctx.lineTo(ribX + 18, ribY + ribH + 8);
  ctx.lineTo(ribX - 52, ribY + ribH + 8);
  ctx.lineTo(ribX - 28, ribY + ribH / 2 + 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(ribX + ribW + 52, ribY + 14);
  ctx.lineTo(ribX + ribW - 18, ribY + 14);
  ctx.lineTo(ribX + ribW - 18, ribY + ribH + 8);
  ctx.lineTo(ribX + ribW + 52, ribY + ribH + 8);
  ctx.lineTo(ribX + ribW + 28, ribY + ribH / 2 + 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1B5EB0';
  drawRoundedRect(ctx, ribX, ribY, ribW, ribH, 12);
  ctx.fill();
  ctx.strokeStyle = '#16161D';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.fillStyle = '#FFFBF4';
  ctx.font = '900 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`VOLTINHA  ·  ESTREIA DE HOJE #${numStr}`, PNG_W / 2, ribY + ribH / 2 + 2);

  // Small golden seal medallion hanging just below the ribbon
  const sealX = PNG_W / 2;
  const sealY = ribY + ribH + 34;
  ctx.fillStyle = '#FFC22E';
  ctx.strokeStyle = '#16161D';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(sealX, sealY, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#16161D';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (rank && totalPlayers) {
    ctx.font = '900 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(`#${rank}`, sealX, sealY - 9);
    ctx.font = '800 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(`de ${totalPlayers}`, sealX, sealY + 18);
  } else {
    ctx.font = '900 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(`#${numStr}`, sealX, sealY + 1);
  }

  // 6. Bottom Vintage Typography Block: Bold Terracotta KM + 7 Fauna Row + Tagline + VOLTINHA.PT
  const botY = artY + artH + 22;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#E8502B';
  ctx.font = '900 72px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${totalKm} KM`, artX + 6, botY + 58);

  const iconSz = 70;
  const iconGap = 9;
  const rowW = 7 * iconSz + 6 * iconGap;
  drawFaunaRow(ctx, answers, loaded, artX + artW - rowW, botY + 58, iconSz, iconGap);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#16161D';
  ctx.font = '800 36px system-ui, -apple-system, sans-serif';
  ctx.fillText('Descobre Portugal em 7 perguntas.', PNG_W / 2, botY + 162);
  ctx.font = '700 32px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#1B5EB0';
  ctx.fillText('Consegues ir mais longe?', PNG_W / 2, botY + 210);

  const domW = 280;
  ctx.fillStyle = '#FFFBF4';
  ctx.fillRect(PNG_W / 2 - domW / 2, PNG_H - 64, domW, 44);
  ctx.fillStyle = '#E8502B';
  ctx.font = '900 30px system-ui, -apple-system, sans-serif';
  ctx.fillText('VOLTINHA.PT', PNG_W / 2, PNG_H - 42);
}

/**
 * Generates an alternating 24h Cinema Poster share card:
 * - Odd days (Poster 1 - Road Movie Português): animated looping .gif (540×675) + 1080×1350 PNG
 * - Even days (Poster 2 - Poster Vintage Anos 60): crisp static 1080×1350 PNG
 */
export async function generatePostalCard({
  journey,
  answers = [],
  totalKm = 0,
  avatarId = 'vespa',
  rank = null,
  totalPlayers = null,
  percentile = null,
  variantOverride = null,
}) {
  const numStr = String(journey?.number || 1).padStart(3, '0');
  const route = getRouteById(journey?.routeId || journey?.route?.id);
  const landmarks = route?.landmarks || [];
  const variant = getPostalVariantForJourney(journey, variantOverride);
  const titleText =
    journey?.theme || route?.name || `Voltinha #${numStr}`;

  const vehicleSrc = POSTAL_VEHICLE_SPRITES[avatarId] || '/images/sprites/veh_famel_rider.png';
  const bgSrc =
    variant === 'vintage_60s'
      ? '/images/banners/postal-vintage-bg.jpg?v=3'
      : '/images/banners/hoje-road-clean.jpg?v=3';

  const imgUrls = new Set(['/images/voltinha-wordmark.png?v=3', vehicleSrc, bgSrc]);
  for (const a of answers) {
    const sprite = a?.matched ? POSTAL_FAUNA_SPRITES[a.animalId] : null;
    if (sprite) imgUrls.add(sprite);
  }
  const loaded = new Map();
  await Promise.all(
    Array.from(imgUrls).map(async (u) => {
      const im = await loadImage(u);
      if (im) loaded.set(u, im);
    })
  );

  const state = {
    numStr,
    titleText,
    totalKm,
    answers,
    rank,
    totalPlayers,
    percentile,
    landmarks,
    loaded,
    vehicleSrc,
  };

  const drawFrame = variant === 'vintage_60s' ? drawVintage60sFrame : drawRoadMovieFrame;

  // 1. Render crisp 1080×1350 static PNG
  const pngCanvas = document.createElement('canvas');
  pngCanvas.width = PNG_W;
  pngCanvas.height = PNG_H;
  const pngCtx = pngCanvas.getContext('2d');
  drawFrame(pngCtx, state, 0.36);

  const pngFileName = `voltinha-${numStr}-${totalKm}km.png`;
  const pngDataUrl = pngCanvas.toDataURL('image/png');
  const pngBlob = await new Promise((resolve) => pngCanvas.toBlob(resolve, 'image/png'));

  // 2. Poster 2 (Vintage 60s) is static PNG only; Poster 1 (Road Movie) generates a smooth looping GIF
  let gifBlob = null;
  let gifDataUrl = '';
  const gifFileName = `voltinha-${numStr}-${totalKm}km.gif`;

  if (variant === 'road_movie') {
    try {
      const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
      const gifCanvas = document.createElement('canvas');
      gifCanvas.width = GIF_W;
      gifCanvas.height = GIF_H;
      const gifCtx = gifCanvas.getContext('2d', { willReadFrequently: true });

      const gif = GIFEncoder();
      for (let f = 0; f < GIF_FRAMES; f++) {
        const t = f / GIF_FRAMES;
        gifCtx.save();
        gifCtx.setTransform(GIF_W / PNG_W, 0, 0, GIF_H / PNG_H, 0, 0);
        drawFrame(gifCtx, state, t);
        gifCtx.restore();

        const { data } = gifCtx.getImageData(0, 0, GIF_W, GIF_H);
        const palette = quantize(data, 256);
        const index = applyPalette(data, palette);
        gif.writeFrame(index, GIF_W, GIF_H, {
          palette,
          delay: GIF_DELAY_MS,
          repeat: 0,
        });
      }
      gif.finish();
      const bytes = gif.bytes();
      gifBlob = new Blob([bytes], { type: 'image/gif' });
      gifDataUrl = URL.createObjectURL(gifBlob);
    } catch (err) {
      console.warn('[shareCard] GIF encode fallback to PNG:', err);
    }
  }

  return {
    blob: gifBlob || pngBlob,
    dataUrl: gifDataUrl || pngDataUrl,
    fileName: gifBlob ? gifFileName : pngFileName,
    isAnimated: Boolean(gifBlob),
    pngBlob,
    pngDataUrl,
    pngFileName,
    variant,
  };
}

/**
 * Triggers native mobile share sheet (WhatsApp animated GIF or PNG) when supported,
 * or falls back to downloading the file cleanly on desktop browsers.
 */
export async function shareOrDownloadPostal({ blob, fileName, shareText, shareUrl }) {
  const mimeType = String(fileName || '').endsWith('.gif') ? 'image/gif' : 'image/png';
  if (blob && typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
    try {
      const file = new File([blob], fileName, { type: mimeType });
      if (navigator.canShare({ files: [file] })) {
        const sharePayload = {
          files: [file],
          title: 'Voltinha · Jogo diário por Portugal',
          text: shareText,
        };
        if (shareUrl && !String(shareText || '').includes('http')) {
          sharePayload.url = shareUrl;
        }
        await navigator.share(sharePayload);
        return 'shared';
      }
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

/**
 * Loads a File or Blob (e.g. from <input type="file" accept="image/*" capture="user" />)
 * into an HTMLImageElement 100% locally in the browser (never uploaded to any server).
 */
export function loadLocalImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * Loads an image from a data URL (e.g. returned by /api/lynx-avatar).
 */
export function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    if (!dataUrl) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

/**
 * Resizes a phone selfie locally to a compact 512x512 JPEG base64 (~40-70 KB)
 * for fast upload to /api/lynx-avatar (processed in memory, never stored).
 */
export async function prepareSelfieBase64(file, maxSize = 512) {
  const img = await loadLocalImageFile(file);
  if (!img) throw new Error('Invalid image');
  const minDim = Math.min(img.width, img.height);
  const sx = (img.width - minDim) / 2;
  const sy = Math.max(0, Math.min(img.height - minDim, (img.height - minDim) * 0.3));
  const canvas = document.createElement('canvas');
  canvas.width = maxSize;
  canvas.height = maxSize;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, maxSize, maxSize);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
  return {
    imageBase64: dataUrl.split(',')[1] || '',
    mimeType: 'image/jpeg',
  };
}

/**
 * Converts a real portrait/selfie photo into a crisp 16-bit pixel-art portrait canvas.
 * Runs 100% client-side: portrait-biased square crop -> contrast/warmth boost ->
 * 36x36 pixel grid with subtle 2x2 Bayer dithering & retro 16-bit color quantization.
 */
function pixelateSelfieToCanvas(img, gridSize = 48) {
  const work = document.createElement('canvas');
  work.width = gridSize;
  work.height = gridSize;
  const wctx = work.getContext('2d', { willReadFrequently: true });

  // Portrait zoom & upward bias so face/eyes sit clearly centered in the golden medallion
  const minDim = Math.min(img.width, img.height);
  const cropSize = minDim * 0.78;
  const sx = (img.width - cropSize) / 2;
  const sy = Math.max(0, Math.min(img.height - cropSize, (img.height - cropSize) * 0.34));

  wctx.imageSmoothingEnabled = true;
  wctx.imageSmoothingQuality = 'high';
  wctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, gridSize, gridSize);

  const imgData = wctx.getImageData(0, 0, gridSize, gridSize);
  const d = imgData.data;

  // Soft 2x2 Bayer matrix for clean 16-bit shading without noisy skin speckles
  const bayer2 = [
    [-3, 3],
    [1.5, -1.5],
  ];
  const levels = 8; // clean 16-bit shading matching the Iberian Lynx backdrop density
  const step = 255 / (levels - 1);

  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const i = (y * gridSize + x) * 4;
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      // Gentle contrast & warmth boost so indoor selfies pop like 16-bit sprites
      r = (r - 128) * 1.12 + 131;
      g = (g - 128) * 1.1 + 129;
      b = (b - 128) * 1.08 + 125;

      // Subtle saturation lift
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = lum + (r - lum) * 1.16;
      g = lum + (g - lum) * 1.16;
      b = lum + (b - lum) * 1.16;

      const dither = bayer2[y & 1][x & 1];
      r = Math.max(0, Math.min(255, Math.round((r + dither) / step) * step));
      g = Math.max(0, Math.min(255, Math.round((g + dither) / step) * step));
      b = Math.max(0, Math.min(255, Math.round((b + dither) / step) * step));

      // Snap very dark pixels cleanly to Voltinha ink (#16161D)
      if (r < 34 && g < 34 && b < 40) {
        r = 22;
        g = 22;
        b = 29;
      }

      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = 255;
    }
  }
  wctx.putImageData(imgData, 0, 0);
  return work;
}

/**
 * Draws a chunky retro pixel-art corner ornament matching Option 1 Collector Card.
 */
function drawPixelCornerOrnament(ctx, x, y, flipX, flipY) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  const u = 12;
  // Dark ink outer block
  ctx.fillStyle = '#16161D';
  ctx.fillRect(0, 0, u * 5, u * 5);
  // Gold maze corner
  ctx.fillStyle = '#FFC22E';
  ctx.fillRect(u * 0.5, u * 0.5, u * 4, u * 1);
  ctx.fillRect(u * 0.5, u * 0.5, u * 1, u * 4);
  ctx.fillRect(u * 2.5, u * 2.5, u * 2, u * 2);
  ctx.fillStyle = '#1B5EB0';
  ctx.fillRect(u * 1.5, u * 1.5, u * 1, u * 3);
  ctx.fillRect(u * 1.5, u * 1.5, u * 3, u * 1);
  ctx.restore();
}

/**
 * Generates the Option 1 "Cartão Colecionador" for a 100 km Lince-ibérico sighting!
 * Spoiler-free (shows category & edition, never reveals the answer word).
 * Supports an optional client-side pixelated selfie placed in the golden circular medallion.
 */
export async function generateLynxCard({
  journey,
  category = '',
  playerName = '',
  avatarId = 'vespa',
  selfieImg = null,
  aiAvatarImg = null,
}) {
  const numStr = String(journey?.number || 1).padStart(3, '0');
  const bgUrl = '/images/banners/lince-100km-bg.jpg';
  const fallbackSpriteUrl = POSTAL_VEHICLE_SPRITES[avatarId] || '/images/sprites/veh_famel_rider.png';

  const [bgImg, fallbackSprite] = await Promise.all([
    loadImage(bgUrl),
    selfieImg || aiAvatarImg ? Promise.resolve(null) : loadImage(fallbackSpriteUrl),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = PNG_W;
  canvas.height = PNG_H;
  const ctx = canvas.getContext('2d');

  // 1. Azulejo Blue outer collector card frame
  ctx.fillStyle = '#1B5EB0';
  ctx.fillRect(0, 0, PNG_W, PNG_H);

  // Subtle pixel dot pattern on outer blue margin
  ctx.fillStyle = 'rgba(255, 251, 244, 0.08)';
  for (let y = 16; y < PNG_H; y += 32) {
    for (let x = 16; x < PNG_W; x += 32) {
      ctx.fillRect(x, y, 4, 4);
    }
  }

  // 2. Chunky Gold + Dark Ink pixel border around inner art & strip
  const m = 42;
  const frameX = m;
  const frameY = m;
  const frameW = PNG_W - m * 2;
  const frameH = PNG_H - m * 2;

  ctx.fillStyle = '#16161D';
  ctx.fillRect(frameX - 6, frameY - 6, frameW + 12, frameH + 12);
  ctx.fillStyle = '#FFC22E';
  ctx.fillRect(frameX, frameY, frameW, frameH);
  ctx.fillStyle = '#16161D';
  ctx.fillRect(frameX + 12, frameY + 12, frameW - 24, frameH - 24);

  const innerX = frameX + 18;
  const innerY = frameY + 18;
  const innerW = frameW - 36;
  const artH = 980;

  // 3. Full-bleed 16-bit Iberian Lynx sierra scene
  ctx.save();
  ctx.beginPath();
  ctx.rect(innerX, innerY, innerW, artH);
  ctx.clip();
  ctx.fillStyle = '#6DB2DE';
  ctx.fillRect(innerX, innerY, innerW, artH);
  if (bgImg) {
    ctx.imageSmoothingEnabled = false;
    drawCoverImage(ctx, bgImg, innerX, innerY, innerW, artH, 0.42);
  }
  ctx.restore();

  // 4. Top cream pixel collector banner
  const bannerW = innerW - 96;
  const bannerH = 74;
  const bannerX = (PNG_W - bannerW) / 2;
  const bannerY = frameY + 28;
  ctx.fillStyle = '#16161D';
  ctx.fillRect(bannerX - 6, bannerY - 6, bannerW + 12, bannerH + 12);
  ctx.fillStyle = '#FFC22E';
  ctx.fillRect(bannerX, bannerY, bannerW, bannerH);
  ctx.fillStyle = '#16161D';
  ctx.fillRect(bannerX + 6, bannerY + 6, bannerW - 12, bannerH - 12);
  ctx.fillStyle = '#FFFBF4';
  ctx.fillRect(bannerX + 11, bannerY + 11, bannerW - 22, bannerH - 22);

  ctx.fillStyle = '#16161D';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('VOLTINHA.PT  ·  AVISTAMENTO RARÍSSIMO', PNG_W / 2, bannerY + bannerH / 2 + 1);

  // 5. Golden Circular Medallion (bottom-left of artwork) for pixelated selfie OR vehicle
  const medR = 142;
  const medCx = innerX + 182;
  const medCy = innerY + artH - 166;

  // Medallion drop shadow & double chunky pixel ring (#16161D + #FFC22E + #16161D)
  ctx.save();
  ctx.fillStyle = 'rgba(22, 22, 29, 0.35)';
  ctx.beginPath();
  ctx.arc(medCx + 6, medCy + 8, medR + 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#16161D';
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR + 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFC22E';
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR + 11, 0, Math.PI * 2);
  ctx.fill();

  // Specular highlight arc on top-left of golden ring
  ctx.strokeStyle = '#FFF3C4';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR + 6, Math.PI * 1.08, Math.PI * 1.48);
  ctx.stroke();

  ctx.fillStyle = '#16161D';
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR + 2, 0, Math.PI * 2);
  ctx.fill();

  // Clip circular interior
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR - 3, 0, Math.PI * 2);
  ctx.clip();

  if (aiAvatarImg) {
    ctx.imageSmoothingEnabled = false;
    drawCoverImage(ctx, aiAvatarImg, medCx - medR, medCy - medR, medR * 2, medR * 2, 0.35);
  } else if (selfieImg) {
    const pixelFace = pixelateSelfieToCanvas(selfieImg, 48);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      pixelFace,
      0,
      0,
      pixelFace.width,
      pixelFace.height,
      medCx - medR,
      medCy - medR,
      medR * 2,
      medR * 2
    );
  } else {
    // Clean azulejo sky backdrop + equipped vehicle sprite
    ctx.fillStyle = '#1B5EB0';
    ctx.fillRect(medCx - medR, medCy - medR, medR * 2, medR * 2);
    ctx.fillStyle = '#2B75CC';
    ctx.fillRect(medCx - medR, medCy - medR, medR * 2, medR * 1.15);
    ctx.fillStyle = '#4B8B5C';
    ctx.fillRect(medCx - medR, medCy + 42, medR * 2, medR);
    if (fallbackSprite) {
      ctx.imageSmoothingEnabled = false;
      const spSize = 216;
      ctx.drawImage(fallbackSprite, medCx - spSize / 2, medCy - spSize / 2 + 6, spSize, spSize);
    }
  }
  ctx.restore();

  // Optional tiny name tag pill tucked under the medallion if playerName is set
  const cleanName = String(playerName || '').trim().slice(0, 18);
  if (cleanName) {
    ctx.save();
    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    const tw = Math.max(120, Math.min(250, ctx.measureText(cleanName).width + 32));
    const px = medCx - tw / 2;
    const py = medCy + medR - 14;
    ctx.fillStyle = '#16161D';
    ctx.fillRect(px - 4, py - 4, tw + 8, 42);
    ctx.fillStyle = '#FFC22E';
    ctx.fillRect(px, py, tw, 34);
    ctx.fillStyle = '#16161D';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanName, medCx, py + 18);
    ctx.restore();
  }

  // 6. Bottom Terracotta Collector Strip
  const stripY = innerY + artH + 8;
  const stripH = frameY + frameH - 18 - stripY;

  ctx.fillStyle = '#E8502B';
  ctx.fillRect(innerX, stripY, innerW, stripH);

  // Subtle top gold hairline separating scene from terracotta strip
  ctx.fillStyle = '#FFC22E';
  ctx.fillRect(innerX, stripY - 6, innerW, 6);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Main headline: +100 KM · LINCE-IBÉRICO
  ctx.fillStyle = '#16161D';
  ctx.font = '900 58px system-ui, -apple-system, sans-serif';
  ctx.fillText('+100 KM · LINCE-IBÉRICO', PNG_W / 2 + 3, stripY + 64 + 3);
  ctx.fillStyle = '#FFFBF4';
  ctx.fillText('+100 KM · LINCE-IBÉRICO', PNG_W / 2, stripY + 64);

  // Spoiler-free category & edition line
  const catLabel = category ? `Categoria: ${category}` : 'Resposta Raríssima';
  const subLine = `${catLabel}  ·  Edição #${numStr}`;
  ctx.fillStyle = '#FFF3D6';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(subLine, PNG_W / 2, stripY + 126);

  // Bottom cream/gold pixel pill "voltinha.pt"
  const pillW = 248;
  const pillH = 50;
  const pillX = (PNG_W - pillW) / 2;
  const pillY = frameY + frameH - 36;
  ctx.fillStyle = '#16161D';
  ctx.fillRect(pillX - 5, pillY - 5, pillW + 10, pillH + 10);
  ctx.fillStyle = '#FFC22E';
  ctx.fillRect(pillX, pillY, pillW, pillH);
  ctx.fillStyle = '#FFFBF4';
  ctx.fillRect(pillX + 6, pillY + 6, pillW - 12, pillH - 12);
  ctx.fillStyle = '#16161D';
  ctx.font = '900 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('voltinha.pt', PNG_W / 2, pillY + pillH / 2 + 1);

  // 7. Four chunky pixel corner ornaments on the outer frame
  drawPixelCornerOrnament(ctx, frameX - 6, frameY - 6, false, false);
  drawPixelCornerOrnament(ctx, frameX + frameW + 6, frameY - 6, true, false);
  drawPixelCornerOrnament(ctx, frameX - 6, frameY + frameH + 6, false, true);
  drawPixelCornerOrnament(ctx, frameX + frameW + 6, frameY + frameH + 6, true, true);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const fileName = `voltinha-lince-100km-${numStr}.png`;

  return { blob, dataUrl, fileName };
}

