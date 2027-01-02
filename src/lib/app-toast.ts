export type AppToastType = "info" | "success" | "warning" | "error";

export interface AppToastOptions {
  message: string;
  title?: string;
  type?: AppToastType;
  durationMs?: number;
}

export interface AppToastItem {
  id: number;
  message: string;
  title?: string;
  type: AppToastType;
  durationMs: number;
  createdAt: number;
}

type ToastListener = (toast: AppToastItem | null) => void;

const DEFAULT_DURATION_MS = 2800;

let seq = 0;
let currentToast: AppToastItem | null = null;
const listeners = new Set<ToastListener>();

function emitToast(next: AppToastItem | null) {
  currentToast = next;
  for (const listener of listeners) {
    listener(next);
  }
}

/**
 * Displays a single floating notification at the bottom-right corner,
 * replacing any previous toast to prevent stacked duplicates.
 */
export function showAppToast(
  input: string | AppToastOptions,
  typeOverride?: AppToastType
): void {
  const normalized: AppToastOptions =
    typeof input === "string"
      ? { message: input, type: typeOverride ?? "info" }
      : {
          ...input,
          type: typeOverride ?? input.type ?? "info",
        };

  const message = normalized.message.trim();
  if (!message) return;

  seq += 1;
  const durationMs =
    typeof normalized.durationMs === "number" && normalized.durationMs > 0
      ? normalized.durationMs
      : DEFAULT_DURATION_MS;

  emitToast({
    id: seq,
    message,
    title: normalized.title?.trim() || undefined,
    type: normalized.type ?? "info",
    durationMs,
    createdAt: Date.now(),
  });
}

/**
 * Dismisses the currently visible floating notification, if any.
 */
export function dismissAppToast(): void {
  if (!currentToast) return;
  emitToast(null);
}

/**
 * Subscribes to active toast state updates; immediately emits current value.
 */
export function subscribeAppToast(listener: ToastListener): () => void {
  listeners.add(listener);
  listener(currentToast);
  return () => {
    listeners.delete(listener);
  };
}
