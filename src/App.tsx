import { useCallback, useEffect, useRef, useState } from 'react';
import { GarageOverlay } from './components/GarageOverlay';
import { TitleScreen } from './components/page-sections/title/TitleScreen';
import { PauseMenu, ResultsMenu } from './components/page-sections/race/RaceDialogs';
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
  gridIndex: -1,
  heldWeapon: null,
  abilityCooldown: 0,
  abilityMaxCooldown: 18,
  abilityActiveLabel: null,
  topSpeedKmh: 0,
  hitsLanded: 0,
  muted: false,
  voicesEnabled: true,
  bgmEnabled: true,
  comfort: { reducedMotion: false, stableHorizon: true, shake: true },
  focusQuality: 'balanced',
  driverReaction: null,
  voiceCallout: null,
  driftCharge: 0,
  boosting: false,
  cameraStyle: 'chase',
  isMultiplayer: false,
  currentMapId: 'pinecrest',
  standings: [],
  minimapRacers: [],
  bannerText: null,
  bannerTone: 'info',
  combatFeed: [],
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
  replayMissiles: [],
  replayActiveMissileId: null,
};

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
  const [lobbyCourse, setLobbyCourse] = useState<MapId>();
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
    if (mode === 'playing' || mode === 'intro' || mode === 'countdown') {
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
        onEmitGesture: (event) => mp.send({ type: 'race:gesture', event }),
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
      onConnectionChange: (connected) => {
        setMpConnected(connected);
        if (!connected && roomSnapRef.current && ['intro', 'countdown'].includes(hudModeRef.current)) {
          setRoomSnap(null);
          setMpError('Disconnected before the start. Rejoin the lobby to race.');
          engine.setMode('lobby');
        }
      },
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
          syncBodyState('intro');
        } else if (snap.phase === 'lobby' && hudModeRef.current === 'lobby' && snap.mapId && engine.getMapId() !== snap.mapId) {
          engine.setMap(snap.mapId, true);
        } else if (snap.phase === 'lobby' && ['intro', 'countdown', 'gameover'].includes(hudModeRef.current)) {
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
      onGesture: (event) => engine.applyRemoteGesture(event),
      onRemoteState: (st) => engine.applyRemoteState(st),
      onHazardEvent: (ev) => engine.applyRemoteHazardEvent(ev),
      onCratePickup: (idx, _owner, respawnAt) => engine.applyRemoteCratePickup(idx, respawnAt),
      onHit: (targetId, kind, _eventId, ownerId) => engine.applyRemoteHit(targetId, kind, ownerId),
    });

    // Support ?autostart=1&map=cyberpunk|volcano|ice|pinecrest to start the selected race from the grid
    const params = new URLSearchParams(window.location.search);
    const paramMap = params.get('map');
    const bootMap = isValidMapId(paramMap) ? paramMap : selectedMapRef.current;
    if (params.get('autostart') === '1') {
      engine.startOfflineRace(false, bootMap);
      syncBodyState('intro');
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
      if (e.defaultPrevented || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement | null)?.closest('[role=dialog], [contenteditable=true]')) return;
      if ((e.code === 'Enter' || e.code === 'Space') && (e.target as HTMLElement | null)?.closest('button, a, summary')) return;
      if (e.repeat) return;
      const mode = hudModeRef.current;

      if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        setNewRecord(false);
        engineRef.current?.startOfflineRace(false);
        syncBodyState('intro');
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
        syncBodyState('intro');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.isMultiplayer, syncBodyState]);

  // Move focus to the current menu heading without touching in-race keyboard input.
  useEffect(() => {
    const heading = document.querySelector<HTMLElement>('main h1');
    if (heading && ['title', 'garage', 'lobby'].includes(hud.mode)) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [hud.mode]);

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
    syncBodyState('intro');
  }, [syncBodyState]);

  const handleOpenGarage = useCallback(() => {
    engineRef.current?.setMode('garage');
    syncBodyState('garage');
  }, [syncBodyState]);

  // Capture crisp studio 3D kart thumbnails when entering Garage
  useEffect(() => {
    if (hud.mode !== 'garage') return;
    if (Object.keys(kartThumbnails).length >= 8) return;
    const engine = engineRef.current;
    if (!engine) return;
    let cancelled = false;
    engine.modelsReady.then(() => {
      if (cancelled) return;
      const captured = engine.captureKartThumbnails();
      if (captured && Object.keys(captured).length > 0) {
        setKartThumbnails(captured);
      }
    });
    return () => { cancelled = true; };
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

  const featured = hud.standings[hud.gridIndex];
  const activeChar = getCharacter(customization.characterId);
  const activeMap = MAPS[selectedMap];

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-[#10171d]">
      {/* Dedicated WebGL Mount Container (never unmounted by React HUD updates) */}
      <div
        ref={mountRef}
        data-testid="game-canvas-container"
        className="fixed inset-0 w-full h-full"
      />

      {hud.mode === 'title' && <TitleScreen map={activeMap} driver={activeChar} bestTime={bestTime}
        hasReplay={hud.hasReplay} onRace={() => handleStartOffline()} onMaps={() => setMapModalOpen(true)}
        onGarage={handleOpenGarage} onLobby={handleOpenLobby} onReplay={() => engineRef.current?.startReplay('title')} />}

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
          course={roomSnap ? roomSnap.mapId : lobbyCourse}
          onCourseChange={map => {
            if (roomSnap) mpRef.current?.setRoomCourse(map);
            else setLobbyCourse(map);
            if (map) engineRef.current?.setMap(map, true);
          }}
          connected={mpConnected}
          driverName={driverName}
          onNameChange={(n) => {
            setDriverName(n);
            engineRef.current?.setDriverName(n);
          }}
          snapshot={roomSnap}
          localPlayerId={mpPlayerId}
          error={mpError}
          onCreateRoom={() => mpRef.current?.createRoom(driverName, customization, lobbyCourse)}
          onJoinRoom={(code) => mpRef.current?.joinRoom(code, driverName, customization)}
          onLeaveRoom={() => mpRef.current?.leaveRoom()}
          onStartRace={() => mpRef.current?.startRace()}
          onBack={handleBackToTitle}
          onOpenGarage={handleOpenGarage}
        />
      )}

      {hud.mode === 'intro' && (
        <div className="grid-intro" role="status">
          {featured && <div className="grid-intro-name" style={{ borderColor: getCharacter(featured.characterId).accentColor }}>
            <span>GRID {String(hud.gridIndex + 1).padStart(2, '0')} {featured.isPlayer && ' / YOU'}</span>
            <strong>{featured.name}</strong>
          </div>}
        </div>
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
          onToggleMute={() => engineRef.current?.toggleMute()}
          onSeek={(t) => engineRef.current?.seekReplay(t)}
          onSpeedChange={(sp) => engineRef.current?.setReplaySpeed(sp)}
          onCameraChange={(cam) => engineRef.current?.setReplayCamera(cam)}
          onFocusChange={(idx) => engineRef.current?.setReplayFocus(idx)}
          onSelectMissile={(eventId) => engineRef.current?.focusReplayMissile(eventId)}
          onExit={() => engineRef.current?.stopReplay()}
        />
      )}

      {hud.mode === 'paused' && <PauseMenu hud={hud}
        onResume={() => { engineRef.current?.resume(); syncBodyState('playing'); }}
        onRestart={() => handleStartOffline()} onReplay={() => engineRef.current?.startReplay('title')}
        onGarage={handleOpenGarage} onTitle={() => { if (roomSnap) mpRef.current?.leaveRoom(); handleBackToTitle(); }}
        onComfort={(setting, value) => engineRef.current?.setComfort(setting, value)}
        onFocusQuality={(tier) => engineRef.current?.setFocusQuality(tier)}
        onToggleVoices={(value) => engineRef.current?.setVoicesEnabled(value)}
        onToggleBgm={(value) => engineRef.current?.setBgmEnabled(value)} />}

      {hud.mode === 'gameover' && <ResultsMenu hud={hud} bestTime={bestTime} newRecord={newRecord}
        onRaceAgain={() => handleStartOffline()} onReplay={() => engineRef.current?.startReplay('gameover')}
        onGarage={handleOpenGarage} onTitle={() => { if (roomSnap) mpRef.current?.leaveRoom(); handleBackToTitle(); }}
        onLobby={() => { mpRef.current?.rematch(); engineRef.current?.setMode('lobby'); syncBodyState('lobby'); }} />}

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
