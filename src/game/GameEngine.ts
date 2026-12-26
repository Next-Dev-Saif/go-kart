import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CHARACTERS,
  PAINTS,
  WEAPONS,
  getCharacter,
  getWeapon,
  type KartCustomization,
  type WeaponId,
} from './catalog';
import { GameAudio } from './audio';
import { buildKartRig, type KartRig } from './kartModel';
import {
  activateCharacterAbility,
  applyHitToRacer,
  applyRocketFlip,
  computeRanks,
  createRacerEntity,
  getProgressPercent,
  pickRocketTarget,
  resolveKartCollisions,
  stepRacerPhysics,
  type ControlInput,
  type RacerEntity,
} from './physics';
import type { PlayerLobbyInfo, RacerSyncState, WorldHazardEvent } from './protocol';
import {
  REPLAY_CAMERAS,
  ReplayRecorder,
  loadReplayFromStorage,
  resolveCinematicSubCamera,
  sampleReplayFrame,
  saveReplayToStorage,
  type ReplayCameraMode,
  type ReplayData,
} from './replay';
import {
  getActiveObstacleLat,
  getObstacleEruptionIntensity,
  loadSelectedMap,
  saveSelectedMap,
  type MapId,
} from './maps';
import { createProceduralTextures, type ProceduralTexturePack } from './textures';
import { BOOST_PADS, START_S, WALL_HALF_WIDTH, WEAPON_CRATES, roadToWorld, sampleTrack } from './trackMath';
import { buildWorldByMapId } from './themedWorlds';
import type { WorldHandles } from './worldBuilder';

export type EngineMode = 'title' | 'garage' | 'lobby' | 'countdown' | 'playing' | 'paused' | 'gameover' | 'replay';
export type CameraStyle = 'chase' | 'far' | 'hood';

export interface HudSnapshot {
  mode: EngineMode;
  speedKmh: number;
  rank: number;
  totalRacers: number;
  progressPct: number;
  raceTime: number;
  countdown: number;
  heldWeapon: WeaponId | null;
  abilityCooldown: number;
  abilityMaxCooldown: number;
  abilityActiveLabel: string | null;
  topSpeedKmh: number;
  hitsLanded: number;
  muted: boolean;
  cameraStyle: CameraStyle;
  isMultiplayer: boolean;
  currentMapId: MapId;
  standings: Array<{
    id: string;
    name: string;
    characterId: string;
    rank: number;
    finishTime: number | null;
    isPlayer: boolean;
    hitsLanded: number;
  }>;
  minimapRacers: Array<{ id: string; x: number; z: number; isPlayer: boolean; color: string }>;
  bannerText: string | null;
  bannerTone: 'info' | 'boost' | 'hit' | 'warn';
  pickupReveal: { weaponId: WeaponId; remaining: number } | null;
  hasReplay: boolean;
  replayTime: number;
  replayDuration: number;
  replayPlaying: boolean;
  replaySpeed: number;
  replayCamera: ReplayCameraMode;
  replayActiveCamera: ReplayCameraMode;
  replayFocusIndex: number;
  replayRacers: Array<{ name: string; isPlayer: boolean }>;
}

interface ActiveRocket {
  eventId: string;
  ownerId: string;
  targetId: string | null;
  s: number;
  lat: number;
  speed: number;
  ttl: number;
  flippedIds: Set<string>;
  mesh: THREE.Group;
}

interface ActiveOil {
  eventId: string;
  ownerId: string;
  kind: 'oil' | 'ice' | 'mine';
  s: number;
  lat: number;
  ttl: number;
  mesh: THREE.Object3D;
  pulseCore?: THREE.Mesh;
  pulseRing?: THREE.Mesh;
  age: number;
}

interface VfxSprite {
  sprite: THREE.Sprite;
  active: boolean;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  rotSpeed: number;
  baseOpacity: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
  maxScale: number;
}

function disposeObject3D(root: THREE.Object3D): void {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.geometry && !seenGeo.has(m.geometry)) {
      seenGeo.add(m.geometry);
      m.geometry.dispose();
    }
    const mat = m.material;
    if (Array.isArray(mat)) {
      mat.forEach((entry) => {
        if (!seenMat.has(entry)) {
          seenMat.add(entry);
          entry.dispose();
        }
      });
    } else if (mat && !seenMat.has(mat)) {
      seenMat.add(mat);
      mat.dispose();
    }
  });
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onEmitState?: (state: RacerSyncState) => void;
  onEmitEvent?: (event: WorldHazardEvent) => void;
  onEmitPickup?: (crateIndex: number) => void;
  onEmitHit?: (targetId: string, kind: 'rocket' | 'oil' | 'shock' | 'emp' | 'ice' | 'mine' | 'sonic', eventId: string) => void;
  onEmitFinish?: (finishTime: number) => void;
}

