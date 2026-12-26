import { useMemo } from 'react';
import { FINISH_S, START_S, TRACK_SAMPLES } from '../game/trackMath';

interface MinimapProps {
  racers: Array<{ id: string; x: number; z: number; isPlayer: boolean; color: string }>;
}

export function Minimap({ racers }: MinimapProps) {
  const layout = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const pts: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < TRACK_SAMPLES.length; i += 4) {
      const sp = TRACK_SAMPLES[i];
      if (sp.s < START_S - 10 || sp.s > FINISH_S + 20) continue;
      pts.push({ x: sp.pos.x, z: sp.pos.z });
      minX = Math.min(minX, sp.pos.x);
      maxX = Math.max(maxX, sp.pos.x);
      minZ = Math.min(minZ, sp.pos.z);
      maxZ = Math.max(maxZ, sp.pos.z);
    }
    const w = 112;
    const h = 152;
    const pad = 12;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const ox = (w - spanX * scale) * 0.5;
    const oy = (h - spanZ * scale) * 0.5;
    // Invert Z so downhill progression goes upward on minimap!
    const project = (x: number, z: number) => ({
      px: ox + (x - minX) * scale,
      py: oy + (z - minZ) * scale,
    });
    const pathD = pts
      .map((p, idx) => {
        const { px, py } = project(p.x, p.z);
        return `${idx === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(' ');
    const startPt = project(pts[0].x, pts[0].z);
    const endPt = project(pts[pts.length - 1].x, pts[pts.length - 1].z);
    return { w, h, pathD, startPt, endPt, project };
  }, []);

  return (
    <div
      className="hud-cut bg-[#0b1118]/86 border border-white/15 p-2 shadow-[0_8px_20px_rgba(0,0,0,0.45)]"
      aria-label="Track minimap"
    >
      <svg width={layout.w} height={layout.h} viewBox={`0 0 ${layout.w} ${layout.h}`} className="block">
        <path d={layout.pathD} stroke="rgba(15,23,42,0.9)" strokeWidth="9" strokeLinecap="round" fill="none" />
        <path d={layout.pathD} stroke="rgba(226,232,240,0.72)" strokeWidth="4" strokeLinecap="round" fill="none" />
        {/* Finish line marker (top) */}
        <circle cx={layout.endPt.px} cy={layout.endPt.py} r="4" fill="#ef4444" stroke="#fff" strokeWidth="1.2" />
        {/* Start marker (bottom) */}
        <circle cx={layout.startPt.px} cy={layout.startPt.py} r="3" fill="#f59e0b" />
        {racers.map((r) => {
          const { px, py } = layout.project(r.x, r.z);
          return (
            <circle
              key={r.id}
              cx={px}
              cy={py}
              r={r.isPlayer ? 5.2 : 3.6}
              fill={r.isPlayer ? '#f59e0b' : r.color}
              stroke="#090d13"
              strokeWidth={r.isPlayer ? 1.8 : 1.1}
            />
          );
        })}
      </svg>
    </div>
  );
}
