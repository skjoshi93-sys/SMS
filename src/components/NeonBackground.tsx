import React, { useMemo, useEffect, useState } from 'react';

interface NeonBackgroundProps {
  activeColor?: 'blue' | 'violet' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'cyan';
  isLoginView?: boolean;
}

const THEME_ACCENTS: Record<string, { primary: string; secondary: string; ambient: string }> = {
  blue: { primary: '#3b82f6', secondary: '#6366f1', ambient: 'rgba(59, 130, 246, 0.15)' },
  violet: { primary: '#8b5cf6', secondary: '#a855f7', ambient: 'rgba(139, 92, 246, 0.15)' },
  emerald: { primary: '#10b981', secondary: '#059669', ambient: 'rgba(16, 185, 129, 0.15)' },
  amber: { primary: '#f59e0b', secondary: '#d97706', ambient: 'rgba(245, 158, 11, 0.15)' },
  rose: { primary: '#f43f5e', secondary: '#e11d48', ambient: 'rgba(244, 63, 94, 0.15)' },
  indigo: { primary: '#6366f1', secondary: '#4f46e5', ambient: 'rgba(99, 102, 241, 0.15)' },
  cyan: { primary: '#06b6d4', secondary: '#0891b2', ambient: 'rgba(6, 182, 212, 0.15)' },
};

