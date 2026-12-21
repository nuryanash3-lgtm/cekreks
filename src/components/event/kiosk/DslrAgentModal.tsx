"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Plug,
  ShieldAlert,
  TriangleAlert,
  Usb,
  X,
} from "lucide-react";
import type {
  AgentConnectionConfig,
  AgentHealthInfo,
  LnaPermissionState,
} from "@/lib/camera/types";

interface DslrAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  agentConfig: AgentConnectionConfig;
  agentHealth: AgentHealthInfo | null;
  agentOnline: boolean;
  agentError: string | null;
  isConnecting: boolean;
  lnaPermission: LnaPermissionState;
  browserSupport: { supported: boolean; reason?: string };
  onConnect: (params: {
    agentUrl: string;
    token: string;
    autoCleanupPhotos?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onToggleAutoCleanup: (enabled: boolean) => void;
}

export default function DslrAgentModal({
  isOpen,
  onClose,
  agentConfig,
  agentHealth,
  agentOnline,
  agentError,
  isConnecting,
  lnaPermission,
  browserSupport,
  onConnect,
  onToggleAutoCleanup,
}: DslrAgentModalProps) {
  const [urlInput, setUrlInput] = useState(agentConfig.agentUrl);
  const [tokenInput, setTokenInput] = useState(agentConfig.token);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!isOpen) return null;

  const permissionLabel =
    lnaPermission === "granted"
      ? "Diizinkan (Loopback Aktif)"
      : lnaPermission === "denied"
        ? "Ditolak Browser"
        : lnaPermission === "prompt"
          ? "Belum Dihubungkan (Menunggu Izin)"
          : "Belum Dihubungkan / Tidak Diketahui";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const res = await onConnect({
      agentUrl: urlInput,
      token: tokenInput,
      autoCleanupPhotos: agentConfig.autoCleanupPhotos,
    });
    if (!res.ok && res.error) {
      setLocalError(res.error);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[70] p-4"
    >
      <div className="bg-[#14121b] border border-neutral-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl text-white space-y-5">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center text-purple-300">
              <Usb className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-wide">
                Koneksi Kamera DSLR (Cekreks Agent)
              </h2>
              <p className="text-xs text-neutral-400">
                Hubungkan web app ke Cekreks Camera Agent di PC ini
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1.5 rounded-lg hover:bg-neutral-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!browserSupport.supported && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs leading-relaxed">
            <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>{browserSupport.reason}</span>
          </div>
        )}

        {lnaPermission === "denied" && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs leading-relaxed">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <div>
              <p className="font-semibold">Izin Local Network Access Ditolak</p>
              <p className="mt-1 text-rose-200/90">
                Klik ikon gembok/pengaturan di kiri address bar Chrome →{" "}
                <strong>Site settings</strong> → aktifkan izin{" "}
                <strong>Local network access</strong>, lalu muat ulang halaman
                dan klik Hubungkan DSLR.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-neutral-400 mb-1.5">
              Agent URL
            </label>
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="http://127.0.0.1:5600"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-neutral-700 focus:border-purple-500 focus:outline-none text-sm text-white font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-neutral-400 mb-1.5">
              Agent Pairing Token
            </label>
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Masukkan token dari console / config.json agent"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-neutral-700 focus:border-purple-500 focus:outline-none text-sm text-white font-mono"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="text-sm font-medium text-white">
                Bersihkan File Sementara di Agent
              </p>
              <p className="text-xs text-neutral-400">
                Hapus foto di PC agent setelah berhasil disimpan ke galeri
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={agentConfig.autoCleanupPhotos}
              onClick={() =>
                onToggleAutoCleanup(!agentConfig.autoCleanupPhotos)
              }
              className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                agentConfig.autoCleanupPhotos ? "bg-emerald-500" : "bg-neutral-700"
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  agentConfig.autoCleanupPhotos ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Status Summary */}
          <div className="rounded-xl bg-black/40 border border-neutral-800 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-neutral-400">Izin Jaringan Lokal (LNA):</span>
              <span
                className={
                  lnaPermission === "granted"
                    ? "text-emerald-400 font-semibold"
                    : lnaPermission === "denied"
                      ? "text-rose-400 font-semibold"
                      : "text-neutral-200"
                }
              >
                {permissionLabel}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-400">Status Agent:</span>
              {agentOnline && agentHealth ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Terhubung (v{agentHealth.agentVersion} • driver:{" "}
                  {agentHealth.driver})
                </span>
              ) : (
                <span className="text-neutral-400">Belum terhubung</span>
              )}
            </div>
          </div>

          {(localError || agentError) && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
              {localError || agentError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold uppercase tracking-wider text-neutral-200 transition cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={isConnecting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-xs font-bold uppercase tracking-wider text-white transition cursor-pointer"
            >
              {isConnecting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menghubungkan...</span>
                </>
              ) : (
                <>
                  <Plug className="w-4 h-4" />
                  <span>Hubungkan DSLR</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
