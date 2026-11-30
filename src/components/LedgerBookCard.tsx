import React, { useState } from 'react';
import { Eye, Printer, Layers } from 'lucide-react';
import { Student, StudentRegister } from '../types';
import { LedgerBookVector } from './EducationalVectors';

interface LedgerBookCardProps {
  register: StudentRegister;
  assignedStudents: Student[];
  onView: (register: StudentRegister) => void;
  onPrint: (students: Student[], name: string) => void;
  onConfigure?: (register: StudentRegister) => void;
  href?: string;
  className?: string;
}

// Sophisticated matte-glass HUD palette configurations for the 6 registers
const REGISTER_HUD_PALETTES: Record<number, {
  primary: string;
  accent: string;
  glow: string;
  badge: string;
  ringGradient: string;
}> = {
  1: {
    primary: '#1d4ed8',
    accent: '#3b82f6',
    glow: 'rgba(59, 130, 246, 0.45)',
    badge: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-400/30',
    ringGradient: 'from-blue-600 via-indigo-500 to-sky-400',
  },
  2: {
    primary: '#047857',
    accent: '#10b981',
    glow: 'rgba(16, 185, 129, 0.45)',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/30',
    ringGradient: 'from-emerald-600 via-teal-500 to-green-400',
  },
  3: {
    primary: '#be123c',
    accent: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.45)',
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-400/30',
    ringGradient: 'from-rose-600 via-pink-500 to-red-400',
  },
  4: {
    primary: '#4338ca',
    accent: '#6366f1',
    glow: 'rgba(99, 102, 241, 0.45)',
    badge: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-400/30',
    ringGradient: 'from-indigo-600 via-purple-500 to-blue-400',
  },
  5: {
    primary: '#b45309',
    accent: '#f59e0b',
    glow: 'rgba(245, 158, 11, 0.45)',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/30',
    ringGradient: 'from-amber-600 via-orange-500 to-yellow-400',
  },
  6: {
    primary: '#0f766e',
    accent: '#14b8a6',
    glow: 'rgba(20, 184, 166, 0.45)',
    badge: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-400/30',
    ringGradient: 'from-teal-600 via-cyan-500 to-emerald-400',
  },
};

