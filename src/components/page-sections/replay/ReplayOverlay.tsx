import { useEffect, useState } from 'react';
import {
  Camera,
  ChevronRight,
  Clapperboard,
  Crosshair,
  Eye,
  EyeOff,
  FastForward,
  Gauge,
  Pause,
  Play,
  Rewind,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { REPLAY_CAMERAS, type ReplayCameraMode } from '../../../game/replay';
import type { HudSnapshot } from '../../../game/GameEngine';
import { formatRaceTime } from '../../../utils/raceFormat';
import { VoiceCalloutPill } from '../../core/VoiceCalloutPill';
import { ViewfinderBrackets } from '../../core/HudVectors';

interface ReplayOverlayProps {
  hud: HudSnapshot;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSeek: (time: number) => void;
  onSpeedChange: (speed: number) => void;
  onCameraChange: (mode: ReplayCameraMode) => void;
  onFocusChange: (index: number) => void;
  onSelectMissile: (eventId?: string) => void;
  onExit: () => void;
}

/** Immersive alpha-glass replay director console with Hide-UI toggle, Missile Cam selector, and voice subtitles. */
export function ReplayOverlay({
  hud,
  onTogglePlay,
  onToggleMute,
  onSeek,
  onSpeedChange,
  onCameraChange,
  onFocusChange,
  onSelectMissile,
  onExit,
}: ReplayOverlayProps) {
  const [uiHidden, setUiHidden] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        e.defaultPrevented ||
        e.repeat ||
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT'
      ) {
        return;
      }
      if (e.code === 'KeyH') {
        e.preventDefault();
        setUiHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const active = REPLAY_CAMERAS.find((c) => c.id === hud.replayActiveCamera) ?? REPLAY_CAMERAS[0];
  const focus = hud.replayRacers[hud.replayFocusIndex];
  const attachedMissile = hud.replayActiveMissileId
    ? hud.replayMissiles.find((m) => m.eventId === hud.replayActiveMissileId)
    : null;

  if (uiHidden) {
    return (
      <div className="menu-screen replay-screen replay-screen--hidden">
        <button
          type="button"
          className="action replay-restore-btn"
          aria-label="Show replay UI"
          aria-pressed={true}
          title="Show UI (H)"
          onClick={() => setUiHidden(false)}
        >
          <Eye size={16} />
          Show UI
        </button>
      </div>
    );
  }

  return (
    <main className="menu-screen replay-screen">
      <ViewfinderBrackets />
      <header className="menu-heading">
        <div className="replay-tag">
          <Clapperboard size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <div>
            <p className="eyebrow">REPLAY</p>
            <strong>
              {hud.replayCamera === 'cinematic'
                ? `Auto · ${active.label}`
                : attachedMissile
                  ? `Missile · ${attachedMissile.ownerName}${attachedMissile.targetName ? ` → ${attachedMissile.targetName}` : ''}`
                  : active.label}
            </strong>
          </div>
          <small className="inline-flex items-center gap-1">
            <Gauge size={13} aria-hidden="true" />
            {hud.speedKmh} KM/H · #{hud.rank}
          </small>
        </div>
        <div className="replay-top-actions">
          <button
            type="button"
            className="icon-button"
            aria-label={hud.muted ? 'Unmute replay audio' : 'Mute replay audio'}
            title="Audio (M)"
            onClick={onToggleMute}
          >
            {hud.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button
            type="button"
            className="action"
            aria-label="Hide replay UI"
            aria-pressed={false}
            title="Hide UI (H)"
            onClick={() => setUiHidden(true)}
          >
            <EyeOff size={16} />
            Hide UI
          </button>
          <button
            type="button"
            className="action"
            disabled={hud.replayRacers.length < 2}
            onClick={() => onFocusChange((hud.replayFocusIndex + 1) % Math.max(1, hud.replayRacers.length))}
          >
            <User size={15} />
            {focus?.name ?? 'Driver'}
            <ChevronRight size={16} />
          </button>
          <button type="button" className="action" onClick={onExit}>
            <X size={16} />
            Exit
          </button>
        </div>
      </header>

      <div className="replay-voice-slot" role="status" aria-live="polite" aria-atomic="true">
        {hud.voiceCallout && <VoiceCalloutPill callout={hud.voiceCallout} />}
      </div>

      <section className="director-deck" aria-label="Replay controls">
        <div className="replay-timeline">
          <time>{formatRaceTime(hud.replayTime)}</time>
          <input
            type="range"
            min={0}
            max={Math.max(0.1, hud.replayDuration)}
            step={0.05}
            value={Math.min(hud.replayDuration, hud.replayTime)}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Replay timeline"
            aria-valuetext={formatRaceTime(hud.replayTime)}
          />
          <time>{formatRaceTime(hud.replayDuration)}</time>
        </div>

        {hud.replayMissiles.length > 0 && (
          <div className="replay-missile-bar" role="group" aria-label="Attach camera to match missiles">
            <span className="replay-missile-label">
              <Crosshair size={14} aria-hidden="true" />
              Missiles ({hud.replayMissiles.length})
            </span>
            <div className="replay-missile-chips">
              {hud.replayMissiles.map((m, idx) => {
                const isAttached = hud.replayActiveMissileId === m.eventId;
                const isFlying = hud.replayTime >= m.launchT && hud.replayTime <= m.endT;
                return (
                  <button
                    key={m.eventId}
                    type="button"
                    className={`replay-missile-chip ${isFlying ? 'is-live' : ''}`}
                    aria-pressed={isAttached}
                    onClick={() => onSelectMissile(m.eventId)}
                    title={`Jump to missile #${idx + 1} (${m.ownerName}) at ${formatRaceTime(m.launchT)}`}
                  >
                    #{idx + 1} · {m.ownerName}
                    {m.targetName ? ` → ${m.targetName}` : ''} · {formatRaceTime(m.launchT)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="director-controls">
          <div className="transport-controls">
            <button
              type="button"
              className="icon-button"
              aria-label="Rewind 3 seconds"
              onClick={() => onSeek(Math.max(0, hud.replayTime - 3))}
            >
              <Rewind size={18} />
            </button>
            <button
              type="button"
              className="icon-button play-button"
              aria-label={hud.replayPlaying ? 'Pause replay' : 'Play replay'}
              onClick={onTogglePlay}
            >
              {hud.replayPlaying ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Forward 3 seconds"
              onClick={() => onSeek(Math.min(hud.replayDuration, hud.replayTime + 3))}
            >
              <FastForward size={18} />
            </button>
            <div className="replay-speeds" role="group" aria-label="Playback speed">
              {[0.25, 0.5, 1, 2].map((speed) => (
                <button
                  type="button"
                  key={speed}
                  aria-pressed={hud.replaySpeed === speed}
                  onClick={() => onSpeedChange(speed)}
                >
                  {speed}x
                </button>
              ))}
            </div>
          </div>
          <div className="camera-options" role="group" aria-label="Replay camera">
            {REPLAY_CAMERAS.map((camera) => (
              <button
                type="button"
                key={camera.id}
                disabled={camera.id === 'missile' && hud.replayMissiles.length === 0}
                aria-pressed={hud.replayCamera === camera.id}
                title={
                  camera.id === 'missile' && hud.replayMissiles.length === 0
                    ? 'No missiles fired in this race'
                    : `${camera.label} (${camera.key})`
                }
                onClick={() => onCameraChange(camera.id)}
              >
                <Camera size={12} className="inline mr-1" aria-hidden="true" />
                {camera.key} · {camera.label}
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
