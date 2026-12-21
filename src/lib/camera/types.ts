export type CameraSourceKind = "webcam" | "dslr";

export interface CameraSource {
  id: string;
  rawId: string;
  label: string;
  kind: CameraSourceKind;
  connected?: boolean;
}

export interface CapturedPhotoResult {
  blob: Blob;
  width: number;
  height: number;
  source: CameraSourceKind;
  photoId?: string;
}

export interface CameraProvider {
  list(): Promise<CameraSource[]>;
  startPreview(target: HTMLVideoElement | HTMLCanvasElement): Promise<void>;
  stopPreview(): void;
  capture(): Promise<CapturedPhotoResult>;
}

export type LnaPermissionState =
  | "unknown"
  | "prompt"
  | "granted"
  | "denied"
  | "unsupported";

export interface AgentConnectionConfig {
  agentUrl: string;
  token: string;
  hasConnectedBefore: boolean;
  autoCleanupPhotos: boolean;
}

export interface AgentHealthInfo {
  ok: boolean;
  agentVersion: string;
  apiVersion: string;
  driver: string;
  dccRunning: boolean;
  compatible: boolean;
}

export type AgentErrorCode =
  | "NO_CAMERA"
  | "CAMERA_BUSY"
  | "CAPTURE_TIMEOUT"
  | "DCC_NOT_RUNNING"
  | "AUTH"
  | "NOT_FOUND"
  | "BAD_REQUEST"
  | "INTERNAL_ERROR"
  | "AGENT_OFFLINE"
  | "VERSION_MISMATCH";

export class CameraAgentError extends Error {
  readonly code: AgentErrorCode;

  constructor(code: AgentErrorCode, message: string) {
    super(message);
    this.name = "CameraAgentError";
    this.code = code;
  }
}

export const DEFAULT_AGENT_URL = "http://127.0.0.1:5600";
export const SUPPORTED_AGENT_API_VERSION = "1";

const STORAGE_KEYS = {
  agentUrl: "cekreks_agent_url",
  agentToken: "cekreks_agent_token",
  agentConnected: "cekreks_agent_connected",
  autoCleanup: "cekreks_agent_auto_cleanup",
  lastCameraId: "cekreks_last_camera_source_id",
  lastCameraLabel: "cekreks_last_camera_source_label",
  sessionGranted: "cekreks_agent_session_granted",
} as const;

export function loadAgentConnectionConfig(): AgentConnectionConfig {
  if (typeof window === "undefined") {
    return {
      agentUrl: DEFAULT_AGENT_URL,
      token: "",
      hasConnectedBefore: false,
      autoCleanupPhotos: false,
    };
  }
  try {
    const rawUrl = window.localStorage.getItem(STORAGE_KEYS.agentUrl)?.trim();
    const rawToken = window.localStorage.getItem(STORAGE_KEYS.agentToken)?.trim();
    const connected =
      window.localStorage.getItem(STORAGE_KEYS.agentConnected) === "1";
    const autoCleanup =
      window.localStorage.getItem(STORAGE_KEYS.autoCleanup) === "1";

    return {
      agentUrl: rawUrl || DEFAULT_AGENT_URL,
      token: rawToken || "",
      hasConnectedBefore: connected,
      autoCleanupPhotos: autoCleanup,
    };
  } catch {
    return {
      agentUrl: DEFAULT_AGENT_URL,
      token: "",
      hasConnectedBefore: false,
      autoCleanupPhotos: false,
    };
  }
}

export function saveAgentConnectionConfig(
  config: Partial<AgentConnectionConfig>
): void {
  if (typeof window === "undefined") return;
  try {
    if (typeof config.agentUrl === "string") {
      window.localStorage.setItem(
        STORAGE_KEYS.agentUrl,
        config.agentUrl.trim().replace(/\/+$/, "") || DEFAULT_AGENT_URL
      );
    }
    if (typeof config.token === "string") {
      window.localStorage.setItem(STORAGE_KEYS.agentToken, config.token.trim());
    }
    if (typeof config.hasConnectedBefore === "boolean") {
      window.localStorage.setItem(
        STORAGE_KEYS.agentConnected,
        config.hasConnectedBefore ? "1" : "0"
      );
    }
    if (typeof config.autoCleanupPhotos === "boolean") {
      window.localStorage.setItem(
        STORAGE_KEYS.autoCleanup,
        config.autoCleanupPhotos ? "1" : "0"
      );
    }
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function loadLastCameraSourceId(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(STORAGE_KEYS.lastCameraId)?.trim() || "";
  } catch {
    return "";
  }
}

export function saveLastCameraSourceId(sourceId: string, label?: string): void {
  if (typeof window === "undefined") return;
  try {
    if (sourceId) {
      window.localStorage.setItem(STORAGE_KEYS.lastCameraId, sourceId);
    }
    if (label) {
      window.localStorage.setItem(STORAGE_KEYS.lastCameraLabel, label);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadLastCameraSourceLabel(): string {
  if (typeof window === "undefined") return "";
  try {
    return (
      window.localStorage.getItem(STORAGE_KEYS.lastCameraLabel)?.trim() || ""
    );
  } catch {
    return "";
  }
}

export function markAgentSessionGranted(granted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (granted) {
      window.sessionStorage.setItem(STORAGE_KEYS.sessionGranted, "1");
    } else {
      window.sessionStorage.removeItem(STORAGE_KEYS.sessionGranted);
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

export function hasAgentSessionGranted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(STORAGE_KEYS.sessionGranted) === "1";
  } catch {
    return false;
  }
}
