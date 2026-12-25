"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveAs } from "file-saver";
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  CloudDownload,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { useEventSettingsSave } from "@/components/event/EventSettingsContext";
import {
  buildGuestLeadsCsv,
  type DataMediaFileItem,
  type DataSessionLeadItem,
  downloadEventFilesAsZip,
  downloadSingleMediaFile,
  type EventDataApiResponse,
  formatDisplayDate,
  formatDisplayTime,
  formatStorageBytes,
} from "@/lib/data-maintenance-helpers";
import {
  DEFAULT_DRIVE_SHARE_CONFIG,
  DEFAULT_PRINT_SETTINGS_CONFIG,
  type DriveShareConfig,
  type PrintSettingsConfig,
} from "@/lib/event-settings-types";
import { executeBoothPrint } from "@/lib/printer-client";

interface DataMaintenanceProps {
  eventCode?: string;
  eventTitle?: string;
  printConfig?: PrintSettingsConfig;
  driveShareConfig?: DriveShareConfig;
  onDriveShareChange?: (next: DriveShareConfig) => void;
  securityPinEnabled?: boolean;
  securityPin?: string;
  savedSecurityPinEnabled?: boolean;
  savedSecurityPin?: string;
  onSecurityPinChange?: (next: { enabled: boolean; pin: string }) => void;
}

