import {
  type AgentErrorCode,
  type AgentHealthInfo,
  CameraAgentError,
  type CameraSource,
  type LnaPermissionState,
  SUPPORTED_AGENT_API_VERSION,
} from "./types";

const AGENT_ERROR_MESSAGES: Record<AgentErrorCode, string> = {
  NO_CAMERA: "Kamera tidak terdeteksi, cek kabel USB atau daya DSLR.",
  CAMERA_BUSY: "Kamera sedang sibuk memproses foto sebelumnya.",
  CAPTURE_TIMEOUT: "Kamera DSLR tidak merespons tepat waktu (timeout).",
  DCC_NOT_RUNNING:
    "digiCamControl belum berjalan di PC kamera. Pastikan aplikasi aktif.",
  AUTH: "Token Cekreks Agent tidak valid. Periksa Token di Settings.",
  NOT_FOUND: "File foto di agent tidak ditemukan.",
  BAD_REQUEST: "Permintaan ke agent tidak valid.",
  INTERNAL_ERROR: "Terjadi kesalahan internal pada Cekreks Agent.",
  AGENT_OFFLINE:
    "Cekreks Camera Agent tidak terjangkau. Pastikan agent berjalan di PC ini.",
  VERSION_MISMATCH:
    "Versi Cekreks Agent terlalu lama. Silakan update Cekreks Camera Agent.",
};

export function mapAgentErrorMessage(
  code: AgentErrorCode,
  fallbackMessage?: string
): string {
  return AGENT_ERROR_MESSAGES[code] || fallbackMessage || "Gagal mengakses DSLR.";
}

export function isSupportedDesktopChromium(): {
  supported: boolean;
  reason?: string;
} {
  if (typeof navigator === "undefined") {
    return { supported: true };
  }
  const ua = navigator.userAgent || "";
  const isWindows = /Windows/i.test(ua);
  const isChromium =
    /(Chrome|Chromium|Edg)\//i.test(ua) && !/Firefox|FxiOS/i.test(ua);
  const isSafariOnly = /Safari/i.test(ua) && !/(Chrome|Chromium|Edg)/i.test(ua);

  if (!isWindows) {
    return {
      supported: false,
      reason:
        "Cekreks Camera Agent DSLR saat ini hanya mendukung Windows + Chrome/Edge.",
    };
  }
  if (!isChromium || isSafariOnly) {
    return {
      supported: false,
      reason:
        "Browser tidak didukung untuk koneksi DSLR lokal. Gunakan Google Chrome atau Microsoft Edge.",
    };
  }
  return { supported: true };
}

/**
 * Queries Chrome's `loopback-network` permission if supported by the browser.
 */
export async function queryLoopbackPermission(): Promise<LnaPermissionState> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return "unsupported";
  }
  try {
    const status = await navigator.permissions.query({
      name: "loopback-network" as PermissionName,
    });
    if (
      status.state === "granted" ||
      status.state === "denied" ||
      status.state === "prompt"
    ) {
      return status.state;
    }
    return "unknown";
  } catch {
    return "unsupported";
  }
}

export function normalizeAgentUrl(agentUrl: string): string {
  return agentUrl.trim().replace(/\/+$/, "");
}

/**
 * Wrapper around `fetch` that sends `targetAddressSpace: "loopback"` as
 * required by Chrome Local Network Access when calling `127.0.0.1` from HTTPS.
 */
export async function agentFetch(
  url: string,
  init?: RequestInit
): Promise<Response> {
  const reqInit: RequestInit & { targetAddressSpace?: string } = {
    ...init,
    cache: "no-store",
    targetAddressSpace: "loopback",
  };
  return fetch(url, reqInit);
}

