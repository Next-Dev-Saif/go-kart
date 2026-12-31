import { useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  Check,
  Compass,
  Disc,
  Flag,
  Flame,
  Gauge,
  Layers,
  Move3d,
  Palette,
  User,
  Users,
  Wind,
  Zap,
} from 'lucide-react';
import {
  CHARACTERS,
  EXHAUST_STYLES,
  PAINTS,
  SPOILER_STYLES,
  TRIM_STYLES,
  WHEEL_STYLES,
  computeKartStats,
  getCharacter,
  type KartCustomization,
} from '../../../game/catalog';
import { AbilityIcon } from '../../GameIcons';
import { CARD_TEXTURES, getGaragePartBackground } from '../../core/CardBackgrounds';
import { GaragePartVector } from '../../core/HudVectors';

type GarageTab = 'driver' | 'paint' | 'wheels' | 'spoiler' | 'exhaust' | 'trim';

interface GarageOverlayProps {
  customization: KartCustomization;
  kartThumbnails?: Record<string, string>;
  abilityThumbnails?: Record<string, string>;
  onChange: (next: KartCustomization) => void;
  onBack: () => void;
  onRaceOffline: () => void;
  onOpenMultiplayer: () => void;
}

const TABS: Array<{ id: GarageTab; label: string; Icon: typeof User }> = [
  { id: 'driver', label: 'Driver', Icon: User },
  { id: 'paint', label: 'Paint', Icon: Palette },
  { id: 'wheels', label: 'Wheels', Icon: Disc },
  { id: 'spoiler', label: 'Spoiler', Icon: Wind },
  { id: 'exhaust', label: 'Exhaust', Icon: Flame },
  { id: 'trim', label: 'Livery', Icon: Layers },
];

/**
 * Uncluttered Pit Garage: floating left driver/stat telemetry card + sleek single-row bottom carousel
 * keeping the live 3D kart center showcase spacious and unobstructed.
 */
