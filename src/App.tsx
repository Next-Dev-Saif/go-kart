import { useCallback, useEffect, useRef, useState } from 'react';
import { Film, Flag, Map as MapIcon, Play, RotateCcw, Trophy, Users, Wrench } from 'lucide-react';
import { GarageOverlay } from './components/GarageOverlay';
import { TitleEmblem } from './components/GameIcons';
import { LobbyOverlay } from './components/LobbyOverlay';
import { MapSelectorModal } from './components/MapSelectorModal';
import { RaceHud } from './components/RaceHud';
import { ReplayOverlay } from './components/ReplayOverlay';
import {
  getCharacter,
  loadBestTime,
  loadSavedCustomization,
  saveBestTime,
  saveCustomization,
  type KartCustomization,
} from './game/catalog';
import { GameEngine, type EngineMode, type HudSnapshot } from './game/GameEngine';
import { MAPS, isValidMapId, loadSelectedMap, saveSelectedMap, type MapId } from './game/maps';
import { MultiplayerClient } from './game/multiplayerClient';
import type { RoomSnapshot } from './game/protocol';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  speedKmh: 0,
  rank: 1,
  totalRacers: 4,
  progressPct: 0,
  raceTime: 0,
  countdown: 0,
  heldWeapon: null,
  abilityCooldown: 0,
  abilityMaxCooldown: 18,
  abilityActiveLabel: null,
  topSpeedKmh: 0,
  hitsLanded: 0,
  muted: false,
  cameraStyle: 'chase',
  isMultiplayer: false,
  currentMapId: 'pinecrest',
  standings: [],
  minimapRacers: [],
  bannerText: null,
  bannerTone: 'info',
  pickupReveal: null,
  hasReplay: false,
  replayTime: 0,
  replayDuration: 0,
  replayPlaying: true,
  replaySpeed: 1,
  replayCamera: 'cinematic',
  replayActiveCamera: 'orbit',
  replayFocusIndex: 0,
  replayRacers: [],
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec % 1) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(d).padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);

  const [customization, setCustomization] = useState<KartCustomization>(() => loadSavedCustomization());
  const [driverName, setDriverName] = useState('Racer');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [bestTime, setBestTime] = useState<number | null>(() => loadBestTime());
  const [newRecord, setNewRecord] = useState(false);
  const [kartThumbnails, setKartThumbnails] = useState<Record<string, string>>({});
  const [selectedMap, setSelectedMap] = useState<MapId>(() => {
    const param = new URLSearchParams(window.location.search).get('map');
    if (isValidMapId(param)) return param;
    return loadSelectedMap();
  });
  const [mapModalOpen, setMapModalOpen] = useState(false);

  // Multiplayer lobby state
  const [mpConnected, setMpConnected] = useState(false);
  const [mpPlayerId, setMpPlayerId] = useState<string | null>(null);
  const [roomSnap, setRoomSnap] = useState<RoomSnapshot | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);

  const customRef = useRef(customization);
  customRef.current = customization;
  const driverNameRef = useRef(driverName);
  driverNameRef.current = driverName;
  const hudModeRef = useRef<EngineMode>('title');
  const roomSnapRef = useRef<RoomSnapshot | null>(null);
  roomSnapRef.current = roomSnap;
  const selectedMapRef = useRef<MapId>(selectedMap);
  selectedMapRef.current = selectedMap;

  const syncBodyState = useCallback((mode: EngineMode) => {
    hudModeRef.current = mode;
    if (mode === 'playing' || mode === 'countdown') {
      document.body.dataset.state = 'playing';
    } else if (mode === 'paused') {
      document.body.dataset.state = 'paused';
    } else if (mode === 'gameover') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'title';
    }
  }, []);

  // Mount Three.js engine & multiplayer client once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const mp = new MultiplayerClient();
    mpRef.current = mp;

    const engine = new GameEngine(
      container,
      customRef.current,
      {
        onHudUpdate: (snap) => {
          const prevMode = hudModeRef.current;
          if (snap.mode !== prevMode) {
            syncBodyState(snap.mode);
            if (snap.mode === 'gameover' && prevMode === 'playing') {
              const isBest = saveBestTime(snap.raceTime);
              if (isBest) setBestTime(snap.raceTime);
              setNewRecord(isBest);
            }
          }
          setHud(snap);
        },
        onEmitState: (state) => mp.send({ type: 'race:state', state }),
        onEmitEvent: (event) => mp.send({ type: 'race:event', event }),
        onEmitPickup: (crateIndex) => mp.send({ type: 'race:pickup', crateIndex }),
        onEmitHit: (targetId, kind, eventId) => mp.send({ type: 'race:hit', targetId, kind, eventId }),
        onEmitFinish: (finishTime) => mp.send({ type: 'race:finish', finishTime }),
      },
      selectedMapRef.current,
    );
    engineRef.current = engine;

    mp.setCallbacks({
      onConnectionChange: (c) => setMpConnected(c),
      onWelcome: (id) => setMpPlayerId(id),
      onError: (msg) => setMpError(msg),
      onLeft: () => {
        setRoomSnap(null);
        setMpError(null);
      },
      onSnapshot: (snap) => {
        setMpError(null);
        setRoomSnap(snap);
        if (snap.phase === 'countdown' && hudModeRef.current === 'lobby') {
          const pickedMap = snap.mapId ?? 'pinecrest';
          setSelectedMap(pickedMap);
          engine.startMultiplayerRace(mp.playerId ?? '', snap.players, pickedMap);
          syncBodyState('countdown');
        } else if (snap.phase === 'lobby' && hudModeRef.current === 'gameover') {
          engine.setMode('lobby');
          syncBodyState('lobby');
        }
      },
      onCountdown: (secs, _startAt, mapId) => {
        if (mapId && engine.getMapId() !== mapId) {
          engine.setMap(mapId, false);
        }
        engine.setMultiplayerCountdown(secs);
      },
      onGo: () => {
        engine.triggerMultiplayerGo();
        syncBodyState('playing');
      },
      onRemoteState: (st) => engine.applyRemoteState(st),
      onHazardEvent: (ev) => engine.applyRemoteHazardEvent(ev),
      onCratePickup: (idx, _owner, respawnAt) => engine.applyRemoteCratePickup(idx, respawnAt),
      onHit: (targetId, kind) => engine.applyRemoteHit(targetId, kind),
    });

    // Support ?autostart=1&map=cyberpunk|volcano|ice|pinecrest to jump directly into active racing
    const params = new URLSearchParams(window.location.search);
    const paramMap = params.get('map');
    const bootMap = isValidMapId(paramMap) ? paramMap : selectedMapRef.current;
    if (params.get('autostart') === '1') {
      engine.startOfflineRace(true, bootMap);
      syncBodyState('playing');
    } else {
      syncBodyState('title');
    }

    return () => {
      engine.dispose();
      mp.destroy();
      engineRef.current = null;
      mpRef.current = null;
    };
  }, [syncBodyState]);

  // Global keyboard shortcuts (Enter/Space on title, Esc/P pause, M mute, R restart)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mode = hudModeRef.current;

      if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        setNewRecord(false);
        engineRef.current?.startOfflineRace(false);
        syncBodyState('countdown');
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        if (mode === 'playing') {
          e.preventDefault();
          engineRef.current?.pause();
          syncBodyState('paused');
        } else if (mode === 'paused') {
          e.preventDefault();
          engineRef.current?.resume();
          syncBodyState('playing');
        } else if (mode === 'replay') {
          e.preventDefault();
          engineRef.current?.stopReplay();
        }
      } else if (e.code === 'KeyM') {
        engineRef.current?.toggleMute();
      } else if (e.code === 'KeyR' && (mode === 'playing' || mode === 'paused') && !hud.isMultiplayer) {
        setNewRecord(false);
        engineRef.current?.startOfflineRace(false);
        syncBodyState('countdown');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.isMultiplayer, syncBodyState]);

  const handleCustomizationChange = useCallback((next: KartCustomization) => {
    setCustomization(next);
    saveCustomization(next);
    engineRef.current?.setCustomization(next);
    if (roomSnapRef.current) {
      mpRef.current?.updateCustomization(next, driverNameRef.current);
    }
  }, []);

  const handleSelectMap = useCallback((mapId: MapId) => {
    setSelectedMap(mapId);
    saveSelectedMap(mapId);
    engineRef.current?.setMap(mapId, true);
  }, []);

  const handleStartOffline = useCallback((overrideMap?: MapId) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setNewRecord(false);
    setMapModalOpen(false);
    const targetMap = overrideMap ?? selectedMapRef.current;
    if (overrideMap) {
      setSelectedMap(overrideMap);
      saveSelectedMap(overrideMap);
    }
    engineRef.current?.startOfflineRace(false, targetMap);
    syncBodyState('countdown');
  }, [syncBodyState]);

  const handleOpenGarage = useCallback(() => {
    engineRef.current?.setMode('garage');
    syncBodyState('garage');
  }, [syncBodyState]);

  // Capture crisp studio 3D kart thumbnails when entering Garage
  useEffect(() => {
    if (hud.mode !== 'garage') return;
    if (Object.keys(kartThumbnails).length >= 8) return;
    const timer = window.setTimeout(() => {
      const captured = engineRef.current?.captureKartThumbnails();
      if (captured && Object.keys(captured).length > 0) {
        setKartThumbnails(captured);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [hud.mode, kartThumbnails]);

  const handleOpenLobby = useCallback(() => {
    setMpError(null);
    mpRef.current?.connect();
    engineRef.current?.setMode('lobby');
    syncBodyState('lobby');
  }, [syncBodyState]);

  const handleBackToTitle = useCallback(() => {
    engineRef.current?.setMode('title');
    syncBodyState('title');
  }, [syncBodyState]);

  const activeChar = getCharacter(customization.characterId);
  const activeMap = MAPS[selectedMap];

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e151d]">
      {/* Dedicated WebGL Mount Container (never unmounted by React HUD updates) */}
      <div
        ref={mountRef}
        data-testid="game-canvas-container"
        className="fixed inset-0 w-full h-full"
      />

      {/* TITLE SCREEN — Live world camera tour + hero kart showcase */}
      {hud.mode === 'title' && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10">
          {/* Upper-left negative space lockup */}
          <div className="flex items-start justify-between gap-4">
            <div className="pointer-events-auto">
              <TitleEmblem />
              <div className="mt-2 ml-2 text-xs font-display font-semibold tracking-[0.18em] uppercase text-white/95 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                {activeMap.name} · {activeChar.name}
              </div>
            </div>
          </div>

          {/* Left-aligned clean action stack leaving hero 3D kart centered-right */}
          <div className="flex flex-col items-start gap-2.5 pointer-events-auto max-w-[300px]">
            <button
              type="button"
              data-start="true"
              onClick={() => handleStartOffline()}
              className="hud-cut w-full flex items-center justify-between gap-3 bg-amber-500 hover:bg-amber-400 text-[#0b1118] font-display italic font-bold text-xl uppercase tracking-wider px-6 py-3.5 shadow-[0_10px_28px_rgba(245,158,11,0.4)] transition-colors cursor-pointer"
            >
              <span>Race Offline</span>
              <Play className="w-5 h-5 fill-current" />
            </button>
            <button
              type="button"
              data-open-maps="true"
              onClick={() => setMapModalOpen(true)}
              className="hud-cut-sm w-full flex items-center justify-between gap-3 bg-[#0b1118]/90 hover:bg-[#1a2430] text-white border border-white/25 font-display font-bold text-sm uppercase tracking-wider px-5 py-2.5 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 truncate">
                <MapIcon className="w-4 h-4 shrink-0" style={{ color: activeMap.accentHex }} />
                <span className="truncate">{activeMap.name}</span>
              </span>
              <span
                className="text-[10px] px-1.5 py-0.5 text-[#0b1118] font-bold shrink-0"
                style={{ backgroundColor: activeMap.accentHex }}
              >
                TRACK
              </span>
            </button>
            <button
              type="button"
              onClick={handleOpenLobby}
              className="hud-cut-sm w-full flex items-center justify-between gap-3 bg-[#0b1118]/88 hover:bg-[#1a2430] text-white border border-white/25 font-display font-bold text-base uppercase tracking-wider px-6 py-3 transition-colors cursor-pointer"
            >
              <span>Multiplayer</span>
              <Users className="w-4 h-4 text-sky-400" />
            </button>
            <button
              type="button"
              onClick={handleOpenGarage}
              className="hud-cut-sm w-full flex items-center justify-between gap-3 bg-[#0b1118]/88 hover:bg-[#1a2430] text-white border border-white/25 font-display font-bold text-base uppercase tracking-wider px-6 py-3 transition-colors cursor-pointer"
            >
              <span>Garage</span>
              <Wrench className="w-4 h-4 text-amber-400" />
            </button>
            {hud.hasReplay && (
              <button
                type="button"
                onClick={() => engineRef.current?.startReplay('title')}
                className="hud-cut-sm w-full flex items-center justify-between gap-3 bg-[#0b1118]/88 hover:bg-[#1a2430] text-white border border-amber-400/50 font-display font-bold text-base uppercase tracking-wider px-6 py-3 transition-colors cursor-pointer"
              >
                <span>Last Replay</span>
                <Film className="w-4 h-4 text-amber-400" />
              </button>
            )}
          </div>

          {/* Flat borderless bottom control hint */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-display tracking-wider uppercase text-white/90 drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]">
            <span>Auto-Drive · A/D Steer · S Brake · E Ability · Space Item · C Camera · Esc Pause</span>
            {bestTime !== null && (
              <span className="text-amber-300 tabular-nums">Best {formatTime(bestTime)}</span>
            )}
          </div>
        </div>
      )}

      {/* PIT GARAGE — Live 3D Kart Customization */}
      {hud.mode === 'garage' && (
        <GarageOverlay
          customization={customization}
          kartThumbnails={kartThumbnails}
          onChange={handleCustomizationChange}
          onBack={handleBackToTitle}
          onRaceOffline={() => handleStartOffline()}
          onOpenMultiplayer={handleOpenLobby}
        />
      )}

      {/* MULTIPLAYER LOBBY — Real WebSocket Rooms */}
      {hud.mode === 'lobby' && (
        <LobbyOverlay
          connected={mpConnected}
          driverName={driverName}
          onNameChange={(n) => {
            setDriverName(n);
            engineRef.current?.setDriverName(n);
          }}
          snapshot={roomSnap}
          localPlayerId={mpPlayerId}
          error={mpError}
          onCreateRoom={() => mpRef.current?.createRoom(driverName, customization)}
          onJoinRoom={(code) => mpRef.current?.joinRoom(code, driverName, customization)}
          onLeaveRoom={() => mpRef.current?.leaveRoom()}
          onStartRace={() => mpRef.current?.startRace()}
          onBack={handleBackToTitle}
          onOpenGarage={handleOpenGarage}
        />
      )}

      {/* ACTIVE RACE HUD */}
      {(hud.mode === 'playing' || hud.mode === 'countdown') && (
        <RaceHud
          hud={hud}
          characterId={customization.characterId}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onPause={() => {
            engineRef.current?.pause();
            syncBodyState('paused');
          }}
          onRestart={() => handleStartOffline()}
          onTriggerAbility={() => engineRef.current?.triggerPlayerAbility()}
          onTriggerWeapon={() => engineRef.current?.triggerPlayerWeapon()}
        />
      )}

      {/* CINEMATIC REPLAY VIEWER (Need for Speed / Forza Horizon style) */}
      {hud.mode === 'replay' && (
        <ReplayOverlay
          hud={hud}
          onTogglePlay={() => engineRef.current?.setReplayPlaying(!hud.replayPlaying)}
          onSeek={(t) => engineRef.current?.seekReplay(t)}
          onSpeedChange={(sp) => engineRef.current?.setReplaySpeed(sp)}
          onCameraChange={(cam) => engineRef.current?.setReplayCamera(cam)}
          onFocusChange={(idx) => engineRef.current?.setReplayFocus(idx)}
          onExit={() => engineRef.current?.stopReplay()}
        />
      )}

      {/* PAUSE MODAL */}
      {hud.mode === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
          <div className="hud-cut bg-[#0b1118]/96 border border-white/22 p-6 w-full max-w-[340px] shadow-[0_20px_50px_rgba(0,0,0,0.7)]">
            <h2 className="font-display italic font-bold text-3xl uppercase tracking-wider text-white text-center mb-5">
              Paused
            </h2>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.resume();
                  syncBodyState('playing');
                }}
                className="hud-cut-sm w-full flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-[#0b1118] font-display font-bold uppercase tracking-wider py-3 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume
              </button>
              {!hud.isMultiplayer && (
                <button
                  type="button"
                  onClick={() => handleStartOffline()}
                  className="hud-cut-sm w-full flex items-center justify-center gap-2 bg-white/10 hover:bg-white/18 text-white font-display font-bold uppercase tracking-wider py-2.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Restart
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.startReplay('title')}
                className="hud-cut-sm w-full flex items-center justify-center gap-2 bg-white/10 hover:bg-white/18 text-white font-display font-bold uppercase tracking-wider py-2.5 cursor-pointer"
              >
                <Film className="w-4 h-4 text-sky-400" />
                Watch Replay
              </button>
              <button
                type="button"
                onClick={handleOpenGarage}
                className="hud-cut-sm w-full flex items-center justify-center gap-2 bg-white/10 hover:bg-white/18 text-white font-display font-bold uppercase tracking-wider py-2.5 cursor-pointer"
              >
                <Wrench className="w-4 h-4 text-amber-400" />
                Garage
              </button>
              <button
                type="button"
                onClick={() => {
                  if (roomSnap) mpRef.current?.leaveRoom();
                  handleBackToTitle();
                }}
                className="hud-cut-sm w-full bg-white/6 hover:bg-white/14 text-slate-300 font-display font-bold uppercase tracking-wider py-2.5 cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FINISH / PODIUM RESULTS MODAL */}
      {hud.mode === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/62 p-4">
          <div className="hud-cut bg-[#0b1118]/96 border border-amber-400/50 p-6 w-full max-w-[460px] shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
            <div className="flex items-center justify-center gap-2.5 mb-1">
              <Trophy className="w-7 h-7 text-amber-400" />
              <h2 className="font-display italic font-bold text-3xl sm:text-4xl uppercase tracking-wider text-white">
                {hud.rank === 1 ? 'Victory!' : `Finished #${hud.rank}`}
              </h2>
            </div>
            {newRecord && (
              <div className="text-center text-xs font-display font-bold uppercase tracking-widest text-amber-400 mb-3">
                New Course Record
              </div>
            )}

            {/* Key Stats Strip */}
            <div className="grid grid-cols-3 gap-2 my-4">
              <div className="bg-white/6 border border-white/12 p-2.5 text-center">
                <div className="text-[10px] font-display uppercase tracking-wider text-slate-400">Time</div>
                <div className="font-display font-bold text-lg text-white tabular-nums">
                  {formatTime(hud.raceTime)}
                </div>
              </div>
              <div className="bg-white/6 border border-white/12 p-2.5 text-center">
                <div className="text-[10px] font-display uppercase tracking-wider text-slate-400">Top Speed</div>
                <div className="font-display font-bold text-lg text-amber-400 tabular-nums">
                  {hud.topSpeedKmh}
                </div>
              </div>
              <div className="bg-white/6 border border-white/12 p-2.5 text-center">
                <div className="text-[10px] font-display uppercase tracking-wider text-slate-400">Best</div>
                <div className="font-display font-bold text-lg text-sky-300 tabular-nums">
                  {bestTime !== null ? formatTime(bestTime) : '--'}
                </div>
              </div>
            </div>

            {/* Standings Table */}
            <div className="space-y-1.5 mb-5">
              {hud.standings.map((s) => (
                <div
                  key={s.id}
                  className={`flex items-center justify-between px-3 py-2 border text-sm ${
                    s.isPlayer
                      ? 'bg-amber-500/18 border-amber-400/70 text-white'
                      : 'bg-white/4 border-white/10 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-display font-bold tabular-nums w-6 text-amber-400">
                      #{s.rank}
                    </span>
                    <span className="font-semibold truncate">{s.name}</span>
                  </div>
                  <span className="font-display tabular-nums text-xs text-slate-300">
                    {s.finishTime !== null ? formatTime(s.finishTime) : 'Racing…'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-2.5">
              {hud.isMultiplayer ? (
                <button
                  type="button"
                  onClick={() => {
                    mpRef.current?.rematch();
                    engineRef.current?.setMode('lobby');
                    syncBodyState('lobby');
                  }}
                  className="hud-cut-sm flex-1 bg-amber-500 hover:bg-amber-400 text-[#0b1118] font-display font-bold uppercase tracking-wider py-3 cursor-pointer"
                >
                  Return to Lobby
                </button>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  onClick={() => handleStartOffline()}
                  className="hud-cut-sm flex-1 flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-[#0b1118] font-display font-bold uppercase tracking-wider py-3 cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                  Race Again
                </button>
              )}
              {hud.hasReplay && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.startReplay('gameover')}
                  className="hud-cut-sm flex items-center justify-center gap-1.5 bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 font-display font-bold uppercase tracking-wider px-4 py-3 cursor-pointer"
                >
                  <Film className="w-4 h-4" />
                  Replay
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenGarage}
                className="hud-cut-sm bg-white/10 hover:bg-white/18 text-white font-display font-bold uppercase tracking-wider px-5 py-3 cursor-pointer"
              >
                Garage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TRACK SELECTOR MODAL (Offline map selection) */}
      {mapModalOpen && (
        <MapSelectorModal
          selectedMapId={selectedMap}
          onSelect={handleSelectMap}
          onSelectAndRace={(m) => handleStartOffline(m)}
          onClose={() => setMapModalOpen(false)}
        />
      )}
    </div>
  );
}