async function parseAgentError(res: Response): Promise<CameraAgentError> {
  const data = (await res.json().catch(() => null)) as {
    code?: unknown;
    message?: unknown;
  } | null;

  const rawCode = typeof data?.code === "string" ? data.code : "";
  const validCodes: AgentErrorCode[] = [
    "NO_CAMERA",
    "CAMERA_BUSY",
    "CAPTURE_TIMEOUT",
    "DCC_NOT_RUNNING",
    "AUTH",
    "NOT_FOUND",
    "BAD_REQUEST",
    "INTERNAL_ERROR",
  ];
  const code: AgentErrorCode = validCodes.includes(rawCode as AgentErrorCode)
    ? (rawCode as AgentErrorCode)
    : res.status === 401 || res.status === 403
      ? "AUTH"
      : res.status === 409
        ? "CAMERA_BUSY"
        : res.status === 504
          ? "CAPTURE_TIMEOUT"
          : "INTERNAL_ERROR";

  const msg =
    typeof data?.message === "string" && data.message.trim()
      ? data.message.trim()
      : mapAgentErrorMessage(code);
  return new CameraAgentError(code, mapAgentErrorMessage(code, msg));
}

export async function checkAgentHealth(
  agentUrl: string
): Promise<AgentHealthInfo> {
  const base = normalizeAgentUrl(agentUrl);
  let res: Response;
  try {
    res = await agentFetch(`${base}/v1/health`, {
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    throw new CameraAgentError(
      "AGENT_OFFLINE",
      mapAgentErrorMessage("AGENT_OFFLINE")
    );
  }

  if (!res.ok) {
    throw await parseAgentError(res);
  }

  const data = (await res.json().catch(() => null)) as {
    ok?: unknown;
    agentVersion?: unknown;
    apiVersion?: unknown;
    driver?: unknown;
    dccRunning?: unknown;
  } | null;

  const apiVersion =
    typeof data?.apiVersion === "string" ? data.apiVersion : "";
  const compatible = apiVersion === SUPPORTED_AGENT_API_VERSION;

  if (!compatible) {
    throw new CameraAgentError(
      "VERSION_MISMATCH",
      mapAgentErrorMessage("VERSION_MISMATCH")
    );
  }

  return {
    ok: Boolean(data?.ok),
    agentVersion:
      typeof data?.agentVersion === "string" ? data.agentVersion : "unknown",
    apiVersion,
    driver: typeof data?.driver === "string" ? data.driver : "unknown",
    dccRunning: Boolean(data?.dccRunning),
    compatible,
  };
}

export async function listAgentCameras(
  agentUrl: string,
  token: string
): Promise<CameraSource[]> {
  const base = normalizeAgentUrl(agentUrl);
  let res: Response;
  try {
    res = await agentFetch(`${base}/v1/cameras`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(4500),
    });
  } catch {
    throw new CameraAgentError(
      "AGENT_OFFLINE",
      mapAgentErrorMessage("AGENT_OFFLINE")
    );
  }

  if (!res.ok) {
    throw await parseAgentError(res);
  }

  const data = (await res.json().catch(() => null)) as {
    cameras?: Array<{ id?: unknown; name?: unknown; connected?: unknown }>;
  } | null;

  const rows = Array.isArray(data?.cameras) ? data.cameras : [];
  return rows
    .filter((c) => typeof c.id === "string" && c.id.trim().length > 0)
    .map((c) => {
      const rawId = String(c.id).trim();
      return {
        id: `dslr:${rawId}`,
        rawId,
        label:
          typeof c.name === "string" && c.name.trim()
            ? c.name.trim()
            : `DSLR (${rawId})`,
        kind: "dslr" as const,
        connected: c.connected !== false,
      };
    });
}

async function performSingleAgentCapture(
  baseUrl: string,
  token: string,
  cameraId: string
): Promise<{ photoId: string; width: number; height: number }> {
  let res: Response;
  try {
    res = await agentFetch(`${baseUrl}/v1/capture`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ cameraId }),
      signal: AbortSignal.timeout(35000),
    });
  } catch (err) {
    const isTimeout =
      err instanceof DOMException && err.name === "TimeoutError";
    if (isTimeout) {
      throw new CameraAgentError(
        "CAPTURE_TIMEOUT",
        mapAgentErrorMessage("CAPTURE_TIMEOUT")
      );
    }
    throw new CameraAgentError(
      "AGENT_OFFLINE",
      mapAgentErrorMessage("AGENT_OFFLINE")
    );
  }

  if (!res.ok) {
    throw await parseAgentError(res);
  }

  const data = (await res.json().catch(() => null)) as {
    ok?: unknown;
    photoId?: unknown;
    width?: unknown;
    height?: unknown;
  } | null;

  if (!data?.ok || typeof data.photoId !== "string" || !data.photoId) {
    throw new CameraAgentError(
      "INTERNAL_ERROR",
      "Respons capture agent tidak valid."
    );
  }

  return {
    photoId: data.photoId,
    width: typeof data.width === "number" ? data.width : 0,
    height: typeof data.height === "number" ? data.height : 0,
  };
}

