import { AttackRounds, aimRound, type Shot, type RoundKind } from './attackRounds';
import { TACTICS } from './catalog';
import { clearSalvoArc, decoyLane, inSight, type TacticEvent } from './tactics';
import { TacticRunner } from './tacticRunner';
import { BANK_TIME, CombatFlight, FLIGHT_COLOR, FLIGHT_LIFE, type FlightEvent } from './combatFlight';
import { RaceEffects, racePixelRatio, speedBlur } from './raceEffects';
import { electricArcStreaks, impactStreaks } from './combatVisuals';
import { GridIntro } from './gridIntro';
import { gridDuration, LIGHTS_SECONDS } from './gridTiming';
import * as THREE from 'three';
import { generateBiomeEnvironmentTexture } from './biomeEnvironment';
import {
  createFocusUniformState,
  loadFocusQuality,
  saveFocusQuality,
  updateFocusUniforms,
  type FocusQualityTier,
  type InFocusUniformState,
} from './inFocusShader';
import { updateFocusSceneryLodTier } from './focusScenery';
import {
  CHARACTERS,
  PAINTS,
  WEAPONS,
  getCharacter,
  getWeapon,
  type AbilityId,
  type KartCustomization,
  type WeaponId,
} from './catalog';
import { CUE_SECONDS, type AbilityCue } from './abilityEffects';
import { GameAudio, type SpatialAudioOptions } from './audio';
import { CRASH_PROFILES, computeCrashPose, type CombatHitKind } from './crash';
import {
  COMBAT_FEED_TTL_SEC,
  formatImpactVerb,
  formatWeaponOrAbilityLabel,
  pruneCombatFeed,
  pushCombatFeedItem,
  type CombatBroadcastSource,
  type CombatFeedItem,
} from './combatFeed';
import { updateJets } from './jetPlume';
import { updateKartWheels } from './kartMotion';
import { upgradeBannerAtlasWithThumbnails } from './tracksideSigns';
import { animateDriver } from './driverAnimation';
import { DriverDirector } from './driverDirector';
import { type GestureEvent } from './gestures';
import { computeSpatialCue, type SpatialDirection, type SpatialVec3 } from './spatialAudio';
import { VOICE_PROFILES, VoiceDirector, type SpeechCategory, type VoiceCallout } from './voices';
import { RaceCamera, type CameraComfort } from './raceCamera';
import { RACE_TUNING, REAR_SEAT } from './raceTuning';
import { pickupScale } from './pickupPresentation';
import { buildKartRig, type KartRig } from './kartModel';
import {
  activateCharacterAbility,
  applyHitToRacer,
  applyDiscDrag,
  applyRocketFlip,
  computeRanks,
  createRacerEntity,
  getProgressPercent,
  pickRocketTargets,
  resolveKartCollisions,
  stepLoftedRocketFlight,
  stepRacerPhysics,
  type ControlInput,
  type RacerEntity,
} from './physics';
import type { PlayerLobbyInfo, RacerSyncState, WorldHazardEvent } from './protocol';
import { TUTORIAL_DRILLS, type TutorialFormation, type TutorialHudState } from './tutorial';
import {
  REPLAY_CAMERAS,
  ReplayRecorder,
  computeActiveReplayEntities,
  computeReplayCrateRespawns,
  extractReplayMissiles,
  loadReplayFromStorage,
  resolveCinematicSubCamera,
  sampleReplayFrame,
  saveReplayToStorage,
  type ReplayCameraMode,
  type ReplayData,
  type ReplayEvent,
  type ReplayMissileMeta,
  type ReplayVoiceEvent,
} from './replay';
import {
  MAPS,
  availableMaps,
  newYearEdition,
  getActiveObstacleLat,
  getObstacleEruptionIntensity,
  loadSelectedMap,
  saveSelectedMap,
  type MapId,
} from './maps';
import {
  captureMapThumbnail,
  captureWeaponAndAbilityThumbnails as renderWeaponAndAbilityThumbnails,
} from './studioThumbnails';
import {
  createProceduralTextures,
  type ProceduralTexturePack,
} from './textures';
import { BOOST_PADS, FINISH_S, PROJECTILE_LIMIT, START_S, WALL_HALF_WIDTH, WEAPON_CRATES, roadToWorld, sampleTrack } from './trackMath';
import { buildWorldByMapId } from './themedWorlds';
import type { WorldHandles } from './worldBuilder';

export type EngineMode = 'title' | 'garage' | 'lobby' | 'intro' | 'countdown' | 'playing' | 'paused' | 'gameover' | 'replay';
export type CameraStyle = 'chase' | 'far' | 'hood';

export interface HudSnapshot {
  mode: EngineMode;
  speedKmh: number;
  rank: number;
  totalRacers: number;
  progressPct: number;
  raceTime: number;
  countdown: number;
  gridIndex: number;
  heldWeapon: WeaponId | null;
  abilityCooldown: number;
  abilityMaxCooldown: number;
  abilityActiveLabel: string | null;
  itemStatus?: string;
  abilityCue: AbilityCue | null;
  topSpeedKmh: number;
  hitsLanded: number;
  muted: boolean;
  voicesEnabled: boolean;
  bgmEnabled: boolean;
  comfort: CameraComfort;
  focusQuality: FocusQualityTier;
  driverReaction: string | null;
  voiceCallout: {
    racerId: string;
    racerName: string;
    text: string;
    color: string;
    isPlayer: boolean;
    category: SpeechCategory;
    direction?: SpatialDirection;
  } | null;
  boosting: boolean;
  cameraStyle: CameraStyle;
  isMultiplayer: boolean;
  currentMapId: MapId;
  edition: number;
  standings: Array<{
    id: string;
    name: string;
    characterId: KartCustomization['characterId'];
    rank: number;
    finishTime: number | null;
    isPlayer: boolean;
    hitsLanded: number;
  }>;
  minimapRacers: Array<{ id: string; x: number; z: number; isPlayer: boolean; color: string }>;
  bannerText: string | null;
  bannerTone: 'info' | 'boost' | 'hit' | 'warn';
  combatFeed: CombatFeedItem[];
  pickupReveal: { weaponId: WeaponId; remaining: number } | null;
  tutorial: TutorialHudState | null;
  hasReplay: boolean;
  replayTime: number;
  replayDuration: number;
  replayPlaying: boolean;
  replaySpeed: number;
  replayCamera: ReplayCameraMode;
  replayActiveCamera: ReplayCameraMode;
  replayFocusIndex: number;
  replayRacers: Array<{ name: string; isPlayer: boolean }>;
  replayMissiles: ReplayMissileMeta[];
  replayActiveMissileId: string | null;
}

interface ActiveRocket {
  committed?: number;
  diverted?: boolean;
  eventId: string;
  ownerId: string;
  targetId: string | null;
  s: number;
  lat: number;
  y: number;
  startY: number;
  cruiseAlt: number;
  pitchAngle: number;
  age: number;
  speed: number;
  ttl: number;
  spinAngle: number;
  mesh: THREE.Group;
  spinGroup: THREE.Group;
  flameGroup: THREE.Group;
}

interface ActiveOil {
  eventId: string;
  ownerId: string;
  kind: 'oil' | 'ice' | 'mine' | 'caltrop' | 'napalm';
  s: number;
  lat: number;
  ttl: number;
  mesh: THREE.Object3D;
  pulseCore?: THREE.Mesh;
  pulseRing?: THREE.Mesh;
  age: number;
}

interface ActiveSawblade {
  eventId: string;
  ownerId: string;
  s: number;
  lat: number;
  speed: number;
  latVel: number;
  ttl: number;
  bounced: boolean;
  mesh: THREE.Group;
}

interface ActiveMortar {
  eventId: string;
  ownerId: string;
  startS: number;
  targetS: number;
  startLat: number;
  targetLat: number;
  age: number;
  flightDuration: number;
  shellMesh: THREE.Mesh;
  reticleMesh: THREE.Mesh;
}

interface ActiveHarpoon {
  ownerId: string;
  targetId: string;
  ttl: number;
  mesh: THREE.Mesh;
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

interface ImpactSpray {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
  maxScale: number;
}

interface SonicWavePulse {
  group: THREE.Group;
  forward: THREE.Vector3;
  age: number;
  duration: number;
  maxScale: number;
}

interface ElectricArcPulse {
  group: THREE.Group;
  age: number;
  duration: number;
  maxScale: number;
}

function disposeObject3D(root: THREE.Object3D): void {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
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
  onLoading?: (loaded: number, total: number) => void;
  onHudUpdate: (snap: HudSnapshot) => void;
  onEmitGesture?: (event: GestureEvent) => void;
  onEmitState?: (state: RacerSyncState) => void;
  onEmitEvent?: (event: WorldHazardEvent) => void;
  onEmitPickup?: (crateIndex: number) => void;
  onEmitHit?: (targetId: string, kind: CombatHitKind, eventId: string) => void;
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
  private edition = newYearEdition();
  private focusQuality: FocusQualityTier;
  private focusUniforms: InFocusUniformState;
  private pmremCache = new Map<MapId, THREE.Texture>();
  private elapsedFocusTime = 0;
  private world: WorldHandles;
  private currentMapId: MapId = loadSelectedMap();
  private obstacleCooldowns = new Map<string, number>();
  private audio = new GameAudio();

  private isSoftwareGl: boolean;
  private effects?: RaceEffects;
  private frameId = 0;
  private lastTimestamp = 0;
  private destroyed = false;

  private mode: EngineMode = 'title';
  private raceCameraController = new RaceCamera();
  private driverDirector = new DriverDirector();
  private voiceDirector = new VoiceDirector();
  private activeVoiceCallout: HudSnapshot['voiceCallout'] = null;
  private voiceCalloutTimer = 0;
  private prevPlayerRank = 1;
  private comfort: CameraComfort = { reducedMotion: false, stableHorizon: true, shake: true };
  private motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  private onMotionChange = () => { this.comfort.reducedMotion = this.motionQuery.matches; };
  private cameraStyle: CameraStyle = 'chase';
  private customization: KartCustomization;
  private playerId = 'local-player';
  private playerName = 'Player';
  private isMultiplayer = false;
  private remoteStateMap = new Map<string, RacerSyncState>();

  private racers: RacerEntity[] = [];
  private rigs = new Map<string, KartRig>();
  readonly modelsReady: Promise<void>;
  private started = false;
  private showcaseRig: KartRig | null = null;

  private rockets: ActiveRocket[] = [];
  private rounds: AttackRounds;
  private tactics: TacticRunner;
  private flights = new Map<string, CombatFlight>();
  private oils: ActiveOil[] = [];
  private sawblades: ActiveSawblade[] = [];
  private mortars: ActiveMortar[] = [];
  private harpoons: ActiveHarpoon[] = [];
  private shockwaves: ImpactSpray[] = [];
  private sonicWaves: SonicWavePulse[] = [];
  private electricArcs: ElectricArcPulse[] = [];
  private blastSprites: VfxSprite[] = [];
  private smokeSprites: VfxSprite[] = [];
  private blastCursor = 0;
  private smokeCursor = 0;
  private kartThumbCache = new Map<string, string>();
  private weaponThumbCache = new Map<string, string>();
  private abilityThumbCache = new Map<string, string>();
  private mapThumbCache = new Map<MapId, string>();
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
  private grid: GridIntro | null = null;
  private gridIndex = -1;
  private gridStartedAt = 0;
  private titleTime = 0;
  private hudEmitAccum = 0;
  private netEmitAccum = 0;
  private hitstopTimer = 0;
  private trauma = 0;

  // Interactive Mock-Race Proving Ground state
  private tutorialActive = false;
  private tutorialDrillIndex = 0;
  private tutorialActionTriggered = false;
  private tutorialDwellTimer = 0;
  private tutorialCompleted = false;
  private tutorialSavedCustom: KartCustomization | null = null;
  private bannerText: string | null = null;
  private bannerTone: 'info' | 'boost' | 'hit' | 'warn' = 'info';
  private bannerTimer = 0;
  private abilityCue: AbilityCue | null = null;
  private combatFeed: CombatFeedItem[] = [];
  private pickupRevealWeapon: WeaponId | null = null;
  private pickupRevealTimer = 0;

  // Camera smoothing & true 3D TPP spring dynamics
  private camPos = new THREE.Vector3(0, 152, 22);
  private camLook = new THREE.Vector3(0, 146, -18);
  private camUp = new THREE.Vector3(0, 1, 0);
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
  private replayPrevVoiceCursor = 0;
  private replayTracksideS = 80;
  private replayTracksideSide = 1;
  private replayReturnMode: 'title' | 'gameover' = 'title';
  private replayMissiles: ReplayMissileMeta[] = [];
  private replayMissileEventId: string | null = null;
  private replayMissileImpactHold: {
    eventId: string;
    s: number;
    lat: number;
    elapsed: number;
    duration: number;
  } | null = null;
  private cornerSmokeAccum = 0;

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
    this.onMotionChange();
    this.motionQuery.addEventListener('change', this.onMotionChange);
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
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.rounds = new AttackRounds(this.scene, (id, kind) => this.rigs.get(id)?.heldWeaponMeshes[kind]);
    this.scene.background = new THREE.Color('#6b97bf');
    this.scene.fog = new THREE.FogExp2('#dccdb8', 0.00042);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 14000);

    this.focusQuality = loadFocusQuality(this.isSoftwareGl ? 'low' : 'balanced');
    this.focusUniforms = createFocusUniformState(this.focusQuality);
    this.applyBiomeEnvironment(this.currentMapId);

