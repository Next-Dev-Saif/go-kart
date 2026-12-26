import { useState } from 'react';
import { ArrowLeft, Flag, Users } from 'lucide-react';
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

type GarageTab = 'driver' | 'paint' | 'wheels' | 'spoiler' | 'exhaust' | 'trim';

interface GarageOverlayProps {
  customization: KartCustomization;
  kartThumbnails?: Record<string, string>;
  onChange: (next: KartCustomization) => void;
  onBack: () => void;
  onRaceOffline: () => void;
  onOpenMultiplayer: () => void;
}

const TABS: Array<{ id: GarageTab; label: string }> = [
  { id: 'driver', label: 'Driver' },
  { id: 'paint', label: 'Paint' },
  { id: 'wheels', label: 'Wheels' },
  { id: 'spoiler', label: 'Spoiler' },
  { id: 'exhaust', label: 'Exhaust' },
  { id: 'trim', label: 'Livery' },
];

/** Simple, single-dock garage keeping the live 3D kart unobstructed in the center viewport. */
export function GarageOverlay({
  customization,
  kartThumbnails = {},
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
        <span className="eyebrow">Drag kart to inspect</span>
      </header>

      <section className="garage-dock" aria-label="Kart customization">
        <div className="garage-top-row">
          <div className="garage-tabs" role="tablist" aria-label="Customization category">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className="garage-tab"
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="garage-summary" aria-label="Active kart summary">
            <div className="garage-driver-badge">
              <AbilityIcon id={driver.abilityId} className="w-5 h-5" />
              <div>
                <strong>{driver.name}</strong>
                <small>{driver.abilityName}</small>
              </div>
            </div>
            <div className="garage-mini-stats" aria-label={`Speed ${stats.speedBar}, Acceleration ${stats.accelBar}, Grip ${stats.handlingBar}`}>
              <span title="Top Speed">
                <em>SPD</em>
                <i style={{ width: `${stats.speedBar}%` }} />
              </span>
              <span title="Acceleration">
                <em>ACC</em>
                <i style={{ width: `${stats.accelBar}%` }} />
              </span>
              <span title="Grip">
                <em>GRP</em>
                <i style={{ width: `${stats.handlingBar}%` }} />
              </span>
            </div>
          </div>
        </div>

        <div className="garage-options" role="tabpanel" aria-label={`${TABS.find((t) => t.id === tab)?.label} options`}>
          {tab === 'driver' && (
            <div className="garage-grid garage-grid--drivers">
              {CHARACTERS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className="garage-card garage-card--driver"
                  aria-pressed={ch.id === customization.characterId}
                  onClick={() => onChange({ ...customization, characterId: ch.id, paintId: ch.defaultPaint })}
                >
                  <span className="garage-thumb">
                    {kartThumbnails[ch.id] ? (
                      <img src={kartThumbnails[ch.id]} alt="" width={160} height={72} draggable={false} />
                    ) : (
                      <AbilityIcon id={ch.abilityId} className="w-7 h-7" />
                    )}
                  </span>
                  <span className="garage-card-meta">
                    <strong>{ch.name}</strong>
                    <small>{ch.abilityName}</small>
                  </span>
                </button>
              ))}
            </div>
          )}

          {tab === 'paint' && (
            <div className="garage-grid garage-grid--paints">
              {PAINTS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="garage-card garage-card--paint"
                  aria-pressed={customization.paintId === p.id}
                  onClick={() => onChange({ ...customization, paintId: p.id })}
                >
                  <span className="paint-swatch" aria-hidden="true">
                    <i style={{ backgroundColor: p.hex }} />
                    <i style={{ backgroundColor: p.secondaryHex }} />
                  </span>
                  <strong>{p.label}</strong>
                </button>
              ))}
            </div>
          )}

          {tab !== 'driver' && tab !== 'paint' && (
            <div className="garage-grid garage-grid--parts">
              {parts.map((part) => (
                <button
                  key={part.id}
                  type="button"
                  className="garage-card garage-card--part"
                  aria-pressed={customization[field] === part.id}
                  onClick={() => onChange({ ...customization, [field]: part.id } as KartCustomization)}
                >
                  <strong>{part.label}</strong>
                  <small>{part.statNote}</small>
                </button>
              ))}
            </div>
          )}
        </div>

        <footer className="garage-footer">
          <button type="button" className="action" onClick={onOpenMultiplayer}>
            <Users size={16} />
            Online Lobby
          </button>
          <button type="button" className="action action--primary" data-start="true" onClick={onRaceOffline}>
            <Flag size={18} />
            Race Now
          </button>
        </footer>
      </section>
    </main>
  );
}