export const LedgerBookCard: React.FC<LedgerBookCardProps> = ({
  register,
  assignedStudents,
  onView,
  onPrint,
  href,
  className = '',
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [cursorPos, setCursorPos] = useState({ x: 50, y: 50 });

  const regNum = register.registerNumber || parseInt(register.id.replace(/\D/g, ''), 10) || 1;
  const palette = REGISTER_HUD_PALETTES[regNum] || REGISTER_HUD_PALETTES[1];

  const formatScholar = (val: number) => String(val || 0).padStart(3, '0');
  const isCurrentRunning = register.scholarTo >= 99999;
  const scholarNumbers = register.scholarFrom > 0
    ? `${formatScholar(register.scholarFrom)} – ${isCurrentRunning ? 'Running' : formatScholar(register.scholarTo)}`
    : '001 – 000';

  const registerTitle = register.name || `Admission Register ${regNum}`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setCursorPos({ x, y });
  };

  return (
    <div
      role="article"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setCursorPos({ x: 50, y: 50 });
      }}
      onMouseMove={handleMouseMove}
      className={`group relative overflow-hidden rounded-[22px] p-5 border border-[#DDE6F5] dark:border-[#293040] hover:border-[#0B57D0]/50 dark:hover:border-[#A8C7FA]/50 bg-[#F3F7FD] dark:bg-[#1B202B] hover:bg-[#EBF2FC] dark:hover:bg-[#222836] flex flex-col justify-between h-full select-none transition-all duration-200 hover:-translate-y-0.5 ${className}`}
    >
      {/* Top Status & Core Index Indicator */}
      <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Reg. {String(regNum).padStart(2, '0')}
        </span>
        <span className={`text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full border ${palette.badge}`}>
          {isCurrentRunning ? 'Active · Running' : 'Archive · Bound'}
        </span>
      </div>

      {/* Modern Realistic Ledger Vector & Title */}
      {href ? (
        <a
          href={href}
          draggable={false}
          className="relative z-10 flex flex-col items-center justify-center my-2 cursor-pointer no-underline"
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) {
              return;
            }
            e.preventDefault();
            onView(register);
          }}
          title={`View ${registerTitle}`}
        >
          <div
            className="relative w-20 h-20 rounded-full p-1 transition-transform duration-200 group-hover:scale-105 shadow-md bg-white dark:bg-slate-800"
            style={{
              boxShadow: `0 6px 18px -6px ${palette.glow}`,
              border: `2px solid ${palette.accent}`,
            }}
          >
            <LedgerBookVector isActive={isCurrentRunning} className="w-full h-full" />
          </div>

          <h3 className="mt-3 text-sm sm:text-base font-bold tracking-tight text-[#041E49] dark:text-white text-center leading-snug group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA] transition-colors">
            {registerTitle}
          </h3>
        </a>
      ) : (
        <div
          className="relative z-10 flex flex-col items-center justify-center my-2 cursor-pointer"
          onClick={() => onView(register)}
          title={`View ${registerTitle}`}
        >
          <div
            className="relative w-20 h-20 rounded-full p-1 transition-transform duration-200 group-hover:scale-105 shadow-md bg-white dark:bg-slate-800"
            style={{
              boxShadow: `0 6px 18px -6px ${palette.glow}`,
              border: `2px solid ${palette.accent}`,
            }}
          >
            <LedgerBookVector isActive={isCurrentRunning} className="w-full h-full" />
          </div>

          <h3 className="mt-3 text-sm sm:text-base font-bold tracking-tight text-[#041E49] dark:text-white text-center leading-snug group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA] transition-colors">
            {registerTitle}
          </h3>
        </div>
      )}

      {/* Material 3 Tonal Scholar Range Plate */}
      <div className="relative z-10 my-3 p-2.5 rounded-2xl bg-white dark:bg-[#141822] border border-[#DDE6F5] dark:border-[#293040]">
        <div className="flex items-center justify-between text-[10.5px] font-mono">
          <span className="text-slate-500 dark:text-slate-400 font-semibold tracking-wider">SCHOLAR RANGE:</span>
          <span className="font-bold text-slate-900 dark:text-white tracking-tight [font-variant-numeric:tabular-nums]">{scholarNumbers}</span>
        </div>
      </div>

      {/* Enrolled Students Count */}
      <div className="relative z-10 flex items-center justify-between px-1 mb-3 text-xs font-mono">
        <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-slate-400" />
          Enrolled:
        </span>
        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border [font-variant-numeric:tabular-nums] ${palette.badge}`}>
          {assignedStudents.length} Students
        </span>
      </div>

      {/* Bottom Action Buttons: Material 3 Pill Buttons */}
      <div className="relative z-10 pt-3 border-t border-[#DDE6F5] dark:border-[#293040] grid grid-cols-2 gap-2">
        {href ? (
          <a
            href={href}
            draggable={false}
            onClick={(e) => {
              e.stopPropagation();
              if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) {
                return;
              }
              e.preventDefault();
              onView(register);
            }}
            className="w-full py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer bg-[#0B57D0] hover:bg-[#0842A0] text-white active:scale-95 transition-all no-underline"
            title="Inspect register records"
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Inspect</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onView(register);
            }}
            className="w-full py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer bg-[#0B57D0] hover:bg-[#0842A0] text-white active:scale-95 transition-all"
            title="Inspect register records"
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Inspect</span>
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPrint(assignedStudents, registerTitle);
          }}
          className="w-full py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer bg-[#E2EBF8] hover:bg-[#D3E3FD] dark:bg-[#252C3D] dark:hover:bg-[#2F384D] text-[#041E49] dark:text-slate-200 active:scale-95 transition-all"
          title="Print admission register"
        >
          <Printer className="w-3.5 h-3.5 shrink-0" />
          <span>Print</span>
        </button>
      </div>
    </div>
  );
};

export default LedgerBookCard;

