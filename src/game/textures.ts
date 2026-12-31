import * as THREE from 'three';
import { createAbilityTextures } from './abilityEffects';
import { createWeaponTextures } from './weaponTextures';
import { CHARACTERS, type CharacterDef } from './catalog';

export interface ProceduralTexturePack {
  asphaltMap: THREE.Texture;
  asphaltNormal: THREE.Texture;
  asphaltRough: THREE.Texture;
  rockNormal: THREE.Texture;
  rockRough: THREE.Texture;
  snowColor: THREE.Texture;
  snowNormal: THREE.Texture;
  snowRough: THREE.Texture;
  metalNormal: THREE.Texture;
  metalRough: THREE.Texture;
  laneMarkingsMap: THREE.CanvasTexture;
  rockMap: THREE.Texture;
  meadowMap: THREE.Texture;
  grassBump: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  pineFoliageMap: THREE.Texture;
  barkMap: THREE.CanvasTexture;
  needleBranchMap: THREE.CanvasTexture;
  blossomBranchMap: THREE.CanvasTexture;
  carbonMap: THREE.Texture;
  tireTreadMap: THREE.Texture;
  suitFabricMap: THREE.Texture;
  brushedMetalMap: THREE.Texture;
  boostPadMap: THREE.CanvasTexture;
  checkerMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  oilSlickMap: THREE.CanvasTexture;
  iceFrostMap: THREE.Texture;
  explosionBlastMap: THREE.Texture;
  abilityMaps: ReturnType<typeof createAbilityTextures>;
  weaponMaps: ReturnType<typeof createWeaponTextures>;
  smokePuffMap: THREE.CanvasTexture;
  cratePanelMap: THREE.Texture;
  cloudMap: THREE.CanvasTexture;
  cyberFacadeMap: THREE.Texture;
  volcanoBasaltMap: THREE.Texture;
  volcanoLavaMap: THREE.Texture;
  bannerAtlasMap: THREE.CanvasTexture;
  rocketFlameMap: THREE.CanvasTexture;
  rocketSmokeMap: THREE.CanvasTexture;
  sonicWaveMap: THREE.CanvasTexture;
  electricArcMap: THREE.CanvasTexture;
  desertSandMap: THREE.CanvasTexture;
  airDeckMap: THREE.CanvasTexture;
  dispose: () => void;
}

export const BANNER_ATLAS_COLS = 2;
export const BANNER_ATLAS_ROWS = 5;
export const BANNER_SLOT_COUNT = BANNER_ATLAS_COLS * BANNER_ATLAS_ROWS;

const ASPHALT_URL = '/materials/asphalt_04_Diffuse.jpg';
const ROCK_URL = '/materials/rock_face_Diffuse.jpg';
const MEADOW_URL = '/src/assets/images/alpine_meadow_tile_1797717340256.jpg';
const CARBON_URL = '/src/assets/images/carbon_fiber_tile_1797719229607.jpg';
const TIRE_URL = '/src/assets/images/tire_tread_tile_1797719228325.jpg';
const SUIT_URL = '/src/assets/images/racing_suit_tile_1797719228077.jpg';
const METAL_URL = '/materials/metal_plate_Diffuse.jpg';
const EXPLOSION_URL = '/src/assets/images/explosion_blast_sprite_1797935189916.jpg';
const SMOKE_URL = '/src/assets/images/smoke_puff_sprite_1797935192927.jpg';
const OIL_DECAL_URL = '/src/assets/images/oil_slick_decal_1797935191873.jpg';
const ICE_FROST_URL = '/src/assets/images/ice_frost_tile_1797935191401.jpg';
const CRATE_PANEL_URL = '/src/assets/images/crate_hazard_panel_1797935194171.jpg';
const CYBER_FACADE_URL = '/src/assets/images/cyber_facade_tile_1797936835799.jpg';
const VOLCANO_BASALT_URL = '/src/assets/images/volcano_basalt_tile_1797936836371.jpg';
const VOLCANO_LAVA_URL = '/src/assets/images/volcano_lava_tile_1797936835149.jpg';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configure(
  tex: THREE.Texture,
  maxAniso: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Loads a JPG painted on a pure black background into a CanvasTexture and keys out the black outer background
 * into real alpha transparency (ideal for normal-blended volumetric smoke clouds).
 */
function loadLumaAlphaCanvasTexture(
  manager: THREE.LoadingManager,
  url: string,
  size: number,
  drawFallback: (ctx: CanvasRenderingContext2D, sz: number) => void,
  boost = 1.65,
  maxAniso = 4,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  drawFallback(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.needsUpdate = true;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    const id = ctx.getImageData(0, 0, size, size);
    const d = id.data;
    const half = size * 0.5;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const dist = Math.hypot(x - half, y - half) / half;
        const edgeFade = Math.max(0, Math.min(1, (0.98 - dist) / 0.18));
        const a = Math.min(255, Math.max(0, (luma - 10) * boost)) * edgeFade;
        d[idx + 3] = a;
      }
    }
    ctx.putImageData(id, 0, 0);
    tex.needsUpdate = true;
  };
  manager.itemStart(url);
  img.addEventListener('load', () => manager.itemEnd(url), { once: true });
  img.onerror = () => {
    manager.itemError(url);
    manager.itemEnd(url);
  };
  img.src = url;
  return tex;
}

/**
 * Loads an irregular glossy oil slick decal on a black background and flood-fills transparency from the outer
 * border inward so the glossy pitch-black oil pool interior stays solid opaque while the background disappears.
 */
