import type { AbilityId, WeaponId } from '../game/catalog';

export function TitleEmblem() {
  return (
    <svg
      viewBox="0 0 460 120"
      className="w-[min(430px,82vw)] h-auto drop-shadow-[0_8px_18px_rgba(0,0,0,0.6)]"
      role="img"
      aria-label="Apex Ridge"
    >
      {/* Mountain Crest Silhouette */}
      <polygon
        points="22,94 68,26 98,64 128,16 172,94"
        fill="#0e151d"
        stroke="#f59e0b"
        strokeWidth="3.5"
        strokeLinejoin="miter"
      />
      <polygon points="128,16 112,44 126,38 140,48" fill="#f8fafc" />
      <polygon points="68,26 56,44 68,40 78,48" fill="#cbd5e1" />
      {/* Racing Slash */}
      <polygon points="48,96 154,96 168,78 62,78" fill="#dc2626" />
      <polygon points="74,96 176,96 184,86 82,86" fill="#f59e0b" />

      {/* APEX Wordmark */}
      <text
        x="180"
        y="62"
        fontFamily="Chakra Petch, sans-serif"
        fontWeight="700"
        fontStyle="italic"
        fontSize="62"
        letterSpacing="4"
        fill="#f8fafc"
        stroke="#090d13"
        strokeWidth="5"
        paintOrder="stroke fill"
      >
        APEX
      </text>
      {/* RIDGE Wordmark */}
      <text
        x="192"
        y="102"
        fontFamily="Chakra Petch, sans-serif"
        fontWeight="700"
        fontStyle="italic"
        fontSize="40"
        letterSpacing="11"
        fill="#f59e0b"
        stroke="#090d13"
        strokeWidth="4"
        paintOrder="stroke fill"
      >
        RIDGE
      </text>
    </svg>
  );
}

/**
 * Rich, metallic-shaded game icons mirroring each weapon's real 3D model silhouette.
 */
