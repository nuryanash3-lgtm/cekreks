import {
  agentFetch,
  captureOriginalDslrBlob,
  listAgentCameras,
  normalizeAgentUrl,
} from "./agent-client";
import type {
  CameraProvider,
  CameraSource,
  CapturedPhotoResult,
} from "./types";

export interface AgentDslrProviderOptions {
  agentUrl: string;
  token: string;
  cameraId: string;
  mirror?: boolean;
  filterCss?: string;
  rotationDeg?: number;
  cropLive?: boolean;
  onFirstFrame?: () => void;
  onStatusChange?: (status: "connecting" | "streaming" | "reconnecting" | "error", detail?: string) => void;
}

/**
 * Talks exclusively to `Cekreks Camera Agent` on `127.0.0.1` for DSLR
 * discovery, WebSocket live view onto `<canvas>` (with HTTP frame polling
 * fallback), and full-resolution shutter capture without webcam fallback.
 */
export class AgentDslrProvider implements CameraProvider {
  private options: AgentDslrProviderOptions;
  private canvasElement: HTMLCanvasElement | null = null;
  private ws: WebSocket | null = null;
  private stopped = true;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pollActive = false;
  private pausedForCapture = false;
  private hasReceivedFrame = false;

  constructor(options: AgentDslrProviderOptions) {
    this.options = options;
  }

  updateOptions(next: Partial<AgentDslrProviderOptions>): void {
    this.options = { ...this.options, ...next };
  }

  setPausedForCapture(paused: boolean): void {
    this.pausedForCapture = paused;
  }

  async list(): Promise<CameraSource[]> {
    return listAgentCameras(this.options.agentUrl, this.options.token);
  }

  private buildWsUrl(): string {
    const base = normalizeAgentUrl(this.options.agentUrl);
    const parsed = new URL(base);
    const wsProto = parsed.protocol === "https:" ? "wss:" : "ws:";
    const cam = encodeURIComponent(this.options.cameraId || "");
    return `${wsProto}//${parsed.host}/v1/preview?camera=${cam}`;
  }

