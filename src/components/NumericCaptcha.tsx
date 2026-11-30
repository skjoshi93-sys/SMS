import React, { useState, useEffect, useRef, useCallback } from 'react';
import { RefreshCw, CheckCircle2, ShieldCheck, AlertCircle } from 'lucide-react';

export interface NumericCaptchaProps {
  challengeCode: string;
  value: string;
  onChange: (val: string) => void;
  onRefresh: () => void;
  onSuccess?: (verifiedCode: string) => void;
  isSubmitting?: boolean;
  disabled?: boolean;
}

export type CaptchaPhase = 
  | 'idle'             // Normal 4 input cells
  | 'accepted'         // 0-160ms: 4 digits turn emerald/green
  | 'orbit_forming'    // 160-520ms: digits move to 90° circular orbit
  | 'orbit_rotating'   // 520-1120ms: orbit rotates & cards visibly tilt
  | 'collapsing'       // 1120-1520ms: cards converge to center and shrink
  | 'compact_square'   // 1520-1780ms: tiny rotating green square at center
  | 'expanding'        // 1780-2200ms: square expands, nested rounded-square rings & particles expand
  | 'completed'        // 2200-2750ms: checkmark appears inside green square, "✓ CAPTCHA Verified" revealed
  | 'auto_submitted';  // 2750ms+: automatic sign-in triggered

export const generateRandomNumericCaptcha = (): string => {
  // Generate strictly 4 random numeric digits 0-9 (leading 1-9)
  const d1 = Math.floor(Math.random() * 9) + 1;
  const d2 = Math.floor(Math.random() * 10);
  const d3 = Math.floor(Math.random() * 10);
  const d4 = Math.floor(Math.random() * 10);
  return `${d1}${d2}${d3}${d4}`;
};

