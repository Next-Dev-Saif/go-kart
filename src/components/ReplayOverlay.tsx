import { Pause, Play, Rewind, FastForward, Video, X, ChevronRight } from 'lucide-react';
import { REPLAY_CAMERAS, type ReplayCameraMode } from '../game/replay';
import type { HudSnapshot } from '../game/GameEngine';

interface ReplayOverlayProps {
  hud: HudSnapshot;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onSpeedChange: (speed: number) => void;
  onCameraChange: (mode: ReplayCameraMode) => void;
  onFocusChange: (index: number) => void;
  onExit: () => void;
}

const SPEEDS = [0.25, 0.5, 1, 2];

function fmtTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const d = Math.floor((s % 1) * 10);
  return `${m}:${String(rem).padStart(2, '0')}.${d}`;
}

export function ReplayOverlay({
  hud,
  onTogglePlay,
  onSeek,
  onSpeedChange,
  onCameraChange,
  onFocusChange,
  onExit,
}: ReplayOverlayProps) {
  const activeDef =
    REPLAY_CAMERAS.find((c) => c.id === hud.replayActiveCamera) ?? REPLAY_CAMERAS[0];
  const focusedRacer = hud.replayRacers[hud.replayFocusIndex] ?? hud.replayRacers[0];
  const progressPct =
    hud.replayDuration > 0 ? Math.min(100, (hud.replayTime / hud.replayDuration) * 100) : 0;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-5">
      {/* Top Broadcast Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="hud-cut bg-[#0b1118]/90 border border-white/18 px-4 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.5)]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
            <span className="font-display italic font-bold text-sm uppercase tracking-[0.18em] text-white">
              Replay
            </span>
            <span className="text-[11px] font-display font-semibold uppercase tracking-wider text-amber-400 border-l border-white/20 pl-2">
              {hud.replayCamera === 'cinematic' ? `Auto · ${activeDef.label}` : activeDef.label}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-1 text-xs font-display tabular-nums text-slate-300">
            <span className="text-white font-bold">{focusedRacer?.name ?? 'Driver'}</span>
            <span>{hud.speedKmh} KM/H</span>
            <span className="text-sky-300 font-bold">#{hud.rank}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {hud.replayRacers.length > 1 && (
            <button
              type="button"
              onClick={() => onFocusChange((hud.replayFocusIndex + 1) % hud.replayRacers.length)}
              className="hud-cut-sm flex items-center gap-1.5 bg-[#0b1118]/90 hover:bg-[#1a2430] border border-white/20 px-3.5 py-2 text-xs font-display font-bold uppercase tracking-wider text-white cursor-pointer"
              title="Switch Followed Racer"
            >
              <span>Follow: {focusedRacer?.name ?? 'Player'}</span>
              <ChevronRight className="w-3.5 h-3.5 text-amber-400" />
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="hud-cut-sm flex items-center gap-1.5 bg-[#0b1118]/92 hover:bg-red-600/90 border border-white/20 px-3.5 py-2 text-xs font-display font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            Exit
          </button>
        </div>
      </div>

      {/* Bottom Compact Director Deck */}
      <div className="pointer-events-auto hud-cut bg-[#0b1118]/92 border border-white/18 p-3 max-w-[920px] w-full mx-auto shadow-[0_12px_32px_rgba(0,0,0,0.65)]">
        {/* Timeline Scrub Bar */}
        <div className="flex items-center gap-3 mb-2.5">
          <span className="font-display font-bold text-xs tabular-nums text-amber-400 w-12">
            {fmtTime(hud.replayTime)}
          </span>
          <div className="relative flex-1 flex items-center">
            <div className="absolute inset-x-0 h-1.5 bg-white/14 pointer-events-none">
              <div className="h-full bg-amber-400" style={{ width: `${progressPct}%` }} />
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(0.1, hud.replayDuration)}
              step={0.05}
              value={Math.min(hud.replayDuration, hud.replayTime)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Replay timeline"
              className="relative w-full h-4 opacity-0 cursor-pointer"
            />
          </div>
          <span className="font-display font-semibold text-xs tabular-nums text-slate-300 w-12 text-right">
            {fmtTime(hud.replayDuration)}
          </span>
        </div>

        {/* Transport + Camera Mode Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Playback Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSeek(Math.max(0, hud.replayTime - 3))}
              aria-label="Rewind 3 seconds"
              className="w-8 h-8 flex items-center justify-center bg-white/8 hover:bg-white/18 border border-white/15 text-white cursor-pointer"
            >
              <Rewind className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={hud.replayPlaying ? 'Pause replay' : 'Play replay'}
              className="w-9 h-8 flex items-center justify-center bg-amber-500 hover:bg-amber-400 text-[#0b1118] cursor-pointer"
            >
              {hud.replayPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onSeek(Math.min(hud.replayDuration, hud.replayTime + 3))}
              aria-label="Forward 3 seconds"
              className="w-8 h-8 flex items-center justify-center bg-white/8 hover:bg-white/18 border border-white/15 text-white cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-0.5 ml-1 border-l border-white/15 pl-2">
              {SPEEDS.map((sp) => {
                const active = Math.abs(hud.replaySpeed - sp) < 0.01;
                return (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onSpeedChange(sp)}
                    className={`px-2 py-1 text-[11px] font-display font-bold tabular-nums cursor-pointer ${
                      active
                        ? 'bg-sky-400 text-[#0b1118]'
                        : 'bg-white/6 text-slate-300 hover:bg-white/14 hover:text-white'
                    }`}
                  >
                    {sp}x
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6 Forza / NFS Camera Angles */}
          <div className="flex items-center gap-1 overflow-x-auto">
            <Video className="w-3.5 h-3.5 text-amber-400 mr-1 hidden sm:block shrink-0" />
            {REPLAY_CAMERAS.map((cam) => {
              const selected = hud.replayCamera === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onCameraChange(cam.id)}
                  className={`px-2.5 py-1.5 text-[11px] font-display font-bold uppercase tracking-wider whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-amber-500 text-[#0b1118] border-amber-400'
                      : 'bg-white/6 text-slate-200 border-white/12 hover:bg-white/14'
                  }`}
                >
                  <span className="opacity-70 mr-1">{cam.key}</span>
                  {cam.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
