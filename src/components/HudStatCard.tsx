import React, { useState, useEffect } from 'react';
import { LucideIcon } from 'lucide-react';
import { OdometerNumber } from './OdometerNumber';
import { FlightProgressBar } from './FlightProgressBar';

export interface HudStatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  badge?: string;
  badgeColor?: 'blue' | 'emerald' | 'purple' | 'amber' | 'indigo' | 'cyan' | 'rose' | 'slate';
  icon: LucideIcon | React.ComponentType<{ className?: string }>;
  colorTheme?: 'blue' | 'emerald' | 'purple' | 'amber' | 'indigo' | 'cyan' | 'rose' | 'slate';
  dataGuide?: string;
  href?: string;
  onClick?: () => void;
  className?: string;
  isGolden?: boolean;
  showProgressBar?: boolean;
  progressBarColor?: string;
  useRawVector?: boolean;
}

export const HudStatCard: React.FC<HudStatCardProps> = ({
  title,
  value,
  subtitle,
  badge,
  badgeColor = 'blue',
  icon: IconComponent,
  colorTheme = 'blue',
  dataGuide,
  href,
  onClick,
  className = '',
  isGolden = false,
  showProgressBar = false,
  progressBarColor,
  useRawVector = false,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [progressFill, setProgressFill] = useState(false);

  useEffect(() => {
    setProgressFill(false);
    const timer = setTimeout(() => {
      setProgressFill(true);
    }, 50);
    return () => clearTimeout(timer);
  }, [value]);

  const colorThemes = {
    blue: {
      borderHover: 'hover:border-[#0B57D0]/50 dark:hover:border-[#A8C7FA]/50',
      iconWrap: 'bg-[#D3E3FD] text-[#0B57D0] dark:bg-[#004A77] dark:text-[#C2E7FF]',
      progress: 'bg-[#0B57D0] dark:bg-[#A8C7FA]',
    },
    emerald: {
      borderHover: 'hover:border-[#00897B]/50 dark:hover:border-teal-400/50',
      iconWrap: 'bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300',
      progress: 'bg-[#00897B] dark:bg-teal-400',
    },
    purple: {
      borderHover: 'hover:border-indigo-500/50 dark:hover:border-indigo-400/50',
      iconWrap: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300',
      progress: 'bg-indigo-600 dark:bg-indigo-400',
    },
    amber: {
      borderHover: 'hover:border-amber-500/50 dark:hover:border-amber-400/50',
      iconWrap: 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300',
      progress: 'bg-amber-600 dark:bg-amber-400',
    },
    indigo: {
      borderHover: 'hover:border-[#3949AB]/50 dark:hover:border-indigo-400/50',
      iconWrap: 'bg-[#E0E7FF] text-[#3949AB] dark:bg-indigo-950/80 dark:text-indigo-300',
      progress: 'bg-[#3949AB] dark:bg-indigo-400',
    },
    cyan: {
      borderHover: 'hover:border-cyan-500/50 dark:hover:border-cyan-400/50',
      iconWrap: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/80 dark:text-cyan-300',
      progress: 'bg-cyan-600 dark:bg-cyan-400',
    },
    rose: {
      borderHover: 'hover:border-rose-500/50 dark:hover:border-rose-400/50',
      iconWrap: 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300',
      progress: 'bg-rose-600 dark:bg-rose-400',
    },
    slate: {
      borderHover: 'hover:border-slate-400/60 dark:hover:border-slate-500/60',
      iconWrap: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      progress: 'bg-slate-600 dark:bg-slate-400',
    },
  };

  const theme = colorThemes[colorTheme] || colorThemes.blue;
  const containerClassName = `group relative overflow-hidden bg-[#F3F7FD] dark:bg-[#1B202B] rounded-[22px] !p-2.5 sm:!p-3 border border-[#DDE6F5] dark:border-[#293040] ${
    onClick || href ? `${theme.borderHover} hover:bg-[#EBF2FC] dark:hover:bg-[#222836] cursor-pointer` : ''
  } select-none transition-all duration-200 no-underline ${className}`;

  const cardInner = (
    <div className="relative z-10 flex justify-between items-center w-full h-full gap-2.5 sm:gap-3 !min-h-0 [&_div]:!mb-0 [&_div]:!mt-0">
      {/* Left: Text & Odometer content */}
      <div className="flex flex-col justify-start min-w-0 flex-1 space-y-0.5 sm:space-y-1 !min-h-0">
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 tracking-wide uppercase leading-tight">
          {title}
        </span>

        <div className="!pt-0 !mt-0 space-y-0.5 !min-h-0">
          <div className={`pb-0 !pb-0 text-2xl sm:text-3xl md:text-3xl lg:text-[1.85rem] xl:text-4xl font-bold tracking-tight leading-none [font-variant-numeric:tabular-nums] origin-left transition-transform !my-0 !pt-0 ${
            isGolden 
              ? 'text-[#041E49] dark:text-[#E2E8F0] font-extrabold'
              : 'text-slate-900 dark:text-white'
          }`}>
            <OdometerNumber value={value} duration={9000} />
          </div>

          {showProgressBar && (
            <FlightProgressBar
              percent={progressFill ? 100 : 0}
              size="md"
              barClassName={progressBarColor || theme.progress}
              trackClassName="bg-[#DCE6F5] dark:bg-[#2A3142]"
              transitionDurationMs={9000}
              transitionTimingFunction="cubic-bezier(0.1, 0.85, 0.25, 1)"
              className="!my-0.5"
              ariaLabel={`${title} progress`}
            />
          )}

          {subtitle && (
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 line-clamp-1 font-medium !mt-0 !mb-0 leading-tight">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Right: Clean Vector / Tonal Icon Container */}
      {useRawVector ? (
        <div
          className={`flex items-center justify-center transition-transform duration-200 shrink-0 ${
            isHovered ? 'scale-105' : 'scale-100'
          }`}
        >
          {IconComponent && <IconComponent className="w-10 h-10 sm:w-11 sm:h-11 drop-shadow-xs" />}
        </div>
      ) : (
        <div
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-[14px] flex items-center justify-center transition-transform duration-200 shrink-0 ${theme.iconWrap} ${
            isHovered ? 'scale-105' : 'scale-100'
          }`}
        >
          {IconComponent && <IconComponent className="w-5 h-5" />}
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        draggable={false}
        onClick={(e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) {
            return;
          }
          if (onClick) {
            e.preventDefault();
            onClick();
          }
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        data-guide={dataGuide}
        className={`block ${containerClassName}`}
      >
        {cardInner}
      </a>
    );
  }

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      data-guide={dataGuide}
      className={containerClassName}
    >
      {cardInner}
    </div>
  );
};

export default HudStatCard;

