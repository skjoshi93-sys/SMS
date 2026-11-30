import React, { ReactNode, useState } from 'react';
import { LucideIcon, Sparkles } from 'lucide-react';

interface HudActionTileProps {
  title: string;
  description: string;
  badge?: string;
  badgeIcon?: LucideIcon | React.ComponentType<{ className?: string }>;
  badgeColor?: 'blue' | 'emerald' | 'purple' | 'amber' | 'indigo' | 'cyan' | 'rose' | 'slate';
  vectorGraphic: ReactNode;
  href?: string;
  onClick: () => void;
  colorGradient?: string;
  dataGuide?: string;
  className?: string;
}

export const HudActionTile: React.FC<HudActionTileProps> = ({
  title,
  description,
  badgeIcon: BadgeIconComponent,
  badgeColor = 'blue',
  vectorGraphic,
  href,
  onClick,
  dataGuide,
  className = '',
}) => {
  const [isHovered, setIsHovered] = useState(false);

  const colorThemes = {
    blue: {
      borderHover: 'hover:border-[#0B57D0]/50 dark:hover:border-[#A8C7FA]/50',
      badgeWrap: 'bg-[#D3E3FD] text-[#0B57D0] dark:bg-[#004A77] dark:text-[#C2E7FF]',
    },
    indigo: {
      borderHover: 'hover:border-[#3949AB]/50 dark:hover:border-indigo-400/50',
      badgeWrap: 'bg-[#E0E7FF] text-[#3949AB] dark:bg-indigo-950/80 dark:text-indigo-300',
    },
    cyan: {
      borderHover: 'hover:border-[#00897B]/50 dark:hover:border-teal-400/50',
      badgeWrap: 'bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300',
    },
    emerald: {
      borderHover: 'hover:border-emerald-500/50 dark:hover:border-emerald-400/50',
      badgeWrap: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300',
    },
    amber: {
      borderHover: 'hover:border-amber-500/50 dark:hover:border-amber-400/50',
      badgeWrap: 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300',
    },
    purple: {
      borderHover: 'hover:border-purple-500/50 dark:hover:border-purple-400/50',
      badgeWrap: 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300',
    },
    rose: {
      borderHover: 'hover:border-rose-500/50 dark:hover:border-rose-400/50',
      badgeWrap: 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300',
    },
    slate: {
      borderHover: 'hover:border-slate-400/60 dark:hover:border-slate-500/60',
      badgeWrap: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    },
  };

  const theme = colorThemes[badgeColor] || colorThemes.blue;
  const tileClassName = `group relative overflow-hidden bg-[#F3F7FD] dark:bg-[#1B202B] hover:bg-[#EBF2FC] dark:hover:bg-[#222836] rounded-[22px] p-5 sm:p-6 border border-[#DDE6F5] dark:border-[#293040] ${
    theme.borderHover
  } cursor-pointer flex flex-col justify-between h-full select-none transition-all duration-200 hover:-translate-y-0.5 no-underline ${className}`;

  const tileContent = (
    <div className="relative z-10 flex flex-col justify-between h-full">
      {/* Top Row: Clean Realistic Vector Medallion */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className={`relative rounded-full transition-transform duration-200 shrink-0 ${
          isHovered ? 'scale-105' : 'scale-100'
        }`}>
          {vectorGraphic}
        </div>
      </div>

      {/* Action Title & Description */}
      <div className="space-y-1.5 mt-auto">
        <h4 className="text-sm sm:text-base font-bold text-[#041E49] dark:text-white group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA] transition-colors tracking-tight leading-snug">
          {title}
        </h4>
        <p className="text-xs sm:text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
          {description}
        </p>
      </div>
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
          e.preventDefault();
          onClick();
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        data-guide={dataGuide}
        className={tileClassName}
      >
        {tileContent}
      </a>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      data-guide={dataGuide}
      className={tileClassName}
    >
      {tileContent}
    </div>
  );
};

export default HudActionTile;
