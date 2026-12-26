import { Film, Flag, Play, RotateCcw, Wrench } from 'lucide-react';
import type { HudSnapshot } from '../../../game/GameEngine';
import { FOCUS_PRESETS, type FocusQualityTier } from '../../../game/inFocusShader';
import { formatRaceTime } from '../../../utils/raceFormat';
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

/** Minimalist pause sheet with comfort controls. */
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
          Title Screen
        </button>
      </div>
      <fieldset className="comfort-settings">
        <legend className="eyebrow">Camera Comfort</legend>
        <label htmlFor="stable-horizon">
          <span>Stable horizon</span>
          <input
            id="stable-horizon"
            type="checkbox"
            checked={hud.comfort.stableHorizon}
            onChange={(e) => onComfort('stableHorizon', e.target.checked)}
          />
        </label>
        <label htmlFor="camera-shake">
          <span>Camera shake</span>
          <input
            id="camera-shake"
            type="checkbox"
            checked={hud.comfort.shake}
            disabled={hud.comfort.reducedMotion}
            onChange={(e) => onComfort('shake', e.target.checked)}
          />
        </label>
        <label htmlFor="character-voices">
          <span>Character voices</span>
          <input
            id="character-voices"
            type="checkbox"
            checked={hud.voicesEnabled}
            onChange={(e) => onToggleVoices(e.target.checked)}
          />
        </label>
        <label htmlFor="race-bgm">
          <span>Race music (BGM)</span>
          <input
            id="race-bgm"
            type="checkbox"
            checked={hud.bgmEnabled}
            onChange={(e) => onToggleBgm(e.target.checked)}
          />
        </label>
        <div className="focus-quality-row">
          <span>In-focus realism</span>
          <div className="replay-speeds" role="group" aria-label="In-focus realism quality">
            {FOCUS_TIERS.map((tier) => (
              <button
                key={tier}
                type="button"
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
  onRaceAgain: () => void;
  onLobby: () => void;
  onReplay: () => void;
  onGarage: () => void;
  onTitle: () => void;
}

/** Minimalist classification results sheet. */
export function ResultsMenu({
  hud,
  bestTime,
  newRecord,
  onRaceAgain,
  onLobby,
  onReplay,
  onGarage,
  onTitle,
}: ResultsMenuProps) {
  return (
    <Modal
      title={hud.rank === 1 ? 'Victory' : `Finished #${hud.rank}`}
      eyebrow="FINAL CLASSIFICATION"
      onClose={onTitle}
    >
      <div className="results-hero-row">
        <div className="results-hero">P{String(hud.rank).padStart(2, '0')}</div>
        {newRecord && <span className="record-badge">New Record</span>}
      </div>
      <dl className="results-stats">
        <div>
          <dt>Time</dt>
          <dd>{formatRaceTime(hud.raceTime, 2)}</dd>
        </div>
        <div>
          <dt>Top Speed</dt>
          <dd>
            {hud.topSpeedKmh}
            <small> km/h</small>
          </dd>
        </div>
        <div>
          <dt>Best</dt>
          <dd>{bestTime !== null ? formatRaceTime(bestTime, 2) : '--'}</dd>
        </div>
      </dl>
      <table className="results-table">
        <caption className="sr-only">Final race standings</caption>
        <thead>
          <tr>
            <th scope="col">Pos</th>
            <th scope="col">Driver</th>
            <th scope="col">Time</th>
          </tr>
        </thead>
        <tbody>
          {hud.standings.map((racer) => (
            <tr key={racer.id} className={racer.isPlayer ? 'is-player' : ''}>
              <td>{String(racer.rank).padStart(2, '0')}</td>
              <td>{racer.name}</td>
              <td>{racer.finishTime !== null ? formatRaceTime(racer.finishTime, 2) : 'Racing…'}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
    </Modal>
  );
}
