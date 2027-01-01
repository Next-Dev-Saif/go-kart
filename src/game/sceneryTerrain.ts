import type { PlaneGeometry } from 'three';

/**
 * Sample the triangles of a rotated, displaced Three.js terrain grid in world space.
 * The generated height field alone misses dune displacement, terraces and interpolation
 * across steep valleys. PlaneGeometry splits each cell along the b–d diagonal.
 */
export function terrainSurface(grid: PlaneGeometry) {
  const p = grid.getAttribute('position');
  const { widthSegments: cols, heightSegments: rows, width, height } = grid.parameters;
  const stride = cols + 1;
  return (x: number, z: number): number => {
    const u = (x - p.getX(0)) * cols / width;
    const v = (z - p.getZ(0)) * rows / height;
    if (u < 0 || v < 0 || u > cols || v > rows) return NaN;
    const col = Math.min(cols - 1, Math.floor(u));
    const row = Math.min(rows - 1, Math.floor(v));
    const a = row * stride + col;
    const dx = u - col, dz = v - row;
    const b = p.getY(a + stride), d = p.getY(a + 1);
    return dx + dz <= 1
      ? p.getY(a) * (1 - dx - dz) + b * dz + d * dx
      : p.getY(a + stride + 1) * (dx + dz - 1) + b * (1 - dx) + d * (1 - dz);
  };
}
