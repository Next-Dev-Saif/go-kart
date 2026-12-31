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
    const w = 114;
    const h = 152;
    const pad = 14;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const ox = (w - spanX * scale) * 0.5;
    const oy = (h - spanZ * scale) * 0.5;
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
  }, [TRACK_SAMPLES]);

  return (
    <div className="track-minimap" aria-label="Track minimap">
      <svg
        role="img"
        aria-label="Course route and racer positions"
        width={layout.w}
        height={layout.h}
        viewBox={`0 0 ${layout.w} ${layout.h}`}
        className="block"
      >
        <defs>
          <linearGradient id="minimap-route" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#ffd23f" />
            <stop offset="100%" stopColor="#ff6b1a" />
          </linearGradient>
        </defs>

        {/* Radar telemetry backdrop */}
        <circle cx={layout.w * 0.5} cy={layout.h * 0.5} r={44} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" strokeDasharray="3 4" />
        <circle cx={layout.w * 0.5} cy={layout.h * 0.5} r={22} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
        <line x1={layout.w * 0.5} y1={8} x2={layout.w * 0.5} y2={layout.h - 8} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
        <line x1={8} y1={layout.h * 0.5} x2={layout.w - 8} y2={layout.h * 0.5} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />

        {/* Course ribbon */}
        <path d={layout.pathD} stroke="rgba(0,0,0,0.88)" strokeWidth="10" strokeLinecap="round" fill="none" />
        <path d={layout.pathD} stroke="rgba(255,255,255,0.18)" strokeWidth="6" strokeLinecap="round" fill="none" />
        <path d={layout.pathD} stroke="url(#minimap-route)" strokeWidth="2.4" strokeLinecap="round" fill="none" />

        {/* Start marker */}
        <circle cx={layout.startPt.px} cy={layout.startPt.py} r="3.5" fill="#ffd23f" stroke="#000" strokeWidth="1.2" />

        {/* Checkered finish beacon */}
        <g transform={`translate(${layout.endPt.px - 5}, ${layout.endPt.py - 5})`}>
          <rect width="10" height="10" rx="2" fill="#000" stroke="#ff7b1c" strokeWidth="1.2" />
          <rect x="1.5" y="1.5" width="3.5" height="3.5" fill="#fff" />
          <rect x="5" y="5" width="3.5" height="3.5" fill="#fff" />
        </g>

        {/* Rivals */}
        {racers
          .filter((r) => !r.isPlayer)
          .map((r) => {
            const { px, py } = layout.project(r.x, r.z);
            return (
              <circle
                key={r.id}
                cx={px}
                cy={py}
                r={3.8}
                fill={r.color}
                stroke="#000"
                strokeWidth={1.3}
              />
            );
          })}

        {/* Player directional chevron marker */}
        {racers
          .filter((r) => r.isPlayer)
          .map((r) => {
            const { px, py } = layout.project(r.x, r.z);
            return (
              <g key={r.id} transform={`translate(${px}, ${py})`}>
                <circle r="8" fill="rgba(255, 140, 36, 0.28)" />
                <polygon
                  points="0,-6.5 5.2,4.5 0,2.2 -5.2,4.5"
                  fill="#ffd23f"
                  stroke="#000"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}
      </svg>
    </div>
  );
}