  private async drawFrameBlobToCanvas(blob: Blob): Promise<void> {
    const canvas = this.canvasElement;
    if (!canvas || this.stopped || this.pausedForCapture) return;

    const bitmap = await createImageBitmap(blob);
    try {
      if (this.stopped || this.pausedForCapture || !this.canvasElement) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(
        320,
        Math.round(rect.width > 0 ? rect.width : bitmap.width)
      );
      const targetH = Math.max(
        240,
        Math.round(rect.height > 0 ? rect.height : bitmap.height)
      );

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const bmpAspect = bitmap.width / Math.max(1, bitmap.height);
      const canvasAspect = targetW / Math.max(1, targetH);
      const useCover = this.options.cropLive ?? true;

      let drawW = targetW;
      let drawH = targetH;
      if (useCover) {
        if (bmpAspect > canvasAspect) {
          drawH = targetH;
          drawW = targetH * bmpAspect;
        } else {
          drawW = targetW;
          drawH = targetW / bmpAspect;
        }
      } else {
        if (bmpAspect > canvasAspect) {
          drawW = targetW;
          drawH = targetW / bmpAspect;
        } else {
          drawH = targetH;
          drawW = targetH * bmpAspect;
        }
      }

      ctx.save();
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.translate(targetW / 2, targetH / 2);
      if (this.options.rotationDeg) {
        ctx.rotate((this.options.rotationDeg * Math.PI) / 180);
      }
      if (this.options.mirror) {
        ctx.scale(-1, 1);
      }
      if (this.options.filterCss && this.options.filterCss !== "none") {
        ctx.filter = this.options.filterCss;
      }
      ctx.drawImage(bitmap, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      if (!this.hasReceivedFrame) {
        this.hasReceivedFrame = true;
        this.options.onStatusChange?.("streaming");
        this.options.onFirstFrame?.();
      }
    } finally {
      bitmap.close();
    }
  }

  private startHttpPollingFallback(): void {
    if (this.pollActive || this.stopped) return;
    this.pollActive = true;
    const base = normalizeAgentUrl(this.options.agentUrl);
    const cam = encodeURIComponent(this.options.cameraId || "");

    const pollLoop = async () => {
      while (this.pollActive && !this.stopped) {
        if (!this.pausedForCapture) {
          try {
            const res = await agentFetch(
              `${base}/v1/preview/frame?camera=${cam}`,
              {
                headers: { Authorization: `Bearer ${this.options.token}` },
                signal: AbortSignal.timeout(2500),
              }
            );
            if (res.ok) {
              const blob = await res.blob();
              if (blob.size > 0) {
                await this.drawFrameBlobToCanvas(blob);
              }
            }
          } catch {
            // Keep polling quietly while fallback is active
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    };

    void pollLoop();
  }

  private connectWebSocket(): void {
    if (this.stopped) return;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.options.onStatusChange?.(
      this.reconnectAttempts > 0 ? "reconnecting" : "connecting"
    );

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.buildWsUrl());
    } catch {
      this.startHttpPollingFallback();
      return;
    }

    ws.binaryType = "blob";
    this.ws = ws;
    let openedAndAuthed = false;
    let renderingFrame = false;

    ws.onopen = () => {
      if (this.stopped) {
        ws.close();
        return;
      }
      ws.send(JSON.stringify({ token: this.options.token }));
    };

    ws.onmessage = (event) => {
      if (this.stopped) return;

      if (typeof event.data === "string") {
        try {
          const msg = JSON.parse(event.data) as {
            ok?: boolean;
            type?: string;
            code?: string;
            message?: string;
          };
          if (msg.ok && msg.type === "ready") {
            openedAndAuthed = true;
            this.reconnectAttempts = 0;
          } else if (msg.ok === false) {
            this.options.onStatusChange?.(
              "error",
              msg.message || "Autentikasi preview DSLR ditolak."
            );
          }
        } catch {
          // Ignore malformed control message
        }
        return;
      }

      if (event.data instanceof Blob && !renderingFrame && !this.pausedForCapture) {
        renderingFrame = true;
        void this.drawFrameBlobToCanvas(event.data)
          .catch(() => {})
          .finally(() => {
            renderingFrame = false;
          });
      }
    };

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
      }
      if (this.stopped) return;

      this.reconnectAttempts += 1;
      if (!openedAndAuthed && this.reconnectAttempts >= 2) {
        // Fallback to HTTP frame polling if WebSocket to loopback fails
        this.startHttpPollingFallback();
        return;
      }

      const backoffMs = Math.min(5000, 500 * Math.pow(2, this.reconnectAttempts - 1));
      this.reconnectTimer = setTimeout(() => {
        this.connectWebSocket();
      }, backoffMs);
    };

    ws.onerror = () => {
      // Handled in onclose
    };
  }

  async startPreview(target: HTMLVideoElement | HTMLCanvasElement): Promise<void> {
    if (!(target instanceof HTMLCanvasElement)) {
      throw new Error("AgentDslrProvider memerlukan elemen <canvas>.");
    }
    this.stopPreview();
    this.stopped = false;
    this.hasReceivedFrame = false;
    this.reconnectAttempts = 0;
    this.canvasElement = target;
    this.connectWebSocket();
  }

  stopPreview(): void {
    this.stopped = true;
    this.pollActive = false;
    this.pausedForCapture = false;
    this.hasReceivedFrame = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }
  }

  async capture(): Promise<CapturedPhotoResult> {
    this.pausedForCapture = true;
    try {
      const result = await captureOriginalDslrBlob({
        agentUrl: this.options.agentUrl,
        token: this.options.token,
        cameraId: this.options.cameraId,
      });
      return {
        blob: result.blob,
        width: result.width,
        height: result.height,
        source: "dslr",
        photoId: result.photoId,
      };
    } finally {
      this.pausedForCapture = false;
    }
  }
}
