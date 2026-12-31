import type { CSSProperties } from 'react';
import {
  Activity,
  Compass,
  Crosshair,
  Film,
  Flag,
  Gauge,
  Home,
  Music,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import { getCharacter } from '../../../game/catalog';
import type { HudSnapshot } from '../../../game/GameEngine';
import { FOCUS_PRESETS, type FocusQualityTier } from '../../../game/inFocusShader';
import { MAPS } from '../../../game/maps';
import { formatRaceTime } from '../../../utils/raceFormat';
import { AbilityIcon } from '../../GameIcons';
import { ResultsCrestVector } from '../../core/HudVectors';
import { Modal } from '../../core/Modal';

interface PauseMenuProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReplay: () => void;
  onGarage: () => void;
  onTitle: () => void;
  onComfort: (setting: 'shake' | 'stableHorizon', value: boolean) => void;
  onFocusQuality: (tier: FocusQualityTier) => void;
  onToggleVoices: (value: boolean) => void;
  onToggleBgm: (value: boolean) => void;
}

const FOCUS_TIERS: FocusQualityTier[] = ['low', 'balanced', 'ultra'];

/** Alpha-glass pause sheet with comfort controls and Lucide action icons. */
export function PauseMenu({
  hud,
  onResume,
  onRestart,
  onReplay,
  onGarage,
  onTitle,
  onComfort,
  onFocusQuality,
  onToggleVoices,
  onToggleBgm,
}: PauseMenuProps) {
  return (
    <Modal title="Paused" eyebrow="RACE CONTROL" onClose={onResume}>
      <div className="modal-actions">
        <button type="button" className="action action--primary" onClick={onResume}>
          <Play size={18} />
          Resume
        </button>
        {!hud.isMultiplayer && (
          <button type="button" className="action" onClick={onRestart}>
            <RotateCcw size={18} />
            Restart
          </button>
        )}
        <button type="button" className="action" disabled={!hud.hasReplay} onClick={onReplay}>
          <Film size={18} />
          Watch Replay
        </button>
        <button type="button" className="action" onClick={onGarage}>
          <Wrench size={18} />
          Garage
        </button>
        <button type="button" className="action" onClick={onTitle}>
          <Home size={18} />
          Title Screen
        </button>
      </div>
      <fieldset className="comfort-settings">
        <legend className="eyebrow">Camera Comfort</legend>
        <label htmlFor="stable-horizon">
          <span className="comfort-label-text">
            <Compass size={15} aria-hidden="true" />
            Stable horizon
          </span>
          <input
            id="stable-horizon"
            type="checkbox"
            checked={hud.comfort.stableHorizon}
            onChange={(e) => onComfort('stableHorizon', e.target.checked)}
          />
        </label>
        <label htmlFor="camera-shake">
          <span className="comfort-label-text">
            <Activity size={15} aria-hidden="true" />
            Camera shake
          </span>
          <input
            id="camera-shake"
            type="checkbox"
            checked={hud.comfort.shake}
            disabled={hud.comfort.reducedMotion}
            onChange={(e) => onComfort('shake', e.target.checked)}
          />
        </label>
        <label htmlFor="character-voices">
          <span className="comfort-label-text">
            <Volume2 size={15} aria-hidden="true" />
            Character voices
          </span>
          <input
            id="character-voices"
            type="checkbox"
            checked={hud.voicesEnabled}
            onChange={(e) => onToggleVoices(e.target.checked)}
          />
        </label>
        <label htmlFor="race-bgm">
          <span className="comfort-label-text">
            <Music size={15} aria-hidden="true" />
            Race music (BGM)
          </span>
          <input
            id="race-bgm"
            type="checkbox"
            checked={hud.bgmEnabled}
            onChange={(e) => onToggleBgm(e.target.checked)}
          />
        </label>
        <div className="focus-quality-row">
          <span className="comfort-label-text">
            <Sparkles size={15} aria-hidden="true" />
            Graphics
          </span>
          <div className="replay-speeds" role="group" aria-label="Graphics quality">
            {FOCUS_TIERS.map((tier) => (
              <button
                key={tier}
                type="button"
                aria-pressed={hud.focusQuality === tier}
                className={hud.focusQuality === tier ? 'is-active' : undefined}
                onClick={() => onFocusQuality(tier)}
              >
                {FOCUS_PRESETS[tier].label}
              </button>
            ))}
          </div>
        </div>
        {hud.comfort.reducedMotion && <p className="eyebrow">System reduced motion is active</p>}
      </fieldset>
    </Modal>
  );
}

interface ResultsMenuProps {
  hud: HudSnapshot;
  bestTime: number | null;
  newRecord: boolean;
  kartThumbnails?: Record<string, string>;
  mapThumbnails?: Record<string, string>;
  abilityThumbnails?: Record<string, string>;
  onRaceAgain: () => void;
  onLobby: () => void;
  onReplay: () => void;
  onGarage: () => void;
  onTitle: () => void;
}