export const NumericCaptcha: React.FC<NumericCaptchaProps> = ({
  challengeCode,
  value,
  onChange,
  onRefresh,
  onSuccess,
  isSubmitting = false,
  disabled = false,
}) => {
  const [digits, setDigits] = useState<string[]>(['', '', '', '']);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [phase, setPhase] = useState<CaptchaPhase>('idle');
  const [hasError, setHasError] = useState(false);
  
  const timeoutsRef = useRef<number[]>([]);
  const hasTriggeredSuccessRef = useRef(false);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  const inputRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null)
  ];

  const clearAllTimeouts = useCallback(() => {
    timeoutsRef.current.forEach((t) => window.clearTimeout(t));
    timeoutsRef.current = [];
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearAllTimeouts();
    };
  }, [clearAllTimeouts]);

  // Synchronize internal digits with external value & reset if value cleared in idle state
  useEffect(() => {
    if (hasTriggeredSuccessRef.current) return;
    const clean = (value || '').replace(/\D/g, '').slice(0, 4);
    const newDigits = ['', '', '', ''];
    for (let i = 0; i < 4; i++) {
      newDigits[i] = clean[i] || '';
    }
    setDigits(newDigits);

    if (!clean && phase === 'idle') {
      clearAllTimeouts();
      setPhase('idle');
      setHasError(false);
      hasTriggeredSuccessRef.current = false;
    }
  }, [value, clearAllTimeouts, phase]);

  // Handle challenge code change -> full reset only when code actually changes
  useEffect(() => {
    clearAllTimeouts();
    setPhase('idle');
    setHasError(false);
    hasTriggeredSuccessRef.current = false;
    setDigits(['', '', '', '']);
  }, [challengeCode, clearAllTimeouts]);

  // Start the instant success sequence - ultra-fast direct login
  const startSuccessSequence = useCallback((validCode: string) => {
    if (hasTriggeredSuccessRef.current) return;
    clearAllTimeouts();
    hasTriggeredSuccessRef.current = true;
    setHasError(false);

    // Instant emerald visual confirmation
    setPhase('accepted');

    // Trigger instant login directly within 80ms without keeping user waiting
    const t = window.setTimeout(() => {
      setPhase('completed');
      onSuccessRef.current?.(validCode);
    }, 80);
    timeoutsRef.current.push(t);
  }, [clearAllTimeouts]);

  // Validation checker on digit changes
  const checkValidation = useCallback((newDigits: string[]) => {
    const fullCode = newDigits.join('');
    if (fullCode.length === 4) {
      if (fullCode === challengeCode) {
        if (!hasTriggeredSuccessRef.current) {
          startSuccessSequence(fullCode);
        }
      } else {
        setHasError(true);
        // Clear digits on error after a brief shake so user can retry
        const errTimer = window.setTimeout(() => {
          setHasError(false);
          setDigits(['', '', '', '']);
          onChange('');
          inputRefs[0].current?.focus();
          setFocusedIndex(0);
        }, 650);
        timeoutsRef.current.push(errTimer);
      }
    } else {
      setHasError(false);
    }
  }, [challengeCode, startSuccessSequence, onChange]);

  const handleCellChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    if (phase !== 'idle' || disabled || isSubmitting) return;

    const rawVal = e.target.value;
    const onlyDigits = rawVal.replace(/\D/g, '');

    if (!onlyDigits) {
      const nextDigits = [...digits];
      nextDigits[index] = '';
      setDigits(nextDigits);
      onChange(nextDigits.join(''));
      return;
    }

    if (onlyDigits.length === 1) {
      const nextDigits = [...digits];
      nextDigits[index] = onlyDigits;
      setDigits(nextDigits);
      const combined = nextDigits.join('');
      onChange(combined);

      if (index < 3) {
        inputRefs[index + 1].current?.focus();
        setFocusedIndex(index + 1);
      }

      checkValidation(nextDigits);
    } else {
      // Multiple digits entered (e.g. paste or autofill)
      const cleanChars = onlyDigits.slice(0, 4).split('');
      const nextDigits = [...digits];
      cleanChars.forEach((ch, idx) => {
        if (index + idx < 4) {
          nextDigits[index + idx] = ch;
        }
      });
      setDigits(nextDigits);
      const combined = nextDigits.join('');
      onChange(combined);

      const nextFocus = Math.min(3, index + cleanChars.length);
      inputRefs[nextFocus].current?.focus();
      setFocusedIndex(nextFocus);

      checkValidation(nextDigits);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (phase !== 'idle' || disabled || isSubmitting) return;

    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        e.preventDefault();
        const nextDigits = [...digits];
        nextDigits[index - 1] = '';
        setDigits(nextDigits);
        onChange(nextDigits.join(''));
        inputRefs[index - 1].current?.focus();
        setFocusedIndex(index - 1);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs[index - 1].current?.focus();
      setFocusedIndex(index - 1);
    } else if (e.key === 'ArrowRight' && index < 3) {
      e.preventDefault();
      inputRefs[index + 1].current?.focus();
      setFocusedIndex(index + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (phase !== 'idle' || disabled || isSubmitting) return;
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text');
    const cleanNumbers = pastedData.replace(/\D/g, '').slice(0, 4);

    if (cleanNumbers) {
      const nextDigits = ['', '', '', ''];
      for (let i = 0; i < cleanNumbers.length; i++) {
        nextDigits[i] = cleanNumbers[i];
      }
      setDigits(nextDigits);
      onChange(nextDigits.join(''));

      const focusIdx = Math.min(3, cleanNumbers.length === 4 ? 3 : cleanNumbers.length);
      inputRefs[focusIdx].current?.focus();
      setFocusedIndex(focusIdx);

      checkValidation(nextDigits);
    }
  };

  const handleRefreshClick = () => {
    clearAllTimeouts();
    setPhase('idle');
    setHasError(false);
    hasTriggeredSuccessRef.current = false;
    setDigits(['', '', '', '']);
    onChange('');
    onRefresh();
    setTimeout(() => {
      inputRefs[0].current?.focus();
      setFocusedIndex(0);
    }, 50);
  };

  const isVerified = phase === 'completed' || phase === 'auto_submitted' || phase === 'expanding';

  return (
    <div className="space-y-3 pt-1 select-none" aria-label="Security CAPTCHA verification section">
      {/* Label & Security Challenge Header */}
      <div className="flex items-center justify-between">
        <label htmlFor="captcha-digit-cell-0" className="block text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          4-Digit Verification Code
        </label>
        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
          Numeric Only (0-9)
        </span>
      </div>

      {/* Challenge Display Box with Refresh */}
      <div className="flex items-center gap-2">
        <div 
          id="captcha-challenge-box"
          className="flex-1 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-900 border border-indigo-500/30 rounded-2xl py-2.5 px-4 flex items-center justify-center gap-3 select-none relative overflow-hidden shadow-inner shadow-black/40"
        >
          {/* Noise watermark */}
          <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#6366f1_1px,transparent_1px)] [background-size:10px_10px] pointer-events-none" />
          <div className="absolute inset-x-0 top-1/2 h-[1px] bg-gradient-to-r from-transparent via-indigo-500/40 to-transparent -rotate-3 pointer-events-none" />

          {/* 4 Generated Numeric Digits Display */}
          <div className="flex items-center justify-center gap-3 z-10" aria-label={`CAPTCHA Code: ${challengeCode}`}>
            {challengeCode.split('').map((digit, idx) => (
              <span
                key={idx}
                className="w-8 h-8 rounded-xl bg-slate-800/90 border border-indigo-400/40 flex items-center justify-center text-lg font-black text-indigo-200 tracking-wider shadow-md select-none"
                style={{
                  fontFamily: 'monospace',
                  transform: `rotate(${((idx % 2 === 0 ? 1 : -1) * (idx + 1) * 2.5)}deg) translateY(${idx % 2 === 0 ? -1 : 1}px)`
                }}
              >
                {digit}
              </span>
            ))}
          </div>
        </div>

        <button
          type="button"
          id="refresh-captcha-btn"
          onClick={handleRefreshClick}
          disabled={isSubmitting || phase !== 'idle'}
          title="Refresh 4-Digit Security Code"
          aria-label="Refresh Security Code"
          className="p-2.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-xl transition-transform hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
        >
          <RefreshCw className={`w-4 h-4 ${isSubmitting ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Interactive Verification Stage Canvas */}
      <div className="relative pt-1 flex flex-col items-center justify-center min-h-[130px] bg-slate-100/70 dark:bg-slate-950/40 rounded-2xl border border-slate-200 dark:border-slate-800/60 p-3 overflow-hidden">
        
        {/* ====================================================================
            STAGE A: NORMAL INPUT / INITIAL GREEN TRANSITION
            ==================================================================== */}
        {phase === 'idle' || phase === 'accepted' ? (
          <div className={`w-full flex flex-col items-center gap-2 ${hasError ? 'captcha-shake' : ''}`}>
            <div className="w-full flex items-center justify-center gap-2.5">
              {[0, 1, 2, 3].map((index) => {
                const isFocused = focusedIndex === index;
                const hasVal = Boolean(digits[index]);
                const isAccepted = phase === 'accepted';

                return (
                  <div
                    key={index}
                    className="relative flex-1 max-w-[58px]"
                  >
                    <input
                      ref={inputRefs[index]}
                      id={`captcha-digit-cell-${index}`}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={1}
                      disabled={disabled || isSubmitting || isAccepted}
                      value={digits[index]}
                      onChange={(e) => handleCellChange(index, e)}
                      onKeyDown={(e) => handleKeyDown(index, e)}
                      onPaste={handlePaste}
                      onFocus={() => setFocusedIndex(index)}
                      onBlur={() => setFocusedIndex(null)}
                      placeholder="•"
                      aria-label={`CAPTCHA Digit ${index + 1}`}
                      className={`w-full h-11 text-center text-lg font-black rounded-xl transition-all duration-200 outline-none select-all ${
                        isAccepted
                          ? 'bg-emerald-50 dark:bg-slate-850 text-emerald-600 dark:text-emerald-300 font-mono border-2 border-emerald-500 shadow-[0_0_18px_rgba(16,185,129,0.5)] scale-105'
                          : hasError
                          ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-300 border-2 border-rose-500 shadow-[0_0_14px_rgba(244,63,94,0.4)]'
                          : isFocused
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono shadow-[0_0_16px_rgba(59,130,246,0.35)] border-2 border-blue-500 relative z-10'
                          : hasVal
                          ? 'bg-white dark:bg-slate-800/90 text-blue-700 dark:text-indigo-200 border-2 border-blue-400 dark:border-indigo-400/40 shadow-xs'
                          : 'bg-white/90 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border border-slate-300 dark:border-slate-700/60 hover:border-slate-400 shadow-2xs'
                      }`}
                    />

                    {/* Luminous Active Focus Ring Indicator */}
                    {isFocused && !isAccepted && (
                      <div className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-purple-500/30 via-pink-500/30 to-indigo-500/30 blur-sm pointer-events-none -z-10" />
                    )}
                  </div>
                );
              })}
            </div>

            {hasError && (
              <div 
                role="alert"
                className="flex items-center gap-1.5 text-rose-400 text-[11px] font-bold mt-1 animate-in fade-in"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Code mismatch! Please enter the exact 4 digits.</span>
              </div>
            )}
          </div>
        ) : null}

        {/* ====================================================================
            STAGE B: CIRCULAR ORBIT FORMATION & ROTATION (with Card Tilt & Collapse)
            ==================================================================== */}
        {phase === 'orbit_forming' || phase === 'orbit_rotating' || phase === 'collapsing' ? (
          <div className="relative w-36 h-36 flex items-center justify-center">
            {/* Circular guide rings behind the digits */}
            <div className={`absolute inset-1 rounded-full border border-emerald-500/25 pointer-events-none transition-opacity duration-300 ${phase === 'collapsing' ? 'opacity-0 scale-75' : 'opacity-100'}`} />
            <div className={`absolute inset-4 rounded-full border border-dashed border-teal-400/30 pointer-events-none transition-opacity duration-300 ${phase === 'collapsing' ? 'opacity-0 scale-75' : 'opacity-100'}`} />

            {/* Central Glowing Dot */}
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.95)] z-20" />

            {/* Orbit Container with 4 Positioned Digit Cards */}
            <div className={`absolute inset-0 flex items-center justify-center ${phase === 'orbit_rotating' ? 'captcha-orbit-spinning' : ''}`}>
              
              {/* Digit 0 - Top (0 deg) */}
              <div 
                className="absolute transition-all duration-300 ease-out"
                style={{
                  transform: phase === 'collapsing' 
                    ? 'translate(0px, 0px) scale(0.25)' 
                    : 'translate(0px, -46px) scale(1)',
                  opacity: phase === 'collapsing' ? 0 : 1,
                }}
              >
                <div className={`w-8 h-8 rounded-xl bg-slate-900/95 border border-emerald-400 text-emerald-300 font-mono font-black text-sm flex items-center justify-center shadow-[0_0_14px_rgba(16,185,129,0.45)] ${phase === 'orbit_rotating' ? 'captcha-card-tilt-0' : ''}`}>
                  {digits[0]}
                </div>
              </div>

              {/* Digit 1 - Right (90 deg) */}
              <div 
                className="absolute transition-all duration-300 ease-out"
                style={{
                  transform: phase === 'collapsing' 
                    ? 'translate(0px, 0px) scale(0.25)' 
                    : 'translate(46px, 0px) scale(1)',
                  opacity: phase === 'collapsing' ? 0 : 1,
                }}
              >
                <div className={`w-8 h-8 rounded-xl bg-slate-900/95 border border-emerald-400 text-emerald-300 font-mono font-black text-sm flex items-center justify-center shadow-[0_0_14px_rgba(16,185,129,0.45)] ${phase === 'orbit_rotating' ? 'captcha-card-tilt-1' : ''}`}>
                  {digits[1]}
                </div>
              </div>

              {/* Digit 2 - Bottom (180 deg) */}
              <div 
                className="absolute transition-all duration-300 ease-out"
                style={{
                  transform: phase === 'collapsing' 
                    ? 'translate(0px, 0px) scale(0.25)' 
                    : 'translate(0px, 46px) scale(1)',
                  opacity: phase === 'collapsing' ? 0 : 1,
                }}
              >
                <div className={`w-8 h-8 rounded-xl bg-slate-900/95 border border-emerald-400 text-emerald-300 font-mono font-black text-sm flex items-center justify-center shadow-[0_0_14px_rgba(16,185,129,0.45)] ${phase === 'orbit_rotating' ? 'captcha-card-tilt-2' : ''}`}>
                  {digits[2]}
                </div>
              </div>

              {/* Digit 3 - Left (270 deg) */}
              <div 
                className="absolute transition-all duration-300 ease-out"
                style={{
                  transform: phase === 'collapsing' 
                    ? 'translate(0px, 0px) scale(0.25)' 
                    : 'translate(-46px, 0px) scale(1)',
                  opacity: phase === 'collapsing' ? 0 : 1,
                }}
              >
                <div className={`w-8 h-8 rounded-xl bg-slate-900/95 border border-emerald-400 text-emerald-300 font-mono font-black text-sm flex items-center justify-center shadow-[0_0_14px_rgba(16,185,129,0.45)] ${phase === 'orbit_rotating' ? 'captcha-card-tilt-3' : ''}`}>
                  {digits[3]}
                </div>
              </div>

            </div>
          </div>
        ) : null}

        {/* ====================================================================
            STAGE C: COMPACT ROTATING SQUARE (Post Collapse Node)
            ==================================================================== */}
        {phase === 'compact_square' ? (
          <div className="relative w-36 h-36 flex items-center justify-center">
            <div className="w-5 h-5 rounded-md bg-gradient-to-tr from-emerald-400 via-teal-300 to-emerald-500 shadow-[0_0_20px_rgba(45,212,191,0.9)] captcha-compact-square" />
          </div>
        ) : null}

        {/* ====================================================================
            STAGE D: SUCCESS EXPANSION (Nested Rounded-Square Rings, Particles & Checkmark)
            ==================================================================== */}
        {phase === 'expanding' || phase === 'completed' || phase === 'auto_submitted' ? (
          <div 
            className="relative w-full py-1 flex flex-col items-center justify-center"
            role="status"
            aria-live="polite"
          >
            {/* Container for Concentric Rounded-Square Rings & Checkmark Container */}
            <div className="relative w-36 h-36 flex items-center justify-center">
              
              {/* Outer Nested Rounded-Square Ring 3 */}
              <div className="absolute w-36 h-36 rounded-3xl border border-emerald-500/20 pointer-events-none captcha-nested-ring-3" />

              {/* Outer Nested Rounded-Square Ring 2 */}
              <div className="absolute w-28 h-28 rounded-3xl border border-teal-400/40 pointer-events-none captcha-nested-ring-2" />

              {/* Inner Nested Rounded-Square Ring 1 */}
              <div className="absolute w-20 h-20 rounded-2xl border border-emerald-400/60 pointer-events-none captcha-nested-ring-1" />

              {/* Subtle Glowing Particles scattered around perimeter */}
              <div className="absolute -top-1 left-7 w-1.5 h-1.5 rounded-full bg-teal-300 shadow-[0_0_8px_rgba(45,212,191,0.9)] captcha-particle" style={{ ['--p-tx' as any]: '2px', ['--p-ty' as any]: '-3px' }} />
              <div className="absolute top-6 -right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] captcha-particle" style={{ ['--p-tx' as any]: '-3px', ['--p-ty' as any]: '2px', animationDelay: '0.4s' }} />
              <div className="absolute -bottom-1 right-8 w-1.5 h-1.5 rounded-full bg-teal-300 shadow-[0_0_8px_rgba(45,212,191,0.9)] captcha-particle" style={{ ['--p-tx' as any]: '-2px', ['--p-ty' as any]: '3px', animationDelay: '0.8s' }} />
              <div className="absolute bottom-6 -left-1 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] captcha-particle" style={{ ['--p-tx' as any]: '3px', ['--p-ty' as any]: '-2px', animationDelay: '1.2s' }} />

              {/* Central Luminous Green/Teal Success Rounded-Square */}
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-850 to-slate-900 border-2 border-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.55)] flex items-center justify-center z-20 captcha-success-square-main">
                {phase === 'completed' || phase === 'auto_submitted' ? (
                  <svg 
                    className="w-7 h-7 text-emerald-400" 
                    viewBox="0 0 24 24" 
                    fill="none" 
                    stroke="currentColor" 
                    strokeWidth="3.5" 
                    strokeLinecap="round" 
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" className="captcha-check-stroke" />
                  </svg>
                ) : (
                  <div className="w-3 h-3 rounded-sm bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)] animate-pulse" />
                )}
              </div>
            </div>

            {/* Success Confirmation Text Revealed in Completed Stage */}
            {(phase === 'completed' || phase === 'auto_submitted') && (
              <div className="mt-2 flex flex-col items-center gap-1 text-center animate-in fade-in zoom-in duration-300">
                <span className="text-xs font-black text-emerald-400 tracking-wide flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  ✓ CAPTCHA Verified
                </span>
                <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                  <RefreshCw className="w-3 h-3 text-blue-400 animate-spin" />
                  <span>Signing in…</span>
                </span>
              </div>
            )}
          </div>
        ) : null}

      </div>
    </div>
  );
};

export default NumericCaptcha;
