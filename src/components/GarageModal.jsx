import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { GARAGE_AVATARS, TROPHY_BADGES, getAvatarById } from '../data/garage.js';
import { GarageVehicleSvg, PixelLockIcon, TrophyBadgeIcon } from './VoltinhaArt.jsx';
import { apiFetch } from '../firebase.js';
import { useI18n } from '../i18n/index.jsx';
import { getPersistentGuestId } from '../utils/guestStorage.js';

export default function GarageModal({
  open,
  user,
  garage = { avatarId: 'classic', unlockedAvatars: ['classic'], trophies: {} },
  onGarageUpdate,
  onClose,
}) {
  const { isEn } = useI18n();
  const [equippingAvatar, setEquippingAvatar] = useState('');
  const [garageNotice, setGarageNotice] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    setGarageNotice('');
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleEquipAvatar(avatarId) {
    if (equippingAvatar) return;
    setEquippingAvatar(avatarId);
    setGarageNotice('');
    try {
      const res = await apiFetch('/api/garage/avatar', {
        method: 'POST',
        body: JSON.stringify({
          avatarId,
          guestId: user ? undefined : getPersistentGuestId(),
        }),
      });
      if (res?.ok) {
        onGarageUpdate?.({
          ...garage,
          avatarId: res.avatarId,
          unlockedAvatars: res.unlockedAvatars || garage.unlockedAvatars,
          trophies: res.trophies || garage.trophies,
        });
        const av = getAvatarById(res.avatarId);
        setGarageNotice(
          isEn
            ? `${av.name} equipped on the road and rankings!`
            : `${av.name} equipado na estrada e nos rankings!`
        );
      }
    } catch (err) {
      setGarageNotice(err?.message || (isEn ? 'Could not equip vehicle.' : 'Erro ao equipar veículo.'));
    } finally {
      setEquippingAvatar('');
    }
  }

  return (
    <div
      className="modal-backdrop lynx-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Your Garage & Trophies' : 'A Tua Garagem e Troféus'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="garage-panel garage-modal-sheet stack-sm">
        <button
          type="button"
          className="garage-close-btn"
          onClick={onClose}
          aria-label={isEn ? 'Close Garage' : 'Fechar Garagem'}
        >
          <X size={16} />
        </button>

        <div className="garage-panel-head">
          <strong style={{ fontSize: '1.05rem' }}>
            {isEn ? 'Your Garage & Trophies' : 'A Tua Garagem & Troféus'}
          </strong>
          <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', margin: '0.18rem 0 0' }}>
            {isEn
              ? 'Choose your vehicle on the road and rankings. Reach Top 5 or #1 to unlock rare models!'
              : 'Escolhe o teu veículo na estrada e no ranking. Sobe ao Top 5 ou #1 para desbloquear modelos raros!'}
          </p>
        </div>

        {garageNotice && (
          <div className="nudge-feedback ok" style={{ fontSize: '0.82rem' }}>
            {garageNotice}
          </div>
        )}

        <div className="garage-grid">
          {GARAGE_AVATARS.map((av) => {
            const unlocked = (garage.unlockedAvatars || ['classic']).includes(av.id);
            const equipped = (garage.avatarId || 'classic') === av.id;
            return (
              <button
                key={av.id}
                type="button"
                className={`garage-item ${equipped ? 'equipped' : ''} ${unlocked ? 'unlocked' : 'locked'}`}
                disabled={!unlocked || equippingAvatar === av.id}
                onClick={() => unlocked && handleEquipAvatar(av.id)}
                title={av.unlockHint}
              >
                <span className="garage-item-emoji">
                  <GarageVehicleSvg id={av.id} width={64} height={64} />
                </span>
                <span className="garage-item-name">{av.name}</span>
                <span className="garage-item-meta">
                  {equipped ? (
                    isEn ? '✓ Equipped' : '✓ Equipado'
                  ) : unlocked ? (
                    av.rarity
                  ) : (
                    <>
                      <PixelLockIcon size={11} />
                      <span>{av.unlockHint}</span>
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="garage-trophies-section">
          <span className="nudge-bar-label">Os teus troféus colecionáveis:</span>
          <div className="mini-profile-trophies">
            {TROPHY_BADGES.map((b) => {
              const count = garage.trophies?.[b.id] || 0;
              return (
                <span
                  key={b.id}
                  className={`trophy-chip ${count > 0 ? 'earned' : 'locked'}`}
                  title={b.desc}
                >
                  <span className="trophy-chip-icon">
                    <TrophyBadgeIcon id={b.id} size={32} />
                  </span>
                  <span className="trophy-chip-text">
                    <span className="trophy-chip-label">{b.label}</span>
                    {b.criterion && <span className="trophy-chip-criterion">{b.criterion}</span>}
                  </span>
                  {count > 1 && <span className="trophy-chip-count">×{count}</span>}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
