import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphaltMap: THREE.Texture;
  asphaltBump: THREE.CanvasTexture;
  laneMarkingsMap: THREE.CanvasTexture;
  rockMap: THREE.Texture;
  meadowMap: THREE.Texture;
  grassBump: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  pineFoliageMap: THREE.Texture;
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
  smokePuffMap: THREE.CanvasTexture;
  shockArcMap: THREE.Texture;
  cratePanelMap: THREE.Texture;
  cloudMap: THREE.CanvasTexture;
  cyberFacadeMap: THREE.Texture;
  volcanoBasaltMap: THREE.Texture;
  volcanoLavaMap: THREE.Texture;
  dispose: () => void;
}

const ASPHALT_URL = '/src/assets/images/asphalt_road_tile_1797717338848.jpg';
const ROCK_URL = '/src/assets/images/alpine_rock_tile_1797717337808.jpg';
const MEADOW_URL = '/src/assets/images/alpine_meadow_tile_1797717340256.jpg';
const CARBON_URL = '/src/assets/images/carbon_fiber_tile_1797719229607.jpg';
const TIRE_URL = '/src/assets/images/tire_tread_tile_1797719228325.jpg';
const SUIT_URL = '/src/assets/images/racing_suit_tile_1797719228077.jpg';
const METAL_URL = '/src/assets/images/brushed_metal_tile_1797719229811.jpg';
const EXPLOSION_URL = '/src/assets/images/explosion_blast_sprite_1797935189916.jpg';
const SMOKE_URL = '/src/assets/images/smoke_puff_sprite_1797935192927.jpg';
const OIL_DECAL_URL = '/src/assets/images/oil_slick_decal_1797935191873.jpg';
const ICE_FROST_URL = '/src/assets/images/ice_frost_tile_1797935191401.jpg';
const SHOCK_ARC_URL = '/src/assets/images/shock_arc_sprite_1797935191397.jpg';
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
  tex.anisotropy = Math.min(8, maxAniso);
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
  tex.anisotropy = Math.min(8, maxAniso);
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
  img.src = url;
  return tex;
}

/**
 * Loads an irregular glossy oil slick decal on a black background and flood-fills transparency from the outer
 * border inward so the glossy pitch-black oil pool interior stays solid opaque while the background disappears.
 */
function loadBorderKeyedOilTexture(
  url: string,
  size: number,
  drawFallback: (ctx: CanvasRenderingContext2D, sz: number) => void,
  maxAniso = 4,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  drawFallback(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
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
  img.src = url;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTexturePack {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const loader = new THREE.TextureLoader();

  // Photorealistic generated seamless PBR albedo tiles
  const asphaltMap = loader.load(ASPHALT_URL);
  configure(asphaltMap, maxAniso, true, 1, 1);

  const rockMap = loader.load(ROCK_URL);
  configure(rockMap, maxAniso, true, 1, 1);

  const meadowMap = loader.load(MEADOW_URL);
  configure(meadowMap, maxAniso, true, 1, 1);

  // 1. Crisp Asphalt Bump Map
  const [abc, abctx] = makeCanvas(256, 256);
  const randA = mulberry32(101);
  abctx.fillStyle = '#808080';
  abctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 14000; i++) {
    const bv = 82 + Math.floor(randA() * 94);
    abctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    abctx.fillRect(randA() * 256, randA() * 256, 1.5, 1.5);
  }
  const asphaltBump = configure(new THREE.CanvasTexture(abc), maxAniso, false, 1, 1) as THREE.CanvasTexture;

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
    OIL_DECAL_URL,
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
    SMOKE_URL,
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

  // 15. Electric Crackling Shockwave Arc Ring Sprite (additive blending)
  const shockArcMap = loader.load(SHOCK_ARC_URL);
  shockArcMap.colorSpace = THREE.SRGBColorSpace;
  shockArcMap.anisotropy = Math.min(8, maxAniso);
  shockArcMap.wrapS = THREE.ClampToEdgeWrapping;
  shockArcMap.wrapT = THREE.ClampToEdgeWrapping;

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

  const all = [
    asphaltMap,
    asphaltBump,
    laneMarkingsMap,
    rockMap,
    meadowMap,
    grassBump,
    curbMap,
    woodMap,
    woodBump,
    pineFoliageMap,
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
    shockArcMap,
    cratePanelMap,
    cloudMap,
    cyberFacadeMap,
    volcanoBasaltMap,
    volcanoLavaMap,
  ];

  return {
    asphaltMap,
    asphaltBump,
    laneMarkingsMap,
    rockMap,
    meadowMap,
    grassBump,
    curbMap,
    woodMap,
    woodBump,
    pineFoliageMap,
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
    shockArcMap,
    cratePanelMap,
    cloudMap,
    cyberFacadeMap,
    volcanoBasaltMap,
    volcanoLavaMap,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
