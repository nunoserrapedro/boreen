import React, { useEffect, useRef, useState } from 'react';
import { Check, Coffee, Copy, ExternalLink, Heart, Sparkles } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { trackEvent } from '../utils/analytics.js';

/**
 * Tasteful AdSense / Local Portuguese Sponsor slot.
 * Rendered ONLY on post-game results and archive pages — never during the 25s timer!
 */
export function AdSenseSlot({ config = {}, placement = 'results' }) {
  const pushedRef = useRef(false);
  const client = config.adsenseClient || '';
  const slot = config.adsenseSlot || '';
  const hasSponsor = Boolean(config.sponsorName && config.sponsorUrl);

  useEffect(() => {
    if (!client || !slot || hasSponsor) return;
    // Dynamically inject Google AdSense script once when configured
    const existing = document.querySelector(`script[data-adsense-client="${client}"]`);
    if (!existing) {
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
      s.crossOrigin = 'anonymous';
      s.setAttribute('data-adsense-client', client);
      document.head.appendChild(s);
    }
    if (!pushedRef.current) {
      pushedRef.current = true;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // AdSense initializes asynchronously
      }
    }
  }, [client, slot, hasSponsor]);

  // Priority 1: Direct Portuguese brand sponsorship (highest ROI & most native feel)
  if (hasSponsor) {
    return (
      <aside className="ad-slot-card sponsor-card" aria-label="Patrocínio">
        <span className="ad-label">Jornada apoiada por</span>
        <div className="row-between">
          <div>
            <strong style={{ fontSize: '1.05rem', color: 'var(--ink)' }}>{config.sponsorName}</strong>
            {config.sponsorTagline && (
              <div style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>{config.sponsorTagline}</div>
            )}
          </div>
          <a
            href={config.sponsorUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary btn-sm"
          >
            Visitar <ExternalLink size={14} />
          </a>
        </div>
      </aside>
    );
  }

  // Priority 2: Live Google AdSense unit when ca-pub client + slot ID are configured
  if (client && slot) {
    return (
      <aside className="ad-slot-card" aria-label="Publicidade" data-placement={placement}>
        <span className="ad-label">Publicidade</span>
        <ins
          className="adsbygoogle"
          style={{ display: 'block', minHeight: '90px' }}
          data-ad-client={client}
          data-ad-slot={slot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </aside>
    );
  }

  // Hide slot cleanly when neither a local sponsor nor an active AdSense unit is configured
  return null;
}

const COFFEE_TIERS = [
  { amount: 0.5, priceLabel: '0,50 €', label: 'Um café', sub: '0,50 € · Apoio simpático' },
  { amount: 2, priceLabel: '2 €', label: 'Café + Pastel de Nata', sub: '2 € · Clássico português' },
  { amount: 5, priceLabel: '5 €', label: 'Pequeno-almoço', sub: '5 € · Apoio generoso' },
];

function buildSupportHref(baseUrl, amount) {
  const clean = String(baseUrl || '').trim();
  if (!clean) return '';
  // Revolut.me supports query params on the clean base path: ?currency=EUR&amount=<cents>&note=...
  // (Path suffixes like /2eur break the Revolut mobile universal link, whereas query params preserve it and pre-fill amount.)
  if (/^https?:\/\/revolut\.me\/[^/?#]+/i.test(clean)) {
    const base = clean.split('?')[0].replace(/\/+$/, '');
    const cents = Math.round(Number(amount || 0) * 100);
    if (cents > 0) {
      const params = new URLSearchParams({
        currency: 'EUR',
        amount: String(cents),
        note: 'Café Voltinha',
      });
      return `${base}?${params.toString()}`;
    }
    return base;
  }
  return clean;
}

/**
 * Charming Portuguese "Pagar um café" indie supporter card.
 */
export function BicaSupportCard({ config = {}, compact = false }) {
  const { isEn } = useI18n();
  const [selected, setSelected] = useState(COFFEE_TIERS[1]);
  const [copiedMbway, setCopiedMbway] = useState(false);

  const supportUrl = config.bicaUrl || '';
  const mbwayNote = config.mbwayNote || '';
  const resolvedHref = buildSupportHref(supportUrl, selected.amount);

  function handleCopyMbway() {
    if (!mbwayNote) return;
    navigator.clipboard?.writeText(mbwayNote).then(() => {
      setCopiedMbway(true);
      setTimeout(() => setCopiedMbway(false), 2400);
    });
  }

  if (compact) {
    return (
      <div className="bica-compact" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.65rem' }}>
        <div className="row-between" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: '0.6rem', minWidth: 0 }}>
            <span className="bica-icon-pill" aria-hidden="true">
              <Coffee size={17} />
            </span>
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontSize: '0.94rem' }}>
                {isEn
                  ? 'Enjoyed today’s trip? Buy Voltinha a coffee!'
                  : 'Gostaste da viagem de hoje? Paga um café à Voltinha!'}
              </strong>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                {isEn
                  ? 'Independent project made in Portugal — free and no paywalls.'
                  : 'Projeto independente feito em Portugal — gratuito e sem paywalls.'}
              </div>
            </div>
          </div>
        </div>

        <div className="row-between" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {COFFEE_TIERS.map((tier) => {
              const active = selected.amount === tier.amount;
              return (
                <button
                  key={tier.amount}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '0.32rem 0.65rem', fontSize: '0.8rem' }}
                  onClick={() => setSelected(tier)}
                >
                  {tier.priceLabel}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {mbwayNote && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleCopyMbway}
                title={isEn ? 'Copy MB WAY number' : 'Copiar número MB WAY'}
              >
                {copiedMbway ? <Check size={14} /> : <Copy size={14} />}
                {copiedMbway
                  ? (isEn ? 'MB WAY copied!' : 'MB WAY copiado!')
                  : `MB WAY: ${mbwayNote}`}
              </button>
            )}
            {resolvedHref && (
              <a
                href={resolvedHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-terracotta btn-sm"
              >
                <Coffee size={15} />
                {isEn ? `Buy a coffee (${selected.priceLabel})` : `Pagar um café (${selected.priceLabel})`}
              </a>
            )}
            {!resolvedHref && !mbwayNote && (
              <span style={{ fontSize: '0.8rem', color: 'var(--ink-soft)', fontWeight: 600 }}>
                ☕ {selected.label} ({selected.priceLabel}) · MB WAY / Revolut {isEn ? 'soon' : 'em breve'}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card bica-card stack-md">
      <div className="row">
        <span className="bica-icon-lg" aria-hidden="true">
          <Coffee size={24} />
        </span>
        <div>
          <h2 style={{ fontSize: '1.3rem' }}>
            {isEn ? 'Buy Voltinha a coffee' : 'Pagar um café à Voltinha'}
          </h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
            {isEn
              ? 'Voltinha is 100% free. If it brightens your mornings, you can help keep the server and daily questions alive!'
              : 'A Voltinha é 100% gratuita. Se te alegra as manhãs no grupo de WhatsApp, podes ajudar a manter o servidor e as perguntas diárias vivas!'}
          </p>
        </div>
      </div>

      <div className="grid-3">
        {COFFEE_TIERS.map((tier) => (
          <button
            key={tier.amount}
            type="button"
            className={`bica-tier ${selected.amount === tier.amount ? 'selected' : ''}`}
            onClick={() => setSelected(tier)}
          >
            <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>☕ {tier.label}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{tier.sub}</div>
          </button>
        ))}
      </div>

      <div className="row-between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
        <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Heart size={14} color="var(--terracotta)" />
          {isEn ? 'Selected:' : 'Escolheste:'} <strong>{selected.label} ({selected.priceLabel})</strong>
        </span>
        <div className="row" style={{ flexWrap: 'wrap', gap: '0.45rem' }}>
          {mbwayNote && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyMbway}>
              {copiedMbway ? <Check size={14} /> : <Copy size={14} />}
              {copiedMbway
                ? (isEn ? 'MB WAY copied!' : 'MB WAY copiado!')
                : `MB WAY: ${mbwayNote}`}
            </button>
          )}
          {resolvedHref ? (
            <a
              href={resolvedHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-terracotta"
            >
              <Coffee size={16} />
              {isEn ? `Pay ${selected.priceLabel}` : `Pagar ${selected.priceLabel}`}
              <ExternalLink size={14} />
            </a>
          ) : (
            <span style={{ fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
              Configura o teu link Revolut / Buy Me a Coffee ou MB WAY em Curadoria.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Tasteful sister-app cross-promotion card linking Voltinha PT players to Partiu BR (joguepartiu.com.br).
 */
export function PartiuBrPromoCard({ compact = false }) {
  const { isEn } = useI18n();
  const href = `https://joguepartiu.com.br/?src=voltinha_pt${compact ? '_menu' : '_results'}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`partiu-promo-card ${compact ? 'is-compact' : ''}`}
      onClick={() =>
        trackEvent('cross_promo_click', {
          label: 'joguepartiu_br',
          mode: compact ? 'menu' : 'results',
        })
      }
    >
      <div className="partiu-promo-left">
        <img
          src="/images/partiu-br-wordmark.png"
          alt="Partiu Brasil"
          width={138}
          height={36}
          className="partiu-promo-img"
          loading="lazy"
        />
        <div className="partiu-promo-text">
          <span className="partiu-promo-title">
            {isEn ? 'Brazil Edition · Partiu!' : 'Versão Brasil · Partiu!'}
          </span>
          <span className="partiu-promo-sub">
            {isEn
              ? 'Play our sister trivia game about Brazil'
              : 'Testa a tua cultura brasileira em joguepartiu.com.br'}
          </span>
        </div>
      </div>
      <span className="partiu-promo-cta">
        {isEn ? 'Play' : 'Jogar'}
        <ExternalLink size={12} aria-hidden="true" />
      </span>
    </a>
  );
}