    // Warm golden-hour key light + balanced alpine sky/ground HemisphereLight fill + subtle rim
    this.hemiLight = new THREE.HemisphereLight(0xaad2f5, 0x3b482e, 0.62);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffeed0, 1.95);
    this.dirLight.position.set(120, 210, -80);
    this.dirLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.isSoftwareGl ? 1024 : 2048;
    this.dirLight.shadow.mapSize.set(shadowSize, shadowSize);
    const d = 38;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.camera.near = 10;
    this.dirLight.shadow.camera.far = 360;
    this.dirLight.shadow.bias = -0.0004;
    this.dirLight.shadow.normalBias = 0.02;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9ecbff, 0.6);
    this.rimLight.position.set(-80, 120, 120);
    this.scene.add(this.rimLight);

    // Build textures & initial themed track world
    const manager = new THREE.LoadingManager();
    const assets = new Promise<void>((resolve, reject) => {
      const failed: string[] = [];
      manager.onProgress = (_, loaded, total) => {
        if (!this.destroyed) callbacks.onLoading?.(loaded, total);
      };
      manager.onError = url => failed.push(url);
      manager.onLoad = () => {
        if (failed.length) reject(new Error('Missing game assets ' + failed.join(', ')));
        else resolve();
      };
    });
    // Register every download synchronously before the first completion callback.
    this.textures = createProceduralTextures(this.renderer, manager);
    this.tactics = new TacticRunner(this.scene, this.textures, {
      send: event => this.publishTactic(event),
      feedback: (event, owner, target, blocked) => this.tacticFeedback(event, owner, target, blocked),
      warn: text => this.showBanner(text, 'warn', .9),
    });
    this.world = buildWorldByMapId(this.currentMapId, this.textures, this.focusUniforms, this.focusQuality, this.edition);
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
    for (let i = 0; i < 144; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.rocketSmokeMap,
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

    this.modelsReady = Promise.all([assets, this.textures.treeLibrary.prepare(this.currentMapId)]).then(async () => {
      // Give the splash a paint before constructing the skinned crew and weapon rigs.
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (this.destroyed) return;
      this.rebuildShowcaseKart();
      this.updateShowcasePlacement();
      const thumbs = this.captureKartThumbnails();
      await upgradeBannerAtlasWithThumbnails(this.textures.bannerAtlasMap, thumbs);
      if (this.destroyed) return;
      for (const map of Object.values(this.textures.abilityMaps)) this.renderer.initTexture(map);
      for (const map of Object.values(this.textures.weaponMaps)) this.renderer.initTexture(map);
      if (!this.isSoftwareGl) await this.renderer.compileAsync(this.scene, this.camera);
      if (this.destroyed) return;
      this.lastTimestamp = performance.now();
      this.tick();
      this.started = true;
      this.emitHud();
    });
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const ratio = racePixelRatio(w, h, window.devicePixelRatio || 1, this.isSoftwareGl ? 'low' : this.focusQuality);
    this.renderer.setPixelRatio(this.isSoftwareGl ? Math.min(1, ratio) : ratio);
    this.renderer.setSize(w, h, false);
    const hdr = this.renderer.extensions.has('EXT_color_buffer_float') || this.renderer.extensions.has('EXT_color_buffer_half_float');
    if (hdr && !this.isSoftwareGl && this.focusQuality !== 'low') {
      this.effects ??= new RaceEffects();
    } else {
      this.effects?.dispose();
      this.effects = undefined;
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.started) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (e.defaultPrevented || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement | null)?.closest('[role=dialog], [contenteditable=true]')) return;
    if (['Space', 'Enter'].includes(e.code) && (e.target as HTMLElement | null)?.closest('button, a, summary')) return;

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
      } else if (e.code === 'KeyN') {
        this.focusReplayMissile();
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
    this.clearTutorialSession(true);
    if (newMode === 'title') {
      const selection = this.mode === 'replay' ? loadSelectedMap() : this.currentMapId;
      this.setMap(selection === 'horizon' && !newYearEdition() ? 'pinecrest' : selection, false);
    }
    this.mode = newMode;
    this.keys.clear();
    if (newMode === 'title' || newMode === 'garage' || newMode === 'lobby') {
      this.clearRaceActors();
      this.rebuildShowcaseKart();
      this.updateShowcasePlacement();
      this.audio.updateEngine(0, false, false);
      this.audio.updateRivalEngine(0, false, false);
      this.audio.setRaceBgmActive(false);
      this.audio.stopVoices();
      this.audio.stopAllMissileScreeches();
      this.activeVoiceCallout = null;
      this.voiceCalloutTimer = 0;
      this.camInitialized = false;
      this.camUp.set(0, 1, 0);
      this.camera.up.set(0, 1, 0);
    }
    this.emitHud();
  }

  public hasReplay(): boolean {
    return this.lastReplay !== null || this.replayRecorder.hasFrames();
  }

  public startReplay(returnMode: 'title' | 'gameover' = 'title'): boolean {
    this.audio.unlock();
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
    this.setMap(data.mapId ?? 'pinecrest', false, data.edition ?? 0);
    this.clearRaceActors();
    this.hideShowcaseKart();
    this.resetWorldObjects();
    this.audio.updateEngine(0, false, false);
    this.audio.updateRivalEngine(0, false, false);
    this.activeVoiceCallout = null;
    this.voiceCalloutTimer = 0;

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
    this.replayPrevVoiceCursor = 0;
    this.replayMissiles = extractReplayMissiles(data);
    this.replayMissileEventId = null;
    this.replayMissileImpactHold = null;
    this.replayTracksideS = (data.frames[0]?.racers[this.replayFocusIndex]?.s ?? START_S) + 65;
    this.replayTracksideSide = 1;
    this.camInitialized = false;
    this.audio.setRaceBgmActive(true);
    this.mode = 'replay';

    this.applyReplayPose(0);
    this.syncRacerTransforms(0.016);
    this.emitHud();
    return true;
  }

  public stopReplay(): void {
    if (this.mode !== 'replay') return;
    this.audio.updateEngine(0, false, false);
    this.audio.updateRivalEngine(0, false, false);
    this.audio.setRaceBgmActive(false);
    this.audio.stopVoices();
    this.audio.stopAllMissileScreeches();
    this.activeVoiceCallout = null;
    this.voiceCalloutTimer = 0;
    this.replayMissiles = [];
    this.replayMissileEventId = null;
    this.replayMissileImpactHold = null;
    this.camInitialized = false;
    this.camUp.set(0, 1, 0);
    this.camera.up.set(0, 1, 0);
    this.setMode(this.replayReturnMode === 'gameover' ? 'title' : this.replayReturnMode);
  }

  public setReplayPlaying(playing: boolean): void {
    if (playing) this.audio.unlock();
    this.replayPlaying = playing;
    if (this.mode === 'replay') {
      this.audio.setRaceBgmActive(playing);
      if (!playing) {
        this.audio.updateEngine(0, false, false);
        this.audio.updateRivalEngine(0, false, false);
        this.audio.stopAllMissileScreeches();
      }
    }
    this.emitHud();
  }

  public setReplaySpeed(speed: number): void {
    this.replaySpeed = Math.max(0.25, Math.min(2, speed));
    this.emitHud();
  }

  public setReplayCamera(cam: ReplayCameraMode): void {
    this.replayMissileImpactHold = null;
    if (cam === 'missile') {
      if (this.rockets.length > 0) {
        const active =
          (this.replayMissileEventId
            ? this.rockets.find((r) => r.eventId === this.replayMissileEventId)
            : null) ?? this.rockets[0];
        this.replayMissileEventId = active.eventId;
      } else if (this.replayMissiles.length > 0) {
        const next =
          this.replayMissiles.find((m) => m.endT > this.replayTime) ?? this.replayMissiles[0];
        this.focusReplayMissile(next.eventId);
        return;
      }
    }
    this.replayCamera = cam;
    this.camInitialized = false;
    const focus = this.racers[this.replayFocusIndex] ?? this.racers[0];
    if (focus) {
      this.replayTracksideS = focus.s + 66;
      this.replayTracksideSide = -this.replayTracksideSide;
    }
    this.emitHud();
  }

  /** Attaches replay camera directly to a fired match missile (seeking to its launch if needed). */
  public focusReplayMissile(eventId?: string): void {
    if (!this.lastReplay || this.replayMissiles.length === 0) return;
    const chosen = eventId
      ? this.replayMissiles.find((m) => m.eventId === eventId)
      : (this.replayMissiles.find((m) => m.launchT > this.replayTime + 0.08) ??
        this.replayMissiles[0]);
    if (!chosen) return;

    this.replayMissileEventId = chosen.eventId;
    this.replayMissileImpactHold = null;
    this.replayCamera = 'missile';
    this.replayPlaying = true;
    this.audio.unlock();
    this.audio.setRaceBgmActive(true);
    this.seekReplay(Math.max(0, chosen.launchT - 0.04));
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
    const voices = data.voices ?? [];
    this.replayPrevVoiceCursor = voices.findIndex((v) => v.t > this.replayTime);
    if (this.replayPrevVoiceCursor < 0) this.replayPrevVoiceCursor = voices.length;
    this.activeVoiceCallout = null;
    this.voiceCalloutTimer = 0;
    this.replayMissileImpactHold = null;

    this.clearTransientCombatActors();
    this.reconstructReplayWorldState(data, this.replayTime);

    const focus = this.racers[this.replayFocusIndex] ?? this.racers[0];
    if (focus) {
      this.applyReplayPose(this.replayTime);
      this.stepFlights(this.replayTime, true);
      this.stepTactics(true);
      this.stepRounds(true);
      this.syncRacerTransforms(0);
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
      r.cornerIntensity = f.driftIntensity;
      r.crash = f.crash ?? null;
      r.spinTimer = f.spinTimer;
      r.flipTimer = f.flipTimer;
      r.flipDuration = f.flipDuration;
      r.boostTimer = f.boostTimer;
      r.ramPlowTimer = f.ramPlowTimer;
      r.shieldTimer = f.shieldTimer;
      r.phaseTimer = f.phaseTimer;
      r.napalmTimer = f.napalmTimer;
      r.empFlashTimer = f.empFlashTimer;
      r.gatlingTimer = f.gatlingTimer ?? 0;
      r.harpoonTimer = f.harpoonTimer ?? 0;
      r.heldWeapon = f.heldWeapon;
      r.nitroReserve = f.nitroReserve ?? false;
      r.weaponAnimTimer = f.weaponAnimTimer ?? 0;
      r.weaponAnimKind = f.weaponAnimKind ?? null;
      r.distanceTraveled = f.distanceTraveled;
      r.rank = f.rank;
    });
  }

  private getReplaySpatialContext(sourceId?: string): {
    sub: Exclude<ReplayCameraMode, 'cinematic'>;
    focus: RacerEntity | undefined;
    isFocused: boolean;
    useDirect: boolean;
    spatialOpts: { maxDistance: number; minGain: number };
  } {
    const sub =
      this.replayCamera === 'cinematic'
        ? resolveCinematicSubCamera(this.replayTime)
        : this.replayCamera;
    const focus = this.racers[this.replayFocusIndex] ?? this.racers[0];
    const isFocused = Boolean(sourceId && focus?.id === sourceId);
    const useDirect = isFocused && sub === 'chase';
    const spatialOpts =
      sub === 'chase' || sub === 'wheel'
        ? { maxDistance: 110, minGain: isFocused ? 0.35 : 0 }
        : { maxDistance: 170, minGain: isFocused ? 0.32 : 0.1 };
    return { sub, focus, isFocused, useDirect, spatialOpts };
  }

  private reconstructReplayWorldState(data: ReplayData, targetSec: number): void {
    this.resetWorldObjects();
    const crateRespawns = computeReplayCrateRespawns(
      data.events,
      targetSec,
      RACE_TUNING.pickupRespawn,
    );
    crateRespawns.forEach((respawnAt, crateIndex) => {
      const crate = this.world.crates[crateIndex];
      if (crate) {
        crate.respawnAt = respawnAt;
        crate.beacon.visible = false;
      }
    });

    for (const event of data.events) {
      if (event.t > targetSec) break;
      if (event.kind === 'round' && event.round && event.eventId && event.ownerId && targetSec - event.t < .8) {
        this.rounds.add({ ...event, round: event.round, eventId: event.eventId, ownerId: event.ownerId }, event.t, this.isAirMap() ? .9 : 0);
      }
      if (event.kind === 'impact' && event.eventId) this.rounds.remove(event.eventId);
      if (event.flight?.missileId) this.tactics.remove(event.flight.missileId);
      if (event.action?.phase === 'deflect' && event.action.reference) {
        this.tactics.remove(event.action.reference);
        this.removeFlight(event.action.reference);
      }
      if (event.kind === 'impact' && !event.intermediate && event.eventId) this.tactics.remove(event.eventId);
      if (event.action && targetSec - event.t <= 9.1) this.tactics.apply(event.action, this.racers, true, true);
      if (event.kind === 'flight' && targetSec - event.t <= 4.1) this.applyFlightEvent(event, true);
    }
    const active = computeActiveReplayEntities(data.events, targetSec);
    for (const item of active) {
      if (item.kind === 'rocket') {
        const owner = this.racers.find((r) => r.id === item.ownerId);
        const rHover = owner ? this.getKartHoverHeight(owner, targetSec) : this.isAirMap() ? 0.9 : 0;
        const startY = 0.95 + rHover;
        this.spawnRocket(
          item.eventId,
          item.ownerId,
          item.s,
          item.lat,
          item.targetId,
          item.cruiseAlt ?? 25.5,
          item.cruiseSpeed ?? 154,
          startY,
        );
        const rk = this.rockets[this.rockets.length - 1];
        if (rk) {
          rk.ttl = item.remainingTtl;
          rk.age = item.elapsed;
          const lane = this.tactics.active.get(rk.eventId)?.shot;
          rk.committed = lane?.lat;
          rk.diverted = !!lane?.aim;
          const target = this.racers.find(r => r.id === rk.targetId);
          if (target && (data.combatRevision ?? 1) >= 3) {
            rk.s = Math.min(rk.s, target.s);
            rk.lat = lane?.lat ?? target.lat;
          }
          rk.y = item.elapsed >= 0.72 ? rk.cruiseAlt : item.elapsed >= 0.18 ? startY + 0.95 + ((item.elapsed - 0.18) / 0.54) * (rk.cruiseAlt - (startY + 0.95)) : startY + item.elapsed * 5.2;
        }
      } else if (item.kind === 'sawblade') {
        this.spawnSawblade(item.eventId, item.ownerId, item.s, item.lat, item.latVel);
        const sb = this.sawblades[this.sawblades.length - 1];
        if (sb) sb.ttl = item.remainingTtl;
      } else if (item.kind === 'mortar') {
        this.spawnMortar(item.eventId, item.ownerId, item.s, item.lat);
        const mt = this.mortars[this.mortars.length - 1];
        if (mt) mt.age = item.elapsed;
      } else if (item.kind === 'harpoon' && item.targetId) {
        this.spawnHarpoonTether(item.ownerId, item.targetId);
        const hp = this.harpoons[this.harpoons.length - 1];
        if (hp) hp.ttl = item.remainingTtl;
      } else if (item.kind === 'oil') {
        this.spawnOilSlick(item.eventId, item.ownerId, item.s, item.lat);
        const ol = this.oils[this.oils.length - 1];
        if (ol) { ol.ttl = item.remainingTtl; ol.age = item.elapsed; }
      } else if (item.kind === 'ice') {
        this.spawnIcePatch(item.eventId, item.ownerId, item.s, item.lat);
        const ol = this.oils[this.oils.length - 1];
        if (ol) { ol.ttl = item.remainingTtl; ol.age = item.elapsed; }
      } else if (item.kind === 'mine') {
        this.spawnPlasmaMine(item.eventId, item.ownerId, item.s, item.lat);
        const ol = this.oils[this.oils.length - 1];
        if (ol) { ol.ttl = item.remainingTtl; ol.age = item.elapsed; }
      } else if (item.kind === 'caltrop') {
        this.spawnSingleCaltropCluster(item.eventId, item.ownerId, item.s, item.lat);
        const ol = this.oils[this.oils.length - 1];
        if (ol) { ol.ttl = item.remainingTtl; ol.age = item.elapsed; }
      } else if (item.kind === 'napalm') {
        this.spawnNapalmPatch(item.eventId, item.ownerId, item.s, item.lat);
        const ol = this.oils[this.oils.length - 1];
        if (ol) { ol.ttl = item.remainingTtl; ol.age = item.elapsed; }
      }
    }
  }

  private playReplayEvent(ev: ReplayEvent): void {
    const actorId = ev.victimId ?? ev.ownerId ?? ev.racerId;
    const actor = actorId ? this.racers.find((r) => r.id === actorId) : undefined;
    const hoverH = actor ? this.getKartHoverHeight(actor, this.replayTime) : (this.isAirMap() ? 0.9 : 0);
    const { useDirect, spatialOpts } = this.getReplaySpatialContext(actorId);
    const evPos = roadToWorld(ev.s, ev.lat, 0.75 + hoverH);
    const audioPos = useDirect ? undefined : evPos;

    if (ev.weaponId && (ev.kind === ev.weaponId || ev.kind === 'boost')) {
      this.spawnWeaponFlash(ev.weaponId, evPos);
    }
    switch (ev.kind) {
      case 'round':
        if (ev.round && ev.eventId && ev.ownerId) {
          this.rounds.add({ ...ev, round: ev.round, ownerId: ev.ownerId, eventId: ev.eventId }, ev.t, this.isAirMap() ? .9 : 0);
          if (ev.round.kind !== 'gatling') this.audio.playWeaponFire(ev.round.kind, audioPos, spatialOpts);
        }
        break;
      case 'tactic':
        if (ev.action) this.tactics.apply(ev.action, this.racers, true);
        break;
      case 'flight':
        this.applyFlightEvent(ev);
        break;
      case 'pickup': {
        if (ev.crateIndex !== undefined) {
          const crate = this.world.crates[ev.crateIndex];
          if (crate) {
            crate.respawnAt = ev.t + RACE_TUNING.pickupRespawn;
            crate.beacon.visible = false;
          }
        }
        this.spawnBurst(evPos, ev.color, 14);
        this.spawnBurst(evPos, 0xfef08a, 8);
        if (ev.isPlayer || useDirect) {
          this.audio.playPickup(audioPos, spatialOpts);
        }
        break;
      }
      case 'boost': {
        if (ev.weaponId === 'turbo') {
          this.audio.playWeaponFire('turbo', audioPos, spatialOpts);
        } else {
          this.audio.playBoost(audioPos, spatialOpts);
        }
        this.spawnBurst(evPos, ev.color, 18);
        this.spawnShockwave(evPos, ev.color, 5.0, 0.42);
        break;
      }
      case 'repair': {
        this.audio.playWeaponFire('repair', audioPos, spatialOpts);
        this.spawnBurst(evPos, 0x34d399, 20);
        this.spawnShockwave(evPos, 0x34d399, 4.8, 0.48);
        break;
      }
      case 'oil': {
        this.audio.playWeaponFire('oil', audioPos, spatialOpts);
        if (ev.eventId && ev.ownerId && !this.oils.some((o) => o.eventId === ev.eventId)) {
          this.spawnOilSlick(ev.eventId, ev.ownerId, ev.s, ev.lat);
        }
        this.spawnBurst(roadToWorld(ev.s, ev.lat, 0.25), 0x8b5cf6, 14);
        this.spawnShockwave(roadToWorld(ev.s, ev.lat, 0.2), 0xa855f7, 3.6, 0.36);
        break;
      }
      case 'ice': {
        this.audio.playWeaponFire('ice', audioPos, spatialOpts);
        if (ev.eventId && ev.ownerId && !this.oils.some((o) => o.eventId === ev.eventId)) {
          this.spawnIcePatch(ev.eventId, ev.ownerId, ev.s, ev.lat);
        }
        this.spawnBurst(roadToWorld(ev.s, ev.lat, 0.35), 0x67e8f9, 18);
        this.spawnShockwave(roadToWorld(ev.s, ev.lat, 0.25), 0x67e8f9, 4.4, 0.42);
        break;
      }
      case 'mine': {
        this.audio.playWeaponFire('mine', audioPos, spatialOpts);
        if (ev.eventId && ev.ownerId && !this.oils.some((o) => o.eventId === ev.eventId)) {
          this.spawnPlasmaMine(ev.eventId, ev.ownerId, ev.s, ev.lat);
        }
        this.spawnBurst(roadToWorld(ev.s, ev.lat, 0.35), 0xfb7185, 16);
        this.spawnShockwave(roadToWorld(ev.s, ev.lat, 0.25), 0xfb7185, 3.8, 0.4);
        break;
      }
      case 'caltrop': {
        if (ev.eventId && ev.ownerId && !this.oils.some((o) => o.eventId === ev.eventId)) {
          this.spawnSingleCaltropCluster(ev.eventId, ev.ownerId, ev.s, ev.lat);
        }
        break;
      }
      case 'napalm': {
        if (ev.eventId && ev.ownerId && !this.oils.some((o) => o.eventId === ev.eventId)) {
          this.spawnNapalmPatch(ev.eventId, ev.ownerId, ev.s, ev.lat);
        }
        break;
      }
      case 'sonic': {
        this.audio.playWeaponFire('sonic', audioPos, spatialOpts);
        const spPos = roadToWorld(ev.s + 2.2, ev.lat, 0.85 + hoverH);
        this.spawnBurst(spPos, 0xa3e635, 22);
        this.spawnSonicWave(spPos, ev.s, 0xa3e635, 11.5, 0.58);
        break;
      }
      case 'shock': {
        this.audio.playWeaponFire('shock', audioPos, spatialOpts);
        this.spawnBurst(evPos, 0x38bdf8, 22);
        this.spawnBurst(evPos, 0xe0f2fe, 12);
        this.spawnElectricArc(evPos, 0x38bdf8, 12, 0.52);
        break;
      }
      case 'rocket': {
        this.audio.playWeaponFire('rocket', audioPos, spatialOpts);
        const launchPos = roadToWorld(ev.s - 1.4, ev.lat, 0.85 + hoverH);
        this.spawnSmokePuff(launchPos, 1.65, 3, 0xe2e8f0);
        this.spawnBlast(launchPos, 3.1, 0.34, 0xffb347);
        this.spawnBurst(launchPos, 0xf97316, 16);
        this.spawnBurst(launchPos, 0xfef08a, 10);
        this.spawnShockwave(launchPos, 0xf97316, 4.4, 0.36);
        if (ev.eventId && ev.ownerId && !this.rockets.some((rk) => rk.eventId === ev.eventId)) {
          this.spawnRocket(
            ev.eventId,
            ev.ownerId,
            ev.s,
            ev.lat,
            ev.targetId ?? null,
            ev.cruiseAlt ?? 25.5,
            ev.cruiseSpeed ?? 154,
            0.95 + hoverH,
          );
        }
        break;
      }
      case 'sawblade': {
        if (ev.eventId && ev.ownerId && !this.sawblades.some((sb) => sb.eventId === ev.eventId)) {
          this.spawnSawblade(ev.eventId, ev.ownerId, ev.s, ev.lat, ev.latVel ?? 12);
        }
        break;
      }
      case 'mortar': {
        if (ev.eventId && ev.ownerId && !this.mortars.some((mt) => mt.eventId === ev.eventId)) {
          this.spawnMortar(ev.eventId, ev.ownerId, ev.s, ev.lat);
        }
        break;
      }
      case 'ability': {
        if (ev.abilityId) {
          this.audio.playAbility(ev.abilityId, audioPos, spatialOpts);
          this.spawnAbilityFlash(ev.abilityId, ev.s, ev.lat, hoverH);
        }
        const abPos = roadToWorld(ev.s - 1.2, ev.lat, 0.45 + hoverH);
        this.spawnBurst(abPos, ev.color, 16);
        this.spawnShockwave(abPos, ev.color, ev.abilityId === 'cryoNova' ? 14 : 5.8, 0.52);

        if (ev.abilityId === 'sawblade' && ev.eventId && ev.ownerId) {
          const sawId = ev.eventId.endsWith('-saw') ? ev.eventId : `${ev.eventId}-saw`;
          if (!this.sawblades.some((sb) => sb.eventId === sawId)) {
            this.spawnSawblade(sawId, ev.ownerId, ev.s + 2.8, ev.lat, ev.latVel ?? 14);
          }
        } else if (ev.abilityId === 'napalm') {
          const abTail = roadToWorld(ev.s - 2.0, ev.lat, 0.55 + hoverH);
          this.spawnBurst(abTail, 0xf97316, 20);
          this.spawnBlast(abTail, 3.1, 0.42, 0xff9b38);
          this.spawnSmokePuff(abTail, 1.5, 3, 0x64748b);
        } else if (ev.abilityId === 'mortar' && ev.eventId && ev.ownerId) {
          const mrtId = ev.eventId.endsWith('-mrt') ? ev.eventId : `${ev.eventId}-mrt`;
          if (!this.mortars.some((mt) => mt.eventId === mrtId)) {
            this.spawnMortar(mrtId, ev.ownerId, ev.s, ev.lat);
          }
        } else if (ev.abilityId === 'harpoon' && ev.ownerId && ev.targetId) {
          this.spawnBurst(roadToWorld(ev.s, ev.lat, 0.9 + hoverH), 0xc084fc, 20);
          this.spawnHarpoonTether(ev.ownerId, ev.targetId);
        } else if (ev.abilityId === 'cryoNova' && ev.eventId && ev.ownerId) {
          const iceId = `${ev.eventId}-ice`;
          if (!this.oils.some((o) => o.eventId === iceId)) {
            this.spawnIcePatch(iceId, ev.ownerId, ev.s - 3.6, ev.lat);
          }
        } else if (ev.abilityId === 'gatling') {
          this.spawnBurst(roadToWorld(ev.s + 2.2, ev.lat, 0.75 + hoverH), 0xfbbf24, 16);
        } else if (ev.abilityId === 'ramPlow') {
          this.spawnBurst(roadToWorld(ev.s + 2.0, ev.lat, 0.5 + hoverH), 0x38bdf8, 18);
        }
        break;
      }
      case 'impact': {
        if (ev.eventId) {
          this.rounds.remove(ev.eventId);
          if (ev.impactKind === 'rocket' && !ev.intermediate) {
            this.tactics.remove(ev.eventId);
            const rIdx = this.rockets.findIndex((rk) => rk.eventId === ev.eventId);
            if (rIdx >= 0) {
              this.audio.stopMissileScreech(this.rockets[rIdx].eventId);
              this.scene.remove(this.rockets[rIdx].mesh);
              disposeObject3D(this.rockets[rIdx].mesh);
              this.rockets.splice(rIdx, 1);
            }
            if (
              this.replayCamera === 'missile' &&
              (this.replayMissileEventId === ev.eventId || !this.replayMissileEventId)
            ) {
              this.replayMissileImpactHold = {
                eventId: ev.eventId,
                s: ev.s,
                lat: ev.lat,
                elapsed: 0,
                duration: 1.35,
              };
            }
          } else if (ev.impactKind === 'sawblade') {
            const sIdx = this.sawblades.findIndex((sb) => sb.eventId === ev.eventId);
            if (sIdx >= 0) {
              this.scene.remove(this.sawblades[sIdx].mesh);
              disposeObject3D(this.sawblades[sIdx].mesh);
              this.sawblades.splice(sIdx, 1);
            }
          } else if (
            ev.impactKind === 'oil' ||
            ev.impactKind === 'ice' ||
            ev.impactKind === 'mine' ||
            ev.impactKind === 'caltrop' ||
            ev.impactKind === 'napalm'
          ) {
            const oIdx = this.oils.findIndex((ol) => ol.eventId === ev.eventId);
            if (oIdx >= 0) {
              this.scene.remove(this.oils[oIdx].mesh);
              disposeObject3D(this.oils[oIdx].mesh);
              this.oils.splice(oIdx, 1);
            }
          }
        }

        if (ev.blocked) break;

        const kind = ev.impactKind ?? 'rocket';
        const profile = CRASH_PROFILES[kind] ?? CRASH_PROFILES.shock;
        const hitPos = roadToWorld(ev.s, ev.lat, 1.0 + hoverH);
        this.spawnBurst(hitPos, profile.fxHex, ev.intermediate ? 16 : 22);
        this.spawnBurst(hitPos, profile.fxSecondaryHex, 10);
        if (kind === 'sonic') {
          this.spawnSonicWave(hitPos, ev.s, 0xa3e635, 7.2, 0.48);
        } else if (kind === 'shock' || kind === 'emp' || kind === 'laserGate' || kind === 'harpoon' || kind === 'skyMine') {
          this.spawnElectricArc(hitPos, profile.fxHex, 6.2, 0.48);
        } else {
          this.spawnShockwave(
            roadToWorld(ev.s, ev.lat, 0.45 + hoverH),
            profile.fxHex,
            kind === 'rocket' ? (ev.intermediate ? 6.0 : 11.5) : kind === 'mine' || kind === 'mortar' || kind === 'lavaGeyser' ? 7.5 : 5.4,
            0.52,
          );
        }
        if (kind === 'rocket') {
          this.spawnBlast(hitPos, ev.intermediate ? 4.4 : 6.8, ev.intermediate ? 0.45 : 0.62, 0xff9f38);
          if (!ev.intermediate) {
            this.spawnBlast({ x: hitPos.x, y: hitPos.y + 0.55, z: hitPos.z }, 4.6, 0.44, 0xfef08a);
            this.spawnShockwave(hitPos, 0xfef08a, 6.5, 0.4);
          }
          this.spawnSmokePuff(hitPos, ev.intermediate ? 1.7 : 2.4, ev.intermediate ? 2 : 5, 0x475569);
        } else if (kind === 'mine' || kind === 'napalm' || kind === 'lavaGeyser') {
          this.spawnBlast(hitPos, 5.2, 0.52, kind === 'mine' ? 0xff6b81 : 0xff7b1a);
          this.spawnSmokePuff(hitPos, 2.0, 4, kind === 'lavaGeyser' ? 0x451205 : 0x334155);
        } else if (kind === 'ice' || kind === 'cryoNova' || kind === 'blackIce' || kind === 'iceBoulder') {
          this.spawnSmokePuff(hitPos, 1.65, 3, 0xe0f2fe);
        } else if (kind === 'oil' || kind === 'caltrop') {
          this.spawnSmokePuff(hitPos, 1.5, 2, 0x2e1065);
        } else if (kind === 'volcanoRock' || kind === 'duneBoulder') {
          this.spawnSmokePuff(hitPos, 1.5, 2, 0x44403c);
        }
        if (kind !== 'mortar') {
          this.audio.playImpact(kind, audioPos, spatialOpts);
        }
        break;
      }
      case 'wall': {
        this.audio.playWallBump(audioPos, spatialOpts);
        this.spawnBurst(roadToWorld(ev.s, ev.lat, 0.5 + hoverH), 0xe2e8f0, 6);
        break;
      }
      case 'respawn': {
        this.audio.playRespawnShield(audioPos, spatialOpts);
        this.spawnBurst(evPos, 0x38bdf8, 16);
        this.spawnShockwave(evPos, 0x38bdf8, 5.0, 0.42);
        break;
      }
      case 'finish': {
        this.audio.playFinish();
        break;
      }
      default: {
        this.spawnBurst(evPos, ev.color, 18);
        this.spawnShockwave(evPos, ev.color, 5.6, 0.5);
        break;
      }
    }
  }

  private playReplayVoice(v: ReplayVoiceEvent): void {
    const liveRacer = this.racers.find((r) => r.id === v.racerId);
    const worldPos = roadToWorld(liveRacer?.s ?? v.s, liveRacer?.lat ?? v.lat, 1.15);
    const { focus, useDirect, spatialOpts } = this.getReplaySpatialContext(v.racerId);

    let direction: SpatialDirection | undefined;
    if (!useDirect) {
      this.camera.getWorldDirection(_vecA);
      const cue = computeSpatialCue(
        this.camera.position,
        _vecA,
        this.camera.up,
        worldPos,
        spatialOpts.maxDistance,
      );
      if (v.racerId !== focus?.id) {
        direction = cue.direction;
      }
    }

    const profile = VOICE_PROFILES[v.characterId] ?? VOICE_PROFILES.kira;
    const accentColor = getCharacter(v.characterId).accentColor;
    const callout: VoiceCallout = {
      racerId: v.racerId,
      racerName: v.racerName,
      characterId: v.characterId,
      accentColor,
      isPlayer: v.isPlayer,
      category: v.category,
      text: v.text,
      clip: v.clip,
      profile,
      clipKeys: v.clipKeys,
      at: v.t,
    };

    this.activeVoiceCallout = {
      racerId: callout.racerId,
      racerName: callout.racerName,
      text: callout.text,
      color: callout.accentColor,
      isPlayer: callout.isPlayer,
      category: callout.category,
      direction,
    };
    this.voiceCalloutTimer = 2.25;
    this.audio.playVoiceCallout(callout, useDirect ? undefined : worldPos, spatialOpts);
  }

  private stepReplayProjectiles(simDt: number): void {
    // Active Ricochet Sawblades
    for (let i = this.sawblades.length - 1; i >= 0; i--) {
      const sb = this.sawblades[i];
      sb.ttl -= simDt;
      sb.s += sb.speed * simDt;
      sb.lat += sb.latVel * simDt;
      if (Math.abs(sb.lat) >= WALL_HALF_WIDTH) {
        sb.lat = Math.sign(sb.lat) * WALL_HALF_WIDTH;
        sb.latVel *= -1;
        this.spawnBurst(roadToWorld(sb.s, sb.lat, 0.5), 0xfacc15, 10);
      }
      const pos = roadToWorld(sb.s, sb.lat, .45 + (this.isAirMap() ? .9 : 0));
      sb.mesh.position.set(pos.x, pos.y, pos.z);
      sb.mesh.rotation.y += simDt * 26;
      if (Math.random() < 0.45) this.spawnBurst(pos, 0xfef08a, 1);

      if (sb.ttl <= 0 || sb.s >= PROJECTILE_LIMIT) {
        this.scene.remove(sb.mesh);
        disposeObject3D(sb.mesh);
        this.sawblades.splice(i, 1);
      }
    }

    // Active Shockwave Mortars
    for (let i = this.mortars.length - 1; i >= 0; i--) {
      const mt = this.mortars[i];
      const prevAge = mt.age;
      mt.age += simDt;
      const u = Math.min(1, mt.age / mt.flightDuration);
      const currS = mt.startS + (mt.targetS - mt.startS) * u;
      const currLat = mt.startLat + (mt.targetLat - mt.startLat) * u;
      const arcY = (this.isAirMap() ? 1.5 : .6) + Math.sin(u * Math.PI) * 7.5;
      const shellPos = roadToWorld(currS, currLat, arcY);
      mt.shellMesh.position.set(shellPos.x, shellPos.y, shellPos.z);
      const tangent = sampleTrack(currS).tangent;
      _vecA.set(tangent.x, tangent.y + Math.cos(u * Math.PI) * 7.5 * Math.PI / Math.max(1, mt.targetS - mt.startS), tangent.z);
      mt.shellMesh.quaternion.setFromUnitVectors(_vecB.set(0, 1, 0), _vecA.normalize());
      if (Math.floor(mt.age * 32) !== Math.floor(prevAge * 32)) {
        this.spawnSmokePuff(shellPos, 0.36, 1, 0x74716c);
      }
      mt.reticleMesh.scale.setScalar(0.85 + Math.sin(mt.age * 16) * 0.14);
      if (u >= 1) {
        const blastPos = roadToWorld(mt.targetS, mt.targetLat, this.isAirMap() ? 1.55 : .65);
        this.spawnBlast(blastPos, 6.4, 0.55, 0xffb350);
        this.spawnSmokePuff(blastPos, 2.5, 5, 0x504942);
        this.spawnShockwave(blastPos, 0x10b981, 10.5, 0.55);
        this.spawnBurst(blastPos, 0xfef08a, 24);
        const { useDirect, spatialOpts } = this.getReplaySpatialContext(mt.ownerId);
        this.audio.playImpact('mortar', useDirect ? undefined : blastPos, spatialOpts);
        this.scene.remove(mt.shellMesh);
        this.scene.remove(mt.reticleMesh);
        mt.shellMesh.geometry.dispose();
        (mt.shellMesh.material as THREE.Material).dispose();
        mt.reticleMesh.geometry.dispose();
        (mt.reticleMesh.material as THREE.Material).dispose();
        this.mortars.splice(i, 1);
      }
    }

    // Active Winch Harpoon Cables
    for (let i = this.harpoons.length - 1; i >= 0; i--) {
      const hp = this.harpoons[i];
      hp.ttl -= simDt;
      const owner = this.racers.find((r) => r.id === hp.ownerId);
      const target = this.racers.find((r) => r.id === hp.targetId);
      if (hp.ttl <= 0 || !owner || !target) {
        this.scene.remove(hp.mesh);
        hp.mesh.geometry.dispose();
        (hp.mesh.material as THREE.Material).dispose();
        this.harpoons.splice(i, 1);
      } else {
        const p1 = this.racerWorldPos(owner, 0, 0, 0.65, this.replayTime);
        const p2 = this.racerWorldPos(target, 0, 0, 0.65, this.replayTime);
        _vecA.set(p1.x, p1.y, p1.z);
        _vecB.set(p2.x, p2.y, p2.z);
        const dist = Math.max(0.2, _vecA.distanceTo(_vecB));
        hp.mesh.position.copy(_vecA).lerp(_vecB, 0.5);
        hp.mesh.scale.set(1, 1, dist);
        hp.mesh.lookAt(_vecB);
      }
    }

    // Active Supersonic Top-Attack Homing Rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rk = this.rockets[i];
      const prevS = rk.s;
      const prevPos = { x: rk.mesh.position.x, y: rk.mesh.position.y, z: rk.mesh.position.z };
      rk.ttl -= simDt;

      let target = rk.targetId
        ? this.racers.find((r) => r.id === rk.targetId && !r.finished && r.phaseTimer <= 0)
        : null;
      if ((this.lastReplay?.combatRevision ?? 1) < 3 && (!target || target.s < prevS - 2)) {
        const [t1] = pickRocketTargets(prevS, rk.ownerId, this.racers);
        target = t1;
        rk.targetId = target?.id ?? null;
      }

      const hoverTargetY = 0.95 + (target ? this.getKartHoverHeight(target, this.replayTime) : this.isAirMap() ? 0.9 : 0);
      const step = stepLoftedRocketFlight({
        age: rk.age,
        s: rk.s,
        lat: rk.lat,
        y: rk.y,
        startY: rk.startY,
        targetY: hoverTargetY,
        cruiseAlt: rk.cruiseAlt,
        cruiseSpeed: rk.speed,
        targetS: target && target.s > prevS - 2 ? target.s : null,
        minimumDiveTime: (this.lastReplay?.combatRevision ?? 1) >= 3,
        targetLat: rk.committed ?? (target && target.s > prevS - 2 ? target.lat : null),
        dt: simDt,
        wallHalfWidth: WALL_HALF_WIDTH,
      });
      rk.age = step.age;
      rk.s = step.s;
      rk.lat = step.lat;
      rk.y = step.y;
      rk.pitchAngle = step.pitchAngle;
      if (target && rk.y <= hoverTargetY + 1.8 && rk.s > target.s) {
        rk.s = target.s;
      }

      const pos = roadToWorld(rk.s, rk.lat, rk.y);
      rk.mesh.position.set(pos.x, pos.y, pos.z);
      this.orientRocketAlongFlight(rk, prevPos, pos, simDt);

      this.stepRocketVisualTrail(rk, prevS, simDt);

      if (rk.ttl <= 0 || rk.s >= PROJECTILE_LIMIT) {
        this.audio.stopMissileScreech(rk.eventId);
        this.scene.remove(rk.mesh);
        disposeObject3D(rk.mesh);
        this.rockets.splice(i, 1);
      }
    }

    // Active Road Traps
    for (let i = this.oils.length - 1; i >= 0; i--) {
      const ol = this.oils[i];
      ol.ttl -= simDt;
      ol.age += simDt;
      if (ol.kind === 'napalm' && !this.comfort.reducedMotion) {
        for (let j = 1; j < ol.mesh.children.length; j++) {
          ol.mesh.children[j].scale.y = .77 + .32 * Math.sin(ol.age * 16 + j * 2.8);
        }
      }
      if (ol.kind === 'mine') {
        if (ol.pulseCore) {
          const pulse = 0.8 + Math.sin(ol.age * 9.5) * 0.5;
          (ol.pulseCore.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.0 + pulse * 1.1;
          ol.pulseCore.scale.setScalar(0.94 + pulse * 0.08);
        }
        if (ol.pulseRing) {
          ol.pulseRing.rotation.z += simDt * 1.6;
          const sc = 0.92 + ((ol.age * 0.9) % 1) * 0.42;
          ol.pulseRing.scale.setScalar(sc);
          (ol.pulseRing.material as THREE.MeshBasicMaterial).opacity =
            0.78 * (1 - ((ol.age * 0.9) % 1));
        }
      }
      if (ol.ttl <= 0) {
        this.scene.remove(ol.mesh);
        disposeObject3D(ol.mesh);
        this.oils.splice(i, 1);
      }
    }
  }

  private updateReplayAudio(active: boolean): void {
    const focus = this.racers[this.replayFocusIndex] ?? this.racers[0];
    if (!active || !focus) {
      this.audio.updateEngine(0, false, false);
      this.audio.updateRivalEngine(0, false, false);
      return;
    }

    this.audio.updateEngine(
      Math.min(1.15, focus.speed / 58),
      focus.boostTimer > 0 || focus.napalmTimer > 0 || focus.ramPlowTimer > 0,
      true,
      false,
    );

    let nearestRival: RacerEntity | null = null;
    let nearestDist = 42;
    for (const other of this.racers) {
      if (other.id === focus.id) continue;
      const dist = Math.hypot(other.s - focus.s, other.lat - focus.lat);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestRival = other;
      }
    }
    if (nearestRival) {
      const rivalPos = roadToWorld(nearestRival.s, nearestRival.lat, 0.5);
      this.audio.updateRivalEngine(
        Math.min(1.15, nearestRival.speed / 58),
        nearestRival.boostTimer > 0 || nearestRival.napalmTimer > 0 || nearestRival.ramPlowTimer > 0,
        true,
        rivalPos,
      );
    } else {
      this.audio.updateRivalEngine(0, false, false);
    }
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const m = this.audio.toggleMute();
    this.emitHud();
    return m;
  }

  /** Cosmetic preferences never alter simulation state. */
  public setComfort(setting: 'shake' | 'stableHorizon', value: boolean): void {
    this.comfort[setting] = value;
    this.emitHud();
  }

  public setFocusQuality(tier: FocusQualityTier): void {
    this.focusQuality = tier;
    saveFocusQuality(tier);
    this.handleResize();
    if (this.world.sceneryLods) {
      updateFocusSceneryLodTier(this.world.sceneryLods, tier);
    }
    this.emitHud();
  }

  public setVoicesEnabled(enabled: boolean): void {
    this.audio.setVoicesEnabled(enabled);
    if (!enabled) {
      this.activeVoiceCallout = null;
      this.voiceCalloutTimer = 0;
    }
    this.emitHud();
  }

  public setBgmEnabled(enabled: boolean): void {
    this.audio.setBgmEnabled(enabled);
    this.emitHud();
  }

  private triggerVoice(racer: RacerEntity | undefined, category: SpeechCategory): void {
    if (!racer || (this.mode !== 'playing' && category !== 'finish')) return;
    const worldPos = racer.isPlayer ? undefined : roadToWorld(racer.s, racer.lat, 1.15);
    let direction: SpatialDirection | undefined;
    if (worldPos) {
      this.camera.getWorldDirection(_vecA);
      const cue = computeSpatialCue(this.camera.position, _vecA, this.camera.up, worldPos, 90);
      if (!cue.audible && category !== 'finish') return;
      direction = cue.direction;
    }
    const callout = this.voiceDirector.trigger({
      racerId: racer.id,
      racerName: racer.name,
      characterId: racer.customization.characterId,
      isPlayer: racer.isPlayer,
      category,
      time: this.raceTime,
    });
    if (!callout) return;
    this.activeVoiceCallout = {
      racerId: callout.racerId,
      racerName: callout.racerName,
      text: callout.text,
      color: callout.accentColor,
      isPlayer: callout.isPlayer,
      category: callout.category,
      direction,
    };
    this.voiceCalloutTimer = 2.25;
    this.audio.playVoiceCallout(callout, worldPos);
    this.replayRecorder.recordVoice({
      t: this.raceTime,
      racerId: callout.racerId,
      racerName: callout.racerName,
      characterId: callout.characterId,
      isPlayer: callout.isPlayer,
      category: callout.category,
      text: callout.text,
      clip: callout.clip,
      clipKeys: callout.clipKeys,
      s: racer.s,
      lat: racer.lat,
    });
  }

  public applyRemoteGesture(event: GestureEvent): void {
    if (this.mode !== 'playing' || !this.racers.some(r => r.id === event.racerId) ||
        Math.abs(event.t - this.raceTime) > 3) return;
    if (this.driverDirector.accept(event)) this.replayRecorder.recordGesture(event);
  }

  public cycleCamera(): void {
    const order: CameraStyle[] = ['chase', 'far', 'hood'];
    const idx = order.indexOf(this.cameraStyle);
    this.cameraStyle = order[(idx + 1) % order.length];
    this.camInitialized = false;
    this.emitHud();
  }

  public pause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.keys.clear();
      this.audio.updateEngine(0, false, false);
      this.audio.updateRivalEngine(0, false, false);
      this.audio.setRaceBgmActive(false);
      this.audio.stopVoices();
      this.audio.stopAllMissileScreeches();
      this.emitHud();
    }
  }

  public resume(): void {
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.keys.clear();
      this.lastTimestamp = performance.now();
      this.audio.setRaceBgmActive(true);
      this.emitHud();
    }
  }

  public getMapId(): MapId {
    return this.currentMapId;
  }

  public setMap(mapId: MapId, persistSelection = true, edition = newYearEdition()): void {
    if (persistSelection && mapId === 'horizon' && !edition) mapId = 'pinecrest';
    if (persistSelection) {
      saveSelectedMap(mapId);
    }
    if (this.currentMapId === mapId && this.edition === edition) {
      this.emitHud();
      return;
    }
    this.edition = edition;
    this.currentMapId = mapId;
    this.scene.remove(this.world.root);
    this.world.dispose();
    this.world = buildWorldByMapId(mapId, this.textures, this.focusUniforms, this.focusQuality, this.edition);
    this.scene.add(this.world.root);
    this.applyBiomeEnvironment(mapId);
    this.applyWorldLighting();
    this.obstacleCooldowns.clear();
    if (this.mode === 'title' || this.mode === 'garage' || this.mode === 'lobby') {
      this.rebuildShowcaseKart();
      this.updateShowcasePlacement();
    }
    this.emitHud();
  }

  private applyBiomeEnvironment(mapId: MapId): void {
    let envTex = this.pmremCache.get(mapId);
    if (!envTex) {
      envTex = generateBiomeEnvironmentTexture(this.renderer, mapId);
      this.pmremCache.set(mapId, envTex);
    }
    this.scene.environment = envTex;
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
    this.clearTutorialSession(true);
    this.audio.unlock();
    const restart = (!mapId || mapId === this.currentMapId) && ['playing', 'paused', 'gameover'].includes(this.mode);
    if (!restart) this.setMap(mapId ?? this.currentMapId, true);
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
    this.prevPlayerRank = 1;
    this.voiceDirector.reset();
    this.activeVoiceCallout = null;
    this.voiceCalloutTimer = 0;
    this.remoteStateMap.clear();
    this.keys.clear();
    this.camInitialized = false;
    this.replayRecorder.start(this.racers, this.currentMapId, this.edition);

    if (skipCountdown) {
      this.mode = 'playing';
      this.countdownTimer = 0;
      this.audio.setRaceBgmActive(true);
      this.showStartBanner(1.1);
    } else {
      this.beginGrid();
    }
    this.syncRacerTransforms(0.016);
    this.emitHud();
  }

  public startTutorialRace(mapId?: MapId): void {
    this.clearTutorialSession(false);
    this.audio.unlock();
    this.tutorialSavedCustom = { ...this.customization };
    this.setMap(mapId ?? this.currentMapId, false);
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
      customization: this.tutorialSavedCustom,
      slotIndex: 0,
    });
    player.s = START_S + 20;
    player.lat = 0;
    player.speed = 32;

    const droneChar1 = this.tutorialSavedCustom.characterId === 'bram' ? 'niko' : 'bram';
    const droneChar2 = this.tutorialSavedCustom.characterId === 'sora' ? 'dax' : 'sora';
    const drone1 = createRacerEntity({
      id: 'tutorial-drone-1',
      name: 'Target Drone 01',
      isPlayer: false,
      isAI: true,
      customization: {
        characterId: droneChar1,
        paintId: getCharacter(droneChar1).defaultPaint,
        wheelStyle: 'aero',
        spoilerStyle: 'twin',
        exhaustStyle: 'quad',
        trimStyle: 'chevron',
      },
      slotIndex: 1,
      aiSkill: 0.9,
    });
    const drone2 = createRacerEntity({
      id: 'tutorial-drone-2',
      name: 'Target Drone 02',
      isPlayer: false,
      isAI: true,
      customization: {
        characterId: droneChar2,
        paintId: getCharacter(droneChar2).defaultPaint,
        wheelStyle: 'rally',
        spoilerStyle: 'gt',
        exhaustStyle: 'twin',
        trimStyle: 'stripe',
      },
      slotIndex: 2,
      aiSkill: 0.88,
    });
    drone1.abilityCooldown = 999;
    drone2.abilityCooldown = 999;

    this.racers = [player, drone1, drone2];
    this.spawnRigsForRacers();
    this.raceTime = 0;
    this.prevPlayerRank = 1;
    this.voiceDirector.reset();
    this.activeVoiceCallout = null;
    this.voiceCalloutTimer = 0;
    this.remoteStateMap.clear();
    this.keys.clear();
    this.camInitialized = false;
    this.mode = 'playing';
    this.countdownTimer = 0;
    this.audio.setRaceBgmActive(true);

    this.tutorialActive = true;
    this.tutorialCompleted = false;
    this.applyTutorialDrill(0);
    this.syncRacerTransforms(0.016);
    this.emitHud();
  }

  public skipTutorialDrill(): void {
    if (!this.tutorialActive || this.tutorialCompleted) return;
    if (this.tutorialDrillIndex + 1 >= TUTORIAL_DRILLS.length) {
      this.completeTutorialMockRace();
    } else {
      this.applyTutorialDrill(this.tutorialDrillIndex + 1);
    }
  }

  public exitTutorialRace(startRealRace = false): void {
    const targetMap = this.currentMapId;
    this.clearTutorialSession(true);
    if (startRealRace) {
      this.startOfflineRace(false, targetMap);
    } else {
      this.setMode('title');
    }
  }

  private clearTutorialSession(restoreCustom: boolean): void {
    this.tutorialActive = false;
    this.tutorialDrillIndex = 0;
    this.tutorialActionTriggered = false;
    this.tutorialDwellTimer = 0;
    this.tutorialCompleted = false;
    if (restoreCustom && this.tutorialSavedCustom) {
      this.customization = { ...this.tutorialSavedCustom };
      this.tutorialSavedCustom = null;
    }
  }

  private rebuildPlayerTutorialRig(player: RacerEntity): void {
    const oldRig = this.rigs.get(player.id);
    if (oldRig) {
      this.scene.remove(oldRig.root);
      oldRig.dispose();
    }
    const nextRig = buildKartRig(player.customization, {
      combatProps: this.textures.combatProps,
      carbonMap: this.textures.carbonMap,
      tireTreadMap: this.textures.tireTreadMap,
      suitFabricMap: this.textures.suitFabricMap,
      brushedMetalMap: this.textures.brushedMetalMap,
      metalNormal: this.textures.metalNormal,
      metalRough: this.textures.metalRough,
      contactShadowMap: this.textures.contactShadowMap,
    });
    this.rigs.set(player.id, nextRig);
    this.scene.add(nextRig.root);
  }

  private markTutorialActionTriggered(banner: string): void {
    if (!this.tutorialActive || this.tutorialCompleted || this.tutorialActionTriggered) return;
    const drill = TUTORIAL_DRILLS[this.tutorialDrillIndex];
    if (!drill) return;
    this.tutorialActionTriggered = true;
    this.tutorialDwellTimer = drill.dwellSeconds;
    this.showBanner(banner, 'boost', drill.dwellSeconds);
    this.emitHud();
  }

  private getTutorialFormationOffsets(
    formation: TutorialFormation,
    playerLat: number,
  ): [{ ds: number; lat: number }, { ds: number; lat: number }] {
    const clampLat = (v: number) => Math.max(-WALL_HALF_WIDTH + 1.4, Math.min(WALL_HALF_WIDTH - 1.4, v));
    switch (formation) {
      case 'ahead_far':
        return [
          { ds: 24, lat: clampLat(playerLat * 0.45) },
          { ds: 36, lat: clampLat(playerLat >= 0 ? -2.6 : 2.6) },
        ];
      case 'ahead_close':
        return [
          { ds: 10.5, lat: clampLat(playerLat) },
          { ds: 15.5, lat: clampLat(playerLat >= 0 ? -2.8 : 2.8) },
        ];
      case 'flank_near':
        return [
          { ds: 5.5, lat: clampLat(playerLat - 3.6) },
          { ds: 6.5, lat: clampLat(playerLat + 3.6) },
        ];
      case 'chase_behind':
        return [
          { ds: -9.5, lat: clampLat(playerLat) },
          { ds: -16.5, lat: clampLat(playerLat >= 0 ? -2.5 : 2.5) },
        ];
      case 'open':
      default:
        return [
          { ds: 44, lat: -3.6 },
          { ds: 52, lat: 3.6 },
        ];
    }
  }

  private positionTrainingBots(formation: TutorialFormation, player: RacerEntity): void {
    const offsets = this.getTutorialFormationOffsets(formation, player.lat);
    const drones = this.racers.filter((r) => !r.isPlayer);
    drones.forEach((drone, idx) => {
      const target = offsets[idx] ?? offsets[0];
      drone.s = Math.max(START_S + 4, player.s + target.ds);
      drone.lat = target.lat;
      drone.latVel = 0;
      drone.aiTargetLat = target.lat;
      drone.speed = Math.max(30, player.speed);
      drone.crash = null;
      drone.spinTimer = 0;
      drone.discDrag = drone.frostGrip = drone.cleanseTimer = 0;
      drone.flipTimer = 0;
      drone.heldWeapon = null;
      drone.abilityCooldown = 999;
      drone.shieldTimer = 0;
      drone.invulnTimer = 0;
    });
  }

  private applyTutorialDrill(index: number): void {
    const drill = TUTORIAL_DRILLS[index];
    const player = this.racers.find((r) => r.isPlayer);
    if (!drill || !player) return;

    this.tutorialDrillIndex = index;
    this.tutorialActionTriggered = false;
    this.tutorialDwellTimer = 0;
    this.clearTransientCombatActors();

    player.crash = null;
    player.spinTimer = 0;
    player.flipTimer = 0;
    player.heldWeapon = null;
    player.abilityCooldown = 0;
    player.gatlingTimer = 0;
    player.ramPlowTimer = 0;
    player.phaseTimer = 0;
    player.napalmTimer = 0;
    player.harpoonTimer = 0;
    player.empFlashTimer = 0;
    player.discDrag = player.frostGrip = player.cleanseTimer = 0;
    player.nitroReserve = false;
    player.shieldTimer = 0;
    player.boostTimer = 0;
    player.speed = Math.max(32, player.speed);

    if (drill.characterId) {
      const nextChar = getCharacter(drill.characterId);
      const base = this.tutorialSavedCustom ?? this.customization;
      if (
        player.customization.characterId !== nextChar.id ||
        player.customization.paintId !== nextChar.defaultPaint
      ) {
        player.customization = {
          ...base,
          characterId: nextChar.id,
          paintId: nextChar.defaultPaint,
        };
        this.rebuildPlayerTutorialRig(player);
      }
      this.audio.playUiTick();
      const sparkPos = this.racerWorldPos(player, 0, 0, 0.7);
      this.spawnBurst(sparkPos, new THREE.Color(nextChar.accentColor).getHex(), 16);
      this.showBanner(nextChar.abilityName.toUpperCase(), 'info', 1.3);
    } else if (this.tutorialSavedCustom && player.customization.characterId !== this.tutorialSavedCustom.characterId) {
      player.customization = { ...this.tutorialSavedCustom };
      this.rebuildPlayerTutorialRig(player);
    }

    if (drill.weaponId) {
      player.heldWeapon = drill.weaponId;
      this.pickupRevealWeapon = drill.weaponId;
      this.pickupRevealTimer = 1.4;
      this.audio.playPickup();
      if (drill.weaponId === 'repair') {
        player.empFlashTimer = 4.0;
      }
      const burstPos = this.racerWorldPos(player, 0, 0, 0.9);
      this.spawnBurst(burstPos, new THREE.Color(getWeapon(drill.weaponId).color).getHex(), 14);
    }

    this.positionTrainingBots(drill.formation, player);
    this.emitHud();
  }

  private completeTutorialMockRace(): void {
    const player = this.racers.find((r) => r.isPlayer);
    this.tutorialCompleted = true;
    this.tutorialActionTriggered = true;
    if (player && this.tutorialSavedCustom) {
      player.customization = { ...this.tutorialSavedCustom };
      this.rebuildPlayerTutorialRig(player);
    }
    this.audio.playFinish();
    this.showBanner('PROVING GROUND COMPLETE!', 'boost', 2.4);
    this.emitHud();
  }

  private stepTutorialSimulation(dt: number): void {
    const player = this.racers.find((r) => r.isPlayer);
    if (!player) return;

    // Seamless downhill loop so player never prematurely crosses the race finish line
    if (player.s >= FINISH_S - 260) {
      const shift = player.s - (START_S + 85);
      for (const r of this.racers) r.s = Math.max(START_S + 10, r.s - shift);
      for (const field of this.tactics.active.values()) field.shot.s -= shift;
      for (const actor of this.flights.values()) {
        actor.origin -= shift;
        actor.s -= shift;
      }
      for (const rk of this.rockets) rk.s -= shift;
      for (const ol of this.oils) ol.s -= shift;
      for (const sb of this.sawblades) sb.s -= shift;
      for (const mt of this.mortars) {
        mt.startS -= shift;
        mt.targetS -= shift;
      }
      this.resetWorldObjects();
      this.obstacleCooldowns.clear();
    }

    if (player.crash) {
      player.crash = null;
      player.spinTimer = 0;
    }

    if (this.tutorialCompleted) return;
    const drill = TUTORIAL_DRILLS[this.tutorialDrillIndex];
    if (!drill) return;

    if (!this.tutorialActionTriggered) {
      if (drill.weaponId && !player.heldWeapon) {
        player.heldWeapon = drill.weaponId;
      }
      if (drill.abilityId) {
        player.abilityCooldown = 0;
      }
      if (drill.weaponId === 'repair') {
        player.discDrag = Math.max(player.discDrag, 1.15);
      }

      // Pace Training Drones cleanly within demonstration range of the player
      const offsets = this.getTutorialFormationOffsets(drill.formation, player.lat);
      const drones = this.racers.filter((r) => !r.isPlayer);
      drones.forEach((drone, idx) => {
        if (drone.crash || drone.spinTimer > 0) return;
        const target = offsets[idx] ?? offsets[0];
        const desiredS = Math.max(START_S + 4, player.s + target.ds);
        const sError = desiredS - drone.s;
        if (Math.abs(sError) > 16) {
          drone.s += Math.sign(sError) * Math.min(Math.abs(sError) - 8, 42 * dt);
        }
        const desiredSpeed = Math.max(20, player.speed + Math.max(-14, Math.min(18, sError * 1.4)));
        drone.speed += (desiredSpeed - drone.speed) * Math.min(1, 6 * dt);
        drone.heldWeapon = null;
        drone.abilityCooldown = 999;
      });
    } else {
      this.tutorialDwellTimer -= dt;
      if (this.tutorialDwellTimer <= 0) {
        if (this.tutorialDrillIndex + 1 >= TUTORIAL_DRILLS.length) {
          this.completeTutorialMockRace();
        } else {
          this.applyTutorialDrill(this.tutorialDrillIndex + 1);
        }
      }
    }
  }

  public startMultiplayerRace(localPlayerId: string, lobbyPlayers: PlayerLobbyInfo[], mapId?: MapId, edition = newYearEdition()): void {
    this.clearTutorialSession(true);
    this.audio.unlock();
    this.setMap(mapId ?? this.currentMapId, false, edition);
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
    this.prevPlayerRank = 1;
    this.voiceDirector.reset();
    this.activeVoiceCallout = null;
    this.voiceCalloutTimer = 0;
    this.keys.clear();
    this.camInitialized = false;
    this.replayRecorder.start(this.racers, this.currentMapId, this.edition);
    this.beginGrid();
    this.syncRacerTransforms(0);
    this.emitHud();
  }

  private beginGrid(): void {
    this.mode = 'intro';
    this.gridStartedAt = performance.now();
    this.gridIndex = 0;
    this.countdownTimer = 0;
    this.lastCountdownInt = LIGHTS_SECONDS + 1;
    this.audio.setRaceBgmActive(true);
  }

  private endGrid(): void {
    this.grid?.dispose();
    this.grid = null;
    this.gridIndex = -1;
    this.camInitialized = false;
  }

  private startLights(seconds: number): void {
    if (this.mode === 'intro') this.endGrid();
    this.mode = 'countdown';
    this.countdownTimer = seconds;
    if (seconds !== this.lastCountdownInt && seconds > 0) {
      this.lastCountdownInt = seconds;
      this.audio.playCountdown(false);
    }
    this.emitHud();
  }

  public setMultiplayerCountdown(seconds: number): void {
    if (!this.isMultiplayer || (this.mode !== 'intro' && this.mode !== 'countdown')) return;
    if (seconds > LIGHTS_SECONDS) {
      // Correct slow-loading clients without relying on synchronized device clocks.
      const elapsed = gridDuration(this.racers.length) + LIGHTS_SECONDS - seconds;
      if (elapsed > 0) this.gridStartedAt = Math.min(this.gridStartedAt, performance.now() - elapsed * 1000);
      return;
    }
    this.startLights(seconds);
  }

  public triggerMultiplayerGo(startAt = Date.now()): void {
    if (!this.isMultiplayer || (this.mode !== 'intro' && this.mode !== 'countdown')) return;
    if (this.mode === 'intro') this.endGrid();
    this.countdownTimer = 0;
    this.raceTime = THREE.MathUtils.clamp((Date.now() - startAt) / 1000, 0, 1);
    this.mode = 'playing';
    this.audio.playCountdown(true);
    this.audio.setRaceBgmActive(true);
    this.showStartBanner(1.2);
    this.emitHud();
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
    if (event.ownerId === this.playerId && event.flight?.phase !== 'intercept' && event.action?.phase !== 'deflect') return;
    if (event.kind === 'round' && event.round) return this.receiveRound({ ...event, round: event.round });
    if (event.kind === 'tactic') return this.receiveTactic(event);
    if (event.kind === 'flight') {
      this.receiveFlight(event);
      return;
    }
    const owner = this.racers.find((r) => r.id === event.ownerId);
    const hoverH = owner ? this.getKartHoverHeight(owner, this.raceTime) : this.isAirMap() ? 0.9 : 0;
    const evPos = roadToWorld(event.s, event.lat, 0.75 + hoverH);
    if (event.weaponId) this.spawnWeaponFlash(event.weaponId, evPos);
    if (event.kind === 'oil') {
      this.spawnOilSlick(event.eventId, event.ownerId, event.s, event.lat);
      this.audio.playWeaponFire('oil', evPos);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'oil', weaponId: 'oil', eventId: event.eventId, ownerId: event.ownerId, s: event.s, lat: event.lat, color: 0x8b5cf6 });
    } else if (event.kind === 'ice') {
      this.spawnIcePatch(event.eventId, event.ownerId, event.s, event.lat);
      this.audio.playWeaponFire('ice', evPos);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'ice', weaponId: 'ice', eventId: event.eventId, ownerId: event.ownerId, s: event.s, lat: event.lat, color: 0x67e8f9 });
    } else if (event.kind === 'mine') {
      this.spawnPlasmaMine(event.eventId, event.ownerId, event.s, event.lat);
      this.audio.playWeaponFire('mine', evPos);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'mine', weaponId: 'mine', eventId: event.eventId, ownerId: event.ownerId, s: event.s, lat: event.lat, color: 0xfb7185 });
    } else if (event.kind === 'rocket') {
      this.spawnRocket(
        event.eventId,
        event.ownerId,
        event.s,
        event.lat,
        event.targetId ?? null,
        event.cruiseAlt ?? 25.5,
        event.cruiseSpeed ?? 154,
        0.95 + hoverH,
      );
      this.audio.playWeaponFire('rocket', evPos);
      this.replayRecorder.recordEvent({
        t: this.raceTime,
        kind: 'rocket',
        weaponId: 'rocket',
        eventId: event.eventId,
        ownerId: event.ownerId,
        targetId: event.targetId ?? null,
        s: event.s,
        lat: event.lat,
        color: 0xf97316,
        cruiseAlt: event.cruiseAlt,
        cruiseSpeed: event.cruiseSpeed,
      });
      const target = event.targetId ? this.racers.find((r) => r.id === event.targetId) : null;
      this.recordCombatBroadcast({
        id: event.eventId,
        attacker: owner,
        victim: target,
        source: 'rocket',
        verb: target ? 'LOCKED' : 'FIRED',
        tone: 'fired',
      });
    } else if (event.kind === 'shock' || event.kind === 'sonic') {
      if (owner) {
        if (event.kind === 'shock') {
          owner.empFlashTimer = 0.72;
        }
        this.audio.playWeaponFire(event.kind, evPos);
        this.spawnBurst(this.racerWorldPos(owner, 0, 0, 1.0), event.kind === 'sonic' ? 0xa3e635 : 0x38bdf8, 16);
        if (event.kind === 'sonic') {
          this.spawnSonicWave(this.racerWorldPos(owner, 2.0, 0, 0.85), owner.s, 0xa3e635, 11.5, 0.58);
        } else {
          this.spawnElectricArc(this.racerWorldPos(owner, 0, 0, 0.75), 0x38bdf8, 12, 0.52);
        }
        this.replayRecorder.recordEvent({ t: this.raceTime, kind: event.kind, weaponId: event.kind, eventId: event.eventId, ownerId: event.ownerId, s: owner.s, lat: owner.lat, color: event.kind === 'sonic' ? 0xa3e635 : 0x38bdf8 });
        this.recordCombatBroadcast({
          id: event.eventId,
          attacker: owner,
          source: event.kind,
          verb: 'FIRED',
          tone: 'fired',
        });
      }
    } else if (event.kind === 'sawblade') {
      this.spawnSawblade(event.eventId, event.ownerId, event.s, event.lat, 12);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'sawblade', eventId: event.eventId, ownerId: event.ownerId, latVel: 12, s: event.s, lat: event.lat, color: 0xfacc15 });
    } else if (event.kind === 'caltrop') {
      this.spawnCaltropFan(event.eventId, event.ownerId, event.s, event.lat, true);
    } else if (event.kind === 'napalm') {
      this.spawnNapalmPatch(event.eventId, event.ownerId, event.s, event.lat);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'napalm', eventId: event.eventId, ownerId: event.ownerId, s: event.s, lat: event.lat, color: 0xf97316 });
    } else if (event.kind === 'mortar') {
      this.spawnMortar(event.eventId, event.ownerId, event.s, event.lat);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'mortar', eventId: event.eventId, ownerId: event.ownerId, s: event.s, lat: event.lat, color: 0x10b981 });
    } else if (event.kind === 'ability') {
      const owner = this.racers.find((r) => r.id === event.ownerId);
      if (owner && event.abilityId) {
        const def = getCharacter(owner.customization.characterId);
        if (event.abilityId === 'sawblade') this.spawnSawblade(event.eventId + '-saw', owner.id, event.s + 2.8, event.lat, event.latVel ?? 14);
        if (event.abilityId === 'mortar') this.spawnMortar(event.eventId + '-mrt', owner.id, event.s, event.lat);
        if (event.abilityId === 'harpoon' && event.targetId) this.spawnHarpoonTether(owner.id, event.targetId);
        if (event.abilityId === 'cloakSpike') this.spawnCaltropFan(event.eventId + '-cal', owner.id, event.s - 3.6, event.lat, true);
        if (event.abilityId === 'cryoNova') this.spawnIcePatch(event.eventId + '-ice', owner.id, event.s - 3.6, event.lat);
        if (event.abilityId === 'gatling') owner.gatlingTimer = def.abilityDuration;
        if (event.abilityId === 'ramPlow') owner.ramPlowTimer = def.abilityDuration;
        if (event.abilityId === 'cloakSpike') owner.phaseTimer = def.abilityDuration;
        if (event.abilityId === 'harpoon') owner.harpoonTimer = def.abilityDuration;
        if (event.abilityId === 'napalm') owner.napalmTimer = def.abilityDuration;
        this.audio.playAbility(event.abilityId, evPos);
        this.spawnAbilityFlash(event.abilityId, event.s, event.lat, hoverH);
        const abHex = new THREE.Color(def.accentColor).getHex();
        this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'ability', targetId: event.targetId, latVel: event.latVel, abilityId: event.abilityId, eventId: event.eventId, ownerId: event.ownerId, s: event.s, lat: event.lat, color: abHex });
        this.recordCombatBroadcast({
          id: event.eventId,
          attacker: owner,
          source: event.abilityId,
          verb: 'USED',
          tone: 'fired',
        });
      }
    }
  }

  public applyRemoteCratePickup(crateIndex: number, respawnAtMs: number): void {
    const crate = this.world.crates.find((c) => c.index === crateIndex);
    if (crate) {
      crate.respawnAt = this.raceTime + Math.max(2, (respawnAtMs - Date.now()) / 1000);
      crate.group.visible = false;
      crate.beacon.visible = false;
      const def = WEAPON_CRATES.find((c) => c.index === crateIndex);
      if (def) {
        this.replayRecorder.recordEvent({
          t: this.raceTime,
          kind: 'pickup',
          crateIndex,
          isPlayer: false,
          s: def.s,
          lat: def.lat,
          color: 0xfef08a,
        });
      }
    }
  }

  public applyRemoteHit(targetId: string, kind: CombatHitKind, ownerId?: string, eventId?: string): void {
    const target = this.racers.find((r) => r.id === targetId);
    if (!target) return;
    const owner = ownerId ? this.racers.find((r) => r.id === ownerId) : null;
    if (eventId) {
      this.rounds.remove(eventId);
      const blade = this.sawblades.find(sb => sb.eventId === eventId);
      if (blade) blade.ttl = 0;
      const trap = this.oils.find(o => o.eventId === eventId);
      if (trap) trap.ttl = 0;
    }
    if (kind === 'rocket' && eventId) {
      const rocket = this.rockets.find(r => r.eventId === eventId);
      if (rocket) this.removeMissile(rocket);
    }
    const dur = kind === 'ramPlow' ? 0.95 : kind === 'mortar' || kind === 'mine' ? 0.85 : kind === 'ice' || kind === 'cryoNova' ? 0.72 : 0.68;
    const outcome =
      kind === 'rocket'
        ? applyRocketFlip(target, true)
        : applyHitToRacer(target, dur, kind);
    this.recordCombatBroadcast({
      attacker: owner,
      victim: target,
      source: kind,
      verb: formatImpactVerb(kind, outcome),
      tone: outcome === 'hit' ? 'hit' : 'blocked',
    });
    const profile = CRASH_PROFILES[kind] ?? CRASH_PROFILES.shock;
    this.replayRecorder.recordEvent({
      t: this.raceTime,
      kind: 'impact',
      impactKind: kind,
      eventId,
      ownerId: owner?.id,
      victimId: target.id,
      s: target.s,
      lat: target.lat,
      color: profile.fxHex,
      blocked: outcome !== 'hit',
    });
    if (outcome === 'hit') {
      if (owner) this.displaceOnHit(owner, target, kind);
      const hitPos = this.racerWorldPos(target, 0, 0, 1.0);
      this.spawnBurst(hitPos, profile.fxHex, 22);
      this.spawnBurst(hitPos, profile.fxSecondaryHex, 10);
      if (kind === 'sonic') {
        this.spawnSonicWave(hitPos, target.s, 0xa3e635, 7.2, 0.48);
      } else if (kind === 'shock' || kind === 'emp' || kind === 'harpoon') {
        target.empFlashTimer = 0.65;
        this.spawnElectricArc(hitPos, profile.fxHex, 6.2, 0.48);
      } else {
        this.spawnShockwave(this.racerWorldPos(target, 0, 0, 0.45), profile.fxHex, kind === 'rocket' || kind === 'mine' || kind === 'mortar' ? 7.5 : 5.5, 0.48);
      }
      if (kind === 'rocket' || kind === 'mine' || kind === 'mortar' || kind === 'napalm') {
        this.spawnBlast(hitPos, kind === 'rocket' ? 5.8 : 4.8, 0.56, kind === 'napalm' ? 0xff7b1a : kind === 'mine' ? 0xff7b9c : 0xffb347);
        this.spawnSmokePuff(hitPos, 2.2, 4, 0x475569);
      } else if (kind === 'ice' || kind === 'cryoNova') {
        this.spawnSmokePuff(hitPos, 1.7, 3, 0xe0f2fe);
      } else if (kind === 'oil' || kind === 'caltrop') {
        this.spawnSmokePuff(hitPos, 1.6, 2, 0x2e1065);
      }
      this.audio.playImpact(kind, target.isPlayer ? undefined : hitPos);
      if (target.isPlayer) {
        this.trauma = Math.min(1, this.trauma + 0.58);
        this.hitstopTimer = 0.04;
        this.showBanner(profile.bannerText, profile.bannerTone, 1.2);
      }
      this.triggerVoice(target, 'hit');
    }
  }

  /** One event shape feeds the local simulation, online relay and saved race. */
  private publishTactic(action: TacticEvent): void {
    const event: WorldHazardEvent = {
      eventId: [action.id, action.phase, action.targetId, action.reference, action.aim].join(':'),
      kind: 'tactic', action, ownerId: action.ownerId, targetId: action.targetId, s: action.s, lat: action.lat,
    };
    this.receiveTactic(event);
    if (this.isMultiplayer && action.ownerId === this.playerId) this.callbacks.onEmitEvent?.(event);
  }

  private receiveTactic(event: WorldHazardEvent): void {
    if (!event.action) return;
    this.replayRecorder.recordEvent({ ...event, kind: 'tactic', color: 0xffffff, t: this.raceTime });
    this.tactics.apply(event.action, this.racers, false);
  }

  private tacticFeedback(e: TacticEvent, owner: RacerEntity, target?: RacerEntity, blocked = false) {
    const live = this.mode !== 'replay';
    const now = live ? this.raceTime : this.replayTime;
    const lift = this.getKartHoverHeight(owner, now);
    const pos = roadToWorld(e.s, e.lat, lift + .9);
    const slot = TACTICS[e.move];
    const driver = getCharacter(owner.customization.characterId);
    const item = WEAPONS.find(w => w.id === slot);
    const color = new THREE.Color(item?.color ?? driver.accentColor).getHex();
    const label = item?.name ?? driver.abilityName;
    if (e.move === 'markLane') {
      const rocket = this.rockets.find(r => r.eventId === e.id);
      if (e.phase === 'launch') {
        if (rocket) { rocket.committed = e.lat; rocket.diverted = !!e.aim; }
        if (target?.isPlayer && live) {
          this.showBanner(e.aim ? 'DECOY LOCKED' : 'DIVE · LEAVE THE RING', e.aim ? 'boost' : 'warn', .85);
          this.audio.playUiTick();
        }
      } else if (e.phase === 'miss') {
        this.spawnBurst(pos, 0xffb251, 12);
        if (rocket) this.removeMissile(rocket);
      }
      return;
    }
    if (e.phase === 'launch') {
      if (!live || (!owner.isPlayer && !owner.isAI)) {
        if (item) {
          this.audio.playWeaponFire(item.id, pos);
          this.spawnWeaponFlash(item.id, pos);
        } else {
          this.audio.playAbility(driver.abilityId, pos);
          this.spawnAbilityFlash(driver.abilityId, e.s, e.lat, lift);
        }
      }
      if (live) {
        this.recordCombatBroadcast({ attacker: owner, victim: target, source: slot, label, verb: 'USED', tone: 'fired' });
        if (owner.isPlayer && !this.tutorialActive) {
          const text = e.move === 'nitro' ? (owner.nitroReserve ? 'NITRO · 1 LEFT' : 'NITRO · EMPTY')
            : e.move === 'sling' ? 'DRAFT · TAP E TO RELEASE' : label.toUpperCase();
          this.showBanner(text, 'boost', 1);
        }
      }
      return;
    }
    if (e.phase === 'pulse') {
      if (e.move === 'salvo') {
        for (const lane of [0, e.aim * 4.4]) {
          const landing = roadToWorld(e.s + 54, lane, lift + .45);
          this.spawnBlast(landing, 3, .36, 0xff6036);
          this.spawnBurst(landing, 0xffcb5c, 13);
        }
        return;
      }
      const muzzle = this.racerWorldPos(owner, 2, 0, .9);
      this.spawnBurst(muzzle, color, 5);
      if (target?.isPlayer && live && e.aim === 1) this.showBanner('MARKED · BREAK SIGHT', 'warn', .7);
      return;
    }
    if (e.phase === 'deflect') {
      if (e.reference) this.removeFlight(e.reference);
      const rocket = this.rockets.find(r => r.eventId === e.reference);
      if (rocket) this.removeMissile(rocket);
      this.spawnBurst(pos, 0x68eaff, 20);
      this.audio.playRespawnShield();
      if (live && owner.isPlayer) this.showBanner('REBOUND BOOST', 'boost', .9);
      return;
    }
    if (e.phase === 'break') {
      if (live && owner.isPlayer && e.move === 'sling') this.showBanner('DRAFT LOST', 'warn', .8);
      return;
    }
    if (e.phase === 'clear') {
      this.spawnBurst(pos, color, 8);
      return;
    }
    if (!target) return;
    const hit = this.racerWorldPos(target, 0, 0, .8);
    const boost = e.phase === 'boost';
    this.spawnBurst(hit, color, 16);
    if (boost) this.audio.playBoost(hit);
    else this.audio.playImpact(e.move === 'salvo' ? 'mortar' : e.move === 'airCannon' ? 'sonic' : 'ice', hit);
    if (!live) return;
    const verb = blocked ? 'SHIELDED' : boost ? 'BOOSTED' : e.phase === 'push' ? 'PUSHED'
      : e.phase === 'slip' ? 'ICED' : 'SLOWED';
    this.recordCombatBroadcast({ attacker: owner, victim: target, source: slot, label, verb,
      tone: blocked ? 'blocked' : boost ? 'fired' : 'hit' });
    if (target.isPlayer) this.showBanner(verb + ' · ' + label.toUpperCase(), boost || blocked ? 'boost' : 'hit', .95);
  }

  private removeMissile(rocket: ActiveRocket): void {
    this.tactics.remove(rocket.eventId);
    this.audio.stopMissileScreech(rocket.eventId);
    this.scene.remove(rocket.mesh);
    disposeObject3D(rocket.mesh);
    const index = this.rockets.indexOf(rocket);
    if (index >= 0) this.rockets.splice(index, 1);
  }

  private stepTactics(playback: boolean): void {
    this.tactics.update(playback ? this.replayTime : this.raceTime, this.racers, playback, this.isAirMap(),
      this.camera.position, this.comfort.reducedMotion);
  }

  public triggerPlayerWeapon(): void {
    const player = this.racers.find((r) => r.isPlayer);
    if (!player || !player.heldWeapon || player.crash || player.finished || this.mode !== 'playing') return;
    const weapon = player.heldWeapon;
    if (this.tutorialActive && !this.tutorialCompleted) {
      const drill = TUTORIAL_DRILLS[this.tutorialDrillIndex];
      if (drill?.targetKind === 'weapon' && !this.tutorialActionTriggered) {
        this.markTutorialActionTriggered(`${getWeapon(weapon).name.toUpperCase()} FIRED!`);
      }
    }
    player.heldWeapon = null;
    this.fireWeapon(player, weapon);
    this.emitHud();
  }

  public triggerPlayerAbility(): void {
    const player = this.racers.find((r) => r.isPlayer);
    if (!player || player.finished || player.crash || this.mode !== 'playing') return;
    this.useRaceAbility(player);
  }

  private useRaceAbility(racer: RacerEntity): void {
    if (racer.crash || racer.finished || racer.abilityCooldown > 0) return;
    const ability = getCharacter(racer.customization.characterId).abilityId;
    const target = ability === 'harpoon' ? this.racers.filter(r => !r.crash && !r.phaseTimer &&
      inSight(racer, r, 48, 5)).sort((a,b) => a.s - b.s)[0] : undefined;
    if (ability === 'harpoon' && !target) {
      if (racer.isPlayer) this.showBanner('HARPOON · LINE UP WITHIN 48 M', 'info', .9);
      return;
    }
    if (ability === 'mortar' && !clearSalvoArc(racer.s, 52)) {
      if (racer.isPlayer) this.showBanner('NO CLEAR ARC', 'warn', .8);
      return;
    }
    const fired = activateCharacterAbility(racer);
    if (!fired) return;
    const def = getCharacter(racer.customization.characterId);
    if (this.tutorialActive && !this.tutorialCompleted && racer.isPlayer) {
      const drill = TUTORIAL_DRILLS[this.tutorialDrillIndex];
      if (drill?.targetKind === 'ability' && !this.tutorialActionTriggered) {
        this.markTutorialActionTriggered(`${def.abilityName.toUpperCase()} ACTIVE!`);
      }
    }
    const abPos = this.racerWorldPos(racer, -1.2, 0, 0.45);
    this.audio.playAbility(fired, racer.isPlayer ? undefined : abPos);
    if (racer.isPlayer) {
      this.trauma = Math.min(1, this.trauma + 0.32);
      this.abilityCue = { driver: def.id, startedAt: this.raceTime, locked: false };
    }
    this.spawnAbilityFlash(fired, racer.s, racer.lat, this.getKartHoverHeight(racer, this.raceTime));
    this.triggerVoice(racer, 'ability');
    const abHex = new THREE.Color(def.accentColor).getHex();
    this.spawnBurst(abPos, abHex, 16);
    this.spawnShockwave(abPos, abHex, fired === 'cryoNova' ? 14 : 5.8, 0.52);

    const eventId = `ab-${racer.id}-${Math.floor(this.raceTime * 1000)}`;
    const latVel = fired === 'sawblade' ? (Math.sign(racer.steer) || (racer.lat > 0 ? -1 : 1)) * 14 : undefined;
    const event = { eventId, kind: 'ability' as const, ownerId: racer.id, abilityId: fired,
      s: racer.s, lat: racer.lat, targetId: target?.id, latVel };
    this.replayRecorder.recordEvent({ ...event, t: this.raceTime, color: abHex });
    if (this.isMultiplayer && racer.isPlayer) this.callbacks.onEmitEvent?.(event);
    this.recordCombatBroadcast({ id: eventId, attacker: racer, victim: target, source: fired,
      verb: target ? 'LOCKED' : 'USED', tone: 'fired' });

    if (fired === 'sawblade') {
      this.spawnSawblade(eventId + '-saw', racer.id, racer.s + 2.8, racer.lat, latVel!);
    } else if (fired === 'cloakSpike') {
      this.spawnCaltropFan(eventId + '-cal', racer.id, racer.s - 3.6, racer.lat, true);
    } else if (fired === 'napalm') {
      const tail = this.racerWorldPos(racer, -2, 0, .55);
      this.spawnBlast(tail, 3.1, .42, 0xff9b38);
      this.spawnSmokePuff(tail, 1.5, 3, 0x64748b);
    } else if (fired === 'mortar') {
      this.spawnMortar(eventId + '-mrt', racer.id, racer.s, racer.lat);
    } else if (fired === 'harpoon' && target) {
      if (racer.isPlayer && this.abilityCue) this.abilityCue.locked = true;
      this.spawnHarpoonTether(racer.id, target.id);
      racer.speed += 10.5;
      racer.boostTimer = Math.max(racer.boostTimer, 1.4);
      racer.boostPower = Math.max(racer.boostPower, 16);
      this.resolveCombatHit(racer, target, 'harpoon', eventId + '-hp', .72);
    } else if (fired === 'cryoNova') {
      this.triggerAreaPulse(racer, 14, 'cryoNova', eventId, .72);
      this.spawnIcePatch(eventId + '-ice', racer.id, racer.s - 3.6, racer.lat);
    } else if (fired === 'ramPlow') {
      this.spawnBurst(this.racerWorldPos(racer, 2, 0, .5), abHex, 18);
    }
    this.emitHud();
  }

  private launchRound(racer: RacerEntity, kind: RoundKind, eventId: string) {
    const shot = aimRound(kind, racer, this.racers, eventId);
    this.receiveRound(shot);
    if (this.isMultiplayer && racer.isPlayer) this.callbacks.onEmitEvent?.({ ...shot, kind: 'round' });
  }

  private receiveRound(shot: Shot) {
    const { kind } = shot.round;
    this.rounds.add(shot, this.raceTime, this.isAirMap() ? .9 : 0);
    this.replayRecorder.recordEvent({ ...shot, kind: 'round', t: this.raceTime, color: CRASH_PROFILES[kind].fxHex });
    const shooter = this.racers.find(r => r.id === shot.ownerId);
    if (kind !== 'gatling') {
      this.recordCombatBroadcast({ attacker: shooter, source: kind, verb: 'FIRED', tone: 'fired' });
      if (shooter && !shooter.isPlayer && !shooter.isAI) {
        shooter.weaponAnimKind = kind;
        shooter.weaponAnimTimer = .7;
        const origin = roadToWorld(shot.s, shot.lat, this.isAirMap() ? 1.75 : .85);
        this.audio.playWeaponFire(kind, origin);
        this.spawnWeaponFlash(kind, origin);
      }
      const player = this.racers.find(r => r.isPlayer);
      if (player && shooter !== player && kind === 'mine' &&
          Math.abs(player.s + player.speed * .58 - shot.round.endS) < 8 && Math.abs(player.lat - shot.round.endLat) < 5) {
        this.showBanner('PLASMA · LEAVE THE RING', 'warn', .65);
      }
    }
  }

  private stepRounds(playback: boolean) {
    const lift = this.isAirMap() ? .9 : 0;
    this.rounds.step(playback ? this.replayTime : this.raceTime, lift, this.racers, playback,
      (shot, s, lat, hits) => {
        const owner = this.racers.find(r => r.id === shot.ownerId);
        if (!owner) return;
        const kind = shot.round.kind;
        const pos = roadToWorld(s, lat, lift + .55);
        if (kind !== 'gatling') this.spawnBurst(pos, CRASH_PROFILES[kind].fxHex, 16);
        for (const victim of hits) {
          this.resolveCombatHit(owner, victim, kind, shot.eventId, kind === 'mine' ? .85 : .7);
        }
        if (hits.length || kind === 'gatling' || s >= FINISH_S) return;
        // A missed shot becomes a single road hazard at its actual landing point.
        const eventId = shot.eventId + '-land';
        if (kind === 'mine') this.spawnPlasmaMine(eventId, owner.id, s, lat);
        else if (kind === 'ice') this.spawnIcePatch(eventId, owner.id, s, lat);
        else this.spawnOilSlick(eventId, owner.id, s, lat);
        const event = { eventId, kind, ownerId: owner.id, s, lat };
        this.replayRecorder.recordEvent({ ...event, t: this.raceTime, color: CRASH_PROFILES[kind].fxHex });
        if (this.isMultiplayer && owner.isPlayer) this.callbacks.onEmitEvent?.(event);
      });
  }

  /** Only the firing client resolves disc and blade collisions. Other clients play
   * the resulting events, and playback never mutates the recorded racer pose. */
  private publishFlight(owner: RacerEntity, flight: FlightEvent, s: number, lat: number, targetId?: string): void {
    const event: WorldHazardEvent = {
      kind: 'flight', flight, ownerId: owner.id, targetId, s, lat,
      eventId: flight.attackId + '-' + flight.phase,
    };
    this.receiveFlight(event);
    if (this.isMultiplayer && owner.isPlayer) this.callbacks.onEmitEvent?.(event);
  }

  private receiveFlight(event: WorldHazardEvent): void {
    if (!event.flight) return;
    const ev: ReplayEvent = {
      ...event, kind: 'flight', t: this.raceTime, color: FLIGHT_COLOR[event.flight.move],
    };
    this.replayRecorder.recordEvent(ev);
    this.applyFlightEvent(ev);
  }

  private removeFlight(id: string): void {
    this.flights.get(id)?.dispose();
    this.flights.delete(id);
  }

  private applyFlightEvent(ev: ReplayEvent, seeking = false): void {
    const f = ev.flight;
    if (!f || !ev.ownerId) return;
    const owner = this.racers.find(r => r.id === ev.ownerId);
    if (!owner) return;
    const live = this.mode !== 'replay' && !seeking;
    const now = live ? this.raceTime : this.replayTime;
    const pos = roadToWorld(ev.s, ev.lat, 1 + this.getKartHoverHeight(owner, now));
    if (f.phase === 'launch') {
      if (this.flights.has(f.attackId) || now - f.at >= FLIGHT_LIFE[f.move]) return;
      if (f.move === 'interceptor') {
        for (const [id, other] of this.flights) {
          if (other.ownerId === owner.id && other.start.move === f.move) this.removeFlight(id);
        }
      }
      const actor = new CombatFlight(f, owner.id, ev.s, ev.lat, this.textures.combatProps);
      this.flights.set(f.attackId, actor);
      actor.place(now, owner, this.getKartHoverHeight(owner, now), this.comfort.reducedMotion);
      this.scene.add(actor.mesh);
      if (actor.marker) this.scene.add(actor.marker);
      if (!seeking && (!live || (this.isMultiplayer && !owner.isPlayer))) {
        if (f.move === 'railReturn') {
          this.audio.playAbility('sawblade', pos);
          this.spawnAbilityFlash('sawblade', ev.s, ev.lat, this.getKartHoverHeight(owner, now));
        } else {
          const weapon = f.move === 'skipDisc' ? 'ice' : 'shock';
          this.audio.playWeaponFire(f.move, pos);
          this.spawnWeaponFlash(weapon, pos);
        }
        if (live) {
          const source = f.move === 'railReturn' ? 'sawblade' : f.move === 'skipDisc' ? 'ice' : 'shock';
          this.recordCombatBroadcast({ attacker: owner, source, tone: 'fired',
            verb: f.move === 'interceptor' ? 'DEPLOYED' : 'FIRED',
            label: source === 'sawblade' ? 'Rail Return' : getWeapon(source).name });
        }
      }
      return;
    }

    const actor = this.flights.get(f.attackId);
    if (f.phase === 'bank') {
      if (actor) actor.bankLane = f.aim;
      if (live && owner.isPlayer) this.showBanner('RETURN · HOLD THE RING', 'info', .72);
    } else if (f.phase === 'skip') {
      if (actor) actor.skipAt = f.at;
    } else {
      this.removeFlight(f.attackId);
    }
    if (seeking || f.phase === 'expire') return;
    this.spawnBurst(pos, ev.color, 12);
    if (f.phase === 'intercept') {
      if (f.missileId) this.tactics.remove(f.missileId);
      const index = this.rockets.findIndex(r => r.eventId === f.missileId);
      if (index >= 0) {
        const [rocket] = this.rockets.splice(index, 1);
        this.audio.stopMissileScreech(rocket.eventId);
        this.scene.remove(rocket.mesh);
        disposeObject3D(rocket.mesh);
      }
      this.audio.playRespawnShield();
      if (live) {
        if (owner.isPlayer) this.showBanner('MISSILE INTERCEPTED', 'boost', 1.15);
        this.recordCombatBroadcast({ attacker: owner, source: 'shock', label: getWeapon('shock').name, verb: 'INTERCEPTED', tone: 'blocked' });
      }
    } else if (f.phase === 'contact') {
      const target = this.racers.find(r => r.id === ev.targetId);
      if (!target) return;
      this.audio.playImpact('ice', target.isPlayer ? undefined : pos);
      if (!live) return;
      const outcome = applyDiscDrag(target);
      if (outcome === 'hit') {
        owner.hitsLanded++;
        if (target.isPlayer) this.showBanner('DISC DRAG', 'hit', 1.15);
      }
      this.recordCombatBroadcast({ attacker: owner, victim: target, source: 'ice', label: getWeapon('ice').name,
        verb: outcome === 'hit' ? 'SLOWED' : formatImpactVerb('ice', outcome),
        tone: outcome === 'hit' ? 'hit' : 'blocked' });
    } else if (f.phase === 'catch') {
      if (live) owner.abilityCooldown = Math.max(0, owner.abilityCooldown - 6);
      if (owner.isPlayer) {
        this.audio.playPickup();
        if (live) this.showBanner('BLADE CAUGHT · −6s', 'boost', 1.1);
      }
    } else if (f.phase === 'bank') {
      this.audio.playImpact('sawblade', pos);
    }
  }

  private stepFlights(now: number, replay: boolean): void {
    for (const [id, actor] of this.flights) {
      const owner = this.racers.find(r => r.id === actor.ownerId);
      const { start } = actor;
      const age = now - start.at;
      if (!owner || owner.finished || age > FLIGHT_LIFE[start.move] + .12) {
        this.removeFlight(id);
        continue;
      }
      const previous = actor.s;
      actor.place(now, owner, this.getKartHoverHeight(owner, now), this.comfort.reducedMotion);
      const authority = !replay && (!this.isMultiplayer || owner.isPlayer);
      const distanceSq = actor.mesh.position.distanceToSquared(this.camera.position);
      actor.mesh.visible = distanceSq < 220 ** 2;
      if (actor.marker) actor.marker.visible = actor.mesh.visible;
      if (start.move !== 'interceptor' && distanceSq < 85 ** 2 && !this.comfort.reducedMotion &&
          now - actor.lastTrail >= .04) {
        actor.lastTrail = now;
        this.spawnBurst(actor.mesh.position, FLIGHT_COLOR[start.move], 2);
      }
      if (actor.s >= FINISH_S || owner.s >= FINISH_S) {
        this.removeFlight(id);
        continue;
      }
      if (start.move === 'interceptor') {
        if (age >= FLIGHT_LIFE.interceptor) this.removeFlight(id);
        continue;
      }
      if (!replay && !actor.warned && !owner.isPlayer) {
        const player = this.racers.find(r => r.isPlayer);
        if (player && player.s > actor.s && player.s - actor.s < 28 && Math.abs(player.lat - actor.lat) < 3) {
          this.showBanner(start.move === 'skipDisc' ? 'DISC · CHANGE LANE' : 'BLADE INCOMING', 'warn', .7);
          this.audio.playUiTick();
          actor.warned = true;
        }
      }
      if (!authority) {
        if (age >= FLIGHT_LIFE[start.move]) this.removeFlight(id);
        continue;
      }
      const phase = (kind: FlightEvent['phase'], aim = start.aim, targetId?: string) =>
        this.publishFlight(owner, { ...start, phase: kind, at: now, aim }, actor.s, actor.lat, targetId);
      const minS = Math.min(previous, actor.s);
      const maxS = Math.max(previous, actor.s);
      if (start.move === 'skipDisc') {
        let trap: { s: number; eventId: string } | undefined;
        for (const { shot } of this.tactics.active.values()) {
          if (shot.move === 'snare' && shot.id !== actor.skippedTrap && shot.s >= minS - 1 &&
              shot.s <= maxS + 10 && Math.abs(shot.lat - actor.lat) < 2.15 &&
              (!trap || shot.s < trap.s)) trap = { s: shot.s, eventId: shot.id };
        }
        for (const oil of this.oils) {
          if (oil.eventId === actor.skippedTrap || oil.s < minS - 1 || oil.s > maxS + 10 ||
              Math.abs(oil.lat - actor.lat) >= 1.9) continue;
          if (!trap || oil.s < trap.s) trap = oil;
        }
        if (trap && actor.skipAt === undefined) {
          phase('skip');
          actor.skippedTrap = trap.eventId;
        } else if (trap && trap.eventId !== actor.skippedTrap && trap.s <= maxS + 1) {
          phase('expire');
          continue;
        }
      } else if (age >= BANK_TIME && actor.bankLane === undefined) {
        phase('bank', owner.lat);
      }
      let first: RacerEntity | undefined;
      for (const rival of this.racers) {
        if (rival === owner || rival.finished || actor.hits.has(rival.id) ||
            rival.s < minS - 1.45 || rival.s > maxS + 1.45 || Math.abs(rival.lat - actor.lat) >= 1.65) continue;
        if (start.move === 'skipDisc') {
          if (!first || rival.s < first.s) first = rival;
        } else {
          actor.hits.add(rival.id);
          const returning = actor.bankLane !== undefined;
          if (returning && !this.isMultiplayer && this.tactics.deflect(rival, now, id)) break;
          this.resolveCombatHit(owner, rival, 'sawblade', id + (returning ? '-return-' : '-') + rival.id, .8);
        }
      }
      if (first) phase('contact', 0, first.id);
      if (age >= FLIGHT_LIFE[start.move] && this.flights.has(id)) {
        const caught = start.move === 'railReturn' && !owner.crash && Math.abs(owner.lat - actor.lat) < 1.45;
        phase(caught ? 'catch' : 'expire');
      }
    }
  }

  private fireWeapon(racer: RacerEntity, weapon: WeaponId): void {
    racer.weaponAnimTimer = 0.7;
    racer.weaponAnimKind = weapon;
    const firePos = racer.isPlayer ? undefined : this.racerWorldPos(racer, 0, 0, 0.9);
    this.audio.playWeaponFire(weapon, firePos);
    this.spawnWeaponFlash(weapon, this.racerWorldPos(racer, ['rocket','ice','mine','sonic'].includes(weapon) ? 1.5 : -1.3, 0, .86));
    const eventId = `wp-${racer.id}-${weapon}-${Math.floor(this.raceTime * 1000)}-${Math.floor(Math.random() * 999)}`;

    if (weapon === 'turbo') {
      racer.boostTimer = 2.1;
      racer.boostPower = 14;
      racer.speed = Math.max(racer.speed + 11, 48);
      if (racer.isPlayer) {
        this.trauma = Math.min(1, this.trauma + 0.22);
        this.showBanner('NITRO BOOST!', 'boost', 1.1);
      }
      this.triggerVoice(racer, 'boost');
      const p = this.racerWorldPos(racer, -1.2, 0, 0.6);
      this.spawnBurst(p, 0xf59e0b, 18);
      this.spawnBurst(p, 0xfef08a, 10);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'boost', weaponId: 'turbo', eventId, ownerId: racer.id, racerId: racer.id, isPlayer: racer.isPlayer, s: racer.s, lat: racer.lat, color: 0xf59e0b });
      this.spawnShockwave(p, 0xfbbf24, 5.2, 0.42);
      return;
    }

    if (weapon === 'repair') {
      racer.discDrag = racer.frostGrip = 0;
      racer.spinTimer = 0;
      racer.empFlashTimer = 0;
      racer.shieldTimer = Math.max(racer.shieldTimer, 2.1);
      racer.invulnTimer = Math.max(racer.invulnTimer, 0.5);
      if (racer.isPlayer) this.showBanner('REPAIRED & SHIELDED', 'boost', 1.0);
      const rp = this.racerWorldPos(racer, 0, 0, 0.8);
      this.spawnBurst(rp, 0x34d399, 20);
      this.spawnShockwave(rp, 0x34d399, 4.8, 0.48);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'repair', weaponId: 'repair', eventId, ownerId: racer.id, racerId: racer.id, s: racer.s, lat: racer.lat, color: 0x34d399 });
      return;
    }

    if (weapon === 'oil' || weapon === 'ice' || weapon === 'mine') {
      this.launchRound(racer, weapon, eventId);
      return;
    }

    if (weapon === 'sonic') {
      const spPos = this.racerWorldPos(racer, 2.2, 0, 0.85);
      this.spawnBurst(spPos, 0xa3e635, 24);
      this.spawnSonicWave(spPos, racer.s, 0xa3e635, 12.2, 0.58);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'sonic', weaponId: 'sonic', eventId, ownerId: racer.id, s: racer.s, lat: racer.lat, color: 0xa3e635 });
      if (racer.isPlayer) {
        this.trauma = Math.min(1, this.trauma + 0.28);
        this.showBanner('SONIC BLAST!', 'boost', 1.0);
      }
      this.recordCombatBroadcast({ id: `${eventId}-use`, attacker: racer, source: 'sonic', verb: 'FIRED', tone: 'fired' });
      for (const other of this.racers) {
        if (other.id === racer.id || other.finished || other.crash) continue;
        const ds = other.s - racer.s;
        if (ds >= -2 && ds <= 24 && Math.abs(other.lat - racer.lat) <= 6.5) {
          this.resolveCombatHit(racer, other, 'sonic', `${eventId}-${other.id}`, 0.55);
        }
      }
      if (this.isMultiplayer && racer.isPlayer) {
        this.callbacks.onEmitEvent?.({ eventId, kind: 'sonic', ownerId: racer.id, weaponId: 'sonic', s: racer.s, lat: racer.lat });
      }
      return;
    }

    if (weapon === 'shock') {
      racer.empFlashTimer = 0.78;
      const p = this.racerWorldPos(racer, 0, 0, 0.7);
      this.spawnBurst(p, 0x38bdf8, 22);
      this.spawnBurst(p, 0xe0f2fe, 12);
      this.spawnElectricArc(p, 0x38bdf8, 12, 0.55);
      this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'shock', weaponId: 'shock', eventId, ownerId: racer.id, s: racer.s, lat: racer.lat, color: 0x38bdf8 });
      if (racer.isPlayer) {
        this.trauma = Math.min(1, this.trauma + 0.26);
        this.showBanner('SHOCK NOVA!', 'boost', 1.0);
      }
      this.recordCombatBroadcast({ id: `${eventId}-use`, attacker: racer, source: 'shock', verb: 'FIRED', tone: 'fired' });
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

    // Twin Supersonic Top-Attack Homing Rockets — locks 1st & 2nd ahead (or double-taps 1st if solo target)
    const [targetA, targetB] = pickRocketTargets(racer.s, racer.id,
      this.racers.filter(r => !this.tactics.hidden(r, this.raceTime)));
    const sameTarget = Boolean(targetA && targetB && targetA.id === targetB.id);
    const shooterHover = this.getKartHoverHeight(racer, this.raceTime);
    const launchBaseY = 0.95 + shooterHover;
    const salvoSpecs = [
      {
        suffix: 'a',
        latOffset: -0.72,
        target: targetA,
        cruiseAlt: 24.5 + shooterHover,
        cruiseSpeed: 154,
      },
      {
        suffix: 'b',
        latOffset: 0.72,
        target: targetB,
        cruiseAlt: (sameTarget ? 30.5 : 26.5) + shooterHover,
        cruiseSpeed: sameTarget ? 138 : 152,
      },
    ];
    for (const spec of salvoSpecs) {
      const mId = `${eventId}-${spec.suffix}`;
      const startLat = Math.max(-WALL_HALF_WIDTH + 0.3, Math.min(WALL_HALF_WIDTH - 0.3, racer.lat + spec.latOffset));
      const tId = spec.target ? spec.target.id : null;
      this.spawnRocket(
        mId,
        racer.id,
        racer.s + 3.2,
        startLat,
        tId,
        spec.cruiseAlt,
        spec.cruiseSpeed,
        launchBaseY,
      );
      this.rockets[this.rockets.length - 1].diverted = !!(tId && this.tactics.find(tId, 'convoy'));
      this.replayRecorder.recordEvent({
        t: this.raceTime,
        kind: 'rocket',
        weaponId: 'rocket',
        eventId: mId,
        ownerId: racer.id,
        targetId: tId,
        s: racer.s + 3.2,
        lat: startLat,
        color: 0xf97316,
        cruiseAlt: spec.cruiseAlt,
        cruiseSpeed: spec.cruiseSpeed,
      });
      if (this.isMultiplayer && racer.isPlayer) {
        this.callbacks.onEmitEvent?.({
          eventId: mId,
          kind: 'rocket',
          ownerId: racer.id,
          weaponId: 'rocket',
          s: racer.s + 3.2,
          lat: startLat,
          targetId: tId ?? undefined,
          cruiseAlt: spec.cruiseAlt,
          cruiseSpeed: spec.cruiseSpeed,
        });
      }
    }
    this.recordCombatBroadcast({
      id: `${eventId}-lock`,
      attacker: racer,
      victim: targetA,
      source: 'rocket',
      verb: targetA ? 'LOCKED' : 'FIRED',
      tone: 'fired',
    });
    const launchPos = this.racerWorldPos(racer, 1.8, 0, 0.85);
    this.spawnSmokePuff(launchPos, 1.8, 4, 0xe2e8f0);
    this.spawnBlast(launchPos, 3.4, 0.36, 0xffb347);
    this.spawnBurst(launchPos, 0xf97316, 18);
    this.spawnBurst(launchPos, 0xfef08a, 12);
    this.spawnShockwave(launchPos, 0xf97316, 4.8, 0.36);
    if (racer.isPlayer) {
      this.trauma = Math.min(1, this.trauma + 0.32);
      const banner =
        targetA && targetB && !sameTarget
          ? 'TWO TARGETS LOCKED'
          : targetA
            ? 'TWIN LOCK · ' + targetA.name.toUpperCase()
            : 'TWIN ROCKETS LAUNCHED!';
      this.showBanner(banner, 'boost', 1.2);
    }
  }

  private recordCombatBroadcast(opts: {
    id?: string;
    attacker?: RacerEntity | null;
    victim?: RacerEntity | null;
    source: CombatBroadcastSource;
    label?: string;
    verb: string;
    tone: CombatFeedItem['tone'];
  }): void {
    const outcome: CombatFeedItem['outcome'] =
      opts.verb === 'SHIELDED' || opts.verb === 'INTERCEPTED'
        ? 'blocked'
        : opts.verb === 'PHASED'
          ? 'phased'
          : opts.tone === 'fired'
            ? 'fired'
            : 'hit';
    const item: CombatFeedItem = {
      id: opts.id ?? `cf-${Math.floor(this.raceTime * 1000)}-${Math.floor(Math.random() * 9999)}`,
      attackerId: opts.attacker?.id ?? null,
      attackerName: opts.attacker?.name ?? null,
      victimId: opts.victim?.id ?? null,
      victimName: opts.victim?.name ?? null,
      source: opts.source,
      outcome,
      weaponLabel: opts.label ?? formatWeaponOrAbilityLabel(opts.source, opts.attacker?.customization.characterId),
      verb: opts.verb,
      tone: opts.tone,
      involvesPlayer: Boolean(opts.attacker?.isPlayer || opts.victim?.isPlayer),
      expiresAt: this.raceTime + COMBAT_FEED_TTL_SEC,
    };
    this.combatFeed = pushCombatFeedItem(this.combatFeed, item);
    this.emitHud();
  }

  private resolveCombatHit(
    owner: RacerEntity | undefined,
    victim: RacerEntity,
    kind: CombatHitKind,
    eventId: string,
    spinDuration = 0.7,
  ): boolean {
    if (this.isMultiplayer && !victim.isAI) {
      if (owner?.isPlayer) {
        this.callbacks.onEmitHit?.(victim.id, kind, eventId);
      }
      return false;
    }
    const outcome = applyHitToRacer(victim, spinDuration, kind);
    this.recordCombatBroadcast({
      id: `${eventId}-res-${victim.id}`,
      attacker: owner,
      victim,
      source: kind,
      verb: formatImpactVerb(kind, outcome),
      tone: outcome === 'hit' ? 'hit' : 'blocked',
    });
    const profile = CRASH_PROFILES[kind] ?? CRASH_PROFILES.shock;
    this.replayRecorder.recordEvent({
      t: this.raceTime,
      kind: 'impact',
      impactKind: kind,
      eventId,
      ownerId: owner?.id,
      victimId: victim.id,
      s: victim.s,
      lat: victim.lat,
      color: profile.fxHex,
      blocked: outcome !== 'hit',
    });
    if (outcome !== 'hit') return false;
    if (owner) {
      owner.hitsLanded++;
      this.displaceOnHit(owner, victim, kind);
    }
    const hitPos = this.racerWorldPos(victim, 0, 0, 1.0);
    this.spawnBurst(hitPos, profile.fxHex, 18);
    this.spawnBurst(hitPos, profile.fxSecondaryHex, 8);
    if (kind === 'sonic') {
      this.spawnSonicWave(hitPos, victim.s, 0xa3e635, 7.2, 0.48);
    } else if (kind === 'shock' || kind === 'emp' || kind === 'harpoon') {
      victim.empFlashTimer = 0.65;
      this.spawnElectricArc(hitPos, profile.fxHex, 6.2, 0.48);
    } else {
      this.spawnShockwave(hitPos, profile.fxHex, kind === 'mortar' ? 7.8 : 5.4, 0.48);
    }
    if (kind === 'mine' || kind === 'napalm') {
      this.spawnBlast(hitPos, 5.2, .48, kind === 'napalm' ? 0xff7b1a : 0xff396b);
      this.spawnSmokePuff(hitPos, 1.8, 3, 0x39445f);
    } else if (kind === 'ice' || kind === 'cryoNova' || kind === 'oil') {
      this.spawnSmokePuff(hitPos, 1.6, 3, kind === 'oil' ? 0x302549 : 0xd8f9ff);
    }
    this.audio.playImpact(kind, victim.isPlayer ? undefined : hitPos);
    if (victim.isPlayer) {
      this.trauma = Math.min(1, this.trauma + 0.56);
      this.hitstopTimer = 0.035;
      this.showBanner(profile.bannerText, profile.bannerTone, 1.2);
    }
    this.triggerVoice(owner, 'taunt');
    this.triggerVoice(victim, 'hit');
    return true;
  }

  private displaceOnHit(owner: RacerEntity, victim: RacerEntity, kind: CombatHitKind) {
    // The crash animation takes over velocity, so move its origin only after defenses resolve.
    if (kind === 'sonic') {
      const side = Math.sign(victim.lat - owner.lat) || (victim.lat > 0 ? -1 : 1);
      victim.lat = THREE.MathUtils.clamp(victim.lat + side * 1.45, -WALL_HALF_WIDTH + .45, WALL_HALF_WIDTH - .45);
    } else if (kind === 'harpoon') {
      victim.lat += THREE.MathUtils.clamp(owner.lat - victim.lat, -1.4, 1.4);
    }
  }

  private triggerAreaPulse(
    owner: RacerEntity,
    radius: number,
    kind: 'shock' | 'emp' | 'cryoNova',
    eventId: string,
    spinDuration = 0.62,
  ): void {
    for (const other of this.racers) {
      if (other.id === owner.id || other.finished || other.crash) continue;
      const dist = Math.hypot(other.s - owner.s, other.lat - owner.lat);
      if (dist <= radius) {
        this.resolveCombatHit(owner, other, kind, `${eventId}-${other.id}`, spinDuration);
      }
    }
  }

  private spawnRocket(
    eventId: string,
    ownerId: string,
    s: number,
    lat: number,
    targetId: string | null,
    cruiseAlt = 25.5,
    cruiseSpeed = 154,
    startY = 0.95,
  ): void {
    const group = new THREE.Group();
    const spinGroup = new THREE.Group();
    group.add(spinGroup);

    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.42,
      metalness: 0.48,
      roughness: 0.26,
    });

    // Smooth LatheGeometry ogive-nose supersonic tactical missile
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbe2ea,
      map: this.textures.brushedMetalMap,
      normalMap: this.textures.metalNormal,
      roughnessMap: this.textures.metalRough,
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
    const accentFinMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.35,
      metalness: 0.4,
      roughness: 0.3,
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
    spinGroup.add(body);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.214, 0.214, 0.36, 24).rotateX(Math.PI / 2),
      crimsonMat,
    );
    band.position.z = -0.22;
    spinGroup.add(band);

    // High-contrast spiral rib strips along fuselage so mid-air roll is unmistakable
    const stripeGeo = new THREE.BoxGeometry(0.045, 0.025, 0.92);
    for (let k = 0; k < 2; k++) {
      const stripe = new THREE.Mesh(stripeGeo, accentFinMat);
      const side = k === 0 ? 1 : -1;
      stripe.position.set(side * 0.202, 0, 0.04);
      stripe.rotation.x = side * 0.14;
      spinGroup.add(stripe);
    }

    const seeker = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 14),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    seeker.position.z = -1.16;
    spinGroup.add(seeker);

    // 4 swept carbon-fiber stabilizer fins (alternating orange/carbon makes spin crisp)
    const finGeo = new THREE.BoxGeometry(0.036, 0.36, 0.46);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(finGeo, i % 2 === 0 ? accentFinMat : finMat);
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      fin.position.set(Math.cos(ang) * 0.275, Math.sin(ang) * 0.275, 0.5);
      fin.rotation.z = ang - Math.PI / 2;
      spinGroup.add(fin);
    }

    // Textured supersonic Mach-diamond rocket firetail (3 crossed additive planes + plasma core)
    const flameGroup = new THREE.Group();
    flameGroup.position.z = 0.72;
    const flamePlaneGeo = new THREE.PlaneGeometry(0.84, 2.45).rotateX(-Math.PI / 2);
    flamePlaneGeo.translate(0, 0, 1.225);
    const flamePlaneMat = new THREE.MeshBasicMaterial({
      map: this.textures.rocketFlameMap,
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < 3; i++) {
      const plane = new THREE.Mesh(flamePlaneGeo, flamePlaneMat);
      plane.rotation.z = (i * Math.PI) / 3;
      flameGroup.add(plane);
    }
    const innerCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 1.05, 14).rotateX(Math.PI / 2).translate(0, 0, 0.525),
      new THREE.MeshBasicMaterial({
        map: this.textures.rocketFlameMap,
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    flameGroup.add(innerCore);
    group.add(flameGroup);

    const initPos = roadToWorld(s, lat, startY);
    const initSp = sampleTrack(s);
    group.position.set(initPos.x, initPos.y, initPos.z);
    _mat4.makeBasis(
      _vecA.set(initSp.right.x, initSp.right.y, initSp.right.z),
      _vecB.set(initSp.up.x, initSp.up.y, initSp.up.z),
      _vecC.set(-initSp.tangent.x, -initSp.tangent.y, -initSp.tangent.z),
    );
    group.quaternion.setFromRotationMatrix(_mat4);

    this.scene.add(group);
    this.rockets.push({
      eventId,
      ownerId,
      targetId,
      s,
      lat,
      y: startY,
      startY,
      cruiseAlt,
      pitchAngle: 0.12,
      age: 0,
      speed: cruiseSpeed,
      ttl: 18, // Long range so it can hunt down 1st/2nd place from anywhere on the 4.4km course
      spinAngle: 0,
      mesh: group,
      spinGroup,
      flameGroup,
    });
  }

  /** Aligns missile nose (-Z local axis) along its real 3D climb, cruise, and top-attack dive velocity vector. */
  private orientRocketAlongFlight(
    rk: ActiveRocket,
    prevPos: { x: number; y: number; z: number },
    currPos: { x: number; y: number; z: number },
    dt: number,
  ): void {
    const sp = sampleTrack(rk.s);
    const dx = currPos.x - prevPos.x;
    const dy = currPos.y - prevPos.y;
    const dz = currPos.z - prevPos.z;
    if (dx * dx + dy * dy + dz * dz > 1e-6) {
      _vecA.set(dx, dy, dz).normalize();
    } else {
      _vecA.set(sp.tangent.x, sp.tangent.y, sp.tangent.z).normalize();
    }
    _vecB.set(sp.up.x, sp.up.y, sp.up.z).normalize();
    _vecC.crossVectors(_vecA, _vecB);
    if (_vecC.lengthSq() < 1e-4) {
      _vecC.set(sp.right.x, sp.right.y, sp.right.z);
    } else {
      _vecC.normalize();
    }
    const backX = -_vecA.x;
    const backY = -_vecA.y;
    const backZ = -_vecA.z;
    const upX = backY * _vecC.z - backZ * _vecC.y;
    const upY = backZ * _vecC.x - backX * _vecC.z;
    const upZ = backX * _vecC.y - backY * _vecC.x;
    _mat4.makeBasis(
      _vecC,
      _vecB.set(upX, upY, upZ).normalize(),
      _vecA.set(backX, backY, backZ),
    );
    _quat.setFromRotationMatrix(_mat4);
    if (rk.age <= dt * 1.5) {
      rk.mesh.quaternion.copy(_quat);
    } else {
      rk.mesh.quaternion.slerp(_quat, 1 - Math.exp(-16 * dt));
    }
  }

  private getKartHoverHeight(racer: RacerEntity | null | undefined, time: number): number {
    if (!this.isAirMap() || !racer || racer.crash || racer.flipTimer > 0) return 0;
    return this.comfort.reducedMotion
      ? 0.88
      : 0.9 + Math.sin(time * 3.4 + racer.slotIndex * 1.35) * 0.14;
  }

  private racerWorldPos(
    racer: RacerEntity,
    sOff = 0,
    latOff = 0,
    baseY = 0.75,
    time = this.mode === 'replay' ? this.replayTime : this.raceTime,
  ): { x: number; y: number; z: number } {
    return roadToWorld(
      racer.s + sOff,
      racer.lat + latOff,
      baseY + this.getKartHoverHeight(racer, time),
    );
  }

  /** Spins missile fuselage, flickers firetail, and emits continuous 3D corkscrew smoke + embers along climb/dive. */
  private stepRocketVisualTrail(
    rk: ActiveRocket,
    prevS: number,
    dt: number,
  ): void {
    rk.spinAngle += dt * 18.5;
    rk.spinGroup.rotation.z = rk.spinAngle;

    const flickerW = 0.88 + Math.random() * 0.28;
    const flickerLen = 0.9 + Math.random() * 0.36;
    rk.flameGroup.scale.set(flickerW, flickerW, flickerLen);
    rk.flameGroup.rotation.z = -rk.spinAngle * 0.65;

    // Emit smoke puffs along the true 3D nozzle trajectory in climb, sky cruise, and top-attack dive
    const nozzleLocal = new THREE.Vector3(0, 0, 0.95);
    const tailWorld = nozzleLocal.clone().applyQuaternion(rk.mesh.quaternion).add(rk.mesh.position);
    const sweepBack = Math.max(0.4, (rk.s - prevS) * 0.55);
    const steps = 2;
    for (let k = 1; k <= steps; k++) {
      const swirlAngle = rk.spinAngle + k * 2.1;
      const trailOff = new THREE.Vector3(
        Math.cos(swirlAngle) * 0.16,
        Math.sin(swirlAngle) * 0.14,
        sweepBack * (k / steps),
      )
        .applyQuaternion(rk.mesh.quaternion)
        .add(tailWorld);
      const smokeTint = k % 2 === 0 ? 0xe2e8f0 : 0x94a3b8;
      this.spawnSmokePuff(trailOff, 0.98 + (k % 2) * 0.24, 1, smokeTint);
    }
    this.spawnBurst(tailWorld, 0xf97316, 1);
    if (Math.random() < 0.65) {
      this.spawnBurst(tailWorld, 0xfef08a, 1);
    }
  }

  /** Synchronizes continuous 3D missile screech audio after the camera listener is updated. */
  private syncActiveMissileAudio(): void {
    const active = this.mode === 'playing' || (this.mode === 'replay' && this.replayPlaying);
    if (!active || this.rockets.length === 0) return;

    for (const rk of this.rockets) {
      if (this.mode === 'replay') {
        const { spatialOpts } = this.getReplaySpatialContext(rk.ownerId);
        this.audio.updateMissileScreech(rk.eventId, rk.mesh.position, {
          maxDistance: Math.max(560, spatialOpts.maxDistance),
          minGain: Math.max(0.08, spatialOpts.minGain),
        });
      } else {
        this.audio.updateMissileScreech(rk.eventId, rk.mesh.position, {
          maxDistance: 560,
        });
      }
    }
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
      normalMap: this.textures.metalNormal,
      roughnessMap: this.textures.metalRough,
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

    // Recessed warning lens and six safety markings on the angled casing.
    const tabs = new THREE.InstancedMesh(new THREE.BoxGeometry(.25, .024, .135),
      new THREE.MeshStandardMaterial({ color: 0xffaa19, roughness: .46 }), 6);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const matrix = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationX(.21));
      tabs.setMatrixAt(i, matrix.setPosition(.71 * Math.sin(a), .356, .71 * Math.cos(a)));
    }
    group.add(tabs);
    const pulseCore = new THREE.Mesh(
      new THREE.CylinderGeometry(.34, .43, .13, 8),
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 1.5,
        roughness: 0.12,
        metalness: 0.15,
      }),
    );
    pulseCore.position.y = 0.34;
    group.add(pulseCore);

    // Keep the warning footprint readable from the chase view.
    const pulseRing = new THREE.InstancedMesh(
      new THREE.RingGeometry(1.38, 1.52, 4, 1, 0, Math.PI / 9),
      new THREE.MeshBasicMaterial({
        color: 0xfb7185,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      12,
    );
    for (let i = 0; i < 12; i++) pulseRing.setMatrixAt(i, new THREE.Matrix4().makeRotationZ(i * Math.PI / 6));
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

  private spawnSingleCaltropCluster(eventId: string, ownerId: string, s: number, lat: number): void {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x10b981, metalness: 0.78, roughness: 0.25, emissive: 0x059669, emissiveIntensity: 0.45 });
    const geo = new THREE.OctahedronGeometry(0.42, 0);
    const grp = new THREE.Group();
    const pos = roadToWorld(s, lat, 0.22);
    grp.position.set(pos.x, pos.y, pos.z);
    for (let k = -1; k <= 1; k++) {
      const spike = new THREE.Mesh(geo, steelMat);
      spike.position.set(k * 0.45, 0.12, (k % 2) * 0.3);
      grp.add(spike);
    }
    this.scene.add(grp);
    this.oils.push({ eventId, ownerId, kind: 'caltrop', s, lat, ttl: 15, mesh: grp, age: 0 });
  }

  private spawnCaltropFan(eventId: string, ownerId: string, s: number, lat: number, record = false): void {
    const offsets = [-2.2, 0, 2.2];
    offsets.forEach((dx, idx) => {
      const cLat = Math.max(-WALL_HALF_WIDTH + 0.8, Math.min(WALL_HALF_WIDTH - 0.8, lat + dx));
      const calId = `${eventId}-${idx}`;
      this.spawnSingleCaltropCluster(calId, ownerId, s, cLat);
      if (record) {
        this.replayRecorder.recordEvent({
          t: this.raceTime,
          kind: 'caltrop',
          eventId: calId,
          ownerId,
          s,
          lat: cLat,
          color: 0x10b981,
        });
      }
    });
  }

  private spawnNapalmPatch(eventId: string, ownerId: string, s: number, lat: number): void {
    const grp = new THREE.Group();
    const pos = roadToWorld(s, lat, 0.08);
    const sp = sampleTrack(s);
    grp.position.set(pos.x, pos.y, pos.z);
    _mat4.makeBasis(
      _vecA.set(sp.right.x, sp.right.y, sp.right.z),
      _vecB.set(sp.up.x, sp.up.y, sp.up.z),
      _vecC.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
    );
    grp.quaternion.setFromRotationMatrix(_mat4);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 5.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: this.textures.explosionBlastMap, color: 0xff7616,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    grp.add(pool);
    const fire = new THREE.MeshBasicMaterial({ map: this.textures.rocketFlameMap, color: 0xffb12c,
      transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
    const flame = new THREE.PlaneGeometry(1.25, 2.1).translate(0, 1, 0);
    for (let i = 0; i < 6; i++) {
      const tongue = new THREE.Mesh(flame, fire);
      tongue.position.set(Math.sin(i * 4) * 1.35, 0, Math.cos(i * 4) * .85);
      tongue.rotation.y = i * 1.15;
      grp.add(tongue);
    }
    this.scene.add(grp);
    this.oils.push({ eventId, ownerId, kind: 'napalm', s, lat, ttl: 14, mesh: grp, age: 0 });
  }

  private spawnSawblade(eventId: string, ownerId: string, s: number, lat: number, latVel: number): void {
    const grp = new THREE.Group();
    const teeth = new THREE.Shape();
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI / 10;
      if (!i) teeth.moveTo(.91, 0);
      teeth.lineTo(1.19 * Math.cos(a + .04), 1.19 * Math.sin(a + .04));
      teeth.lineTo(.91 * Math.cos(a + .29), .91 * Math.sin(a + .29));
    }
    teeth.closePath();
    for (let i = 0; i < 6; i++) {
      const vent = new THREE.Path();
      vent.absarc(.59 * Math.cos(i * Math.PI / 3), .59 * Math.sin(i * Math.PI / 3), .14, 0, Math.PI * 2, true);
      teeth.holes.push(vent);
    }
    const blade = new THREE.Mesh(
      new THREE.ExtrudeGeometry(teeth, { depth: .09, bevelSize: .015, bevelThickness: .012, bevelSegments: 1, curveSegments: 5 }).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xd8e0e6, metalness: .68, roughness: .31 }),
    );
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.24, .36, .24, 8),
      new THREE.MeshStandardMaterial({ color: 0x702908, emissive: 0xfa4908, emissiveIntensity: .85 }));
    hub.position.y = .07;
    grp.add(blade, hub);
    this.scene.add(grp);
    this.sawblades.push({ eventId, ownerId, s, lat, speed: 84, latVel, ttl: 4.5, bounced: false, mesh: grp });
  }

  private spawnMortar(eventId: string, ownerId: string, s: number, lat: number): void {
    const classicReplay = this.mode === 'replay' && (this.lastReplay?.combatRevision ?? 1) < 4;
    const targetS = Math.min(FINISH_S, s + (classicReplay ? 26 : 52));
    const targetPos = roadToWorld(targetS, lat, this.isAirMap() ? .98 : .08);
    const shellMesh = new THREE.Mesh(
      new THREE.LatheGeometry([[0,-.68],[.18,-.68],[.17,-.44],[.3,-.24],[.31,.17],[.26,.38],[.095,.65],[0,.69]]
        .map(([x,y]) => new THREE.Vector2(x,y)), 16),
      new THREE.MeshStandardMaterial({ color: 0x455344, metalness: .52, roughness: .38 }),
    );
    const reticleMesh = new THREE.Mesh(
      new THREE.RingGeometry(4.4, 5.6, 28),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    reticleMesh.position.set(targetPos.x, targetPos.y + 0.08, targetPos.z);
    reticleMesh.quaternion.setFromUnitVectors(_vecA.set(0, 0, 1), _vecB.copy(sampleTrack(targetS).up));
    const player = this.racers.find(r => r.isPlayer);
    if (this.mode === 'playing' && player && player.id !== ownerId &&
        Math.abs(player.s + player.speed * .65 - targetS) < 10) this.showBanner('MORTAR · LEAVE THE RING', 'warn', .7);
    this.scene.add(shellMesh);
    this.scene.add(reticleMesh);
    this.mortars.push({ eventId, ownerId, startS: s, targetS, startLat: lat, targetLat: lat, age: 0, flightDuration: 0.65, shellMesh, reticleMesh });
  }

  private spawnHarpoonTether(ownerId: string, targetId: string): void {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 1, 8).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.scene.add(mesh);
    this.harpoons.push({ ownerId, targetId, ttl: 0.65, mesh });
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

  private spawnAbilityFlash(id: AbilityId, s: number, lat: number, lift: number): void {
    if (this.comfort.reducedMotion) return;
    const map = this.textures.abilityMaps[id];
    const forward = id === 'gatling' || id === 'ramPlow' || id === 'harpoon' || id === 'sawblade';
    const split = id === 'gatling' || id === 'napalm';
    const offset = forward ? 2.25 : -1.5;
    const height = lift + (id === 'mortar' ? 1.65 : .74);
    const size = split ? 1.65 : id === 'cryoNova' ? 5.6 : 3.2;
    this.spawnBlast(roadToWorld(s + offset, lat + (split ? .66 : 0), height), size, .38, 0xffffff, map);
    if (split) this.spawnBlast(roadToWorld(s + offset, lat - .66, height), size, .38, 0xffffff, map);
  }

  private spawnWeaponFlash(weapon: WeaponId, pos: { x: number; y: number; z: number }): void {
    const wide = weapon === 'shock' || weapon === 'sonic';
    this.spawnBlast(pos, wide ? 4.6 : 2.7, wide ? .39 : .29, 0xffffff, this.textures.weaponMaps[weapon]);
  }

  private spawnBlast(
    pos: { x: number; y: number; z: number },
    endScale: number,
    duration = 0.5,
    tintHex = 0xffffff,
    map: THREE.Texture = this.textures.explosionBlastMap,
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
    mat.map = map;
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
    const geo = impactStreaks();
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: hex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mat.forceSinglePass = true;
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.position.set(pos.x, pos.y + 0.16, pos.z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, age: 0, duration, maxScale });
  }

  /** Spawns forward-propagating concentric acoustic pressure rings & discs exclusively for Sonic Horn VFX. */
  private spawnSonicWave(
    pos: { x: number; y: number; z: number },
    s: number,
    hex: number,
    maxScale: number,
    duration = 0.56,
  ): void {
    const sp = sampleTrack(s);
    const forward = new THREE.Vector3(sp.tangent.x, sp.tangent.y, sp.tangent.z).normalize();
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 0.35, pos.z);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), forward);

    const discMat = new THREE.MeshBasicMaterial({
      map: this.textures.sonicWaveMap,
      color: hex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), discMat);
    group.add(disc);

    const ringMatA = new THREE.MeshBasicMaterial({
      color: 0xd9f99d,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 8, 28), ringMatA);
    group.add(ringA);

    const ringMatB = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.042, 8, 24), ringMatB);
    ringB.position.z = 0.45;
    group.add(ringB);

    this.scene.add(group);
    this.sonicWaves.push({ group, forward, age: 0, duration, maxScale });
  }

  /** Spawns jagged forked plasma lightning bolts & arc flash exclusively for Electrical weapon/hazard VFX. */
  private spawnElectricArc(
    pos: { x: number; y: number; z: number },
    hex: number,
    maxScale: number,
    duration = 0.48,
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 0.16, pos.z);
    group.rotation.y = Math.random() * Math.PI * 2;

    const boltGeo = electricArcStreaks();
    const boltMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: hex,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    boltMat.forceSinglePass = true;
    group.add(new THREE.Mesh(boltGeo, boltMat));

    const haloMat = new THREE.MeshBasicMaterial({
      map: this.textures.electricArcMap,
      color: hex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.25;
    group.add(halo);

    this.scene.add(group);
    this.electricArcs.push({ group, age: 0, duration, maxScale });
  }

  private showStartBanner(duration: number): void {
    if (this.currentMapId === 'horizon' && this.edition) {
      this.showBanner(`GO!  •  HAPPY NEW YEAR ${this.edition}`, 'boost', 2);
    } else {
      this.showBanner('GO!', 'boost', duration);
    }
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
      combatProps: this.textures.combatProps,
      carbonMap: this.textures.carbonMap,
      tireTreadMap: this.textures.tireTreadMap,
      suitFabricMap: this.textures.suitFabricMap,
      brushedMetalMap: this.textures.brushedMetalMap,
      metalNormal: this.textures.metalNormal,
      metalRough: this.textures.metalRough,
      contactShadowMap: this.textures.contactShadowMap,
    });
    this.scene.add(this.showcaseRig.root);
  }

  private hideShowcaseKart(): void {
    if (this.showcaseRig) {
      this.showcaseRig.root.visible = false;
    }
  }

  private isAirMap(): boolean {
    const activeMap =
      this.mode === 'replay' ? (this.lastReplay?.mapId ?? this.currentMapId) : this.currentMapId;
    return !!MAPS[activeMap]?.airborne;
  }

  private updateShowcasePlacement(): void {
    if (!this.showcaseRig) return;
    this.showcaseRig.root.visible = true;
    const airborne = this.isAirMap();
    const pos = roadToWorld(START_S + 8.5, 0.4, airborne ? 0.02 : 0.02);
    const sp = sampleTrack(START_S + 8.5);
    this.showcaseRig.root.position.set(pos.x, pos.y, pos.z);
    _mat4.makeBasis(
      _vecA.set(sp.right.x, sp.right.y, sp.right.z),
      _vecB.set(sp.up.x, sp.up.y, sp.up.z),
      _vecC.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
    );
    this.showcaseRig.root.quaternion.setFromRotationMatrix(_mat4);
    const hoverY = airborne ? 0.86 + Math.sin(this.titleTime * 2.8) * 0.1 : 0;
    this.showcaseRig.bodyGroup.position.set(0, hoverY, 0);
    this.showcaseRig.wheelGroup.position.set(0, hoverY, 0);
    this.showcaseRig.shadowDisc.position.set(0, 0.025, 0);
    this.showcaseRig.shadowDisc.scale.setScalar(airborne ? 0.84 : 1);
    this.showcaseRig.wheelSpinners.forEach((spinner, i) => {
      spinner.rotation.order = 'ZYX';
      this.showcaseRig!.wheelPivots[i].position.y = this.showcaseRig!.wheelRadii[i] * (airborne ? .82 : 1);
      spinner.rotation.x = airborne ? this.titleTime * 18 + i * 0.8 : 0;
      spinner.rotation.z = airborne ? -this.showcaseRig!.wheelSides[i] * Math.PI * 0.44 : 0;
    });
    updateJets(this.showcaseRig.hoverThrusters, airborne, this.titleTime, .12);
  }

  private spawnRigsForRacers(): void {
    this.racers.forEach((r) => {
      const rig = buildKartRig(r.customization, {
        combatProps: this.textures.combatProps,
        carbonMap: this.textures.carbonMap,
        tireTreadMap: this.textures.tireTreadMap,
        suitFabricMap: this.textures.suitFabricMap,
        brushedMetalMap: this.textures.brushedMetalMap,
        metalNormal: this.textures.metalNormal,
        metalRough: this.textures.metalRough,
        contactShadowMap: this.textures.contactShadowMap,
      });
      this.rigs.set(r.id, rig);
      this.scene.add(rig.root);
    });
  }

  private disposeRigs(): void {
    this.endGrid();
    this.rigs.forEach((rig) => {
      this.scene.remove(rig.root);
      rig.dispose();
    });
    this.rigs.clear();
  }

  private clearTransientCombatActors(): void {
    this.rounds.clear();
    this.tactics.clear();
    for (const id of this.flights.keys()) this.removeFlight(id);
    this.abilityCue = null;
    this.audio.stopAllMissileScreeches();
    this.rockets.forEach((rk) => {
      this.scene.remove(rk.mesh);
      disposeObject3D(rk.mesh);
    });
    this.rockets = [];
    this.oils.forEach((ol) => {
      this.scene.remove(ol.mesh);
      disposeObject3D(ol.mesh);
    });
    this.oils = [];
    this.sawblades.forEach((sb) => {
      this.scene.remove(sb.mesh);
      disposeObject3D(sb.mesh);
    });
    this.sawblades = [];
    this.mortars.forEach((mt) => {
      this.scene.remove(mt.shellMesh);
      this.scene.remove(mt.reticleMesh);
      mt.shellMesh.geometry.dispose();
      (mt.shellMesh.material as THREE.Material).dispose();
      mt.reticleMesh.geometry.dispose();
      (mt.reticleMesh.material as THREE.Material).dispose();
    });
    this.mortars = [];
    this.harpoons.forEach((hp) => {
      this.scene.remove(hp.mesh);
      hp.mesh.geometry.dispose();
      (hp.mesh.material as THREE.Material).dispose();
    });
    this.harpoons = [];
    this.shockwaves.forEach((sw) => {
      this.scene.remove(sw.mesh);
      sw.mesh.geometry.dispose();
      (sw.mesh.material as THREE.Material).dispose();
    });
    this.shockwaves = [];
    this.sonicWaves.forEach((sw) => {
      this.scene.remove(sw.group);
      disposeObject3D(sw.group);
    });
    this.sonicWaves = [];
    this.electricArcs.forEach((ea) => {
      this.scene.remove(ea.group);
      disposeObject3D(ea.group);
    });
    this.electricArcs = [];
    this.blastSprites.forEach((s) => {
      s.active = false;
      s.sprite.visible = false;
    });
    this.smokeSprites.forEach((s) => {
      s.active = false;
      s.sprite.visible = false;
    });
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  private clearRaceActors(): void {
    this.disposeRigs();
    this.driverDirector.reset();
    this.racers = [];
    this.combatFeed = [];
    this.clearTransientCombatActors();
  }

  private resetWorldObjects(): void {
    this.world.crates.forEach((c) => {
      c.respawnAt = 0;
      c.group.visible = true;
      c.beacon.visible = true;
      c.group.scale.setScalar(1);
      c.groundMarkers.forEach(marker => { marker.visible = true; });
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
    };
  }

  private getAIInput(ai: RacerEntity, dt: number): ControlInput {
    if (this.tutorialActive) {
      const player = this.racers.find((r) => r.isPlayer);
      const drill = TUTORIAL_DRILLS[this.tutorialDrillIndex];
      const drones = this.racers.filter((r) => !r.isPlayer);
      const droneIdx = Math.max(0, drones.indexOf(ai));
      if (player && drill) {
        const offsets = this.getTutorialFormationOffsets(drill.formation, player.lat);
        const target = offsets[droneIdx] ?? offsets[0];
        ai.aiTargetLat = target.lat;
      }
      ai.heldWeapon = null;
      ai.abilityCooldown = 999;
      const diff = ai.aiTargetLat - ai.lat;
      return {
        throttle: true,
        brake: false,
        left: diff < -0.45,
        right: diff > 0.45,
      };
    }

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
      const threatened = ai.heldWeapon === 'shock' && this.racers.some(r => r !== ai && Math.hypot(ai.s-r.s, ai.lat-r.lat) < 12);
      const linedUp = ai.heldWeapon === 'ice' && this.racers.some(r =>
        r !== ai && !r.finished && r.s > ai.s && r.s - ai.s < 60 && Math.abs(r.lat - ai.lat) < 1.5);
      const opportunity = ai.heldWeapon === 'repair' ? !!(ai.spinTimer || ai.empFlashTimer || this.rockets.some(r => r.targetId === ai.id && ai.s-r.s < 125))
        : ai.heldWeapon === 'sonic' ? this.racers.some(r => inSight(ai, r, 28, 3))
        : ai.heldWeapon === 'mine' ? this.racers.some(r => inSight(ai, r, 44, 4))
        : ai.heldWeapon === 'oil' ? this.racers.some(r =>
          r !== ai && ai.s > r.s + 6 && ai.s < r.s + 32 && Math.abs(ai.lat - r.lat) < 2)
        : false;
      const patience = ai.heldWeapon === 'shock' ? 4 : ai.heldWeapon === 'ice' ? 2 : 0;
      if (threatened || linedUp || opportunity || ai.aiWeaponTimer <= -patience) {
        const w = ai.heldWeapon;
        ai.heldWeapon = null;
        this.fireWeapon(ai, w);
        ai.aiWeaponTimer = 2.0 + Math.random() * 2.0;
      }
    }

    // Use character Death Race ability opportunistically
    ai.aiAbilityTimer -= dt;
    if (ai.aiAbilityTimer <= 0 && ai.abilityCooldown <= 0 && !ai.finished) {
      const ability = getCharacter(ai.customization.characterId).abilityId;
      const anyTargetAhead = this.racers.some((r) => r !== ai && r.s > ai.s && r.s - ai.s < 46);
      const laneTargetAhead = this.racers.some(
        (r) => r !== ai && r.s > ai.s && r.s - ai.s < 38 && Math.abs(r.lat - ai.lat) < 3.0,
      );
      const chased = this.racers.some((r) => r !== ai && ai.s > r.s && ai.s - r.s < 22);
      const close = this.racers.some((r) => r !== ai && Math.abs(r.s - ai.s) < 13);
      const opportunity: Record<AbilityId, boolean> = {
        gatling: laneTargetAhead,
        ramPlow: close || laneTargetAhead,
        sawblade: anyTargetAhead,
        cloakSpike: chased || this.rockets.some(r => r.targetId === ai.id && ai.s-r.s < 105),
        harpoon: laneTargetAhead,
        napalm: chased,
        mortar: laneTargetAhead && clearSalvoArc(ai.s, 52),
        cryoNova: close,
      };
      if (opportunity[ability]) this.useRaceAbility(ai);
      ai.aiAbilityTimer = ai.abilityCooldown > 0 ? 6 + Math.random() * 4.5 : .4;
    }

    for (const flight of this.flights.values()) {
      if (flight.ownerId === ai.id && flight.bankLane !== undefined) ai.aiTargetLat = flight.bankLane;
    }
    for (const rocket of this.rockets) {
      if (rocket.targetId === ai.id && rocket.committed !== undefined && !rocket.diverted &&
          Math.abs(ai.lat - rocket.committed) < 2 && !this.tactics.find(ai.id, 'plate')) {
        ai.aiTargetLat = rocket.committed + (rocket.committed > 0 ? -3 : 3);
      }
    }
    const diff = ai.aiTargetLat - ai.lat;
    return {
      throttle: true,
      brake: false,
      left: diff < -0.55,
      right: diff > 0.55,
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
    if (this.voiceCalloutTimer > 0) {
      this.voiceCalloutTimer -= dt;
      if (this.voiceCalloutTimer <= 0) {
        this.voiceCalloutTimer = 0;
        this.activeVoiceCallout = null;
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
        } else if (oh.def.kind === 'skyMine' || oh.def.kind === 'dustDevil') {
          const lat = getActiveObstacleLat(oh.def, obsTime);
          const bob = oh.def.kind === 'skyMine' ? Math.sin(obsTime * 3.2 + (oh.def.phase ?? 0)) * 0.26 : 0;
          const pos = roadToWorld(oh.def.s, lat, bob);
          oh.mesh.position.set(pos.x, pos.y, pos.z);
          oh.mesh.rotation.y = obsTime * (oh.def.kind === 'dustDevil' ? 6.5 : 1.8);
        } else if (oh.def.kind === 'gustRing') {
          oh.mesh.rotation.z = obsTime * 2.8 + (oh.def.phase ?? 0);
        }
      }
    }

    // Evaluate pickup presentation on the race clock; pause and seeks cannot drift.
    const visualTime = this.mode === 'replay' ? this.replayTime :
      ['playing', 'paused', 'intro', 'countdown', 'gameover'].includes(this.mode) ? this.raceTime : this.titleTime;
    this.world.crates.forEach(c => {
      const scale = pickupScale(visualTime, c.respawnAt, this.comfort.reducedMotion);
      c.group.visible = scale > 0.001;
      c.group.scale.setScalar(Math.max(0.001, scale));
      c.beacon.visible = c.respawnAt <= visualTime;
      c.groundMarkers.forEach(marker => { marker.visible = c.beacon.visible; });
      if (this.comfort.reducedMotion) {
        c.group.rotation.set(0, 0, 0);
        c.group.position.y = c.baseY;
        c.core.rotation.set(0.5, 0, 0);
      } else {
        c.group.rotation.y = visualTime * 0.9 + c.index * 0.7;
        c.group.rotation.z = Math.sin(visualTime * 1.5 + c.index) * 0.07;
        c.group.position.y = c.baseY + Math.sin(visualTime * 2.4 + c.index) * 0.14;
        c.core.rotation.x = 0.6 + Math.sin(visualTime * 1.4 + c.index) * 0.35;
        c.core.rotation.y = -visualTime * 1.65;
        const padRing = c.groundMarkers[0];
        if (padRing) {
          padRing.scale.setScalar(1 + 0.08 * Math.sin(visualTime * 3.4 + c.index));
        }
      }
    });

    if (this.showcaseRig?.root.visible && !this.comfort.reducedMotion) {
      const { headPivot, gunnerHeadPivot } = this.showcaseRig;
      headPivot.rotation.set(0.025 * Math.sin(this.titleTime * 2), 0.17 * Math.sin(this.titleTime), 0);
      gunnerHeadPivot.rotation.y = 0.38 * Math.cos(this.titleTime * 1.3);
      this.showcaseRig.driverAvatar?.sync();
      this.showcaseRig.rearAvatar?.sync();
    }
    if (this.mode === 'title' || this.mode === 'lobby') {
      this.titleTime += dt;
      this.updateTitleCamera(dt);
      if (this.showcaseRig) {
        if (this.isAirMap()) {
          this.updateShowcasePlacement();
        } else {
          this.showcaseRig.bodyGroup.position.y = Math.sin(this.titleTime * 4) * 0.015;
        }
      }
    } else if (this.mode === 'garage') {
      this.titleTime += dt;
      if (!this.garageDragging) {
        this.garageDragYaw += dt * 0.26;
      }
      if (this.showcaseRig && this.isAirMap()) {
        this.updateShowcasePlacement();
      }
      this.updateGarageCamera(dt);
    } else if (this.mode === 'intro') {
      const elapsed = (now - this.gridStartedAt) / 1000;
      if (!this.isMultiplayer && elapsed >= gridDuration(this.racers.length)) {
        this.startLights(LIGHTS_SECONDS);
        this.syncRacerTransforms(0);
        this.updateRaceCamera(dt);
      } else {
        this.grid ??= new GridIntro(this.racers, this.rigs);
        this.grid.resetPose();
        this.syncRacerTransforms(0);
        const index = this.grid.update(elapsed, this.camera, this.comfort.reducedMotion);
        if (index !== this.gridIndex) {
          this.gridIndex = index;
          this.emitHud();
        }
      }
    } else if (this.mode === 'countdown') {
      if (!this.isMultiplayer) {
        this.countdownTimer -= rawDt;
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
          this.audio.setRaceBgmActive(true);
          this.showStartBanner(1.15);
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
      const simDt = this.replayPlaying ? dt * this.replaySpeed : 0;
      if (data) {
        if (this.replayPlaying) {
          this.replayTime += simDt;
          if (this.replayTime >= data.duration) {
            this.replayTime = data.duration;
            this.replayPlaying = false;
            this.audio.setRaceBgmActive(false);
          }
        }
        this.applyReplayPose(this.replayTime);
        while (
          this.replayPrevEventCursor < data.events.length &&
          data.events[this.replayPrevEventCursor].t <= this.replayTime
        ) {
          this.playReplayEvent(data.events[this.replayPrevEventCursor++]);
        }
        const voices = data.voices ?? [];
        while (
          this.replayPrevVoiceCursor < voices.length &&
          voices[this.replayPrevVoiceCursor].t <= this.replayTime
        ) {
          this.playReplayVoice(voices[this.replayPrevVoiceCursor++]);
        }
        if (simDt > 0) {
          this.stepReplayProjectiles(simDt);
          this.stepFlights(this.replayTime, true);
          this.stepTactics(true);
          this.stepRounds(true);
        }
        this.syncRacerTransforms(simDt);
        this.updateReplayCamera(dt);
        this.updateReplayAudio(this.replayPlaying);
      }
    } else if (this.mode === 'paused' || this.mode === 'gameover') {
      if (this.mode === 'gameover') {
        this.syncRacerTransforms(0);
        this.updateRaceCamera(dt);
      }
    }

    this.stepParticles(this.mode === 'replay' ? (this.replayPlaying ? dt * this.replaySpeed : 0) : dt);
    this.elapsedFocusTime += dt;
    const focusRacer =
      this.mode === 'replay'
        ? (this.racers[this.replayFocusIndex] ?? this.racers[0])
        : this.racers.find((r) => r.isPlayer);
    const focusSpeedKmh = (focusRacer?.speed ?? 0) * 3.6;
    updateFocusUniforms(
      this.focusUniforms,
      this.camera.position,
      this.elapsedFocusTime,
      focusSpeedKmh,
      this.focusQuality,
    );
    this.camera.getWorldDirection(_vecA);
    this.audio.updateListener(this.camera.position, _vecA, this.camera.up);
    this.syncActiveMissileAudio();
    const celebrationTime = this.mode === 'replay' ? this.replayTime :
      this.mode === 'countdown' ? -this.countdownTimer :
      this.mode === 'intro' ? -4 :
      this.mode === 'title' || this.mode === 'garage' || this.mode === 'lobby' ? this.titleTime : this.raceTime;
    const activePlayback = this.mode === 'playing' || (this.mode === 'replay' && this.replayPlaying);
    this.world.updateCaldera?.(visualTime, this.comfort.reducedMotion, this.focusQuality, this.camera.position);
    const report = this.world.celebrate?.(celebrationTime, this.comfort.reducedMotion, this.focusQuality,
      this.camera.position, activePlayback);
    if (report) this.audio.playFirework(report);
    // Keep the local shadow volume centered during previews, boarding and replay seeks too.
    const anchor = sampleTrack((focusRacer?.s ?? START_S) + 12).pos;
    const grid = 76 / this.dirLight.shadow.mapSize.x;
    this.dirLight.target.position.set(
      Math.round(anchor.x / grid) * grid,
      Math.round(anchor.y / grid) * grid,
      Math.round(anchor.z / grid) * grid,
    );
    this.dirLight.position.copy(this.dirLight.target.position).addScaledVector(this.world.skySunDir, 160);
    if (this.effects) {
      const blur = activePlayback ? speedBlur(focusSpeedKmh, this.comfort.reducedMotion) : 0;
      this.effects.render(this.renderer, this.scene, this.camera, this.focusUniforms.uFocusOuter.value,
        blur, this.focusQuality === 'ultra');
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.095) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  private stepRaceSimulation(dt: number): void {
    this.raceTime += dt;
    if (this.abilityCue && this.raceTime - this.abilityCue.startedAt >= CUE_SECONDS) this.abilityCue = null;
    this.combatFeed = pruneCombatFeed(this.combatFeed, this.raceTime);

    for (const r of this.racers) {
      if (r.isPlayer) {
        const input = this.getPlayerInput();
        const res = stepRacerPhysics(r, input, dt, this.raceTime);
        if (res.respawnedNow) {
          const rp = this.racerWorldPos(r, 0, 0, 0.75);
          this.spawnBurst(rp, 0x38bdf8, 18);
          this.spawnShockwave(rp, 0x38bdf8, 5.2, 0.44);
          this.audio.playRespawnShield();
          this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'respawn', racerId: r.id, isPlayer: true, s: r.s, lat: r.lat, color: 0x38bdf8 });
          this.showBanner('RESPAWN SHIELD!', 'info', 1.1);
        }
        if (res.hitWall) {
          this.trauma = Math.min(1, this.trauma + 0.24);
          this.audio.playWallBump();
          this.spawnBurst(this.racerWorldPos(r, 0, 0, 0.5), 0xe2e8f0, 6);
          this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'wall', racerId: r.id, isPlayer: true, s: r.s, lat: r.lat, color: 0xe2e8f0 });
        }
        if (this.tutorialActive && !this.tutorialCompleted && !this.tutorialActionTriggered &&
            TUTORIAL_DRILLS[this.tutorialDrillIndex]?.targetKind === 'steer' &&
            input.left !== input.right && Math.abs(r.steer) > .25) {
          this.markTutorialActionTriggered('STEERING COMPLETE');
        }
        if (res.finishedNow && !this.tutorialActive) {
          this.audio.playFinish();
          this.triggerVoice(r, 'finish');
          const celebration: GestureEvent = { racerId: r.id, kind: 'celebrate',
            t: Math.max(0, this.raceTime - 0.3), duration: 1.8, seed: r.slotIndex };
          this.driverDirector.accept(celebration);
          this.replayRecorder.recordGesture(celebration);
          this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'finish', racerId: r.id, isPlayer: true, s: r.s, lat: r.lat, color: 0xfacc15 });
          this.replayRecorder.recordFrame(this.raceTime, this.racers, true);
          const saved = this.replayRecorder.finalize(this.raceTime);
          if (saved) {
            this.lastReplay = saved;
            saveReplayToStorage(saved);
          }
          for (const id of this.flights.keys()) this.removeFlight(id);
          this.rounds.clear();
          this.tactics.clear();
          this.mode = 'gameover';
          this.audio.setRaceBgmActive(false);
          this.showBanner(`FINISH — #${r.rank}!`, 'boost', 3.0);
          if (this.isMultiplayer) {
            this.callbacks.onEmitFinish?.(this.raceTime);
          }
          this.emitHud();
        }
      } else if (r.isAI) {
        const aiIn = this.getAIInput(r, dt);
        const aiRes = stepRacerPhysics(r, aiIn, dt, this.raceTime);
        if (aiRes.respawnedNow) {
          const rp = this.racerWorldPos(r, 0, 0, 0.75);
          this.spawnBurst(rp, 0x38bdf8, 12);
          this.spawnShockwave(rp, 0x38bdf8, 4.2, 0.36);
          this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'respawn', racerId: r.id, isPlayer: false, s: r.s, lat: r.lat, color: 0x38bdf8 });
        }
      } else {
        // Remote ability events start these timers. Only local karts run full physics.
        r.gatlingTimer = Math.max(0, r.gatlingTimer - dt);
        r.ramPlowTimer = Math.max(0, r.ramPlowTimer - dt);
        r.harpoonTimer = Math.max(0, r.harpoonTimer - dt);
        r.napalmTimer = Math.max(0, r.napalmTimer - dt);
        r.weaponAnimTimer = Math.max(0, r.weaponAnimTimer - dt);
        // Remote multiplayer player smooth interpolation
        const target = this.remoteStateMap.get(r.id);
        if (target) {
          const blend = 1 - Math.exp(-12 * dt);
          r.s += (target.s - r.s) * blend;
          r.lat += (target.lat - r.lat) * blend;
          r.speed += (target.speed - r.speed) * blend;
          r.steer += (target.steer - r.steer) * blend;
          r.headingOffset += (target.headingOffset - r.headingOffset) * blend;
          r.crash = target.crash && Object.hasOwn(CRASH_PROFILES, target.crash.kind) ? target.crash : null;
          r.spinTimer = target.spinTimer;
          r.boostTimer = target.boostTimer;
          r.shieldTimer = target.shieldTimer;
          r.phaseTimer = target.phaseTimer;
          r.empFlashTimer = target.empTimer;
          r.distanceTraveled += r.speed * dt;
        }
      }

      // Check boost pads
      if (!r.crash && (r.isPlayer || r.isAI)) {
        for (const pad of BOOST_PADS) {
          if (
            Math.abs(r.s - pad.s) < pad.length * 0.5 &&
            Math.abs(r.lat - pad.lat) < pad.width * 0.65 &&
            r.boostTimer < 0.7
          ) {
            r.boostTimer = 1.65;
            r.boostPower = 15;
            r.speed = Math.max(r.speed + 10, 48);
            this.replayRecorder.recordEvent({
              t: this.raceTime,
              kind: 'boost',
              racerId: r.id,
              isPlayer: r.isPlayer,
              s: r.s,
              lat: r.lat,
              color: 0x38bdf8,
            });
            if (r.isPlayer) {
              this.audio.playBoost();
              this.trauma = Math.min(1, this.trauma + 0.18);
              this.showBanner('SPEED BOOST!', 'boost', 0.8);
              this.triggerVoice(r, 'boost');
            }
          }
        }

        // Check weapon crates
        for (const def of WEAPON_CRATES) {
          const handle = this.world.crates[def.index];
          if (!handle || handle.respawnAt > this.raceTime || !handle.group.visible) continue;
          if (Math.abs(r.s - def.s) < 2.35 && Math.abs(r.lat - def.lat) < 2.25) {
            handle.respawnAt = this.raceTime + RACE_TUNING.pickupRespawn;
            // Presentation contracts over 180ms; respawnAt immediately blocks collection.
            handle.beacon.visible = false;
            let pickupHex = 0xfef08a;
            if (!r.heldWeapon) {
              const roll = Math.random();
              const pick = r.rank === 1 && roll < .12 ? 'oil'
                : r.rank > 1 && roll < .08 ? 'ice'
                : WEAPONS[Math.floor(Math.random() * WEAPONS.length)].id;
              r.heldWeapon = pick;
              pickupHex = new THREE.Color(getWeapon(pick).color).getHex();
              if (r.isPlayer) {
                this.audio.playPickup();
                this.pickupRevealWeapon = pick;
                this.pickupRevealTimer = RACE_TUNING.pickupReveal;

                const burstPos = roadToWorld(def.s, def.lat, 1.15);
                this.spawnBurst(burstPos, pickupHex, 14);
                this.spawnBurst(burstPos, 0xfef08a, 8);
                this.emitHud();
              }
            }
            this.replayRecorder.recordEvent({
              t: this.raceTime,
              kind: 'pickup',
              crateIndex: def.index,
              racerId: r.id,
              isPlayer: r.isPlayer,
              s: def.s,
              lat: def.lat,
              color: pickupHex,
            });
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
            const hitPos = this.racerWorldPos(r, 0, 0, 0.85);

            if (def.kind === 'blackIce') {
              const out = applyHitToRacer(r, 0.62, def.kind);
              if (out === 'hit') {
                this.recordCombatBroadcast({ victim: r, source: def.kind, verb: formatImpactVerb(def.kind, out), tone: 'hazard' });
                this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'impact', impactKind: def.kind, victimId: r.id, s: r.s, lat: r.lat, color: 0x7dd3fc });
                this.spawnBurst(hitPos, 0x7dd3fc, 18);
                this.spawnSmokePuff(hitPos, 1.7, 3, 0xe0f2fe);
                this.spawnShockwave(hitPos, 0x7dd3fc, 4.4, 0.4);
                this.audio.playImpact('blackIce', r.isPlayer ? undefined : hitPos);
                if (r.isPlayer) {
                  this.trauma = Math.min(1, this.trauma + 0.34);
                  this.showBanner(CRASH_PROFILES.blackIce.bannerText, 'warn', 1.1);
                }
                this.triggerVoice(r, 'hit');
              }
            } else if (def.kind === 'laserGate' || def.kind === 'cyberPylon' || def.kind === 'skyMine') {
              const out = applyHitToRacer(r, def.kind === 'laserGate' ? 0.72 : 0.54, def.kind);
              if (out === 'hit') {
                this.recordCombatBroadcast({ victim: r, source: def.kind, verb: formatImpactVerb(def.kind, out), tone: 'hazard' });
                const prof = CRASH_PROFILES[def.kind];
                this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'impact', impactKind: def.kind, victimId: r.id, s: r.s, lat: r.lat, color: prof.fxHex });
                this.spawnBurst(hitPos, prof.fxHex, 20);
                this.spawnBurst(hitPos, prof.fxSecondaryHex, 8);
                if (def.kind === 'laserGate' || def.kind === 'skyMine') {
                  r.empFlashTimer = 0.68;
                  this.spawnElectricArc(hitPos, prof.fxHex, 5.8, 0.45);
                } else {
                  this.spawnShockwave(hitPos, prof.fxHex, 4.2, 0.44);
                }
                this.audio.playImpact(def.kind, r.isPlayer ? undefined : hitPos);
                if (r.isPlayer) {
                  this.trauma = Math.min(1, this.trauma + (def.kind === 'laserGate' ? 0.48 : 0.4));
                  this.showBanner(prof.bannerText, prof.bannerTone, 1.1);
                }
                this.triggerVoice(r, 'hit');
              }
            } else if (def.kind === 'gustRing' || def.kind === 'dustDevil') {
              const out = applyHitToRacer(r, 0.68, def.kind);
              if (out === 'hit') {
                this.recordCombatBroadcast({ victim: r, source: def.kind, verb: formatImpactVerb(def.kind, out), tone: 'hazard' });
                const prof = CRASH_PROFILES[def.kind];
                this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'impact', impactKind: def.kind, victimId: r.id, s: r.s, lat: r.lat, color: prof.fxHex });
                this.spawnBurst(hitPos, prof.fxHex, 20);
                this.spawnBurst(hitPos, prof.fxSecondaryHex, 10);
                this.spawnShockwave(hitPos, prof.fxHex, 5.4, 0.44);
                this.audio.playImpact(def.kind, r.isPlayer ? undefined : hitPos);
                if (r.isPlayer) {
                  this.trauma = Math.min(1, this.trauma + 0.44);
                  this.showBanner(prof.bannerText, prof.bannerTone, 1.1);
                }
                this.triggerVoice(r, 'hit');
              }
            } else if (def.kind === 'lavaGeyser') {
              const out = applyHitToRacer(r, 0.78, def.kind);
              if (out === 'hit') {
                this.recordCombatBroadcast({ victim: r, source: def.kind, verb: formatImpactVerb(def.kind, out), tone: 'hazard' });
                this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'impact', impactKind: def.kind, victimId: r.id, s: r.s, lat: r.lat, color: 0xf97316 });
                this.spawnBlast(hitPos, 4.8, 0.5, 0xff7b1a);
                this.spawnSmokePuff(hitPos, 2.2, 4, 0x451205);
                this.spawnBurst(hitPos, 0xfacc15, 20);
                this.spawnShockwave(hitPos, 0xf97316, 6.4, 0.5);
                this.audio.playImpact('lavaGeyser', r.isPlayer ? undefined : hitPos);
                if (r.isPlayer) {
                  this.trauma = Math.min(1, this.trauma + 0.58);
                  this.showBanner(CRASH_PROFILES.lavaGeyser.bannerText, 'hit', 1.2);
                }
                this.triggerVoice(r, 'hit');
              }
            } else {
              // volcanoRock or iceBoulder — solid physical deflection & speed scrub
              if (applyHitToRacer(r, 0.7, def.kind) !== 'hit') continue;
              this.recordCombatBroadcast({ victim: r, source: def.kind, verb: formatImpactVerb(def.kind, 'hit'), tone: 'hazard' });
              const pushSign = r.lat >= activeLat ? 1 : -1;
              r.lat = Math.max(-WALL_HALF_WIDTH + 0.4, Math.min(WALL_HALF_WIDTH - 0.4, r.lat + pushSign * 1.45));
              const prof = CRASH_PROFILES[def.kind];
              this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'impact', impactKind: def.kind, victimId: r.id, s: r.s, lat: r.lat, color: prof.fxHex });
              this.spawnBurst(hitPos, prof.fxHex, 18);
              this.spawnBurst(hitPos, prof.fxSecondaryHex, 8);
              this.spawnShockwave(hitPos, prof.fxHex, 4.2, 0.38);
              if (def.kind === 'iceBoulder') {
                this.spawnSmokePuff(hitPos, 1.4, 2, 0xe0f2fe);
              } else {
                this.spawnSmokePuff(hitPos, 1.5, 2, 0x44403c);
              }
              this.audio.playImpact(def.kind, r.isPlayer ? undefined : hitPos);
              if (r.isPlayer) {
                this.trauma = Math.min(1, this.trauma + 0.38);
                this.showBanner(prof.bannerText, prof.bannerTone, 1.0);
              }
              this.triggerVoice(r, 'hit');
            }
          }
        }
      }
    }

    // Kart-to-kart collisions
    const bumped = resolveKartCollisions(this.racers);
    bumped.forEach(({ a, b, ramAttacker, ramVictim }) => {
      if (ramAttacker && ramVictim) {
        this.recordCombatBroadcast({
          attacker: ramAttacker,
          victim: ramVictim,
          source: 'ramPlow',
          verb: formatImpactVerb('ramPlow', 'hit'),
          tone: 'hit',
        });
        this.replayRecorder.recordEvent({
          t: this.raceTime,
          kind: 'impact',
          impactKind: 'ramPlow',
          ownerId: ramAttacker.id,
          victimId: ramVictim.id,
          s: ramVictim.s,
          lat: ramVictim.lat,
          color: CRASH_PROFILES.ramPlow.fxHex,
        });
        const hitPos = roadToWorld(ramVictim.s, ramVictim.lat, 1.0);
        this.spawnBurst(hitPos, CRASH_PROFILES.ramPlow.fxHex, 24);
        this.spawnShockwave(hitPos, CRASH_PROFILES.ramPlow.fxHex, 6.8, 0.5);
        this.audio.playImpact('ramPlow', ramVictim.isPlayer ? undefined : hitPos);
        if (ramAttacker.isPlayer) this.showBanner('WEDGE CATAPULT!', 'boost', 1.15);
        if (ramVictim.isPlayer) {
          this.trauma = Math.min(1, this.trauma + 0.68);
          this.hitstopTimer = 0.045;
          this.showBanner(CRASH_PROFILES.ramPlow.bannerText, 'hit', 1.25);
        }
        this.triggerVoice(ramAttacker, 'taunt');
        this.triggerVoice(ramVictim, 'hit');
      } else if (a.isPlayer || b.isPlayer) {
        this.trauma = Math.min(1, this.trauma + 0.16);
        this.audio.playWallBump();
        this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'wall', racerId: a.isPlayer ? a.id : b.id, isPlayer: true, s: (a.s + b.s) * 0.5, lat: (a.lat + b.lat) * 0.5, color: 0xe2e8f0 });
      }
    });

    this.stepTactics(false);
    this.stepFlights(this.raceTime, false);
    this.stepRounds(false);
    // Continuous Death Race contraption fire (Twin Vulcan gatling & Scorch Napalm fire drops)
    for (const r of this.racers) {
      if (r.finished || r.crash || (!r.isPlayer && !r.isAI)) continue;
      if (r.gatlingTimer > 0) {
        r.gatlingFireAccum -= dt;
        if (r.gatlingFireAccum <= 0) {
          r.gatlingFireAccum += .16;
          this.launchRound(r, 'gatling', `wp-${r.id}-gatling-${Math.floor(this.raceTime * 1000)}`);
          this.spawnSmokePuff(this.racerWorldPos(r, 2.4, 0, .75), .32, 1, 0xbcb4a4);
        }
      }
      if (r.napalmTimer > 0 && !r.crash) {
        r.napalmDropAccum -= dt;
        if (r.napalmDropAccum <= 0) {
          r.napalmDropAccum = 0.55;
          const evId = `nap-${r.id}-${Math.floor(this.raceTime * 1000)}`;
          this.spawnNapalmPatch(evId, r.id, r.s - 3.8, r.lat);
          this.replayRecorder.recordEvent({ t: this.raceTime, kind: 'napalm', eventId: evId, ownerId: r.id, s: r.s - 3.8, lat: r.lat, color: 0xf97316 });
          if (this.isMultiplayer && r.isPlayer) {
            this.callbacks.onEmitEvent?.({ eventId: evId, kind: 'napalm', ownerId: r.id, s: r.s - 3.8, lat: r.lat });
          }
        }
      }
    }

    // Active Ricochet Sawblades
    for (let i = this.sawblades.length - 1; i >= 0; i--) {
      const sb = this.sawblades[i];
      const prevS = sb.s;
      sb.ttl -= dt;
      sb.s += sb.speed * dt;
      sb.lat += sb.latVel * dt;
      if (Math.abs(sb.lat) >= WALL_HALF_WIDTH) {
        sb.lat = Math.sign(sb.lat) * WALL_HALF_WIDTH;
        sb.latVel *= -1;
        this.spawnBurst(roadToWorld(sb.s, sb.lat, 0.5), 0xfacc15, 10);
      }
      const pos = roadToWorld(sb.s, sb.lat, .45 + (this.isAirMap() ? .9 : 0));
      sb.mesh.position.set(pos.x, pos.y, pos.z);
      sb.mesh.rotation.y += dt * 26;
      if (Math.random() < 0.45) this.spawnBurst(pos, 0xfef08a, 1);

      let remove = sb.ttl <= 0 || sb.s >= PROJECTILE_LIMIT;
      for (const r of this.racers) {
        if (r.id === sb.ownerId) continue;
        if (r.s < prevS - 2.2 || r.s > sb.s + 2.4) continue;
        if (Math.abs(r.lat - sb.lat) > 2.25) continue;
        const owner = this.racers.find((o) => o.id === sb.ownerId);
        if (owner && (owner.isAI || owner.isPlayer) && !r.finished && !r.crash && !r.phaseTimer) {
          this.resolveCombatHit(owner, r, 'sawblade', sb.eventId, .8);
          remove = true;
          break;
        }
      }
      if (remove) {
        this.scene.remove(sb.mesh);
        disposeObject3D(sb.mesh);
        this.sawblades.splice(i, 1);
      }
    }

    // Active Shockwave Mortars
    for (let i = this.mortars.length - 1; i >= 0; i--) {
      const mt = this.mortars[i];
      mt.age += dt;
      const u = Math.min(1, mt.age / mt.flightDuration);
      const currS = mt.startS + (mt.targetS - mt.startS) * u;
      const currLat = mt.startLat + (mt.targetLat - mt.startLat) * u;
      const arcY = (this.isAirMap() ? 1.5 : .6) + Math.sin(u * Math.PI) * 7.5;
      const shellPos = roadToWorld(currS, currLat, arcY);
      mt.shellMesh.position.set(shellPos.x, shellPos.y, shellPos.z);
      const tangent = sampleTrack(currS).tangent;
      _vecA.set(tangent.x, tangent.y + Math.cos(u * Math.PI) * 7.5 * Math.PI / (mt.targetS - mt.startS), tangent.z);
      mt.shellMesh.quaternion.setFromUnitVectors(_vecB.set(0, 1, 0), _vecA.normalize());
      if (Math.floor(mt.age * 32) !== Math.floor((mt.age - dt) * 32)) this.spawnSmokePuff(shellPos, .36, 1, 0x74716c);
      mt.reticleMesh.scale.setScalar(0.85 + Math.sin(mt.age * 16) * 0.14);
      if (u >= 1) {
        const blastPos = roadToWorld(mt.targetS, mt.targetLat, this.isAirMap() ? 1.55 : .65);
        this.spawnBlast(blastPos, 6.4, 0.55, 0xffb350);
        this.spawnSmokePuff(blastPos, 2.5, 5, 0x504942);
        this.spawnShockwave(blastPos, 0x10b981, 10.5, 0.55);
        this.spawnBurst(blastPos, 0xfef08a, 24);
        const owner = this.racers.find((o) => o.id === mt.ownerId);
        this.audio.playImpact('mortar', owner?.isPlayer ? undefined : blastPos);
        for (const r of this.racers) {
          if (r.id === mt.ownerId || r.finished) continue;
          if (Math.hypot(r.s - mt.targetS, r.lat - mt.targetLat) <= 6.2) {
            this.resolveCombatHit(owner, r, 'mortar', `${mt.eventId}-${r.id}`, 0.88);
          }
        }
        this.scene.remove(mt.shellMesh);
        this.scene.remove(mt.reticleMesh);
        mt.shellMesh.geometry.dispose();
        (mt.shellMesh.material as THREE.Material).dispose();
        mt.reticleMesh.geometry.dispose();
        (mt.reticleMesh.material as THREE.Material).dispose();
        this.mortars.splice(i, 1);
      }
    }

    // Active Winch Harpoon Cables
    for (let i = this.harpoons.length - 1; i >= 0; i--) {
      const hp = this.harpoons[i];
      hp.ttl -= dt;
      const owner = this.racers.find((r) => r.id === hp.ownerId);
      const target = this.racers.find((r) => r.id === hp.targetId);
      if (hp.ttl <= 0 || !owner || !target) {
        this.scene.remove(hp.mesh);
        hp.mesh.geometry.dispose();
        (hp.mesh.material as THREE.Material).dispose();
        this.harpoons.splice(i, 1);
      } else {
        const p1 = this.racerWorldPos(owner, 0, 0, 0.65);
        const p2 = this.racerWorldPos(target, 0, 0, 0.65);
        _vecA.set(p1.x, p1.y, p1.z);
        _vecB.set(p2.x, p2.y, p2.z);
        const dist = Math.max(0.2, _vecA.distanceTo(_vecB));
        hp.mesh.position.copy(_vecA).lerp(_vecB, 0.5);
        hp.mesh.scale.set(1, 1, dist);
        hp.mesh.lookAt(_vecB);
      }
    }

    // Active Supersonic Top-Attack Homing Rockets (twin salvo: climbs skyward & dives onto 1st & 2nd)
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rk = this.rockets[i];
      const prevS = rk.s;
      const prevPos = { x: rk.mesh.position.x, y: rk.mesh.position.y, z: rk.mesh.position.z };
      rk.ttl -= dt;

      // Smoke and decoys are sampled at launch. The final lane stays fixed through the dive.
      const target = this.racers.find(r => r.id === rk.targetId && !r.finished);
      const authority = !this.isMultiplayer || rk.ownerId === this.playerId;
      if (target && authority && rk.committed === undefined && target.s - prevS <= 65) {
        const aim = rk.diverted ? (target.lat > 0 ? -1 : 1) : 0;
        this.publishTactic({ id: rk.eventId, move: 'markLane', phase: 'launch', ownerId: rk.ownerId,
          at: this.raceTime, targetId: target.id, s: target.s, lat: aim ? decoyLane(target.lat, aim) : target.lat, aim });
      }

      const hoverTargetY = 0.95 + (target ? this.getKartHoverHeight(target, this.raceTime) : this.isAirMap() ? 0.9 : 0);
      const step = stepLoftedRocketFlight({
        age: rk.age,
        s: rk.s,
        lat: rk.lat,
        y: rk.y,
        startY: rk.startY,
        targetY: hoverTargetY,
        cruiseAlt: rk.cruiseAlt,
        cruiseSpeed: rk.speed,
        targetS: target?.s ?? null,
        minimumDiveTime: true,
        targetLat: rk.committed ?? (target && target.s > prevS - 2 ? target.lat : null),
        dt,
        wallHalfWidth: WALL_HALF_WIDTH,
      });
      rk.age = step.age;
      rk.s = step.s;
      rk.lat = step.lat;
      rk.y = step.y;
      rk.pitchAngle = step.pitchAngle;

      const pos = roadToWorld(rk.s, rk.lat, rk.y);
      rk.mesh.position.set(pos.x, pos.y, pos.z);
      this.orientRocketAlongFlight(rk, prevPos, pos, dt);

      this.stepRocketVisualTrail(rk, prevS, dt);

      const arriving = target && rk.age >= 1.15 && target.s - rk.s <= 2.8 && rk.committed !== undefined;
      if (arriving && target && (rk.diverted || Math.abs(target.lat - rk.committed!) > 1.8)) {
        if (authority) this.publishTactic({ id: rk.eventId, move: 'markLane', phase: 'miss', ownerId: rk.ownerId,
          at: this.raceTime, targetId: target.id, s: target.s, lat: rk.committed!, aim: 0 });
        else this.removeMissile(rk);
        continue;
      }
      // An escort consumes exactly one guided missile before any impact can run.
      // Online the room serializes this decision when it receives the hit.
      if (arriving && target && (!this.isMultiplayer || target.isAI)) {
        const escort = [...this.flights.values()].find(actor =>
          actor.ownerId === target.id && actor.start.move === 'interceptor' && this.raceTime - actor.start.at < 4);
        if (escort) {
          this.publishFlight(target, { ...escort.start, phase: 'intercept', at: this.raceTime,
            missileId: rk.eventId }, target.s, target.lat);
          continue;
        }
      }
      if (arriving && target && !this.isMultiplayer && this.tactics.deflect(target, this.raceTime, rk.eventId)) continue;
      let exploded = rk.ttl <= 0 || rk.s >= PROJECTILE_LIMIT || (!!rk.targetId && !target);
      const minSweep = prevS - 2.6;
      const maxSweep = rk.s + 2.8;

      for (const r of this.racers) {
        if (r.id === rk.ownerId) continue;
        // Skip traffic overhead while cruising high in the sky; dive into target near kart altitude
        if (rk.y > hoverTargetY + 3.2 && !(rk.targetId === r.id && Math.abs(r.s - rk.s) <= 3.5)) continue;
        const isTarget = rk.targetId !== null && r.id === rk.targetId;
        if (!isTarget && (r.s < minSweep || r.s > maxSweep)) continue;
        if (!authority || (rk.targetId && (!isTarget || !arriving))) continue;
        if (Math.abs(r.lat - (rk.committed ?? rk.lat)) > (isTarget ? 1.8 : 2.9)) continue;

        const rPos = this.racerWorldPos(r, 0, 0, 1.0);
        if (isTarget || rk.targetId === null) {
          exploded = true;
          if (this.isMultiplayer && !r.isAI) {
            if (rk.ownerId === this.playerId) this.callbacks.onEmitHit?.(r.id, 'rocket', rk.eventId);
            break;
          }
          this.spawnBlast(rPos, 6.8, 0.62, 0xff9f38);
          this.spawnBlast({ x: rPos.x, y: rPos.y + 0.55, z: rPos.z }, 4.6, 0.44, 0xfef08a);
          this.spawnSmokePuff(rPos, 2.4, 5, 0x475569);
          this.spawnBurst(rPos, 0xef4444, 24);
          this.spawnBurst(rPos, 0xfef08a, 14);
          this.spawnShockwave(rPos, 0xf97316, 11.5, 0.58);
          this.spawnShockwave(rPos, 0xfef08a, 6.5, 0.4);
          {
            const out = applyRocketFlip(r, true);
            const owner = this.racers.find((o) => o.id === rk.ownerId);
            this.replayRecorder.recordEvent({
              t: this.raceTime,
              kind: 'impact',
              impactKind: 'rocket',
              eventId: rk.eventId,
              ownerId: rk.ownerId,
              victimId: r.id,
              s: r.s,
              lat: r.lat,
              color: 0xef4444,
              blocked: out !== 'hit',
              intermediate: false,
            });
            this.recordCombatBroadcast({
              id: `${rk.eventId}-lead-${r.id}`,
              attacker: owner,
              victim: r,
              source: 'rocket',
              verb: formatImpactVerb('rocket', out),
              tone: out === 'hit' ? 'hit' : 'blocked',
            });
            if (out === 'hit') {
              if (owner) owner.hitsLanded++;
              this.audio.playImpact('rocket', r.isPlayer ? undefined : rPos);
              if (owner?.isPlayer) {
                this.showBanner('ROCKET HIT!', 'boost', 1.3);
              }
              if (r.isPlayer) {
                this.trauma = Math.min(1, this.trauma + 0.72);
                this.hitstopTimer = 0.05;
                this.showBanner('FLIPPED BY ROCKET!', 'hit', 1.35);
              }
              this.triggerVoice(owner, 'taunt');
              this.triggerVoice(r, 'hit');
            }
          }
          break;
        }
      }
      if (exploded) this.removeMissile(rk);
    }

    // Active road traps
    for (let i = this.oils.length - 1; i >= 0; i--) {
      const ol = this.oils[i];
      ol.ttl -= dt;
      ol.age += dt;
      if (ol.kind === 'napalm' && !this.comfort.reducedMotion) {
        for (let j = 1; j < ol.mesh.children.length; j++) {
          ol.mesh.children[j].scale.y = .77 + .32 * Math.sin(ol.age * 16 + j * 2.8);
        }
      }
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
        if (remove || r.id === ol.ownerId || r.finished || r.crash || r.phaseTimer) continue;
        if (Math.abs(r.s - ol.s) < hitRadius && Math.abs(r.lat - ol.lat) < hitRadius) {
          if (this.isMultiplayer && !r.isAI) {
            if (ol.ownerId === this.playerId) {
              this.callbacks.onEmitHit?.(r.id, ol.kind, ol.eventId);
              remove = true;
            }
          } else {
            const dur = ol.kind === 'mine' || ol.kind === 'napalm' ? 0.85 : ol.kind === 'ice' ? 0.7 : 0.76;
            const out = applyHitToRacer(r, dur, ol.kind);
            const owner = this.racers.find((o) => o.id === ol.ownerId);
            const trapFx = CRASH_PROFILES[ol.kind]?.fxHex ?? 0xef4444;
            this.replayRecorder.recordEvent({
              t: this.raceTime,
              kind: 'impact',
              impactKind: ol.kind,
              eventId: ol.eventId,
              ownerId: ol.ownerId,
              victimId: r.id,
              s: ol.s,
              lat: ol.lat,
              color: trapFx,
              blocked: out !== 'hit',
            });
            this.recordCombatBroadcast({
              id: `${ol.eventId}-hit-${r.id}`,
              attacker: owner,
              victim: r,
              source: ol.kind,
              verb: formatImpactVerb(ol.kind, out),
              tone: out === 'hit' ? 'hit' : 'blocked',
            });
            if (out === 'hit') {
              if (owner) owner.hitsLanded++;
              const profile = CRASH_PROFILES[ol.kind] ?? CRASH_PROFILES.shock;
              const trapPos = roadToWorld(ol.s, ol.lat, 0.6);
              this.spawnBurst(trapPos, profile.fxHex, 20);
              this.spawnShockwave(trapPos, profile.fxHex, ol.kind === 'mine' || ol.kind === 'napalm' ? 7.5 : 4.8, 0.48);
              if (ol.kind === 'mine' || ol.kind === 'napalm') {
                this.spawnBlast(trapPos, 5.4, 0.54, ol.kind === 'napalm' ? 0xff7b1a : 0xff6b81);
                this.spawnSmokePuff(trapPos, 2.0, 4, 0x334155);
              } else if (ol.kind === 'oil' || ol.kind === 'caltrop') {
                this.spawnSmokePuff(trapPos, 1.5, 2, 0x2e1065);
              } else {
                this.spawnSmokePuff(trapPos, 1.65, 2, 0xe0f2fe);
              }
              this.audio.playImpact(ol.kind, r.isPlayer ? undefined : trapPos);
              if (r.isPlayer) {
                this.trauma = Math.min(1, this.trauma + (ol.kind === 'mine' || ol.kind === 'napalm' ? 0.62 : 0.45));
                this.showBanner(profile.bannerText, 'hit', 1.15);
              }
              this.triggerVoice(owner, 'taunt');
              this.triggerVoice(r, 'hit');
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

    if (this.tutorialActive) {
      this.stepTutorialSimulation(dt);
    }

    computeRanks(this.racers);
    if (!this.tutorialActive) {
      this.replayRecorder.recordFrame(this.raceTime, this.racers);
    }

    // Engine audio & overtake voice feedback for player
    const player = this.racers.find((r) => r.isPlayer);
    if (player) {
      if (this.raceTime > 2.5 && player.rank < this.prevPlayerRank && player.speed > 26) {
        this.triggerVoice(player, 'overtake');
      }
      this.prevPlayerRank = player.rank;
      this.audio.updateEngine(
        Math.min(1.15, player.speed / 58),
        player.boostTimer > 0 || player.napalmTimer > 0 || player.ramPlowTimer > 0,
        this.mode === 'playing',
        this.getPlayerInput().brake,
      );

      // Update nearest-rival 3D spatialized engine buzz
      let nearestRival: RacerEntity | null = null;
      let nearestDist = 42;
      for (const other of this.racers) {
        if (other.isPlayer) continue;
        const dist = Math.hypot(other.s - player.s, other.lat - player.lat);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestRival = other;
        }
      }
      if (nearestRival && this.mode === 'playing') {
        const rivalPos = roadToWorld(nearestRival.s, nearestRival.lat, 0.5);
        this.audio.updateRivalEngine(
          Math.min(1.15, nearestRival.speed / 58),
          nearestRival.boostTimer > 0 || nearestRival.napalmTimer > 0 || nearestRival.ramPlowTimer > 0,
          true,
          rivalPos,
        );
      } else {
        this.audio.updateRivalEngine(0, false, false);
      }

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
            crash: player.crash,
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
    const now = this.mode === 'replay' ? this.replayTime : this.raceTime;
    this.racers.forEach((r) => {
      const rig = this.rigs.get(r.id);
      if (!rig) return;
      const sp = sampleTrack(r.s);
      const worldPos = roadToWorld(r.s, r.lat, 0.02);
      rig.root.position.set(worldPos.x, worldPos.y, worldPos.z);
      const near = rig.root.position.distanceToSquared(this.camera.position) < this.focusUniforms.uFocusInner.value ** 2;
      rig.driverAvatar?.setDetail(near);
      rig.rearAvatar?.setDetail(near);

      _mat4.makeBasis(
        _vecA.set(sp.right.x, sp.right.y, sp.right.z),
        _vecB.set(sp.up.x, sp.up.y, sp.up.z),
        _vecC.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
      );
      _quat.setFromRotationMatrix(_mat4);
      rig.root.quaternion.copy(_quat);

      // Spin-out animation, airborne rocket flip, or dynamic 3D chassis roll, pitch, slip yaw & suspension heave
      const spinYaw = r.spinTimer > 0 ? r.spinTimer * Math.PI * 5 : 0;
      const roadHeave = this.comfort.reducedMotion ? 0 : Math.sin(r.distanceTraveled * 0.85 + r.slotIndex * 1.7) * Math.min(0.009, r.speed * 0.0002);
      let crashEmissiveHex = 0x000000;
      let crashEmissiveIntensity = 0;

      const airborne = this.isAirMap();
      const hoverHeight = airborne && !r.crash && r.flipTimer <= 0
        ? (this.comfort.reducedMotion ? 0.88 : 0.9 + Math.sin(now * 3.4 + r.slotIndex * 1.35) * 0.14)
        : 0;

      if (r.crash) {
        const direction = r.lat > 0 ? -1 : 1;
        const pose = computeCrashPose(r.crash.kind, r.crash.age, direction, this.comfort.reducedMotion);
        rig.bodyGroup.position.set(pose.kartPos.x, pose.kartPos.y, pose.kartPos.z);
        rig.bodyGroup.rotation.set(pose.kartRot.x, pose.kartRot.y, pose.kartRot.z);
        if (rig.driverGroup.parent !== rig.root) rig.root.add(rig.driverGroup);
        rig.driverGroup.position.set(pose.driverPos.x, pose.driverPos.y, pose.driverPos.z);
        rig.driverGroup.rotation.set(pose.driverRot.x, pose.driverRot.y, pose.driverRot.z);

        if (rig.gunnerGroup.parent !== rig.root) rig.root.add(rig.gunnerGroup);
        rig.gunnerGroup.position.set(
          pose.driverPos.x * -0.75,
          pose.driverPos.y * 0.94 + 0.28,
          pose.driverPos.z + 0.86,
        );
        rig.gunnerGroup.rotation.set(
          -pose.driverRot.x * 0.8,
          -pose.driverRot.y,
          pose.driverRot.z * 0.9,
        );

        rig.shadowDisc.position.set(pose.kartPos.x, 0.025, pose.kartPos.z);
        rig.shadowDisc.scale.setScalar(Math.max(0.55, 1 - pose.kartPos.y * 0.14));

        crashEmissiveHex = pose.emissiveHex;
        crashEmissiveIntensity = pose.emissiveIntensity;

        // Ongoing per-impact particle trails while kart & driver slide apart
        if ((this.mode === 'playing' || this.mode === 'replay') && dt > 0 && Math.random() < 0.45) {
          const prof = CRASH_PROFILES[r.crash.kind] ?? CRASH_PROFILES.shock;
          const kartTrailPos = roadToWorld(r.s - pose.kartPos.z, r.lat + pose.kartPos.x, 0.35 + pose.kartPos.y * 0.4);
          this.spawnBurst(kartTrailPos, prof.fxHex, 1);
          if (r.crash.kind === 'rocket' || r.crash.kind === 'mine' || r.crash.kind === 'lavaGeyser') {
            this.spawnSmokePuff(kartTrailPos, 0.9, 1, 0x475569);
          } else if (r.crash.kind === 'ice' || r.crash.kind === 'blackIce' || r.crash.kind === 'iceBoulder') {
            this.spawnSmokePuff(kartTrailPos, 0.75, 1, 0xe0f2fe);
          }
        }
      } else if (r.flipTimer > 0) {
        const ft = 1 - Math.max(0, Math.min(1, r.flipTimer / Math.max(0.2, r.flipDuration)));
        const hopHeight = Math.sin(ft * Math.PI) * 3.1;
        rig.bodyGroup.position.set(0, hopHeight, 0);
        rig.bodyGroup.rotation.x = ft * Math.PI * 2;
        rig.bodyGroup.rotation.z = ft * Math.PI * 2;
        rig.bodyGroup.rotation.y = r.headingOffset + spinYaw * 0.4;
        rig.shadowDisc.position.set(0, 0.025, 0);
        rig.shadowDisc.scale.setScalar(Math.max(0.55, 1 - hopHeight * 0.12));
      } else {
        rig.bodyGroup.position.set(0, roadHeave + hoverHeight, 0);
        rig.bodyGroup.rotation.x = r.bodyPitch - (airborne ? 0.035 : 0);
        rig.bodyGroup.rotation.y = r.headingOffset + spinYaw;
        rig.bodyGroup.rotation.z = r.bodyRoll - (airborne ? r.steer * 0.2 : 0);
        rig.shadowDisc.position.set(0, 0.025, 0);
        rig.shadowDisc.scale.setScalar(airborne ? Math.max(0.68, 0.9 - hoverHeight * 0.1) : 1);
      }
      if (!r.crash && rig.driverGroup.parent !== rig.bodyGroup) {
        rig.bodyGroup.add(rig.driverGroup);
        rig.driverGroup.position.set(0, 0.52, 0.12);
        rig.driverGroup.rotation.set(0, 0, 0);
      }
      if (!r.crash && rig.gunnerGroup.parent !== rig.bodyGroup) {
        rig.bodyGroup.add(rig.gunnerGroup);
        rig.gunnerGroup.position.copy(REAR_SEAT);
        rig.gunnerGroup.rotation.set(0, 0, 0);
      }
      updateKartWheels(rig, r, airborne, now);
      if (this.mode === 'playing' && (r.isPlayer || r.isAI)) {
        const event = this.driverDirector.update(r, this.racers, now);
        if (event) {
          this.replayRecorder.recordGesture(event);
          if (this.isMultiplayer && r.isPlayer) this.callbacks.onEmitGesture?.(event);
        }
      }
      const events = this.mode === 'replay' ? this.lastReplay?.gestures ?? [] : this.driverDirector.events;
      animateDriver(rig, r, now, DriverDirector.active(events, r.id, now), this.comfort.reducedMotion);

      // Rear tire or thruster smoke on hard corners
      if ((this.mode === 'playing' || this.mode === 'replay') && r.cornerIntensity > 0.3 && r.speed > 20) {
        this.cornerSmokeAccum += dt;
        if (this.cornerSmokeAccum >= 0.065 || r.isPlayer) {
          this.cornerSmokeAccum = 0;
          const smokeLeft = roadToWorld(r.s - 1.05, r.lat - 0.85, 0.22 + hoverHeight);
          const smokeRight = roadToWorld(r.s - 1.05, r.lat + 0.85, 0.22 + hoverHeight);
          this.spawnSmokePuff(r.steer > 0 ? smokeLeft : smokeRight, 0.65 + r.cornerIntensity * 0.35, 1, 0xe2e8f0);
        }
      }

      // Flowing scarves/ribbons fluttering with speed
      rig.scarfMeshes.forEach((s, i) => {
        s.rotation.x = 0.08 + Math.sin(now * 16 + i * 1.4) * (0.06 + Math.min(0.24, r.speed * 0.004));
      });

      const flameOn = r.boostTimer > 0 || r.napalmTimer > 0 || r.ramPlowTimer > 0;
      updateJets(rig.flameMeshes, flameOn, now, r.speed / 70);

      // Death Race ability visual contraptions (keep shield & discharge anchored to flying kart height on Air map)
      const effectLiftY = r.crash || r.flipTimer > 0 ? 0 : hoverHeight;
      rig.shield.mesh.position.y = effectLiftY;
      rig.discharge.mesh.position.y = effectLiftY;
      rig.shield.update(r.shieldTimer, r.hitFlashTimer, now, this.comfort.reducedMotion);
      rig.discharge.update(r.empFlashTimer, this.comfort.reducedMotion);
      rig.vulcanMesh.visible = (r.gatlingTimer > 0 || !!this.tactics.find(r.id, 'burst')) && !r.crash;
      if (rig.vulcanMesh.visible) {
        const shot = this.mode !== 'replay' && (r.isAI || r.isPlayer) ? 1 - r.gatlingFireAccum / 0.16 : (now / 0.16) % 1;
        rig.vulcanMesh.position.z = 0.06 * (1 - shot) ** 3;
        rig.flashes.forEach((flash, i) => {
          flash.visible = shot < 0.44;
          flash.scale.set(1, 1, (1 - shot) * (1 + 0.28 * Math.sin(now * 67 + i * 3)));
          flash.rotation.z = now * 14 + i;
        });
        if (this.mode === 'replay' && dt > 0 && Math.random() < 0.35) {
          this.spawnSmokePuff(roadToWorld(r.s + 2.4, r.lat, 0.68 + hoverHeight), 0.32, 1, 0xbcb4a4);
        }
      }
      rig.ramPlowMesh.visible = r.ramPlowTimer > 0;
      if (r.napalmTimer > 0 && !r.crash && dt > 0 && !this.comfort.reducedMotion &&
          Math.floor(now * 18) !== Math.floor((now - dt) * 18)) {
        for (const side of [-.68, .68]) {
          const jet = this.racerWorldPos(r, -2.1, side, .54);
          this.spawnBlast(jet, 1.8, .21, 0xff8a22, this.textures.rocketFlameMap);
          this.spawnBurst(jet, 0xffb632, 2);
        }
      }

      // Rear tandem gunner visibly carries & swings the held weapon prop in-hand
      (Object.keys(rig.heldWeaponMeshes) as WeaponId[]).forEach((wKey) => {
        const prop = rig.heldWeaponMeshes[wKey];
        const throwingWindup = r.weaponAnimTimer > 0.45 && r.weaponAnimKind === wKey;
        const show = r.heldWeapon === wKey || throwingWindup;
        prop.visible = show;
        if (show) {
          prop.position.set(0, 0, 0);
          prop.rotation.y = wKey === 'oil' ? Math.PI : 0;
        }
      });

      // Phase slip ghost transparency & impact/crash emissive cue
      const isGhost = r.phaseTimer > 0;
      if (rig.brakeLamp) {
        const braking = this.mode === 'playing' && r.isPlayer ? this.getPlayerInput().brake : r.bodyPitch > .025;
        rig.brakeLamp.emissiveIntensity = braking ? 4.8 : .72;
      }
      rig.bodyMaterials.forEach((mat) => {
        mat.transparent = isGhost;
        mat.opacity = isGhost ? 0.45 : 1.0;
        if (r.hitFlashTimer > 0) {
          mat.emissive.setHex(0xffffff);
          mat.emissiveIntensity = 0.65;
        } else if (crashEmissiveIntensity > 0) {
          mat.emissive.setHex(crashEmissiveHex);
          mat.emissiveIntensity = crashEmissiveIntensity;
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
      // Align hot fragments with their ballistic path and shorten the trail as they cool.
      const width = p.size * ratio * .42;
      _vecA.set(p.vx, p.vy, p.vz);
      _dummy.scale.set(width, width, width * (1 + _vecA.length() * .44));
      _dummy.quaternion.setFromUnitVectors(_vecB.set(0, 0, 1), _vecA.normalize());
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (any) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Expanding jets lose vertical momentum as debris falls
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
      sw.mesh.position.y -= 9.8 * sw.age * dt;
      const mat = sw.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.96 * (1 - t);
    }

    // Concentric acoustic pressure pulses propagating forward cleanly for Sonic Horn VFX
    for (let i = this.sonicWaves.length - 1; i >= 0; i--) {
      const sw = this.sonicWaves[i];
      sw.age += dt;
      if (sw.age >= sw.duration) {
        this.scene.remove(sw.group);
        disposeObject3D(sw.group);
        this.sonicWaves.splice(i, 1);
        continue;
      }
      const t = sw.age / sw.duration;
      const ease = 1 - Math.pow(1 - t, 2.4);
      sw.group.position.addScaledVector(sw.forward, dt * 28);
      sw.group.scale.setScalar(0.7 + ease * sw.maxScale * 0.62);
      sw.group.children.forEach((child, idx) => {
        const m = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        if (m) m.opacity = (idx === 0 ? 0.95 : 0.85) * (1 - t * t);
      });
    }

    // Forked plasma electrical lightning arcs for Shock Nova / EMP / Laser / Sky Mine
    for (let i = this.electricArcs.length - 1; i >= 0; i--) {
      const ea = this.electricArcs[i];
      ea.age += dt;
      if (ea.age >= ea.duration) {
        this.scene.remove(ea.group);
        disposeObject3D(ea.group);
        this.electricArcs.splice(i, 1);
        continue;
      }
      const t = ea.age / ea.duration;
      const ease = 1 - Math.pow(1 - t, 3);
      ea.group.scale.setScalar(0.65 + ease * ea.maxScale);
      const flicker = Math.sin(ea.age * 75) > -0.25 ? 1 : 0.35;
      ea.group.children.forEach((child) => {
        const m = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        if (m) m.opacity = 0.96 * flicker * (1 - t);
      });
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
    const orbitAngle = this.comfort.reducedMotion ? 0 : Math.sin(this.titleTime * 0.12) * 0.24;
    const dist = this.camera.aspect < 1 ? 6.8 : 5.8;
    _vecA.set(
      pos.x + Math.sin(orbitAngle + 0.58) * dist,
      pos.y + 2.05,
      pos.z + Math.cos(orbitAngle + 0.58) * dist,
    );
    _vecB.set(pos.x - (this.camera.aspect > 1.2 ? 1.05 : 0), pos.y + 0.7, pos.z);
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
    const racer = targetRacer ?? this.racers.find(r => r.isPlayer) ?? this.racers[0];
    if (!racer) return;
    if (!this.camInitialized) this.raceCameraController.reset();
    this.camInitialized = true;
    const camTime = this.mode === 'replay' ? this.replayTime : this.raceTime;
    const hoverOffset = this.getKartHoverHeight(racer, camTime);
    this.raceCameraController.update(this.camera, racer, this.cameraStyle, dt,
      camTime, this.trauma, this.comfort, this.world.root, hoverOffset);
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
    let rollTilt = 0;
    let missileRight = sp.right;

    if (sub === 'missile') {
      const liveRocket =
        (this.replayMissileEventId
          ? this.rockets.find((r) => r.eventId === this.replayMissileEventId)
          : null) ?? this.rockets[0];

      if (liveRocket) {
        this.replayMissileEventId = liveRocket.eventId;
        this.replayMissileImpactHold = null;
        const rkPos = liveRocket.mesh.position;
        const rkSp = sampleTrack(liveRocket.s);
        const rkForward = new THREE.Vector3(0, 0, -1).applyQuaternion(liveRocket.mesh.quaternion).normalize();
        const rkUp = new THREE.Vector3(0, 1, 0).applyQuaternion(liveRocket.mesh.quaternion).normalize();
        const rkRight = new THREE.Vector3(1, 0, 0).applyQuaternion(liveRocket.mesh.quaternion).normalize();
        missileRight = rkSp.right;
        const latSide = liveRocket.lat >= 0 ? -1 : 1;
        _vecA.set(
          rkPos.x - rkForward.x * 4.2 + rkRight.x * (0.85 * latSide) + rkUp.x * 1.15,
          rkPos.y - rkForward.y * 4.2 + rkRight.y * (0.85 * latSide) + rkUp.y * 1.15,
          rkPos.z - rkForward.z * 4.2 + rkRight.z * (0.85 * latSide) + rkUp.z * 1.15,
        );

        const targetRacer = liveRocket.targetId
          ? this.racers.find((r) => r.id === liveRocket.targetId)
          : null;
        _vecB.set(
          rkPos.x + rkForward.x * 20,
          rkPos.y + rkForward.y * 20,
          rkPos.z + rkForward.z * 20,
        );
        if (targetRacer && targetRacer.s > liveRocket.s) {
          const tPos = roadToWorld(targetRacer.s, targetRacer.lat, 0.95);
          const dist = Math.max(0, targetRacer.s - liveRocket.s);
          const aimBlend = Math.max(0.2, Math.min(0.85, 1 - dist / 110));
          _vecB.lerp(
            _vecC.set(tPos.x, tPos.y, tPos.z),
            aimBlend,
          );
          targetFov = 74 + (1 - Math.min(1, dist / 65)) * 8;
        } else {
          targetFov = 74;
        }
        lerpRate = 18.0;
        rollTilt = latSide * 0.055;
      } else if (this.replayMissileImpactHold) {
        const hold = this.replayMissileImpactHold;
        hold.elapsed += dt * (this.replayPlaying ? Math.max(0.5, this.replaySpeed) : 0.35);
        const hSp = sampleTrack(hold.s);
        missileRight = hSp.right;
        const hPos = roadToWorld(hold.s, hold.lat, 1.0);
        const ang = hold.elapsed * 0.85 + 0.5;
        const dist = 6.2 + hold.elapsed * 3.4;
        _vecA.set(
          hPos.x + (hSp.right.x * Math.sin(ang) - hSp.tangent.x * Math.cos(ang)) * dist,
          hPos.y + 2.6 + hold.elapsed * 0.95,
          hPos.z + (hSp.right.z * Math.sin(ang) - hSp.tangent.z * Math.cos(ang)) * dist,
        );
        _vecB.set(hPos.x, hPos.y + 0.4, hPos.z);
        targetFov = 58;
        lerpRate = 9.0;
        if (hold.elapsed >= hold.duration) {
          this.replayMissileImpactHold = null;
        }
      } else {
        // Pre-launch lead-in (frame launcher kart) or wait between missiles
        const upcoming = this.replayMissileEventId
          ? this.replayMissiles.find(
              (m) =>
                m.eventId === this.replayMissileEventId &&
                m.launchT >= this.replayTime &&
                m.launchT - this.replayTime <= 0.2,
            )
          : null;
        const launcher = upcoming ? this.racers.find((r) => r.id === upcoming.ownerId) : focus;
        const lSp = sampleTrack(launcher?.s ?? focus.s);
        missileRight = lSp.right;
        const lPos = roadToWorld(launcher?.s ?? focus.s, launcher?.lat ?? focus.lat, 0);
        _vecA.set(
          lPos.x - lSp.tangent.x * 5.2 + lSp.right.x * 1.4 + lSp.up.x * 2.0,
          lPos.y - lSp.tangent.y * 5.2 + lSp.right.y * 1.4 + lSp.up.y * 2.0,
          lPos.z - lSp.tangent.z * 5.2 + lSp.right.z * 1.4 + lSp.up.z * 2.0,
        );
        _vecB.set(
          lPos.x + lSp.tangent.x * 12,
          lPos.y + lSp.tangent.y * 12 + 0.7,
          lPos.z + lSp.tangent.z * 12,
        );
        targetFov = 62;
        lerpRate = 10.0;
      }
    } else if (sub === 'orbit') {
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

    // Keep replay horizon level on broadcast/aerial cameras (slight tilt on low wheel & missile cam!)
    const wheelTilt = sub === 'wheel' ? -focus.steer * 0.08 : rollTilt;
    const sinW = Math.sin(wheelTilt);
    const cosW = Math.cos(wheelTilt);
    const refRight = sub === 'missile' ? missileRight : sp.right;
    _vecC.set(refRight.x * sinW, cosW, refRight.z * sinW).normalize();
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
    const active = player && (player.gatlingTimer || player.ramPlowTimer || player.phaseTimer ||
      player.harpoonTimer || player.napalmTimer);
    const abilityActiveLabel = active ? def.abilityName.toUpperCase() : null;
    const itemStatus = !player?.heldWeapon && player?.shieldTimer ? 'SHIELDED' : undefined;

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
      gridIndex: this.gridIndex,
      heldWeapon: player?.heldWeapon ?? null,
      abilityCooldown: player?.abilityCooldown ?? 0,
      abilityMaxCooldown: def.abilityCooldown,
      abilityActiveLabel, itemStatus,
      abilityCue: this.abilityCue,
      topSpeedKmh: player?.topSpeedKmh ?? 0,
      hitsLanded: player?.hitsLanded ?? 0,
      muted: this.audio.isMuted(),
      voicesEnabled: this.audio.isVoicesEnabled(),
      bgmEnabled: this.audio.isBgmEnabled(),
      comfort: { ...this.comfort },
      focusQuality: this.focusQuality,
      driverReaction: (() => {
        const event = player && DriverDirector.active(this.driverDirector.events, player.id, this.raceTime);
        return event?.kind === 'angry' ? '#!@%' : null;
      })(),
      voiceCallout: this.activeVoiceCallout,
      boosting: !!player && (player.boostTimer > 0 || player.napalmTimer > 0 || player.ramPlowTimer > 0),
      cameraStyle: this.cameraStyle,
      isMultiplayer: this.isMultiplayer,
      currentMapId: this.currentMapId,
      edition: this.edition,
      standings,
      minimapRacers,
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
      combatFeed: this.combatFeed,
      pickupReveal:
        this.pickupRevealWeapon && this.pickupRevealTimer > 0
          ? { weaponId: this.pickupRevealWeapon, remaining: this.pickupRevealTimer }
          : null,
      tutorial: this.tutorialActive
        ? {
            active: true,
            completed: this.tutorialCompleted,
            drillIndex: this.tutorialDrillIndex,
            totalDrills: TUTORIAL_DRILLS.length,
            drill: TUTORIAL_DRILLS[Math.min(this.tutorialDrillIndex, TUTORIAL_DRILLS.length - 1)],
            actionTriggered: this.tutorialActionTriggered,
            triggerBanner: this.tutorialCompleted ? 'PROVING GROUND COMPLETE' : this.bannerText,
          }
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
      replayMissiles: this.replayMissiles,
      replayActiveMissileId:
        this.replayCamera === 'missile'
          ? (this.replayMissileEventId ?? this.rockets[0]?.eventId ?? null)
          : null,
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
            combatProps: this.textures.combatProps,
            carbonMap: this.textures.carbonMap,
            tireTreadMap: this.textures.tireTreadMap,
            suitFabricMap: this.textures.suitFabricMap,
            brushedMetalMap: this.textures.brushedMetalMap,
            metalNormal: this.textures.metalNormal,
            metalRough: this.textures.metalRough,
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

  /**
   * Renders authentic transparent 3D WebGL PNG icons for all 8 weapons and 8 special abilities.
   */
  public captureWeaponAndAbilityThumbnails(): {
    weapons: Record<string, string>;
    abilities: Record<string, string>;
  } {
    if (this.destroyed) return { weapons: {}, abilities: {} };
    if (this.weaponThumbCache.size >= 8 && this.abilityThumbCache.size >= 8) {
      return {
        weapons: Object.fromEntries(this.weaponThumbCache),
        abilities: Object.fromEntries(this.abilityThumbCache),
      };
    }
    const result = renderWeaponAndAbilityThumbnails(
      this.renderer,
      this.scene.environment,
      this.textures,
    );
    Object.entries(result.weapons).forEach(([k, v]) => this.weaponThumbCache.set(k, v));
    Object.entries(result.abilities).forEach(([k, v]) => this.abilityThumbCache.set(k, v));
    return result;
  }

  /**
   * Progressively captures real 3D WebGL screenshots of every available map without stalling boot.
   */
  public captureMapThumbnailsAsync(
    onCaptured: (mapId: MapId, url: string) => void,
  ): () => void {
    let cancelled = false;
    let timerId = 0;

    for (const [id, url] of this.mapThumbCache.entries()) {
      onCaptured(id, url);
    }

    const queue = availableMaps(this.edition)
      .map((m) => m.id)
      .filter((id) => !this.mapThumbCache.has(id));

    // Put active world first so it captures instantaneously with zero extra build
    queue.sort((a, b) => (a === this.currentMapId ? -1 : b === this.currentMapId ? 1 : 0));

    const step = async () => {
      if (cancelled || this.destroyed || queue.length === 0) return;
      if (['playing', 'countdown', 'intro'].includes(this.mode)) {
        timerId = window.setTimeout(step, 350);
        return;
      }
      await this.textures.treeLibrary.prepare(queue[0]);
      if (cancelled || this.destroyed) return;
      if (['playing', 'countdown', 'intro'].includes(this.mode)) {
        timerId = window.setTimeout(step, 350);
        return;
      }
      const nextId = queue.shift()!;
      const url = captureMapThumbnail(
        this.renderer,
        nextId,
        this.textures,
        this.pmremCache,
        this.edition,
        this.currentMapId,
        this.world,
      );
      if (url && !cancelled && !this.destroyed) {
        this.mapThumbCache.set(nextId, url);
        onCaptured(nextId, url);
      }
      if (queue.length > 0 && !cancelled && !this.destroyed) {
        timerId = window.setTimeout(step, 45);
      }
    };

    timerId = window.setTimeout(step, 20);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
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
    this.rounds.dispose();
    this.tactics.dispose();
    this.textures.dispose();
    this.pmremCache.forEach((tex) => tex.dispose());
    this.pmremCache.clear();
    this.audio.dispose();
    this.motionQuery.removeEventListener('change', this.onMotionChange);
    this.effects?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
