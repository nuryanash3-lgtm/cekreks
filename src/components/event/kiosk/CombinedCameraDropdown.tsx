"use client";

import React from "react";
import { Camera, Plug, RefreshCw } from "lucide-react";
import type { CameraSource } from "@/lib/camera/types";
import type { CameraStatusBadge } from "@/lib/camera/use-camera-controller";

interface CombinedCameraDropdownProps {
  webcamSources: CameraSource[];
  dslrSources: CameraSource[];
  selectedSourceId: string;
  selectedSourceLabel?: string;
  activeWebcamDeviceId?: string;
  agentOnline: boolean;
  statusBadge: CameraStatusBadge;
  isCameraReady: boolean;
  cameraError: string | null;
  isScanning: boolean;
  disabled?: boolean;
  onSelectSource: (sourceId: string) => void;
  onRefresh: () => void;
  onOpenDslrModal: () => void;
}

export default function CombinedCameraDropdown({
  webcamSources,
  dslrSources,
  selectedSourceId,
  selectedSourceLabel,
  activeWebcamDeviceId,
  agentOnline,
  statusBadge,
  isCameraReady,
  cameraError,
  isScanning,
  disabled = false,
  onSelectSource,
  onRefresh,
  onOpenDslrModal,
}: CombinedCameraDropdownProps) {
  const isDslrSelected = selectedSourceId.startsWith("dslr:");
  const hasSelectedDslrInList = dslrSources.some(
    (s) => s.id === selectedSourceId
  );

  const allValidIds = new Set([
    ...webcamSources.map((s) => s.id),
    ...dslrSources.map((s) => s.id),
  ]);

  const resolvedValue = isDslrSelected
    ? selectedSourceId
    : allValidIds.has(selectedSourceId)
      ? selectedSourceId
      : activeWebcamDeviceId && allValidIds.has(`webcam:${activeWebcamDeviceId}`)
        ? `webcam:${activeWebcamDeviceId}`
        : webcamSources[0]?.id ?? "webcam:default";

  const badgeStyles =
    statusBadge === "DSLR"
      ? "text-emerald-400 border-emerald-500/40 bg-emerald-950/50"
      : statusBadge === "AGENT OFFLINE"
        ? "text-amber-300 border-amber-500/40 bg-amber-950/50"
        : "text-sky-300 border-sky-500/40 bg-sky-950/50";

  return (
    <div className="flex items-center gap-2 flex-wrap justify-end">
      <button
        type="button"
        onClick={onOpenDslrModal}
        disabled={disabled}
        title="Pengaturan & Koneksi Cekreks Camera Agent (DSLR)"
        className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-[11px] font-bold tracking-wider uppercase shadow-lg cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed ${badgeStyles}`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            statusBadge === "DSLR"
              ? "bg-emerald-400"
              : statusBadge === "AGENT OFFLINE"
                ? "bg-amber-400"
                : "bg-sky-400"
          }`}
        />
        <span>{statusBadge}</span>
        {!agentOnline && (
          <span className="inline-flex items-center gap-1 pl-1 border-l border-white/15 text-[10px] text-white/90">
            <Plug className="w-3 h-3" />
            <span className="hidden sm:inline">Hubungkan</span>
          </span>
        )}
      </button>

      <div className="flex items-center bg-[#080808] border border-[#262626] hover:border-[#404040] rounded-lg shadow-lg overflow-hidden transition">
        <div className="flex items-center pl-2.5 shrink-0">
          <Camera
            className={`w-3.5 h-3.5 ${
              isCameraReady
                ? "text-emerald-400"
                : cameraError
                  ? "text-rose-400"
                  : "text-neutral-300"
            }`}
          />
        </div>
        <select
          aria-label="Pilih perangkat kamera"
          title="Pilih kamera (Webcam / Capture Card atau DSLR via Cekreks Agent)"
          value={resolvedValue}
          onChange={(e) => {
            const val = e.target.value;
            if (val === "__connect_dslr__") {
              onOpenDslrModal();
              return;
            }
            onSelectSource(val);
          }}
          disabled={disabled}
          className="bg-[#080808] hover:bg-[#1c1c1c] text-[11px] sm:text-xs font-semibold tracking-wide text-white pl-2 pr-2 py-2.5 max-w-[150px] sm:max-w-[205px] md:max-w-[240px] truncate focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <optgroup
            label="Webcam / Capture Card"
            className="bg-[#121212] text-neutral-300"
          >
            {webcamSources.length > 0 ? (
              webcamSources.map((cam) => (
                <option
                  key={cam.id}
                  value={cam.id}
                  className="bg-[#121212] text-white"
                >
                  {cam.label}
                </option>
              ))
            ) : (
              <option value="webcam:default" className="bg-[#121212] text-white">
                Default Camera
              </option>
            )}
          </optgroup>

          <optgroup
            label="DSLR (Cekreks Agent)"
            className="bg-[#121212] text-purple-300"
          >
            {isDslrSelected && !hasSelectedDslrInList && (
              <option
                value={selectedSourceId}
                className="bg-[#121212] text-white"
              >
                {selectedSourceLabel || "DSLR (Menghubungkan…)"}
              </option>
            )}
            {dslrSources.length > 0 ? (
              dslrSources.map((cam) => (
                <option
                  key={cam.id}
                  value={cam.id}
                  className="bg-[#121212] text-white"
                >
                  {cam.label}
                </option>
              ))
            ) : agentOnline ? (
              <option
                value="__no_dslr__"
                disabled
                className="bg-[#121212] text-neutral-500"
              >
                DSLR: tidak ada kamera terdeteksi
              </option>
            ) : (
              <option
                value="__connect_dslr__"
                className="bg-[#121212] text-amber-300"
              >
                DSLR: agent tidak terhubung (Hubungkan…)
              </option>
            )}
          </optgroup>
        </select>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isScanning || disabled}
          title="Scan ulang Webcam & Cekreks Agent"
          aria-label="Scan ulang kamera"
          className="px-2.5 py-2.5 border-l border-[#262626] bg-[#080808] hover:bg-[#1c1c1c] text-neutral-300 hover:text-white transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isScanning ? "animate-spin" : ""}`}
          />
        </button>
      </div>
    </div>
  );
}
