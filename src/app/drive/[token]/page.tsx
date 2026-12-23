"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { saveAs } from "file-saver";
import {
  AlertCircle,
  Camera,
  Download,
  Eye,
  FileSpreadsheet,
  Folder,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Video,
  X,
} from "lucide-react";
import {
  buildGuestLeadsCsv,
  type DataMediaFileItem,
  type DataSessionLeadItem,
  downloadEventFilesAsZip,
  downloadSingleMediaFile,
  type DriveShareApiResponse,
  formatDisplayDate,
  formatStorageBytes,
} from "@/lib/data-maintenance-helpers";
import type { DriveShareConfig } from "@/lib/event-settings-types";

function DriveShareContent() {
  const { token } = useParams<{ token: string }>();
  const searchParams = useSearchParams();
  const initialFileId = searchParams.get("file");

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [eventInfo, setEventInfo] = useState<{
    code: string;
    title: string;
    description: string | null;
  } | null>(null);
  const [driveShare, setDriveShare] = useState<DriveShareConfig>({
    enabled: true,
    allowBulkZip: true,
    showOriginalCaptures: true,
    hideGuestLeads: false,
  });
  const [files, setFiles] = useState<DataMediaFileItem[]>([]);
  const [sessions, setSessions] = useState<DataSessionLeadItem[]>([]);
  const [concepts, setConcepts] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [conceptFilter, setConceptFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [previewFile, setPreviewFile] = useState<DataMediaFileItem | null>(null);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadDrive = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/drive/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as
        | DriveShareApiResponse
        | null;

      if (!res.ok || !data?.ok || !data.event) {
        setErrorMsg(data?.error || "Gagal memuat akses Drive event.");
        return;
      }

      const loadedFiles = data.files ?? [];
      setEventInfo(data.event);
      if (data.driveShare) setDriveShare(data.driveShare);
      setFiles(loadedFiles);
      setSessions(data.sessions ?? []);
      setConcepts(data.concepts ?? []);

      if (initialFileId) {
        const matched = loadedFiles.find((f) => f.id === initialFileId);
        if (matched) setPreviewFile(matched);
      }
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan saat membuka Drive event.");
    } finally {
      setIsLoading(false);
    }
  }, [token, initialFileId]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    async function loadInitialDrive() {
      try {
        const res = await fetch(`/api/drive/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as
          | DriveShareApiResponse
          | null;

        if (cancelled) return;

        if (!res.ok || !data?.ok || !data.event) {
          setErrorMsg(data?.error || "Gagal memuat akses Drive event.");
          return;
        }

        const loadedFiles = data.files ?? [];
        setErrorMsg(null);
        setEventInfo(data.event);
        if (data.driveShare) setDriveShare(data.driveShare);
        setFiles(loadedFiles);
        setSessions(data.sessions ?? []);
        setConcepts(data.concepts ?? []);

        if (initialFileId) {
          const matched = loadedFiles.find((f) => f.id === initialFileId);
          if (matched) setPreviewFile(matched);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg("Terjadi kesalahan jaringan saat membuka Drive event.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadInitialDrive();

    return () => {
      cancelled = true;
    };
  }, [token, initialFileId]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const filteredFiles = useMemo(() => {
    return files.filter((f) => {
      if (categoryFilter === "photo" && f.type !== "photo") return false;
      if (categoryFilter === "original" && f.type !== "original") return false;
      if (categoryFilter === "video" && f.type !== "video") return false;
      if (conceptFilter !== "ALL" && f.concept !== conceptFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const hay =
          `${f.name} ${f.concept} ${f.sessionCode} ${f.guestName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [files, categoryFilter, conceptFilter, searchQuery]);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (conceptFilter !== "ALL" && s.concept !== conceptFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const hay =
          `${s.sessionCode} ${s.concept} ${s.guestName} ${s.guestContact} ${s.guestEmail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sessions, conceptFilter, searchQuery]);

  const photoCount = files.filter((f) => f.type === "photo").length;
  const origCount = files.filter((f) => f.type === "original").length;
  const videoCount = files.filter((f) => f.type === "video").length;
  const totalBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);

  const handleSingleDownload = async (file: DataMediaFileItem) => {
    if (!token) return;
    setDownloadingId(file.id);
    try {
      await downloadSingleMediaFile({
        file,
        proxyUrl: `/api/drive/${encodeURIComponent(token)}?proxyMediaId=${encodeURIComponent(file.id)}`,
      });
      showNotice(`Berhasil mengunduh ${file.name}`);
    } catch {
      showNotice("Gagal mengunduh file.");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleBulkZip = async () => {
    if (!token || !driveShare.allowBulkZip || files.length === 0) return;
    setIsDownloadingZip(true);
    try {
      const result = await downloadEventFilesAsZip({
        eventCode: eventInfo?.code || "EVENT",
        files,
        sessions: driveShare.hideGuestLeads ? [] : sessions,
        includeLeadsCsv: !driveShare.hideGuestLeads,
        getProxyUrl: (file) =>
          `/api/drive/${encodeURIComponent(token)}?proxyMediaId=${encodeURIComponent(file.id)}`,
      });
      showNotice(
        `ZIP selesai (${result.downloadedCount} file${result.failedCount > 0 ? `, ${result.failedCount} gagal` : ""})`
      );
    } catch {
      showNotice("Gagal membuat arsip ZIP.");
    } finally {
      setIsDownloadingZip(false);
    }
  };

  const handleExportCsv = () => {
    if (driveShare.hideGuestLeads) return;
    const csv = buildGuestLeadsCsv(filteredSessions, filteredFiles);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    saveAs(blob, `${eventInfo?.code || "EVENT"}_Guest_Leads.csv`);
    showNotice("CSV Guest Leads berhasil diekspor!");
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#07050d] text-gray-300 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-purple-400" />
        <span className="text-xs font-semibold tracking-wider uppercase">
          Memuat Event Drive...
        </span>
      </div>
    );
  }

  if (errorMsg || !eventInfo) {
    return (
      <div className="min-h-screen bg-[#07050d] text-gray-200 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#12101a] border border-rose-500/30 rounded-2xl p-6 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-base font-bold text-white">Drive Tidak Tersedia</h1>
          <p className="text-xs text-gray-400 leading-relaxed">
            {errorMsg || "Link Drive tidak ditemukan."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09080f] text-gray-200">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#111018]/95 backdrop-blur-md border-b border-[#252433] px-4 sm:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-300 flex items-center justify-center">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold text-white tracking-wide uppercase">
                  {eventInfo.title} Drive
                </h1>
                <span className="px-2 py-0.5 rounded bg-[#232232] text-[10px] font-mono font-bold text-purple-300">
                  {eventInfo.code}
                </span>
              </div>
              <p className="text-[11px] text-gray-400">
                {files.length} Files • {formatStorageBytes(totalBytes)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari foto, konsep, kode sesi..."
                className="w-full bg-[#191822] border border-[#2b2a3a] focus:border-purple-500 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadDrive()}
              title="Refresh"
              className="p-2 bg-[#191822] hover:bg-[#232230] border border-[#2b2a3a] rounded-xl text-gray-300 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {driveShare.allowBulkZip && (
              <button
                type="button"
                disabled={isDownloadingZip || files.length === 0}
                onClick={() => void handleBulkZip()}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-gray-200 disabled:opacity-50 text-black font-bold text-xs rounded-xl cursor-pointer shrink-0"
              >
                {isDownloadingZip ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{isDownloadingZip ? "ZIPPING..." : "DOWNLOAD ALL (ZIP)"}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Filter Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
              categoryFilter === "all"
                ? "bg-[#272734] text-white border-[#44445a]"
                : "bg-[#15141d] text-gray-400 border-[#262534]"
            }`}
          >
            <Folder className="w-3.5 h-3.5" />
            <span>All ({files.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setCategoryFilter("photo")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
              categoryFilter === "photo"
                ? "bg-[#272734] text-white border-[#44445a]"
                : "bg-[#15141d] text-gray-400 border-[#262534]"
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Photos ({photoCount})</span>
          </button>

          {driveShare.showOriginalCaptures && (
            <button
              type="button"
              onClick={() => setCategoryFilter("original")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
                categoryFilter === "original"
                  ? "bg-[#272734] text-white border-[#44445a]"
                  : "bg-[#15141d] text-gray-400 border-[#262534]"
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Originals ({origCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setCategoryFilter("video")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
              categoryFilter === "video"
                ? "bg-[#272734] text-white border-[#44445a]"
                : "bg-[#15141d] text-gray-400 border-[#262534]"
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>Videos ({videoCount})</span>
          </button>

          {!driveShare.hideGuestLeads && (
            <button
              type="button"
              onClick={() => setCategoryFilter("leads")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
                categoryFilter === "leads"
                  ? "bg-[#272734] text-white border-[#44445a]"
                  : "bg-[#15141d] text-gray-400 border-[#262534]"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Guest Leads ({sessions.length})</span>
            </button>
          )}
        </div>

        <select
          value={conceptFilter}
          onChange={(e) => setConceptFilter(e.target.value)}
          className="bg-[#181722] border border-[#2b2a3a] text-gray-200 text-xs rounded-lg px-3 py-1.5 outline-none"
        >
          <option value="ALL">All Concepts</option>
          {concepts.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-8 pb-12">
        {categoryFilter === "leads" && !driveShare.hideGuestLeads ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#15141e] border border-[#262534] p-4 rounded-xl">
              <div>
                <h2 className="text-sm font-bold text-white">
                  Guest Leads ({filteredSessions.length})
                </h2>
                <p className="text-xs text-gray-400">
                  Data sesi tamu event {eventInfo.title}.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>EXPORT CSV</span>
              </button>
            </div>

            <div className="bg-[#14131d] border border-[#262534] rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#262534] bg-[#191824] text-[11px] uppercase text-gray-400">
                    <th className="py-3 px-4">Guest Name</th>
                    <th className="py-3 px-3">Phone</th>
                    <th className="py-3 px-3">Email</th>
                    <th className="py-3 px-3">Concept</th>
                    <th className="py-3 px-3">Session</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222130]">
                  {filteredSessions.map((s) => (
                    <tr key={s.id} className="hover:bg-[#1c1b29]">
                      <td className="py-3 px-4 font-semibold text-white">
                        {s.guestName || "Walk-in Guest"}
                      </td>
                      <td className="py-3 px-3 font-mono text-gray-300">
                        {s.guestContact || "—"}
                      </td>
                      <td className="py-3 px-3 text-gray-400">
                        {s.guestEmail || "—"}
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 bg-[#252436] rounded text-[11px] text-purple-300">
                          {s.concept}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-gray-400">
                        {s.sessionCode}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="min-h-[300px] flex flex-col items-center justify-center text-center border border-dashed border-[#2a293a] rounded-2xl p-8 bg-[#12111a]">
            <FolderOpen className="w-8 h-8 text-gray-500 mb-2" />
            <p className="text-sm font-semibold text-gray-300">
              Belum ada file yang tersedia
            </p>
            <p className="text-xs text-gray-500 mt-1">
              File hasil pemotretan akan muncul otomatis di sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {filteredFiles.map((file) => (
              <div
                key={file.id}
                className="bg-[#15141e] border border-[#262534] hover:border-purple-500/40 rounded-xl overflow-hidden flex flex-col group"
              >
                <div
                  onClick={() => setPreviewFile(file)}
                  className="relative aspect-[3/4] bg-[#0b0a10] overflow-hidden cursor-pointer"
                >
                  {file.type === "video" ? (
                    <video
                      src={file.url}
                      className="w-full h-full object-cover"
                      muted
                      playsInline
                    />
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={file.url}
                      alt={file.name}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  )}
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 bg-black/80 border border-white/15 rounded text-[9px] font-bold uppercase text-white">
                    {file.type}
                  </span>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <div
                      className="text-xs font-semibold text-white truncate"
                      title={file.name}
                    >
                      {file.name}
                    </div>
                    <div className="text-[10px] text-gray-400 flex items-center justify-between mt-1">
                      <span className="truncate">{file.concept}</span>
                      <span className="shrink-0 ml-1">
                        {formatDisplayDate(file.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#242332]">
                    <button
                      type="button"
                      onClick={() => setPreviewFile(file)}
                      className="text-[11px] text-gray-300 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Preview
                    </button>
                    <button
                      type="button"
                      disabled={downloadingId === file.id}
                      onClick={() => void handleSingleDownload(file)}
                      className="text-[11px] font-semibold text-purple-300 hover:text-purple-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingId === file.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Download</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Preview Modal */}
      {previewFile && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-3xl w-full bg-[#15141e] border border-[#2d2c3d] rounded-2xl overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#252434]">
              <span className="text-xs font-mono text-gray-200 truncate">
                {previewFile.name}
              </span>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="text-gray-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#09080f] p-4 flex items-center justify-center max-h-[70vh]">
              {previewFile.type === "video" ? (
                <video
                  src={previewFile.url}
                  controls
                  autoPlay
                  className="max-h-[65vh] rounded-lg"
                />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewFile.url}
                  alt={previewFile.name}
                  className="max-h-[65vh] w-auto object-contain rounded-lg"
                />
              )}
            </div>
            <div className="px-5 py-3.5 bg-[#191824] flex items-center justify-between gap-3">
              <div className="text-xs text-gray-400">
                Concept: <span className="text-white font-semibold">{previewFile.concept}</span>
                {" • "}
                <span>{previewFile.sizeLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleSingleDownload(previewFile)}
                className="px-4 py-2 bg-white hover:bg-gray-200 text-black text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#1a1826] border border-purple-500/40 text-purple-100 text-xs font-medium px-4 py-2.5 rounded-xl shadow-xl">
          {notice}
        </div>
      )}
    </div>
  );
}

export default function DriveSharePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07050d] text-gray-400 flex items-center justify-center text-xs">
          Memuat Drive...
        </div>
      }
    >
      <DriveShareContent />
    </Suspense>
  );
}
