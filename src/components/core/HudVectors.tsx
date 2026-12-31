import type { GaragePartCategory } from './CardBackgrounds';

interface TachometerGaugeProps {
  speedKmh: number;
  maxSpeedKmh?: number;
  boosting: boolean;
  driftCharge: number;
}

/**
 * Sculptural 240-degree motorsport tachometer dial with redline zone,
 * rotating boost turbine ring, live needle, and integrated drift slip arc.
 */
export function TachometerGauge({
  speedKmh,
  maxSpeedKmh = 230,
  boosting,
  driftCharge,
}: TachometerGaugeProps) {
  const ratio = Math.max(0, Math.min(1, speedKmh / maxSpeedKmh));
  const driftRatio = Math.max(0, Math.min(1, driftCharge / 0.72));
  const driftReady = driftCharge >= 0.72;

  const cx = 74;
  const cy = 74;
  const r = 56;
  const startDeg = 148;
  const sweepDeg = 244;
  const circumference = 2 * Math.PI * r;
  const arcLength = (sweepDeg / 360) * circumference;
  const filledLength = arcLength * ratio;
  const redlineStart = 0.78;
  const redlineLength = arcLength * (1 - redlineStart);
  const needleAngleDeg = startDeg + sweepDeg * ratio;
  const needleRad = (needleAngleDeg * Math.PI) / 180;
  const nx1 = cx + Math.cos(needleRad) * 32;
  const ny1 = cy + Math.sin(needleRad) * 32;
  const nx2 = cx + Math.cos(needleRad) * 62;
  const ny2 = cy + Math.sin(needleRad) * 62;

  const driftR = 44;
  const driftCirc = 2 * Math.PI * driftR;
  const driftSpan = (102 / 360) * driftCirc;
  const driftFill = driftSpan * driftRatio;

  return (
    <svg
      viewBox="0 0 148 148"
      className={`hud-tach-svg ${boosting ? 'is-boosting' : ''} ${driftReady ? 'is-drift-ready' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="tach-arc-grad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#ffe066" />
          <stop offset="55%" stopColor="#ff9a1f" />
          <stop offset="100%" stopColor="#f95314" />
        </linearGradient>
        <radialGradient id="tach-core-bg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(20, 14, 8, 0.88)" />
          <stop offset="72%" stopColor="rgba(0, 0, 0, 0.84)" />
          <stop offset="100%" stopColor="rgba(0, 0, 0, 0.92)" />
        </radialGradient>
      </defs>

      {/* Circular cockpit dial housing */}
      <circle
        cx={cx}
        cy={cy}
        r={69}
        fill="url(#tach-core-bg)"
        stroke={boosting ? 'rgba(255, 140, 36, 0.8)' : 'rgba(255, 255, 255, 0.2)'}
        strokeWidth="1.5"
      />
      <circle
        cx={cx}
        cy={cy}
        r={64}
        fill="none"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="1"
        strokeDasharray="2 6"
      />

      {/* Active boost turbine ring */}
      {boosting && (
        <circle
          cx={cx}
          cy={cy}
          r={61}
          fill="none"
          stroke="#ffda86"
          strokeWidth="2"
          strokeDasharray="10 7"
          opacity="0.82"
          className="hud-tach-boost-ring"
        />
      )}

      {/* Base track arc */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeDasharray={`${arcLength} ${circumference}`}
        transform={`rotate(${startDeg} ${cx} ${cy})`}
      />

      {/* Redline zone */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="rgba(255, 107, 74, 0.36)"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeDasharray={`${redlineLength} ${circumference}`}
        strokeDashoffset={-(arcLength * redlineStart)}
        transform={`rotate(${startDeg} ${cx} ${cy})`}
      />

      {/* Active speed sweep */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="url(#tach-arc-grad)"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeDasharray={`${filledLength} ${circumference}`}
        transform={`rotate(${startDeg} ${cx} ${cy})`}
        style={{ transition: 'stroke-dasharray 85ms linear' }}
      />

      {/* Calibrated radial ticks */}
      {Array.from({ length: 15 }, (_, idx) => {
        const t = idx / 14;
        const deg = startDeg + sweepDeg * t;
        const rad = (deg * Math.PI) / 180;
        const inner = idx % 2 === 0 ? 43 : 46;
        const outer = 50;
        const lit = t <= ratio;
        return (
          <line
            key={idx}
            x1={cx + Math.cos(rad) * inner}
            y1={cy + Math.sin(rad) * inner}
            x2={cx + Math.cos(rad) * outer}
            y2={cy + Math.sin(rad) * outer}
            stroke={t >= redlineStart ? '#f95314' : lit ? '#ffd23f' : 'rgba(255,255,255,0.26)'}
            strokeWidth={idx % 2 === 0 ? '2' : '1.1'}
            strokeLinecap="round"
          />
        );
      })}

      {/* Speed needle tip */}
      <line
        x1={nx1}
        y1={ny1}
        x2={nx2}
        y2={ny2}
        stroke={boosting ? '#ff7b1c' : '#ffd23f'}
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      {/* Drift charge lower arc */}
      <circle
        cx={cx}
        cy={cy}
        r={driftR}
        fill="none"
        stroke="rgba(255,255,255,0.1)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${driftSpan} ${driftCirc}`}
        transform={`rotate(39 ${cx} ${cy})`}
      />
      <circle
        cx={cx}
        cy={cy}
        r={driftR}
        fill="none"
        stroke={driftReady ? '#ff7b1c' : '#ffd23f'}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${driftFill} ${driftCirc}`}
        transform={`rotate(39 ${cx} ${cy})`}
      />
    </svg>
  );
}

/**
 * Segmented motorsport chevron sector progress bar.
 */
export function SectorChevronBar({ progressPct }: { progressPct: number }) {
  const segments = 12;
  const filled = (Math.max(0, Math.min(100, progressPct)) / 100) * segments;
  return (
    <svg viewBox="0 0 144 10" className="sector-chevron-svg" aria-hidden="true">
      {Array.from({ length: segments }, (_, idx) => {
        const x = idx * 12;
        const lit = idx + 0.35 <= filled;
        const isFinal = idx >= segments - 2;
        return (
          <polygon
            key={idx}
            points={`${x + 2},1 ${x + 10},1 ${x + 8},9 ${x},9`}
            fill={lit ? (isFinal ? '#f95314' : '#ffbe3b') : 'rgba(255,255,255,0.15)'}
          />
        );
      })}
    </svg>
  );
}

/**
 * Circular vector charge indicator around the driver ability icon.
 */
export function AbilityChargeRing({
  charge,
  ready,
  active,
}: {
  charge: number;
  ready: boolean;
  active: boolean;
}) {
  const r = 24;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, charge));
  const filled = circ * clamped;

  return (
    <svg viewBox="0 0 56 56" className="slot-ring-svg" aria-hidden="true">
      <circle cx="28" cy="28" r="26" fill="rgba(0,0,0,0.84)" />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="2.5"
      />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke={active ? '#ff7b1c' : ready ? '#ffd23f' : 'rgba(255, 190, 59, 0.52)'}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={`${filled} ${circ}`}
        transform="rotate(-90 28 28)"
      />
      <path
        d="M5 12V5h7M44 5h7v7M51 44v7h-7M12 51H5v-7"
        fill="none"
        stroke={ready || active ? '#ffbe3b' : 'rgba(255,255,255,0.28)'}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Hexagonal targeting-reticle vector frame for the weapon/item slot.
 */
export function WeaponReticleFrame({ loaded }: { loaded: boolean }) {
  return (
    <svg viewBox="0 0 56 56" className="slot-ring-svg" aria-hidden="true">
      <polygon
        points="28,3 49,15 49,41 28,53 7,41 7,15"
        fill="rgba(0,0,0,0.84)"
        stroke={loaded ? '#ffbe3b' : 'rgba(255,255,255,0.2)'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M28 1v6M28 49v6M1 28h6M49 28h6"
        stroke={loaded ? '#ff7b1c' : 'rgba(255,255,255,0.22)'}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Checkered motorsport crest & route telemetry vector art for race classification pod.
 */
export function PositionCrestVector() {
  return (
    <svg viewBox="0 0 56 16" className="classification-crest-svg" aria-hidden="true">
      <g opacity="0.9">
        <rect x="0" y="2" width="5" height="5" fill="#ffd23f" />
        <rect x="5" y="7" width="5" height="5" fill="#ff8a1f" />
        <rect x="10" y="2" width="5" height="5" fill="#ffd23f" />
        <rect x="15" y="7" width="5" height="5" fill="#ff8a1f" />
        <rect x="5" y="2" width="5" height="5" fill="rgba(255,255,255,0.18)" />
        <rect x="0" y="7" width="5" height="5" fill="rgba(255,255,255,0.18)" />
        <rect x="10" y="7" width="5" height="5" fill="rgba(255,255,255,0.18)" />
        <rect x="15" y="2" width="5" height="5" fill="rgba(255,255,255,0.18)" />
      </g>
      <path d="M24 8h24" stroke="rgba(255,140,36,0.52)" strokeWidth="1.5" strokeDasharray="3 3" />
      <polygon points="50,4 56,8 50,12" fill="#ff7b1c" />
    </svg>
  );
}

/**
 * Starting-gantry radial launch ring behind the 3-2-1-GO countdown numeral.
 */
export function CountdownGantryVector({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 200 200" className={`countdown-gantry-svg ${active ? 'is-go' : ''}`} aria-hidden="true">
      <circle
        cx="100"
        cy="100"
        r="86"
        fill="rgba(0,0,0,0.8)"
        stroke="rgba(255,190,59,0.48)"
        strokeWidth="2"
        strokeDasharray="12 6"
      />
      <circle
        cx="100"
        cy="100"
        r="72"
        fill="none"
        stroke={active ? '#98f2c7' : '#ff8c24'}
        strokeWidth="3.2"
        strokeDasharray="52 18"
      />
      <path
        d="M100 6v16M100 178v16M6 100h16M178 100h16"
        stroke={active ? '#98f2c7' : '#ffd23f'}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Broadcast camera viewfinder frame brackets for Replay mode.
 */
export function ViewfinderBrackets() {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="replay-viewfinder-svg" aria-hidden="true">
      <path d="M2 8V2h6M92 2h6v6M98 92v6h-6M8 98H2v-6" fill="none" stroke="rgba(255,156,42,0.34)" strokeWidth="0.45" />
    </svg>
  );
}

/**
 * Checkered motorsport finish-flag vector crest for the post-race hero panel.
 */
export function ResultsCrestVector() {
  return (
    <svg viewBox="0 0 120 20" className="results-crest-svg" aria-hidden="true">
      {Array.from({ length: 8 }, (_, col) =>
        [0, 1].map((row) => (
          <rect
            key={`${col}-${row}`}
            x={col * 7}
            y={row * 7 + 3}
            width="6"
            height="6"
            fill={(col + row) % 2 === 0 ? '#ffd23f' : 'rgba(255,255,255,0.16)'}
          />
        )),
      )}
      <path d="M64 10h48" stroke="rgba(255, 154, 31, 0.55)" strokeWidth="1.6" strokeDasharray="4 3" />
      <polygon points="112,5 120,10 112,15" fill="#f95314" />
    </svg>
  );
}

/**
 * 16 bespoke engineering blueprint vector silhouettes — one per Garage part variant.
 */
export function GaragePartVector({ category, partId }: { category: GaragePartCategory; partId: string }) {
  if (category === 'wheels') {
    switch (partId) {
      case 'aero':
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <circle cx="22" cy="22" r="17" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <circle cx="22" cy="22" r="12" fill="rgba(255,255,255,0.08)" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="22" cy="22" r="4" fill="currentColor" />
            <path d="M22 10v4M22 30v4M10 22h4M30 22h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );
      case 'offroad':
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <circle cx="22" cy="22" r="16" fill="none" stroke="currentColor" strokeWidth="2.8" strokeDasharray="4 2.5" />
            <circle cx="22" cy="22" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M22 12v20M12 22h20M15 15l14 14M29 15L15 29" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case 'goldwire':
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <circle cx="22" cy="22" r="17" fill="none" stroke="currentColor" strokeWidth="2.1" />
            <circle cx="22" cy="22" r="12" fill="none" stroke="currentColor" strokeWidth="1.1" />
            <circle cx="22" cy="22" r="3.5" fill="currentColor" />
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i * Math.PI) / 4;
              const x1 = 22 + Math.cos(a) * 4;
              const y1 = 22 + Math.sin(a) * 4;
              const x2 = 22 + Math.cos(a + 0.32) * 15;
              const y2 = 22 + Math.sin(a + 0.32) * 15;
              const x3 = 22 + Math.cos(a - 0.32) * 15;
              const y3 = 22 + Math.sin(a - 0.32) * 15;
              return <path key={i} d={`M${x1} ${y1}L${x2} ${y2}M${x1} ${y1}L${x3} ${y3}`} stroke="currentColor" strokeWidth="1.1" />;
            })}
          </svg>
        );
      case 'rally':
      default:
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <circle cx="22" cy="22" r="17" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <circle cx="22" cy="22" r="12" fill="none" stroke="currentColor" strokeWidth="1.2" />
            <circle cx="22" cy="22" r="3.5" fill="currentColor" />
            {[0, 72, 144, 216, 288].map((deg) => (
              <line
                key={deg}
                x1="22"
                y1="22"
                x2="22"
                y2="8"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                transform={`rotate(${deg} 22 22)`}
              />
            ))}
          </svg>
        );
    }
  }

  if (category === 'spoiler') {
    switch (partId) {
      case 'twin':
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <path d="M5 14l30-4 4 3-31 4-3-3Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M7 22l26-3 3 3-27 3-2-3Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M14 16v18M28 14v20M9 34h24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );
      case 'ducktail':
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <path d="M6 30h24c4 0 7-4 9-12l-5 1c-2 4-4 6-8 6H8l-2 5Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M12 30l4-5M22 30l3-5" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        );
      case 'rollbar':
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <path d="M9 34V18a13 13 0 0 1 26 0v16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M15 34l14-14M29 34L15 20M6 34h32" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        );
      case 'gt':
      default:
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <path d="M4 17l31-6 5 4-33 6-3-4Z" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M13 20v13M29 17v16M8 33h27" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );
    }
  }

  if (category === 'exhaust') {
    switch (partId) {
      case 'quad':
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            {[10, 17, 25, 32].map((y) => (
              <g key={y}>
                <rect x="6" y={y - 2} width="20" height="4" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
                <path d={`M29 ${y}h9`} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </g>
            ))}
          </svg>
        );
      case 'sidepipe':
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <path d="M8 15h14c4 0 6 2 8 6l6 8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M8 23h11c3 0 5 2 7 5l4 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <circle cx="37" cy="30" r="2.2" fill="currentColor" />
          </svg>
        );
      case 'turbine':
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <circle cx="19" cy="22" r="12" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <circle cx="19" cy="22" r="4" fill="currentColor" />
            <path d="M19 10v8M19 26v8M7 22h8M23 22h8" stroke="currentColor" strokeWidth="1.8" />
            <path d="M33 16l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'twin':
      default:
        return (
          <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
            <rect x="6" y="13" width="20" height="6.5" rx="3.2" fill="none" stroke="currentColor" strokeWidth="1.9" />
            <rect x="6" y="24" width="20" height="6.5" rx="3.2" fill="none" stroke="currentColor" strokeWidth="1.9" />
            <path d="M29 16.2h9M29 27.2h9M33 12l5 4.2-5 4.2M33 23l5 4.2-5 4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
    }
  }

  // trim / livery
  switch (partId) {
    case 'chevron':
      return (
        <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
          <path d="M8 31L22 14l14 17" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 36l9-11 9 11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'carbon':
      return (
        <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
          <rect x="8" y="8" width="28" height="28" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8 18h28M8 26h28M18 8v28M26 8v28" stroke="currentColor" strokeWidth="1.3" strokeDasharray="4 4" />
        </svg>
      );
    case 'clean':
      return (
        <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
          <path d="M9 28c6-12 18-16 26-14-4 10-14 18-26 14Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M14 23l12-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'stripe':
    default:
      return (
        <svg viewBox="0 0 44 44" className="garage-part-vector" aria-hidden="true">
          <polygon points="8,35 19,9 26,9 15,35" fill="none" stroke="currentColor" strokeWidth="1.9" />
          <polygon points="21,35 32,9 37,9 26,35" fill="none" stroke="currentColor" strokeWidth="1.9" />
        </svg>
      );
  }
}
