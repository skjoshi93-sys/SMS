import React, { useId } from 'react';

export interface FlightProgressBarProps {
  /** Progress percentage from 0 to 100 */
  percent: number;
  /** Track & airplane scale preset */
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** Tailwind utility class(es) for the filled progress bar */
  barClassName?: string;
  /** Optional explicit CSS color (e.g. hex) for the filled progress bar */
  barColor?: string;
  /** Tailwind utility class(es) for the outer track rail */
  trackClassName?: string;
  /** Additional wrapper classes */
  className?: string;
  /** CSS width/left transition duration in milliseconds */
  transitionDurationMs?: number;
  /** CSS transition timing function */
  transitionTimingFunction?: string;
  /** Accessible label for progressbar role */
  ariaLabel?: string;
  /** Vertical alignment offset mode for ultra-tight overlays */
  compact?: boolean;
}

const SIZE_PRESETS = {
  xs: {
    trackHeight: 'h-1',
    wrapperPad: 'py-1',
    planeWidth: 28,
    planeHeight: 17,
    smokeOffsetRight: 23,
    puffSize: 6
  },
  sm: {
    trackHeight: 'h-2',
    wrapperPad: 'py-2',
    planeWidth: 36,
    planeHeight: 22,
    smokeOffsetRight: 29,
    puffSize: 8
  },
  md: {
    trackHeight: 'h-2.5',
    wrapperPad: 'py-2',
    planeWidth: 42,
    planeHeight: 26,
    smokeOffsetRight: 34,
    puffSize: 9.5
  },
  lg: {
    trackHeight: 'h-3',
    wrapperPad: 'py-2.5',
    planeWidth: 48,
    planeHeight: 30,
    smokeOffsetRight: 39,
    puffSize: 11
  }
} as const;

