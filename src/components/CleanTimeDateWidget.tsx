import React, { useState, useEffect, useRef } from 'react';

const daysEnglish = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const daysShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthsShort = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

interface CleanTimeDateWidgetProps {
  className?: string;
  id?: string;
}

/**
 * Interactive 3D Spatial Canvas Plate
 * Wraps content in a 3D perspective field with interactive mouse parallax tilt,
 * holographic specular glare, and layered depth.
 */
interface SpatialCardPlateProps {
  id?: string;
  children: React.ReactNode;
  theme: 'blue' | 'indigo';
  className?: string;
}

const SpatialCardPlate: React.FC<SpatialCardPlateProps> = ({
  id,
  children,
  theme,
  className = '',
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [glare, setGlare] = useState<{ x: number; y: number; opacity: number }>({ x: 50, y: 50, opacity: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left; // 0 to width
    const y = e.clientY - rect.top;  // 0 to height
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    // Calculate rotation angles (max tilt ±7.5 degrees for controlled, refined 3D feel)
    const rotateY = ((x - centerX) / centerX) * 7.5;
    const rotateX = ((centerY - y) / centerY) * 7.5;

    setTilt({ x: rotateX, y: rotateY });
    setGlare({
      x: (x / rect.width) * 100,
      y: (y / rect.height) * 100,
      opacity: 0.18,
    });
  };

  const handleMouseEnter = () => {
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    setTilt({ x: 0, y: 0 });
    setGlare(prev => ({ ...prev, opacity: 0 }));
  };

  const themeAccentBorder = theme === 'blue' 
    ? 'border-blue-200/90 dark:border-blue-900/60 hover:border-blue-400/80 dark:hover:border-blue-500/70 hover:shadow-blue-500/15'
    : 'border-indigo-200/90 dark:border-indigo-900/60 hover:border-indigo-400/80 dark:hover:border-indigo-500/70 hover:shadow-indigo-500/15';

  const themeGridDotColor = theme === 'blue'
    ? 'bg-[radial-gradient(#3b82f6_1.2px,transparent_1.2px)]'
    : 'bg-[radial-gradient(#6366f1_1.2px,transparent_1.2px)]';

  const themeAmbientGlow = theme === 'blue'
    ? 'bg-gradient-to-br from-blue-500/15 via-cyan-500/10 to-transparent'
    : 'bg-gradient-to-br from-indigo-500/15 via-purple-500/10 to-transparent';

  return (
    <div 
      className="w-full h-full flex flex-col [perspective:1000px]"
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div
        ref={cardRef}
        id={id}
        style={{
          transform: isHovered
            ? `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) translateY(-3px) scale3d(1.012, 1.012, 1.012)`
            : 'rotateX(0deg) rotateY(0deg) translateY(0px) scale3d(1, 1, 1)',
          transformStyle: 'preserve-3d',
          transition: isHovered 
            ? 'transform 0.12s cubic-bezier(0.2, 0, 0, 1)' 
            : 'transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1)',
        }}
        className={`group relative overflow-hidden rounded-2xl bg-white/75 dark:bg-slate-900/65 backdrop-blur-[20px] border border-slate-200/85 dark:border-slate-800/85 ${themeAccentBorder} shadow-[0_10px_25px_-5px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.9),inset_0_-1px_2px_rgba(15,23,42,0.04)] dark:shadow-[0_12px_32px_-4px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-1px_2px_rgba(0,0,0,0.5)] transition-all duration-300 p-2.5 sm:p-3 flex flex-col justify-center select-none h-full flex-1 ${className}`}
      >
        {/* ─── HUD Cybernetic Grid Matrix & Holographic Canvas Texture ─── */}
        <div 
          className={`absolute inset-0 pointer-events-none ${themeGridDotColor} [background-size:16px_16px] opacity-[0.08] dark:opacity-[0.16]`}
          style={{ transform: 'translateZ(2px)' }}
        />

        {/* Diagonal Holographic Sheen Stripes */}
        <div 
          className="absolute inset-0 pointer-events-none opacity-[0.03] dark:opacity-[0.05] bg-[linear-gradient(135deg,transparent_0%,transparent_45%,rgba(255,255,255,0.8)_50%,transparent_55%,transparent_100%)] [background-size:32px_32px]"
          style={{ transform: 'translateZ(4px)' }}
        />

        {/* Ambient Holographic Radial Nebula */}
        <div 
          className={`absolute -top-12 -right-12 w-36 h-36 rounded-full blur-2xl pointer-events-none transition-transform duration-500 ${themeAmbientGlow} ${
            isHovered ? 'scale-125 opacity-100' : 'scale-100 opacity-70'
          }`}
          style={{ transform: 'translateZ(6px)' }}
        />

        {/* Interactive Dynamic Specular Glare following mouse */}
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-300 rounded-2xl"
          style={{
            background: `radial-gradient(circle 220px at ${glare.x}% ${glare.y}%, rgba(255, 255, 255, ${glare.opacity}), transparent 70%)`,
            transform: 'translateZ(8px)',
          }}
        />

        {/* Elevated 3D Content Plate */}
        <div 
          className="relative z-10 w-full flex items-center justify-between flex-1"
          style={{ 
            transform: isHovered ? 'translateZ(20px)' : 'translateZ(0px)',
            transition: 'transform 0.2s cubic-bezier(0.2, 0, 0, 1)'
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};

export interface CleanTimeWidgetProps {
  className?: string;
  id?: string;
  variant?: 'header' | 'spatial';
  isHeaderDark?: boolean;
  isExpandedHeader?: boolean;
}

export const CleanTimeWidget: React.FC<CleanTimeWidgetProps> = React.memo(({
  className = '',
  id = 'clean-time-widget',
  variant = 'header',
  isHeaderDark = false,
  isExpandedHeader = false,
}) => {
  const [time, setTime] = useState<Date>(new Date());

  useEffect(() => {
    setTime(new Date());
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const rawHours = time.getHours();
  const ampm = rawHours >= 12 ? 'PM' : 'AM';
  const h12 = rawHours % 12 || 12;
  const hoursStr = String(h12).padStart(2, '0');
  const minutesStr = String(time.getMinutes()).padStart(2, '0');
  const secondsStr = String(time.getSeconds()).padStart(2, '0');

  if (variant === 'header') {
    if (isExpandedHeader) {
      return (
        <div
          id={id}
          className={`chip-3d flex flex-col justify-center px-2 sm:px-3.5 h-[38px] sm:h-[42px] rounded-xl border font-black select-none transition-colors ${
            isHeaderDark
              ? 'bg-white/10 hover:bg-white/15 border-white/25 text-white shadow-xs'
              : 'bg-slate-100/90 dark:bg-slate-800/90 border-slate-200/90 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 shadow-xs'
          } ${className}`}
          title="Real-Time Clock (Synchronized)"
        >
          <div className="flex items-center justify-around w-full font-['Poppins',sans-serif] [font-variant-numeric:tabular-nums] antialiased text-[13px] sm:text-xl font-black leading-none tracking-normal sm:tracking-wider px-0.5 sm:px-2 pt-0.5">
            <span className={isHeaderDark ? 'text-white' : 'text-slate-900 dark:text-white'}>
              {hoursStr}
            </span>
            <span className={`px-0.5 sm:px-1 font-black ${isHeaderDark ? 'text-white/60' : 'text-slate-400 dark:text-slate-500'}`}>
              :
            </span>
            <span className="inline-block min-w-[2ch] text-center font-black">
              {minutesStr}
            </span>
            <span className={`px-0.5 sm:px-1 font-black ${isHeaderDark ? 'text-white/60' : 'text-slate-400 dark:text-slate-500'}`}>
              :
            </span>
            <span className={`inline-block min-w-[2ch] text-center font-black ${
              isHeaderDark 
                ? 'text-cyan-300 drop-shadow-[0_0_8px_rgba(6,182,212,0.4)]' 
                : 'text-blue-600 dark:text-blue-400'
            }`}>
              {secondsStr}
            </span>
            <span className={`ml-1 sm:ml-2 px-1.5 sm:px-2 py-[1px] rounded-md text-[10px] sm:text-xs font-black tracking-tight uppercase border leading-tight ${
              isHeaderDark
                ? 'bg-white/20 text-white border-white/30'
                : 'bg-blue-500/15 dark:bg-blue-950/80 text-blue-600 dark:text-blue-300 border-blue-300/60 dark:border-blue-700/50'
            }`}>
              {ampm}
            </span>
          </div>
          {/* Progress Rail (Completed: Red | Running Ahead Beam: Black) */}
          <div className={`w-full rounded-full h-[3.5px] overflow-hidden mt-1.5 flex items-center ${
            isHeaderDark
              ? 'bg-white/25'
              : 'bg-slate-200/95 dark:bg-slate-700/80'
          }`}>
            {/* Completed Seconds Part (Red) */}
            <div
              className="h-full shrink-0 bg-gradient-to-r from-red-600 via-red-500 to-rose-500 shadow-[0_0_6px_rgba(239,68,68,0.55)]"
              style={{ width: `${(time.getSeconds() / 60) * 100}%`, transition: 'width 0.25s linear' }}
            />
            {/* Remaining Track: Moving Black Scanner Bar starts right after completed Red part */}
            <div className="relative flex-1 h-full overflow-hidden">
              <div className="comet-scanner-beam absolute inset-y-0 left-0 w-[28%] min-w-[6px] rounded-full flex items-center justify-end bg-gradient-to-r from-transparent via-neutral-800 to-black dark:via-neutral-900 dark:to-black shadow-[0_0_6px_rgba(0,0,0,0.45)] dark:shadow-[0_0_6px_rgba(0,0,0,0.9),0_0_2px_rgba(255,255,255,0.4)]">
                <span className="w-2 h-full rounded-full bg-black ring-1 ring-black/20 dark:ring-white/40" />
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        id={id}
        className={`chip-3d flex items-center justify-between gap-1.5 px-3 py-1.5 rounded-xl border font-black text-sm tracking-tight select-none transition-colors whitespace-nowrap ${
          isHeaderDark
            ? 'bg-white/10 hover:bg-white/15 border-white/25 text-white shadow-xs'
            : 'bg-slate-100/90 dark:bg-slate-800/90 border-slate-200/90 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 shadow-xs'
        } ${className}`}
        title="Real-Time Clock (Synchronized)"
      >
        <div className="flex items-center gap-0.5 sm:gap-1 font-['Poppins',sans-serif] [font-variant-numeric:tabular-nums] antialiased whitespace-nowrap text-sm sm:text-base font-black tracking-tight">
          {/* Hours */}
          <span className={isHeaderDark ? 'text-white' : 'text-slate-900 dark:text-white'}>
            {hoursStr}
          </span>
          <span className={`px-0.5 font-black ${isHeaderDark ? 'text-white/60' : 'text-slate-400 dark:text-slate-500'}`}>
            :
          </span>
          {/* Minutes */}
          <span className="inline-block min-w-[2ch] text-center font-black">
            {minutesStr}
          </span>
          <span className={`px-0.5 font-black ${isHeaderDark ? 'text-white/60' : 'text-slate-400 dark:text-slate-500'}`}>
            :
          </span>
          {/* Seconds */}
          <span className={`inline-block min-w-[2ch] text-center font-black ${
            isHeaderDark 
              ? 'text-cyan-300 drop-shadow-[0_0_8px_rgba(6,182,212,0.4)]' 
              : 'text-blue-600 dark:text-blue-400'
          }`}>
            {secondsStr}
          </span>
        </div>

        {/* AM/PM Indicator Badge */}
        <span className={`ml-1 px-1.5 py-0.5 rounded-md text-[10px] sm:text-xs font-black tracking-tight uppercase border ${
          isHeaderDark
            ? 'bg-white/20 text-white border-white/30'
            : 'bg-blue-500/15 dark:bg-blue-950/80 text-blue-600 dark:text-blue-300 border-blue-300/60 dark:border-blue-700/50'
        }`}>
          {ampm}
        </span>
      </div>
    );
  }

  return (
    <SpatialCardPlate
      id={id}
      theme="blue"
      className={className}
    >
      <div className="flex items-center justify-between flex-nowrap w-full gap-2 px-1">
        <div className="flex items-center gap-1 sm:gap-1.5 text-slate-900 dark:text-white font-['Poppins',sans-serif] [font-variant-numeric:tabular-nums] antialiased whitespace-nowrap">
          {/* Hours */}
          <div className="min-w-[2ch] text-center text-2xl sm:text-3xl lg:text-[1.85rem] xl:text-4xl font-black tracking-tight font-['Poppins',sans-serif] text-slate-900 dark:text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.04)]">
            {hoursStr}
          </div>

          {/* Colon separator */}
          <span className="text-xl sm:text-2xl lg:text-2xl xl:text-3xl text-slate-400 dark:text-slate-600 font-black tracking-tight font-['Poppins',sans-serif] select-none px-0.5">
            :
          </span>

          {/* Minutes */}
          <div className="min-w-[2ch] text-center text-2xl sm:text-3xl lg:text-[1.85rem] xl:text-4xl font-black tracking-tight font-['Poppins',sans-serif] text-slate-900 dark:text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.04)]">
            {minutesStr}
          </div>

          {/* Colon separator */}
          <span className="text-xl sm:text-2xl lg:text-2xl xl:text-3xl text-slate-400 dark:text-slate-600 font-black tracking-tight font-['Poppins',sans-serif] select-none px-0.5">
            :
          </span>

          {/* Seconds */}
          <div className="min-w-[2ch] text-center text-2xl sm:text-3xl lg:text-[1.85rem] xl:text-4xl font-black tracking-tight font-['Poppins',sans-serif] text-blue-600 dark:text-blue-400 drop-shadow-[0_0_12px_rgba(59,130,246,0.3)]">
            {secondsStr}
          </div>
        </div>

        {/* AM / PM Indicator Badge (Upgraded Modern Geometric Font & Beveled Plate) */}
        <div className="px-2.5 py-1 rounded-lg bg-gradient-to-br from-blue-500/15 to-indigo-500/20 dark:from-blue-950/80 dark:to-indigo-950/70 border border-blue-300/80 dark:border-blue-700/60 text-blue-600 dark:text-blue-300 font-['Poppins',sans-serif] text-xs sm:text-sm font-black tracking-wider uppercase shadow-[0_2px_8px_rgba(59,130,246,0.15)] backdrop-blur-md shrink-0">
          {ampm}
        </div>
      </div>
    </SpatialCardPlate>
  );
});
CleanTimeWidget.displayName = 'CleanTimeWidget';

export interface CleanDateWidgetProps {
  className?: string;
  id?: string;
  variant?: 'header' | 'spatial';
  isHeaderDark?: boolean;
  shortDay?: boolean;
}

export const CleanDateWidget: React.FC<CleanDateWidgetProps> = React.memo(({
  className = '',
  id = 'clean-widget-date-block',
  variant = 'spatial',
  isHeaderDark = false,
  shortDay = false,
}) => {
  const [time, setTime] = useState<Date>(() => new Date());

  useEffect(() => {
    let intervalTimer: ReturnType<typeof setInterval> | null = null;
    let initialTimeout: ReturnType<typeof setTimeout> | null = null;

    // Strict Midnight Rollover alignment calculation:
    // Determine exact delta milliseconds until the next minute boundary to guarantee immediate date flipping without lag
    const alignToNextMinuteBoundary = () => {
      const now = new Date();
      const msUntilNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds();

      initialTimeout = setTimeout(() => {
        const syncIfDateChanged = () => {
          const current = new Date();
          setTime(prev =>
            prev.getFullYear() === current.getFullYear() &&
            prev.getMonth() === current.getMonth() &&
            prev.getDate() === current.getDate()
              ? prev
              : current
          );
        };
        syncIfDateChanged();
        // 60000ms (60 seconds) decoupled threshold interval loop for date primitives
        intervalTimer = setInterval(syncIfDateChanged, 60000);
      }, Math.max(0, msUntilNextMinute));
    };

    alignToNextMinuteBoundary();

    return () => {
      if (initialTimeout) clearTimeout(initialTimeout);
      if (intervalTimer) clearInterval(intervalTimer);
    };
  }, []);

  const currentDayName = daysEnglish[time.getDay()];
  const currentDayShort = daysShort[time.getDay()] || currentDayName.slice(0, 3);
  const currentDateNum = String(time.getDate()).padStart(2, '0');
  const currentMonthName = monthsShort[time.getMonth()];
  const currentYear = time.getFullYear();

  if (variant === 'header') {
    return (
      <div
        id={id}
        className={`chip-3d flex items-center h-[38px] sm:h-[42px] gap-1 sm:gap-1.5 px-2 sm:px-3 rounded-xl border select-none transition-all shrink-0 whitespace-nowrap text-xs sm:text-sm tracking-tight ${
          isHeaderDark
            ? 'bg-white/10 hover:bg-white/15 border-white/25 text-white shadow-xs'
            : 'bg-slate-100/90 dark:bg-slate-800/90 border-slate-200/90 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 shadow-xs'
        } ${className}`}
        title="Current Date"
      >
        <span className="whitespace-nowrap text-xs sm:text-sm tracking-tight font-['Poppins',sans-serif] font-bold inline-flex items-center">
          <span className={isHeaderDark ? 'text-indigo-200 font-extrabold mr-1 sm:mr-1.5' : 'text-indigo-600 dark:text-indigo-400 font-black mr-1 sm:mr-1.5'}>
            {shortDay ? (
              `${currentDayShort},`
            ) : (
              <>
                <span className="sm:hidden">{currentDayShort},</span>
                <span className="hidden sm:inline">{currentDayName},</span>
              </>
            )}
          </span>
          <span className={isHeaderDark ? 'text-white' : 'text-slate-900 dark:text-white'}>
            {time.getDate()} {currentMonthName} {currentYear}
          </span>
        </span>
      </div>
    );
  }

  return (
    <SpatialCardPlate
      id={id}
      theme="indigo"
      className={className}
    >
      <div className="flex items-center flex-nowrap gap-1.5 sm:gap-2 md:gap-2.5 text-slate-900 dark:text-white font-['Poppins',sans-serif] [font-variant-numeric:tabular-nums] antialiased whitespace-nowrap overflow-hidden w-full px-1">
        {/* Day Name */}
        <span className="text-xl sm:text-2xl lg:text-[1.65rem] xl:text-3xl font-black tracking-tight text-indigo-600 dark:text-indigo-400 drop-shadow-[0_0_12px_rgba(99,102,241,0.25)] shrink-0">
          {currentDayName}
        </span>

        {/* Date Number */}
        <span className="text-xl sm:text-2xl lg:text-[1.65rem] xl:text-3xl font-black tracking-tight text-slate-900 dark:text-white [font-variant-numeric:tabular-nums] drop-shadow-[0_1px_1px_rgba(0,0,0,0.04)] shrink-0">
          {currentDateNum}
        </span>

        {/* Month */}
        <span className="text-xl sm:text-2xl lg:text-[1.65rem] xl:text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100 shrink-0">
          {currentMonthName}
        </span>

        {/* Year */}
        <span className="text-xl sm:text-2xl lg:text-[1.65rem] xl:text-3xl font-black tracking-tight text-slate-900 dark:text-slate-200 [font-variant-numeric:tabular-nums] shrink-0">
          {currentYear}
        </span>
      </div>
    </SpatialCardPlate>
  );
}, (prevProps, nextProps) => (
  prevProps.className === nextProps.className &&
  prevProps.id === nextProps.id &&
  prevProps.variant === nextProps.variant &&
  prevProps.isHeaderDark === nextProps.isHeaderDark &&
  prevProps.shortDay === nextProps.shortDay
));
CleanDateWidget.displayName = 'CleanDateWidget';

export const CleanTimeDateWidget: React.FC<CleanTimeDateWidgetProps> = ({ 
  className = '',
  id = 'clean-time-date-widget'
}) => {
  return (
    <div 
      id={id}
      className={`w-full grid grid-cols-1 md:grid-cols-2 items-stretch gap-3.5 sm:gap-4 select-none ${className}`}
    >
      {/* ─── BLOCK 1: SPATIAL 3D TIME CARD ─── */}
      <CleanTimeWidget variant="spatial" id="clean-widget-time-block" />

      {/* ─── BLOCK 2: SPATIAL 3D DATE CARD ─── */}
      <CleanDateWidget id="clean-widget-date-block" />
    </div>
  );
};

export { CleanTimeWidget as TimeWidget, CleanDateWidget as DateWidget };
export default CleanTimeDateWidget;

