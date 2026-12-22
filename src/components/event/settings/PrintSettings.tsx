"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEventSettingsSave } from "@/components/event/EventSettingsContext";
import {
  DEFAULT_PRINT_SETTINGS_CONFIG,
  type PrintSettingsConfig,
  type PrintSharpeningLevel,
  type PrinterDeviceConfig,
  type PrinterOrientation,
} from "@/lib/event-settings-types";
import {
  buildTestPageDataUrl,
  type DetectedSystemPrinter,
  executeBoothPrint,
  fetchSystemPrinters,
  getEventPrintCount,
  resetEventPrintCount,
} from "@/lib/printer-client";

interface PrintSettingsProps {
  eventCode?: string;
  eventTitle?: string;
  config: PrintSettingsConfig;
  setConfig: React.Dispatch<React.SetStateAction<PrintSettingsConfig>>;
}

const DEFAULT_PAPER_PRESETS = [
  "4x6 (10x15 cm)",
  "5x7 (13x18 cm)",
  "6x8 (15x20 cm)",
  "A4",
  "A5",
];

const FINISH_PRESETS = ["Glossy", "Matte", "Luster"];

export default function PrintSettings({
  eventCode = "",
  eventTitle = "Cekreks Event",
  config,
  setConfig,
}: PrintSettingsProps) {
  const saveCtx = useEventSettingsSave();

  const [activeTab, setActiveTab] = useState<"main" | "secondary">("main");
  const [detectedPrinters, setDetectedPrinters] = useState<DetectedSystemPrinter[]>([]);
  const [isScanningPrinters, setIsScanningPrinters] = useState(false);
  const [printerScanNote, setPrinterScanNote] = useState<string | null>(null);
  const [hostSupported, setHostSupported] = useState<boolean>(true);
  const [isPrintingTest, setIsPrintingTest] = useState(false);
  const [printedCount, setPrintedCount] = useState<number>(() =>
    getEventPrintCount(eventCode)
  );

  const [toast, setToast] = useState<{
    msg: string;
    type: "info" | "success" | "error";
    visible: boolean;
  }>({ msg: "", type: "info", visible: false });
  const [modals, setModals] = useState<{ config: boolean; props: boolean }>({
    config: false,
    props: false,
  });
  const [customPrinterInput, setCustomPrinterInput] = useState("");

  const showToast = useCallback(
    (msg: string, type: "info" | "success" | "error" = "info") => {
      setToast({ msg, type, visible: true });
      setTimeout(() => {
        setToast((prev) =>
          prev.msg === msg ? { ...prev, visible: false } : prev
        );
      }, 2800);
    },
    []
  );

  const scanPrinters = useCallback(
    async (notify = false) => {
      setIsScanningPrinters(true);
      try {
        const res = await fetchSystemPrinters();
        setHostSupported(res.supported);
        setDetectedPrinters(res.printers);
        if (res.reason) {
          setPrinterScanNote(res.reason);
        } else if (res.error) {
          setPrinterScanNote(res.error);
        } else {
          setPrinterScanNote(null);
        }

        if (res.ok && res.printers.length > 0) {
          // If current printer still uses default placeholder name not installed on host,
          // keep user choice unless they pick from Configure, or show helper badge.
          if (notify) {
            showToast(
              `${res.printers.length} printer terdeteksi di sistem`,
              "success"
            );
          }
        } else if (notify) {
          showToast(
            res.reason || res.error || "Tidak ada printer terdeteksi di host",
            "info"
          );
        }
      } finally {
        setIsScanningPrinters(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void scanPrinters(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [scanPrinters]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPrintedCount(getEventPrintCount(eventCode));
    }, 0);
    return () => clearTimeout(timer);
  }, [eventCode]);

  const updateConfig = useCallback(
    (patch: Partial<PrintSettingsConfig>) => {
      setConfig((prev) => ({ ...prev, ...patch }));
    },
    [setConfig]
  );

  const updatePrinter = useCallback(
    <K extends keyof PrinterDeviceConfig>(
      key: K,
      value: PrinterDeviceConfig[K]
    ) => {
      setConfig((prev) => ({
        ...prev,
        printers: {
          ...prev.printers,
          [activeTab]: {
            ...prev.printers[activeTab],
            [key]: value,
          },
        },
      }));
    },
    [activeTab, setConfig]
  );

  const activeP = config.printers[activeTab];

  const matchedSystemPrinter = useMemo(
    () =>
      detectedPrinters.find(
        (p) => p.name.toLowerCase() === activeP.name.trim().toLowerCase()
      ) ?? null,
    [activeP.name, detectedPrinters]
  );

  const paperOptions = useMemo(() => {
    const merged = [...DEFAULT_PAPER_PRESETS];
    if (matchedSystemPrinter?.paperSizes) {
      for (const size of matchedSystemPrinter.paperSizes) {
        if (!merged.some((m) => m.toLowerCase() === size.toLowerCase())) {
          merged.push(size);
        }
      }
    }
    if (
      activeP.paper &&
      !merged.some((m) => m.toLowerCase() === activeP.paper.toLowerCase())
    ) {
      merged.unshift(activeP.paper);
    }
    return merged;
  }, [activeP.paper, matchedSystemPrinter]);

  const resetDefaults = () => {
    setConfig({
      ...DEFAULT_PRINT_SETTINGS_CONFIG,
      printers: {
        main: { ...DEFAULT_PRINT_SETTINGS_CONFIG.printers.main },
        secondary: { ...DEFAULT_PRINT_SETTINGS_CONFIG.printers.secondary },
      },
    });
    showToast("Pengaturan print dikembalikan ke default", "info");
  };

  const handleOpenConfigModal = () => {
    setCustomPrinterInput(activeP.name);
    setModals((prev) => ({ ...prev, config: true }));
    void scanPrinters(false);
  };

  const handlePrintTestPage = async () => {
    if (isPrintingTest) return;
    setIsPrintingTest(true);
    try {
      const testDataUrl = buildTestPageDataUrl(activeP, eventTitle);
      if (!testDataUrl) {
        showToast("Gagal membuat halaman uji cetak.", "error");
        return;
      }

      const result = await executeBoothPrint({
        eventCode,
        eventTitle,
        imageDataUrl: testDataUrl,
        printConfig: config,
        copies: 1,
        forceSlot: activeTab,
        bypassLimits: true,
      });

      showToast(result.message, result.ok ? "success" : "error");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mengirim test print.",
        "error"
      );
    } finally {
      setIsPrintingTest(false);
    }
  };

  const printerBadge = (() => {
    if (matchedSystemPrinter) {
      if (matchedSystemPrinter.workOffline) {
        return {
          label: "Offline",
          cls: "bg-amber-500/10 text-amber-400 border-amber-500/20",
          dot: "bg-amber-400",
          sub: `${matchedSystemPrinter.portName || "USB"} • Kabel printer terputus / mati`,
        };
      }
      if (matchedSystemPrinter.isVirtual) {
        return {
          label: "Virtual (Dialog)",
          cls: "bg-blue-500/10 text-blue-300 border-blue-500/25",
          dot: "bg-blue-400",
          sub: `Virtual Printer • ${activeP.paper}`,
        };
      }
      return {
        label: "Ready",
        cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        dot: "bg-emerald-400 animate-pulse",
        sub: `Terhubung (${matchedSystemPrinter.portName || "OS"}) • ${activeP.paper}`,
      };
    }
    return {
      label: hostSupported ? "Browser Fallback" : "Browser Print",
      cls: "bg-zinc-800 text-zinc-300 border-white/10",
      dot: "bg-zinc-400",
      sub: hostSupported
        ? `Printer belum dipilih dari daftar host • ${activeP.paper}`
        : `Mencetak via dialog browser • ${activeP.paper}`,
    };
  })();

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20 selection:bg-purple-500/30">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`text-[10px] px-2.5 py-0.5 rounded-full border font-bold ${
              config.enablePrinting
                ? "bg-purple-500/10 border-purple-500/30 text-purple-400"
                : "bg-zinc-800 border-white/10 text-zinc-500"
            }`}
          >
            {config.enablePrinting ? "ACTIVE" : "DISABLED"}
          </span>
          {config.printAuto && config.enablePrinting && (
            <span className="text-[10px] px-2.5 py-0.5 rounded-full border bg-emerald-500/10 border-emerald-500/30 text-emerald-300 font-bold">
              AUTO PRINT ON
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isScanningPrinters}
            onClick={() => void scanPrinters(true)}
            className="flex items-center gap-1.5 text-xs font-bold text-purple-300 hover:text-white transition-colors px-3 py-1.5 rounded-lg bg-purple-500/10 border border-purple-500/20 hover:bg-purple-500/20 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isScanningPrinters ? "animate-spin" : ""}`}
            />
            <span>Scan Printer</span>
          </button>
          <button
            type="button"
            onClick={resetDefaults}
            className="flex items-center gap-1.5 text-xs font-bold text-zinc-500 hover:text-white transition-colors px-3 py-1.5 rounded-lg hover:bg-white/5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>
          {saveCtx && (
            <button
              type="button"
              disabled={saveCtx.isSaving}
              onClick={() => void saveCtx.triggerSave()}
              className="flex items-center gap-1.5 text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-60 px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              {saveCtx.isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Simpan</span>
            </button>
          )}
        </div>
      </div>

      {/* 1. ENABLE PRINTING CARD */}
      <div className="bg-[#121024] border border-white/5 rounded-2xl p-5 flex items-center justify-between shadow-xl">
        <div>
          <h3 className="text-sm font-bold text-white tracking-wide">
            ENABLE PRINTING
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Aktifkan fitur cetak pada layar Result dan Gallery Kiosk.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = !config.enablePrinting;
            updateConfig({ enablePrinting: next });
            showToast(`Printing: ${next ? "ON" : "OFF"}`);
          }}
          className={`relative w-12 h-6 rounded-full transition-colors duration-200 focus:outline-none cursor-pointer ${
            config.enablePrinting ? "bg-purple-600" : "bg-zinc-700"
          }`}
        >
          <div
            className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform duration-200 ${
              config.enablePrinting ? "translate-x-6" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* MAIN CONTENT WRAPPER */}
      <div
        className={`space-y-6 transition-all duration-300 ${
          !config.enablePrinting ? "opacity-40 pointer-events-none grayscale" : ""
        }`}
      >
        {/* GENERAL BEHAVIOR CARD */}
        <div className="bg-[#121024] border border-white/5 rounded-2xl p-6 space-y-6">
          <ToggleRow
            label="Print automatically"
            sub="Otomatis mencetak foto begitu halaman Your Photo Result muncul di Kiosk"
            active={config.printAuto}
            onChange={(v) => updateConfig({ printAuto: v })}
          />
          <ToggleRow
            label="Show print button"
            sub="Tampilkan tombol Print pada layar Result dan Gallery"
            active={config.showButton}
            onChange={(v) => updateConfig({ showButton: v })}
          />
          <ToggleRow
            label="Print to both printers"
            sub="Cetak bergantian antara Main Printer dan Secondary Printer"
            active={config.bothPrinters}
            onChange={(v) => updateConfig({ bothPrinters: v })}
          />
          <ToggleRow
            label="Autorotate to fit"
            sub="Putar foto otomatis mengikuti orientasi kertas printer"
            active={config.autorotate}
            onChange={(v) => updateConfig({ autorotate: v })}
          />

          <div className="pt-2 space-y-4">
            <ToggleRow
              label="Limit prints"
              sub="Batasi jumlah cetakan per event dan per sesi foto"
              active={config.limitPrints}
              onChange={(v) => updateConfig({ limitPrints: v })}
            />

            {config.limitPrints && (
              <div className="flex flex-wrap items-end gap-6 pl-0 md:pl-4 transition-all">
                <CounterInput
                  label="Per event"
                  value={config.perEvent}
                  onChange={(v) => updateConfig({ perEvent: v })}
                  step={100}
                />
                <CounterInput
                  label="Per session"
                  value={config.perSession}
                  min={1}
                  onChange={(v) => updateConfig({ perSession: Math.max(1, v) })}
                />
                <div className="flex items-center gap-2.5 bg-[#0b091a] border border-white/10 rounded-xl px-3.5 py-2">
                  <div className="text-[11px] text-zinc-400">
                    Tercetak:{" "}
                    <span className="font-bold text-white">
                      {printedCount} / {config.perEvent}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetEventPrintCount(eventCode);
                      setPrintedCount(0);
                      showToast("Counter cetak event di-reset ke 0", "info");
                    }}
                    className="text-[10px] font-bold text-purple-300 hover:text-white px-2 py-1 rounded bg-white/5 hover:bg-white/10 cursor-pointer"
                  >
                    Reset Counter
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-white/5 flex flex-wrap gap-6 items-center">
            <CounterInput
              label="Print Copy max"
              value={config.maxCopies}
              min={1}
              onChange={(v) => updateConfig({ maxCopies: Math.max(1, v) })}
            />
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[10px] font-black text-zinc-500 mb-1.5 uppercase">
                Print sharpening
              </label>
              <select
                value={config.sharpening}
                onChange={(e) =>
                  updateConfig({
                    sharpening: e.target.value as PrintSharpeningLevel,
                  })
                }
                className="w-full bg-[#0b091a] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
              >
                {(["None", "Low", "Medium", "High"] as const).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* PRINTER ALIGNMENT & HARDWARE CARD */}
        <div className="bg-[#121024] border border-white/5 rounded-2xl overflow-hidden shadow-2xl">
          {/* TABS */}
          <div className="flex border-b border-white/5">
            {(["main", "secondary"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`flex-1 py-4 text-xs font-black uppercase tracking-widest transition-all cursor-pointer ${
                  activeTab === tab
                    ? "text-white bg-white/5 border-b-2 border-purple-500"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {tab} printer
              </button>
            ))}
          </div>

          <div className="p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-base font-black text-white">
                    {activeP.name}
                  </h4>
                  <span
                    className={`flex items-center gap-1.5 text-[9px] px-2 py-0.5 rounded-md border font-bold uppercase ${printerBadge.cls}`}
                  >
                    <div className={`w-1.5 h-1.5 rounded-full ${printerBadge.dot}`} />
                    {printerBadge.label}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">{printerBadge.sub}</p>
              </div>
              <button
                type="button"
                onClick={handleOpenConfigModal}
                className="px-4 py-2 rounded-xl border border-white/10 hover:bg-white/5 text-[11px] font-bold text-white transition-all cursor-pointer"
              >
                Configure
              </button>
            </div>

            {printerScanNote && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-[11px] text-amber-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>{printerScanNote}</span>
              </div>
            )}

            <div className="bg-[#0b091a] border border-white/5 rounded-xl p-5 space-y-6">
              {/* ORIENTATION */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-purple-400 tracking-widest uppercase">
                    Hardware Orientation
                  </label>
                  <button
                    type="button"
                    onClick={() => setModals((prev) => ({ ...prev, props: true }))}
                    className="flex items-center gap-1.5 text-[10px] font-black text-purple-300 bg-purple-500/10 px-3 py-1.5 rounded-lg border border-purple-500/20 hover:bg-purple-500/20 transition-all cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    PRINTER SETTING
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(["AUTO", "PORTRAIT", "LANDSCAPE"] as PrinterOrientation[]).map(
                    (o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => updatePrinter("orientation", o)}
                        className={`py-2.5 rounded-xl border text-[10px] font-black transition-all cursor-pointer ${
                          activeP.orientation === o
                            ? "bg-purple-500/20 border-purple-500 text-purple-300 shadow-[inset_0_0_10px_rgba(168,85,247,0.1)]"
                            : "bg-white/5 border-transparent text-zinc-500 hover:text-zinc-300"
                        }`}
                      >
                        {o}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* FINE TUNING */}
              <div className="space-y-4 pt-2 border-t border-white/5">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-purple-400 tracking-widest uppercase">
                    Color &amp; Layout Fine-Tuning
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updatePrinter(
                        "fineTuningEnabled",
                        !activeP.fineTuningEnabled
                      )
                    }
                    className={`relative w-10 h-5 rounded-full transition-colors duration-200 cursor-pointer ${
                      activeP.fineTuningEnabled ? "bg-purple-600" : "bg-zinc-700"
                    }`}
                  >
                    <div
                      className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${
                        activeP.fineTuningEnabled
                          ? "translate-x-5"
                          : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {activeP.fineTuningEnabled && (
                  <div className="grid grid-cols-1 gap-3">
                    <FineTuneRow
                      label="Brightness"
                      value={activeP.brightness}
                      onChange={(v) => updatePrinter("brightness", Math.round(v))}
                      sub="- Darken, + Lighten"
                    />
                    <FineTuneRow
                      label="Transparency"
                      value={activeP.fade}
                      onChange={(v) =>
                        updatePrinter("fade", Math.max(0, Math.round(v)))
                      }
                      sub="Contrast vs Paper Blend"
                    />
                    <FineTuneRow
                      label="Scale / Padding"
                      value={activeP.scale}
                      onChange={(v) =>
                        updatePrinter("scale", Math.round(v * 100) / 100)
                      }
                      step={0.5}
                      sub="- Crop, + Shrink"
                    />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <FineTuneRow
                        label="Up / Down (Y)"
                        value={activeP.yOffset}
                        onChange={(v) =>
                          updatePrinter("yOffset", Math.round(v * 100) / 100)
                        }
                        step={0.5}
                        sub="+ Up, - Down"
                      />
                      <FineTuneRow
                        label="Left / Right (X)"
                        value={activeP.xOffset}
                        onChange={(v) =>
                          updatePrinter("xOffset", Math.round(v * 100) / 100)
                        }
                        step={0.5}
                        sub="+ Right, - Left"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={isPrintingTest}
                onClick={() => void handlePrintTestPage()}
                className="flex items-center gap-2.5 px-6 py-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-sm font-black text-white transition-all active:scale-95 cursor-pointer disabled:opacity-60"
              >
                {isPrintingTest ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Printer className="w-4 h-4" />
                )}
                <span>{isPrintingTest ? "Mencetak..." : "Print test page"}</span>
              </button>
              <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
                Klik Save di atas setelah mengubah pengaturan
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL CONFIGURE PRINTER */}
      {modals.config && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#141129] border border-white/10 rounded-2xl w-full max-w-md p-6 space-y-5 shadow-2xl">
            <div className="flex justify-between items-center border-b border-white/5 pb-4">
              <div className="flex items-center gap-2">
                <Settings2 className="w-5 h-5 text-purple-400" />
                <h3 className="text-base font-black text-white uppercase">
                  Configure {activeTab} Printer
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModals((prev) => ({ ...prev, config: false }))}
                className="cursor-pointer"
              >
                <X className="w-5 h-5 text-zinc-500 hover:text-white" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-zinc-400">
                    Printer Terdeteksi di Sistem
                  </label>
                  <button
                    type="button"
                    disabled={isScanningPrinters}
                    onClick={() => void scanPrinters(true)}
                    className="text-[11px] font-bold text-purple-300 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${isScanningPrinters ? "animate-spin" : ""}`}
                    />
                    Refresh
                  </button>
                </div>

                {detectedPrinters.length > 0 ? (
                  <select
                    value={
                      detectedPrinters.some((p) => p.name === customPrinterInput)
                        ? customPrinterInput
                        : "__custom__"
                    }
                    onChange={(e) => {
                      if (e.target.value !== "__custom__") {
                        setCustomPrinterInput(e.target.value);
                      }
                    }}
                    className="w-full bg-[#0b091a] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-purple-500"
                  >
                    {detectedPrinters.map((printer) => (
                      <option key={printer.name} value={printer.name}>
                        {printer.name} ({printer.statusLabel}
                        {printer.isDefault ? " • Default" : ""})
                      </option>
                    ))}
                    <option value="__custom__">-- Ketik Nama Printer Manual --</option>
                  </select>
                ) : (
                  <div className="text-xs text-zinc-400 bg-[#0b091a] border border-white/10 rounded-xl px-4 py-3">
                    Tidak ada printer sistem yang terdeteksi dari server.
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-400">
                  Nama Printer Aktif
                </label>
                <input
                  type="text"
                  value={customPrinterInput}
                  onChange={(e) => setCustomPrinterInput(e.target.value)}
                  placeholder="Contoh: EPSON L360 Series / HiTi P525L"
                  className="w-full bg-[#0b091a] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-400">
                    Ukuran Kertas
                  </label>
                  <select
                    value={activeP.paper}
                    onChange={(e) => updatePrinter("paper", e.target.value)}
                    className="w-full bg-[#0b091a] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    {paperOptions.map((paper) => (
                      <option key={paper} value={paper}>
                        {paper}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-400">
                    Finish
                  </label>
                  <select
                    value={activeP.finish}
                    onChange={(e) => updatePrinter("finish", e.target.value)}
                    className="w-full bg-[#0b091a] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    {FINISH_PRESETS.map((finish) => (
                      <option key={finish} value={finish}>
                        {finish}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const cleaned = customPrinterInput.trim();
                if (cleaned) {
                  updatePrinter("name", cleaned);
                }
                setModals((prev) => ({ ...prev, config: false }));
                showToast(`Printer ${activeTab} diperbarui`, "success");
              }}
              className="w-full py-3 bg-purple-600 hover:bg-purple-500 text-white font-black rounded-xl text-sm cursor-pointer transition-colors"
            >
              APPLY PRINTER
            </button>
          </div>
        </div>
      )}

      {/* MODAL PRINTER SETTING / PROPERTIES */}
      {modals.props && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#141129] border border-white/10 rounded-2xl w-full max-w-md p-6 space-y-5 shadow-2xl">
            <div className="flex justify-between items-center border-b border-white/5 pb-4">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-purple-400" />
                <h3 className="text-base font-black text-white uppercase">
                  Printer Properties ({activeTab})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModals((prev) => ({ ...prev, props: false }))}
                className="cursor-pointer"
              >
                <X className="w-5 h-5 text-zinc-500 hover:text-white" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-[#0b091a] border border-white/10 rounded-xl p-4 space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-400">Printer:</span>
                  <span className="font-bold text-white text-right">{activeP.name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-400">Driver:</span>
                  <span className="text-zinc-200 text-right">
                    {matchedSystemPrinter?.driverName || "Browser / Manual"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-400">Port:</span>
                  <span className="text-zinc-200 text-right">
                    {matchedSystemPrinter?.portName || "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-400">Status:</span>
                  <span className="font-bold text-purple-300">{printerBadge.label}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-400">
                  Ukuran Kertas
                </label>
                <select
                  value={activeP.paper}
                  onChange={(e) => updatePrinter("paper", e.target.value)}
                  className="w-full bg-[#0b091a] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                >
                  {paperOptions.map((paper) => (
                    <option key={paper} value={paper}>
                      {paper}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-400">
                  Jenis Finish Kertas
                </label>
                <select
                  value={activeP.finish}
                  onChange={(e) => updatePrinter("finish", e.target.value)}
                  className="w-full bg-[#0b091a] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                >
                  {FINISH_PRESETS.map((finish) => (
                    <option key={finish} value={finish}>
                      {finish}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setModals((prev) => ({ ...prev, props: false }))}
              className="w-full py-3 bg-purple-600 hover:bg-purple-500 text-white font-black rounded-xl text-sm cursor-pointer"
            >
              DONE
            </button>
          </div>
        </div>
      )}

      {/* TOAST */}
      <div
        className={`fixed bottom-8 right-8 z-[200] flex items-center gap-3 px-5 py-3 bg-[#1c1838] border rounded-2xl shadow-2xl transition-all duration-300 transform ${
          toast.type === "error"
            ? "border-rose-500/40"
            : toast.type === "success"
              ? "border-emerald-500/40"
              : "border-purple-500/30"
        } ${
          toast.visible
            ? "translate-y-0 opacity-100"
            : "translate-y-20 opacity-0 pointer-events-none"
        }`}
      >
        {toast.type === "success" ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        ) : toast.type === "error" ? (
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
        ) : (
          <div className="w-2 h-2 rounded-full bg-purple-400 animate-pulse shrink-0" />
        )}
        <span className="text-xs font-black text-white uppercase tracking-wider">
          {toast.msg}
        </span>
      </div>
    </div>
  );
}

// --- SUB-COMPONENTS ---

function ToggleRow({
  label,
  sub,
  active,
  onChange,
}: {
  label: string;
  sub: string;
  active: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex-1">
        <div className="text-sm font-bold text-white">{label}</div>
        <p className="text-[11px] text-zinc-500 mt-0.5">{sub}</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(!active)}
          className={`relative w-11 h-6 rounded-full transition-all duration-200 cursor-pointer ${
            active ? "bg-purple-600" : "bg-zinc-700"
          }`}
        >
          <div
            className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${
              active ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
        <span
          className={`text-[11px] font-black w-6 ${
            active ? "text-white" : "text-zinc-500"
          }`}
        >
          {active ? "On" : "Off"}
        </span>
      </div>
    </div>
  );
}

function CounterInput({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-widest">
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - step))}
          className="w-8 h-8 rounded-lg bg-white/5 border border-white/5 flex items-center justify-center text-white hover:bg-white/10 transition-all cursor-pointer"
        >
          -
        </button>
        <input
          type="number"
          min={min}
          value={value}
          onChange={(e) =>
            onChange(Math.max(min, parseInt(e.target.value, 10) || min))
          }
          className="w-16 h-8 bg-transparent border border-white/10 rounded-lg text-center text-xs font-bold text-white focus:outline-none focus:border-purple-500"
        />
        <button
          type="button"
          onClick={() => onChange(value + step)}
          className="w-8 h-8 rounded-lg bg-white/5 border border-white/5 flex items-center justify-center text-white hover:bg-white/10 transition-all cursor-pointer"
        >
          +
        </button>
      </div>
    </div>
  );
}

function FineTuneRow({
  label,
  value,
  sub,
  onChange,
  step = 1,
}: {
  label: string;
  value: number;
  sub: string;
  onChange: (v: number) => void;
  step?: number;
}) {
  return (
    <div className="bg-white/5 border border-white/5 rounded-xl p-3.5 flex items-center justify-between gap-4">
      <div>
        <div className="text-[11px] font-bold text-white flex items-center gap-2">
          {label}{" "}
          <span className="text-purple-400 font-black">{value.toFixed(1)}</span>
        </div>
        <p className="text-[9px] text-zinc-500 mt-0.5">{sub}</p>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(value - step)}
          className="w-7 h-7 rounded bg-white/5 text-[10px] font-bold text-zinc-400 hover:text-white cursor-pointer"
        >
          -
        </button>
        <input
          type="text"
          value={value}
          onChange={(e) =>
            onChange(parseFloat(e.target.value.replace(",", ".")) || 0)
          }
          className="w-12 h-7 bg-[#0b091a] border border-white/10 rounded text-center text-[10px] font-bold text-white focus:outline-none"
        />
        <button
          type="button"
          onClick={() => onChange(value + step)}
          className="w-7 h-7 rounded bg-white/5 text-[10px] font-bold text-zinc-400 hover:text-white cursor-pointer"
        >
          +
        </button>
      </div>
    </div>
  );
}