export function WeaponIcon({ id, className = 'w-8 h-8' }: { id: WeaponId; className?: string }) {
  switch (id) {
    case 'rocket':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rk-body" x1="8" y1="6" x2="24" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f1f5f9" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id="rk-flame" x1="12" y1="22" x2="6" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="45%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#dc2626" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          {/* Exhaust blast plume */}
          <path d="M12.5 21.5L3 29L7.5 18.5L12.5 21.5Z" fill="url(#rk-flame)" />
          {/* Tilted missile assembly */}
          <g transform="rotate(45 16 16)">
            {/* Carbon delta fins */}
            <path d="M11 19L7.5 24H12.5V19H11Z" fill="#1e293b" stroke="#090d13" strokeWidth="1.2" />
            <path d="M21 19L24.5 24H19.5V19H21Z" fill="#1e293b" stroke="#090d13" strokeWidth="1.2" />
            <rect x="15.1" y="19" width="1.8" height="5.2" fill="#334155" />
            {/* Brushed steel fuselage */}
            <path
              d="M16 2.5C19.2 6.2 20.5 10.5 20.5 14V22.5H11.5V14C11.5 10.5 12.8 6.2 16 2.5Z"
              fill="url(#rk-body)"
              stroke="#090d13"
              strokeWidth="1.4"
            />
            {/* Crimson warhead band */}
            <rect x="11.8" y="9.8" width="8.4" height="4.2" fill="#dc2626" />
            <rect x="11.8" y="10.4" width="3.2" height="3" fill="#f87171" opacity="0.65" />
            {/* Seeker dome */}
            <circle cx="16" cy="4.6" r="1.7" fill="#fef08a" stroke="#f59e0b" strokeWidth="0.8" />
          </g>
        </svg>
      );

    case 'oil':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="oil-pool" x1="4" y1="22" x2="28" y2="29" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0f071c" />
              <stop offset="38%" stopColor="#7e22ce" />
              <stop offset="68%" stopColor="#0891b2" />
              <stop offset="100%" stopColor="#3b0764" />
            </linearGradient>
            <linearGradient id="oil-drum" x1="8" y1="6" x2="22" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#a855f7" />
              <stop offset="45%" stopColor="#581c87" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
          </defs>
          {/* Glossy iridescent oil puddle */}
          <ellipse cx="16.5" cy="25.5" rx="12" ry="4.2" fill="url(#oil-pool)" stroke="#090d13" strokeWidth="1.2" />
          <ellipse cx="13.5" cy="25" rx="4.2" ry="1.3" fill="#67e8f9" opacity="0.45" />
          <circle cx="26.5" cy="22.8" r="1.5" fill="#4c1d95" stroke="#090d13" strokeWidth="0.8" />
          {/* Tilted ribbed steel oil drum */}
          <g transform="rotate(-14 15 14)">
            <rect x="8.5" y="5" width="13" height="17" rx="2" fill="url(#oil-drum)" stroke="#090d13" strokeWidth="1.4" />
            <ellipse cx="15" cy="5.5" rx="6.5" ry="2.2" fill="#3b0764" stroke="#090d13" strokeWidth="1.2" />
            <circle cx="17.2" cy="5.3" r="1.1" fill="#e2e8f0" />
            <line x1="8.7" y1="10.8" x2="21.3" y2="10.8" stroke="#c084fc" strokeWidth="1.3" />
            <line x1="8.7" y1="16.5" x2="21.3" y2="16.5" stroke="#c084fc" strokeWidth="1.3" />
            <rect x="10.2" y="6.8" width="2.2" height="13" fill="#e9d5ff" opacity="0.28" />
          </g>
        </svg>
      );

    case 'shock':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id="sh-core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="45%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.15" />
            </radialGradient>
          </defs>
          <circle cx="16" cy="16" r="12" fill="url(#sh-core)" />
          {/* Gyro steel containment rings */}
          <ellipse cx="16" cy="16" rx="12" ry="5" transform="rotate(-32 16 16)" stroke="#cbd5e1" strokeWidth="1.8" />
          <ellipse cx="16" cy="16" rx="12" ry="5" transform="rotate(32 16 16)" stroke="#94a3b8" strokeWidth="1.8" />
          {/* Jagged crackling lightning bolt core */}
          <path
            d="M18 4L10 16.5H15.5L13.5 28L22.5 14.5H16.8L18 4Z"
            fill="#e0f2fe"
            stroke="#0284c7"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Small radial arcs */}
          <path d="M5 10L7.5 12L6 14M26.5 19L24.5 20.5L26.5 22.5" stroke="#7dd3fc" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'turbo':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="tb-tank" x1="6" y1="8" x2="26" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="45%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          {/* Steel valve bridge hose */}
          <path d="M11 8C11 4.5 21 4.5 21 8" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
          {/* Left NOS bottle */}
          <rect x="6" y="10" width="9" height="17" rx="4.2" fill="url(#tb-tank)" stroke="#090d13" strokeWidth="1.4" />
          <rect x="8.6" y="6.8" width="3.8" height="3.6" rx="0.8" fill="#e2e8f0" stroke="#090d13" strokeWidth="1" />
          <rect x="7.8" y="13.5" width="2" height="9" rx="1" fill="#fffbeb" opacity="0.55" />
          {/* Right NOS bottle */}
          <rect x="17" y="10" width="9" height="17" rx="4.2" fill="url(#tb-tank)" stroke="#090d13" strokeWidth="1.4" />
          <rect x="19.6" y="6.8" width="3.8" height="3.6" rx="0.8" fill="#e2e8f0" stroke="#090d13" strokeWidth="1" />
          <rect x="18.8" y="13.5" width="2" height="9" rx="1" fill="#fffbeb" opacity="0.55" />
          {/* Center lightning flame emblem */}
          <path d="M16 14L13.4 19H16L15.4 23L18.8 18H16.2L16 14Z" fill="#090d13" />
          <path d="M16 14.8L14 18.7H16L15.6 22L18 18.2H16L16 14.8Z" fill="#fef9c3" />
        </svg>
      );

    case 'ice':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="ic-main" x1="12" y1="3" x2="20" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ecfeff" />
              <stop offset="50%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#0e7490" />
            </linearGradient>
          </defs>
          {/* Steel cryo emitter base */}
          <ellipse cx="16" cy="25.5" rx="11" ry="3.5" fill="#334155" stroke="#090d13" strokeWidth="1.4" />
          <ellipse cx="16" cy="24.5" rx="8.5" ry="2.2" fill="#0891b2" />
          {/* Side jagged crystal spikes */}
          <polygon points="8.5,24.5 5.5,14 11.5,19" fill="#67e8f9" stroke="#090d13" strokeWidth="1.2" strokeLinejoin="round" />
          <polygon points="23.5,24.5 26.5,14 20.5,19" fill="#06b6d4" stroke="#090d13" strokeWidth="1.2" strokeLinejoin="round" />
          {/* Central main glacial spire */}
          <polygon points="16,2.5 22,12 19.5,25 12.5,25 10,12" fill="url(#ic-main)" stroke="#090d13" strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="16,2.5 18.8,12 16,25 13.2,12" fill="#ecfeff" opacity="0.55" />
          <line x1="10" y1="12" x2="22" y2="12" stroke="#ffffff" strokeWidth="0.9" opacity="0.7" />
        </svg>
      );

    case 'mine':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id="mn-core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff1f2" />
              <stop offset="45%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#9f1239" />
            </radialGradient>
          </defs>
          {/* 6 Armored radial claws */}
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 16 16)`}>
              <path d="M13.5 3.5H18.5L17.6 8.5H14.4L13.5 3.5Z" fill="#94a3b8" stroke="#090d13" strokeWidth="1.1" />
            </g>
          ))}
          {/* Carbon armored shell */}
          <circle cx="16" cy="16" r="10.2" fill="#1e293b" stroke="#090d13" strokeWidth="1.6" />
          <circle cx="16" cy="16" r="8.2" stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="3.2 2.2" />
          {/* Pulsing plasma core dome */}
          <circle cx="16" cy="16" r="4.8" fill="url(#mn-core)" stroke="#fda4af" strokeWidth="1" />
          <circle cx="14.6" cy="14.6" r="1.4" fill="#ffffff" opacity="0.85" />
        </svg>
      );

    case 'sonic':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="sn-bell" x1="4" y1="8" x2="18" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ecfccb" />
              <stop offset="50%" stopColor="#a3e635" />
              <stop offset="100%" stopColor="#4d7c0f" />
            </linearGradient>
          </defs>
          {/* Flared acoustic horn */}
          <path
            d="M3.5 18.5V13.5H8.5L18.5 6.5V25.5L8.5 18.5H3.5Z"
            fill="url(#sn-bell)"
            stroke="#090d13"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <ellipse cx="18.5" cy="16" rx="2.6" ry="9.5" fill="#1a2e05" stroke="#e2e8f0" strokeWidth="1.4" />
          {/* Layered sonic shockwave arcs */}
          <path d="M22.5 11.2C24.8 13.8 24.8 18.2 22.5 20.8" stroke="#d9f99d" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M25.8 8C29.4 12.2 29.4 19.8 25.8 24" stroke="#a3e635" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'repair':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rp-case" x1="4" y1="9" x2="28" y2="27" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          </defs>
          {/* Top steel handle */}
          <path d="M11.5 9.5V6.8C11.5 5.8 12.3 5 13.3 5H18.7C19.7 5 20.5 5.8 20.5 6.8V9.5" stroke="#cbd5e1" strokeWidth="2.2" />
          {/* Hard-shell medical kit body */}
          <rect x="4" y="9" width="24" height="18" rx="3" fill="url(#rp-case)" stroke="#090d13" strokeWidth="1.5" />
          {/* Corner latches */}
          <rect x="7" y="8.2" width="3.5" height="2.4" rx="0.6" fill="#334155" />
          <rect x="21.5" y="8.2" width="3.5" height="2.4" rx="0.6" fill="#334155" />
          {/* Bold emerald repair cross */}
          <rect x="13.2" y="12.2" width="5.6" height="11.6" rx="0.8" fill="#10b981" stroke="#064e3b" strokeWidth="0.9" />
          <rect x="10.2" y="15.2" width="11.6" height="5.6" rx="0.8" fill="#10b981" stroke="#064e3b" strokeWidth="0.9" />
          <rect x="13.8" y="12.8" width="4.4" height="10.4" fill="#34d399" opacity="0.55" />
        </svg>
      );
  }
}

export function AbilityIcon({ id, className = 'w-7 h-7' }: { id: AbilityId; className?: string }) {
  switch (id) {
    case 'overdrive':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 17L12 5L20 17H15.5L12 11.5L8.5 17H4Z" fill="#f59e0b" stroke="#090d13" strokeWidth="1.4" />
          <path d="M7 21L12 13.5L17 21H7Z" fill="#ef4444" stroke="#090d13" strokeWidth="1.2" />
        </svg>
      );
    case 'aegis':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 2L20 5.5V12C20 16.8 16.6 20.6 12 22C7.4 20.6 4 16.8 4 12V5.5L12 2Z"
            fill="#38bdf8"
            stroke="#090d13"
            strokeWidth="1.5"
          />
          <path d="M12 5.2L17 7.4V11.8C17 15 14.8 17.7 12 18.9V5.2Z" fill="#bae6fd" />
        </svg>
      );
    case 'emp':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#facc15" strokeWidth="2.2" fill="rgba(250,204,21,0.18)" />
          <circle cx="12" cy="12" r="5" stroke="#fef08a" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="2.2" fill="#facc15" />
        </svg>
      );
    case 'phase':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M3 12L10 5V9H16L14 15H10V19L3 12Z" fill="#10b981" opacity="0.55" />
          <path d="M8 12L15 5V9H21V15H15V19L8 12Z" fill="#34d399" stroke="#090d13" strokeWidth="1.3" />
        </svg>
      );
    case 'magnet':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M6 5V13C6 16.3 8.7 19 12 19C15.3 19 18 16.3 18 13V5H14.5V13C14.5 14.4 13.4 15.5 12 15.5C10.6 15.5 9.5 14.4 9.5 13V5H6Z" fill="#c084fc" stroke="#090d13" strokeWidth="1.4" />
          <rect x="6" y="4" width="3.5" height="3" fill="#f8fafc" />
          <rect x="14.5" y="4" width="3.5" height="3" fill="#f8fafc" />
        </svg>
      );
    case 'afterburn':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M12 2L16 9L21 11L15 15L16 22L12 18L8 22L9 15L3 11L8 9L12 2Z" fill="#fb923c" stroke="#090d13" strokeWidth="1.4" />
        </svg>
      );
    case 'stabilize':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8" stroke="#6ee7b7" strokeWidth="2.2" fill="rgba(16,185,129,0.18)" />
          <path d="M12 2V7M12 17V22M2 12H7M17 12H22" stroke="#ecfdf5" strokeWidth="2" />
          <circle cx="12" cy="12" r="2.2" fill="#34d399" />
        </svg>
      );
    case 'mirage':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <polygon points="12,3 20,12 12,21 4,12" fill="#5eead4" stroke="#090d13" strokeWidth="1.4" opacity="0.55" />
          <polygon points="12,6 17,12 12,18 7,12" fill="#99f6e4" stroke="#090d13" strokeWidth="1.3" />
        </svg>
      );
  }
}