export function GarageOverlay({
  customization,
  kartThumbnails = {},
  abilityThumbnails = {},
  onChange,
  onBack,
  onRaceOffline,
  onOpenMultiplayer,
}: GarageOverlayProps) {
  const [tab, setTab] = useState<GarageTab>('driver');
  const driver = getCharacter(customization.characterId);
  const stats = computeKartStats(customization);

  const parts =
    tab === 'wheels'
      ? WHEEL_STYLES
      : tab === 'spoiler'
        ? SPOILER_STYLES
        : tab === 'exhaust'
          ? EXHAUST_STYLES
          : TRIM_STYLES;
  const field =
    tab === 'wheels'
      ? 'wheelStyle'
      : tab === 'spoiler'
        ? 'spoilerStyle'
        : tab === 'exhaust'
          ? 'exhaustStyle'
          : 'trimStyle';

  return (
    <main className="menu-screen garage-screen">
      <header className="menu-heading">
        <div>
          <button type="button" className="icon-button" onClick={onBack} aria-label="Back to title">
            <ArrowLeft size={22} />
          </button>
          <div>
            <h1>Pit Garage</h1>
          </div>
        </div>
        <span className="eyebrow">
          <Move3d size={14} aria-hidden="true" />
          Drag to rotate
        </span>
      </header>

      {/* Spacious floating left build telemetry card — no nested boxes or duplicate headers */}
      <aside className="garage-hud-panel" aria-label="Selected driver specs and ability">
        <div className="garage-hud-head">
          <div>
            <span className="eyebrow">{driver.callsign}</span>
            <h2>{driver.name}</h2>
          </div>
        </div>

        <div className="garage-stat-list" aria-label={`Speed ${stats.speedBar}, Acceleration ${stats.accelBar}, Grip ${stats.handlingBar}`}>
          <div className="garage-stat-row">
            <span>
              <Gauge size={13} aria-hidden="true" />
              Top Speed
            </span>
            <strong>{stats.speedBar}</strong>
            <div className="stat-track">
              <i style={{ width: `${stats.speedBar}%` }} />
            </div>
          </div>
          <div className="garage-stat-row">
            <span>
              <Zap size={13} aria-hidden="true" />
              Acceleration
            </span>
            <strong>{stats.accelBar}</strong>
            <div className="stat-track">
              <i style={{ width: `${stats.accelBar}%` }} />
            </div>
          </div>
          <div className="garage-stat-row">
            <span>
              <Compass size={13} aria-hidden="true" />
              Grip
            </span>
            <strong>{stats.handlingBar}</strong>
            <div className="stat-track">
              <i style={{ width: `${stats.handlingBar}%` }} />
            </div>
          </div>
        </div>

        <div className="garage-ability-block">
          <div className="garage-ability-row">
            <span className="garage-ability-icon">
              <AbilityIcon
                id={driver.abilityId}
                thumbUrl={abilityThumbnails[driver.abilityId]}
                className="w-10 h-10"
              />
            </span>
            <div className="garage-ability-meta">
              <strong>{driver.abilityName}</strong>
              <small>{driver.abilityCooldown}s cooldown</small>
            </div>
          </div>
          <p className="garage-ability-desc">{driver.abilityDesc}</p>
        </div>
      </aside>

      {/* Single-row bottom dock preserving 70%+ center 3D kart showcase */}
      <section className="garage-dock" aria-label="Kart customization">
        <div className="garage-top-row">
          <div className="garage-tabs" role="tablist" aria-label="Customization category">
            {TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className="garage-tab"
                onClick={() => setTab(id)}
              >
                <Icon size={14} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          <div className="garage-dock-actions">
            <button type="button" className="action" onClick={onOpenMultiplayer}>
              <Users size={16} />
              Multiplayer
            </button>
            <button type="button" className="action action--primary" data-start="true" onClick={onRaceOffline}>
              <Flag size={18} />
              Race
            </button>
          </div>
        </div>

        <div className="garage-options" role="tabpanel" aria-label={`${TABS.find((t) => t.id === tab)?.label} options`}>
          {tab === 'driver' && (
            <div className="garage-strip garage-strip--drivers">
              {CHARACTERS.map((ch, idx) => {
                const selected = ch.id === customization.characterId;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className="garage-card garage-card--driver"
                    style={{ '--stagger': idx } as CSSProperties}
                    aria-pressed={selected}
                    onClick={() => onChange({ ...customization, characterId: ch.id, paintId: ch.defaultPaint })}
                  >
                    <img
                      src={kartThumbnails[ch.id] ?? CARD_TEXTURES.suit}
                      alt=""
                      className="card-bg-media"
                      width={280}
                      height={176}
                      draggable={false}
                    />
                    <span className="card-bg-scrim" aria-hidden="true" />
                    <span className="garage-card-top">
                      <span className="garage-card-badge" style={{ borderColor: ch.accentColor }}>
                        <AbilityIcon
                          id={ch.abilityId}
                          thumbUrl={abilityThumbnails[ch.abilityId]}
                          className="w-6 h-6"
                        />
                      </span>
                      {selected && (
                        <span className="garage-card-check" aria-hidden="true">
                          <Check size={12} />
                        </span>
                      )}
                    </span>
                    <span className="garage-card-meta">
                      <strong>{ch.name}</strong>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'paint' && (
            <div className="garage-strip garage-strip--paints">
              {PAINTS.map((p, idx) => {
                const selected = customization.paintId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="garage-card garage-card--paint"
                    style={{ '--stagger': idx } as CSSProperties}
                    aria-pressed={selected}
                    onClick={() => onChange({ ...customization, paintId: p.id })}
                  >
                    <img
                      src={CARD_TEXTURES.metal}
                      alt=""
                      className="card-bg-media"
                      width={256}
                      height={256}
                      draggable={false}
                    />
                    <span
                      className="garage-paint-tint"
                      aria-hidden="true"
                      style={{
                        background: `linear-gradient(135deg, ${p.hex} 0%, ${p.secondaryHex} 100%)`,
                      }}
                    />
                    <span className="card-bg-scrim" aria-hidden="true" />
                    <span className="garage-card-top">
                      <span className="paint-swatch" aria-hidden="true">
                        <i style={{ backgroundColor: p.hex }} />
                        <i style={{ backgroundColor: p.secondaryHex }} />
                      </span>
                      {selected && (
                        <span className="garage-card-check" aria-hidden="true">
                          <Check size={12} />
                        </span>
                      )}
                    </span>
                    <span className="garage-card-meta">
                      <strong>{p.label}</strong>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {tab !== 'driver' && tab !== 'paint' && (
            <div className="garage-strip garage-strip--parts">
              {parts.map((part, idx) => {
                const selected = customization[field] === part.id;
                return (
                  <button
                    key={part.id}
                    type="button"
                    className="garage-card garage-card--part"
                    style={{ '--stagger': idx } as CSSProperties}
                    aria-pressed={selected}
                    onClick={() => onChange({ ...customization, [field]: part.id } as KartCustomization)}
                  >
                    <img
                      src={getGaragePartBackground(tab, part.id)}
                      alt=""
                      className="card-bg-media"
                      width={256}
                      height={256}
                      draggable={false}
                    />
                    <span className="card-bg-scrim" aria-hidden="true" />
                    <span className="garage-card-top">
                      <GaragePartVector category={tab} partId={part.id} />
                      {selected && (
                        <span className="garage-card-check" aria-hidden="true">
                          <Check size={12} />
                        </span>
                      )}
                    </span>
                    <span className="garage-card-meta">
                      <strong>{part.label}</strong>
                      <small>{part.statNote}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
