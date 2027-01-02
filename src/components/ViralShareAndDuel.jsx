import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  MessageCircle,
  Share2,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { ANIMAL_BY_ID, NO_MATCH_ANIMAL } from '../data/animals.js';
import { apiFetch } from '../firebase.js';
import { useI18n } from '../i18n/index.jsx';
import { trackEvent } from '../utils/analytics.js';

export const VOLTINHA_SHARE_SLOGAN =
  'Quanto mais rara a resposta, mais longe viajas por Portugal! 🧭';

export function buildEmojiString(answers = []) {
  if (!Array.isArray(answers) || answers.length === 0) return '';
  return answers
    .map((a) => {
      if (!a?.matched) return '✖️';
      const animal = ANIMAL_BY_ID[a.animalId];
      return animal?.emoji || '🐦';
    })
    .join('');
}

export function getWhatsAppHref(text) {
  // api.whatsapp.com/send preserves 4-byte UTF-8 emojis cleanly across mobile and desktop WhatsApp.
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

/**
 * #2 — Spoiler-free curiosity hook for WhatsApp share text based on the run's highlight.
 */
export function buildCuriosityLine(answers = []) {
  if (!Array.isArray(answers) || answers.length === 0) return '';
  const lynxIdx = answers.findIndex((a) => a?.matched && Number(a.km) >= 100);
  if (lynxIdx >= 0) {
    return `🐆 Tirei um Lince (100 km) na P${lynxIdx + 1} — quase ninguém se lembrou!`;
  }
  const trapIdx = answers.findIndex((a) => a?.matched && Number(a.km) === 15);
  if (trapIdx >= 0) {
    return `😏 Caí na armadilha da P${trapIdx + 1} (15 km) — aposto que também vais cair!`;
  }
  const otterIdx = answers.findIndex((a) => a?.matched && Number(a.km) >= 75);
  if (otterIdx >= 0) {
    return `🦦 Acertei uma Lontra (75 km) na P${otterIdx + 1}!`;
  }
  return '';
}

export function buildBanterUrl(baseOrigin, { totalKm, journeyNumber, playerName = '', src = 'wa', lang = 'pt' }) {
  const params = new URLSearchParams();
  if (src) params.set('src', src);
  if (lang === 'en') params.set('lang', 'en');
  if (Number(totalKm) > 0) params.set('km', String(Math.round(Number(totalKm))));
  if (Number(journeyNumber) > 0) params.set('j', String(Math.round(Number(journeyNumber))));
  const cleanName = String(playerName || '').trim().split(/\s+/)[0].slice(0, 20);
  if (cleanName) params.set('vs', cleanName);
  return `${baseOrigin}/?${params.toString()}`;
}

/**
 * #1 — Compact banter intro banner when a friend clicks a ?vs=Nuno&km=385&j=011 WhatsApp link.
 */
export function BanterIntroBanner({ banter, onPlay, onDismiss }) {
  if (!banter || !banter.totalKm) return null;
  const who = banter.challengerName || 'Um amigo';
  return (
    <div className="banter-intro-banner" role="region" aria-label="Desafio rápido">
      <div className="banter-intro-content">
        <div className="banter-intro-text">
          <span className="banter-kicker">
            <Swords size={14} />
            PICARDIA DE HOJE
          </span>
          <p className="banter-headline">
            <strong>{who}</strong> fez{' '}
            <span className="banter-km">{banter.totalKm} km</span> hoje — consegues bater?
          </p>
        </div>
        <div className="banter-intro-actions">
          <button type="button" className="btn btn-terracotta btn-sm" onClick={onPlay}>
            Bater {banter.totalKm} km
          </button>
          {onDismiss && (
            <button
              type="button"
              className="duel-dismiss-btn"
              onClick={onDismiss}
              aria-label="Fechar"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * #1 — Instant verdict card on Results when finishing a banter link (?vs=&km=&j=).
 */
export function BanterVerdictCard({ banter, myTotalKm = 0, myAnswers = [], journey, myName = '' }) {
  if (!banter || !banter.totalKm) return null;
  const who = banter.challengerName || 'o teu amigo';
  const diff = myTotalKm - banter.totalKm;
  const numStr = String(journey?.number || banter.journeyNumber || 1).padStart(3, '0');
  const origin =
    typeof window !== 'undefined' && window.location.hostname.includes('voltinha.pt')
      ? 'https://voltinha.pt'
      : typeof window !== 'undefined'
        ? window.location.origin
        : 'https://voltinha.pt';
  const replyUrl = buildBanterUrl(origin, {
    totalKm: myTotalKm,
    journeyNumber: journey?.number || banter.journeyNumber,
    playerName: myName,
    src: 'wa',
  });
  const fauna = buildEmojiString(myAnswers);
  const verdictLine =
    diff > 0
      ? `🏆 Bati os teus ${banter.totalKm} km na Voltinha #${numStr}! Fiz ${myTotalKm} km (+${diff} km) 😎`
      : diff === 0
        ? `🤝 Empate épico na Voltinha #${numStr}! Também fiz ${myTotalKm} km!`
        : `😅 Fiquei a ${Math.abs(diff)} km de ti na Voltinha #${numStr} (${myTotalKm} vs ${banter.totalKm} km)!`;
  const replyText = `${verdictLine}${fauna ? `\n${fauna}` : ''}\n${replyUrl}`;

  return (
    <div className={`banter-verdict-card ${diff > 0 ? 'won' : diff === 0 ? 'tie' : 'lost'}`}>
      <div className="banter-verdict-head">
        <Trophy size={18} />
        <strong>
          {diff > 0
            ? `Bateste ${who} por +${diff} km!`
            : diff === 0
              ? `Empate épico com ${who} (${myTotalKm} km)!`
              : `Ficaste a ${Math.abs(diff)} km de ${who}`}
        </strong>
      </div>
      <div className="banter-verdict-sub">
        Tu: <strong>{myTotalKm} km</strong> · {banter.challengerName || 'Amigo'}: <strong>{banter.totalKm} km</strong>
      </div>
      <a
        className="btn btn-whatsapp btn-sm"
        href={getWhatsAppHref(replyText)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent('whatsapp_share', { mode: 'banter_reply', label: journey?.id })}
      >
        <MessageCircle size={15} />
        Responder {banter.challengerName ? `a ${banter.challengerName} ` : ''}no WhatsApp
      </a>
    </div>
  );
}

/**
 * Shown on the Intro screen when a player opens a ?desafio=XXXX link.
 * Completely spoiler-free — only reveals challenger's name, total km, and fauna emojis.
 */
export function ChallengeIntroBanner({ challenge, onAccept, onDismiss }) {
  if (!challenge) return null;
  const numStr = String(challenge.journeyNumber || challenge.journeyId).padStart(3, '0');

  return (
    <div className="duel-intro-banner" role="region" aria-label="Desafio 1 contra 1">
      <div className="duel-intro-head">
        <span className="duel-kicker">
          <Swords size={15} />
          DESAFIO 1 CONTRA 1 · VOLTINHA #{numStr}
        </span>
        {onDismiss && (
          <button
            type="button"
            className="duel-dismiss-btn"
            onClick={onDismiss}
            aria-label="Fechar desafio"
            title="Ignorar desafio"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div className="duel-intro-body">
        <div>
          <h2 style={{ fontSize: '1.38rem', lineHeight: 1.2 }}>
            <strong>{challenge.challengerName}</strong> fez{' '}
            <span style={{ color: 'var(--terracotta)' }}>{challenge.totalKm} km</span> hoje — consegues bater?
          </h2>
          <p style={{ fontSize: '0.9rem', color: 'var(--ink-muted)', marginTop: '0.25rem' }}>
            {challenge.theme} · {challenge.animalEmojis || '🇵🇹'}
            {challenge.timerOff ? ' (sem temporizador)' : ''}
          </p>
          <p style={{ fontSize: '0.82rem', color: 'var(--ink-soft)', marginTop: '0.2rem' }}>
            As respostas de {challenge.challengerName} só são reveladas quando terminares as 7 perguntas.
          </p>
        </div>

        <button
          id="accept-duel-btn"
          type="button"
          className="btn btn-terracotta"
          onClick={onAccept}
        >
          <Swords size={17} />
          Aceitar desafio
        </button>
      </div>
    </div>
  );
}

/**
 * Shown on the Summary screen once the challenged player finishes the journey.
 * Reveals a side-by-side, question-by-question head-to-head comparison.
 */
export function DuelComparisonCard({ challenge, myAnswers = [], myTotalKm = 0, journey }) {
  const [revealedChallenge, setRevealedChallenge] = useState(
    challenge?.revealed && Array.isArray(challenge?.answers) ? challenge : null
  );
  const [loading, setLoading] = useState(false);
  const [copiedReply, setCopiedReply] = useState(false);

  useEffect(() => {
    if (!challenge?.code) return;
    if (challenge.revealed && Array.isArray(challenge.answers)) {
      setRevealedChallenge(challenge);
      return;
    }
    let active = true;
    setLoading(true);
    apiFetch(`/api/challenges/${challenge.code}?reveal=1`)
      .then((res) => {
        if (active && res?.challenge) setRevealedChallenge(res.challenge);
      })
      .catch((err) => console.error('Duel reveal failed:', err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [challenge?.code, challenge?.revealed]);

  if (!challenge) return null;

  const ch = revealedChallenge || challenge;
  const diff = myTotalKm - (ch.totalKm || 0);
  const numStr = String(journey?.number || ch.journeyNumber || ch.journeyId).padStart(3, '0');

  let verdictTitle = 'Empate épico!';
  let verdictTone = 'tie';
  if (diff > 0) {
    verdictTitle = `Venceste por +${diff} km!`;
    verdictTone = 'win';
  } else if (diff < 0) {
    verdictTitle = `${ch.challengerName} venceu por +${Math.abs(diff)} km`;
    verdictTone = 'loss';
  }

  const replyText =
    diff > 0
      ? `🏆 Bati o teu desafio na Voltinha #${numStr}!\nEu: ${myTotalKm} km vs ${ch.challengerName}: ${ch.totalKm} km (+${diff} km)\n${buildEmojiString(myAnswers)}\n${window.location.origin}`
      : diff === 0
        ? `🤝 Empatámos na Voltinha #${numStr} com ${myTotalKm} km cada!\n${buildEmojiString(myAnswers)}\n${window.location.origin}`
        : `⚔️ Aceitei o teu desafio na Voltinha #${numStr}!\nEu: ${myTotalKm} km vs ${ch.challengerName}: ${ch.totalKm} km — desforra amanhã!\n${buildEmojiString(myAnswers)}\n${window.location.origin}`;

  function handleCopyReply() {
    navigator.clipboard?.writeText(replyText).then(() => {
      setCopiedReply(true);
      setTimeout(() => setCopiedReply(false), 2400);
    });
  }

  const theirAnswers = Array.isArray(ch.answers) ? ch.answers : [];

  return (
    <div className="card duel-result-card stack-md" id="duel-comparison-card">
      <div className="row-between">
        <div className="row">
          <Trophy size={20} color="var(--ochre)" />
          <div>
            <span className="duel-kicker" style={{ marginBottom: '0.1rem' }}>
              DUELO 1 CONTRA 1 · VOLTINHA #{numStr}
            </span>
            <h2 style={{ fontSize: '1.35rem' }}>{verdictTitle}</h2>
          </div>
        </div>
        <span className={`duel-verdict-pill duel-verdict-${verdictTone}`}>
          {diff > 0 ? '🏆 Vitória' : diff === 0 ? '🤝 Empate' : '⚔️ Desforra'}
        </span>
      </div>

      <div className="duel-scoreboard">
        <div className={`duel-score-box ${diff >= 0 ? 'winner' : ''}`}>
          <span className="duel-score-label">Tu</span>
          <span className="duel-score-val">{myTotalKm} km</span>
          <span className="duel-score-emojis">{buildEmojiString(myAnswers)}</span>
        </div>
        <div className="duel-vs-badge">VS</div>
        <div className={`duel-score-box ${diff <= 0 ? 'winner' : ''}`}>
          <span className="duel-score-label">{ch.challengerName}</span>
          <span className="duel-score-val">{ch.totalKm} km</span>
          <span className="duel-score-emojis">{ch.animalEmojis || buildEmojiString(theirAnswers)}</span>
        </div>
      </div>

      {loading && theirAnswers.length === 0 ? (
        <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
          A revelar as respostas de {ch.challengerName}…
        </p>
      ) : theirAnswers.length > 0 ? (
        <div className="duel-rows">
          {myAnswers.map((mine, idx) => {
            const theirs = theirAnswers[idx] || { matched: false, km: 0, canonicalName: null };
            const myAnimal = mine?.matched ? ANIMAL_BY_ID[mine.animalId] || NO_MATCH_ANIMAL : NO_MATCH_ANIMAL;
            const theirAnimal = theirs?.matched
              ? ANIMAL_BY_ID[theirs.animalId] || NO_MATCH_ANIMAL
              : NO_MATCH_ANIMAL;
            const myWon = (mine?.km || 0) > (theirs?.km || 0);
            const theirWon = (theirs?.km || 0) > (mine?.km || 0);

            return (
              <div key={idx} className="duel-row">
                <div className="duel-row-prompt">
                  {idx + 1}. {mine?.prompt || theirs?.prompt || `Pergunta ${idx + 1}`}
                </div>
                <div className="duel-row-sides">
                  <div className={`duel-side ${myWon ? 'stage-win' : ''}`}>
                    <span className="duel-side-who">Tu</span>
                    <div className="duel-side-ans">
                      <span>{myAnimal.emoji}</span>
                      <strong>{mine?.matched ? mine.canonicalName : 'Sem resposta'}</strong>
                    </div>
                    <span className="duel-side-km" style={{ color: myAnimal.color }}>
                      +{mine?.km || 0} km
                    </span>
                  </div>
                  <div className={`duel-side ${theirWon ? 'stage-win' : ''}`}>
                    <span className="duel-side-who">{ch.challengerName}</span>
                    <div className="duel-side-ans">
                      <span>{theirAnimal.emoji}</span>
                      <strong>{theirs?.matched ? theirs.canonicalName : 'Sem resposta'}</strong>
                    </div>
                    <span className="duel-side-km" style={{ color: theirAnimal.color }}>
                      +{theirs?.km || 0} km
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="row" style={{ flexWrap: 'wrap' }}>
        <a
          className="btn btn-whatsapp btn-sm"
          href={getWhatsAppHref(replyText)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={15} />
          Responder a {ch.challengerName} no WhatsApp
        </a>
        <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyReply}>
          {copiedReply ? <Check size={15} /> : <Copy size={15} />}
          {copiedReply ? 'Copiado!' : 'Copiar resultado do duelo'}
        </button>
      </div>
    </div>
  );
}

/**
 * Post-game Viral Growth bar:
 * 1. Visual "Postal da Voltinha" PNG card (with live preview, native mobile Share / Instagram Stories, & download)
 * 2. Direct WhatsApp share button
 * 3. Classic spoiler-free text copy
 * 4. "Desafiar amigo (1v1)" generator creating ?desafio=XXXX links
 */
export function ViralSharePanel({
  journey,
  answers = [],
  totalKm = 0,
  streak = 0,
  timerOff = false,
  user,
  profile,
  avatarId = 'vespa',
  activeChallenge = null,
  rank = null,
  totalPlayers = null,
  percentile = null,
}) {
  const { isEn, lang } = useI18n();
  const [copiedText, setCopiedText] = useState(false);
  const [customNote, setCustomNote] = useState('');
  const [showComposer, setShowComposer] = useState(false);

  // Postal PNG state
  const [generatingPostal, setGeneratingPostal] = useState(false);
  const [postal, setPostal] = useState(null); // { blob, dataUrl, fileName }
  const [showPostalModal, setShowPostalModal] = useState(false);
  const [postalNotice, setPostalNotice] = useState('');

  // 1v1 Challenge creator state
  const defaultName = (profile?.nickname || user?.displayName || '').split(' ')[0] || '';
  const [showChallengeBox, setShowChallengeBox] = useState(false);
  const [challengerName, setChallengerName] = useState(defaultName);
  const [creatingChallenge, setCreatingChallenge] = useState(false);
  const [createdChallenge, setCreatedChallenge] = useState(null); // { code, url }
  const [challengeError, setChallengeError] = useState('');
  const [copiedChallengeLink, setCopiedChallengeLink] = useState(false);

  useEffect(() => {
    if (defaultName && !challengerName) setChallengerName(defaultName);
  }, [defaultName]);

  // Reset cached postal/challenge if journey changes
  useEffect(() => {
    setPostal(null);
    setCreatedChallenge(null);
    setShowPostalModal(false);
    setShowChallengeBox(false);
    setPostalNotice('');
    setChallengeError('');
    setCustomNote('');
  }, [journey?.id, totalKm]);

  const numStr = String(journey?.number || 1).padStart(3, '0');
  const hits = answers.filter((a) => a?.matched).length;
  const totalQ = journey?.questions?.length || answers.length || 7;
  const shareUrl =
    typeof window !== 'undefined' && window.location.hostname.includes('voltinha.pt')
      ? 'https://voltinha.pt'
      : typeof window !== 'undefined'
        ? window.location.origin
        : 'https://voltinha.pt';
  const titleLine = isEn
    ? (journey?.isSpecial
        ? `🇵🇹 Voltinha · ${journey.badgeLabel || 'Special'} · ${totalKm} km (${hits}/${totalQ} right)`
        : `🇵🇹 Voltinha #${numStr} · ${totalKm} km (${hits}/${totalQ} right)`)
    : (journey?.isSpecial
        ? `🇵🇹 Voltinha · ${journey.badgeLabel || 'Especial'} · ${totalKm} km (${hits}/${totalQ} certas)`
        : `🇵🇹 Voltinha #${numStr} · ${totalKm} km (${hits}/${totalQ} certas)`);
  const trimmedNote = customNote.trim();
  const faunaLine = buildEmojiString(answers);
  const curiosityLine = buildCuriosityLine(answers);
  const waShareUrl = buildBanterUrl(shareUrl, {
    totalKm,
    journeyNumber: journey?.isSpecial ? null : journey?.number,
    playerName: defaultName,
    src: 'wa',
    lang,
  });
  const copyShareUrl = buildBanterUrl(shareUrl, {
    totalKm,
    journeyNumber: journey?.isSpecial ? null : journey?.number,
    playerName: defaultName,
    src: 'copy',
    lang,
  });
  const banterPrompt = isEn
    ? (totalKm > 0 ? `Can you beat my ${totalKm} km? 👇` : 'The rarer your answer, the further you travel across Portugal! 🧭')
    : (totalKm > 0 ? `Consegues bater os meus ${totalKm} km? 👇` : VOLTINHA_SHARE_SLOGAN);
  const shareLines = [titleLine, faunaLine, curiosityLine, banterPrompt, waShareUrl].filter(Boolean);
  const baseShareText = shareLines.join('\n');
  const shareText = trimmedNote ? `${trimmedNote}\n\n${baseShareText}` : baseShareText;

  let duelLabel = '';
  if (activeChallenge && activeChallenge.journeyId === journey?.id) {
    const diff = totalKm - (activeChallenge.totalKm || 0);
    duelLabel =
      diff > 0
        ? `🏆 Venci ${activeChallenge.challengerName} (+${diff} km)`
        : diff === 0
          ? `🤝 Empate com ${activeChallenge.challengerName}`
          : `⚔️ Duelo vs ${activeChallenge.challengerName}`;
  }

  const shareMode = journey?.isSub15
    ? 'sub15'
    : journey?.id === 'natal-01'
      ? 'natal'
      : journey?.id === 'praias-01'
        ? 'praias'
        : journey?.id === 'vinhos-01'
          ? 'vinhos'
          : 'today';

  function handleCopyText() {
    const taggedCopy = shareText.replace(waShareUrl, copyShareUrl);
    navigator.clipboard?.writeText(taggedCopy).then(() => {
      trackEvent('copy_share', { mode: shareMode, label: journey?.id });
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2400);
    });
  }

  async function ensurePostal() {
    const cacheSig = `${journey?.id || ''}:${totalKm}:${avatarId}:${rank ?? ''}:${totalPlayers ?? ''}`;
    if (postal && postal.cacheSig === cacheSig) return postal;
    setGeneratingPostal(true);
    try {
      const { generatePostalCard } = await import('../utils/shareCard.js');
      const card = await generatePostalCard({
        journey,
        answers,
        totalKm,
        avatarId,
        rank,
        totalPlayers,
        percentile,
      });
      const tagged = { ...card, cacheSig };
      setPostal(tagged);
      return tagged;
    } finally {
      setGeneratingPostal(false);
    }
  }

  async function handleOpenPostal() {
    setPostalNotice('');
    const card = await ensurePostal();
    if (card) setShowPostalModal(true);
  }

  async function handleSharePostalFile() {
    const card = await ensurePostal();
    if (!card?.blob) return;
    const { shareOrDownloadPostal } = await import('../utils/shareCard.js');
    const result = await shareOrDownloadPostal({
      blob: card.blob,
      fileName: card.fileName,
      shareText,
      shareUrl,
    });
    if (result === 'shared') {
      setPostalNotice(card.isAnimated ? 'Postal GIF partilhado!' : 'Postal partilhado!');
    } else if (result === 'downloaded') {
      setPostalNotice(
        card.isAnimated
          ? 'Postal GIF guardado! Pronto para partilhar animado no WhatsApp.'
          : 'Postal guardado em PNG! Pronto para publicar nas Stories ou no WhatsApp.'
      );
    }
  }

  async function handleDownloadPostalOnly() {
    const card = await ensurePostal();
    const targetBlob = card?.pngBlob || card?.blob;
    const targetName = card?.pngFileName || card?.fileName;
    if (!targetBlob) return;
    const url = URL.createObjectURL(targetBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = targetName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setPostalNotice('Postal PNG (alta definição) descarregado!');
  }

  async function handleCreateChallenge(e) {
    e?.preventDefault?.();
    setCreatingChallenge(true);
    setChallengeError('');
    try {
      const res = await apiFetch('/api/challenges', {
        method: 'POST',
        body: JSON.stringify({
          journeyId: journey.id,
          challengerName: challengerName.trim() || defaultName || 'Um amigo',
          answers,
          timerOff,
        }),
      });
      const url = `${shareUrl}/?desafio=${res.code}`;
      trackEvent('duel_created', { mode: shareMode, label: res.code });
      setCreatedChallenge({ code: res.code, url, name: res.challenge.challengerName });
    } catch (err) {
      setChallengeError(err.message || 'Não foi possível criar o link de desafio.');
    } finally {
      setCreatingChallenge(false);
    }
  }

  function handleCopyChallengeLink() {
    if (!createdChallenge?.url) return;
    navigator.clipboard?.writeText(createdChallenge.url).then(() => {
      trackEvent('copy_share', { mode: shareMode, label: createdChallenge.code });
      setCopiedChallengeLink(true);
      setTimeout(() => setCopiedChallengeLink(false), 2400);
    });
  }

  const challengeWhatsAppText = createdChallenge
    ? `⚔️ Fiz ${totalKm} km (${hits}/${totalQ} certas) na Voltinha #${numStr}!\n${faunaLine ? `${faunaLine}\n` : ''}${VOLTINHA_SHARE_SLOGAN}\nConsegues bater o meu resultado?\n${createdChallenge.url}`
    : '';

  const quickNoteChips = [
    'Quem consegue bater isto? 🔥',
    'Hoje foi difícil! 😅',
    'Feliz Natal! 🎄',
  ];

  return (
    <div className="viral-share-wrap viral-share-clean">
      <div className="viral-share-hero-row">
        <a
          id="whatsapp-share-btn"
          className="btn-whatsapp viral-share-hero-btn"
          href={getWhatsAppHref(shareText)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Partilhar resultado no WhatsApp"
          onClick={() => trackEvent('whatsapp_share', { mode: shareMode, label: journey?.id })}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.76.46 3.48 1.34 5L2 22l5.14-1.35A9.96 9.96 0 0 0 12.03 22c5.52 0 10-4.48 10-10S17.55 2 12.03 2zm5.82 14.13c-.24.68-1.42 1.3-1.96 1.38-.5.08-1.14.11-1.84-.11-.42-.14-.97-.32-1.67-.62-2.94-1.27-4.86-4.24-5.01-4.44-.15-.2-1.2-1.6-1.2-3.05s.76-2.16 1.03-2.46c.27-.3.59-.37.78-.37h.56c.18 0 .42-.07.66.5.24.59.83 2.04.9 2.19.08.15.13.32.02.52-.1.2-.15.32-.3.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.03 1.12 1 2.06 1.31 2.36 1.46.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.39-.25.66-.15.27.1 1.72.81 2.01.96.3.15.49.22.56.34.08.13.08.73-.17 1.41z" />
          </svg>
          <span>Partilhar resultado</span>
        </a>
        <button
          id="open-postal-btn"
          type="button"
          className="btn btn-secondary viral-postal-hero-btn"
          onClick={handleOpenPostal}
          disabled={generatingPostal}
        >
          <ImageIcon size={17} />
          <span>{generatingPostal ? 'A gerar…' : 'Postal'}</span>
        </button>
      </div>

      {showChallengeBox && (
        <div className="duel-creator-box stack-sm" id="duel-creator-box">
          <div className="row-between">
            <div>
              <strong style={{ fontSize: '0.98rem' }}>Desafia um amigo para a Voltinha #{numStr}</strong>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                O teu amigo joga as mesmas 7 perguntas sem spoilers — no fim veem quem ganhou etapa a etapa!
              </p>
            </div>
            <button
              type="button"
              className="duel-dismiss-btn"
              onClick={() => setShowChallengeBox(false)}
              aria-label="Fechar"
            >
              <X size={16} />
            </button>
          </div>

          {!createdChallenge ? (
            <form onSubmit={handleCreateChallenge} className="duel-creator-form">
              <input
                id="challenger-name-input"
                className="input"
                maxLength={28}
                placeholder="O teu nome ou alcunha (ex: Nuno)"
                value={challengerName}
                onChange={(e) => setChallengerName(e.target.value)}
                style={{ flex: '1 1 200px' }}
              />
              <button
                id="generate-duel-link-btn"
                type="submit"
                className="btn btn-primary"
                disabled={creatingChallenge}
              >
                <Swords size={16} />
                {creatingChallenge ? 'A criar link…' : 'Criar link de desafio'}
              </button>
            </form>
          ) : (
            <div className="stack-sm">
              <div className="duel-link-pill">
                <code style={{ fontSize: '0.86rem', wordBreak: 'break-all' }}>{createdChallenge.url}</code>
              </div>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <a
                  id="send-duel-whatsapp-btn"
                  className="btn btn-whatsapp btn-sm"
                  href={getWhatsAppHref(challengeWhatsAppText)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={15} />
                  Enviar desafio no WhatsApp
                </a>
                <button
                  id="copy-duel-link-btn"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCopyChallengeLink}
                >
                  {copiedChallengeLink ? <Check size={15} /> : <Copy size={15} />}
                  {copiedChallengeLink ? 'Link copiado!' : 'Copiar link'}
                </button>
              </div>
            </div>
          )}

          {challengeError && (
            <div style={{ fontSize: '0.84rem', color: 'var(--terracotta)', fontWeight: 600 }}>
              {challengeError}
            </div>
          )}
        </div>
      )}

      {/* Postal da Voltinha Preview Modal */}
      {showPostalModal && postal && (
        <div
          className="postal-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Postal da Voltinha"
          onClick={() => setShowPostalModal(false)}
        >
          <div className="postal-modal-card stack-md" onClick={(e) => e.stopPropagation()}>
            <div className="postal-modal-head">
              <div style={{ minWidth: 0 }}>
                <h3 style={{ fontSize: '1.15rem', lineHeight: 1.2 }}>
                  Postal da Voltinha {journey?.isSpecial ? `· ${journey.badgeLabel || 'Especial'}` : `#${numStr}`}
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: '0.15rem' }}>
                  100% sem spoilers · Pronto para Stories e WhatsApp
                </p>
              </div>
              <button
                type="button"
                className="duel-dismiss-btn"
                onClick={() => setShowPostalModal(false)}
                aria-label="Fechar pré-visualização"
                style={{ flexShrink: 0 }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="postal-preview-frame">
              <img
                src={postal.dataUrl}
                alt={`Postal da Voltinha #${numStr} com ${totalKm} km`}
                className="postal-preview-img"
              />
            </div>

            <div className="share-composer-box" style={{ padding: '0.65rem 0.75rem' }}>
              <label htmlFor="custom-share-note" className="share-composer-label">
                Mensagem (opcional)
              </label>
              <input
                id="custom-share-note"
                className="input share-composer-input"
                type="text"
                maxLength={140}
                placeholder="Ex: Quem consegue bater os meus km? 🔥"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
              />
              <div className="share-quick-chips">
                {quickNoteChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={`share-quick-chip ${customNote === chip ? 'active' : ''}`}
                    onClick={() => setCustomNote((prev) => (prev === chip ? '' : chip))}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {postalNotice && (
              <div className="banner banner-blue" style={{ padding: '0.55rem 0.85rem', fontSize: '0.86rem' }}>
                <span>{postalNotice}</span>
              </div>
            )}

            <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                id="native-share-postal-btn"
                type="button"
                className="btn btn-terracotta"
                style={{ flex: '1 1 160px' }}
                onClick={handleSharePostalFile}
              >
                <Share2 size={16} />
                {postal?.isAnimated ? 'Partilhar GIF (WhatsApp)' : 'Partilhar Postal'}
              </button>
              <button
                id="download-postal-btn"
                type="button"
                className="btn btn-secondary"
                style={{ flex: '1 1 130px' }}
                onClick={handleDownloadPostalOnly}
              >
                <Download size={16} />
                Guardar PNG (Stories)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