/**
 * Triggers DSLR capture via the local agent (retries once automatically on
 * `CAPTURE_TIMEOUT`) and downloads the original full-resolution JPEG `Blob`.
 */
export async function captureOriginalDslrBlob(params: {
  agentUrl: string;
  token: string;
  cameraId: string;
}): Promise<{ blob: Blob; width: number; height: number; photoId: string }> {
  const base = normalizeAgentUrl(params.agentUrl);

  let captureMeta: { photoId: string; width: number; height: number };
  try {
    captureMeta = await performSingleAgentCapture(
      base,
      params.token,
      params.cameraId
    );
  } catch (err) {
    if (err instanceof CameraAgentError && err.code === "CAPTURE_TIMEOUT") {
      captureMeta = await performSingleAgentCapture(
        base,
        params.token,
        params.cameraId
      );
    } else {
      throw err;
    }
  }

  let photoRes: Response;
  try {
    photoRes = await agentFetch(
      `${base}/v1/photos/${encodeURIComponent(captureMeta.photoId)}`,
      {
        headers: {
          Authorization: `Bearer ${params.token}`,
        },
        signal: AbortSignal.timeout(15000),
      }
    );
  } catch {
    throw new CameraAgentError(
      "AGENT_OFFLINE",
      mapAgentErrorMessage("AGENT_OFFLINE")
    );
  }

  if (!photoRes.ok) {
    throw await parseAgentError(photoRes);
  }

  const blob = await photoRes.blob();
  if (blob.size <= 0) {
    throw new CameraAgentError(
      "INTERNAL_ERROR",
      "File JPEG dari kamera DSLR kosong."
    );
  }

  return {
    blob,
    width: captureMeta.width,
    height: captureMeta.height,
    photoId: captureMeta.photoId,
  };
}

export async function deleteAgentPhoto(
  agentUrl: string,
  token: string,
  photoId: string
): Promise<void> {
  const base = normalizeAgentUrl(agentUrl);
  try {
    await agentFetch(`${base}/v1/photos/${encodeURIComponent(photoId)}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Cleanup is best-effort
  }
}

/**
 * Creates a lightweight resized thumbnail data URL for UI strip previews so
 * full-resolution 16 MP DSLR JPEGs are never overwritten or decoded repeatedly.
 */
export async function createUiThumbnailUrl(
  blob: Blob,
  maxWidth = 640
): Promise<string> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, {
        resizeWidth: maxWidth,
        resizeQuality: "medium",
      });
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        return canvas.toDataURL("image/jpeg", 0.82);
      }
      bitmap.close();
    } catch {
      // Fallback to object URL below
    }
  }
  return URL.createObjectURL(blob);
}

/**
 * Converts a `Blob` (e.g. original DSLR JPEG) to a base64 data URL when
 * uploading or applying canvas filters.
 */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Gagal membaca Blob foto."));
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca Blob foto."));
    reader.readAsDataURL(blob);
  });
}
