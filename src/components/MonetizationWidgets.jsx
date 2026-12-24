import React, { useEffect, useRef, useState } from 'react';
import { Coffee, ExternalLink, Heart, Sparkles } from 'lucide-react';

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

  // Default tasteful placeholder slot until AdSense ID or local sponsor is configured in Curadoria
  return (
    <aside className="ad-slot-card ad-slot-placeholder" aria-label="Espaço de publicidade ou patrocínio">
      <div className="row-between">
        <div>
          <span className="ad-label">Publicidade · Espaço reservado (AdSense / Patrocínio local)</span>
          <div style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', marginTop: '0.15rem' }}>
            A Voltinha é gratuita e nunca mostra anúncios durante os 25 segundos de jogo.
          </div>
        </div>
        <span className="km-badge" style={{ background: 'var(--azulejo-soft)', color: 'var(--azulejo)' }}>
          <Sparkles size={13} style={{ marginRight: '0.3rem' }} />
          Pronto para AdSense
        </span>
      </div>
    </aside>
  );
}

const BICA_TIERS = [
  { amount: 2, label: 'Uma bica', sub: '€2 · Café no balcão' },
  { amount: 5, label: 'Bica + Pastel de Nata', sub: '€5 · Clássico português' },
  { amount: 10, label: 'Pequeno-almoço', sub: '€10 · Apoio generoso' },
];

/**
 * Charming Portuguese "Paga uma bica" indie supporter card.
 */
export function BicaSupportCard({ config = {}, compact = false }) {
  const [selected, setSelected] = useState(BICA_TIERS[1]);
  const [copiedMbway, setCopiedMbway] = useState(false);

  const supportUrl = config.bicaUrl || '';
  const mbwayNote = config.mbwayNote || '';

  function handleCopyMbway() {
    if (!mbwayNote) return;
    navigator.clipboard?.writeText(mbwayNote).then(() => {
      setCopiedMbway(true);
      setTimeout(() => setCopiedMbway(false), 2400);
    });
  }

  if (compact) {
    return (
      <div className="bica-compact">
        <div className="row" style={{ gap: '0.6rem' }}>
          <span className="bica-icon-pill" aria-hidden="true">
            <Coffee size={17} />
          </span>
          <div>
            <strong style={{ fontSize: '0.94rem' }}>Gostaste da viagem de hoje? Paga uma bica à Voltinha!</strong>
            <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Projeto independente feito em Portugal — gratuito e sem paywalls.
            </div>
          </div>
        </div>
        {supportUrl ? (
          <a
            href={supportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-terracotta btn-sm"
          >
            <Coffee size={15} />
            Pagar uma bica
          </a>
        ) : mbwayNote ? (
          <button type="button" className="btn btn-terracotta btn-sm" onClick={handleCopyMbway}>
            <Coffee size={15} />
            {copiedMbway ? 'Copiado!' : `MB Way: ${mbwayNote}`}
          </button>
        ) : (
          <span style={{ fontSize: '0.82rem', color: 'var(--ink-soft)', fontWeight: 600 }}>
            ☕ Em breve via MB Way / Revolut
          </span>
        )}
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
          <h2 style={{ fontSize: '1.3rem' }}>Paga uma bica à Voltinha</h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
            A Voltinha é 100% gratuita. Se te alegra as manhãs no grupo de WhatsApp, podes ajudar a manter o servidor e as perguntas diárias vivas!
          </p>
        </div>
      </div>

      <div className="grid-3">
        {BICA_TIERS.map((tier) => (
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

      <div className="row-between">
        <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Heart size={14} color="var(--terracotta)" />
          Escolheste: <strong>{selected.label} (€{selected.amount})</strong>
        </span>
        <div className="row">
          {mbwayNote && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyMbway}>
              {copiedMbway ? 'MB Way copiado!' : `MB Way: ${mbwayNote}`}
            </button>
          )}
          {supportUrl ? (
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-terracotta"
            >
              <Coffee size={16} />
              Oferecer €{selected.amount}
              <ExternalLink size={14} />
            </a>
          ) : (
            <span style={{ fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
              Configura o teu link Revolut / Buy Me a Coffee ou MB Way em Curadoria.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
