import type {
  CameraProvider,
  CameraSource,
  CapturedPhotoResult,
} from "./types";

export interface WebcamProviderOptions {
  deviceId?: string;
  filterCss?: string;
  mirror?: boolean;
  targetAspect?: number;
  onFallbackDevice?: () => void;
  onActiveDeviceId?: (deviceId: string) => void;
}

/**
 * Wraps the existing browser `getUserMedia` / `enumerateDevices` flow without
 * altering webcam / Iriun / HDMI UVC capture card behavior.
 */
export class WebcamProvider implements CameraProvider {
  private mediaStream: MediaStream | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private options: WebcamProviderOptions;

  constructor(options: WebcamProviderOptions = {}) {
    this.options = options;
  }

  updateOptions(next: Partial<WebcamProviderOptions>): void {
    this.options = { ...this.options, ...next };
  }

  async list(requestPermissionIfNeeded = false): Promise<CameraSource[]> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return [];
    }

    let allDevices = await navigator.mediaDevices.enumerateDevices();
    let videoInputs = allDevices.filter((d) => d.kind === "videoinput");
    let selectable = videoInputs.filter((d) => Boolean(d.deviceId));

    const needsPermission =
      selectable.length === 0 || selectable.every((d) => !d.label);

    if (
      requestPermissionIfNeeded &&
      needsPermission &&
      !this.mediaStream &&
      navigator.mediaDevices?.getUserMedia
    ) {
      const tempStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
      tempStream.getTracks().forEach((t) => t.stop());
      allDevices = await navigator.mediaDevices.enumerateDevices();
      videoInputs = allDevices.filter((d) => d.kind === "videoinput");
      selectable = videoInputs.filter((d) => Boolean(d.deviceId));
    }

    return selectable.map((d, idx) => ({
      id: `webcam:${d.deviceId}`,
      rawId: d.deviceId,
      label: d.label || `Kamera ${idx + 1}`,
      kind: "webcam" as const,
      connected: true,
    }));
  }

  async startPreview(target: HTMLVideoElement | HTMLCanvasElement): Promise<void> {
    if (!(target instanceof HTMLVideoElement)) {
      throw new Error("WebcamProvider memerlukan elemen <video>.");
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw new Error(
        "Akses kamera diblokir browser (wajib buka lewat https:// atau http://localhost)."
      );
    }

    this.stopPreview();
    this.videoElement = target;

    const preferredId = this.options.deviceId;
    const useExact = Boolean(preferredId && preferredId !== "default");

    const attempts: Array<{
      constraints: MediaStreamConstraints;
      isFallback: boolean;
    }> = [];

    if (useExact && preferredId) {
      attempts.push(
        {
          constraints: {
            video: {
              deviceId: { exact: preferredId },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          },
          isFallback: false,
        },
        {
          constraints: {
            video: { deviceId: { exact: preferredId } },
            audio: false,
          },
          isFallback: false,
        }
      );
    }

    attempts.push(
      {
        constraints: {
          video: { width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        },
        isFallback: useExact,
      },
      {
        constraints: {
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        },
        isFallback: useExact,
      },
      {
        constraints: { video: true, audio: false },
        isFallback: useExact,
      }
    );

    let lastError: unknown = null;
    for (const attempt of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(
          attempt.constraints
        );
        this.mediaStream = stream;
        target.srcObject = stream;
        try {
          await target.play();
        } catch {
          // Ignore autoplay interruption when muted + playsInline
        }
        const trackDeviceId = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
        if (trackDeviceId) {
          this.options.onActiveDeviceId?.(trackDeviceId);
        }
        if (attempt.isFallback) {
          this.options.onFallbackDevice?.();
        }
        return;
      } catch (err) {
        lastError = err;
        const errName =
          err && typeof err === "object" && "name" in err
            ? String((err as { name?: unknown }).name || "")
            : "";
        if (
          errName === "NotAllowedError" ||
          errName === "PermissionDeniedError" ||
          errName === "SecurityError"
        ) {
          throw err;
        }
      }
    }

    throw lastError ?? new Error("Gagal mengakses kamera.");
  }

  stopPreview(): void {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
  }

  async capture(): Promise<CapturedPhotoResult> {
    const video = this.videoElement;
    const canvas = document.createElement("canvas");
    const hasLive = Boolean(video && video.readyState >= 2);
    const targetAspect = this.options.targetAspect;

    let outW = 1280;
    let outH = 720;
    let sx = 0;
    let sy = 0;
    let sw = 0;
    let sh = 0;

    if (hasLive && video) {
      const vidW = Math.max(1, video.videoWidth || 1920);
      const vidH = Math.max(1, video.videoHeight || 1080);

      if (targetAspect && targetAspect > 0) {
        const vidAspect = vidW / vidH;
        sw = vidW;
        sh = vidH;
        if (vidAspect > targetAspect) {
          sw = vidH * targetAspect;
          sx = (vidW - sw) / 2;
        } else {
          sh = vidW / targetAspect;
          sy = (vidH - sh) / 2;
        }
        const outMaxEdge = Math.min(
          1920,
          Math.max(1200, Math.round(Math.max(sw, sh)))
        );
        outW =
          targetAspect >= 1
            ? outMaxEdge
            : Math.max(480, Math.round(outMaxEdge * targetAspect));
        outH =
          targetAspect >= 1
            ? Math.max(480, Math.round(outMaxEdge / targetAspect))
            : outMaxEdge;
      } else {
        sx = 0;
        sy = 0;
        sw = vidW;
        sh = vidH;
        outW = vidW;
        outH = vidH;
      }
    } else if (targetAspect && targetAspect > 0) {
      outW = targetAspect >= 1 ? 1200 : Math.max(480, Math.round(1200 * targetAspect));
      outH = targetAspect >= 1 ? Math.max(480, Math.round(1200 / targetAspect)) : 1200;
    }

    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas tidak didukung browser.");
    }

    if (hasLive && video) {
      ctx.save();
      if (this.options.filterCss && this.options.filterCss !== "none") {
        ctx.filter = this.options.filterCss;
      }
      if (this.options.mirror) {
        ctx.translate(outW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
      ctx.restore();
    } else {
      ctx.fillStyle = "#121212";
      ctx.fillRect(0, 0, outW, outH);
      ctx.fillStyle = "#e5e7eb";
      ctx.font = "bold 32px Arial, Helvetica, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("DEMO SNAPSHOT", outW / 2, outH / 2);
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error("Gagal mengonversi frame kamera."));
        },
        "image/png",
        0.95
      );
    });

    return {
      blob,
      width: outW,
      height: outH,
      source: "webcam",
    };
  }
}