// Module-scope reusable scratch objects (zero GC inside animation loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _dummy = new THREE.Object3D();

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private textures: ProceduralTexturePack;
  private world: WorldHandles;
  private currentMapId: MapId = loadSelectedMap();
  private obstacleCooldowns = new Map<string, number>();
  private audio = new GameAudio();

  private isSoftwareGl: boolean;
  private frameId = 0;
  private lastTimestamp = 0;
  private destroyed = false;

  private mode: EngineMode = 'title';
  private cameraStyle: CameraStyle = 'chase';
  private customization: KartCustomization;
  private playerId = 'local-player';
  private playerName = 'Player';
  private isMultiplayer = false;
  private remoteStateMap = new Map<string, RacerSyncState>();

  private racers: RacerEntity[] = [];
  private rigs = new Map<string, KartRig>();
  private showcaseRig: KartRig | null = null;

  private rockets: ActiveRocket[] = [];
  private oils: ActiveOil[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private blastSprites: VfxSprite[] = [];
  private smokeSprites: VfxSprite[] = [];
  private blastCursor = 0;
  private smokeCursor = 0;
  private kartThumbCache = new Map<string, string>();
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleGeo: THREE.BufferGeometry;
  private particleMat: THREE.MeshBasicMaterial;
  private particleCursor = 0;

  // Input state
  private keys = new Set<string>();
  private garageDragYaw = Math.PI - 0.56;
  private garageDragging = false;
  private garageLastX = 0;

  // Timing & juice
  private raceTime = 0;
  private countdownTimer = 0;
  private lastCountdownInt = 4;
  private titleTime = 0;
  private hudEmitAccum = 0;
  private netEmitAccum = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private bannerText: string | null = null;
  private bannerTone: 'info' | 'boost' | 'hit' | 'warn' = 'info';
  private bannerTimer = 0;
  private pickupRevealWeapon: WeaponId | null = null;
  private pickupRevealTimer = 0;

  // Camera smoothing & true 3D TPP spring dynamics
  private camPos = new THREE.Vector3(0, 152, 22);
  private camLook = new THREE.Vector3(0, 146, -18);
  private camUp = new THREE.Vector3(0, 1, 0);
  private camYawLag = 0;
  private camLatLag = 0;
  private camBankAngle = 0;
  private camBoomLag = 0;
  private camInitialized = false;

  // Replay recording & cinematic playback state
  private replayRecorder = new ReplayRecorder();
  private lastReplay: ReplayData | null = loadReplayFromStorage();
  private replayTime = 0;
  private replayPlaying = true;
  private replaySpeed = 1;
  private replayCamera: ReplayCameraMode = 'cinematic';
  private replayLastSubCam: Exclude<ReplayCameraMode, 'cinematic'> = 'orbit';
  private replayFocusIndex = 0;
  private replayPrevEventCursor = 0;
  private replayTracksideS = 80;
  private replayTracksideSide = 1;
  private replayReturnMode: 'title' | 'gameover' = 'title';
  private driftSmokeAccum = 0;

  private resizeObserver: ResizeObserver;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: () => void;

  constructor(
    container: HTMLElement,
    initialCustomization: KartCustomization,
    callbacks: EngineCallbacks,
    initialMapId?: MapId,
  ) {
    this.container = container;
    this.customization = initialCustomization;
    this.callbacks = callbacks;
    if (initialMapId) {
      this.currentMapId = initialMapId;
    }

    // Software WebGL probe (renderer string only, never user agent)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#6b97bf');
    this.scene.fog = new THREE.FogExp2('#dccdb8', 0.00042);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 14000);

    // Studio RoomEnvironment reflection map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.68;
    pmrem.dispose();

    // Warm golden-hour key light + balanced alpine sky/ground HemisphereLight fill + subtle rim
    this.hemiLight = new THREE.HemisphereLight(0xaad2f5, 0x3b482e, 0.62);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffeed0, 1.95);
    this.dirLight.position.set(120, 210, -80);
    this.dirLight.castShadow = !this.isSoftwareGl;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    const d = 46;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.camera.near = 10;
    this.dirLight.shadow.camera.far = 380;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.025;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9ecbff, 0.6);
    this.rimLight.position.set(-80, 120, 120);
    this.scene.add(this.rimLight);

    // Build textures & initial themed track world
    this.textures = createProceduralTextures(this.renderer);
    this.world = buildWorldByMapId(this.currentMapId, this.textures);
    this.scene.add(this.world.root);
    this.applyWorldLighting();

    // Pre-allocated zero-GC particle pool (InstancedMesh)
    const maxParticles = 220;
    this.particleGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(this.particleGeo, this.particleMat, maxParticles);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        gravity: 18,
        color: new THREE.Color(0xffffff),
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Pre-allocated textured billboard VFX pools (fiery explosions + volumetric billowing smoke)
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.explosionBlastMap,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 14;
      this.scene.add(sprite);
      this.blastSprites.push({
        sprite,
        active: false,
        age: 0,
        duration: 0.5,
        startScale: 1,
        endScale: 5,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        rotSpeed: 0,
        baseOpacity: 1,
      });
    }
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.smokePuffMap,
        color: 0xdbe2ea,
        transparent: true,
        opacity: 0,
        blending: THREE.NormalBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 12;
      this.scene.add(sprite);
      this.smokeSprites.push({
        sprite,
        active: false,
        age: 0,
        duration: 0.9,
        startScale: 0.8,
        endScale: 3.4,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        rotSpeed: 0,
        baseOpacity: 0.72,
      });
    }

    // Create showcase hero kart right at the starting arch
    this.rebuildShowcaseKart();
    this.updateShowcasePlacement();

    // Context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // Resize observer
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.handleResize();

    // Input listeners
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.keys.delete(e.code);
    this.onBlurBound = () => this.keys.clear();
    this.onPointerDownBound = (e) => {
      if (this.mode === 'garage') {
        this.garageDragging = true;
        this.garageLastX = e.clientX;
      }
    };
    this.onPointerMoveBound = (e) => {
      if (this.mode === 'garage' && this.garageDragging) {
        const dx = e.clientX - this.garageLastX;
        this.garageLastX = e.clientX;
        this.garageDragYaw += dx * 0.009;
      }
    };
    this.onPointerUpBound = () => {
      this.garageDragging = false;
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
    this.emitHud();
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    this.audio.unlock();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    const wasDown = this.keys.has(e.code);
    this.keys.add(e.code);

    if (!wasDown && this.mode === 'playing') {
      if (e.code === 'Space' || e.code === 'KeyF') {
        this.triggerPlayerWeapon();
      } else if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.triggerPlayerAbility();
      } else if (e.code === 'KeyC') {
        this.cycleCamera();
      }
    } else if (!wasDown && this.mode === 'replay') {
      if (e.code === 'Space') {
        this.setReplayPlaying(!this.replayPlaying);
      } else if (e.code === 'ArrowLeft') {
        this.seekReplay(this.replayTime - 3);
      } else if (e.code === 'ArrowRight') {
        this.seekReplay(this.replayTime + 3);
      } else if (e.code === 'KeyC') {
        const idx = REPLAY_CAMERAS.findIndex((c) => c.id === this.replayCamera);
        this.setReplayCamera(REPLAY_CAMERAS[(idx + 1) % REPLAY_CAMERAS.length].id);
      } else if (e.code.startsWith('Digit')) {
        const num = Number(e.code.replace('Digit', ''));
        if (num >= 1 && num <= REPLAY_CAMERAS.length) {
          this.setReplayCamera(REPLAY_CAMERAS[num - 1].id);
        }
      }
    }
  }

  public setCustomization(custom: KartCustomization): void {
    this.customization = custom;
    this.audio.unlock();
    this.audio.playUiTick();
    this.rebuildShowcaseKart();
    this.updateShowcasePlacement();
    const player = this.racers.find((r) => r.isPlayer);
    if (player) {
      player.customization = custom;
    }
  }

  public setDriverName(name: string): void {
    this.playerName = name.trim() || 'Player';
  }

  public setMode(newMode: EngineMode): void {
    this.mode = newMode;
    this.keys.clear();
    if (newMode === 'title' || newMode === 'garage' || newMode === 'lobby') {
      this.clearRaceActors();
      this.rebuildShowcaseKart();
      this.updateShowcasePlacement();
      this.audio.updateEngine(0, false, false);
      this.camInitialized = false;
      this.camUp.set(0, 1, 0);
      this.camera.up.set(0, 1, 0);
      this.camBankAngle = 0;
      this.camYawLag = 0;
      this.camLatLag = 0;
    }
    this.emitHud();
  }

  public hasReplay(): boolean {
    return this.lastReplay !== null || this.replayRecorder.hasFrames();
  }

  public startReplay(returnMode: 'title' | 'gameover' = 'title'): boolean {
    if (this.replayRecorder.hasFrames() && (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'gameover')) {
      const saved = this.replayRecorder.finalize(this.raceTime);
      if (saved) {
        this.lastReplay = saved;
        saveReplayToStorage(saved);
      }
    }
    const data = this.lastReplay;
    if (!data || data.frames.length < 2) return false;

    this.replayReturnMode = returnMode;
    if (data.mapId && data.mapId !== this.currentMapId) {
      this.setMap(data.mapId, false);
    }
    this.clearRaceActors();
    this.hideShowcaseKart();
    this.resetWorldObjects();
    this.audio.updateEngine(0, false, false);

    // Spawn the exact same karts, characters, paints, spoilers & wheels from the match
    this.racers = data.racersMeta.map((m) =>
      createRacerEntity({
        id: m.id,
        name: m.name,
        isPlayer: m.isPlayer,
        isAI: !m.isPlayer,
        customization: m.customization,
        slotIndex: m.slotIndex,
      }),
    );
    this.spawnRigsForRacers();

    this.replayTime = 0;
    this.replayPlaying = true;
    this.replaySpeed = 1;
    this.replayCamera = 'cinematic';
    this.replayLastSubCam = 'orbit';
    this.replayFocusIndex = Math.max(0, data.racersMeta.findIndex((m) => m.isPlayer));
    this.replayPrevEventCursor = 0;
    this.replayTracksideS = (data.frames[0]?.racers[this.replayFocusIndex]?.s ?? START_S) + 65;
    this.replayTracksideSide = 1;
    this.camInitialized = false;
    this.mode = 'replay';

    this.applyReplayPose(0);
    this.syncRacerTransforms(0.016);
    this.emitHud();
    return true;
  }

  public stopReplay(): void {
    if (this.mode !== 'replay') return;
    this.camInitialized = false;
    this.camUp.set(0, 1, 0);
    this.camera.up.set(0, 1, 0);
    this.camBankAngle = 0;
    this.setMode(this.replayReturnMode === 'gameover' ? 'title' : this.replayReturnMode);
  }

  public setReplayPlaying(playing: boolean): void {
    this.replayPlaying = playing;
    this.emitHud();
  }

  public setReplaySpeed(speed: number): void {
    this.replaySpeed = Math.max(0.25, Math.min(2, speed));
    this.emitHud();
  }

  public setReplayCamera(cam: ReplayCameraMode): void {
    this.replayCamera = cam;
    this.camInitialized = false;
    const focus = this.racers[this.replayFocusIndex] ?? this.racers[0];
    if (focus) {
      this.replayTracksideS = focus.s + 66;
      this.replayTracksideSide = -this.replayTracksideSide;
    }
    this.emitHud();
  }

  public setReplayFocus(index: number): void {
    if (!this.racers.length) return;
    this.replayFocusIndex = ((index % this.racers.length) + this.racers.length) % this.racers.length;
    this.camInitialized = false;
    const focus = this.racers[this.replayFocusIndex];
    if (focus) {
      this.replayTracksideS = focus.s + 66;
    }
    this.emitHud();
  }

  public seekReplay(targetSec: number): void {
    const data = this.lastReplay;
    if (!data) return;
    this.replayTime = Math.max(0, Math.min(data.duration, targetSec));
    this.replayPrevEventCursor = data.events.findIndex((ev) => ev.t > this.replayTime);
    if (this.replayPrevEventCursor < 0) this.replayPrevEventCursor = data.events.length;
    const focus = this.racers[this.replayFocusIndex] ?? this.racers[0];
    if (focus) {
      this.applyReplayPose(this.replayTime);
      this.replayTracksideS = focus.s + 66;
    }
    this.camInitialized = false;
    this.emitHud();
  }

  private applyReplayPose(t: number): void {
    const data = this.lastReplay;
    if (!data) return;
    const pose = sampleReplayFrame(data, t);
    pose.forEach((f, idx) => {
      const r = this.racers[idx];
      if (!r) return;
      r.s = f.s;
      r.lat = f.lat;
      r.speed = f.speed;
      r.steer = f.steer;
      r.headingOffset = f.headingOffset;
      r.bodyRoll = f.bodyRoll;
      r.bodyPitch = f.bodyPitch;
      r.driftIntensity = f.driftIntensity;
      r.spinTimer = f.spinTimer;
      r.flipTimer = f.flipTimer;
      r.flipDuration = f.flipDuration;
      r.boostTimer = f.boostTimer;
      r.overdriveTimer = f.overdriveTimer;
      r.shieldTimer = f.shieldTimer;
      r.phaseTimer = f.phaseTimer;
      r.empFlashTimer = f.empFlashTimer;
      r.heldWeapon = f.heldWeapon;
      r.distanceTraveled = f.distanceTraveled;
      r.rank = f.rank;
    });
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const m = this.audio.toggleMute();
    this.emitHud();
    return m;
  }

  public cycleCamera(): void {
    const order: CameraStyle[] = ['chase', 'far', 'hood'];
    const idx = order.indexOf(this.cameraStyle);
    this.cameraStyle = order[(idx + 1) % order.length];
    this.emitHud();
  }

  public pause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.keys.clear();
      this.audio.updateEngine(0, false, false);
      this.emitHud();
    }
  }

  public resume(): void {
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.keys.clear();
      this.lastTimestamp = performance.now();
      this.emitHud();
    }
  }

  public getMapId(): MapId {
    return this.currentMapId;
  }

  public setMap(mapId: MapId, persistSelection = true): void {
    if (persistSelection) {
      saveSelectedMap(mapId);
    }
    if (this.currentMapId === mapId) {
      this.emitHud();
      return;
    }
    this.currentMapId = mapId;
    this.scene.remove(this.world.root);
    this.world.dispose();
    this.world = buildWorldByMapId(mapId, this.textures);
    this.scene.add(this.world.root);
    this.applyWorldLighting();
    this.obstacleCooldowns.clear();
    if (this.mode === 'title' || this.mode === 'garage' || this.mode === 'lobby') {
      this.rebuildShowcaseKart();
      this.updateShowcasePlacement();
    }
    this.emitHud();
  }

  private applyWorldLighting(): void {
    const l = this.world.lighting;
    if (!l) return;
    this.scene.background = new THREE.Color(l.skyBackground);
    this.scene.fog = new THREE.FogExp2(l.fogColor, l.fogDensity);
    this.hemiLight.color.setHex(l.hemiSky);
    this.hemiLight.groundColor.setHex(l.hemiGround);
    this.hemiLight.intensity = l.hemiIntensity;
    this.dirLight.color.setHex(l.dirColor);
    this.dirLight.intensity = l.dirIntensity;
    this.rimLight.color.setHex(l.rimColor);
    this.rimLight.intensity = l.rimIntensity;
    this.scene.environmentIntensity = l.envIntensity;
    this.renderer.toneMappingExposure = l.exposure;
  }

  public startOfflineRace(skipCountdown = false, mapId?: MapId): void {
    this.audio.unlock();
    if (mapId && mapId !== this.currentMapId) {
      this.setMap(mapId, true);
    }
    this.isMultiplayer = false;
    this.playerId = 'local-player';
    this.clearRaceActors();
    this.hideShowcaseKart();
    this.resetWorldObjects();
    this.obstacleCooldowns.clear();

    const player = createRacerEntity({
      id: this.playerId,
      name: this.playerName,
      isPlayer: true,
      isAI: false,
      customization: this.customization,
      slotIndex: 0,
    });
    this.racers = [player];

    // Add 3 varied AI opponents using distinct characters & paint finishes
    const others = CHARACTERS.filter((c) => c.id !== this.customization.characterId);
    const wheels: KartCustomization['wheelStyle'][] = ['aero', 'offroad', 'goldwire'];
    const spoilers: KartCustomization['spoilerStyle'][] = ['twin', 'rollbar', 'ducktail'];
    const exhausts: KartCustomization['exhaustStyle'][] = ['quad', 'sidepipe', 'turbine'];
    others.slice(0, 3).forEach((ch, idx) => {
      const paint = PAINTS.find((p) => p.id === ch.defaultPaint) ?? PAINTS[(idx + 1) % PAINTS.length];
      this.racers.push(
        createRacerEntity({
          id: `ai-${ch.id}`,
          name: ch.name,
          isPlayer: false,
          isAI: true,
          customization: {
            characterId: ch.id,
            paintId: paint.id,
            wheelStyle: wheels[idx % wheels.length],
            spoilerStyle: spoilers[idx % spoilers.length],
            exhaustStyle: exhausts[idx % exhausts.length],
            trimStyle: idx % 2 === 0 ? 'stripe' : 'chevron',
          },
          slotIndex: idx + 1,
          aiSkill: 0.88 + idx * 0.045,
        }),
      );
    });

    this.spawnRigsForRacers();
    this.raceTime = 0;
    this.remoteStateMap.clear();
    this.keys.clear();
    this.camInitialized = false;
    this.camYawLag = 0;
    this.camLatLag = 0;
    this.camBankAngle = 0;
    this.camBoomLag = 0;
    this.replayRecorder.start(this.racers, this.currentMapId);

    if (skipCountdown) {
      this.mode = 'playing';
      this.countdownTimer = 0;
      this.showBanner('GO!', 'boost', 1.1);
    } else {
      this.mode = 'countdown';
      this.countdownTimer = 3.0;
      this.lastCountdownInt = 4;
    }
    this.syncRacerTransforms(0.016);
    this.emitHud();
  }

  public startMultiplayerRace(localPlayerId: string, lobbyPlayers: PlayerLobbyInfo[], mapId?: MapId): void {
    this.audio.unlock();
    if (mapId && mapId !== this.currentMapId) {
      this.setMap(mapId, false);
    }
    this.isMultiplayer = true;
    this.playerId = localPlayerId;
    this.clearRaceActors();
    this.hideShowcaseKart();
    this.resetWorldObjects();
    this.obstacleCooldowns.clear();
    this.remoteStateMap.clear();

    this.racers = lobbyPlayers.map((lp) =>
      createRacerEntity({
        id: lp.id,
        name: lp.name,
        isPlayer: lp.id === localPlayerId,
        isAI: false,
        customization: lp.id === localPlayerId ? this.customization : lp.customization,
        slotIndex: lp.slotIndex,
      }),
    );

    this.spawnRigsForRacers();
    this.raceTime = 0;
    this.keys.clear();
    this.camInitialized = false;
    this.camYawLag = 0;
    this.camLatLag = 0;
    this.camBankAngle = 0;
    this.camBoomLag = 0;
    this.replayRecorder.start(this.racers, this.currentMapId);
    this.mode = 'countdown';
    this.countdownTimer = 3.0;
    this.lastCountdownInt = 4;
    this.syncRacerTransforms(0.016);
    this.emitHud();
  }

  public setMultiplayerCountdown(seconds: number): void {
    if (this.mode === 'countdown') {
      this.countdownTimer = seconds;
      if (seconds !== this.lastCountdownInt && seconds > 0) {
        this.lastCountdownInt = seconds;
        this.audio.playCountdown(false);
      }
      this.emitHud();
    }
  }

  public triggerMultiplayerGo(): void {
    if (this.mode === 'countdown') {
      this.countdownTimer = 0;
      this.mode = 'playing';
      this.audio.playCountdown(true);
      this.showBanner('GO!', 'boost', 1.2);
      this.emitHud();
    }
  }

  public applyRemoteState(state: RacerSyncState): void {
    this.remoteStateMap.set(state.id, state);
    const racer = this.racers.find((r) => r.id === state.id && !r.isPlayer);
    if (racer) {
      racer.finished = state.finished;
      if (state.finishTime !== null) racer.finishTime = state.finishTime;
    }
  }

  public applyRemoteHazardEvent(event: WorldHazardEvent): void {
    if (event.ownerId === this.playerId) return;
    if (event.kind === 'oil') {
      this.spawnOilSlick(event.eventId, event.ownerId, event.s, event.lat);
    } else if (event.kind === 'ice') {
      this.spawnIcePatch(event.eventId, event.ownerId, event.s, event.lat);
    } else if (event.kind === 'mine') {
      this.spawnPlasmaMine(event.eventId, event.ownerId, event.s, event.lat);
    } else if (event.kind === 'rocket') {
      this.spawnRocket(event.eventId, event.ownerId, event.s, event.lat, event.targetId ?? null);
    } else if (event.kind === 'shock' || event.kind === 'sonic') {
      const owner = this.racers.find((r) => r.id === event.ownerId);
      if (owner) {
        owner.empFlashTimer = 0.72;
        this.spawnBurst(roadToWorld(owner.s, owner.lat, 1.0), event.kind === 'sonic' ? 0xa3e635 : 0x38bdf8, 16);
      }
    } else if (event.kind === 'ability') {
      const owner = this.racers.find((r) => r.id === event.ownerId);
      if (owner && event.abilityId) {
        const def = getCharacter(owner.customization.characterId);
        if (event.abilityId === 'overdrive') owner.overdriveTimer = def.abilityDuration;
        if (event.abilityId === 'aegis') owner.shieldTimer = def.abilityDuration;
        if (event.abilityId === 'emp') owner.empFlashTimer = def.abilityDuration;
        if (event.abilityId === 'phase') owner.phaseTimer = def.abilityDuration;
        if (event.abilityId === 'magnet') owner.magnetTimer = def.abilityDuration;
        if (event.abilityId === 'afterburn') owner.afterburnTimer = def.abilityDuration;
        if (event.abilityId === 'stabilize') owner.stabilizeTimer = def.abilityDuration;
        if (event.abilityId === 'mirage') owner.mirageTimer = def.abilityDuration;
      }
    }
  }

  public applyRemoteCratePickup(crateIndex: number, respawnAtMs: number): void {
    const crate = this.world.crates.find((c) => c.index === crateIndex);
    if (crate) {
      crate.respawnAt = this.raceTime + Math.max(2, (respawnAtMs - Date.now()) / 1000);
      crate.group.visible = false;
      crate.beacon.visible = false;
    }
  }

  public applyRemoteHit(targetId: string, kind: 'rocket' | 'oil' | 'shock' | 'emp' | 'ice' | 'mine' | 'sonic'): void {
    const target = this.racers.find((r) => r.id === targetId);
    if (!target) return;
    const outcome =
      kind === 'rocket'
        ? applyRocketFlip(target, true)
        : applyHitToRacer(target, kind === 'mine' ? 0.85 : kind === 'ice' ? 0.72 : 0.65);
    if (outcome === 'hit') {
      const hex =
        kind === 'emp'
          ? 0xfacc15
          : kind === 'ice'
            ? 0x67e8f9
            : kind === 'sonic'
              ? 0xa3e635
              : kind === 'mine'
                ? 0xfb7185
                : 0xef4444;
      this.spawnBurst(roadToWorld(target.s, target.lat, 1.0), hex, 22);
      this.spawnShockwave(roadToWorld(target.s, target.lat, 0.45), hex, kind === 'rocket' || kind === 'mine' ? 7.5 : 5.5, 0.48);
      if (kind === 'rocket' || kind === 'mine') {
        const hitPos = roadToWorld(target.s, target.lat, 1.1);
        this.spawnBlast(hitPos, kind === 'rocket' ? 5.8 : 4.8, 0.56, kind === 'mine' ? 0xff7b9c : 0xffb347);
        this.spawnSmokePuff(hitPos, 2.2, 4, 0x475569);
      }
      if (target.isPlayer) {
        this.trauma = Math.min(1, this.trauma + 0.58);
        this.hitstopTimer = 0.04;
        this.audio.playImpact(kind);
        const label =
          kind === 'rocket'
            ? 'HIT BY ROCKET!'
            : kind === 'oil'
              ? 'OIL SPIN!'
              : kind === 'ice'
                ? 'FROZEN!'
                : kind === 'mine'
                  ? 'MINE BLAST!'
                  : kind === 'sonic'
                    ? 'SONIC HIT!'
                    : 'SHOCKED!';
        this.showBanner(label, 'hit', 1.2);
      }
    }
  }

  public triggerPlayerWeapon(): void {
    const player = this.racers.find((r) => r.isPlayer);
    if (!player || !player.heldWeapon || player.finished || this.mode !== 'playing') return;
    const weapon = player.heldWeapon;
    player.heldWeapon = null;
    this.fireWeapon(player, weapon);
    this.emitHud();
  }

  public triggerPlayerAbility(): void {
    const player = this.racers.find((r) => r.isPlayer);
    if (!player || player.finished || this.mode !== 'playing') return;
    const fired = activateCharacterAbility(player);
    if (!fired) return;
    const def = getCharacter(player.customization.characterId);
    this.audio.playAbility(fired);
    this.trauma = Math.min(1, this.trauma + 0.32);
    this.showBanner(`${def.abilityName.toUpperCase()}!`, 'boost', 1.4);
    const abHex = new THREE.Color(def.accentColor).getHex();
    const abPos = roadToWorld(player.s - 1.2, player.lat, 0.45);
    this.spawnBurst(abPos, abHex, 16);
    this.spawnShockwave(abPos, abHex, fired === 'emp' ? 11 : 5.8, 0.52);
    this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'ability', s: player.s, lat: player.lat, color: abHex });

    const eventId = `ab-${player.id}-${Math.floor(this.raceTime * 1000)}`;
    if (fired === 'emp') {
      this.triggerAreaPulse(player, 11, 'emp', eventId, 0.55);
    } else if (fired === 'mirage') {
      this.spawnIcePatch(eventId, player.id, player.s - 3.8, player.lat);
      this.spawnShockwave(roadToWorld(player.s - 3.8, player.lat, 0.35), 0x67e8f9, 5.2, 0.44);
      if (this.isMultiplayer) {
        this.callbacks.onEmitEvent?.({ eventId, kind: 'ice', ownerId: player.id, s: player.s - 3.8, lat: player.lat });
      }
    } else if (fired === 'afterburn') {
      this.spawnOilSlick(`${eventId}-a`, player.id, player.s - 4.0, player.lat);
      const abTail = roadToWorld(player.s - 2.0, player.lat, 0.55);
      this.spawnBurst(abTail, 0xf97316, 20);
      this.spawnBlast(abTail, 2.9, 0.42, 0xff9b38);
      this.spawnSmokePuff(abTail, 1.5, 3, 0x64748b);
    } else if (fired === 'magnet') {
      this.spawnBurst(roadToWorld(player.s, player.lat, 0.9), 0xc084fc, 20);
      for (const other of this.racers) {
        if (other.id === player.id) continue;
        const ds = other.s - player.s;
        if (ds > 2 && ds < 42 && !other.shieldTimer && !other.phaseTimer) {
          other.speed *= 0.88;
        }
      }
    } else if (fired === 'stabilize') {
      this.spawnBurst(roadToWorld(player.s, player.lat, 0.7), 0x34d399, 18);
    }
    if (this.isMultiplayer) {
      this.callbacks.onEmitEvent?.({
        eventId,
        kind: 'ability',
        ownerId: player.id,
        abilityId: fired,
        s: player.s,
        lat: player.lat,
      });
    }
    this.emitHud();
  }

  private fireWeapon(racer: RacerEntity, weapon: WeaponId): void {
    if (racer.isPlayer) {
      this.audio.playWeaponFire(weapon);
    }
    const eventId = `wp-${racer.id}-${weapon}-${Math.floor(this.raceTime * 1000)}-${Math.floor(Math.random() * 999)}`;

    if (weapon === 'turbo') {
      racer.boostTimer = 2.1;
      racer.boostPower = 14;
      racer.speed = Math.max(racer.speed + 11, 48);
      if (racer.isPlayer) {
        this.trauma = Math.min(1, this.trauma + 0.22);
        this.showBanner('NITRO BOOST!', 'boost', 1.1);
      }
      const p = roadToWorld(racer.s - 1.2, racer.lat, 0.6);
      this.spawnBurst(p, 0xf59e0b, 18);
      this.spawnBurst(p, 0xfef08a, 10);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'boost', s: racer.s, lat: racer.lat, color: 0xf59e0b });
      this.spawnShockwave(p, 0xfbbf24, 5.2, 0.42);
      return;
    }

    if (weapon === 'repair') {
      racer.spinTimer = 0;
      racer.shieldTimer = Math.max(racer.shieldTimer, 1.8);
      racer.invulnTimer = Math.max(racer.invulnTimer, 0.5);
      if (racer.isPlayer) this.showBanner('REPAIRED & SHIELDED', 'boost', 1.0);
      const rp = roadToWorld(racer.s, racer.lat, 0.8);
      this.spawnBurst(rp, 0x34d399, 20);
      this.spawnShockwave(rp, 0x34d399, 4.8, 0.48);
      return;
    }

    if (weapon === 'oil') {
      const s = racer.s - 3.6;
      this.spawnOilSlick(eventId, racer.id, s, racer.lat);
      if (racer.isPlayer) this.showBanner('OIL DROPPED', 'warn', 0.9);
      this.spawnBurst(roadToWorld(s, racer.lat, 0.25), 0x8b5cf6, 14);
      this.spawnShockwave(roadToWorld(s, racer.lat, 0.2), 0xa855f7, 3.6, 0.36);
      if (this.isMultiplayer && racer.isPlayer) {
        this.callbacks.onEmitEvent?.({ eventId, kind: 'oil', ownerId: racer.id, weaponId: 'oil', s, lat: racer.lat });
      }
      return;
    }

    if (weapon === 'ice') {
      const s = racer.s - 3.6;
      this.spawnIcePatch(eventId, racer.id, s, racer.lat);
      if (racer.isPlayer) this.showBanner('CRYO TRAP SET', 'info', 0.95);
      this.spawnBurst(roadToWorld(s, racer.lat, 0.35), 0x67e8f9, 18);
      this.spawnShockwave(roadToWorld(s, racer.lat, 0.25), 0x67e8f9, 4.4, 0.42);
      if (this.isMultiplayer && racer.isPlayer) {
        this.callbacks.onEmitEvent?.({ eventId, kind: 'ice', ownerId: racer.id, weaponId: 'ice', s, lat: racer.lat });
      }
      return;
    }

    if (weapon === 'mine') {
      const s = racer.s - 3.8;
      this.spawnPlasmaMine(eventId, racer.id, s, racer.lat);
      if (racer.isPlayer) this.showBanner('MINE ARMED', 'warn', 0.95);
      this.spawnBurst(roadToWorld(s, racer.lat, 0.35), 0xfb7185, 16);
      this.spawnShockwave(roadToWorld(s, racer.lat, 0.25), 0xfb7185, 3.8, 0.4);
      if (this.isMultiplayer && racer.isPlayer) {
        this.callbacks.onEmitEvent?.({ eventId, kind: 'mine', ownerId: racer.id, weaponId: 'mine', s, lat: racer.lat });
      }
      return;
    }

    if (weapon === 'sonic') {
      racer.empFlashTimer = 0.65;
      const spPos = roadToWorld(racer.s + 2.2, racer.lat, 0.7);
      this.spawnBurst(spPos, 0xa3e635, 24);
      this.spawnShockwave(spPos, 0xa3e635, 12.5, 0.56);
      this.spawnShockwave(roadToWorld(racer.s + 4.0, racer.lat, 0.5), 0xecfccb, 8.0, 0.44);
      if (racer.isPlayer) {
        this.trauma = Math.min(1, this.trauma + 0.28);
        this.showBanner('SONIC BLAST!', 'boost', 1.0);
      }
      for (const other of this.racers) {
        if (other.id === racer.id) continue;
        const ds = other.s - racer.s;
        if (ds >= -2 && ds <= 24 && Math.abs(other.lat - racer.lat) <= 6.5) {
          other.latVel += (other.lat >= racer.lat ? 1 : -1) * 11;
          const out = applyHitToRacer(other, 0.55);
          if (out === 'hit') {
            racer.hitsLanded++;
            this.spawnBurst(roadToWorld(other.s, other.lat, 1.0), 0xa3e635, 16);
            if (other.isPlayer) this.audio.playImpact('sonic');
          }
        }
      }
      if (this.isMultiplayer && racer.isPlayer) {
        this.callbacks.onEmitEvent?.({ eventId, kind: 'sonic', ownerId: racer.id, weaponId: 'sonic', s: racer.s, lat: racer.lat });
      }
      return;
    }

    if (weapon === 'shock') {
      racer.empFlashTimer = 0.78;
      const p = roadToWorld(racer.s, racer.lat, 0.7);
      this.spawnBurst(p, 0x38bdf8, 22);
      this.spawnBurst(p, 0xe0f2fe, 12);
      this.spawnShockwave(p, 0x38bdf8, 12, 0.55);
      if (racer.isPlayer) {
        this.trauma = Math.min(1, this.trauma + 0.26);
        this.showBanner('SHOCK NOVA!', 'boost', 1.0);
      }
      this.triggerAreaPulse(racer, 12, 'shock', eventId, 0.62);
      if (this.isMultiplayer && racer.isPlayer) {
        this.callbacks.onEmitEvent?.({
          eventId,
          kind: 'shock',
          ownerId: racer.id,
          weaponId: 'shock',
          s: racer.s,
          lat: racer.lat,
        });
      }
      return;
    }

    // Supersonic Homing Rocket — hunts the 1st-place racer ahead & flips rivals in its path
    const leaderTarget = pickRocketTarget(racer.s, racer.id, this.racers);
    const targetId = leaderTarget ? leaderTarget.id : null;
    this.spawnRocket(eventId, racer.id, racer.s + 3.2, racer.lat, targetId);
    const launchPos = roadToWorld(racer.s + 1.8, racer.lat, 0.85);
    this.spawnSmokePuff(launchPos, 1.65, 3, 0xe2e8f0);
    this.spawnBlast(launchPos, 3.1, 0.34, 0xffb347);
    this.spawnBurst(launchPos, 0xf97316, 16);
    this.spawnBurst(launchPos, 0xfef08a, 10);
    this.spawnShockwave(launchPos, 0xf97316, 4.4, 0.36);
    if (racer.isPlayer) {
      this.trauma = Math.min(1, this.trauma + 0.28);
      this.showBanner(leaderTarget ? 'LOCKED ON 1ST!' : 'ROCKET LAUNCHED!', 'boost', 1.15);
    }
    if (this.isMultiplayer && racer.isPlayer) {
      this.callbacks.onEmitEvent?.({
        eventId,
        kind: 'rocket',
        ownerId: racer.id,
        weaponId: 'rocket',
        s: racer.s + 3.2,
        lat: racer.lat,
        targetId: targetId ?? undefined,
      });
    }
  }

  private triggerAreaPulse(
    owner: RacerEntity,
    radius: number,
    kind: 'shock' | 'emp',
    eventId: string,
    spinDuration = 0.62,
  ): void {
    for (const other of this.racers) {
      if (other.id === owner.id) continue;
      const dist = Math.hypot(other.s - owner.s, other.lat - owner.lat);
      if (dist <= radius) {
        if (this.isMultiplayer && other.id !== owner.id && !other.isAI) {
          if (owner.isPlayer) {
            this.callbacks.onEmitHit?.(other.id, kind, eventId);
          }
        } else {
          const outcome = applyHitToRacer(other, spinDuration);
          if (outcome === 'hit') {
            owner.hitsLanded++;
            const hitPos = roadToWorld(other.s, other.lat, 1.0);
            this.spawnBurst(hitPos, kind === 'emp' ? 0xfacc15 : 0x38bdf8, 16);
            this.spawnBurst(hitPos, 0xffffff, 6);
            if (other.isPlayer) {
              this.audio.playImpact(kind);
              this.trauma = Math.min(1, this.trauma + 0.48);
              this.showBanner(kind === 'emp' ? 'SOLAR EMP HIT!' : 'SHOCKED!', 'hit', 1.15);
            }
          }
        }
      }
    }
  }

  private spawnRocket(
    eventId: string,
    ownerId: string,
    s: number,
    lat: number,
    targetId: string | null,
  ): void {
    const group = new THREE.Group();
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.35,
      metalness: 0.48,
      roughness: 0.26,
    });

    // Smooth LatheGeometry ogive-nose supersonic tactical missile
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbe2ea,
      map: this.textures.brushedMetalMap,
      bumpMap: this.textures.brushedMetalMap,
      bumpScale: 0.008,
      metalness: 0.88,
      roughness: 0.2,
      clearcoat: 0.85,
    });
    const finMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.carbonMap,
      bumpMap: this.textures.carbonMap,
      bumpScale: 0.012,
      metalness: 0.35,
      roughness: 0.32,
      clearcoat: 0.7,
    });
    const bodyPts = [
      new THREE.Vector2(0.01, -1.2),
      new THREE.Vector2(0.11, -0.96),
      new THREE.Vector2(0.19, -0.62),
      new THREE.Vector2(0.205, 0.48),
      new THREE.Vector2(0.17, 0.64),
      new THREE.Vector2(0.23, 0.74),
      new THREE.Vector2(0.01, 0.74),
    ];
    const body = new THREE.Mesh(
      new THREE.LatheGeometry(bodyPts, 24).rotateX(Math.PI / 2),
      hullMat,
    );
    group.add(body);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.214, 0.214, 0.36, 24).rotateX(Math.PI / 2),
      crimsonMat,
    );
    band.position.z = -0.22;
    group.add(band);
    const seeker = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 14),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    seeker.position.z = -1.16;
    group.add(seeker);

    // 4 swept carbon-fiber stabilizer fins
    const finGeo = new THREE.BoxGeometry(0.036, 0.34, 0.44);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(finGeo, finMat);
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      fin.position.set(Math.cos(ang) * 0.27, Math.sin(ang) * 0.27, 0.5);
      fin.rotation.z = ang - Math.PI / 2;
      group.add(fin);
    }

    // Dual-layer plasma thruster plume
    const outerPlume = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 1.35, 16).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    outerPlume.position.z = 1.36;
    group.add(outerPlume);
    const innerCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.88, 12).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    innerCore.position.z = 1.15;
    group.add(innerCore);

    this.scene.add(group);
    this.rockets.push({
      eventId,
      ownerId,
      targetId,
      s,
      lat,
      speed: 148, // ~533 km/h — faster than all karts including max boost
      ttl: 18, // Long range so it can hunt down 1st place from anywhere on the 4.4km course
      flippedIds: new Set<string>(),
      mesh: group,
    });
  }

  private spawnOilSlick(eventId: string, ownerId: string, s: number, lat: number): void {
    const group = new THREE.Group();
    const pos = roadToWorld(s, lat, 0.065);
    const sp = sampleTrack(s);
    group.position.set(pos.x, pos.y, pos.z);
    _mat4.makeBasis(
      _vecA.set(sp.right.x, sp.right.y, sp.right.z),
      _vecB.set(sp.up.x, sp.up.y, sp.up.z),
      _vecC.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
    );
    group.quaternion.setFromRotationMatrix(_mat4);

    // Border flood-filled irregular glossy crude oil decal with rainbow sheen
    const oilMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.oilSlickMap,
      transparent: true,
      alphaTest: 0.06,
      roughness: 0.04,
      metalness: 0.72,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), oilMat);
    decal.rotation.x = -Math.PI / 2;
    decal.rotation.z = Math.random() * Math.PI * 2;
    group.add(decal);

    // Raised glossy black thick oil pool mounds for tangible 3D surface thickness
    const moundMat = new THREE.MeshPhysicalMaterial({
      color: 0x09070d,
      roughness: 0.05,
      metalness: 0.8,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      emissive: 0x2e1065,
      emissiveIntensity: 0.22,
    });
    const moundSpecs = [
      { x: 0.0, z: 0.0, rx: 1.15, rz: 0.82 },
      { x: -0.78, z: 0.42, rx: 0.68, rz: 0.54 },
      { x: 0.82, z: -0.36, rx: 0.62, rz: 0.48 },
    ];
    moundSpecs.forEach((ms) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 8), moundMat);
      m.position.set(ms.x, 0.012, ms.z);
      m.scale.set(ms.rx * 1.4, 0.09, ms.rz * 1.4);
      group.add(m);
    });

    this.scene.add(group);
    this.oils.push({ eventId, ownerId, kind: 'oil', s, lat, ttl: 18, mesh: group, age: 0 });
  }

  private spawnIcePatch(eventId: string, ownerId: string, s: number, lat: number): void {
    const group = new THREE.Group();
    const pos = roadToWorld(s, lat, 0.07);
    const sp = sampleTrack(s);
    group.position.set(pos.x, pos.y, pos.z);
    _mat4.makeBasis(
      _vecA.set(sp.right.x, sp.right.y, sp.right.z),
      _vecB.set(sp.up.x, sp.up.y, sp.up.z),
      _vecC.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
    );
    group.quaternion.setFromRotationMatrix(_mat4);

    // Cracked crystalline glacial frost sheet
    const frostMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f7ff,
      map: this.textures.iceFrostMap,
      emissive: 0x0891b2,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.92,
      roughness: 0.08,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const sheet = new THREE.Mesh(new THREE.CircleGeometry(2.55, 7), frostMat);
    sheet.rotation.x = -Math.PI / 2;
    group.add(sheet);

    // Translucent cyan jagged crystal spire cluster + angled rim shards
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.55,
      roughness: 0.06,
      metalness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    });
    const spireGeo = new THREE.ConeGeometry(0.24, 0.95, 5);
    const centerSpire = new THREE.Mesh(spireGeo, crystalMat);
    centerSpire.position.set(0, 0.42, 0);
    centerSpire.rotation.set(0.08, 0.3, -0.06);
    group.add(centerSpire);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.25;
      const rad = i % 2 === 0 ? 1.45 : 1.05;
      const shard = new THREE.Mesh(spireGeo, crystalMat);
      const sc = i % 2 === 0 ? 0.68 : 0.52;
      shard.scale.set(sc, sc * (0.85 + (i % 3) * 0.18), sc);
      shard.position.set(Math.cos(ang) * rad, 0.22 * sc, Math.sin(ang) * rad);
      shard.rotation.set(Math.sin(ang) * 0.42, -ang, -Math.cos(ang) * 0.42);
      group.add(shard);
    }

    this.scene.add(group);
    this.oils.push({ eventId, ownerId, kind: 'ice', s, lat, ttl: 18, mesh: group, age: 0 });
  }

  private spawnPlasmaMine(eventId: string, ownerId: string, s: number, lat: number): void {
    const group = new THREE.Group();
    const pos = roadToWorld(s, lat, 0.06);
    const sp = sampleTrack(s);
    group.position.set(pos.x, pos.y, pos.z);
    _mat4.makeBasis(
      _vecA.set(sp.right.x, sp.right.y, sp.right.z),
      _vecB.set(sp.up.x, sp.up.y, sp.up.z),
      _vecC.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
    );
    group.quaternion.setFromRotationMatrix(_mat4);

    // Beveled dark carbon Lathe armored landmine casing
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.carbonMap,
      bumpMap: this.textures.carbonMap,
      bumpScale: 0.015,
      metalness: 0.48,
      roughness: 0.3,
      clearcoat: 0.72,
    });
    const hullPts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(1.06, 0.0),
      new THREE.Vector2(1.02, 0.14),
      new THREE.Vector2(0.84, 0.32),
      new THREE.Vector2(0.56, 0.38),
      new THREE.Vector2(0.46, 0.3),
      new THREE.Vector2(0.01, 0.28),
    ];
    const hull = new THREE.Mesh(new THREE.LatheGeometry(hullPts, 24), hullMat);
    group.add(hull);

    // 6 radial brushed-steel clamping claws / stabilizer prongs
    const steelMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      map: this.textures.brushedMetalMap,
      metalness: 0.9,
      roughness: 0.22,
    });
    const clawGeo = new THREE.BoxGeometry(0.18, 0.14, 0.36);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const claw = new THREE.Mesh(clawGeo, steelMat);
      claw.position.set(Math.cos(ang) * 0.96, 0.14, Math.sin(ang) * 0.96);
      claw.rotation.y = -ang + Math.PI / 2;
      claw.rotation.x = 0.25;
      group.add(claw);
    }

    // Amber hazard trim ring on casing shoulder
    const warnRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.042, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
    );
    warnRing.rotation.x = Math.PI / 2;
    warnRing.position.y = 0.32;
    group.add(warnRing);

    // Pulsing domed crimson-pink plasma core
    const pulseCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.44, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 1.5,
        roughness: 0.12,
        metalness: 0.15,
      }),
    );
    pulseCore.position.y = 0.26;
    group.add(pulseCore);

    // Rotating dashed ground proximity trigger ring
    const pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(1.38, 1.52, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfb7185,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = 0.025;
    group.add(pulseRing);

    this.scene.add(group);
    this.oils.push({
      eventId,
      ownerId,
      kind: 'mine',
      s,
      lat,
      ttl: 22,
      mesh: group,
      pulseCore,
      pulseRing,
      age: 0,
    });
  }

  private spawnBurst(pos: { x: number; y: number; z: number }, hex: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      p.active = true;
      p.x = pos.x + (Math.random() - 0.5) * 0.9;
      p.y = pos.y + (Math.random() - 0.2) * 0.8;
      p.z = pos.z + (Math.random() - 0.5) * 0.9;
      p.vx = (Math.random() - 0.5) * 14;
      p.vy = 2 + Math.random() * 10;
      p.vz = (Math.random() - 0.5) * 14;
      p.maxLife = 0.32 + Math.random() * 0.38;
      p.life = p.maxLife;
      p.size = 0.48 + Math.random() * 0.62;
      p.gravity = 18;
      p.color.setHex(hex);
    }
  }

  private spawnBlast(
    pos: { x: number; y: number; z: number },
    endScale: number,
    duration = 0.5,
    tintHex = 0xffffff,
  ): void {
    const slot = this.blastSprites[this.blastCursor];
    this.blastCursor = (this.blastCursor + 1) % this.blastSprites.length;
    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.startScale = endScale * 0.28;
    slot.endScale = endScale;
    slot.vx = (Math.random() - 0.5) * 1.4;
    slot.vy = 0.8 + Math.random() * 1.2;
    slot.vz = (Math.random() - 0.5) * 1.4;
    slot.gravity = 0;
    slot.rotSpeed = (Math.random() - 0.5) * 2.2;
    slot.baseOpacity = 0.96;
    slot.sprite.visible = true;
    slot.sprite.position.set(
      pos.x + (Math.random() - 0.5) * 0.45,
      pos.y + (Math.random() - 0.3) * 0.4,
      pos.z + (Math.random() - 0.5) * 0.45,
    );
    slot.sprite.scale.setScalar(slot.startScale);
    const mat = slot.sprite.material as THREE.SpriteMaterial;
    mat.color.setHex(tintHex);
    mat.rotation = Math.random() * Math.PI * 2;
    mat.opacity = slot.baseOpacity;
  }

  private spawnSmokePuff(
    pos: { x: number; y: number; z: number },
    size: number,
    count = 1,
    tintHex = 0xdbe2ea,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.smokeSprites[this.smokeCursor];
      this.smokeCursor = (this.smokeCursor + 1) % this.smokeSprites.length;
      slot.active = true;
      slot.age = 0;
      slot.duration = 0.65 + Math.random() * 0.45;
      slot.startScale = size * 0.52;
      slot.endScale = size * (1.85 + Math.random() * 0.65);
      slot.vx = (Math.random() - 0.5) * 2.8;
      slot.vy = 1.4 + Math.random() * 2.6;
      slot.vz = (Math.random() - 0.5) * 2.8;
      slot.gravity = -0.8;
      slot.rotSpeed = (Math.random() - 0.5) * 1.3;
      slot.baseOpacity = count > 1 ? 0.68 : 0.52;
      slot.sprite.visible = true;
      slot.sprite.position.set(
        pos.x + (Math.random() - 0.5) * 0.75,
        pos.y + (Math.random() - 0.3) * 0.55,
        pos.z + (Math.random() - 0.5) * 0.75,
      );
      slot.sprite.scale.setScalar(slot.startScale);
      const mat = slot.sprite.material as THREE.SpriteMaterial;
      mat.color.setHex(tintHex);
      mat.rotation = Math.random() * Math.PI * 2;
      mat.opacity = slot.baseOpacity;
    }
  }

  private spawnShockwave(
    pos: { x: number; y: number; z: number },
    hex: number,
    maxScale: number,
    duration = 0.46,
  ): void {
    const geo = new THREE.PlaneGeometry(2.1, 2.1);
    const mat = new THREE.MeshBasicMaterial({
      map: this.textures.shockArcMap,
      color: hex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.position.set(pos.x, pos.y + 0.16, pos.z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, age: 0, duration, maxScale });
  }

  private showBanner(text: string, tone: 'info' | 'boost' | 'hit' | 'warn', seconds: number): void {
    this.bannerText = text;
    this.bannerTone = tone;
    this.bannerTimer = seconds;
  }

  private rebuildShowcaseKart(): void {
    if (this.showcaseRig) {
      this.scene.remove(this.showcaseRig.root);
      this.showcaseRig.dispose();
      this.showcaseRig = null;
    }
    this.showcaseRig = buildKartRig(this.customization, {
      carbonMap: this.textures.carbonMap,
      tireTreadMap: this.textures.tireTreadMap,
      suitFabricMap: this.textures.suitFabricMap,
      brushedMetalMap: this.textures.brushedMetalMap,
      contactShadowMap: this.textures.contactShadowMap,
    });
    this.scene.add(this.showcaseRig.root);
  }

  private hideShowcaseKart(): void {
    if (this.showcaseRig) {
      this.showcaseRig.root.visible = false;
    }
  }

  private updateShowcasePlacement(): void {
    if (!this.showcaseRig) return;
    this.showcaseRig.root.visible = true;
    const pos = roadToWorld(START_S + 8.5, 0.4, 0.02);
    const sp = sampleTrack(START_S + 8.5);
    this.showcaseRig.root.position.set(pos.x, pos.y, pos.z);
    _mat4.makeBasis(
      _vecA.set(sp.right.x, sp.right.y, sp.right.z),
      _vecB.set(sp.up.x, sp.up.y, sp.up.z),
      _vecC.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
    );
    this.showcaseRig.root.quaternion.setFromRotationMatrix(_mat4);
  }

  private spawnRigsForRacers(): void {
    this.racers.forEach((r) => {
      const rig = buildKartRig(r.customization, {
        carbonMap: this.textures.carbonMap,
        tireTreadMap: this.textures.tireTreadMap,
        suitFabricMap: this.textures.suitFabricMap,
        brushedMetalMap: this.textures.brushedMetalMap,
        contactShadowMap: this.textures.contactShadowMap,
      });
      this.rigs.set(r.id, rig);
      this.scene.add(rig.root);
    });
  }

  private clearRaceActors(): void {
    this.rigs.forEach((rig) => {
      this.scene.remove(rig.root);
      rig.dispose();
    });
    this.rigs.clear();
    this.racers = [];

    this.rockets.forEach((rk) => this.scene.remove(rk.mesh));
    this.rockets = [];
    this.oils.forEach((ol) => {
      this.scene.remove(ol.mesh);
      disposeObject3D(ol.mesh);
    });
    this.oils = [];
    this.shockwaves.forEach((sw) => {
      this.scene.remove(sw.mesh);
      sw.mesh.geometry.dispose();
      (sw.mesh.material as THREE.Material).dispose();
    });
    this.shockwaves = [];
    this.blastSprites.forEach((s) => {
      s.active = false;
      s.sprite.visible = false;
    });
    this.smokeSprites.forEach((s) => {
      s.active = false;
      s.sprite.visible = false;
    });
  }

  private resetWorldObjects(): void {
    this.world.crates.forEach((c) => {
      c.respawnAt = 0;
      c.group.visible = true;
      c.beacon.visible = true;
    });
    this.pickupRevealWeapon = null;
    this.pickupRevealTimer = 0;
  }

  private getPlayerInput(): ControlInput {
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    return {
      // Auto-drive forward automatically; braking overrides auto-throttle
      throttle: !brake,
      brake,
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      drift: this.keys.has('ControlLeft') || this.keys.has('KeyZ'),
    };
  }

  private getAIInput(ai: RacerEntity, dt: number): ControlInput {
    const sp = sampleTrack(ai.s + 22);
    ai.aiLaneTimer -= dt;
    if (ai.aiLaneTimer <= 0) {
      ai.aiLaneTimer = 1.6 + Math.random() * 2.2;
      // Bias slightly toward nearest ahead crate if unarmed
      let chosenLat = (Math.random() - 0.5) * 8.2;
      if (!ai.heldWeapon) {
        for (const c of WEAPON_CRATES) {
          const handle = this.world.crates[c.index];
          if (handle && handle.respawnAt <= this.raceTime && c.s > ai.s && c.s - ai.s < 55) {
            chosenLat = c.lat;
            break;
          }
        }
      }
      // Take inside apex slightly on bends
      chosenLat -= Math.sign(sp.curvature) * 1.4;
      ai.aiTargetLat = Math.max(-WALL_HALF_WIDTH + 1.2, Math.min(WALL_HALF_WIDTH - 1.2, chosenLat));
    }

    // Use weapons smartly
    if (ai.heldWeapon && !ai.finished) {
      ai.aiWeaponTimer -= dt;
      if (ai.aiWeaponTimer <= 0) {
        const w = ai.heldWeapon;
        ai.heldWeapon = null;
        this.fireWeapon(ai, w);
        ai.aiWeaponTimer = 2.0 + Math.random() * 2.0;
      }
    }

    // Use character ability periodically
    ai.aiAbilityTimer -= dt;
    if (ai.aiAbilityTimer <= 0 && ai.abilityCooldown <= 0 && !ai.finished) {
      activateCharacterAbility(ai);
      ai.aiAbilityTimer = 6.0 + Math.random() * 4.5;
    }

    const diff = ai.aiTargetLat - ai.lat;
    return {
      throttle: true,
      brake: false,
      left: diff < -0.55,
      right: diff > 0.55,
      drift: Math.abs(sp.curvature) > 0.006,
    };
  }

  private scheduleNextFrame(): void {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private tick(): void {
    if (this.destroyed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const dt = Math.min(0.05, rawDt);

    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }
    if (this.pickupRevealTimer > 0) {
      this.pickupRevealTimer -= dt;
      if (this.pickupRevealTimer <= 0) {
        this.pickupRevealTimer = 0;
        this.pickupRevealWeapon = null;
      }
    }

    // Drift sunlit alpine clouds across the valley sky
    this.world.clouds.forEach((cl, i) => {
      cl.position.x += dt * (2.2 + (i % 4) * 0.8);
      if (cl.position.x > 1100) cl.position.x = -1100;
    });

    // Animate boost pad texture scroll
    this.world.boostPadMaterials.forEach((mat) => {
      if (mat.map) mat.map.offset.y -= dt * 1.4;
    });

    // Animate molten lava UV flow on Volcano map
    if (this.world.lavaMats) {
      this.world.lavaMats.forEach((lm) => {
        if (lm.map) {
          lm.map.offset.y -= dt * 0.08;
          lm.map.offset.x += dt * 0.025;
        }
      });
    }

    // Animate dynamic map obstacles (sweeping cyberpunk laser gates, pulsing magma geysers)
    if (this.world.obstacles && this.world.obstacles.length > 0) {
      const obsTime = this.mode === 'replay' ? this.replayTime : (this.mode === 'playing' ? this.raceTime : this.titleTime);
      for (const oh of this.world.obstacles) {
        if (oh.def.kind === 'laserGate') {
          const lat = getActiveObstacleLat(oh.def, obsTime);
          const pos = roadToWorld(oh.def.s, lat, 0);
          oh.mesh.position.set(pos.x, pos.y, pos.z);
          if (oh.pulseMat) {
            oh.pulseMat.opacity = 0.72 + Math.sin(obsTime * 12 + (oh.def.phase ?? 0)) * 0.22;
          }
        } else if (oh.def.kind === 'lavaGeyser' && oh.pulseMesh && oh.pulseMat) {
          const intensity = getObstacleEruptionIntensity(oh.def, obsTime);
          const eruptScale = 0.22 + intensity * 1.45;
          oh.pulseMesh.scale.set(0.55 + intensity * 0.65, eruptScale, 0.55 + intensity * 0.65);
          oh.pulseMesh.position.y = 0.35 + eruptScale * 2.1;
          oh.pulseMat.opacity = 0.2 + intensity * 0.78;
        }
      }
    }

    // Update crates spin, beacon sync & respawn
    const bobTime = now * 0.0028;
    this.world.crates.forEach((c) => {
      if (c.respawnAt > 0 && this.raceTime >= c.respawnAt) {
        c.respawnAt = 0;
        c.group.visible = true;
        c.beacon.visible = true;
      }
      if (c.group.visible) {
        c.group.rotation.y += dt * 1.65;
        c.group.position.y = c.baseY + Math.sin(bobTime + c.index * 0.7) * 0.22;
        c.core.rotation.x += dt * 2.4;
      }
    });

    if (this.mode === 'title' || this.mode === 'lobby') {
      this.titleTime += dt;
      this.updateTitleCamera(dt);
      if (this.showcaseRig) {
        this.showcaseRig.bodyGroup.position.y = Math.sin(this.titleTime * 4) * 0.015;
      }
    } else if (this.mode === 'garage') {
      this.titleTime += dt;
      if (!this.garageDragging) {
        this.garageDragYaw += dt * 0.26;
      }
      this.updateGarageCamera(dt);
    } else if (this.mode === 'countdown') {
      if (!this.isMultiplayer) {
        this.countdownTimer -= dt;
        const currInt = Math.ceil(this.countdownTimer);
        if (currInt !== this.lastCountdownInt && currInt > 0 && currInt <= 3) {
          this.lastCountdownInt = currInt;
          this.audio.playCountdown(false);
          this.emitHud();
        }
        if (this.countdownTimer <= 0) {
          this.countdownTimer = 0;
          this.mode = 'playing';
          this.audio.playCountdown(true);
          this.showBanner('GO!', 'boost', 1.15);
          this.emitHud();
        }
      }
      this.syncRacerTransforms(dt);
      this.updateRaceCamera(dt);
    } else if (this.mode === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.stepRaceSimulation(dt);
      }
      this.syncRacerTransforms(dt);
      this.updateRaceCamera(dt);
    } else if (this.mode === 'replay') {
      const data = this.lastReplay;
      if (data) {
        if (this.replayPlaying) {
          this.replayTime += dt * this.replaySpeed;
          if (this.replayTime >= data.duration) {
            this.replayTime = data.duration;
            this.replayPlaying = false;
          }
        }
        // Trigger recorded VFX bursts/shockwaves as replay timestamp sweeps past them
        while (
          this.replayPrevEventCursor < data.events.length &&
          data.events[this.replayPrevEventCursor].t <= this.replayTime
        ) {
          const ev = data.events[this.replayPrevEventCursor++];
          const evPos = roadToWorld(ev.s, ev.lat, 0.65);
          this.spawnBurst(evPos, ev.color, 18);
          this.spawnShockwave(evPos, ev.color, ev.kind === 'rocket' ? 9.5 : 5.6, 0.5);
          if (ev.kind === 'rocket') {
            this.spawnBlast(evPos, 4.8, 0.48, 0xffa845);
            this.spawnSmokePuff(evPos, 1.9, 3, 0x475569);
          }
        }
        this.applyReplayPose(this.replayTime);
        this.syncRacerTransforms(dt);
        this.updateReplayCamera(dt);
      }
    } else if (this.mode === 'paused' || this.mode === 'gameover') {
      if (this.mode === 'gameover') {
        this.updateRaceCamera(dt);
      }
    }

    this.stepParticles(dt);
    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.095) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  private stepRaceSimulation(dt: number): void {
    this.raceTime += dt;

    for (const r of this.racers) {
      if (r.isPlayer) {
        const res = stepRacerPhysics(r, this.getPlayerInput(), dt, this.raceTime);
        if (res.hitWall) {
          this.trauma = Math.min(1, this.trauma + 0.24);
          this.audio.playWallBump();
          this.spawnBurst(roadToWorld(r.s, r.lat, 0.5), 0xe2e8f0, 6);
        }
        if (res.driftBoostTriggered) {
          this.audio.playBoost();
          this.trauma = Math.min(1, this.trauma + 0.16);
          this.showBanner('DRIFT BOOST!', 'boost', 0.85);
          const bp = roadToWorld(r.s - 1.2, r.lat, 0.45);
          this.spawnBurst(bp, 0x38bdf8, 16);
          this.spawnShockwave(bp, 0x38bdf8, 4.2, 0.36);
          this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'boost', s: r.s, lat: r.lat, color: 0x38bdf8 });
        }
        if (res.finishedNow) {
          this.audio.playFinish();
          this.replayRecorder.recordFrame(this.raceTime, this.racers, true);
          const saved = this.replayRecorder.finalize(this.raceTime);
          if (saved) {
            this.lastReplay = saved;
            saveReplayToStorage(saved);
          }
          this.mode = 'gameover';
          this.showBanner(`FINISH — #${r.rank}!`, 'boost', 3.0);
          if (this.isMultiplayer) {
            this.callbacks.onEmitFinish?.(this.raceTime);
          }
          this.emitHud();
        }
      } else if (r.isAI) {
        const aiIn = this.getAIInput(r, dt);
        stepRacerPhysics(r, aiIn, dt, this.raceTime);
      } else {
        // Remote multiplayer player smooth interpolation
        const target = this.remoteStateMap.get(r.id);
        if (target) {
          const blend = 1 - Math.exp(-12 * dt);
          r.s += (target.s - r.s) * blend;
          r.lat += (target.lat - r.lat) * blend;
          r.speed += (target.speed - r.speed) * blend;
          r.steer += (target.steer - r.steer) * blend;
          r.headingOffset += (target.headingOffset - r.headingOffset) * blend;
          r.spinTimer = target.spinTimer;
          r.boostTimer = target.boostTimer;
          r.shieldTimer = target.shieldTimer;
          r.phaseTimer = target.phaseTimer;
          r.empFlashTimer = target.empTimer;
          r.distanceTraveled += r.speed * dt;
        }
      }

      // Check boost pads
      if (r.isPlayer || r.isAI) {
        for (const pad of BOOST_PADS) {
          if (
            Math.abs(r.s - pad.s) < pad.length * 0.5 &&
            Math.abs(r.lat - pad.lat) < pad.width * 0.65 &&
            r.boostTimer < 0.7
          ) {
            r.boostTimer = 1.65;
            r.boostPower = 15;
            r.speed = Math.max(r.speed + 10, 48);
            if (r.isPlayer) {
              this.audio.playBoost();
              this.trauma = Math.min(1, this.trauma + 0.18);
              this.showBanner('SPEED BOOST!', 'boost', 0.8);
            }
          }
        }

        // Check weapon crates
        for (const def of WEAPON_CRATES) {
          const handle = this.world.crates[def.index];
          if (!handle || handle.respawnAt > this.raceTime || !handle.group.visible) continue;
          if (Math.abs(r.s - def.s) < 2.35 && Math.abs(r.lat - def.lat) < 2.25) {
            handle.respawnAt = this.raceTime + 7.5;
            handle.group.visible = false;
            handle.beacon.visible = false;
            if (!r.heldWeapon) {
              const pick = WEAPONS[Math.floor(Math.random() * WEAPONS.length)].id;
              r.heldWeapon = pick;
              if (r.isPlayer) {
                const wDef = getWeapon(pick);
                this.audio.playPickup();
                this.pickupRevealWeapon = pick;
                this.pickupRevealTimer = 2.6;
                this.showBanner(`${wDef.name.toUpperCase()} READY`, 'info', 1.2);
                const burstPos = roadToWorld(def.s, def.lat, 1.15);
                this.spawnBurst(burstPos, new THREE.Color(wDef.color).getHex(), 14);
                this.spawnBurst(burstPos, 0xfef08a, 8);
                this.emitHud();
              }
            }
            if (this.isMultiplayer && r.isPlayer) {
              this.callbacks.onEmitPickup?.(def.index);
            }
          }
        }

        // Check map-specific track obstacles (Cyberpunk lasers/pylons, Volcano boulders/geysers, Ice boulders/black ice)
        if (this.world.obstacles && this.world.obstacles.length > 0) {
          for (const oh of this.world.obstacles) {
            const def = oh.def;
            const cdKey = `${r.id}:${def.id}`;
            const nextAllowed = this.obstacleCooldowns.get(cdKey) ?? 0;
            if (this.raceTime < nextAllowed) continue;

            const activeLat = getActiveObstacleLat(def, this.raceTime);
            const ds = Math.abs(r.s - def.s);
            const dl = Math.abs(r.lat - activeLat);
            const hitS = def.kind === 'blackIce' ? 3.1 : def.kind === 'laserGate' ? 1.85 : 2.25;
            const hitL = def.kind === 'laserGate' ? def.radius + 0.9 : def.radius + 0.75;
            if (ds > hitS || dl > hitL) continue;

            if (def.kind === 'lavaGeyser') {
              const intensity = getObstacleEruptionIntensity(def, this.raceTime);
              if (intensity < 0.58) continue;
            }

            this.obstacleCooldowns.set(cdKey, this.raceTime + 1.25);
            const hitPos = roadToWorld(r.s, r.lat, 0.85);

            if (def.kind === 'blackIce') {
              const out = applyHitToRacer(r, 0.62);
              if (out === 'hit') {
                this.spawnBurst(hitPos, 0x7dd3fc, 16);
                this.spawnSmokePuff(hitPos, 1.5, 2, 0xe0f2fe);
                if (r.isPlayer) {
                  this.trauma = Math.min(1, this.trauma + 0.3);
                  this.audio.playImpact('ice');
                  this.showBanner('BLACK ICE SLIP!', 'warn', 1.0);
                }
              }
            } else if (def.kind === 'laserGate' || def.kind === 'cyberPylon') {
              const out = applyHitToRacer(r, def.kind === 'laserGate' ? 0.72 : 0.48);
              if (out === 'hit') {
                this.spawnBurst(hitPos, def.kind === 'laserGate' ? 0xf43f8e : 0x22d3ee, 20);
                this.spawnShockwave(hitPos, 0xf43f8e, 5.2, 0.42);
                if (r.isPlayer) {
                  this.trauma = Math.min(1, this.trauma + 0.45);
                  this.audio.playImpact('shock');
                  this.showBanner(def.kind === 'laserGate' ? 'LASER BARRIER!' : 'PYLON HIT!', 'hit', 1.0);
                }
              }
            } else if (def.kind === 'lavaGeyser') {
              const out = applyHitToRacer(r, 0.78);
              if (out === 'hit') {
                this.spawnBlast(hitPos, 4.6, 0.48, 0xff7b1a);
                this.spawnSmokePuff(hitPos, 2.0, 3, 0x451205);
                this.spawnBurst(hitPos, 0xfacc15, 18);
                if (r.isPlayer) {
                  this.trauma = Math.min(1, this.trauma + 0.55);
                  this.audio.playImpact('rocket');
                  this.showBanner('MAGMA GEYSER!', 'hit', 1.1);
                }
              }
            } else {
              // volcanoRock or iceBoulder — solid physical deflection & speed scrub
              const pushSign = r.lat >= activeLat ? 1 : -1;
              r.lat = Math.max(-WALL_HALF_WIDTH + 0.4, Math.min(WALL_HALF_WIDTH - 0.4, r.lat + pushSign * 1.45));
              r.speed = Math.max(12, r.speed * 0.68);
              const burstHex = def.kind === 'iceBoulder' ? 0xbae6fd : 0xf97316;
              this.spawnBurst(hitPos, burstHex, 14);
              if (r.isPlayer) {
                this.trauma = Math.min(1, this.trauma + 0.34);
                this.audio.playWallBump();
                this.showBanner(def.kind === 'iceBoulder' ? 'GLACIER IMPACT!' : 'BASALT ROCK!', 'warn', 0.9);
              }
            }
          }
        }
      }
    }

    // Kart-to-kart collisions
    const bumped = resolveKartCollisions(this.racers);
    bumped.forEach(({ a, b }) => {
      if (a.isPlayer || b.isPlayer) {
        this.trauma = Math.min(1, this.trauma + 0.16);
        this.audio.playWallBump();
      }
    });

    // Active Supersonic Homing Rockets (hunts 1st place, flips karts in its path, detonates on leader)
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rk = this.rockets[i];
      const prevS = rk.s;
      rk.ttl -= dt;
      rk.s += rk.speed * dt;

      // Re-acquire leader if current target finished or passed
      let target = rk.targetId ? this.racers.find((r) => r.id === rk.targetId && !r.finished) : null;
      if (!target || target.s < prevS - 2) {
        const nextLeader = pickRocketTarget(prevS, rk.ownerId, this.racers);
        if (nextLeader) {
          target = nextLeader;
          rk.targetId = nextLeader.id;
        }
      }

      if (target && target.s > prevS - 2) {
        rk.lat += (target.lat - rk.lat) * (1 - Math.exp(-12 * dt));
        rk.lat = Math.max(-WALL_HALF_WIDTH, Math.min(WALL_HALF_WIDTH, rk.lat));
      }

      const pos = roadToWorld(rk.s, rk.lat, 0.95);
      const sp = sampleTrack(rk.s);
      rk.mesh.position.set(pos.x, pos.y, pos.z);
      _mat4.makeBasis(
        _vecA.set(sp.right.x, sp.right.y, sp.right.z),
        _vecB.set(sp.up.x, sp.up.y, sp.up.z),
        _vecC.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
      );
      rk.mesh.quaternion.setFromRotationMatrix(_mat4);

      // Thick supersonic billowing smoke & glowing ember trail
      const trailPos = roadToWorld(rk.s - 1.4, rk.lat, 0.92);
      this.spawnSmokePuff(trailPos, 1.05, 1, 0xdbe2ea);
      this.spawnBurst(trailPos, 0xf97316, 1);

      let exploded = rk.ttl <= 0 || rk.s >= 4380;
      const minSweep = prevS - 2.6;
      const maxSweep = rk.s + 2.8;

      for (const r of this.racers) {
        if (r.id === rk.ownerId) continue;
        // Swept longitudinal segment check prevents tunneling at 148 m/s
        if (r.s < minSweep || r.s > maxSweep) continue;
        const isTarget = rk.targetId !== null && r.id === rk.targetId;
        const latHitDist = isTarget ? 3.2 : 2.9;
        if (Math.abs(r.lat - rk.lat) > latHitDist) continue;

        const rPos = roadToWorld(r.s, r.lat, 1.0);
        if (isTarget || rk.targetId === null) {
          // Final detonation on 1st-place / top-ranked rival!
          exploded = true;
          this.spawnBlast(rPos, 6.8, 0.62, 0xff9f38);
          this.spawnBlast({ x: rPos.x, y: rPos.y + 0.55, z: rPos.z }, 4.6, 0.44, 0xfef08a);
          this.spawnSmokePuff(rPos, 2.4, 5, 0x475569);
          this.spawnBurst(rPos, 0xef4444, 24);
          this.spawnBurst(rPos, 0xfef08a, 14);
          this.spawnShockwave(rPos, 0xf97316, 11.5, 0.58);
          this.spawnShockwave(rPos, 0xfef08a, 6.5, 0.4);
          if (this.isMultiplayer && !r.isAI) {
            if (rk.ownerId === this.playerId) {
              this.callbacks.onEmitHit?.(r.id, 'rocket', rk.eventId);
            }
          } else {
            const out = applyRocketFlip(r, true);
            if (out === 'hit') {
              const owner = this.racers.find((o) => o.id === rk.ownerId);
              if (owner) owner.hitsLanded++;
              if (r.isPlayer || rk.ownerId === this.playerId) {
                this.audio.playImpact('rocket');
              }
              if (owner?.isPlayer) {
                this.showBanner('1ST PLACE BLASTED!', 'boost', 1.3);
              }
              if (r.isPlayer) {
                this.trauma = Math.min(1, this.trauma + 0.72);
                this.hitstopTimer = 0.05;
                this.showBanner('FLIPPED BY ROCKET!', 'hit', 1.35);
              }
            }
          }
          break;
        } else if (!rk.flippedIds.has(r.id)) {
          // Pierce straight through intermediate karts, flipping them violently into the air!
          rk.flippedIds.add(r.id);
          this.spawnBlast(rPos, 4.4, 0.45, 0xffa64d);
          this.spawnSmokePuff(rPos, 1.7, 2, 0x64748b);
          this.spawnBurst(rPos, 0xf97316, 16);
          this.spawnBurst(rPos, 0xfef08a, 8);
          this.spawnShockwave(rPos, 0xf97316, 6.0, 0.38);
          if (this.isMultiplayer && !r.isAI) {
            if (rk.ownerId === this.playerId) {
              this.callbacks.onEmitHit?.(r.id, 'rocket', `${rk.eventId}-flip-${r.id}`);
            }
          } else {
            const out = applyRocketFlip(r, false);
            if (out === 'hit') {
              const owner = this.racers.find((o) => o.id === rk.ownerId);
              if (owner) owner.hitsLanded++;
              if (r.isPlayer || rk.ownerId === this.playerId) {
                this.audio.playImpact('rocket');
              }
              if (r.isPlayer) {
                this.trauma = Math.min(1, this.trauma + 0.56);
                this.hitstopTimer = 0.035;
                this.showBanner('FLIPPED!', 'hit', 1.15);
              }
            }
          }
        }
      }
      if (exploded) {
        this.scene.remove(rk.mesh);
        this.rockets.splice(i, 1);
      }
    }

    // Active Road Traps (Oil Slicks, Cryo Ice Patches, Plasma Mines)
    for (let i = this.oils.length - 1; i >= 0; i--) {
      const ol = this.oils[i];
      ol.ttl -= dt;
      ol.age += dt;
      if (ol.kind === 'mine') {
        if (ol.pulseCore) {
          const pulse = 0.8 + Math.sin(ol.age * 9.5) * 0.5;
          (ol.pulseCore.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.0 + pulse * 1.1;
          ol.pulseCore.scale.setScalar(0.94 + pulse * 0.08);
        }
        if (ol.pulseRing) {
          ol.pulseRing.rotation.z += dt * 1.6;
          const sc = 0.92 + ((ol.age * 0.9) % 1) * 0.42;
          ol.pulseRing.scale.setScalar(sc);
          (ol.pulseRing.material as THREE.MeshBasicMaterial).opacity =
            0.78 * (1 - ((ol.age * 0.9) % 1));
        }
      }
      let remove = ol.ttl <= 0;
      const hitRadius = ol.kind === 'mine' ? 2.5 : 2.2;
      for (const r of this.racers) {
        if (r.id === ol.ownerId && ol.ttl > (ol.kind === 'mine' ? 20.6 : 16.8)) continue;
        if (Math.abs(r.s - ol.s) < hitRadius && Math.abs(r.lat - ol.lat) < hitRadius) {
          if (this.isMultiplayer && !r.isAI) {
            if (r.isPlayer) {
              this.callbacks.onEmitHit?.(r.id, ol.kind, ol.eventId);
              remove = true;
            }
          } else {
            const dur = ol.kind === 'mine' ? 0.85 : ol.kind === 'ice' ? 0.7 : 0.76;
            const out = applyHitToRacer(r, dur);
            if (out === 'hit') {
              const owner = this.racers.find((o) => o.id === ol.ownerId);
              if (owner) owner.hitsLanded++;
              const burstHex = ol.kind === 'mine' ? 0xfb7185 : ol.kind === 'ice' ? 0x67e8f9 : 0xa855f7;
              const trapPos = roadToWorld(ol.s, ol.lat, 0.6);
              this.spawnBurst(trapPos, burstHex, 20);
              this.spawnShockwave(trapPos, burstHex, ol.kind === 'mine' ? 7.5 : 4.8, 0.48);
              if (ol.kind === 'mine') {
                this.spawnBlast(trapPos, 5.4, 0.54, 0xff6b81);
                this.spawnSmokePuff(trapPos, 2.0, 4, 0x334155);
              } else if (ol.kind === 'oil') {
                this.spawnSmokePuff(trapPos, 1.5, 2, 0x2e1065);
              } else {
                this.spawnSmokePuff(trapPos, 1.65, 2, 0xe0f2fe);
              }
              if (r.isPlayer || owner?.isPlayer) {
                this.audio.playImpact(ol.kind);
              }
              if (r.isPlayer) {
                this.trauma = Math.min(1, this.trauma + (ol.kind === 'mine' ? 0.62 : 0.45));
                const msg = ol.kind === 'mine' ? 'MINE BLAST!' : ol.kind === 'ice' ? 'FROZEN!' : 'OIL SPIN!';
                this.showBanner(msg, 'hit', 1.15);
              }
            }
            remove = true;
          }
          break;
        }
      }
      if (remove) {
        this.scene.remove(ol.mesh);
        disposeObject3D(ol.mesh);
        this.oils.splice(i, 1);
      }
    }

    computeRanks(this.racers);
    this.replayRecorder.recordFrame(this.raceTime, this.racers);

    // Engine audio feedback for player
    const player = this.racers.find((r) => r.isPlayer);
    if (player) {
      this.audio.updateEngine(
        Math.min(1.15, player.speed / 58),
        player.boostTimer > 0 || player.overdriveTimer > 0,
        this.mode === 'playing',
        this.getPlayerInput().brake,
      );

      // Move directional shadow frustum with player kart
      this.dirLight.position.set(
        this.world.skySunDir.x * 160 + (sampleTrack(player.s).pos.x),
        this.world.skySunDir.y * 160 + (sampleTrack(player.s).pos.y),
        this.world.skySunDir.z * 160 + (sampleTrack(player.s).pos.z),
      );
      const sp = sampleTrack(player.s);
      this.dirLight.target.position.set(sp.pos.x, sp.pos.y, sp.pos.z);
      this.dirLight.target.updateMatrixWorld();

      // Emit multiplayer state at ~15Hz
      if (this.isMultiplayer) {
        this.netEmitAccum += dt;
        if (this.netEmitAccum >= 0.066) {
          this.netEmitAccum = 0;
          this.callbacks.onEmitState?.({
            id: player.id,
            s: player.s,
            lat: player.lat,
            speed: player.speed,
            steer: player.steer,
            headingOffset: player.headingOffset,
            spinTimer: player.spinTimer,
            boostTimer: player.boostTimer,
            shieldTimer: player.shieldTimer,
            phaseTimer: player.phaseTimer,
            empTimer: player.empFlashTimer,
            finished: player.finished,
            finishTime: player.finishTime,
          });
        }
      }
    }
  }

  private syncRacerTransforms(dt: number): void {
    const now = performance.now() * 0.001;
    this.racers.forEach((r) => {
      const rig = this.rigs.get(r.id);
      if (!rig) return;
      const sp = sampleTrack(r.s);
      const worldPos = roadToWorld(r.s, r.lat, 0.02);
      rig.root.position.set(worldPos.x, worldPos.y, worldPos.z);

      _mat4.makeBasis(
        _vecA.set(sp.right.x, sp.right.y, sp.right.z),
        _vecB.set(sp.up.x, sp.up.y, sp.up.z),
        _vecC.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
      );
      _quat.setFromRotationMatrix(_mat4);
      rig.root.quaternion.copy(_quat);

      // Spin-out animation, airborne rocket flip, or dynamic 3D chassis roll, pitch, slip yaw & suspension heave
      const spinYaw = r.spinTimer > 0 ? r.spinTimer * Math.PI * 5 : 0;
      const roadHeave = Math.sin(r.distanceTraveled * 0.85 + r.slotIndex * 1.7) * Math.min(0.022, r.speed * 0.0005);
      if (r.flipTimer > 0) {
        const ft = 1 - Math.max(0, Math.min(1, r.flipTimer / Math.max(0.2, r.flipDuration)));
        const hopHeight = Math.sin(ft * Math.PI) * 3.1;
        rig.bodyGroup.position.y = hopHeight;
        rig.bodyGroup.rotation.x = ft * Math.PI * 2;
        rig.bodyGroup.rotation.z = ft * Math.PI * 2;
        rig.bodyGroup.rotation.y = r.headingOffset + spinYaw * 0.4;
      } else {
        rig.bodyGroup.position.y = roadHeave;
        rig.bodyGroup.rotation.x = r.bodyPitch;
        rig.bodyGroup.rotation.y = r.headingOffset + spinYaw;
        rig.bodyGroup.rotation.z = r.bodyRoll;
      }
      // Driver leans noticeably into the apex & crouches slightly on boost
      rig.driverGroup.rotation.z = -r.steer * 0.24 - r.bodyRoll * 0.55;
      rig.driverGroup.rotation.x = r.boostTimer > 0 || r.overdriveTimer > 0 ? 0.14 : 0.04 + r.bodyPitch * 0.5;
      rig.steeringWheel.rotation.z = -r.steer * 0.85;

      // Crisp front wheel knuckle pivot steering & distance-synced rolling spin
      const spinAngle = -r.distanceTraveled / 0.35;
      rig.wheelPivots[0].rotation.y = -r.steer * 0.48;
      rig.wheelPivots[1].rotation.y = -r.steer * 0.48;
      rig.wheelSpinners.forEach((w) => {
        w.rotation.x = spinAngle;
      });

      // Rear tire drift smoke & spark juice when carving hard corners or drifting
      if ((this.mode === 'playing' || this.mode === 'replay') && r.driftIntensity > 0.3 && r.speed > 20) {
        this.driftSmokeAccum += dt;
        if (this.driftSmokeAccum >= 0.065 || r.isPlayer) {
          this.driftSmokeAccum = 0;
          const smokeLeft = roadToWorld(r.s - 1.05, r.lat - 0.85, 0.22);
          const smokeRight = roadToWorld(r.s - 1.05, r.lat + 0.85, 0.22);
          this.spawnSmokePuff(r.steer > 0 ? smokeLeft : smokeRight, 0.65 + r.driftIntensity * 0.35, 1, 0xe2e8f0);
          if (r.driftIntensity > 0.72) {
            this.spawnBurst(r.steer > 0 ? smokeLeft : smokeRight, r.driftCharge > 0.7 ? 0x38bdf8 : 0xf59e0b, 1);
          }
        }
      }

      // Flowing scarves/ribbons fluttering with speed
      rig.scarfMeshes.forEach((s, i) => {
        s.rotation.x = 0.08 + Math.sin(now * 16 + i * 1.4) * (0.06 + Math.min(0.24, r.speed * 0.004));
      });

      // Boost flame cones
      const flameOn = r.boostTimer > 0 || r.overdriveTimer > 0;
      rig.flameMeshes.forEach((f) => {
        f.visible = flameOn;
        if (flameOn) {
          const fl = 0.8 + Math.sin(now * 45) * 0.25;
          f.scale.set(fl, fl * 1.2, fl);
        }
      });

      // Character ability visual cues
      const shieldOn = r.shieldTimer > 0;
      rig.shieldMesh.visible = shieldOn;
      rig.shieldRingMesh.visible = shieldOn;
      if (shieldOn) {
        rig.shieldMesh.rotation.y += dt * 1.4;
        rig.shieldRingMesh.rotation.z -= dt * 2.6;
        rig.shieldRingMesh.rotation.x = Math.PI / 2 + Math.sin(now * 4) * 0.22;
      }

      rig.overdriveAuraMesh.visible = r.overdriveTimer > 0;
      if (r.overdriveTimer > 0 && Math.random() < 0.55) {
        const tailPos = roadToWorld(r.s - 1.5, r.lat, 0.48);
        this.spawnBurst(tailPos, 0xf59e0b, 1);
      }

      const empOn = r.empFlashTimer > 0;
      rig.empRingMesh.visible = empOn;
      rig.empDomeMesh.visible = empOn;
      if (empOn) {
        const progress = 1 - Math.max(0, Math.min(1, r.empFlashTimer / 0.78));
        const expand = 1 + progress * 10.5;
        rig.empRingMesh.scale.setScalar(expand);
        rig.empDomeMesh.scale.setScalar(1 + progress * 6.5);
        const domeMat = rig.empDomeMesh.material as THREE.MeshBasicMaterial;
        domeMat.opacity = Math.max(0, 0.36 * (1 - progress));
      }

      // Physically mounted held weapon prop behind roll hoop
      (Object.keys(rig.heldWeaponMeshes) as WeaponId[]).forEach((wKey) => {
        const prop = rig.heldWeaponMeshes[wKey];
        const show = r.heldWeapon === wKey;
        prop.visible = show;
        if (show) {
          prop.position.y = 1.48 + Math.sin(now * 5.2) * 0.05;
          if (wKey === 'shock' || wKey === 'oil') {
            prop.rotation.y = now * 1.9;
          }
        }
      });

      // Phase slip ghost transparency
      const isGhost = r.phaseTimer > 0;
      rig.bodyMaterials.forEach((mat) => {
        mat.transparent = isGhost;
        mat.opacity = isGhost ? 0.45 : 1.0;
        if (r.hitFlashTimer > 0) {
          mat.emissive.setHex(0xffffff);
          mat.emissiveIntensity = 0.65;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      });
    });
  }

  private stepParticles(dt: number): void {
    let any = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      any = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(p.size * ratio);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (any) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Expanding additive electric plasma shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      if (sw.age >= sw.duration) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = sw.age / sw.duration;
      const ease = 1 - Math.pow(1 - t, 3);
      sw.mesh.scale.setScalar(0.55 + ease * sw.maxScale);
      sw.mesh.rotation.z += dt * 1.4;
      const mat = sw.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.96 * (1 - t);
    }

    // Billboard fiery explosion blasts & volumetric billowing smoke puffs
    const stepPool = (pool: VfxSprite[], expandEasePower: number) => {
      for (let i = 0; i < pool.length; i++) {
        const s = pool[i];
        if (!s.active) continue;
        s.age += dt;
        if (s.age >= s.duration) {
          s.active = false;
          s.sprite.visible = false;
          continue;
        }
        const t = s.age / s.duration;
        const ease = 1 - Math.pow(1 - t, expandEasePower);
        s.vy -= s.gravity * dt;
        s.sprite.position.x += s.vx * dt;
        s.sprite.position.y += s.vy * dt;
        s.sprite.position.z += s.vz * dt;
        s.sprite.scale.setScalar(s.startScale + (s.endScale - s.startScale) * ease);
        const mat = s.sprite.material as THREE.SpriteMaterial;
        mat.rotation += s.rotSpeed * dt;
        mat.opacity = s.baseOpacity * (1 - t * t);
      }
    };
    stepPool(this.blastSprites, 3);
    stepPool(this.smokeSprites, 2);
  }

  private updateTitleCamera(dt: number): void {
    const pos = roadToWorld(START_S + 8.5, 0.4, 0.02);
    const orbitAngle = Math.sin(this.titleTime * 0.22) * 0.36;
    const dist = 11.2;
    _vecA.set(
      pos.x + Math.sin(orbitAngle + 0.58) * dist,
      pos.y + 3.6 + Math.sin(this.titleTime * 0.35) * 0.35,
      pos.z + Math.cos(orbitAngle + 0.58) * dist,
    );
    _vecB.set(pos.x + 1.2, pos.y + 0.85, pos.z - 8.5);
    if (!this.camInitialized) {
      this.camPos.copy(_vecA);
      this.camLook.copy(_vecB);
      this.camInitialized = true;
    } else {
      const k = 1 - Math.exp(-3.2 * dt);
      this.camPos.lerp(_vecA, k);
      this.camLook.lerp(_vecB, k);
    }
    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private updateGarageCamera(dt: number): void {
    const pos = roadToWorld(START_S + 8.5, 0.4, 0.02);
    const radius = 5.6;
    _vecA.set(
      pos.x + Math.sin(this.garageDragYaw) * radius,
      pos.y + 2.34,
      pos.z + Math.cos(this.garageDragYaw) * radius,
    );
    _vecB.set(pos.x, pos.y + 0.34, pos.z);
    if (!this.camInitialized) {
      this.camPos.copy(_vecA);
      this.camLook.copy(_vecB);
      this.camInitialized = true;
    } else {
      const k = 1 - Math.exp(-7 * dt);
      this.camPos.lerp(_vecA, k);
      this.camLook.lerp(_vecB, k);
    }
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private updateRaceCamera(dt: number, targetRacer?: RacerEntity): void {
    const player = targetRacer ?? this.racers.find((r) => r.isPlayer) ?? this.racers[0];
    if (!player) return;
    const sp = sampleTrack(player.s);
    const pPos = roadToWorld(player.s, player.lat, 0);
    const speedRatio = Math.min(1, player.speed / 36);
    const isBoosting = player.boostTimer > 0 || player.overdriveTimer > 0;

    // Spring-damped yaw swing, lateral chase offset, boom stretch & horizon roll/banking
    const desiredYaw = (player.headingOffset * 0.42 + player.steer * 0.24) * speedRatio;
    const desiredLatLag = -player.steer * (1.25 + player.driftIntensity * 0.95) * speedRatio;
    const desiredBoom = isBoosting ? 1.55 : player.bodyPitch > 0.02 ? -0.75 : 0;
    const desiredBank =
      this.cameraStyle === 'hood'
        ? -player.bodyRoll * 0.62 - player.steer * 0.045 * speedRatio
        : -player.steer * 0.068 * speedRatio - player.bodyRoll * 0.28;

    this.camYawLag += (desiredYaw - this.camYawLag) * (1 - Math.exp(-6.5 * dt));
    this.camLatLag += (desiredLatLag - this.camLatLag) * (1 - Math.exp(-5.8 * dt));
    this.camBoomLag += (desiredBoom - this.camBoomLag) * (1 - Math.exp(-4.8 * dt));
    this.camBankAngle += (Math.max(-0.1, Math.min(0.1, desiredBank)) - this.camBankAngle) * (1 - Math.exp(-6.8 * dt));

    let backDist = 7.9 + this.camBoomLag;
    let heightOff = 3.55;
    let lookAhead = 15.5;
    if (this.cameraStyle === 'far') {
      backDist = 11.4 + this.camBoomLag;
      heightOff = 5.05;
      lookAhead = 19.0;
    } else if (this.cameraStyle === 'hood') {
      backDist = -0.3;
      heightOff = 1.62 + player.bodyPitch * 0.9;
      lookAhead = 25.0;
    }

    // Rotate the track forward vector by camYawLag around track up vector for true 3D orbital follow
    const cosY = Math.cos(this.camYawLag);
    const sinY = Math.sin(this.camYawLag);
    const dirX = sp.tangent.x * cosY + sp.right.x * sinY;
    const dirY = sp.tangent.y * cosY + sp.right.y * sinY;
    const dirZ = sp.tangent.z * cosY + sp.right.z * sinY;
    const rightX = sp.right.x * cosY - sp.tangent.x * sinY;
    const rightY = sp.right.y * cosY - sp.tangent.y * sinY;
    const rightZ = sp.right.z * cosY - sp.tangent.z * sinY;

    const sideShift = this.cameraStyle === 'hood' ? 0 : this.camLatLag;
    const lookShift = player.steer * (this.cameraStyle === 'hood' ? 3.2 : 2.35) * speedRatio;

    _vecA.set(
      pPos.x - dirX * backDist + rightX * sideShift + sp.up.x * heightOff,
      pPos.y - dirY * backDist + rightY * sideShift + sp.up.y * heightOff,
      pPos.z - dirZ * backDist + rightZ * sideShift + sp.up.z * heightOff,
    );
    _vecB.set(
      pPos.x + dirX * lookAhead + rightX * lookShift + sp.up.x * (0.95 - player.bodyPitch * 1.4),
      pPos.y + dirY * lookAhead + rightY * lookShift + sp.up.y * (0.95 - player.bodyPitch * 1.4),
      pPos.z + dirZ * lookAhead + rightZ * lookShift + sp.up.z * (0.95 - player.bodyPitch * 1.4),
    );

    if (!this.camInitialized) {
      this.camPos.copy(_vecA);
      this.camLook.copy(_vecB);
      this.camInitialized = true;
    } else {
      const kPos = 1 - Math.exp(-(this.cameraStyle === 'hood' ? 18 : 9.2) * dt);
      const kLook = 1 - Math.exp(-(this.cameraStyle === 'hood' ? 18 : 11.2) * dt);
      this.camPos.lerp(_vecA, kPos);
      this.camLook.lerp(_vecB, kLook);
    }

    // Horizon banking via camera.up vector for visceral Forza/NFS cornering feel
    const sinB = Math.sin(this.camBankAngle);
    const cosB = Math.cos(this.camBankAngle);
    _vecC.set(
      sp.up.x * cosB + rightX * sinB,
      sp.up.y * cosB + rightY * sinB,
      sp.up.z * cosB + rightZ * sinB,
    ).normalize();
    this.camUp.lerp(_vecC, 1 - Math.exp(-8 * dt)).normalize();
    this.camera.up.copy(this.camUp);

    // Dynamic FOV kick with speed / boost
    const boostBonus = isBoosting ? 12 : 0;
    const targetFov = 62 + Math.min(11, (player.speed / 58) * 11) + boostBonus;
    this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-5.5 * dt));
    this.camera.updateProjectionMatrix();

    // Trauma squared decaying screen shake
    const shake = this.trauma * this.trauma * 0.52;
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shake,
      this.camPos.y + (Math.random() - 0.5) * shake,
      this.camPos.z + (Math.random() - 0.5) * shake,
    );
    this.camera.lookAt(this.camLook);
  }

  /**
   * 6 Need for Speed / Forza Horizon cinematic replay camera angles.
   */
  private updateReplayCamera(dt: number): void {
    const focus = this.racers[this.replayFocusIndex] ?? this.racers[0];
    if (!focus) return;

    const sub =
      this.replayCamera === 'cinematic'
        ? resolveCinematicSubCamera(this.replayTime)
        : this.replayCamera;

    if (sub !== this.replayLastSubCam) {
      this.replayLastSubCam = sub;
      this.camInitialized = false;
      this.replayTracksideS = focus.s + 66;
      this.replayTracksideSide = -this.replayTracksideSide;
    }

    if (sub === 'chase') {
      this.updateRaceCamera(dt, focus);
      return;
    }

    const sp = sampleTrack(focus.s);
    const pPos = roadToWorld(focus.s, focus.lat, 0);
    let targetFov = 54;
    let lerpRate = 7.5;

    if (sub === 'orbit') {
      // Sweeping low hero arc around the focused kart
      const ang = this.replayTime * 0.58 + 0.55;
      const dist = 7.2;
      _vecA.set(
        pPos.x + (sp.right.x * Math.sin(ang) + sp.tangent.x * Math.cos(ang)) * dist,
        pPos.y + 2.35 + Math.sin(this.replayTime * 0.9) * 0.4,
        pPos.z + (sp.right.z * Math.sin(ang) + sp.tangent.z * Math.cos(ang)) * dist,
      );
      _vecB.set(pPos.x, pPos.y + 0.85, pPos.z);
      targetFov = 50;
      lerpRate = 8.0;
    } else if (sub === 'trackside') {
      // Planted roadside broadcast TV camera ahead of the curve that auto-leapfrogs
      if (focus.s > this.replayTracksideS + 26 || focus.s < this.replayTracksideS - 110) {
        this.replayTracksideS = focus.s + 68;
        this.replayTracksideSide = -this.replayTracksideSide;
        this.camInitialized = false;
      }
      const cSp = sampleTrack(this.replayTracksideS);
      const latOffset = this.replayTracksideSide * (WALL_HALF_WIDTH + 4.8);
      const camWorld = roadToWorld(this.replayTracksideS, latOffset, 3.2);
      _vecA.set(camWorld.x, camWorld.y, camWorld.z);
      _vecB.set(pPos.x + cSp.tangent.x * 1.2, pPos.y + 0.95, pPos.z + cSp.tangent.z * 1.2);
      const dist = Math.hypot(_vecA.x - pPos.x, _vecA.z - pPos.z);
      // Dynamic broadcast telephoto zoom
      targetFov = Math.max(28, Math.min(58, 22 + dist * 0.52));
      lerpRate = 14.0;
    } else if (sub === 'heli') {
      // High sweeping alpine helicopter tracking shot overlooking the gorge
      const sweep = Math.sin(this.replayTime * 0.32) * 14;
      _vecA.set(
        pPos.x - sp.tangent.x * 22 + sp.right.x * (18 + sweep) + sp.up.x * 19,
        pPos.y - sp.tangent.y * 22 + sp.up.y * 19 + 4,
        pPos.z - sp.tangent.z * 22 + sp.right.z * (18 + sweep) + sp.up.z * 19,
      );
      _vecB.set(pPos.x + sp.tangent.x * 10, pPos.y + 0.6, pPos.z + sp.tangent.z * 10);
      targetFov = 58;
      lerpRate = 3.8;
    } else {
      // 'wheel': dramatic low tarmac fender-cam skimming next to spinning rear tire & exhaust
      const side = focus.steer >= 0 ? -1.95 : 1.95;
      _vecA.set(
        pPos.x - sp.tangent.x * 2.8 + sp.right.x * side + sp.up.x * 0.78,
        pPos.y - sp.tangent.y * 2.8 + sp.right.y * side + sp.up.y * 0.78,
        pPos.z - sp.tangent.z * 2.8 + sp.right.z * side + sp.up.z * 0.78,
      );
      _vecB.set(
        pPos.x + sp.tangent.x * 14 + sp.up.x * 0.55,
        pPos.y + sp.tangent.y * 14 + sp.up.y * 0.55,
        pPos.z + sp.tangent.z * 14 + sp.up.z * 0.55,
      );
      targetFov = 70;
      lerpRate = 12.0;
    }

    if (!this.camInitialized) {
      this.camPos.copy(_vecA);
      this.camLook.copy(_vecB);
      this.camInitialized = true;
    } else {
      const k = 1 - Math.exp(-lerpRate * dt);
      this.camPos.lerp(_vecA, k);
      this.camLook.lerp(_vecB, k);
    }

    // Keep replay horizon level on broadcast/aerial cameras (slight tilt on low wheel cam!)
    const wheelTilt = sub === 'wheel' ? -focus.steer * 0.08 : 0;
    const sinW = Math.sin(wheelTilt);
    const cosW = Math.cos(wheelTilt);
    _vecC.set(sp.right.x * sinW, cosW, sp.right.z * sinW).normalize();
    this.camUp.lerp(_vecC, 1 - Math.exp(-8 * dt)).normalize();
    this.camera.up.copy(this.camUp);

    this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private emitHud(): void {
    const player = this.racers.find((r) => r.isPlayer) ?? this.racers[0];
    const def = getCharacter(player?.customization.characterId ?? this.customization.characterId);
    const abilityActiveLabel = player
      ? player.overdriveTimer > 0
        ? 'OVERDRIVE'
        : player.shieldTimer > 0
          ? 'AEGIS SHIELD'
          : player.phaseTimer > 0
            ? 'PHASE SLIP'
            : player.magnetTimer > 0
              ? 'VOLT TETHER'
              : player.afterburnTimer > 0
                ? 'CINDER TRAIL'
                : player.stabilizeTimer > 0
                  ? 'APEX GRIP'
                  : player.mirageTimer > 0
                    ? 'FROST DECOY'
                    : null
      : null;

    const standings = [...this.racers]
      .sort((a, b) => a.rank - b.rank)
      .map((r) => ({
        id: r.id,
        name: r.name,
        characterId: r.customization.characterId,
        rank: r.rank,
        finishTime: r.finishTime,
        isPlayer: r.isPlayer,
        hitsLanded: r.hitsLanded,
      }));

    const minimapRacers = this.racers.map((r) => {
      const p = roadToWorld(r.s, r.lat, 0);
      return {
        id: r.id,
        x: p.x,
        z: p.z,
        isPlayer: r.isPlayer,
        color: getCharacter(r.customization.characterId).accentColor,
      };
    });

    this.callbacks.onHudUpdate({
      mode: this.mode,
      speedKmh: player ? Math.round(player.speed * 3.6) : 0,
      rank: player?.rank ?? 1,
      totalRacers: Math.max(1, this.racers.length),
      progressPct: player ? Math.round(getProgressPercent(player.s)) : 0,
      raceTime: this.raceTime,
      countdown: Math.max(0, Math.ceil(this.countdownTimer)),
      heldWeapon: player?.heldWeapon ?? null,
      abilityCooldown: player?.abilityCooldown ?? 0,
      abilityMaxCooldown: def.abilityCooldown,
      abilityActiveLabel,
      topSpeedKmh: player?.topSpeedKmh ?? 0,
      hitsLanded: player?.hitsLanded ?? 0,
      muted: this.audio.isMuted(),
      cameraStyle: this.cameraStyle,
      isMultiplayer: this.isMultiplayer,
      currentMapId: this.currentMapId,
      standings,
      minimapRacers,
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
      pickupReveal:
        this.pickupRevealWeapon && this.pickupRevealTimer > 0
          ? { weaponId: this.pickupRevealWeapon, remaining: this.pickupRevealTimer }
          : null,
      hasReplay: this.hasReplay(),
      replayTime: this.replayTime,
      replayDuration: this.lastReplay?.duration ?? 0,
      replayPlaying: this.replayPlaying,
      replaySpeed: this.replaySpeed,
      replayCamera: this.replayCamera,
      replayActiveCamera:
        this.replayCamera === 'cinematic'
          ? resolveCinematicSubCamera(this.replayTime)
          : this.replayCamera,
      replayFocusIndex: this.replayFocusIndex,
      replayRacers: this.racers.map((r) => ({ name: r.name, isPlayer: r.isPlayer })),
    });
  }

  /**
   * Renders crisp studio front-3/4 thumbnails of every playable character's real 3D kart model
   * through the existing WebGL context (zero extra contexts) into cached PNG data URLs.
   */
  public captureKartThumbnails(force = false): Record<string, string> {
    if (this.destroyed) return {};
    if (!force && this.kartThumbCache.size >= CHARACTERS.length) {
      return Object.fromEntries(this.kartThumbCache);
    }
    const width = 280;
    const height = 176;
    let rt: THREE.WebGLRenderTarget | null = null;
    try {
      rt = new THREE.WebGLRenderTarget(width, height, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
      });

      const thumbScene = new THREE.Scene();
      thumbScene.background = new THREE.Color('#111926');
      thumbScene.environment = this.scene.environment;
      thumbScene.environmentIntensity = 0.92;

      // Crisp automotive pit-studio lighting
      thumbScene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95));
      const key = new THREE.DirectionalLight(0xfff4dd, 2.3);
      key.position.set(-4.5, 6.2, -5.5);
      thumbScene.add(key);
      const rim = new THREE.DirectionalLight(0x7dd3fc, 1.15);
      rim.position.set(5.0, 3.8, 4.5);
      thumbScene.add(rim);

      // Subtle glossy dark slate pit floor plane
      const floorGeo = new THREE.CircleGeometry(12, 36);
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0x1c2533,
        roughness: 0.42,
        metalness: 0.35,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.01;
      thumbScene.add(floor);

      const cam = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
      cam.position.set(-3.32, 1.92, -4.48);
      cam.lookAt(0, 0.72, -0.05);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        floorGeo.dispose();
        floorMat.dispose();
        rt.dispose();
        return {};
      }

      const pixels = new Uint8Array(width * height * 4);
      const imgData = ctx.createImageData(width, height);

      // Linear -> sRGB byte LUT (render targets hold linear values in Three.js)
      const srgbLut = new Uint8Array(256);
      for (let i = 0; i < 256; i++) {
        const l = i / 255;
        const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
        srgbLut[i] = Math.min(255, Math.max(0, Math.round(s * 255)));
      }

      const prevTarget = this.renderer.getRenderTarget();
      const prevShadow = this.renderer.shadowMap.enabled;
      const prevExposure = this.renderer.toneMappingExposure;
      this.renderer.shadowMap.enabled = false;
      this.renderer.toneMappingExposure = 1.2;

      for (const ch of CHARACTERS) {
        const rig = buildKartRig(
          {
            characterId: ch.id,
            paintId: ch.defaultPaint,
            wheelStyle: 'aero',
            spoilerStyle: 'twin',
            exhaustStyle: 'quad',
            trimStyle: 'stripe',
          },
          {
            carbonMap: this.textures.carbonMap,
            tireTreadMap: this.textures.tireTreadMap,
            suitFabricMap: this.textures.suitFabricMap,
            brushedMetalMap: this.textures.brushedMetalMap,
            contactShadowMap: this.textures.contactShadowMap,
          },
        );
        thumbScene.add(rig.root);

        this.renderer.setRenderTarget(rt);
        this.renderer.clear();
        this.renderer.render(thumbScene, cam);
        this.renderer.readRenderTargetPixels(rt, 0, 0, width, height, pixels);

        // Flip Y from WebGL origin (bottom-left) to canvas origin (top-left) + sRGB gamma
        const dst = imgData.data;
        for (let y = 0; y < height; y++) {
          const srcRow = (height - 1 - y) * width * 4;
          const dstRow = y * width * 4;
          for (let x = 0; x < width * 4; x += 4) {
            dst[dstRow + x] = srgbLut[pixels[srcRow + x]];
            dst[dstRow + x + 1] = srgbLut[pixels[srcRow + x + 1]];
            dst[dstRow + x + 2] = srgbLut[pixels[srcRow + x + 2]];
            dst[dstRow + x + 3] = 255;
          }
        }
        ctx.putImageData(imgData, 0, 0);
        this.kartThumbCache.set(ch.id, canvas.toDataURL('image/png'));

        thumbScene.remove(rig.root);
        rig.dispose();
      }

      this.renderer.setRenderTarget(prevTarget);
      this.renderer.shadowMap.enabled = prevShadow;
      this.renderer.toneMappingExposure = prevExposure;

      floorGeo.dispose();
      floorMat.dispose();
      rt.dispose();
      return Object.fromEntries(this.kartThumbCache);
    } catch {
      rt?.dispose();
      return {};
    }
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    this.clearRaceActors();
    if (this.showcaseRig) {
      this.showcaseRig.dispose();
      this.showcaseRig = null;
    }
    this.blastSprites.forEach((s) => {
      this.scene.remove(s.sprite);
      (s.sprite.material as THREE.SpriteMaterial).dispose();
    });
    this.blastSprites = [];
    this.smokeSprites.forEach((s) => {
      this.scene.remove(s.sprite);
      (s.sprite.material as THREE.SpriteMaterial).dispose();
    });
    this.smokeSprites = [];
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
