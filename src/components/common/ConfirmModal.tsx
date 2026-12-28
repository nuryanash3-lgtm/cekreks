'use client';

import React, { useEffect, useId } from 'react';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';

export type ConfirmModalVariant = 'danger' | 'warning' | 'primary';

export interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  loadingText?: string;
  isLoading?: boolean;
  variant?: ConfirmModalVariant;
  icon?: React.ReactNode;
  closeAriaLabel?: string;
}

const VARIANT_STYLES: Record<
  ConfirmModalVariant,
  {
    border: string;
    shadow: string;
    iconBox: string;
    confirmButton: string;
  }
> = {
  danger: {
    border: 'border-rose-500/30',
    shadow: 'shadow-[0_0_40px_rgba(244,63,94,0.2)]',
    iconBox: 'bg-rose-500/20 border-rose-500/40 text-rose-400',
    confirmButton:
      'bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 shadow-[0_0_15px_rgba(244,63,94,0.35)]',
  },
  warning: {
    border: 'border-amber-500/30',
    shadow: 'shadow-[0_0_40px_rgba(245,158,11,0.2)]',
    iconBox: 'bg-amber-500/20 border-amber-500/40 text-amber-400',
    confirmButton:
      'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-[0_0_15px_rgba(245,158,11,0.35)]',
  },
  primary: {
    border: 'border-purple-500/30',
    shadow: 'shadow-[0_0_40px_rgba(168,85,247,0.2)]',
    iconBox: 'bg-purple-500/20 border-purple-500/40 text-purple-400',
    confirmButton:
      'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-[0_0_15px_rgba(168,85,247,0.35)]',
  },
};

export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  subtitle,
  children,
  confirmText = 'Konfirmasi',
  cancelText = 'Batal',
  loadingText = 'Memproses...',
  isLoading = false,
  variant = 'danger',
  icon,
  closeAriaLabel = 'Tutup modal',
}: ConfirmModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isLoading) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const styles = VARIANT_STYLES[variant];
  const resolvedIcon =
    icon ??
    (variant === 'danger' ? (
      <Trash2 className="w-5 h-5" />
    ) : (
      <AlertTriangle className="w-5 h-5" />
    ));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={() => {
        if (!isLoading) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`bg-[#0d0b14] border ${styles.border} w-full max-w-md rounded-2xl p-6 ${styles.shadow} relative`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between pb-4 mb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${styles.iconBox}`}
            >
              {resolvedIcon}
            </div>
            <div>
              <h3
                id={titleId}
                className="text-base font-extrabold tracking-wide text-white"
              >
                {title}
              </h3>
              {subtitle ? (
                <p className="text-[11px] text-gray-400">{subtitle}</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            disabled={isLoading}
            aria-label={closeAriaLabel}
            onClick={onClose}
            className="text-gray-400 hover:text-white transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-gray-300 leading-relaxed mb-6">
          {children}
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="px-5 py-2.5 text-xs font-bold uppercase bg-[#13111c] border border-white/10 hover:border-white/30 rounded-xl text-gray-300 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold uppercase text-white rounded-xl transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${styles.confirmButton}`}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{loadingText}</span>
              </>
            ) : (
              <span>{confirmText}</span>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
