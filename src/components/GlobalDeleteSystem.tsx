import React, { useEffect, useState, useRef, createContext, useContext, useCallback } from 'react';
import { RotateCcw, Trash2, CheckCircle2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export interface PendingDeleteRecord {
  id: string | number;
  itemName: string;
  itemType?: string;
  onUndo: () => Promise<void> | void;
  onPermanentCommit?: () => Promise<void> | void;
  timeoutMs?: number;
  timestamp: number;
}

interface FlyingParticleState {
  id: string | number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

interface DeleteContextType {
  activePendingDelete: PendingDeleteRecord | null;
  deletingItemIds: Set<string | number>;
  requestAnimatedDelete: (params: {
    id: string | number;
    itemName: string;
    itemType?: string;
    elementRefOrId?: HTMLElement | string | null;
    onExecuteDelete: () => Promise<void> | void;
    onUndo?: () => Promise<void> | void;
    onPermanentCommit?: () => Promise<void> | void;
    timeoutMs?: number;
  }) => Promise<void>;
  cancelPendingDelete: (executeUndo?: boolean) => Promise<void>;
  isItemDeleting: (id: string | number) => boolean;
}

const DeleteContext = createContext<DeleteContextType | null>(null);

export const useGlobalDelete = () => {
  const context = useContext(DeleteContext);
  if (!context) {
    throw new Error('useGlobalDelete must be used within a GlobalDeleteProvider');
  }
  return context;
};

export const GlobalDeleteProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePendingDelete, setActivePendingDelete] = useState<PendingDeleteRecord | null>(null);
  const [deletingItemIds, setDeletingItemIds] = useState<Set<string | number>>(new Set());
  const [remainingSeconds, setRemainingSeconds] = useState<number>(6);
  const [progressRatio, setProgressRatio] = useState<number>(1);
  const [flyingParticle, setFlyingParticle] = useState<FlyingParticleState | null>(null);
  const [isTrashBouncing, setIsTrashBouncing] = useState(false);

  const timerRef = useRef<any>(null);
  const intervalRef = useRef<any>(null);

  // Check if reduced motion is preferred
  const isReducedMotion = typeof window !== 'undefined' && 
    window.matchMedia && 
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const clearCurrentTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const finalizePreviousDelete = useCallback(async (previous: PendingDeleteRecord) => {
    try {
      if (previous.onPermanentCommit) {
        await previous.onPermanentCommit();
      }
    } catch (e) {
      console.error('Error in permanent commit of delete:', e);
    }
  }, []);

  const cancelPendingDelete = useCallback(async (executeUndo: boolean = true) => {
    const current = activePendingDelete;
    clearCurrentTimer();
    setActivePendingDelete(null);

    if (current) {
      if (executeUndo) {
        try {
          await current.onUndo();
        } catch (e) {
          console.error('Failed to execute undo restore:', e);
        }
      } else {
        await finalizePreviousDelete(current);
      }
    }
  }, [activePendingDelete, clearCurrentTimer, finalizePreviousDelete]);

  const requestAnimatedDelete = useCallback(async ({
    id,
    itemName,
    itemType,
    elementRefOrId,
    onExecuteDelete,
    onUndo,
    onPermanentCommit,
    timeoutMs = 6000
  }: {
    id: string | number;
    itemName: string;
    itemType?: string;
    elementRefOrId?: HTMLElement | string | null;
    onExecuteDelete: () => Promise<void> | void;
    onUndo: () => Promise<void> | void;
    onPermanentCommit?: () => Promise<void> | void;
    timeoutMs?: number;
  }) => {
    // Prevent duplicate trigger for same ID
    if (deletingItemIds.has(id)) return;

    // If an active toast is currently pending, commit it first
    if (activePendingDelete) {
      await finalizePreviousDelete(activePendingDelete);
      clearCurrentTimer();
    }

    // 1. Lock item interaction
    setDeletingItemIds(prev => new Set([...prev, id]));

    // 2. Find target DOM element if available
    let el: HTMLElement | null = null;
    if (typeof elementRefOrId === 'string') {
      el = document.getElementById(elementRefOrId) || document.querySelector(`[data-delete-target="${elementRefOrId}"]`);
    } else if (elementRefOrId instanceof HTMLElement) {
      el = elementRefOrId;
    } else {
      el = document.querySelector(`[data-delete-id="${id}"]`) as HTMLElement;
    }

    if (el && !isReducedMotion) {
      const rect = el.getBoundingClientRect();
      const startX = rect.left + rect.width / 2;
      const startY = rect.top + rect.height / 2;

      // Find trash destination or default to bottom center/right
      const trashEl = document.querySelector('[data-trash-target]') || 
                      document.getElementById('sidebar-trash-indicator') || 
                      document.getElementById('global-trash-target');
      
      let targetX = window.innerWidth / 2;
      let targetY = window.innerHeight - 50;

      if (trashEl) {
        const trashRect = trashEl.getBoundingClientRect();
        targetX = trashRect.left + trashRect.width / 2;
        targetY = trashRect.top + trashRect.height / 2;
      }

      // Step 1: Subtle Red/Pink Destructive Highlight (120ms)
      el.classList.add('item-delete-highlight');
      await new Promise(r => setTimeout(r, 120));

      if (el) {
        el.classList.remove('item-delete-highlight');
        // Step 2: Target Compresses Physically
        el.classList.add('item-delete-compress');
      }

      // Step 3: Spawn small light/white compressed glowing object
      setFlyingParticle({
        id,
        startX,
        startY,
        targetX,
        targetY
      });

      // Step 4: Particle flies in curved physics trajectory (380ms)
      await new Promise(r => setTimeout(r, 380));

      // Step 5: Trash receives object with bounce/settle
      setFlyingParticle(null);
      setIsTrashBouncing(true);
      if (trashEl) {
        trashEl.classList.add('trash-receive-active');
      }

      await new Promise(r => setTimeout(r, 180));
      setIsTrashBouncing(false);
      if (trashEl) {
        trashEl.classList.remove('trash-receive-active');
      }
    } else if (el) {
      // Reduced motion fast fade
      el.classList.add('item-delete-compress');
      await new Promise(r => setTimeout(r, 180));
    }

    // 3. Execute data deletion logic
    try {
      await onExecuteDelete();
    } catch (err) {
      console.error('Error during onExecuteDelete:', err);
    } finally {
      setDeletingItemIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (el) {
        el.classList.remove('item-delete-highlight', 'item-delete-compress');
      }
    }

    // 4. Register new active pending delete record & start undo countdown
    const record: PendingDeleteRecord = {
      id,
      itemName,
      itemType,
      onUndo,
      onPermanentCommit,
      timeoutMs,
      timestamp: Date.now()
    };

    setActivePendingDelete(record);
    setRemainingSeconds(Math.ceil(timeoutMs / 1000));
    setProgressRatio(1);

    const startTime = Date.now();
    intervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, timeoutMs - elapsed);
      setRemainingSeconds(Math.ceil(remaining / 1000));
      setProgressRatio(Math.max(0, remaining / timeoutMs));

      if (remaining <= 0) {
        clearCurrentTimer();
        finalizePreviousDelete(record);
        setActivePendingDelete(null);
      }
    }, 100);

    timerRef.current = setTimeout(() => {
      clearCurrentTimer();
      finalizePreviousDelete(record);
      setActivePendingDelete(null);
    }, timeoutMs);
  }, [deletingItemIds, activePendingDelete, isReducedMotion, finalizePreviousDelete, clearCurrentTimer]);

  const isItemDeleting = useCallback((id: string | number) => {
    return deletingItemIds.has(id);
  }, [deletingItemIds]);

  return (
    <DeleteContext.Provider
      value={{
        activePendingDelete,
        deletingItemIds,
        requestAnimatedDelete,
        cancelPendingDelete,
        isItemDeleting
      }}
    >
      {children}

      {/* FLYING PHYSICS COMPRESSED OBJECT OVERLAY */}
      {flyingParticle && (
        <motion.div
          key={`flying-${flyingParticle.id}`}
          initial={{
            left: flyingParticle.startX,
            top: flyingParticle.startY,
            scale: 0.9,
            opacity: 1,
            x: '-50%',
            y: '-50%'
          }}
          animate={{
            left: [
              flyingParticle.startX,
              flyingParticle.startX + (flyingParticle.targetX - flyingParticle.startX) * 0.45,
              flyingParticle.targetX
            ],
            top: [
              flyingParticle.startY,
              Math.min(flyingParticle.startY, flyingParticle.targetY) - 35, // Physics arc curve
              flyingParticle.targetY
            ],
            scale: [0.9, 0.65, 0.25],
            opacity: [1, 0.95, 0.4]
          }}
          transition={{
            duration: 0.38,
            ease: [0.25, 0.1, 0.25, 1]
          }}
          className="fixed pointer-events-none z-[10000] w-5 h-5 rounded-full bg-white shadow-[0_0_16px_rgba(255,255,255,1),0_0_24px_rgba(244,63,94,0.85)] border border-rose-300 flex items-center justify-center"
        >
          <div className="w-2 h-2 rounded-full bg-rose-400" />
        </motion.div>
      )}

      {/* GLOBAL FLOATING DELETED / UNDO TOAST SNACKBAR */}
      <AnimatePresence>
        {activePendingDelete && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-3 px-4 py-2.5 sm:px-5 sm:py-3 rounded-2xl bg-slate-900/95 dark:bg-slate-950/95 text-white border border-slate-700/80 shadow-2xl shadow-black/80 backdrop-blur-xl max-w-[92vw] sm:max-w-md w-auto select-none transition-transform ${isTrashBouncing ? 'trash-receive-active' : ''}`}
            role="status"
            aria-live="polite"
          >
            {/* Red Dot / Destructive Status Icon */}
            <div className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)] shrink-0 animate-pulse" />

            {/* Message Body with actual item name */}
            <div className="flex-1 min-w-0 pr-2">
              <p className="text-xs sm:text-sm font-bold text-slate-200 truncate">
                Deleted <span className="text-white font-extrabold underline decoration-rose-500/50 underline-offset-2">{activePendingDelete.itemName}</span>
              </p>
            </div>

            {/* Undo Button with Dynamic Circular Progress Timer Ring */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="global-undo-delete-btn"
                onClick={() => cancelPendingDelete(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 hover:text-rose-200 border border-rose-500/40 rounded-xl text-xs font-black transition-all hover:scale-105 active:scale-95 cursor-pointer"
                title="Undo deletion and restore item"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>

              {/* Circular Progress Timer Ring ◯ */}
              <div className="relative w-7 h-7 flex items-center justify-center shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 28 28">
                  {/* Background Track Ring */}
                  <circle
                    cx="14"
                    cy="14"
                    r="10"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    className="text-slate-700/60"
                  />
                  {/* Depleting Circular Ring */}
                  <circle
                    cx="14"
                    cy="14"
                    r="10"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeDasharray={2 * Math.PI * 10}
                    strokeDashoffset={(1 - progressRatio) * (2 * Math.PI * 10)}
                    strokeLinecap="round"
                    className="text-rose-400 transition-all duration-100 ease-linear"
                  />
                </svg>
                <span className="absolute text-[10px] font-black text-slate-300 font-mono">
                  {remainingSeconds}
                </span>
              </div>

              {/* Quick Dismiss Button */}
              <button
                type="button"
                onClick={() => cancelPendingDelete(false)}
                className="p-1 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition-colors"
                title="Dismiss and delete permanently"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </DeleteContext.Provider>
  );
};