/** Widescreen asymmetric post-race podium broadcast sheet showcasing 3D map, 3D kart, telemetry bento, and standings. */
export function ResultsMenu({
  hud,
  bestTime,
  newRecord,
  kartThumbnails = {},
  mapThumbnails = {},
  abilityThumbnails = {},
  onRaceAgain,
  onLobby,
  onReplay,
  onGarage,
  onTitle,
}: ResultsMenuProps) {
  const map = MAPS[hud.currentMapId];
  const playerRow = hud.standings.find((r) => r.isPlayer) ?? hud.standings[0];
  const playerChar = getCharacter(playerRow?.characterId ?? 'kira');
  const title = hud.rank === 1 ? 'Victory' : `Finished #${hud.rank}`;
  const eventNote =
    hud.currentMapId === 'horizon' && hud.edition
      ? `Happy New Year ${hud.edition}`
      : map.name;

  return (
    <Modal title={title} onClose={onTitle} bare className="results-dialog">
      <div className="results-split">
        {/* Left: Editorial 3D Course & Kart Victory Showcase */}
        <section className="results-hero-panel" aria-label="Race finish showcase">
          <img
            src={mapThumbnails[hud.currentMapId] ?? map.bannerUrl}
            alt=""
            className="card-bg-media"
            width={480}
            height={270}
            draggable={false}
          />
          <span className="results-hero-scrim" aria-hidden="true" />

          <div className="results-hero-top">
            <span className="title-track-badge">{eventNote}</span>
            {newRecord && (
              <span className="record-badge">
                <Trophy size={13} aria-hidden="true" />
                New Record
              </span>
            )}
          </div>

          {kartThumbnails[playerChar.id] && (
            <div className="results-kart-stage" aria-hidden="true">
              <img
                src={kartThumbnails[playerChar.id]}
                alt=""
                width={280}
                height={176}
                draggable={false}
              />
            </div>
          )}

          <div className="results-hero-bottom">
            <ResultsCrestVector />
            <div className="results-rank-lockup">
              <div className="results-hero">P{String(hud.rank).padStart(2, '0')}</div>
              <div>
                <h2>{title}</h2>
                <p className="results-driver-tag">
                  <AbilityIcon
                    id={playerChar.abilityId}
                    thumbUrl={abilityThumbnails[playerChar.abilityId]}
                    className="w-4 h-4"
                  />
                  {playerRow?.name ?? 'Player'} · {playerChar.name}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right: 2x2 Telemetry Bento, Podium Standings & Actions */}
        <section className="results-data-panel" aria-label="Race telemetry and standings">
          <header className="results-data-header">
            <div>
              <p className="eyebrow">
                {hud.currentMapId === 'horizon' && hud.edition
                  ? `Cheers to your next race · ${map.name}`
                  : 'Final Classification'}
              </p>
            </div>
            <button type="button" className="icon-button" onClick={onTitle} aria-label="Close results">
              <X size={20} />
            </button>
          </header>

          <dl className="results-bento">
            <div>
              <dt>
                <Timer size={12} aria-hidden="true" />
                Race Time
              </dt>
              <dd>{formatRaceTime(hud.raceTime, 2)}</dd>
            </div>
            <div>
              <dt>
                <Gauge size={12} aria-hidden="true" />
                Top Speed
              </dt>
              <dd>
                {hud.topSpeedKmh} <small>km/h</small>
              </dd>
            </div>
            <div>
              <dt>
                <Trophy size={12} aria-hidden="true" />
                Course Best
              </dt>
              <dd>{bestTime !== null ? formatRaceTime(bestTime, 2) : '--'}</dd>
            </div>
            <div>
              <dt>
                <Crosshair size={12} aria-hidden="true" />
                Hits Landed
              </dt>
              <dd>{hud.hitsLanded}</dd>
            </div>
          </dl>

          <ol className="results-standings" aria-label="Final race standings">
            {hud.standings.map((racer, idx) => {
              const ch = getCharacter(racer.characterId);
              const thumb = kartThumbnails[racer.characterId];
              return (
                <li
                  key={racer.id}
                  className={`standing-row ${racer.isPlayer ? 'is-player' : ''}`}
                  style={{ '--stagger': idx } as CSSProperties}
                >
                  <span className={`standing-rank standing-rank--${Math.min(4, racer.rank)}`}>
                    {String(racer.rank).padStart(2, '0')}
                  </span>
                  {thumb && (
                    <img
                      src={thumb}
                      alt=""
                      className="standing-kart-thumb"
                      width={48}
                      height={30}
                      draggable={false}
                    />
                  )}
                  <div className="standing-driver">
                    <strong>{racer.name}</strong>
                    <small>{ch.name}</small>
                  </div>
                  <time className="standing-time">
                    {racer.finishTime !== null ? formatRaceTime(racer.finishTime, 2) : 'On Track'}
                  </time>
                </li>
              );
            })}
          </ol>

          <div className="modal-actions">
            <button
              type="button"
              className="action action--primary"
              data-start="true"
              onClick={hud.isMultiplayer ? onLobby : onRaceAgain}
            >
              <Flag size={18} />
              {hud.isMultiplayer ? 'Return to Lobby' : 'Race Again'}
            </button>
            <div className="action-row">
              {hud.hasReplay && (
                <button type="button" className="action" onClick={onReplay}>
                  <Film size={18} />
                  Replay
                </button>
              )}
              <button type="button" className="action" onClick={onGarage}>
                <Wrench size={18} />
                Garage
              </button>
            </div>
          </div>
        </section>
      </div>
    </Modal>
  );
}