const NeonBackground: React.FC<NeonBackgroundProps> = ({
  activeColor = 'blue',
  isLoginView = false,
}) => {
  const theme = THEME_ACCENTS[activeColor] || THEME_ACCENTS.blue;
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });
  const [isLoginDetected, setIsLoginDetected] = useState(isLoginView);

  useEffect(() => {
    // Detect login screen presence without altering any login code
    const isLoginScreen = isLoginView || !!document.querySelector('input[type="password"]');
    setIsLoginDetected(isLoginScreen);

    if (isLoginScreen) return;

    let rafId: number;
    const handleMouseMove = (e: MouseEvent) => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const x = (e.clientX / window.innerWidth) * 100;
        const y = (e.clientY / window.innerHeight) * 100;
        setMousePos({ x, y });
      });
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(rafId);
    };
  }, [isLoginView]);

  // 3D Spatial Depth Orbs for Login Branding Zone
  const depthOrbs = useMemo(() => {
    return [
      { id: 1, left: '6%', top: '12%', size: 68, dur: '18s', delay: '0s', zIndex: 1, opacity: 0.7 },
      { id: 2, left: '18%', top: '48%', size: 54, dur: '22s', delay: '3s', zIndex: 2, opacity: 0.6 },
      { id: 3, left: '32%', top: '22%', size: 78, dur: '16s', delay: '1.5s', zIndex: 1, opacity: 0.8 },
      { id: 4, left: '44%', top: '65%', size: 58, dur: '24s', delay: '4s', zIndex: 2, opacity: 0.65 },
      { id: 5, left: '12%', top: '78%', size: 72, dur: '20s', delay: '2s', zIndex: 1, opacity: 0.75 },
    ];
  }, []);

  // If login view, preserve exact original structure
  if (isLoginDetected) {
    return (
      <div className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden select-none">
        <style>{`
          @keyframes float-spatial-1 {
            0%, 100% { transform: translateY(0px) scale(1); opacity: 0.65; }
            50% { transform: translateY(-28px) scale(1.08); opacity: 0.85; }
          }
          @keyframes float-spatial-2 {
            0%, 100% { transform: translateY(0px) scale(1); opacity: 0.55; }
            50% { transform: translateY(24px) scale(0.94); opacity: 0.75; }
          }
          .anim-spatial-1 { animation: float-spatial-1 var(--dur, 18s) ease-in-out var(--delay, 0s) infinite; }
          .anim-spatial-2 { animation: float-spatial-2 var(--dur, 22s) ease-in-out var(--delay, 0s) infinite; }
        `}</style>
        <div 
          className="absolute -top-40 -left-40 w-[600px] h-[600px] rounded-full blur-[140px] opacity-40 dark:opacity-25 pointer-events-none"
          style={{ background: `radial-gradient(circle, ${theme.primary} 0%, transparent 70%)` }}
        />
        <div 
          className="absolute top-1/3 -right-40 w-[550px] h-[550px] rounded-full blur-[150px] opacity-35 dark:opacity-20 pointer-events-none"
          style={{ background: `radial-gradient(circle, ${theme.secondary} 0%, transparent 70%)` }}
        />
        <div 
          className="absolute -bottom-40 left-1/4 w-[650px] h-[650px] rounded-full blur-[160px] opacity-30 dark:opacity-15 pointer-events-none"
          style={{ background: `radial-gradient(circle, ${theme.primary} 0%, transparent 70%)` }}
        />
        <div 
          className="absolute inset-0 opacity-[0.025] dark:opacity-[0.04] pointer-events-none"
          style={{
            backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
            backgroundSize: '48px 48px',
            color: theme.primary
          }}
        />
        <div className="absolute top-0 bottom-0 left-0 w-full md:w-[55%] overflow-hidden pointer-events-none">
          {depthOrbs.map((orb, idx) => (
            <div
              key={`orb-${orb.id}`}
              className={`absolute rounded-full border border-white/50 dark:border-white/20 backdrop-blur-[3px] ${
                idx % 2 === 0 ? 'anim-spatial-1' : 'anim-spatial-2'
              }`}
              style={{
                left: orb.left,
                top: orb.top,
                width: `${orb.size}px`,
                height: `${orb.size}px`,
                background: `radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.7) 0%, ${theme.ambient} 65%, rgba(255, 255, 255, 0.02) 100%)`,
                boxShadow: `inset 0 2px 4px rgba(255, 255, 255, 0.6), inset 0 -2px 6px rgba(0, 0, 0, 0.15), 0 10px 25px -4px rgba(15, 23, 42, 0.15)`,
                '--dur': orb.dur,
                '--delay': orb.delay,
              } as React.CSSProperties}
            >
              <div className="absolute top-[14%] left-[16%] w-[28%] h-[16%] rounded-full bg-white/80 rotate-[-35deg] blur-[0.4px]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ══════ HIGH-END HOLOGRAPHIC DYNAMIC LIGHTING MESH FOR DASHBOARD ══════
  return (
    <div className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden select-none">
      {/* Dynamic Volumetric Ambient Nebulae */}
      <div 
        className="absolute -top-40 -left-40 w-[680px] h-[680px] rounded-full blur-[140px] opacity-25 dark:opacity-30 transition-all duration-700 pointer-events-none"
        style={{ background: `radial-gradient(circle, ${theme.primary} 0%, transparent 70%)` }}
      />
      <div 
        className="absolute top-1/4 -right-40 w-[600px] h-[600px] rounded-full blur-[150px] opacity-20 dark:opacity-25 transition-all duration-700 pointer-events-none"
        style={{ background: `radial-gradient(circle, ${theme.secondary} 0%, transparent 70%)` }}
      />
      <div 
        className="absolute -bottom-40 left-1/3 w-[700px] h-[700px] rounded-full blur-[160px] opacity-20 dark:opacity-20 transition-all duration-700 pointer-events-none"
        style={{ background: `radial-gradient(circle, ${theme.primary} 0%, transparent 70%)` }}
      />

      {/* Real-time Cursor Flashlight Lighting Beam */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-300"
        style={{
          background: `radial-gradient(750px circle at ${mousePos.x}% ${mousePos.y}%, rgba(59, 130, 246, 0.08), rgba(99, 102, 241, 0.03) 40%, transparent 80%)`,
        }}
      />

      {/* Cybernetic Holographic Coordinate Grid Overlay */}
      <div 
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.055] transition-opacity duration-500 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(to right, ${theme.primary} 1px, transparent 1px),
            linear-gradient(to bottom, ${theme.primary} 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px',
        }}
      />

      {/* Glowing Intersection Coordinate Nodes */}
      <div 
        className="absolute inset-0 opacity-[0.06] dark:opacity-[0.12] transition-opacity duration-500 pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(circle 1.5px at center, ${theme.primary} 100%, transparent 100%)`,
          backgroundSize: '40px 40px',
        }}
      />

      {/* Subtle Perspective Cyber Horizon Glow at Top */}
      <div
        className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-blue-500/40 to-transparent pointer-events-none"
      />
    </div>
  );
};

export default NeonBackground;

