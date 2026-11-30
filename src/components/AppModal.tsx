import React, { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';

/**
 * PERMANENT GLOBAL MODAL ARCHITECTURE RULE:
 * -----------------------------------------------------------------------------
 * 1. EVERY popup, dialog, form modal, and confirmation tab across this entire
 *    application MUST use `<AppModal>` or `<AppConfirmModal>` (or the canonical
 *    `.modal-ceiling-overlay` + `.modal-ceiling-plate` classes).
 * 2. NEVER write ad-hoc `fixed inset-0 ... flex items-center justify-center` for
 *    dialog/confirmation popups inside page/tab components.
 * 3. By default (`portal = true`), `<AppModal>` renders via `createPortal` into
 *    `document.body` so desktop GPU transforms (`transform: translateZ(0)` on
 *    `#root`, `#app-layout-root`, `<main>`) and `<main>`'s `z-10` stacking
 *    context NEVER trap, clip, or misalign the popup relative to the viewport.
 * 4. All popups dock uniformly from the top ceiling (`top: 40px`) with the
 *    standard `.modal-ceiling-overlay` backdrop and `.modal-ceiling-plate` frame.
 * 5. Only print-preview sheet modals (`#tc-modal-overlay`, `#student-profile-modal-overlay`,
 *    `#register-preview-modal-overlay`) pass `portal={false}` + `printable={true}`
 *    so `@media print` rules in `src/index.css` continue to target them inside `#root`.
 */

const openModalCloseStack: Array<{ id: string; onClose?: () => void }> = [];

export interface AppModalProps {
  isOpen: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  id?: string;
  plateId?: string;
  zIndexClass?: string;
  maxWidthClass?: string;
  overlayClassName?: string;
  plateClassName?: string;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  portal?: boolean;
  printable?: boolean;
  ariaLabel?: string;
}

export const AppModal: React.FC<AppModalProps> = ({
  isOpen,
  onClose,
  children,
  id,
  plateId,
  zIndexClass = 'z-[9995]',
  maxWidthClass = 'max-w-md',
  overlayClassName = '',
  plateClassName = '',
  closeOnBackdrop = true,
  closeOnEscape = true,
  portal = true,
  printable = false,
  ariaLabel,
}) => {
  const modalUid = useId();

  useEffect(() => {
    if (!isOpen) return;

    const entry = { id: modalUid, onClose: closeOnEscape ? onClose : undefined };
    openModalCloseStack.push(entry);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const top = openModalCloseStack[openModalCloseStack.length - 1];
      if (top && top.id === modalUid && top.onClose) {
        e.preventDefault();
        top.onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const idx = openModalCloseStack.findIndex((item) => item.id === modalUid);
      if (idx !== -1) openModalCloseStack.splice(idx, 1);
    };
  }, [isOpen, modalUid, onClose, closeOnEscape]);

  if (!isOpen) return null;

  const content = (
    <div
      id={id}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={closeOnBackdrop && onClose ? onClose : undefined}
      className={`modal-ceiling-overlay ${printable ? '' : 'no-print'} ${zIndexClass} ${overlayClassName}`.trim()}
    >
      <div
        id={plateId}
        onClick={(e) => e.stopPropagation()}
        className={`modal-ceiling-plate w-full ${maxWidthClass} ${plateClassName}`.trim()}
      >
        {children}
      </div>
    </div>
  );

  if (portal && typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }

  return content;
};

export type AppConfirmTone = 'danger' | 'warning' | 'emerald' | 'info';

export interface AppConfirmModalProps {
  isOpen: boolean;
  title: React.ReactNode;
  message: React.ReactNode;
  icon?: React.ReactNode;
  tone?: AppConfirmTone;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmIcon?: React.ReactNode;
  isLoading?: boolean;
  zIndexClass?: string;
  maxWidthClass?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

const TONE_STYLES: Record<
  AppConfirmTone,
  { iconBox: string; confirmBtn: string }
> = {
  danger: {
    iconBox:
      'bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60',
    confirmBtn:
      'bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-500/20',
  },
  warning: {
    iconBox:
      'bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60',
    confirmBtn:
      'bg-amber-600 hover:bg-amber-700 text-white shadow-sm shadow-amber-500/20',
  },
  emerald: {
    iconBox:
      'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60',
    confirmBtn:
      'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-500/20',
  },
  info: {
    iconBox:
      'bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60',
    confirmBtn:
      'bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-500/20',
  },
};

export const AppConfirmModal: React.FC<AppConfirmModalProps> = ({
  isOpen,
  title,
  message,
  icon,
  tone = 'warning',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmIcon,
  isLoading = false,
  zIndexClass = 'z-[9998]',
  maxWidthClass = 'max-w-md',
  onConfirm,
  onCancel,
}) => {
  const styles = TONE_STYLES[tone];

  return (
    <AppModal
      isOpen={isOpen}
      onClose={isLoading ? undefined : onCancel}
      closeOnBackdrop={!isLoading}
      closeOnEscape={!isLoading}
      zIndexClass={zIndexClass}
      maxWidthClass={maxWidthClass}
      plateClassName="p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-start gap-3.5">
        {icon && (
          <div className={`p-2.5 rounded-2xl shrink-0 ${styles.iconBox}`}>
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-snug">
            {title}
          </h3>
          <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {message}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-800">
        <button
          type="button"
          disabled={isLoading}
          onClick={onCancel}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer transition disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={isLoading}
          onClick={onConfirm}
          className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 ${styles.confirmBtn}`}
        >
          {confirmIcon}
          <span>{confirmLabel}</span>
        </button>
      </div>
    </AppModal>
  );
};

export default AppModal;
