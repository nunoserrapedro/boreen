import { ANIMAL_BY_ID, NO_MATCH_ANIMAL } from '../data/animals.js';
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

function drawAzulejoTile(ctx, cx, cy, size) {
  const half = size / 2;
  ctx.save();
  ctx.translate(cx, cy);

  // Tile base
  ctx.fillStyle = '#F7F1E3';
  ctx.fillRect(-half, -half, size, size);

  // Cobalt border
  ctx.strokeStyle = 'rgba(30, 77, 123, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-half + 1, -half + 1, size - 2, size - 2);

  // Outer cobalt diamond
  ctx.fillStyle = '#1E4D7B';
  ctx.beginPath();
  ctx.moveTo(0, -half * 0.72);
  ctx.lineTo(half * 0.72, 0);
  ctx.lineTo(0, half * 0.72);
  ctx.lineTo(-half * 0.72, 0);
  ctx.closePath();
  ctx.fill();

  // Inner cream diamond
  ctx.fillStyle = '#FAF6EE';
  ctx.beginPath();
  ctx.moveTo(0, -half * 0.4);
  ctx.lineTo(half * 0.4, 0);
  ctx.lineTo(0, half * 0.4);
  ctx.lineTo(-half * 0.4, 0);
  ctx.closePath();
  ctx.fill();

  // Ochre center dot
  ctx.fillStyle = '#C88A2E';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.095, 0, Math.PI * 2);
  ctx.fill();

  // Corner cobalt petals
  ctx.fillStyle = '#2B6299';
  const corners = [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half],
  ];
  for (const [x, y] of corners) {
    ctx.beginPath();
    ctx.arc(x, y, size * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawAzulejoBorder(ctx) {
  const tile = 54;
  const cols = Math.round(CARD_W / tile); // 20
  const rows = Math.round(CARD_H / tile); // 25

  for (let c = 0; c < cols; c++) {
    drawAzulejoTile(ctx, c * tile + tile / 2, tile / 2, tile);
    drawAzulejoTile(ctx, c * tile + tile / 2, CARD_H - tile / 2, tile);
  }
  for (let r = 1; r < rows - 1; r++) {
    drawAzulejoTile(ctx, tile / 2, r * tile + tile / 2, tile);
    drawAzulejoTile(ctx, CARD_W - tile / 2, r * tile + tile / 2, tile);
  }

  // Crisp inner cobalt frame line
  ctx.strokeStyle = '#1E4D7B';
  ctx.lineWidth = 3;
  ctx.strokeRect(tile, tile, CARD_W - tile * 2, CARD_H - tile * 2);

  // Subtle gold inner hairline
  ctx.strokeStyle = 'rgba(200, 138, 46, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tile + 8, tile + 8, CARD_W - (tile + 8) * 2, CARD_H - (tile + 8) * 2);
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
 * Generates a high-DPI 1080x1350 PNG "Postal da Voltinha" share card
 * completely spoiler-free (shows categories, fauna badges, and km — never answers).
 */
export async function generatePostalCard({
  journey,
  answers = [],
  totalKm = 0,
  streak = 0,
  playerName = '',
  duelLabel = '',
}) {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');

  // Preload unique fauna images used in this run
  const uniqueImages = new Map();
  const imgUrls = new Set();
  for (const a of answers) {
    const animal = a?.matched ? ANIMAL_BY_ID[a.animalId] || NO_MATCH_ANIMAL : NO_MATCH_ANIMAL;
    if (animal?.image) imgUrls.add(animal.image);
  }
  await Promise.all(
    Array.from(imgUrls).map(async (url) => {
      const img = await loadImage(url);
      if (img) uniqueImages.set(url, img);
    })
  );

  // 1. Warm Portuguese limestone paper backdrop
  ctx.fillStyle = '#FAF6EE';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // 2. Azulejo tile frame
  drawAzulejoBorder(ctx);

  const innerX = 96;
  const innerW = CARD_W - innerX * 2; // 888

  // 3. Top brand header
  const headerY = 98;
  drawRoundedRect(ctx, innerX, headerY, 64, 64, 16);
  ctx.fillStyle = '#1E4D7B';
  ctx.fill();
  drawRoundedRect(ctx, innerX + 5, headerY + 5, 54, 54, 12);
  ctx.strokeStyle = 'rgba(200, 138, 46, 0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FAF6EE';
  ctx.font = '700 38px Georgia, "Fraunces", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('V', innerX + 32, headerY + 34);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1C2430';
  ctx.font = '700 38px Georgia, "Fraunces", serif';
  ctx.fillText('Voltinha', innerX + 82, headerY + 24);

  ctx.fillStyle = '#566475';
  ctx.font = '600 17px system-ui, -apple-system, sans-serif';
  ctx.fillText('A JORNADA DIÁRIA DE TRIVIA POR PORTUGAL', innerX + 82, headerY + 54);

  // Domain pill on top right
  const pillW = 196;
  const pillH = 42;
  const pillX = innerX + innerW - pillW;
  const pillY = headerY + 11;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 21);
  ctx.fillStyle = '#E8F0F8';
  ctx.fill();
  ctx.strokeStyle = 'rgba(30, 77, 123, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#1E4D7B';
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('voltinha.pt', pillX + pillW / 2, pillY + pillH / 2 + 1);

  // 4. Journey title & date
  const numStr = String(journey?.number || 1).padStart(3, '0');
  const route = getRouteById(journey?.routeId);
  const datePt = formatPtDate(journey?.dateStr);
  const metaY = 194;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#B85432';
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  const metaLine = `JORNADA #${numStr}${datePt ? `  ·  ${datePt.toUpperCase()}` : ''}${playerName ? `  ·  ${playerName.toUpperCase()}` : ''}`;
  ctx.fillText(truncateText(ctx, metaLine, innerW), innerX, metaY);

  ctx.fillStyle = '#1C2430';
  ctx.font = '700 32px Georgia, "Fraunces", serif';
  ctx.fillText(truncateText(ctx, journey?.theme || route.name, innerW), innerX, metaY + 38);

  // 5. Cobalt Hero Score Box
  const heroY = 266;
  const heroH = 192;
  const grad = ctx.createLinearGradient(innerX, heroY, innerX + innerW, heroY + heroH);
  grad.addColorStop(0, '#1E4D7B');
  grad.addColorStop(1, '#143658');
  drawRoundedRect(ctx, innerX, heroY, innerW, heroH, 24);
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle gold inner border
  drawRoundedRect(ctx, innerX + 6, heroY + 6, innerW - 12, heroH - 12, 19);
  ctx.strokeStyle = 'rgba(200, 138, 46, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Score text
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 84px Georgia, "Fraunces", serif';
  const kmText = `${totalKm} km`;
  ctx.fillText(kmText, innerX + 36, heroY + 104);

  const kmWidth = ctx.measureText(kmText).width;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.font = '600 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('/ 700 km', innerX + 50 + kmWidth, heroY + 100);

  // Optional streak / duel pill on right of score
  const badgeText = duelLabel || (streak > 0 ? `🔥 Série de ${streak} ${streak === 1 ? 'dia' : 'dias'}` : route.name);
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  const badgeMaxW = 310;
  const fittedBadge = truncateText(ctx, badgeText, badgeMaxW - 32);
  const badgeW = Math.min(badgeMaxW, ctx.measureText(fittedBadge).width + 36);
  const badgeX = innerX + innerW - 32 - badgeW;
  const badgeY = heroY + 42;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, 44, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fill();
  ctx.fillStyle = '#FBE6B7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fittedBadge, badgeX + badgeW / 2, badgeY + 23);

  // Route progress bar inside hero box
  const barX = innerX + 36;
  const barW = innerW - 72;
  const barY = heroY + 134;
  const barH = 14;
  const pct = Math.max(0.03, Math.min(1, totalKm / 700));

  drawRoundedRect(ctx, barX, barY, barW, barH, 7);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.fill();

  drawRoundedRect(ctx, barX, barY, Math.max(20, barW * pct), barH, 7);
  const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  barGrad.addColorStop(0, '#E3A746');
  barGrad.addColorStop(1, '#D86A42');
  ctx.fillStyle = barGrad;
  ctx.fill();

  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.textAlign = 'left';
  ctx.fillText(`Partida: ${route.start}`, barX, heroY + 174);
  ctx.textAlign = 'right';
  ctx.fillText(`Chegada: ${route.end}`, barX + barW, heroY + 174);

  // 6. Seven Spoiler-Free Fauna Rows
  const listStartY = 486;
  const rowH = 92;
  const rowGap = 14;

  for (let i = 0; i < 7; i++) {
    const a = answers[i] || { matched: false, km: 0, category: `Etapa ${i + 1}` };
    const animal = a?.matched ? ANIMAL_BY_ID[a.animalId] || NO_MATCH_ANIMAL : NO_MATCH_ANIMAL;
    const ry = listStartY + i * (rowH + rowGap);

    // Row card
    drawRoundedRect(ctx, innerX, ry, innerW, rowH, 18);
    ctx.fillStyle = animal.bg || '#F3EFE6';
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 36, 48, 0.09)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Circular fauna artwork / emoji
    const cx = innerX + 54;
    const cy = ry + rowH / 2;
    const rad = 33;
    const img = animal.image ? uniqueImages.get(animal.image) : null;

    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, cx - rad, cy - rad, rad * 2, rad * 2);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.strokeStyle = animal.color || '#1E4D7B';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = animal.color || '#94A3B8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.font = '32px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(animal.emoji || '⬛', cx, cy + 2);
    }

    // Category + Fauna label (spoiler-free!)
    const textX = innerX + 106;
    const maxTextW = innerW - 260;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = '#5B6778';
    ctx.font = '700 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      truncateText(ctx, `${i + 1}. ${(a.category || `Pergunta ${i + 1}`).toUpperCase()}`, maxTextW),
      textX,
      ry + 38
    );

    ctx.fillStyle = '#1C2430';
    ctx.font = '700 26px Georgia, "Fraunces", serif';
    const faunaLine = a.matched
      ? `${animal.name} · ${animal.rarityLabel}`
      : 'Sem avistamento';
    ctx.fillText(truncateText(ctx, faunaLine, maxTextW), textX, ry + 70);

    // Right km badge
    const kmBadgeW = 130;
    const kmBadgeH = 44;
    const kmBadgeX = innerX + innerW - kmBadgeW - 22;
    const kmBadgeY = ry + (rowH - kmBadgeH) / 2;

    drawRoundedRect(ctx, kmBadgeX, kmBadgeY, kmBadgeW, kmBadgeH, 22);
    ctx.fillStyle = a.matched ? animal.color || '#1E4D7B' : '#94A3B8';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`+${a.km || 0} km`, kmBadgeX + kmBadgeW / 2, kmBadgeY + kmBadgeH / 2 + 1);
  }

  // 7. Footer call-to-action
  const footY = 1244;
  ctx.strokeStyle = 'rgba(30, 77, 123, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, footY - 18);
  ctx.lineTo(innerX + innerW, footY - 18);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1E4D7B';
  ctx.font = '700 23px Georgia, "Fraunces", serif';
  ctx.fillText('Consegues bater este resultado? Joga hoje em voltinha.pt', CARD_W / 2, footY + 12);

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
        await navigator.share({
          files: [file],
          title: 'Voltinha · Resultado de hoje',
          text: shareText,
          url: shareUrl,
        });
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
