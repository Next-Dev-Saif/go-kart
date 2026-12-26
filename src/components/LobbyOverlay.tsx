import { useState } from 'react';
import { ChevronLeft, Copy, Check, Flag, Plus, LogIn } from 'lucide-react';
import { getCharacter, getPaint } from '../game/catalog';
import { MAPS } from '../game/maps';
import type { RoomSnapshot } from '../game/protocol';

interface LobbyOverlayProps {
  connected: boolean;
  driverName: string;
  onNameChange: (name: string) => void;
  snapshot: RoomSnapshot | null;
  localPlayerId: string | null;
  error: string | null;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartRace: () => void;
  onBack: () => void;
  onOpenGarage: () => void;
}

export function LobbyOverlay({
  connected,
  driverName,
  onNameChange,
  snapshot,
  localPlayerId,
  error,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartRace,
  onBack,
  onOpenGarage,
}: LobbyOverlayProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const isHost = Boolean(snapshot && localPlayerId && snapshot.hostId === localPlayerId);

  const handleCopy = () => {
    if (!snapshot) return;
    navigator.clipboard?.writeText(snapshot.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
      <div className="flex items-center justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (snapshot) onLeaveRoom();
              onBack();
            }}
            className="hud-cut-sm flex items-center gap-1.5 bg-[#0e151d]/92 hover:bg-[#1a2430] border border-white/20 px-4 py-2.5 text-sm font-display font-bold tracking-wider uppercase text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>
          <h1 className="font-display italic font-bold text-2xl sm:text-3xl tracking-wider uppercase text-white hud-stroke-sm">
            Multiplayer
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenGarage}
          className="pointer-events-auto hud-cut-sm bg-[#0e151d]/92 hover:bg-[#1a2430] border border-white/20 px-4 py-2.5 text-xs font-display font-bold uppercase tracking-wider text-amber-400 transition-colors cursor-pointer"
        >
          Edit Kart
        </button>
      </div>

      {/* Centered Lobby Card */}
      <div className="pointer-events-auto mx-auto w-full max-w-[520px] hud-cut bg-[#0b1118]/94 border border-white/20 p-5 sm:p-6 shadow-[0_18px_48px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
          <span className="font-display font-bold uppercase tracking-wider text-sm text-white">
            {snapshot ? `Room ${snapshot.code}` : 'Create or Join Room'}
          </span>
          <span className="text-xs font-medium text-slate-300">
            {connected ? 'Server ready' : 'Connecting…'}
          </span>
        </div>

        {error && (
          <div className="mb-4 px-3 py-2 bg-red-950/90 border border-red-500/60 text-xs text-red-200 font-medium">
            {error}
          </div>
        )}

        {!snapshot ? (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="driver-name-input"
                className="block text-[11px] font-display uppercase tracking-wider text-slate-300 mb-1.5"
              >
                Driver Name
              </label>
              <input
                id="driver-name-input"
                type="text"
                maxLength={18}
                value={driverName}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="Enter callsign"
                className="w-full bg-[#131c26] border border-white/20 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="button"
              onClick={onCreateRoom}
              className="hud-cut-sm w-full flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-[#0b1118] font-display font-bold text-base uppercase tracking-wider py-3 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Race Room
            </button>

            <div className="flex items-center gap-3 py-1">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-[11px] font-display uppercase tracking-wider text-slate-400">
                Or Join
              </span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCode.trim().length >= 2) onJoinRoom(joinCode.trim());
              }}
            >
              <input
                type="text"
                maxLength={6}
                aria-label="Room code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                className="flex-1 bg-[#131c26] border border-white/20 px-3.5 py-2.5 text-sm font-display font-bold tracking-[0.22em] uppercase text-white focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                className="hud-cut-sm flex items-center gap-1.5 bg-sky-500 hover:bg-sky-400 text-[#0b1118] font-display font-bold text-sm uppercase tracking-wider px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                Join
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Share Code Row */}
            <div className="flex items-center justify-between bg-[#131c26] border border-white/15 px-4 py-3">
              <div>
                <div className="text-[10px] font-display uppercase tracking-wider text-slate-400">
                  Share Room Code
                </div>
                <div className="font-display font-bold text-2xl tracking-[0.28em] text-amber-400">
                  {snapshot.code}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 bg-white/10 hover:bg-white/18 px-3 py-2 text-xs font-display font-bold uppercase tracking-wider text-white cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>

            {/* Random Track Badge */}
            <div className="flex items-center justify-between bg-white/5 border border-white/12 px-3.5 py-2 text-xs">
              <span className="font-display uppercase tracking-wider text-slate-400">Course</span>
              <span
                className="font-display font-bold uppercase tracking-wider"
                style={{ color: snapshot.mapId ? MAPS[snapshot.mapId].accentHex : '#fbbf24' }}
              >
                {snapshot.mapId ? `${MAPS[snapshot.mapId].name} (4.4 KM)` : 'Random Map on Start'}
              </span>
            </div>

            {/* Connected Drivers List */}
            <div className="space-y-2">
              {snapshot.players.map((p) => {
                const ch = getCharacter(p.customization.characterId);
                const paint = getPaint(p.customization.paintId);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between bg-white/5 border border-white/10 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-4 h-4 shrink-0 border border-white/30"
                        style={{ backgroundColor: paint.hex }}
                      />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-white truncate">
                          {p.name}
                          {p.id === localPlayerId ? ' (You)' : ''}
                        </div>
                        <div className="text-[11px] text-slate-300 truncate">
                          {ch.name} · {ch.abilityName}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-display font-bold uppercase tracking-wider text-amber-400">
                      {p.isHost ? 'Host' : 'Ready'}
                    </span>
                  </div>
                );
              })}
              {snapshot.players.length < 4 && (
                <div className="text-xs text-slate-400 text-center py-1.5">
                  {snapshot.players.length}/4 racers connected · Share code to race friends
                </div>
              )}
            </div>

            {/* Start / Leave */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="bg-white/8 hover:bg-white/15 border border-white/15 text-slate-200 font-display font-bold text-xs uppercase tracking-wider px-4 py-3 cursor-pointer"
              >
                Leave
              </button>
              {isHost ? (
                <button
                  type="button"
                  onClick={onStartRace}
                  className="hud-cut-sm flex-1 flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-[#0b1118] font-display italic font-bold text-base uppercase tracking-wider py-3 cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                  Start Race
                </button>
              ) : (
                <div className="flex-1 text-center text-xs font-display uppercase tracking-wider text-slate-300 py-3 bg-white/5 border border-white/10">
                  Waiting for host to start…
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="text-center text-xs text-white/75 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
        Up to 4 players per room · Live WebSocket sync
      </div>
    </div>
  );
}