function loadBorderKeyedOilTexture(
  manager: THREE.LoadingManager,
  url: string,
  size: number,
  drawFallback: (ctx: CanvasRenderingContext2D, sz: number) => void,
  maxAniso = 4,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  drawFallback(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.needsUpdate = true;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    const id = ctx.getImageData(0, 0, size, size);
    const d = id.data;
    const total = size * size;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const isDarkBg = (p: number) => {
      const i = p * 4;
      const mx = Math.max(d[i], d[i + 1], d[i + 2]);
      return mx < 22;
    };

    const push = (x: number, y: number) => {
      if (x < 0 || x >= size || y < 0 || y >= size) return;
      const p = y * size + x;
      if (visited[p]) return;
      if (!isDarkBg(p)) return;
      visited[p] = 1;
      queue[tail++] = p;
    };

    for (let x = 0; x < size; x++) {
      push(x, 0);
      push(x, size - 1);
    }
    for (let y = 0; y < size; y++) {
      push(0, y);
      push(size - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      d[p * 4 + 3] = 0;
      const x = p % size;
      const y = (p - x) / size;
      push(x - 1, y);
      push(x + 1, y);
      push(x, y - 1);
      push(x, y + 1);
    }

    // Soften 1-pixel fringe around edge droplets so oil blends naturally onto asphalt
    for (let p = 0; p < total; p++) {
      if (visited[p]) continue;
      const x = p % size;
      const y = (p - x) / size;
      if (x > 0 && x < size - 1 && y > 0 && y < size - 1) {
        const bgNeighbors =
          visited[p - 1] + visited[p + 1] + visited[p - size] + visited[p + size];
        if (bgNeighbors > 0) {
          d[p * 4 + 3] = Math.round(255 * (1 - bgNeighbors * 0.16));
        } else {
          d[p * 4 + 3] = 248;
        }
      }
    }

    ctx.putImageData(id, 0, 0);
    tex.needsUpdate = true;
  };
  manager.itemStart(url);
  img.addEventListener('load', () => manager.itemEnd(url), { once: true });
  img.onerror = () => {
    manager.itemError(url);
    manager.itemEnd(url);
  };
  img.src = url;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer, manager = new THREE.LoadingManager()): ProceduralTexturePack {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const loader = new THREE.TextureLoader(manager);

  // Photorealistic generated seamless PBR albedo tiles
  const asphaltMap = loader.load(ASPHALT_URL);
  configure(asphaltMap, maxAniso, true, 6, 5);

  const rockMap = loader.load(ROCK_URL);
  configure(rockMap, maxAniso, true, 1, 1);

  const meadowMap = loader.load(MEADOW_URL);
  configure(meadowMap, maxAniso, true, 1, 1);

  const asphaltNormal = configure(loader.load('/materials/asphalt_04_nor_gl.jpg'), maxAniso, false, 6, 5);
  const asphaltRough = configure(loader.load('/materials/asphalt_04_Rough.jpg'), maxAniso, false, 6, 5);
  const rockNormal = configure(loader.load('/materials/rock_face_nor_gl.jpg'), maxAniso, false, 1, 1);
  const rockRough = configure(loader.load('/materials/rock_face_Rough.jpg'), maxAniso, false, 1, 1);
  const snowColor = configure(loader.load('/materials/snow_field_aerial_Diffuse.jpg'), maxAniso, true);
  const snowNormal = configure(loader.load('/materials/snow_field_aerial_nor_gl.jpg'), maxAniso, false, 1, 1);
  const snowRough = configure(loader.load('/materials/snow_field_aerial_Rough.jpg'), maxAniso, false, 1, 1);
  const metalNormal = configure(loader.load('/materials/metal_plate_nor_gl.jpg'), maxAniso, false, 2, 2);
  const metalRough = configure(loader.load('/materials/metal_plate_Rough.jpg'), maxAniso, false, 2, 2);


  // 2. Transparent Road Lane Markings Overlay
  const [lmc, lmctx] = makeCanvas(512, 512);
  lmctx.clearRect(0, 0, 512, 512);
  lmctx.fillStyle = 'rgba(242, 245, 248, 0.9)';
  lmctx.fillRect(20, 0, 14, 512);
  lmctx.fillRect(478, 0, 14, 512);
  lmctx.fillStyle = 'rgba(245, 184, 38, 0.92)';
  for (let y = 26; y < 512; y += 128) {
    lmctx.fillRect(249, y, 14, 72);
  }
  const laneMarkingsMap = configure(new THREE.CanvasTexture(lmc), maxAniso, true, 1, 1) as THREE.CanvasTexture;

  // 3. Red/White Apex Rumble Curb
  const [cc, cctx] = makeCanvas(128, 256);
  cctx.fillStyle = '#b91c1c';
  cctx.fillRect(0, 0, 128, 128);
  cctx.fillStyle = '#e5e7eb';
  cctx.fillRect(0, 128, 128, 128);
  const randC = mulberry32(202);
  for (let i = 0; i < 1200; i++) {
    cctx.fillStyle = `rgba(18,22,28,${0.06 + randC() * 0.14})`;
    cctx.fillRect(randC() * 128, randC() * 256, 3, 2);
  }
  const curbMap = configure(new THREE.CanvasTexture(cc), maxAniso, true, 1, 1) as THREE.CanvasTexture;

  // 4. Weathered Timber Bridge Planks
  const [wc, wctx] = makeCanvas(512, 512);
  const [wbc, wbctx] = makeCanvas(512, 512);
  const randW = mulberry32(303);
  wctx.fillStyle = '#5c4028';
  wctx.fillRect(0, 0, 512, 512);
  wbctx.fillStyle = '#808080';
  wbctx.fillRect(0, 0, 512, 512);
  const plankH = 32;
  for (let row = 0; row < 16; row++) {
    const y = row * plankH;
    const tone = Math.floor((randW() - 0.5) * 26);
    wctx.fillStyle = `rgb(${96 + tone},${68 + Math.floor(tone * 0.8)},${45 + Math.floor(tone * 0.6)})`;
    wctx.fillRect(0, y + 1, 512, plankH - 2);
    for (let g = 0; g < 22; g++) {
      wctx.fillStyle = `rgba(38,24,12,${0.12 + randW() * 0.18})`;
      wctx.fillRect(0, y + randW() * plankH, 512, 1 + randW() * 1.4);
    }
    wctx.fillStyle = '#24180e';
    wctx.fillRect(0, y, 512, 2);
    wbctx.fillStyle = '#141414';
    wbctx.fillRect(0, y, 512, 3);
  }
  const woodMap = configure(new THREE.CanvasTexture(wc), maxAniso, true, 1, 1) as THREE.CanvasTexture;
  const woodBump = configure(new THREE.CanvasTexture(wbc), maxAniso, false, 1, 1) as THREE.CanvasTexture;

  // 5. Realistic Alpine Pine Foliage Texture
  const [pfc, pfctx] = makeCanvas(256, 256);
  const randP = mulberry32(555);
  pfctx.fillStyle = '#182e1e';
  pfctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = randP() * 256;
    const y = randP() * 256;
    const len = 4 + randP() * 10;
    const ang = -Math.PI * 0.5 + (randP() - 0.5) * 1.4;
    const l = 18 + Math.floor(randP() * 34);
    pfctx.strokeStyle = `rgb(${Math.floor(l * 0.62)},${l + 14},${Math.floor(l * 0.55)})`;
    pfctx.lineWidth = 1.6;
    pfctx.beginPath();
    pfctx.moveTo(x, y);
    pfctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    pfctx.stroke();
  }
  const pineFoliageMap = configure(new THREE.CanvasTexture(pfc), maxAniso, true, 2, 2) as THREE.CanvasTexture;

  // 5b. Furrowed Organic Bark Texture (for tree trunks across biomes)
  const [bkc, bkctx] = makeCanvas(256, 256);
  const randBk = mulberry32(612);
  bkctx.fillStyle = '#3b291c';
  bkctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 680; i++) {
    const x = randBk() * 256;
    const y = randBk() * 256;
    const w = 1.5 + randBk() * 4.5;
    const h = 18 + randBk() * 54;
    const l = Math.floor((randBk() - 0.5) * 32);
    bkctx.fillStyle = `rgb(${56 + l},${40 + Math.floor(l * 0.7)},${28 + Math.floor(l * 0.5)})`;
    bkctx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 240; i++) {
    bkctx.fillStyle = `rgba(18, 11, 6, ${0.22 + randBk() * 0.35})`;
    bkctx.fillRect(randBk() * 256, randBk() * 256, 2, 20 + randBk() * 40);
  }
  const barkMap = configure(new THREE.CanvasTexture(bkc), maxAniso, true, 2, 3) as THREE.CanvasTexture;

  // 5c. Crisp Alpha-Cutout Conifer Bough Card (multi-layered pine/hemlock needles)
  const [nbc, nbctx] = makeCanvas(256, 256);
  const randNb = mulberry32(719);
  nbctx.clearRect(0, 0, 256, 256);
  // Central woody stem branching outward
  nbctx.strokeStyle = '#3a2718';
  nbctx.lineWidth = 6;
  nbctx.lineCap = 'round';
  nbctx.beginPath();
  nbctx.moveTo(128, 250);
  nbctx.quadraticCurveTo(126, 130, 128, 18);
  nbctx.stroke();
  for (let side of [-1, 1]) {
    for (let y = 218; y >= 50; y -= 28) {
      const span = 34 + (y / 256) * 62;
      nbctx.lineWidth = 3.5;
      nbctx.beginPath();
      nbctx.moveTo(128, y);
      nbctx.quadraticCurveTo(128 + side * span * 0.55, y - 14, 128 + side * span, y - 36);
      nbctx.stroke();
      // Crisp pine needles fanning out around twigs
      for (let k = 0; k < 56; k++) {
        const t = k / 55;
        const bx = 128 + side * span * t;
        const by = y - 32 * t;
        const len = 14 + randNb() * 14;
        const ang = -Math.PI * 0.5 + side * (0.45 + randNb() * 0.75) + (randNb() - 0.5) * 0.4;
        const shade = Math.floor(randNb() * 34);
        nbctx.strokeStyle = `rgb(${24 + Math.floor(shade * 0.55)},${66 + shade},${28 + Math.floor(shade * 0.5)})`;
        nbctx.lineWidth = 2.0;
        nbctx.beginPath();
        nbctx.moveTo(bx, by);
        nbctx.lineTo(bx + Math.cos(ang) * len, by + Math.sin(ang) * len);
        nbctx.stroke();
      }
      nbctx.strokeStyle = '#3a2718';
    }
  }
  const needleBranchMap = new THREE.CanvasTexture(nbc);
  needleBranchMap.colorSpace = THREE.SRGBColorSpace;
  needleBranchMap.anisotropy = Math.min(16, maxAniso);

  // 5d. Cyber Sakura / Illuminated Leaf Cluster Card (for Neo District trees)
  const [bbc, bbctx] = makeCanvas(256, 256);
  const randBb = mulberry32(821);
  bbctx.clearRect(0, 0, 256, 256);
  bbctx.strokeStyle = '#1e1b2e';
  bbctx.lineWidth = 5;
  bbctx.beginPath();
  bbctx.moveTo(128, 248);
  bbctx.quadraticCurveTo(118, 150, 134, 24);
  bbctx.stroke();
  for (let i = 0; i < 360; i++) {
    const cx = 128 + (randBb() - 0.5) * 185;
    const cy = 28 + randBb() * 185;
    if (Math.hypot((cx - 128) * 0.9, cy - 118) > 96) continue;
    const r = 4.5 + randBb() * 7;
    bbctx.fillStyle =
      randBb() > 0.24
        ? `rgba(244, ${90 + Math.floor(randBb() * 70)}, ${182 + Math.floor(randBb() * 55)}, 0.96)`
        : `rgba(56, 218, 248, 0.95)`;
    bbctx.beginPath();
    bbctx.ellipse(cx, cy, r * 1.25, r * 0.72, randBb() * Math.PI, 0, Math.PI * 2);
    bbctx.fill();
  }
  const blossomBranchMap = new THREE.CanvasTexture(bbc);
  blossomBranchMap.colorSpace = THREE.SRGBColorSpace;
  blossomBranchMap.anisotropy = Math.min(16, maxAniso);

  // 6. Meadow Bump Map
  const [gbc, gbctx] = makeCanvas(256, 256);
  const randG = mulberry32(404);
  gbctx.fillStyle = '#808080';
  gbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const bv = 64 + Math.floor(randG() * 124);
    gbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    gbctx.fillRect(randG() * 256, randG() * 256, 2, 2);
  }
  const grassBump = configure(new THREE.CanvasTexture(gbc), maxAniso, false, 1, 1) as THREE.CanvasTexture;

  // 7. Photorealistic Kart Surface PBR Tiles
  const carbonMap = loader.load(CARBON_URL);
  configure(carbonMap, maxAniso, true, 3, 3);

  const tireTreadMap = loader.load(TIRE_URL);
  configure(tireTreadMap, maxAniso, true, 2, 1);

  const suitFabricMap = loader.load(SUIT_URL);
  configure(suitFabricMap, maxAniso, true, 2, 2);

  const brushedMetalMap = loader.load(METAL_URL);
  configure(brushedMetalMap, maxAniso, true, 2, 2);

  // 8. High-Contrast Boost Pad Chevrons
  const [bpc, bpctx] = makeCanvas(256, 512);
  bpctx.fillStyle = '#08121d';
  bpctx.fillRect(0, 0, 256, 512);
  bpctx.fillStyle = '#f59e0b';
  bpctx.fillRect(8, 0, 14, 512);
  bpctx.fillRect(234, 0, 14, 512);
  for (let y = 30; y < 512; y += 110) {
    bpctx.beginPath();
    bpctx.moveTo(32, y + 84);
    bpctx.lineTo(128, y + 8);
    bpctx.lineTo(224, y + 84);
    bpctx.lineTo(224, y + 44);
    bpctx.lineTo(128, y - 26);
    bpctx.lineTo(32, y + 44);
    bpctx.closePath();
    const grad = bpctx.createLinearGradient(0, y - 20, 0, y + 90);
    grad.addColorStop(0, '#fef9c3');
    grad.addColorStop(0.45, '#f59e0b');
    grad.addColorStop(1, '#0ea5e9');
    bpctx.fillStyle = grad;
    bpctx.fill();
  }
  const boostPadMap = configure(new THREE.CanvasTexture(bpc), maxAniso, true, 1, 1) as THREE.CanvasTexture;

  // 9. Checkered Finish Banner
  const [chc, chctx] = makeCanvas(512, 128);
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      chctx.fillStyle = (x / sq + y / sq) % 2 === 0 ? '#111827' : '#f8fafc';
      chctx.fillRect(x, y, sq, sq);
    }
  }
  chctx.fillStyle = '#dc2626';
  chctx.fillRect(0, 0, 512, 10);
  chctx.fillRect(0, 118, 512, 10);
  const checkerMap = new THREE.CanvasTexture(chc);
  checkerMap.colorSpace = THREE.SRGBColorSpace;
  checkerMap.anisotropy = Math.min(8, maxAniso);

  // 10. Soft Radial Contact Shadow Disc
  const [sc, sctx] = makeCanvas(128, 128);
  const sgrad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sgrad.addColorStop(0, 'rgba(4, 7, 12, 0.78)');
  sgrad.addColorStop(0.55, 'rgba(4, 7, 12, 0.45)');
  sgrad.addColorStop(1, 'rgba(4, 7, 12, 0.0)');
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(sc);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  // 11. Realistic Iridescent Oil Slick Decal (border flood-filled alpha cutout!)
  const oilSlickMap = loadBorderKeyedOilTexture(
    manager, OIL_DECAL_URL,
    256,
    (ctx, sz) => {
      ctx.clearRect(0, 0, sz, sz);
      const ograd = ctx.createRadialGradient(sz / 2, sz / 2, 18, sz / 2, sz / 2, sz * 0.46);
      ograd.addColorStop(0, 'rgba(10, 6, 18, 0.98)');
      ograd.addColorStop(0.45, 'rgba(68, 28, 104, 0.92)');
      ograd.addColorStop(0.68, 'rgba(16, 108, 120, 0.78)');
      ograd.addColorStop(0.84, 'rgba(136, 48, 124, 0.45)');
      ograd.addColorStop(1, 'rgba(12, 8, 20, 0.0)');
      ctx.fillStyle = ograd;
      ctx.beginPath();
      ctx.arc(sz / 2, sz / 2, sz * 0.46, 0, Math.PI * 2);
      ctx.fill();
    },
    maxAniso,
  );

  // 12. Cracked Glacial Ice Frost Tile
  const iceFrostMap = loader.load(ICE_FROST_URL);
  iceFrostMap.colorSpace = THREE.SRGBColorSpace;
  iceFrostMap.anisotropy = Math.min(8, maxAniso);
  iceFrostMap.wrapS = THREE.ClampToEdgeWrapping;
  iceFrostMap.wrapT = THREE.ClampToEdgeWrapping;

  // 13. Realistic Fiery Explosion Blast Sprite (additive blending)
  const explosionBlastMap = loader.load(EXPLOSION_URL);
  explosionBlastMap.colorSpace = THREE.SRGBColorSpace;
  explosionBlastMap.anisotropy = Math.min(8, maxAniso);
  explosionBlastMap.wrapS = THREE.ClampToEdgeWrapping;
  explosionBlastMap.wrapT = THREE.ClampToEdgeWrapping;

  // 14. Volumetric Billowing Smoke Puff Sprite (luminance-alpha cutout for NormalBlending!)
  const smokePuffMap = loadLumaAlphaCanvasTexture(
    manager, SMOKE_URL,
    256,
    (ctx, sz) => {
      ctx.clearRect(0, 0, sz, sz);
      const sg = ctx.createRadialGradient(sz / 2, sz / 2, sz * 0.08, sz / 2, sz / 2, sz * 0.46);
      sg.addColorStop(0, 'rgba(215, 220, 228, 0.9)');
      sg.addColorStop(0.6, 'rgba(130, 140, 152, 0.45)');
      sg.addColorStop(1, 'rgba(90, 100, 112, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sz / 2, sz / 2, sz * 0.46, 0, Math.PI * 2);
      ctx.fill();
    },
    1.55,
    maxAniso,
  );


  // 16. Tactical Weapon Crate Armored Panel
  const cratePanelMap = loader.load(CRATE_PANEL_URL);
  cratePanelMap.colorSpace = THREE.SRGBColorSpace;
  cratePanelMap.anisotropy = Math.min(8, maxAniso);
  cratePanelMap.wrapS = THREE.ClampToEdgeWrapping;
  cratePanelMap.wrapT = THREE.ClampToEdgeWrapping;

  // 17. Soft Sunlit Alpine Cloud Puff
  const [clc, clctx] = makeCanvas(256, 128);
  clctx.clearRect(0, 0, 256, 128);
  const drawPuff = (x: number, y: number, r: number, a: number) => {
    const cg = clctx.createRadialGradient(x, y - r * 0.18, r * 0.1, x, y, r);
    cg.addColorStop(0, `rgba(255, 252, 245, ${a})`);
    cg.addColorStop(0.55, `rgba(238, 234, 228, ${a * 0.6})`);
    cg.addColorStop(1, 'rgba(220, 224, 232, 0)');
    clctx.fillStyle = cg;
    clctx.beginPath();
    clctx.arc(x, y, r, 0, Math.PI * 2);
    clctx.fill();
  };
  drawPuff(88, 72, 48, 0.78);
  drawPuff(132, 54, 58, 0.85);
  drawPuff(174, 72, 46, 0.72);
  drawPuff(126, 80, 42, 0.6);
  const cloudMap = new THREE.CanvasTexture(clc);
  cloudMap.colorSpace = THREE.SRGBColorSpace;

  // 18. New Biome Seamless PBR Tiles (Cyberpunk City, Volcano Basalt & Molten Lava)
  const cyberFacadeMap = loader.load(CYBER_FACADE_URL);
  configure(cyberFacadeMap, maxAniso, true, 1, 2);

  const volcanoBasaltMap = loader.load(VOLCANO_BASALT_URL);
  configure(volcanoBasaltMap, maxAniso, true, 1, 1);

  const volcanoLavaMap = loader.load(VOLCANO_LAVA_URL);
  configure(volcanoLavaMap, maxAniso, true, 6, 12);

  const bannerAtlasMap = createBannerAtlasTexture(maxAniso);
  const rocketFlameMap = createRocketFlameTexture(maxAniso);
  const rocketSmokeMap = createVolumetricSmokeTexture(maxAniso);
  const sonicWaveMap = createSonicWaveTexture(maxAniso);
  const electricArcMap = createElectricArcTexture(maxAniso);
  const desertSandMap = createDesertSandTexture(maxAniso);
  const airDeckMap = createAirDeckTexture(maxAniso);

  const weaponMaps = createWeaponTextures();
  const abilityMaps = createAbilityTextures();
  const all = [
    ...Object.values(weaponMaps),
    ...Object.values(abilityMaps),
    asphaltMap,
    asphaltNormal,
    asphaltRough,
    rockNormal,
    rockRough,
    snowColor,
    snowNormal,
    snowRough,
    metalNormal,
    metalRough,
    laneMarkingsMap,
    rockMap,
    meadowMap,
    grassBump,
    curbMap,
    woodMap,
    woodBump,
    pineFoliageMap,
    barkMap,
    needleBranchMap,
    blossomBranchMap,
    carbonMap,
    tireTreadMap,
    suitFabricMap,
    brushedMetalMap,
    boostPadMap,
    checkerMap,
    contactShadowMap,
    oilSlickMap,
    iceFrostMap,
    explosionBlastMap,
    smokePuffMap,
    cratePanelMap,
    cloudMap,
    cyberFacadeMap,
    volcanoBasaltMap,
    volcanoLavaMap,
    bannerAtlasMap,
    rocketFlameMap,
    rocketSmokeMap,
    sonicWaveMap,
    electricArcMap,
    desertSandMap,
    airDeckMap,
  ];

  return {
    abilityMaps,
    weaponMaps,
    asphaltMap,
    asphaltNormal,
    asphaltRough,
    rockNormal,
    rockRough,
    snowColor,
    snowNormal,
    snowRough,
    metalNormal,
    metalRough,
    laneMarkingsMap,
    rockMap,
    meadowMap,
    grassBump,
    curbMap,
    woodMap,
    woodBump,
    pineFoliageMap,
    barkMap,
    needleBranchMap,
    blossomBranchMap,
    carbonMap,
    tireTreadMap,
    suitFabricMap,
    brushedMetalMap,
    boostPadMap,
    checkerMap,
    contactShadowMap,
    oilSlickMap,
    iceFrostMap,
    explosionBlastMap,
    smokePuffMap,
    cratePanelMap,
    cloudMap,
    cyberFacadeMap,
    volcanoBasaltMap,
    volcanoLavaMap,
    bannerAtlasMap,
    rocketFlameMap,
    rocketSmokeMap,
    sonicWaveMap,
    electricArcMap,
    desertSandMap,
    airDeckMap,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}

function drawApexLogoMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 96, h / 80);

  ctx.fillStyle = '#20292d';
  ctx.beginPath();
  ctx.roundRect(0, 0, 96, 80, 16);
  ctx.fill();

  ctx.fillStyle = '#c6e3cf';
  ctx.beginPath();
  ctx.moveTo(8, 61);
  ctx.lineTo(39, 14);
  ctx.lineTo(56, 14);
  ctx.lineTo(25, 61);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f3c4b1';
  ctx.beginPath();
  ctx.moveTo(36, 61);
  ctx.lineTo(55, 32);
  ctx.lineTo(73, 32);
  ctx.quadraticCurveTo(85, 32, 81, 42);
  ctx.quadraticCurveTo(79, 48, 69, 52);
  ctx.lineTo(80, 61);
  ctx.lineTo(60, 61);
  ctx.lineTo(49, 50);
  ctx.lineTo(57, 40);
  ctx.lineTo(56, 40);
  ctx.lineTo(43, 61);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#bac9e8';
  ctx.beginPath();
  ctx.moveTo(12, 66);
  ctx.lineTo(73, 66);
  ctx.lineTo(68, 70);
  ctx.lineTo(9, 70);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCheckeredBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cellSize: number,
): void {
  const cols = Math.ceil(w / cellSize);
  const rows = Math.max(1, Math.round(h / cellSize));
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x + c * cw, y + r * ch, cw + 0.5, ch + 0.5);
    }
  }
}