export const FlightProgressBar: React.FC<FlightProgressBarProps> = ({
  percent,
  size = 'md',
  barClassName = 'bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-600',
  barColor,
  trackClassName = 'bg-slate-200/90 dark:bg-slate-800',
  className = '',
  transitionDurationMs = 500,
  transitionTimingFunction = 'cubic-bezier(0.16, 1, 0.3, 1)',
  ariaLabel = 'Progress',
  compact = false
}) => {
  const uid = useId().replace(/:/g, '');
  const clamped = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  const preset = SIZE_PRESETS[size] || SIZE_PRESETS.md;

  const transitionCss = `width ${transitionDurationMs}ms ${transitionTimingFunction}, left ${transitionDurationMs}ms ${transitionTimingFunction}, transform ${transitionDurationMs}ms ${transitionTimingFunction}, opacity 250ms ease`;

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`relative w-full flex items-center overflow-visible select-none ${
        compact ? 'py-0' : preset.wrapperPad
      } ${className}`}
    >
      {/* Background Flight Sky Track Rail */}
      <div
        className={`relative w-full ${preset.trackHeight} rounded-full overflow-hidden shadow-inner ${trackClassName}`}
      >
        {/* Filled Progress Beam + Vapor Trail Shimmer */}
        <div
          className={`relative h-full rounded-full ${barColor ? '' : barClassName}`}
          style={{
            width: `${clamped}%`,
            backgroundColor: barColor || undefined,
            transition: `width ${transitionDurationMs}ms ${transitionTimingFunction}`
          }}
        >
          {/* Bright Jet Contrail Streak running along the filled track right behind the flight */}
          {clamped > 0 && (
            <div
              className="absolute inset-y-0 right-0 w-16 max-w-full rounded-full pointer-events-none"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.42) 65%, rgba(255,255,255,0.88) 100%)'
              }}
            />
          )}
        </div>
      </div>

      {/* Moving Realistic Vector Flight + Billowing Trailing Smoke Puffs */}
      <div
        aria-hidden="true"
        className="absolute top-1/2 pointer-events-none z-20 flex items-center overflow-visible"
        style={{
          left: `${clamped}%`,
          transform: `translate(-${clamped}%, -50%)`,
          opacity: clamped > 0 ? 1 : 0,
          transition: transitionCss
        }}
      >
        <div className="relative flex items-center overflow-visible">
          {/* Animated Billowing Smoke / Contrail Cloud Puffs behind Jet Tail & Engine */}
          {clamped > 1 && (
            <div
              className="absolute top-1/2 -translate-y-1/2 pointer-events-none flex items-center overflow-visible"
              style={{ right: `${preset.smokeOffsetRight}px` }}
            >
              {/* Soft Horizontal Contrail Mist Tail */}
              <span
                className="block rounded-full blur-[2px] mr-0.5"
                style={{
                  width: `${preset.puffSize * 2.4}px`,
                  height: `${Math.max(3, preset.puffSize * 0.65)}px`,
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(226,232,240,0.65) 55%, rgba(255,255,255,0.95) 100%)'
                }}
              />
              {/* Smoke Puff 1 */}
              <span
                className="flight-smoke-puff-1 absolute right-0 rounded-full bg-white/95 dark:bg-slate-100/90 shadow-[0_0_4px_rgba(148,163,184,0.65)]"
                style={{
                  width: `${preset.puffSize}px`,
                  height: `${preset.puffSize}px`
                }}
              />
              {/* Smoke Puff 2 */}
              <span
                className="flight-smoke-puff-2 absolute right-0.5 rounded-full bg-slate-100/95 dark:bg-slate-200/85 shadow-[0_0_4px_rgba(148,163,184,0.55)]"
                style={{
                  width: `${preset.puffSize * 0.85}px`,
                  height: `${preset.puffSize * 0.85}px`
                }}
              />
              {/* Smoke Puff 3 */}
              <span
                className="flight-smoke-puff-3 absolute right-0 rounded-full bg-white/90 dark:bg-slate-100/85 shadow-[0_0_5px_rgba(203,213,225,0.7)]"
                style={{
                  width: `${preset.puffSize * 1.1}px`,
                  height: `${preset.puffSize * 1.1}px`
                }}
              />
            </div>
          )}

          {/* Realistic Multi-Layer Vector Jet Airliner SVG (Heading Right) */}
          <svg
            width={preset.planeWidth}
            height={preset.planeHeight}
            viewBox="0 0 48 28"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="flight-jet-cruise drop-shadow-[0_2px_4px_rgba(15,23,42,0.35)] overflow-visible"
          >
            <defs>
              <linearGradient id={`fuselage-${uid}`} x1="0" y1="8" x2="0" y2="20" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#F1F5F9" />
                <stop offset="100%" stopColor="#94A3B8" />
              </linearGradient>
              <linearGradient id={`tail-${uid}`} x1="6" y1="2" x2="14" y2="14" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#1D4ED8" />
              </linearGradient>
              <linearGradient id={`wing-${uid}`} x1="18" y1="12" x2="28" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#E2E8F0" />
                <stop offset="65%" stopColor="#CBD5E1" />
                <stop offset="100%" stopColor="#64748B" />
              </linearGradient>
              <linearGradient id={`exhaust-${uid}`} x1="0" y1="16" x2="10" y2="16" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F97316" stopOpacity="0" />
                <stop offset="50%" stopColor="#FBBF24" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#FEF08A" stopOpacity="1" />
              </linearGradient>
            </defs>

            {/* Glowing Jet Engine Exhaust Flame Behind Turbine & Tail */}
            <path
              d="M3 16.2L15.5 14.8V17.6L3 16.2Z"
              fill={`url(#exhaust-${uid})`}
              className="flight-afterburner"
            />
            <path
              d="M11 19.6L21.5 18.4V20.8L11 19.6Z"
              fill={`url(#exhaust-${uid})`}
              className="flight-afterburner"
            />

            {/* Far / Upper Wing Silhouette (Depth perspective) */}
            <path
              d="M24 12.2L19.5 6.2H22.6L30.5 12.2H24Z"
              fill="#CBD5E1"
              stroke="#64748B"
              strokeWidth="0.6"
              strokeLinejoin="round"
            />

            {/* Swept Vertical Tail Stabilizer (Fin) */}
            <path
              d="M7.5 12.8L3.6 3.5C3.4 3 3.8 2.5 4.4 2.5H8.5C9.1 2.5 9.6 2.8 10 3.3L15.5 12.8H7.5Z"
              fill={`url(#tail-${uid})`}
              stroke="#1E3A8A"
              strokeWidth="0.7"
              strokeLinejoin="round"
            />
            {/* Tail Livery Accent Stripe */}
            <path d="M5.5 5.2H9.6L10.6 7H6.2L5.5 5.2Z" fill="#38BDF8" />

            {/* Horizontal Rear Stabilizer */}
            <path
              d="M6.8 14.5L3.2 12.2H6.4L10.8 14.5H6.8Z"
              fill="#94A3B8"
              stroke="#475569"
              strokeWidth="0.5"
              strokeLinejoin="round"
            />

            {/* Main Sculpted Airliner Fuselage */}
            <path
              d="M7.5 14.2C7.5 12.4 10.2 11.4 16 11.4H34.5C39.2 11.4 43.8 13.1 45.8 15.1C46.3 15.6 46.2 16.4 45.5 16.8C43.2 17.9 38.6 18.4 33.8 18.4H13.8C9.8 18.4 7.5 16.8 7.5 14.2Z"
              fill={`url(#fuselage-${uid})`}
              stroke="#334155"
              strokeWidth="0.8"
            />

            {/* Airline Blue Livery Cheatline along Fuselage */}
            <path
              d="M9.2 15.6H39.5"
              stroke="#2563EB"
              strokeWidth="1"
              strokeLinecap="round"
            />

            {/* Dark Cockpit Windshield + Sky Reflection Glint */}
            <path
              d="M38.6 12.5C40.9 12.8 42.9 13.6 43.9 14.5L39.6 14.8C38.9 14.8 38.4 14.3 38.4 13.6V12.5H38.6Z"
              fill="#0F172A"
            />
            <path
              d="M39.5 13.1L42.2 13.8"
              stroke="#38BDF8"
              strokeWidth="0.6"
              strokeLinecap="round"
            />

            {/* Cabin Passenger Porthole Windows */}
            <circle cx="17.5" cy="13.8" r="0.65" fill="#1E293B" />
            <circle cx="20.2" cy="13.8" r="0.65" fill="#1E293B" />
            <circle cx="22.9" cy="13.8" r="0.65" fill="#1E293B" />
            <circle cx="25.6" cy="13.8" r="0.65" fill="#1E293B" />
            <circle cx="28.3" cy="13.8" r="0.65" fill="#1E293B" />
            <circle cx="31.0" cy="13.8" r="0.65" fill="#1E293B" />
            <circle cx="33.7" cy="13.8" r="0.65" fill="#1E293B" />
            <circle cx="36.4" cy="13.8" r="0.65" fill="#1E293B" />

            {/* Near / Main Swept Lower Wing */}
            <path
              d="M22.5 15.6L16.2 24.4H19.4C20.1 24.4 20.8 24.1 21.3 23.6L31.4 15.8L22.5 15.6Z"
              fill={`url(#wing-${uid})`}
              stroke="#475569"
              strokeWidth="0.7"
              strokeLinejoin="round"
            />
            {/* Red/Blue Winglet Tip */}
            <path
              d="M16.2 24.4L15.4 25.4H18.4L19.4 24.4H16.2Z"
              fill="#EF4444"
            />

            {/* Under-Wing Turbofan Engine Pod */}
            <rect
              x="20.5"
              y="17.8"
              width="7.2"
              height="3.4"
              rx="1.6"
              fill="#334155"
              stroke="#0F172A"
              strokeWidth="0.6"
            />
            {/* Engine Intake Chrome Rim */}
            <ellipse cx="27.2" cy="19.5" rx="0.9" ry="1.5" fill="#94A3B8" stroke="#0F172A" strokeWidth="0.4" />
          </svg>
        </div>
      </div>
    </div>
  );
};

export default FlightProgressBar;