export default function DataMaintenance({
  eventCode = "",
  eventTitle = "",
  printConfig = DEFAULT_PRINT_SETTINGS_CONFIG,
  driveShareConfig,
  onDriveShareChange,
  securityPinEnabled = false,
  securityPin = "",
  savedSecurityPinEnabled = false,
  savedSecurityPin = "",
  onSecurityPinChange,
}: DataMaintenanceProps) {
  const saveCtx = useEventSettingsSave();
  const [files, setFiles] = useState<DataMediaFileItem[]>([]);
  const [sessions, setSessions] = useState<DataSessionLeadItem[]>([]);
  const [concepts, setConcepts] = useState<string[]>([]);
  const [shareToken, setShareToken] = useState<string>("");
  const [loadedEventTitle, setLoadedEventTitle] = useState<string>("");
  const [localDriveShare, setLocalDriveShare] = useState<DriveShareConfig>({
    ...DEFAULT_DRIVE_SHARE_CONFIG,
  });

  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(eventCode));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isBulkDownloading, setIsBulkDownloading] = useState<boolean>(false);
  const [isSavingShare, setIsSavingShare] = useState<boolean>(false);
  const [isRegeneratingLink, setIsRegeneratingLink] = useState<boolean>(false);
  const [isDeletingAction, setIsDeletingAction] = useState<boolean>(false);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [printingFileId, setPrintingFileId] = useState<string | null>(null);

  const [selectedFileId, setSelectedFileId] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [conceptFilter, setConceptFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);

  const [isDataModalOpen, setIsDataModalOpen] = useState<boolean>(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [previewFile, setPreviewFile] = useState<DataMediaFileItem | null>(null);
  const [showSecurityPin, setShowSecurityPin] = useState<boolean>(false);
  const pinInputRef = useRef<HTMLInputElement | null>(null);

  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    actionText: string;
    onConfirm: () => Promise<void> | void;
  }>({
    isOpen: false,
    title: "",
    message: "",
    actionText: "",
    onConfirm: () => {},
  });

  const [toasts, setToasts] = useState<
    Array<{ id: number; message: string; type: "success" | "error" | "info" }>
  >([]);
  const toastSeqRef = useRef(1);
  const onDriveShareChangeRef = useRef(onDriveShareChange);

  useEffect(() => {
    onDriveShareChangeRef.current = onDriveShareChange;
  }, [onDriveShareChange]);

  const activeDriveShare = driveShareConfig ?? localDriveShare;
  const displayEventCode = (eventCode || "EVENT").toUpperCase();
  const displayEventTitle =
    eventTitle.trim() || loadedEventTitle.trim() || displayEventCode;
  const isPinActive = securityPinEnabled && securityPin.trim().length > 0;
  const isPinDirty =
    securityPinEnabled !== savedSecurityPinEnabled ||
    securityPin !== savedSecurityPin;
  const isSavingSettings = saveCtx?.isSaving ?? false;

  const handleToggleSecurityPin = () => {
    const nextEnabled = !securityPinEnabled;
    onSecurityPinChange?.({ enabled: nextEnabled, pin: securityPin });
    if (nextEnabled && !securityPin.trim()) {
      setTimeout(() => pinInputRef.current?.focus(), 0);
    }
  };

  const handlePinValueChange = (raw: string) => {
    const cleanPin = raw.replace(/\s+/g, "").slice(0, 12);
    const nextEnabled =
      !securityPin && cleanPin
        ? true
        : securityPin && !cleanPin
          ? false
          : securityPinEnabled;
    onSecurityPinChange?.({ enabled: nextEnabled, pin: cleanPin });
  };

  const showToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "info") => {
      const id = toastSeqRef.current;
      toastSeqRef.current += 1;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  const fetchEventData = useCallback(
    async (silent = false) => {
      if (!eventCode) {
        setIsLoading(false);
        return;
      }
      if (!silent) {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setLoadError(null);

      try {
        const res = await fetch(
          `/api/events/${encodeURIComponent(eventCode)}/data`,
          { cache: "no-store" }
        );
        const data = (await res.json().catch(() => null)) as
          | EventDataApiResponse
          | null;

        if (!res.ok || !data?.ok) {
          throw new Error(
            data?.error || "Gagal memuat data dan media event dari database."
          );
        }

        const loadedFiles = data.files ?? [];
        setFiles(loadedFiles);
        setSessions(data.sessions ?? []);
        setConcepts(data.concepts ?? []);
        setShareToken(data.event?.shareToken ?? "");
        setLoadedEventTitle(data.event?.title ?? "");

        if (data.driveShare) {
          setLocalDriveShare(data.driveShare);
          onDriveShareChangeRef.current?.(data.driveShare);
        }

        setSelectedFileId((prevId) => {
          if (prevId && loadedFiles.some((f) => f.id === prevId)) {
            return prevId;
          }
          return loadedFiles[0]?.id ?? "";
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memuat data event.";
        setLoadError(msg);
        if (silent) {
          showToast(msg, "error");
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [eventCode, showToast]
  );

  useEffect(() => {
    if (!eventCode) return;
    let cancelled = false;

    async function loadInitialData() {
      try {
        const res = await fetch(
          `/api/events/${encodeURIComponent(eventCode)}/data`,
          { cache: "no-store" }
        );
        const data = (await res.json().catch(() => null)) as
          | EventDataApiResponse
          | null;

        if (cancelled) return;

        if (!res.ok || !data?.ok) {
          throw new Error(
            data?.error || "Gagal memuat data dan media event dari database."
          );
        }

        const loadedFiles = data.files ?? [];
        setFiles(loadedFiles);
        setSessions(data.sessions ?? []);
        setConcepts(data.concepts ?? []);
        setShareToken(data.event?.shareToken ?? "");
        setLoadedEventTitle(data.event?.title ?? "");

        if (data.driveShare) {
          setLocalDriveShare(data.driveShare);
          onDriveShareChangeRef.current?.(data.driveShare);
        }

        setSelectedFileId((prevId) => {
          if (prevId && loadedFiles.some((f) => f.id === prevId)) {
            return prevId;
          }
          return loadedFiles[0]?.id ?? "";
        });
        setLoadError(null);
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Terjadi kesalahan saat memuat data event."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadInitialData();

    return () => {
      cancelled = true;
    };
  }, [eventCode]);

  const currentFile = useMemo(
    () => files.find((f) => f.id === selectedFileId) ?? files[0] ?? null,
    [files, selectedFileId]
  );

  const availableConcepts = useMemo(() => {
    const set = new Set<string>(concepts);
    for (const f of files) {
      if (f.concept) set.add(f.concept);
    }
    for (const s of sessions) {
      if (s.concept) set.add(s.concept);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [concepts, files, sessions]);

  const filteredFiles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return files.filter((f) => {
      if (categoryFilter === "photo" && f.type !== "photo") return false;
      if (categoryFilter === "original" && f.type !== "original") return false;
      if (categoryFilter === "video" && f.type !== "video") return false;
      if (conceptFilter !== "ALL" && f.concept !== conceptFilter) return false;

      if (query) {
        const hay = `${f.name} ${f.concept} ${f.sessionCode} ${f.guestName} ${f.guestContact} ${f.guestEmail}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [files, categoryFilter, conceptFilter, searchQuery]);

  const filteredSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (conceptFilter !== "ALL" && s.concept !== conceptFilter) return false;
      if (query) {
        const hay = `${s.sessionCode} ${s.concept} ${s.guestName} ${s.guestContact} ${s.guestEmail}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [sessions, conceptFilter, searchQuery]);

  const totalFiles = files.length;
  const photoCount = files.filter((f) => f.type === "photo").length;
  const origCount = files.filter((f) => f.type === "original").length;
  const videoCount = files.filter((f) => f.type === "video").length;
  const totalBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);

  const shareUrl = useMemo(() => {
    if (!shareToken) return "";
    if (typeof window !== "undefined") {
      return `${window.location.origin}/drive/${shareToken}`;
    }
    return `/drive/${shareToken}`;
  }, [shareToken]);

  const getProxyUrl = useCallback(
    (file: DataMediaFileItem) =>
      eventCode
        ? `/api/events/${encodeURIComponent(eventCode)}/data?proxyMediaId=${encodeURIComponent(file.id)}`
        : undefined,
    [eventCode]
  );

  const handleDownloadSingle = async (file: DataMediaFileItem) => {
    setDownloadingFileId(file.id);
    try {
      await downloadSingleMediaFile({
        file,
        proxyUrl: getProxyUrl(file),
      });
      showToast(`Downloaded: ${file.name}`, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : `Gagal mengunduh ${file.name}.`,
        "error"
      );
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handlePrintSingle = async (file: DataMediaFileItem) => {
    if (file.type === "video") {
      showToast("File video tidak dapat dicetak.", "error");
      return;
    }
    setPrintingFileId(file.id);
    try {
      const result = await executeBoothPrint({
        eventCode: displayEventCode,
        eventTitle: displayEventTitle,
        imageDataUrl: file.url,
        printConfig,
        copies: 1,
        bypassLimits: true,
      });
      showToast(result.message, result.ok ? "success" : "error");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mencetak foto.",
        "error"
      );
    } finally {
      setPrintingFileId(null);
    }
  };

  const handleBulkDownload = async () => {
    if (files.length === 0) {
      showToast("Belum ada file yang tersedia untuk diunduh.", "error");
      return;
    }
    if (isBulkDownloading) return;

    setIsBulkDownloading(true);
    showToast(`Membuat arsip ZIP untuk ${files.length} file...`, "info");

    try {
      const result = await downloadEventFilesAsZip({
        eventCode: displayEventCode,
        files,
        sessions,
        includeLeadsCsv: true,
        getProxyUrl,
      });
      if (result.failedCount > 0) {
        showToast(
          `ZIP selesai: ${result.downloadedCount} berhasil, ${result.failedCount} gagal diambil.`,
          "info"
        );
      } else {
        showToast(
          `Bulk ZIP selesai (${result.downloadedCount} file)!`,
          "success"
        );
      }
    } catch (err) {
      console.error(err);
      showToast("Gagal membuat file ZIP.", "error");
    } finally {
      setIsBulkDownloading(false);
    }
  };

  const exportLeadsCSV = () => {
    if (filteredSessions.length === 0 && filteredFiles.length === 0) {
      showToast("Belum ada data sesi atau tamu untuk diekspor.", "error");
      return;
    }
    const csvContent = buildGuestLeadsCsv(filteredSessions, filteredFiles);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    saveAs(blob, `${displayEventCode}_Guest_Form_Leads.csv`);
    showToast("Guest Form Data berhasil diekspor sebagai CSV!", "success");
  };

  const updateDriveShareSetting = async (patch: Partial<DriveShareConfig>) => {
    const nextConfig: DriveShareConfig = {
      ...activeDriveShare,
      ...patch,
    };
    setLocalDriveShare(nextConfig);
    onDriveShareChange?.(nextConfig);

    if (!eventCode) return;

    setIsSavingShare(true);
    try {
      const res = await fetch(
        `/api/events/${encodeURIComponent(eventCode)}/data`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ driveShare: nextConfig }),
        }
      );
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        driveShare?: DriveShareConfig;
      } | null;

      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Gagal menyimpan pengaturan Drive Share.");
      }

      if (data.driveShare) {
        setLocalDriveShare(data.driveShare);
        onDriveShareChange?.(data.driveShare);
      }
      showToast("Pengaturan Drive Share disimpan.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyimpan pengaturan Drive Share.",
        "error"
      );
    } finally {
      setIsSavingShare(false);
    }
  };

  const handleRegenerateShareToken = async () => {
    if (!eventCode || isRegeneratingLink) return;
    setIsRegeneratingLink(true);
    try {
      const res = await fetch(
        `/api/events/${encodeURIComponent(eventCode)}/data`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ regenerateShareToken: true }),
        }
      );
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        shareToken?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.shareToken) {
        throw new Error(data?.error || "Gagal memperbarui link Drive Share.");
      }
      setShareToken(data.shareToken);
      showToast("Link Drive baru berhasil dibuat. Link lama dinonaktifkan.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal memperbarui link Drive.",
        "error"
      );
    } finally {
      setIsRegeneratingLink(false);
    }
  };

  const confirmDeleteSingle = (file: DataMediaFileItem) => {
    setConfirmConfig({
      isOpen: true,
      title: "Delete File Permanently?",
      message: `Are you sure you want to delete "${file.name}"? This file will be permanently removed from the database and Cloudflare R2 storage.`,
      actionText: "Delete File",
      onConfirm: async () => {
        if (!eventCode) return;
        setIsDeletingAction(true);
        try {
          const res = await fetch(
            `/api/events/${encodeURIComponent(eventCode)}/data`,
            {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ mode: "single", mediaId: file.id }),
            }
          );
          const data = (await res.json().catch(() => null)) as {
            ok?: boolean;
            error?: string;
          } | null;

          if (!res.ok || !data?.ok) {
            throw new Error(data?.error || "Gagal menghapus file dari database.");
          }

          setConfirmConfig((prev) => ({ ...prev, isOpen: false }));
          if (previewFile?.id === file.id) {
            setPreviewFile(null);
          }
          showToast(`Deleted: ${file.name}`, "success");
          await fetchEventData(true);
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : "Gagal menghapus file.",
            "error"
          );
        } finally {
          setIsDeletingAction(false);
        }
      },
    });
  };

  const openClearConfirmModal = () => {
    setConfirmConfig({
      isOpen: true,
      title: `CLEAR ALL ${displayEventCode} DATA?`,
      message:
        "WARNING: This will permanently delete ALL captured photos, original captures, videos, and guest session leads for this event from both the database and cloud storage. Event settings & concepts will remain intact.",
      actionText: "Yes, Clear Everything",
      onConfirm: async () => {
        if (!eventCode) return;
        setIsDeletingAction(true);
        try {
          const res = await fetch(
            `/api/events/${encodeURIComponent(eventCode)}/data`,
            {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ mode: "clear-all" }),
            }
          );
          const data = (await res.json().catch(() => null)) as {
            ok?: boolean;
            error?: string;
            deletedMediaCount?: number;
            deletedSessionsCount?: number;
          } | null;

          if (!res.ok || !data?.ok) {
            throw new Error(
              data?.error || "Gagal membersihkan semua data galeri event."
            );
          }

          setFiles([]);
          setSessions([]);
          setSelectedFileId("");
          setPreviewFile(null);
          setConfirmConfig((prev) => ({ ...prev, isOpen: false }));
          showToast(
            `Berhasil menghapus ${data.deletedMediaCount ?? 0} file dan ${data.deletedSessionsCount ?? 0} sesi event.`,
            "success"
          );
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : "Gagal membersihkan data event.",
            "error"
          );
        } finally {
          setIsDeletingAction(false);
        }
      },
    });
  };

  const handleOpenGuestPage = (file: DataMediaFileItem) => {
    if (shareToken && activeDriveShare.enabled) {
      window.open(
        `/drive/${encodeURIComponent(shareToken)}?file=${encodeURIComponent(file.id)}`,
        "_blank",
        "noopener,noreferrer"
      );
      return;
    }
    if (eventCode) {
      window.open(
        `/event/${encodeURIComponent(eventCode)}?gallery=1`,
        "_blank",
        "noopener,noreferrer"
      );
      return;
    }
    setPreviewFile(file);
  };

  return (
    <div className="space-y-6 pb-4 text-gray-200">
      <div className="w-full">
        {/* Header Section */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setCategoryFilter("all");
              setIsDataModalOpen(true);
            }}
            className="px-3.5 py-1.5 bg-[#1e1e26] hover:bg-[#2a2a35] text-gray-300 text-xs flex items-center gap-2 font-semibold tracking-wider uppercase rounded-lg border border-[#2f2f3d] transition-all cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            FILE MANAGER
          </button>

          <button
            type="button"
            disabled={isRefreshing || isLoading}
            onClick={() => void fetchEventData(true)}
            className="px-3 py-1.5 bg-[#181822] hover:bg-[#242432] text-gray-300 text-xs flex items-center gap-1.5 font-medium rounded-lg border border-[#2c2c3a] transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRefreshing || isLoading ? "animate-spin" : ""}`}
            />
            <span>Sync Database</span>
          </button>
        </div>

        {loadError && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void fetchEventData(false)}
              className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 font-semibold cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Card 1: Data Management & Storage */}
        <div className="mt-5 p-6 border border-[#2a1f2b]/40 rounded-2xl bg-[#100d1a]/60">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#221c2e] border border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0 mt-1">
              <HardDrive className="w-6 h-6" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5 mb-2">
                <span className="px-2.5 py-0.5 bg-[#252530] text-gray-300 text-[11px] font-bold tracking-wider uppercase rounded-md">
                  CLOUD STORAGE (R2)
                </span>
                <span className="text-xs text-gray-400 font-medium">
                  {activeDriveShare.enabled ? "Direct Shareable Active" : "Share Link Paused"}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-wide uppercase mb-2">
                DATA MANAGEMENT &amp; STORAGE
              </h2>
              <p className="text-sm text-gray-400 leading-relaxed">
                Manage all photo results, raw camera captures, rendered videos, and guest lead entries for{" "}
                <span className="text-white font-semibold">{displayEventTitle}</span>{" "}
                in a clean file manager. Share access with clients or event organizers via direct link.
              </p>
            </div>
          </div>

          {/* 3 Mini Feature Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter("all");
                setIsDataModalOpen(true);
              }}
              className="flex items-center gap-3 p-3.5 bg-[#121217] hover:bg-[#1c1c24] border border-[#24242f] hover:border-blue-500/40 rounded-xl text-left transition-all group cursor-pointer"
            >
              <div className="text-blue-400 group-hover:scale-110 transition-transform">
                <Folder className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-gray-200 truncate">
                  Folder Explorer
                </div>
                <div className="text-[11px] text-gray-500 truncate">
                  {photoCount} Photos, {origCount} Raw, {sessions.length} Leads
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isBulkDownloading}
              onClick={() => void handleBulkDownload()}
              className="flex items-center gap-3 p-3.5 bg-[#121217] hover:bg-[#1c1c24] border border-[#24242f] hover:border-purple-500/40 rounded-xl text-left transition-all group cursor-pointer disabled:opacity-60"
            >
              <div className="text-purple-400 group-hover:scale-110 transition-transform">
                {isBulkDownloading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <CloudDownload className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-gray-200 truncate">
                  {isBulkDownloading ? "Generating ZIP..." : "Bulk ZIP Download"}
                </div>
                <div className="text-[11px] text-gray-500 truncate">
                  Auto-formatted archive
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setCategoryFilter("photo");
                setIsDataModalOpen(true);
                showToast("Pilih foto lalu klik ikon Print", "info");
              }}
              className="flex items-center gap-3 p-3.5 bg-[#121217] hover:bg-[#1c1c24] border border-[#24242f] hover:border-emerald-500/40 rounded-xl text-left transition-all group cursor-pointer"
            >
              <div className="text-emerald-400 group-hover:scale-110 transition-transform">
                <Printer className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-gray-200 truncate">
                  Instant Print
                </div>
                <div className="text-[11px] text-gray-500 truncate">
                  Borderless photo print
                </div>
              </div>
            </button>
          </div>

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-6">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter("all");
                setIsDataModalOpen(true);
              }}
              className="flex items-center justify-center gap-2.5 py-3.5 px-5 bg-white hover:bg-gray-100 active:scale-[0.99] text-black font-bold text-xs tracking-wider uppercase rounded-xl shadow-lg transition-all cursor-pointer"
            >
              <HardDrive className="w-4 h-4" />
              <span>OPEN DATA MANAGEMENT</span>
            </button>

            <button
              type="button"
              onClick={() => setIsShareModalOpen(true)}
              className="flex items-center justify-center gap-2.5 py-3.5 px-5 bg-[#202028] hover:bg-[#2a2a35] active:scale-[0.99] text-gray-200 border border-[#32323e] font-bold text-xs tracking-wider uppercase rounded-xl transition-all cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-purple-400" />
              <span>SHARE DRIVE ACCESS</span>
            </button>
          </div>
        </div>

        {/* Options Card: Security Pin */}
        <div className="mt-6 rounded-2xl border border-[#2d244a] bg-[#161129]/90 overflow-hidden shadow-lg">
          <div className="px-5 sm:px-6 py-3.5 bg-[#1e1738]/90 border-b border-[#2d244a] flex items-center justify-between gap-3">
            <h3 className="text-sm sm:text-base font-bold text-white tracking-wide">
              Options
            </h3>
            <div className="flex items-center gap-2">
              {isPinDirty && (
                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[10px] font-semibold text-amber-300 uppercase tracking-wider">
                  Unsaved
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                  isPinActive
                    ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                    : securityPinEnabled && !securityPin.trim()
                      ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                      : "bg-white/5 border-white/10 text-gray-400"
                }`}
              >
                <ShieldCheck className="w-3 h-3" />
                {isPinActive
                  ? "Active"
                  : securityPinEnabled && !securityPin.trim()
                    ? "PIN Required"
                    : "Inactive"}
              </span>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white">
                Security Pin
              </div>
              <p className="text-xs sm:text-sm text-gray-400 mt-1 leading-relaxed">
                Enter a pin that will be required before opening the Launch Screen.
              </p>
              {securityPinEnabled && !securityPin.trim() && (
                <p className="text-[11px] text-amber-300 mt-1.5">
                  Masukkan kode PIN terlebih dahulu agar penguncian Launch Screen aktif.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                role="switch"
                aria-checked={securityPinEnabled}
                aria-label="Enable Security Pin"
                title={securityPinEnabled ? "Nonaktifkan Security Pin" : "Aktifkan Security Pin"}
                onClick={handleToggleSecurityPin}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${
                  securityPinEnabled
                    ? "bg-gradient-to-r from-[#8b35ff] to-[#7b2cbf] shadow-[0_0_12px_rgba(139,53,255,0.45)]"
                    : "bg-[#2a2738]"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    securityPinEnabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>

              <div className="relative flex items-center">
                <input
                  ref={pinInputRef}
                  type={showSecurityPin ? "text" : "password"}
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={12}
                  value={securityPin}
                  onChange={(e) => handlePinValueChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && saveCtx) {
                      e.preventDefault();
                      void saveCtx.triggerSave();
                    }
                  }}
                  placeholder="123456"
                  aria-label="Security Pin"
                  className={`w-40 sm:w-44 bg-[#100c1f] border border-[#362c59] focus:border-purple-500 rounded-xl pl-3.5 pr-10 py-2 text-sm font-mono tracking-widest text-white placeholder-gray-500 outline-none transition-all ${
                    !securityPinEnabled ? "opacity-60" : ""
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowSecurityPin((prev) => !prev)}
                  aria-label={showSecurityPin ? "Hide Security Pin" : "Show Security Pin"}
                  className="absolute right-2.5 p-1 text-gray-400 hover:text-white transition-colors cursor-pointer"
                >
                  {showSecurityPin ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>

              {isPinDirty && saveCtx && (
                <button
                  type="button"
                  disabled={isSavingSettings}
                  onClick={() => void saveCtx.triggerSave()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#8b35ff] to-[#7b2cbf] hover:opacity-90 disabled:opacity-60 text-white text-xs font-bold tracking-wider uppercase shadow-[0_0_14px_rgba(139,53,255,0.4)] transition-all cursor-pointer"
                >
                  {isSavingSettings ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{isSavingSettings ? "Saving..." : "Save"}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Danger Zone */}
        <div className="mt-6 bg-[#1c1316]/80 border border-red-900/40 rounded-2xl p-5 sm:p-6">
          <h3 className="text-sm sm:text-base font-bold text-red-400 tracking-wider uppercase mb-2">
            CLEAR EVENT GALLERY (DANGER ZONE)
          </h3>
          <p className="text-xs sm:text-sm text-gray-400 leading-relaxed mb-5">
            This action will permanently delete all photos and sessions associated with{" "}
            <span className="text-red-200 font-semibold">{displayEventTitle}</span>{" "}
            from both the database and cloud storage. Guests will no longer be able to view or download their files.
          </p>
          <button
            type="button"
            disabled={isDeletingAction || (totalFiles === 0 && sessions.length === 0)}
            onClick={openClearConfirmModal}
            className="w-full py-3.5 px-5 bg-[#451a1d] hover:bg-[#5c2226] active:scale-[0.99] disabled:opacity-50 border border-red-500/40 text-red-100 font-bold text-xs tracking-wider uppercase rounded-xl flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            <AlertCircle className="w-4 h-4 text-red-400" />
            <span>CLEAR ALL DATA</span>
          </button>
        </div>

        {/* Status Footer */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500 px-1">
          <span>
            {isLoading
              ? `Loading event ${displayEventCode}...`
              : `Active Event: ${displayEventTitle} (${displayEventCode}) • ${totalFiles} Files • ${sessions.length} Sessions (${formatStorageBytes(totalBytes)})`}
          </span>
        </div>
      </div>

      {/* FILE MANAGER MODAL */}
      {isDataModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 md:p-6">
          <div className="w-full h-full max-w-[1440px] bg-[#111115] sm:border sm:border-[#282834] sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {/* TOP BAR */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#15151b] border-b border-[#24242e]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#20202a] border border-[#2f2f3d] flex items-center justify-center text-gray-300">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm sm:text-base text-white tracking-wide">
                      {displayEventTitle} Files
                    </span>
                    <span className="px-2 py-0.5 bg-[#23232e] text-gray-300 text-[11px] font-semibold rounded-md">
                      {totalFiles} Files
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    Storage &gt; {displayEventCode} &gt; {categoryFilter.toUpperCase()}
                  </div>
                </div>
              </div>

              {/* Search Bar */}
              <div className="order-3 lg:order-2 w-full lg:w-96 xl:w-[440px] relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search files, guest leads, concepts, session code..."
                  className="w-full bg-[#1b1b22] border border-[#2b2b36] focus:border-purple-500 rounded-xl pl-10 pr-8 py-2 text-xs text-gray-200 placeholder-gray-500 outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Right Controls */}
              <div className="order-2 lg:order-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-2 bg-[#1e1e26] hover:bg-[#282833] border border-[#2f2f3c] rounded-xl text-xs font-medium text-gray-200 transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-purple-400" />
                  <span className="hidden sm:inline">Share Link</span>
                </button>

                <button
                  type="button"
                  disabled={isRefreshing}
                  onClick={() => void fetchEventData(true)}
                  title="Refresh Data"
                  className="p-2 bg-[#1e1e26] hover:bg-[#282833] border border-[#2f2f3c] rounded-xl text-gray-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
                </button>

                <button
                  type="button"
                  disabled={isBulkDownloading || files.length === 0}
                  onClick={() => void handleBulkDownload()}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-gray-200 disabled:opacity-50 text-black font-bold text-xs rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {isBulkDownloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isBulkDownloading ? "ZIPPING..." : "DOWNLOAD ALL (ZIP)"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsDataModalOpen(false)}
                  title="Close"
                  className="p-2 text-gray-400 hover:text-white hover:bg-[#24242e] rounded-xl transition-colors ml-1 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* FILTER TABS & VIEW CONTROLS BAR */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#131318] border-b border-[#22222b]">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
                <button
                  type="button"
                  onClick={() => setCategoryFilter("all")}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
                    categoryFilter === "all"
                      ? "bg-[#272732] text-white border-[#3e3e4e]"
                      : "bg-[#18181f] text-gray-400 border-[#252530]"
                  }`}
                >
                  <Folder className="w-3.5 h-3.5" />
                  <span>All Files</span>
                  <span className="px-1.5 py-0.2 bg-white/15 rounded text-[10px]">
                    {totalFiles}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCategoryFilter("photo")}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
                    categoryFilter === "photo"
                      ? "bg-[#272732] text-white border-[#3e3e4e]"
                      : "bg-[#18181f] text-gray-400 border-[#252530]"
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Photos</span>
                  <span className="px-1.5 py-0.2 bg-white/10 rounded text-[10px]">
                    {photoCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCategoryFilter("original")}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
                    categoryFilter === "original"
                      ? "bg-[#272732] text-white border-[#3e3e4e]"
                      : "bg-[#18181f] text-gray-400 border-[#252530]"
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Original Captures</span>
                  <span className="px-1.5 py-0.2 bg-white/10 rounded text-[10px]">
                    {origCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCategoryFilter("video")}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
                    categoryFilter === "video"
                      ? "bg-[#272732] text-white border-[#3e3e4e]"
                      : "bg-[#18181f] text-gray-400 border-[#252530]"
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Videos</span>
                  <span className="px-1.5 py-0.2 bg-white/10 rounded text-[10px]">
                    {videoCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCategoryFilter("leads")}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
                    categoryFilter === "leads"
                      ? "bg-[#272732] text-white border-[#3e3e4e]"
                      : "bg-[#18181f] text-gray-400 border-[#252530]"
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Guest Form Data</span>
                  <span className="px-1.5 py-0.2 bg-white/10 rounded text-[10px]">
                    {sessions.length}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2.5 ml-auto">
                <select
                  value={conceptFilter}
                  onChange={(e) => setConceptFilter(e.target.value)}
                  className="bg-[#1b1b22] border border-[#2c2c38] text-gray-200 text-xs rounded-lg px-3 py-1.5 outline-none focus:border-purple-500 cursor-pointer"
                >
                  <option value="ALL">All Concepts</option>
                  {availableConcepts.map((concept) => (
                    <option key={concept} value={concept}>
                      {concept}
                    </option>
                  ))}
                </select>

                <div className="flex items-center bg-[#1b1b22] border border-[#2c2c38] rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    title="Grid View"
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      viewMode === "grid"
                        ? "bg-[#2d2d3a] text-white"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    title="List View"
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      viewMode === "list"
                        ? "bg-[#2d2d3a] text-white"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setInspectorOpen(!inspectorOpen)}
                  title="Toggle File Details Panel"
                  className={`p-1.5 border rounded-lg transition-colors cursor-pointer ${
                    inspectorOpen
                      ? "bg-[#2d2d3a] border-[#3a3a4a] text-white"
                      : "bg-[#1b1b22] border-[#2c2c38] text-gray-400"
                  }`}
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* MAIN WORKSPACE */}
            <div className="flex-1 flex overflow-hidden relative">
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                {isLoading ? (
                  <div className="h-full min-h-[320px] flex flex-col items-center justify-center gap-3 text-gray-400">
                    <Loader2 className="w-7 h-7 animate-spin text-purple-400" />
                    <span className="text-xs font-medium">
                      Memuat data event dari database...
                    </span>
                  </div>
                ) : categoryFilter === "leads" ? (
                  // LEADS TABLE
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-[#181820] border border-[#282834] p-4 rounded-xl">
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          Guest Form Data &amp; Leads ({filteredSessions.length} Sessions)
                        </h3>
                        <p className="text-xs text-gray-400">
                          Data sesi pemotretan &amp; tamu pada event {displayEventTitle} ({displayEventCode}).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={exportLeadsCSV}
                        className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>EXPORT CSV</span>
                      </button>
                    </div>

                    {filteredSessions.length === 0 ? (
                      <div className="min-h-[240px] flex flex-col items-center justify-center text-center p-8 border border-dashed border-[#2a2a36] rounded-2xl bg-[#14141a]/50">
                        <FileSpreadsheet className="w-8 h-8 text-gray-500 mb-2" />
                        <h4 className="text-sm font-bold text-gray-200 mb-1">
                          Belum Ada Data Sesi Tamu
                        </h4>
                        <p className="text-xs text-gray-500 max-w-sm">
                          Data sesi tamu akan tercatat otomatis setiap kali pengunjung menyelesaikan pemotretan di booth.
                        </p>
                      </div>
                    ) : (
                      <div className="bg-[#16161d] border border-[#262632] rounded-xl overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-[#262632] text-[11px] font-bold uppercase tracking-wider text-gray-400 bg-[#1a1a22]">
                                <th className="py-3 px-4">Guest Name</th>
                                <th className="py-3 px-3">WhatsApp / Phone</th>
                                <th className="py-3 px-3">Email</th>
                                <th className="py-3 px-3">Selected Concept</th>
                                <th className="py-3 px-3">Session Code</th>
                                <th className="py-3 px-4 text-right">File</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#22222c] text-xs">
                              {filteredSessions.map((sessionItem) => {
                                const linkedFile = sessionItem.previewMediaId
                                  ? files.find((f) => f.id === sessionItem.previewMediaId)
                                  : files.find((f) => f.sessionId === sessionItem.id);
                                return (
                                  <tr
                                    key={sessionItem.id}
                                    onClick={() => {
                                      if (linkedFile) setSelectedFileId(linkedFile.id);
                                    }}
                                    className={`hover:bg-[#1e1e28] cursor-pointer ${
                                      linkedFile && linkedFile.id === selectedFileId
                                        ? "bg-purple-500/15"
                                        : ""
                                    }`}
                                  >
                                    <td className="py-3 px-4 font-semibold text-white">
                                      {sessionItem.guestName || "Walk-in Guest"}
                                    </td>
                                    <td className="py-3 px-3 text-gray-300 font-mono">
                                      {sessionItem.guestContact || "—"}
                                    </td>
                                    <td className="py-3 px-3 text-gray-400">
                                      {sessionItem.guestEmail || "—"}
                                    </td>
                                    <td className="py-3 px-3">
                                      <span className="px-2 py-0.5 bg-[#252532] rounded text-[11px] font-semibold text-purple-300">
                                        {sessionItem.concept}
                                      </span>
                                    </td>
                                    <td className="py-3 px-3 font-mono text-[11px] text-gray-400">
                                      {sessionItem.sessionCode}
                                    </td>
                                    <td className="py-3 px-4 text-right">
                                      {linkedFile ? (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setPreviewFile(linkedFile);
                                          }}
                                          className="text-xs text-purple-400 hover:underline font-medium cursor-pointer"
                                        >
                                          View Photo ({sessionItem.mediaCount})
                                        </button>
                                      ) : (
                                        <span className="text-[11px] text-gray-500">
                                          No Media
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                ) : filteredFiles.length === 0 ? (
                  // EMPTY STATE
                  <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center p-8 border border-dashed border-[#2a2a36] rounded-2xl bg-[#14141a]/50">
                    <div className="w-12 h-12 rounded-xl bg-[#1f1f29] text-gray-400 flex items-center justify-center mb-3">
                      <FolderOpen className="w-6 h-6" />
                    </div>
                    <h4 className="text-sm font-bold text-gray-200 mb-1">
                      No Files Found
                    </h4>
                    <p className="text-xs text-gray-500 max-w-xs mb-4">
                      {files.length === 0
                        ? `Belum ada file hasil pemotretan tersimpan di database untuk event ${displayEventCode}.`
                        : categoryFilter === "video"
                          ? "Belum ada video render pada sesi event ini."
                          : "Tidak ada file yang sesuai dengan filter atau pencarian Anda."}
                    </p>
                    {files.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter("all");
                          setConceptFilter("ALL");
                          setSearchQuery("");
                        }}
                        className="px-4 py-2 bg-[#252532] hover:bg-[#303040] text-gray-200 text-xs font-semibold rounded-xl cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                ) : viewMode === "list" ? (
                  // LIST VIEW
                  <div className="bg-[#16161d] border border-[#262632] rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#262632] text-[11px] font-bold uppercase tracking-wider text-gray-400 bg-[#1a1a22]">
                            <th className="py-3 px-4">Preview &amp; File Name</th>
                            <th className="py-3 px-3">Type</th>
                            <th className="py-3 px-3">Concept</th>
                            <th className="py-3 px-3">Date</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#22222c] text-xs">
                          {filteredFiles.map((file) => {
                            const isSelected = file.id === selectedFileId;
                            return (
                              <tr
                                key={file.id}
                                onClick={() => setSelectedFileId(file.id)}
                                className={`cursor-pointer transition-colors ${
                                  isSelected
                                    ? "bg-purple-500/15"
                                    : "hover:bg-[#1e1e27]"
                                }`}
                              >
                                <td className="py-2.5 px-4">
                                  <div className="flex items-center gap-3">
                                    {file.type === "video" ? (
                                      <video
                                        src={file.url}
                                        muted
                                        playsInline
                                        className="w-10 h-12 object-cover rounded-md border border-[#30303d] shrink-0 bg-black"
                                      />
                                    ) : (
                                      /* eslint-disable-next-line @next/next/no-img-element */
                                      <img
                                        src={file.url}
                                        alt={file.name}
                                        className="w-10 h-12 object-cover rounded-md border border-[#30303d] shrink-0 bg-black"
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <div className="font-medium text-gray-200 truncate max-w-[220px] sm:max-w-[300px]">
                                        {file.name}
                                      </div>
                                      <div className="text-[11px] text-gray-500">
                                        {file.sizeLabel} •{" "}
                                        {file.guestName || file.sessionCode}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                      file.type === "photo"
                                        ? "bg-blue-500/20 text-blue-300"
                                        : file.type === "video"
                                          ? "bg-pink-500/20 text-pink-300"
                                          : "bg-gray-700/60 text-gray-300"
                                    }`}
                                  >
                                    {file.type}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-gray-300 font-medium">
                                  {file.concept}
                                </td>
                                <td className="py-2.5 px-3 text-gray-400">
                                  {formatDisplayDate(file.createdAt)}
                                </td>
                                <td className="py-2.5 px-4 text-right">
                                  <div
                                    className="inline-flex items-center gap-1.5"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setPreviewFile(file)}
                                      title="View"
                                      className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a36] rounded-lg cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={downloadingFileId === file.id}
                                      onClick={() => void handleDownloadSingle(file)}
                                      title="Download"
                                      className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a36] rounded-lg cursor-pointer disabled:opacity-50"
                                    >
                                      {downloadingFileId === file.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Download className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    {file.type !== "video" && (
                                      <button
                                        type="button"
                                        disabled={printingFileId === file.id}
                                        onClick={() => void handlePrintSingle(file)}
                                        title="Print"
                                        className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2a2a36] rounded-lg cursor-pointer disabled:opacity-50"
                                      >
                                        {printingFileId === file.id ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Printer className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => confirmDeleteSingle(file)}
                                      title="Delete"
                                      className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  // GRID VIEW
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
                    {filteredFiles.map((file) => {
                      const isSelected = file.id === selectedFileId;
                      return (
                        <div
                          key={file.id}
                          onClick={() => setSelectedFileId(file.id)}
                          className={`group bg-[#181820] rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col ${
                            isSelected
                              ? "border-white ring-2 ring-white/25 shadow-lg shadow-black/50"
                              : "border-[#262632] hover:border-[#3e3e50]"
                          }`}
                        >
                          <div className="relative aspect-[3/4] bg-[#0f0f13] overflow-hidden">
                            {file.type === "video" ? (
                              <video
                                src={file.url}
                                muted
                                playsInline
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={file.url}
                                alt={file.name}
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                              />
                            )}
                            <span className="absolute bottom-2 right-2 px-2 py-0.5 bg-black/80 backdrop-blur-md border border-white/15 rounded text-[9px] font-bold tracking-wider uppercase text-white">
                              {file.type}
                            </span>
                          </div>

                          <div className="p-2.5 flex-1 flex flex-col justify-between bg-[#17171e]">
                            <div>
                              <div
                                className="text-[11px] font-semibold text-gray-200 truncate"
                                title={file.name}
                              >
                                {file.name}
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-gray-400 mt-1">
                                <span className="truncate uppercase font-medium text-gray-400">
                                  {file.concept}
                                </span>
                                <span className="shrink-0 ml-1 text-gray-500">
                                  {formatDisplayDate(file.createdAt)}
                                </span>
                              </div>
                            </div>

                            <div
                              className="flex items-center justify-end gap-2.5 pt-2.5 mt-2 border-t border-[#24242f]"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => setPreviewFile(file)}
                                title="View Photo"
                                className="text-gray-400 hover:text-white transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={downloadingFileId === file.id}
                                onClick={() => void handleDownloadSingle(file)}
                                title="Download File"
                                className="text-gray-400 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {downloadingFileId === file.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {file.type !== "video" && (
                                <button
                                  type="button"
                                  disabled={printingFileId === file.id}
                                  onClick={() => void handlePrintSingle(file)}
                                  title="Print Photo"
                                  className="text-gray-400 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  {printingFileId === file.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Printer className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => confirmDeleteSingle(file)}
                                title="Delete File"
                                className="text-gray-400 hover:text-red-400 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* RIGHT INSPECTOR SIDEBAR */}
              {inspectorOpen && currentFile && (
                <div className="w-full sm:w-[340px] lg:w-[370px] bg-[#15151b] border-l border-[#24242e] flex flex-col shrink-0 overflow-y-auto absolute sm:static inset-0 z-20">
                  <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242e]">
                    <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-gray-300">
                      <Info className="w-4 h-4 text-gray-400" />
                      <span>FILE DETAILS</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectorOpen(false)}
                      className="text-gray-400 hover:text-white p-1 rounded-lg cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div
                        className="w-full aspect-[4/3] bg-[#0b0b0e] border border-[#252530] rounded-xl overflow-hidden flex items-center justify-center p-2 cursor-pointer group relative"
                        onClick={() => setPreviewFile(currentFile)}
                      >
                        {currentFile.type === "video" ? (
                          <video
                            src={currentFile.url}
                            muted
                            playsInline
                            className="h-full w-auto object-contain rounded shadow"
                          />
                        ) : (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={currentFile.url}
                            alt={currentFile.name}
                            className="h-full w-auto object-contain rounded shadow"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <span className="px-3 py-1.5 bg-black/80 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5">
                            <Maximize2 className="w-3.5 h-3.5" /> Full Preview
                          </span>
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                          RESOLVED FILE NAME
                        </div>
                        <div className="text-xs font-mono text-gray-200 break-all bg-[#1b1b22] px-3 py-2 rounded-lg border border-[#282834]">
                          {currentFile.name}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                            CONCEPT / THEME
                          </div>
                          <div className="text-xs font-bold text-white mt-0.5">
                            {currentFile.concept}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                            FILE SIZE
                          </div>
                          <div className="text-xs font-semibold text-gray-200 mt-0.5">
                            {currentFile.sizeLabel}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                            SESSION CODE
                          </div>
                          <div
                            className="text-[11px] font-mono text-gray-300 mt-0.5 truncate"
                            title={currentFile.sessionCode}
                          >
                            {currentFile.sessionCode}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                            CREATED TIME
                          </div>
                          <div className="text-xs font-semibold text-gray-200 mt-0.5">
                            {formatDisplayDate(currentFile.createdAt)} •{" "}
                            {formatDisplayTime(currentFile.createdAt)}
                          </div>
                        </div>
                      </div>

                      <div className="pt-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">
                          <FileText className="w-3.5 h-3.5" />
                          <span>GUEST SUBMITTED DATA</span>
                        </div>
                        <div className="bg-[#1b1b23] border border-[#292935] rounded-xl p-3 space-y-2">
                          <div>
                            <div className="text-[9px] font-bold uppercase tracking-wider text-gray-500">
                              SELECTED CONCEPT
                            </div>
                            <div className="text-xs font-bold text-white">
                              {currentFile.concept}
                            </div>
                          </div>
                          <div className="pt-1.5 border-t border-[#262632] space-y-1 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-gray-400">
                                {currentFile.guestName || "Walk-in Guest"}
                              </span>
                              <span className="font-mono text-gray-300">
                                {currentFile.guestContact || "—"}
                              </span>
                            </div>
                            {currentFile.guestEmail && (
                              <div className="text-gray-400 truncate">
                                {currentFile.guestEmail}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-[#24242e]">
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={downloadingFileId === currentFile.id}
                          onClick={() => void handleDownloadSingle(currentFile)}
                          className="py-2.5 px-3 bg-white hover:bg-gray-200 disabled:opacity-50 active:scale-[0.98] text-black font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          {downloadingFileId === currentFile.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>DOWNLOAD</span>
                        </button>
                        <button
                          type="button"
                          disabled={
                            currentFile.type === "video" ||
                            printingFileId === currentFile.id
                          }
                          onClick={() => void handlePrintSingle(currentFile)}
                          className="py-2.5 px-3 bg-[#22222b] hover:bg-[#2c2c38] disabled:opacity-50 active:scale-[0.98] border border-[#323240] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:cursor-not-allowed"
                        >
                          {printingFileId === currentFile.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Printer className="w-3.5 h-3.5" />
                          )}
                          <span>PRINT PHOTO</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenGuestPage(currentFile)}
                        className="w-full py-2.5 px-4 bg-[#1c1c24] hover:bg-[#252530] border border-[#2e2e3b] text-gray-200 font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
                        <span>OPEN GUEST DOWNLOAD PAGE</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(currentFile.name);
                            showToast(
                              `Copied file name: ${currentFile.name}`,
                              "success"
                            );
                          }}
                          className="flex-1 py-2.5 px-3 bg-[#1c1c24] hover:bg-[#252530] border border-[#2e2e3b] text-gray-300 font-medium text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5 text-gray-400" />
                          <span>Copy File Name</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => confirmDeleteSingle(currentFile)}
                          title="Delete File"
                          className="p-2.5 bg-[#2a1619] hover:bg-[#3d1e22] border border-red-500/30 text-red-400 rounded-xl transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW MODAL */}
      {previewFile && (
        <div className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-3xl w-full bg-[#16161d] border border-[#2d2d3a] rounded-2xl overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#262632]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="px-2 py-0.5 bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded text-[10px] font-bold uppercase">
                  {previewFile.type}
                </span>
                <span className="text-xs font-mono text-gray-200 truncate">
                  {previewFile.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="text-gray-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#0b0b0e] flex items-center justify-center p-4 max-h-[70vh] overflow-hidden">
              {previewFile.type === "video" ? (
                <video
                  src={previewFile.url}
                  controls
                  autoPlay
                  className="max-h-[65vh] rounded-lg shadow-lg"
                />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewFile.url}
                  alt="Preview"
                  className="max-h-[65vh] w-auto object-contain rounded-lg shadow-lg"
                />
              )}
            </div>
            <div className="px-5 py-3.5 bg-[#1a1a22] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-gray-400">
                Concept:{" "}
                <span className="text-white font-semibold">
                  {previewFile.concept}
                </span>{" "}
                • Guest:{" "}
                <span className="text-gray-200">
                  {previewFile.guestName || "Walk-in Guest"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {previewFile.type !== "video" && (
                  <button
                    type="button"
                    disabled={printingFileId === previewFile.id}
                    onClick={() => void handlePrintSingle(previewFile)}
                    className="px-3.5 py-2 bg-[#252530] hover:bg-[#323240] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                )}
                <button
                  type="button"
                  disabled={downloadingFileId === previewFile.id}
                  onClick={() => void handleDownloadSingle(previewFile)}
                  className="px-4 py-2 bg-white hover:bg-gray-200 text-black text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHARE DRIVE MODAL */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#16161d] border border-[#2c2c38] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-purple-500/15 text-purple-400 flex items-center justify-center">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Share Drive Access
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Direct link for clients &amp; {displayEventTitle} organizers
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    Public Gallery &amp; Storage URL
                  </label>
                  <button
                    type="button"
                    disabled={isRegeneratingLink || !eventCode}
                    onClick={() => void handleRegenerateShareToken()}
                    className="text-[11px] text-purple-400 hover:text-purple-300 font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${isRegeneratingLink ? "animate-spin" : ""}`}
                    />
                    <span>Reset Link</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl || "Memuat share link..."}
                    className="flex-1 bg-[#101015] border border-[#2a2a36] rounded-xl px-3 py-2.5 text-xs text-gray-200 font-mono outline-none"
                  />
                  <button
                    type="button"
                    disabled={!shareUrl}
                    onClick={() => {
                      if (!shareUrl) return;
                      void navigator.clipboard.writeText(shareUrl);
                      showToast(
                        "Shareable drive link copied to clipboard!",
                        "success"
                      );
                    }}
                    className="px-3.5 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0"
                  >
                    Copy
                  </button>
                </div>
              </div>

              <div className="p-3.5 bg-[#111116] border border-[#24242f] rounded-xl space-y-2.5">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs text-gray-200 font-medium">
                    Enable Public Drive Access
                  </span>
                  <input
                    type="checkbox"
                    disabled={isSavingShare}
                    checked={activeDriveShare.enabled}
                    onChange={(e) =>
                      void updateDriveShareSetting({ enabled: e.target.checked })
                    }
                    className="accent-purple-500 w-4 h-4 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs text-gray-300">
                    Allow Bulk ZIP Download
                  </span>
                  <input
                    type="checkbox"
                    disabled={isSavingShare}
                    checked={activeDriveShare.allowBulkZip}
                    onChange={(e) =>
                      void updateDriveShareSetting({
                        allowBulkZip: e.target.checked,
                      })
                    }
                    className="accent-purple-500 w-4 h-4 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs text-gray-300">
                    Show Original Camera Captures
                  </span>
                  <input
                    type="checkbox"
                    disabled={isSavingShare}
                    checked={activeDriveShare.showOriginalCaptures}
                    onChange={(e) =>
                      void updateDriveShareSetting({
                        showOriginalCaptures: e.target.checked,
                      })
                    }
                    className="accent-purple-500 w-4 h-4 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs text-gray-300">
                    Hide Guest Personal Leads (CSV)
                  </span>
                  <input
                    type="checkbox"
                    disabled={isSavingShare}
                    checked={activeDriveShare.hideGuestLeads}
                    onChange={(e) =>
                      void updateDriveShareSetting({
                        hideGuestLeads: e.target.checked,
                      })
                    }
                    className="accent-purple-500 w-4 h-4 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3">
              {shareUrl && activeDriveShare.enabled ? (
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-[#20202b] hover:bg-[#2a2a38] text-purple-300 text-xs font-semibold rounded-xl flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Drive</span>
                </a>
              ) : (
                <span className="text-[11px] text-gray-500">
                  Link publik dinonaktifkan
                </span>
              )}

              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="px-5 py-2 bg-[#252530] hover:bg-[#30303e] text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL */}
      {confirmConfig.isOpen && (
        <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#181316] border border-red-500/30 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-red-400 mb-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">
                {confirmConfig.title}
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-gray-300 leading-relaxed mb-6">
              {confirmConfig.message}
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDeletingAction}
                onClick={() =>
                  setConfirmConfig((prev) => ({ ...prev, isOpen: false }))
                }
                className="px-4 py-2.5 bg-[#24242e] hover:bg-[#2f2f3c] text-gray-200 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingAction}
                onClick={() => void confirmConfig.onConfirm()}
                className="px-4 py-2.5 bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer"
              >
                {isDeletingAction && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{confirmConfig.actionText}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOASTS */}
      <div className="fixed bottom-5 right-5 z-[80] flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-xl text-xs font-medium backdrop-blur-md transition-all duration-300 ${
              t.type === "success"
                ? "bg-[#17261e] border-emerald-500/40 text-emerald-200"
                : t.type === "error"
                  ? "bg-[#29171a] border-red-500/40 text-red-200"
                  : "bg-[#1c1c26] border-purple-500/40 text-gray-200"
            }`}
          >
            {t.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : t.type === "error" ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <Info className="w-4 h-4 shrink-0" />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
