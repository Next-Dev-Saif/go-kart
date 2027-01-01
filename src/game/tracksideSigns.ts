import * as THREE from 'three';
import { CHARACTERS } from './catalog';
import { MAPS, type MapId } from './maps';

export const BANNER_ATLAS_COLS = 2;
export const BANNER_ATLAS_ROWS = 5;
export const BANNER_SLOT_COUNT = BANNER_ATLAS_COLS * BANNER_ATLAS_ROWS;
export const ARCH_ROWS = 6;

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

const WIDTH = 768;
const HEIGHT = 288;
const INK = '#101a29';
const PAPER = '#f4f7ef';

function lettering(ctx: CanvasRenderingContext2D, text: string, size: number, x: number, y: number,
                   maxWidth: number, color: string) {
  ctx.fillStyle = color;
  ctx.font = 'italic 900 ' + size + 'px "Chakra Petch", "Arial Black", sans-serif';
  ctx.fillText(text.toUpperCase(), x, y, maxWidth);
}

function stripe(ctx: CanvasRenderingContext2D, x: number, height: number, width: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x + width, 0);
  ctx.lineTo(x + width - height * .32, height);
  ctx.lineTo(x - height * .32, height);
  ctx.fill();
}

function driverSign(ctx: CanvasRenderingContext2D, index: number, kart?: HTMLImageElement) {
  const driver = CHARACTERS[index];
  const slot = index + 2;
  ctx.save();
  ctx.translate(slot % 2 * WIDTH, Math.floor(slot / 2) * HEIGHT);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#111926';
  ctx.fillRect(0, 0, 330, HEIGHT);
  if (kart) {
    const h = 340 * kart.naturalHeight / kart.naturalWidth;
    ctx.drawImage(kart, 0, (HEIGHT - h) / 2, 340, h);
  } else {
    drawApexLogoMark(ctx, 66, 58, 192, 160);
  }
  stripe(ctx, 342, HEIGHT, 94, driver.suitColor);
  stripe(ctx, 356, HEIGHT, 20, driver.accentColor);
  ctx.fillStyle = INK;
  ctx.fillRect(386, 0, WIDTH - 386, HEIGHT);
  const [first, last] = driver.name.split(' ');
  lettering(ctx, first, 42, 400, 77, 214, PAPER);
  lettering(ctx, last, 94, 368, 172, 364, PAPER);
  lettering(ctx, driver.abilityName, 34, 352, 239, 380, PAPER);
  ctx.fillStyle = driver.accentColor;
  ctx.fillRect(367, 190, 359, 6);
  lettering(ctx, '#' + String(index + 1).padStart(2, '0'), 47, 624, 78, 104, PAPER);
  drawCheckeredBar(ctx, 0, HEIGHT - 26, WIDTH, 26, 13);
  ctx.restore();
}

function atlas(canvas: HTMLCanvasElement, anisotropy: number) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, anisotropy);
  return tex;
}

export function createBannerAtlasTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * BANNER_ATLAS_COLS;
  canvas.height = HEIGHT * BANNER_ATLAS_ROWS;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.translate(i * WIDTH, 0);
    const color = i ? INK : PAPER;
    ctx.fillStyle = i ? PAPER : INK;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    stripe(ctx, 675, HEIGHT, 64, i ? '#ed865f' : '#265b5c');
    stripe(ctx, 752, HEIGHT, 26, i ? INK : '#d1efdb');
    drawApexLogoMark(ctx, 42, 66, 174, 145);
    lettering(ctx, 'Apex Ridge', 77, 237, 139, 402, color);
    lettering(ctx, i ? 'Race crew' : 'Grand Prix', 43, 237, 199, 332, color);
    drawCheckeredBar(ctx, 0, HEIGHT - 28, WIDTH, 28, 14);
    ctx.restore();
  }
  CHARACTERS.forEach((_, i) => driverSign(ctx, i));
  return atlas(canvas, anisotropy);
}

export async function upgradeBannerAtlasWithThumbnails(tex: THREE.CanvasTexture, thumbnails: Record<string, string>) {
  const ctx = (tex.image as HTMLCanvasElement).getContext('2d')!;
  await Promise.all(CHARACTERS.map(async (driver, i) => {
    if (!thumbnails[driver.id]) return;
    const image = new Image();
    image.src = thumbnails[driver.id];
    try {
      await image.decode();
      driverSign(ctx, i, image);
    } catch {
      // Keep the team crest if this kart preview could not be decoded.
    }
  }));
  tex.needsUpdate = true;
}

const landmarks: Record<MapId, string> = {
  pinecrest: 'Alpine Ridge', cyberpunk: 'Neon Circuit', ice: 'Glacier Run',
  volcano: 'Lava Fields', air: 'Cloud Highway', horizon: 'Midnight Run', desert: 'Redrock Canyon',
};

/** Wide gantries need a separate aspect ratio and short copy legible on approach. */
export function createArchAtlas(map: MapId, anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 152 * ARCH_ROWS;
  const ctx = canvas.getContext('2d')!;
  const course = MAPS[map];
  const messages = [course.name, landmarks[map], 'Apex Ridge', '1 km to go', '500 m to go', '250 m to go'];
  messages.forEach((message, i) => {
    ctx.save();
    ctx.translate(0, i * 152);
    const light = i === 1 || i === 4;
    ctx.fillStyle = light ? PAPER : INK;
    ctx.fillRect(0, 0, 1024, 152);
    const accent = i >= 3 ? '#ffc442' : course.accentHex;
    for (const x of [57, 101, 940, 984]) stripe(ctx, x, 152, 32, accent);
    ctx.textAlign = 'center';
    lettering(ctx, message, 97, 512, 110, 766, light ? INK : PAPER);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 135, 1024, 8);
    ctx.restore();
  });
  return atlas(canvas, anisotropy);
}
