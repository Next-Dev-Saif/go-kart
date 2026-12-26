import { useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Film,
  Keyboard,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import type { CharacterDef } from '../../../game/catalog';
import type { MapDef } from '../../../game/maps';
import { formatRaceTime } from '../../../utils/raceFormat';
import { AbilityIcon } from '../../GameIcons';

interface TitleScreenProps {
  map: MapDef;
  driver: CharacterDef;
  bestTime: number | null;
  hasReplay: boolean;
  onRace: () => void;
  onMaps: () => void;
  onGarage: () => void;
  onLobby: () => void;
  onReplay: () => void;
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

/** Perimeter-anchored pre-race UI leaving the live 3D tandem kart showcase unobstructed. */
export function TitleScreen({
  map,
  driver,
  bestTime,
  hasReplay,
  onRace,
  onMaps,
  onGarage,
  onLobby,
  onReplay,
}: TitleScreenProps) {
  const [controlsOpen, setControlsOpen] = useState(false);

  return (
    <main className="starting-grid">
      <header className="title-header">
        <h1 className="game-brand">
          <img src="/apex-ridge-mark.svg" alt="" width="44" height="36" />
          <span>Apex Ridge</span>
        </h1>

        <div className="title-header-tools">
          <button
            type="button"
            className="title-driver-chip"
            onClick={onGarage}
            aria-label={`Active driver ${driver.name}, ability ${driver.abilityName}. Open Garage`}
          >
            <span className="title-driver-badge" aria-hidden="true">
              <AbilityIcon id={driver.abilityId} className="w-5 h-5" />
            </span>
            <span className="title-driver-meta">
              <strong>{driver.name}</strong>
              <small>
                {driver.abilityName}
                {bestTime !== null ? ` · Best ${formatRaceTime(bestTime, 2)}` : ' · Edit Kart'}
              </small>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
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
              <span className="eyebrow">Key Bindings</span>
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
          className="title-track-card"
          type="button"
          data-open-maps="true"
          onClick={onMaps}
          aria-label={`Selected track ${map.name}, ${map.difficulty}, ${map.lengthLabel}. Switch track`}
        >
          <div className="title-track-media">
            <img src={map.bannerUrl} alt="" width="112" height="76" draggable={false} />
            <span className="title-track-badge">{map.badgeText}</span>
          </div>
          <div className="title-track-info">
            <span className="eyebrow">Selected Track</span>
            <strong>{map.name}</strong>
            <small>
              {map.difficulty} · {map.lengthLabel} · {map.hazardSummary}
            </small>
          </div>
          <span className="title-track-switch" aria-hidden="true">
            Switch
            <ChevronRight size={16} />
          </span>
        </button>

        <section className="title-launch-deck" aria-label="Race modes and launch">
          <nav className="title-mode-row" aria-label="Main menu">
            <button type="button" className="title-mode-card" onClick={onGarage}>
              <SlidersHorizontal size={18} aria-hidden="true" />
              <span>
                <strong>Garage</strong>
                <small>Kart &amp; Driver</small>
              </span>
            </button>
            <button type="button" className="title-mode-card" onClick={onLobby}>
              <Users size={18} aria-hidden="true" />
              <span>
                <strong>Multiplayer</strong>
                <small>Online Rooms</small>
              </span>
            </button>
            {hasReplay && (
              <button type="button" className="title-mode-card" onClick={onReplay}>
                <Film size={18} aria-hidden="true" />
                <span>
                  <strong>Replay</strong>
                  <small>Last Match</small>
                </span>
              </button>
            )}
          </nav>

          <button className="grid-start" type="button" data-start="true" onClick={onRace}>
            <span className="grid-start-label">
              <strong>Race Offline</strong>
              <small>Solo 4-Kart Grid · {map.lengthLabel}</small>
            </span>
            <ArrowRight size={20} aria-hidden="true" />
          </button>
        </section>
      </div>
    </main>
  );
}
