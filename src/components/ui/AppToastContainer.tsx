"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";
import {
  dismissAppToast,
  showAppToast,
  subscribeAppToast,
  type AppToastItem,
  type AppToastType,
} from "@/lib/app-toast";

const ICON_MAP: Record<AppToastType, React.ReactNode> = {
  success: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
  error: <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />,
  warning: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />,
  info: <Info className="w-4 h-4 text-purple-300 shrink-0" />,
};

const BORDER_MAP: Record<AppToastType, string> = {
  success: "border-emerald-500/25",
  error: "border-rose-500/25",
  warning: "border-amber-500/25",
  info: "border-white/12",
};

/**
 * Convenience React hook for triggering and dismissing the global bottom-right toast.
 */
export function useAppToast() {
  return {
    showToast: showAppToast,
    dismissToast: dismissAppToast,
  };
}

/**
 * Isolated pathname observer wrapped in Suspense so root layout prerendering
 * with Cache Components (`cacheComponents: true`) never suspends on dynamic params.
 */
function ToastRouteWatcher({
  onPathnameChange,
}: {
  onPathnameChange: (pathname: string) => void;
}) {
  const pathname = usePathname();
  const prevPathnameRef = useRef<string>(pathname);

  useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;
    onPathnameChange(pathname);
  }, [pathname, onPathnameChange]);

  return null;
}

/**
 * Global single-slot floating toast renderer anchored at bottom-right.
 * Mounted once in the root layout so timers survive page transitions cleanly.
 */
export default function AppToastContainer() {
  const [toast, setToast] = useState<AppToastItem | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeToastRef = useRef<AppToastItem | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return subscribeAppToast((nextToast) => {
      activeToastRef.current = nextToast;
      setToast(nextToast);
      clearTimer();

      if (nextToast) {
        timerRef.current = setTimeout(() => {
          dismissAppToast();
        }, nextToast.durationMs);
      }
    });
  }, [clearTimer]);

  // Prevent stale pre-navigation toasts from lingering across route changes
  const handlePathnameChange = useCallback(() => {
    const current = activeToastRef.current;
    if (!current) return;

    const ageMs = Date.now() - current.createdAt;
    if (ageMs > 700) {
      clearTimer();
      dismissAppToast();
      return;
    }

    // Fresh navigation toast (e.g. "Membuka galeri..."): shorten to auto-dismiss cleanly
    clearTimer();
    timerRef.current = setTimeout(() => {
      dismissAppToast();
    }, 1500);
  }, [clearTimer]);

  useEffect(() => clearTimer, [clearTimer]);

  return (
    <>
      <Suspense fallback={null}>
        <ToastRouteWatcher onPathnameChange={handlePathnameChange} />
      </Suspense>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[150] pointer-events-none max-w-[360px] w-[calc(100vw-2.5rem)] sm:w-auto"
        >
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl bg-[#13121b]/95 backdrop-blur-md border ${BORDER_MAP[toast.type]} text-zinc-100 shadow-[0_12px_30px_-8px_rgba(0,0,0,0.65)] transition-all duration-200`}
          >
            <div className="mt-0.5">{ICON_MAP[toast.type]}</div>

            <div className="min-w-0 flex-1">
              {toast.title && (
                <p className="text-[11px] font-semibold tracking-wide text-white leading-snug mb-0.5">
                  {toast.title}
                </p>
              )}
              <p className="text-xs font-medium text-zinc-200 leading-relaxed break-words">
                {toast.message}
              </p>
            </div>

            <button
              type="button"
              onClick={dismissAppToast}
              aria-label="Tutup notifikasi"
              className="mt-0.5 p-0.5 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-white/5 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
