import * as THREE from 'three';
import { WEAPONS, type WeaponId } from './catalog';

// Paint once at startup. Use the same signature in live, remote and replay shots.
export function createWeaponTextures() {
  const maps = {} as Record<WeaponId, THREE.CanvasTexture>;
  for (const { id, color } of WEAPONS) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.translate(128, 128);
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 119);
    halo.addColorStop(0, '#ffffffba');
    halo.addColorStop(.28, color + '68');
    halo.addColorStop(1, color + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(-128, -128, 256, 256);
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.lineJoin = 'round';
    const count = { oil: 26, shock: 9, ice: 18, sonic: 4, mine: 12, repair: 8, turbo: 22, rocket: 38 }[id];
    for (let i = 0; i < count; i++) {
      ctx.rotate(2 * Math.PI / count);
      const f = .5 + .5 * Math.sin(i * 71.53);
      const r = 54 + 55 * f;
      ctx.lineWidth = 1.5 + f * 2;
      ctx.fillStyle = ctx.strokeStyle = i % 3 ? color : '#f1fdff';
      ctx.beginPath();
      switch (id) {
        case 'shock':
          ctx.moveTo(0, 8);
          for (let j = 1; j <= 8; j++) ctx.lineTo(10 * Math.sin(j * 27 + i), j * r / 8);
          ctx.stroke();
          break;
        case 'sonic':
          ctx.arc(0, 0, 34 + i * 23, 0, Math.PI * 2);
          ctx.stroke();
          break;
        case 'mine':
          ctx.arc(0, 0, 87, 0, .36);
          ctx.moveTo(0, 51);
          ctx.lineTo(0, 108);
          ctx.stroke();
          break;
        case 'oil':
          ctx.ellipse(0, r, 2 + 3 * f, 3 + 7 * f, -.3, 0, 2 * Math.PI);
          ctx.fill();
          break;
        case 'repair':
          ctx.fillRect(-3, r - 10, 6, 20);
          ctx.fillRect(-10, r - 3, 20, 6);
          break;
        case 'ice':
          ctx.moveTo(-5, 37);
          ctx.lineTo(7, r);
          ctx.lineTo(5, 43);
          ctx.fill();
          break;
        case 'turbo':
          ctx.arc(0, 0, r, 0, .19 + f * .27);
          ctx.stroke();
          break;
        case 'rocket':
          ctx.moveTo(0, 15 + f * 42);
          ctx.lineTo(0, r);
          ctx.stroke();
      }
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    maps[id] = map;
  }
  return maps;
}
