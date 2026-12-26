import { ANIMAL_BY_ID, NO_MATCH_ANIMAL, getAnimalImage } from '../data/animals.js';
import { getRouteById } from '../data/routes.js';

const CARD_W = 1080;
const CARD_H = 1350;

const MONTHS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function formatPtDate(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${d} ${MONTHS_PT[(m - 1) % 12]} ${y}`;
}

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

const POSTAL_THEMES = {
  dark: {
    id: 'dark',
    paper: '#161626',
    surface: '#1D1D31',
    border: '#343452',
    azulejo: '#6BB5FF',
    heroBg: '#1B3A6B',
    heroBgDark: '#12264A',
    accent: '#F0643C',
    gold: '#FFC22E',
    green: '#2DC984',
    ink: '#F8F4EC',
    muted: '#B8B2C7',
    road: '#2B2B44',
  },
  light: {
    id: 'light',
    paper: '#FFFBF4',
    surface: '#FFFFFF',
    border: '#E8E2D5',
    azulejo: '#1B5EB0',
    heroBg: '#1B5EB0',
    heroBgDark: '#134382',
    accent: '#E8502B',
    gold: '#FFC22E',
    green: '#12995A',
    ink: '#16161D',
    muted: '#5C5852',
    road: '#2F3645',
  },
};

const POSTAL_FAUNA_SPRITES = {
  pardal: '/images/sprites/ani_pardal.png?v=3',
  ourico: '/images/sprites/ani_ourico.png?v=3',
  raposa: '/images/sprites/ani_raposa.png?v=3',
  lebre: '/images/sprites/ani_lebre.png?v=3',
  lontra: '/images/sprites/ani_lontra.png?v=3',
  lince: '/images/sprites/ani_lince.png?v=3',
};

const POSTAL_VEHICLE_SPRITES = {
  classic: '/images/sprites/veh_classic.png?v=3',
  tram28: '/images/sprites/veh_tram28.png?v=3',
  vespa: '/images/sprites/veh_famel.png?v=3',
  cestos: '/images/sprites/veh_cestos.png?v=3',
  umm: '/images/sprites/veh_umm.png?v=3',
  f1: '/images/sprites/veh_fafe.png?v=3',
  caravela: '/images/sprites/veh_caravela.png?v=3',
  rocket: '/images/sprites/veh_santacruz.png?v=3',
};

function getActivePostalPalette() {
  const active =
    (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || 'light';
  return active === 'dark' ? POSTAL_THEMES.dark : POSTAL_THEMES.light;
}

function drawAzulejoHairlineBorder(ctx, pal) {
  const pad = 34;
  ctx.save();
  ctx.strokeStyle = pal.azulejo;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, pad, pad, CARD_W - pad * 2, CARD_H - pad * 2, 26);
  ctx.stroke();

  // Subtle single-colour corner diamond motifs (minimalist azulejo accent)
  ctx.fillStyle = pal.azulejo;
  const corners = [
    [pad + 22, pad + 22],
    [CARD_W - pad - 22, pad + 22],
    [pad + 22, CARD_H - pad - 22],
    [CARD_W - pad - 22, CARD_H - pad - 22],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx + 9, cy);
    ctx.lineTo(cx, cy + 9);
    ctx.lineTo(cx - 9, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function truncateText(ctx, text, maxWidth) {
  const str = String(text || '');
  if (ctx.measureText(str).width <= maxWidth) return str;
  let out = str;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

/**
 * Generates a crisp 1080x1350 PNG "Postal da Voltinha" share card
 * featuring the route, equipped pixel vehicle, km total, and 7 spoiler-free pixel fauna rows.
 */
export async function generatePostalCard({
  journey,
  answers = [],
  totalKm = 0,
  streak = 0,
  playerName = '',
  duelLabel = '',
  avatarId = 'vespa',
}) {
  const pal = getActivePostalPalette();
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');

  // Preload approved logo, vehicle sprite, finish flag, and unique pixel fauna PNGs
  const vehicleSrc = POSTAL_VEHICLE_SPRITES[avatarId] || '/images/sprites/veh_famel.png';
  const imgUrls = new Set(['/images/voltinha-logo.png?v=2', vehicleSrc, '/images/sprites/ico_flag.png']);
  for (const a of answers) {
    const sprite = a?.matched ? POSTAL_FAUNA_SPRITES[a.animalId] : null;
    if (sprite) imgUrls.add(sprite);
  }
  const loaded = new Map();
  await Promise.all(
    Array.from(imgUrls).map(async (url) => {
      const img = await loadImage(url);
      if (img) loaded.set(url, img);
    })
  );

  // 1. Warm paper / dark dusk backdrop
  ctx.fillStyle = pal.paper;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  drawAzulejoHairlineBorder(ctx, pal);

  const innerX = 76;
  const innerW = CARD_W - innerX * 2; // 928

  // 2. Top Brand Header with approved Famel + V logo
  const headerY = 74;
  const logoImg = loaded.get('/images/voltinha-logo.png?v=2');
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, innerX, headerY, 68, 68, 16);
    ctx.clip();
    ctx.drawImage(logoImg, innerX, headerY, 68, 68);
    ctx.restore();
  } else {
    drawRoundedRect(ctx, innerX, headerY, 68, 68, 16);
    ctx.fillStyle = pal.azulejo;
    ctx.fill();
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = pal.ink;
  ctx.font = '800 38px system-ui, -apple-system, sans-serif';
  ctx.fillText('Voltinha', innerX + 84, headerY + 36);

  ctx.fillStyle = pal.muted;
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('POSTAL DO PERCURSO · PORTUGAL', innerX + 84, headerY + 62);

  // Right domain pill
  const pillW = 190;
  const pillH = 44;
  const pillX = innerX + innerW - pillW;
  const pillY = headerY + 12;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 22);
  ctx.fillStyle = pal.surface;
  ctx.fill();
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = pal.azulejo;
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('voltinha.pt', pillX + pillW / 2, pillY + pillH / 2 + 1);

  // 3. Edition title & date
  const numStr = String(journey?.number || 1).padStart(3, '0');
  const route = getRouteById(journey?.routeId);
  const datePt = formatPtDate(journey?.dateStr);
  const metaY = 186;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = pal.accent;
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  const metaLine = `${journey?.badgeLabel ? journey.badgeLabel.toUpperCase() : `VOLTINHA #${numStr}`}${datePt ? `  ·  ${datePt.toUpperCase()}` : ''}${playerName ? `  ·  ${playerName.toUpperCase()}` : ''}`;
  ctx.fillText(truncateText(ctx, metaLine, innerW), innerX, metaY);

  ctx.fillStyle = pal.ink;
  ctx.font = '800 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, journey?.theme || route.name, innerW), innerX, metaY + 38);

  // 4. Hero Score & Visual 5-Stop Route Card
  const heroY = 248;
  const heroH = 264;
  const grad = ctx.createLinearGradient(innerX, heroY, innerX + innerW, heroY + heroH);
  grad.addColorStop(0, pal.heroBg);
  grad.addColorStop(1, pal.heroBgDark);
  drawRoundedRect(ctx, innerX, heroY, innerW, heroH, 22);
  ctx.fillStyle = grad;
  ctx.fill();

  // Score text
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 84px system-ui, -apple-system, sans-serif';
  const kmText = `${totalKm} km`;
  ctx.fillText(kmText, innerX + 36, heroY + 98);

  const kmWidth = ctx.measureText(kmText).width;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '600 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('/ 700 km', innerX + 48 + kmWidth, heroY + 94);

  // Streak / route pill on right
  const badgeText = duelLabel || (streak > 0 ? `Série de ${streak} ${streak === 1 ? 'dia' : 'dias'}` : route.name);
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  const badgeMaxW = 340;
  const fittedBadge = truncateText(ctx, badgeText, badgeMaxW - 28);
  const badgeW = Math.min(badgeMaxW, ctx.measureText(fittedBadge).width + 32);
  const badgeX = innerX + innerW - 32 - badgeW;
  const badgeY = heroY + 36;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, 44, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fill();
  ctx.fillStyle = '#FFC22E';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fittedBadge, badgeX + badgeW / 2, badgeY + 23);

  // Pixel road with 5 route stops + equipped vehicle + flag
  const barX = innerX + 42;
  const barW = innerW - 84;
  const barY = heroY + 190;
  const barH = 18;
  const clampedKm = Math.max(0, Math.min(700, Number(totalKm || 0)));
  const pct = Math.max(0.02, Math.min(1, clampedKm / 700));
  const riderX = barX + Math.max(36, Math.min(barW - 36, barW * pct));

  // Road track
  drawRoundedRect(ctx, barX, barY, barW, barH, 9);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.fill();

  // Progress fill
  drawRoundedRect(ctx, barX, barY, Math.max(18, barW * pct), barH, 9);
  const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  barGrad.addColorStop(0, '#FFC22E');
  barGrad.addColorStop(1, '#E8502B');
  ctx.fillStyle = barGrad;
  ctx.fill();

  // Crisp pixel vehicle positioned at km / 700
  const vehImg = loaded.get(vehicleSrc);
  if (vehImg) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(vehImg, Math.round(riderX - 48), Math.round(barY - 82), 96, 96);
    ctx.restore();
  }

  // Pixel finish flag at end of road
  const flagImg = loaded.get('/images/sprites/ico_flag.png');
  if (flagImg) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(flagImg, Math.round(barX + barW - 28), Math.round(barY - 46), 44, 44);
    ctx.restore();
  }

  // 5 route stops plotted along the road
  const stops = (route.landmarks || []).slice(0, 5);
  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  stops.forEach((lm, idx) => {
    const stopRatio = stops.length > 1 ? idx / (stops.length - 1) : 0;
    const sx = barX + barW * stopRatio;
    const reached = clampedKm >= (lm.km || 0) && (clampedKm > 0 || idx === 0);

    ctx.beginPath();
    ctx.arc(sx, barY + barH / 2, 7, 0, Math.PI * 2);
    ctx.fillStyle = reached ? '#FFC22E' : 'rgba(255, 255, 255, 0.35)';
    ctx.fill();

    ctx.fillStyle = reached ? '#FFFFFF' : 'rgba(255, 255, 255, 0.72)';
    ctx.textAlign = idx === 0 ? 'left' : idx === stops.length - 1 ? 'right' : 'center';
    ctx.fillText(truncateText(ctx, lm.name, 138), sx, barY + 46);
  });

  // 5. Seven Compact Spoiler-Free Pixel Fauna Rows
  const listStartY = 536;
  const rowH = 88;
  const rowGap = 10;

  for (let i = 0; i < 7; i++) {
    const a = answers[i] || { matched: false, km: 0, category: `Etapa ${i + 1}` };
    const animal = a?.matched ? ANIMAL_BY_ID[a.animalId] || NO_MATCH_ANIMAL : NO_MATCH_ANIMAL;
    const ry = listStartY + i * (rowH + rowGap);

    // Clean flat row
    drawRoundedRect(ctx, innerX, ry, innerW, rowH, 16);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Native pixel fauna sprite (2x integer scale = 64x64)
    const spriteSrc = a?.matched ? POSTAL_FAUNA_SPRITES[a.animalId] : null;
    const spriteImg = spriteSrc ? loaded.get(spriteSrc) : null;
    const sx = innerX + 20;
    const sy = ry + Math.round((rowH - 64) / 2);

    if (spriteImg) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spriteImg, sx, sy, 64, 64);
      ctx.restore();
    } else {
      drawRoundedRect(ctx, sx + 8, sy + 8, 48, 48, 12);
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = pal.muted;
      ctx.font = '700 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('—', sx + 32, sy + 32);
    }

    // Category + Fauna rarity (spoiler-free!)
    const textX = innerX + 104;
    const maxTextW = innerW - 266;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = pal.muted;
    ctx.font = '700 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      truncateText(ctx, `${i + 1}. ${(a.category || `Pergunta ${i + 1}`).toUpperCase()}`, maxTextW),
      textX,
      ry + 36
    );

    ctx.fillStyle = pal.ink;
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    const faunaLine = a.matched ? `${animal.name} · ${animal.rarityLabel}` : 'Sem avistamento';
    ctx.fillText(truncateText(ctx, faunaLine, maxTextW), textX, ry + 68);

    // Right km pill
    const kmBadgeW = 132;
    const kmBadgeH = 44;
    const kmBadgeX = innerX + innerW - kmBadgeW - 22;
    const kmBadgeY = ry + (rowH - kmBadgeH) / 2;

    drawRoundedRect(ctx, kmBadgeX, kmBadgeY, kmBadgeW, kmBadgeH, 22);
    ctx.fillStyle = a.matched ? animal.color || pal.azulejo : pal.border;
    ctx.fill();

    ctx.fillStyle = a.matched ? '#FFFFFF' : pal.muted;
    ctx.font = '800 21px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`+${a.km || 0} km`, kmBadgeX + kmBadgeW / 2, kmBadgeY + kmBadgeH / 2 + 1);
  }

  // 6. Clean footer CTA
  const footY = 1262;
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, footY - 24);
  ctx.lineTo(innerX + innerW, footY - 24);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.azulejo;
  ctx.font = '700 23px system-ui, -apple-system, sans-serif';
  ctx.fillText('Consegues bater este resultado? Joga hoje em voltinha.pt', CARD_W / 2, footY + 6);

  const fileName = `voltinha-${numStr}-${totalKm}km.png`;
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

  return { blob, dataUrl, fileName };
}

/**
 * Triggers native mobile share sheet (Instagram Stories, WhatsApp, AirDrop) when supported,
 * or falls back to downloading the PNG file cleanly on desktop browsers.
 */
export async function shareOrDownloadPostal({ blob, fileName, shareText, shareUrl }) {
  if (blob && typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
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

  // Fallback: direct PNG download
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
