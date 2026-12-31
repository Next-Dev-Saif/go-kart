import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Film,
  Keyboard,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import type { CharacterDef } from '../../../game/catalog';
import { newYearEdition, trackBadge, type MapDef } from '../../../game/maps';
import { formatRaceTime } from '../../../utils/raceFormat';
import { AbilityIcon } from '../../GameIcons';
import { CARD_TEXTURES } from '../../core/CardBackgrounds';

interface TitleScreenProps {
  map: MapDef;
  mapThumbUrl?: string;
  driver: CharacterDef;
  driverThumbUrl?: string;
  abilityThumbUrl?: string;
  bestTime: number | null;
  hasReplay: boolean;
  onRace: () => void;
  onMaps: () => void;
  onGarage: () => void;
  onLobby: () => void;
  onReplay: () => void;
  onTutorial: () => void;
}

const CONTROL_BINDINGS = [
  { keys: 'A / D', label: 'Steer' },
  { keys: 'S', label: 'Brake / Reverse' },
  { keys: 'Z', label: 'Drift Boost' },
  { keys: 'E', label: 'Driver Ability' },
  { keys: 'Space', label: 'Fire Item' },
  { keys: 'C', label: 'Camera View' },
  { keys: 'M', label: 'Mute Audio' },
  { keys: 'Esc', label: 'Pause Race' },
] as const;

/** Spacious pre-race perimeter HUD keeping the 3D tandem kart showcase unobstructed. */
export function TitleScreen({
  map,
  mapThumbUrl,
  driver,
  driverThumbUrl,
  abilityThumbUrl,
  bestTime,
  hasReplay,
  onRace,
  onMaps,
  onGarage,
  onLobby,
  onReplay,
  onTutorial,
}: TitleScreenProps) {
  const [controlsOpen, setControlsOpen] = useState(false);
  const edition = newYearEdition();

  return (
    <main className="starting-grid">
      <header className="title-header">
        <h1 className="game-brand">
          <img src="/apex-ridge-mark.svg" alt="" width="44" height="36" />
          <span>Apex <em>Ridge</em></span>
        </h1>

        <div className="title-header-tools">
          <button
            type="button"
            className="title-driver-chip"
            onClick={onGarage}
            aria-label={`Active driver ${driver.name}. Open Garage`}
          >
            <img
              src={driverThumbUrl ?? CARD_TEXTURES.suit}
              alt=""
              className="card-bg-media"
              width={200}
              height={120}
              draggable={false}
            />
            <span className="card-bg-scrim" aria-hidden="true" />
            <span className="title-driver-badge" aria-hidden="true">
              <AbilityIcon id={driver.abilityId} thumbUrl={abilityThumbUrl} className="w-7 h-7" />
            </span>
            <span className="title-driver-meta">
              <strong>{driver.name}</strong>
              <small>
                {bestTime !== null ? `Best ${formatRaceTime(bestTime, 2)}` : 'Garage'}
              </small>
            </span>
            <ChevronRight size={16} className="title-chip-chevron" aria-hidden="true" />
          </button>

          <button
            type="button"
            className="title-controls-btn"
            onClick={onTutorial}
          >
            <BookOpen size={17} aria-hidden="true" />
            <span>Guide</span>
          </button>

          <button
            type="button"
            className="title-controls-btn"
            aria-expanded={controlsOpen}
            aria-controls="title-controls-popover"
            onClick={() => setControlsOpen((open) => !open)}
          >
            <Keyboard size={17} aria-hidden="true" />
            <span>Controls</span>
          </button>
        </div>
      </header>

      {controlsOpen && (
        <section
          id="title-controls-popover"
          className="title-controls-popover"
          aria-label="Driving and combat controls"
        >
          <div className="title-controls-head">
            <div>
              <span className="eyebrow">Bindings</span>
              <h2>Controls</h2>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Close controls"
              onClick={() => setControlsOpen(false)}
            >
              <X size={16} />
            </button>
          </div>
          <dl className="title-controls-grid">
            {CONTROL_BINDINGS.map((binding) => (
              <div key={binding.keys} className="title-control-item">
                <dt>
                  <kbd>{binding.keys}</kbd>
                </dt>
                <dd>{binding.label}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <div className="title-dock">
        <button
          className={map.id === 'horizon' ? 'title-track-card is-seasonal' : 'title-track-card'}
          type="button"
          data-open-maps="true"
          onClick={onMaps}
          aria-label={`Selected track ${map.name}, ${map.difficulty}, ${map.lengthLabel}. Switch track`}
        >
          <img src={mapThumbUrl ?? map.bannerUrl} alt="" className="card-bg-media" width={480} height={270} draggable={false} />
          <span className="card-bg-scrim" aria-hidden="true" />

          <div className="title-track-top">
            <span className="title-track-badge">{map.id === 'horizon' && edition ? edition : trackBadge(map, edition)}</span>
          </div>

          <div className="title-track-bottom">
            <div className="title-track-info">
              <strong>{map.name}</strong>
              <small>{map.difficulty} · {map.lengthLabel}</small>
            </div>
            <span className="title-track-switch" aria-hidden="true">
              Switch
              <ChevronRight size={15} />
            </span>
          </div>
        </button>

        <section className="title-launch-deck" aria-label="Race modes and launch">
          <nav className="title-mode-row" aria-label="Main menu">
            <button type="button" className="title-mode-card" onClick={onGarage}>
              <img src={CARD_TEXTURES.carbon} alt="" className="card-bg-media" width={200} height={100} draggable={false} />
              <span className="card-bg-scrim" aria-hidden="true" />
              <SlidersHorizontal size={17} aria-hidden="true" />
              <strong>Garage</strong>
            </button>
            <button type="button" className="title-mode-card" onClick={onLobby}>
              <img src={CARD_TEXTURES.cyber} alt="" className="card-bg-media" width={200} height={100} draggable={false} />
              <span className="card-bg-scrim" aria-hidden="true" />
              <Users size={17} aria-hidden="true" />
              <strong>Multiplayer</strong>
            </button>
            {hasReplay && (
              <button type="button" className="title-mode-card" onClick={onReplay}>
                <img src={CARD_TEXTURES.asphalt} alt="" className="card-bg-media" width={200} height={100} draggable={false} />
                <span className="card-bg-scrim" aria-hidden="true" />
                <Film size={17} aria-hidden="true" />
                <strong>Replay</strong>
              </button>
            )}
          </nav>

          <button className="grid-start" type="button" data-start="true" onClick={onRace}>
            <img src={mapThumbUrl ?? map.bannerUrl} alt="" className="card-bg-media" width={480} height={270} draggable={false} />
            <span className="card-bg-scrim" aria-hidden="true" />
            <span className="grid-start-label">
              <strong>Start Race</strong>
              <small>{map.name}</small>
            </span>
            <span className="grid-start-arrow-wrap" aria-hidden="true">
              <ArrowRight size={20} />
            </span>
          </button>
        </section>
      </div>
    </main>
  );
}