function drawDriverPortrait(
  ctx: CanvasRenderingContext2D,
  ch: CharacterDef,
  x: number,
  y: number,
  size: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 12);
  ctx.fillStyle = '#1e293b';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = ch.accentColor;
  ctx.stroke();
  ctx.clip();

  const grd = ctx.createRadialGradient(
    x + size * 0.5,
    y + size * 0.45,
    4,
    x + size * 0.5,
    y + size * 0.5,
    size * 0.65,
  );
  grd.addColorStop(0, ch.accentColor);
  grd.addColorStop(1, '#0f172a');
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = grd;
  ctx.fillRect(x, y, size, size);
  ctx.globalAlpha = 1;

  ctx.fillStyle = ch.suitColor;
  ctx.beginPath();
  ctx.ellipse(x + size * 0.5, y + size * 0.96, size * 0.42, size * 0.28, 0, Math.PI, 0);
  ctx.fill();

  ctx.fillStyle = ch.accentColor;
  ctx.fillRect(x + size * 0.34, y + size * 0.69, size * 0.32, size * 0.08);

  ctx.fillStyle = ch.helmetColor;
  ctx.beginPath();
  ctx.arc(x + size * 0.5, y + size * 0.44, size * 0.27, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = ch.accentColor;
  ctx.fillRect(x + size * 0.46, y + size * 0.17, size * 0.08, size * 0.18);

  ctx.fillStyle = ch.skinTone;
  ctx.beginPath();
  ctx.roundRect(x + size * 0.31, y + size * 0.39, size * 0.38, size * 0.22, 6);
  ctx.fill();

  ctx.fillStyle = ch.visorColor;
  ctx.beginPath();
  ctx.roundRect(x + size * 0.28, y + size * 0.36, size * 0.44, size * 0.11, 4);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(x + size * 0.42, y + size * 0.51, size * 0.028, 0, Math.PI * 2);
  ctx.arc(x + size * 0.58, y + size * 0.51, size * 0.028, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDriverBannerSlot(
  ctx: CanvasRenderingContext2D,
  ch: CharacterDef,
  slotIndex: number,
  kartImg?: HTMLImageElement,
): void {
  const col = slotIndex % BANNER_ATLAS_COLS;
  const row = Math.floor(slotIndex / BANNER_ATLAS_COLS);
  const w = 512;
  const h = 204;
  const sx = col * w;
  const sy = row * h;

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, w, h);
  ctx.clip();

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(sx, sy, w, h);

  ctx.fillStyle = ch.suitColor;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.moveTo(sx + 185, sy);
  ctx.lineTo(sx + 250, sy);
  ctx.lineTo(sx + 210, sy + h);
  ctx.lineTo(sx + 145, sy + h);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = ch.accentColor;
  ctx.fillRect(sx, sy, w, 6);
  drawCheckeredBar(ctx, sx, sy + h - 12, w, 12, 12);

  const kX = sx + 14;
  const kY = sy + 16;
  const kW = 198;
  const kH = 128;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(kX, kY, kW, kH, 12);
  ctx.fillStyle = '#182232';
  ctx.fill();
  ctx.clip();
  if (kartImg && kartImg.complete && kartImg.naturalWidth > 0) {
    ctx.drawImage(kartImg, kX, kY, kW, kH);
  } else {
    ctx.fillStyle = ch.suitColor;
    ctx.beginPath();
    ctx.roundRect(kX + 34, kY + 56, 130, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#0b1117';
    ctx.beginPath();
    ctx.arc(kX + 58, kY + 90, 17, 0, Math.PI * 2);
    ctx.arc(kX + 142, kY + 90, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ch.helmetColor;
    ctx.beginPath();
    ctx.arc(kX + 94, kY + 48, 14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = ch.accentColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(kX, kY, kW, kH, 12);
  ctx.stroke();

  drawDriverPortrait(ctx, ch, sx + 224, sy + 22, 86);
  drawApexLogoMark(ctx, sx + w - 58, sy + 16, 42, 35);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 13px "Chakra Petch", sans-serif';
  ctx.fillText(ch.callsign.toUpperCase(), sx + 322, sy + 40);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 800 26px "Chakra Petch", sans-serif';
  ctx.fillText(ch.name.toUpperCase(), sx + 224, sy + 136);

  ctx.fillStyle = ch.accentColor;
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(ch.abilityName.toUpperCase(), sx + 224, sy + 160);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 11px "Chakra Petch", sans-serif';
  ctx.fillText('APEX RIDGE GARAGE SPEC', sx + 16, sy + 164);

  ctx.restore();
}

function drawLogoBannerSlot(ctx: CanvasRenderingContext2D, variant: 0 | 1): void {
  const w = 512;
  const h = 204;
  const sx = variant * w;
  const sy = 0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, w, h);
  ctx.clip();

  const isLight = variant === 1;
  ctx.fillStyle = isLight ? '#ffffff' : '#0f172a';
  ctx.fillRect(sx, sy, w, h);

  ctx.fillStyle = isLight ? '#db2777' : '#ec4899';
  ctx.beginPath();
  ctx.moveTo(sx + 340, sy);
  ctx.lineTo(sx + 440, sy);
  ctx.lineTo(sx + 390, sy + h);
  ctx.lineTo(sx + 290, sy + h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = isLight ? '#fce7f3' : '#1e293b';
  ctx.beginPath();
  ctx.moveTo(sx + 440, sy);
  ctx.lineTo(sx + w, sy);
  ctx.lineTo(sx + w, sy + h);
  ctx.lineTo(sx + 390, sy + h);
  ctx.closePath();
  ctx.fill();

  drawCheckeredBar(ctx, sx, sy, w, 12, 12);
  drawCheckeredBar(ctx, sx, sy + h - 12, w, 12, 12);

  drawApexLogoMark(ctx, sx + 26, sy + 40, 120, 100);

  ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
  ctx.font = 'italic 800 48px "Chakra Petch", sans-serif';
  ctx.fillText('APEX RIDGE', sx + 162, sy + 104);

  ctx.fillStyle = isLight ? '#be185d' : '#f9a8d4';
  ctx.font = '700 17px "Chakra Petch", sans-serif';
  ctx.fillText('TANDEM DEATH RACE · GRAND PRIX', sx + 164, sy + 136);

  ctx.restore();
}

function createBannerAtlasTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 1024);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 1024, 1024);

  drawLogoBannerSlot(ctx, 0);
  drawLogoBannerSlot(ctx, 1);
  CHARACTERS.slice(0, 8).forEach((ch, idx) => {
    drawDriverBannerSlot(ctx, ch, idx + 2);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Redraws the 8 driver banner slots on `bannerAtlasMap` once Garage 3D kart thumbnails finish rendering. */
export async function upgradeBannerAtlasWithThumbnails(
  tex: THREE.CanvasTexture,
  thumbnails: Record<string, string>,
): Promise<void> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return;
  const canvas = tex.image as HTMLCanvasElement | undefined;
  const ctx = canvas?.getContext?.('2d');
  if (!canvas || !ctx) return;

  await Promise.all(CHARACTERS.slice(0, 8).map(async (ch, idx) => {
    const url = thumbnails[ch.id];
    if (!url) return;
    const img = new Image();
    img.src = url;
    await img.decode();
    drawDriverBannerSlot(ctx, ch, idx + 2, img);
    tex.needsUpdate = true;
  }));
}

function hash2d(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2d(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2d(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2d(x * freq, y * freq);
    freq *= 2.08;
    amp *= 0.5;
  }
  return sum;
}

/** Procedural supersonic Mach-diamond rocket firetail texture for additive exhaust plumes. */
function createRocketFlameTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const d = img.data;

  for (let y = 0; y < h; y++) {
    // t=0 at nozzle exit (top of canvas), t=1 at plume tip (bottom)
    const t = y / (h - 1);
    const envelope = Math.pow(Math.max(0, 1 - t), 0.72) * Math.min(1, t / 0.045 + 0.25);
    const mach = Math.pow(Math.max(0, Math.cos(t * Math.PI * 6.5)), 4) * Math.max(0, 1 - t * 1.15);

    for (let x = 0; x < w; x++) {
      const nx = (x / (w - 1)) * 2 - 1;
      const turb = fbm2d(nx * 3.4 + 4.1, t * 7.8, 4);
      const halfWidth = 0.62 * envelope * (0.72 + turb * 0.56);
      const radial = Math.max(0, 1 - Math.abs(nx) / Math.max(0.04, halfWidth));
      const coreMask = Math.pow(radial, 1.45) * (0.78 + turb * 0.35);
      const intensity = Math.min(1, coreMask * envelope + mach * radial * 0.55);

      const heat = Math.min(1, Math.max(0, intensity * 0.85 + mach * 0.45 + (1 - t) * 0.25 - Math.abs(nx) * 0.35));
      // White-blue core -> bright yellow -> fiery orange-red outer edge
      const r = Math.round(Math.min(255, 255 * Math.pow(heat, 0.38)));
      const g = Math.round(Math.min(255, 255 * Math.pow(heat, 1.15) * 0.94));
      const b = Math.round(Math.min(255, 255 * Math.pow(Math.max(0, heat - 0.35) / 0.65, 1.65)));
      const a = Math.round(Math.min(255, Math.max(0, intensity * 255)));

      const idx = (y * w + x) * 4;
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural multi-lobe turbulent volumetric smoke puff texture with sunlit rim and soot pockets. */
function createVolumetricSmokeTexture(maxAniso: number): THREE.CanvasTexture {
  const sz = 256;
  const [c, ctx] = makeCanvas(sz, sz);
  const img = ctx.createImageData(sz, sz);
  const d = img.data;

  for (let y = 0; y < sz; y++) {
    const ny = (y / (sz - 1)) * 2 - 1;
    for (let x = 0; x < sz; x++) {
      const nx = (x / (sz - 1)) * 2 - 1;
      const dist = Math.hypot(nx, ny);
      const n1 = fbm2d(nx * 2.4 + 3.2, ny * 2.4 + 7.1, 4);
      const n2 = fbm2d(nx * 5.2 - 1.7, ny * 5.2 + 2.9, 3);
      const cloudRadius = 0.72 + (n1 - 0.5) * 0.42 + (n2 - 0.5) * 0.16;
      const density = Math.max(0, Math.min(1, (cloudRadius - dist) / 0.34));
      const softDensity = density * density * (3 - 2 * density);

      // Sunlit upper-left highlight + warm/cool soot core turbulence
      const topLight = Math.max(0, Math.min(1, 0.58 - ny * 0.32 - nx * 0.18 + (n2 - 0.5) * 0.28));
      const baseGray = 148 + topLight * 98 - (1 - n1) * 32;
      const r = Math.round(Math.max(70, Math.min(252, baseGray + 4)));
      const g = Math.round(Math.max(70, Math.min(250, baseGray + 1)));
      const b = Math.round(Math.max(74, Math.min(255, baseGray + 6)));
      const a = Math.round(Math.min(242, softDensity * (0.76 + n2 * 0.26) * 255));

      const idx = (y * sz + x) * 4;
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural concentric acoustic compression wave texture exclusively for Sonic Horn VFX. */
function createSonicWaveTexture(maxAniso: number): THREE.CanvasTexture {
  const sz = 256;
  const [c, ctx] = makeCanvas(sz, sz);
  ctx.clearRect(0, 0, sz, sz);
  const cx = sz / 2;
  const cy = sz / 2;

  const rings = [
    { r: 42, w: 7, a: 0.75, color: '236, 252, 203' },
    { r: 72, w: 10, a: 0.92, color: '163, 230, 53' },
    { r: 102, w: 8, a: 0.85, color: '217, 249, 157' },
    { r: 118, w: 4, a: 0.45, color: '132, 204, 22' },
  ];
  for (const ring of rings) {
    const grad = ctx.createRadialGradient(cx, cy, Math.max(1, ring.r - ring.w), cx, cy, ring.r + ring.w);
    grad.addColorStop(0, `rgba(${ring.color}, 0)`);
    grad.addColorStop(0.5, `rgba(${ring.color}, ${ring.a})`);
    grad.addColorStop(1, `rgba(${ring.color}, 0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = ring.w * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural forked high-voltage plasma lightning arc texture exclusively for Electrical weapons. */
function createElectricArcTexture(maxAniso: number): THREE.CanvasTexture {
  const sz = 256;
  const [c, ctx] = makeCanvas(sz, sz);
  ctx.fillStyle = 'rgba(0,0,0,0)';
  ctx.clearRect(0, 0, sz, sz);

  let s = 91823;
  const rng = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };

  const drawBolt = (x0: number, y0: number, angle: number, len: number, width: number, depth: number) => {
    const steps = 7;
    let x = x0;
    let y = y0;
    const pts: Array<[number, number]> = [[x, y]];
    for (let i = 1; i <= steps; i++) {
      const stepLen = len / steps;
      const jitter = (rng() - 0.5) * stepLen * 1.15;
      x += Math.cos(angle) * stepLen - Math.sin(angle) * jitter;
      y += Math.sin(angle) * stepLen + Math.cos(angle) * jitter;
      pts.push([x, y]);
      if (depth > 0 && (i === 3 || i === 5)) {
        drawBolt(x, y, angle + (rng() > 0.5 ? 0.65 : -0.65), len * 0.45, width * 0.55, depth - 1);
      }
    }
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = width * 3.4;
    ctx.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.98)';
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  };

  for (let b = 0; b < 8; b++) {
    const ang = (b / 8) * Math.PI * 2 + (rng() - 0.5) * 0.25;
    drawBolt(sz / 2, sz / 2, ang, 108, 2.2, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Seamless wind-rippled desert sand & warm sandstone texture for Redrock Dunes. */
function createDesertSandTexture(maxAniso: number): THREE.CanvasTexture {
  const sz = 512;
  const [c, ctx] = makeCanvas(sz, sz);
  const img = ctx.createImageData(sz, sz);
  const d = img.data;
  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      const u = x / sz;
      const v = y / sz;
      const ripple = Math.sin((u * 14 + Math.sin(v * Math.PI * 4) * 0.35) * Math.PI * 2) * 0.5 + 0.5;
      const grain = fbm2d(u * 24, v * 24, 3);
      const tone = 0.78 + ripple * 0.14 + (grain - 0.5) * 0.12;
      const idx = (y * sz + x) * 4;
      d[idx] = Math.min(255, Math.round(234 * tone));
      d[idx + 1] = Math.min(255, Math.round(182 * tone));
      d[idx + 2] = Math.min(255, Math.round(112 * tone));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Crisp brushed titanium aero-composite deck texture for Stratosphere Skyway. */
function createAirDeckTexture(maxAniso: number): THREE.CanvasTexture {
  const sz = 512;
  const [c, ctx] = makeCanvas(sz, sz);
  const grad = ctx.createLinearGradient(0, 0, sz, 0);
  grad.addColorStop(0, '#cbd5e1');
  grad.addColorStop(0.14, '#e2e8f0');
  grad.addColorStop(0.5, '#f1f5f9');
  grad.addColorStop(0.86, '#e2e8f0');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, sz, sz);

  // Aero grip micro-ribs & expansion plate seams
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
  ctx.lineWidth = 2;
  for (let y = 0; y < sz; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(sz, y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
  ctx.fillRect(14, 0, 10, sz);
  ctx.fillRect(sz - 24, 0, 10, sz);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.needsUpdate = true;
  return tex;
}
