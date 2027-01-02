'use client';

import React, { useRef, useState } from 'react';
import {
  ChevronRight,
  Copy,
  GitFork,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  DEFAULT_POST_PROCESSING_SETTINGS,
  type PostProcessingFilterPreset,
  type PostProcessingNodeSettings,
} from '@/lib/interactive-flow-types';

interface PostProcessingSidebarProps {
  nodeLabel: string;
  nodeColor: string;
  settings: PostProcessingNodeSettings;
  onChange: (next: PostProcessingNodeSettings) => void;
  onDeleteNode: () => void;
  onTestFlow?: () => void;
  onToast: (message: string) => void;
}

const FILTER_PRESETS: PostProcessingFilterPreset[] = [
  'Warm Vintage',
  'B&W Classic',
  'Cyber Glow',
];

function TogglePill({
  checked,
  onToggle,
  ariaLabel,
  small = false,
}: {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
  small?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 shrink-0">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        onClick={onToggle}
        className={`relative inline-flex items-center rounded-full transition-colors cursor-pointer ${
          small ? 'w-8 h-4' : 'w-9 h-5'
        } ${checked ? 'bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd]' : 'bg-zinc-700'}`}
      >
        <span
          className={`inline-block rounded-full bg-white transition-transform ${
            small ? 'w-3 h-3' : 'w-4 h-4'
          } ${
            checked
              ? small
                ? 'translate-x-4.5'
                : 'translate-x-4.5'
              : 'translate-x-0.5'
          }`}
        />
      </button>
      <span
        className={`text-[11px] font-medium w-5 ${
          checked ? 'text-zinc-200' : 'text-zinc-500'
        }`}
      >
        {checked ? 'On' : 'Off'}
      </span>
    </div>
  );
}

export default function PostProcessingSidebar({
  nodeLabel,
  nodeColor,
  settings,
  onChange,
  onDeleteNode,
  onTestFlow,
  onToast,
}: PostProcessingSidebarProps) {
  const dropletFileRef = useRef<HTMLInputElement | null>(null);
  const triggerFileRef = useRef<HTMLInputElement | null>(null);

  const [isBeautyModalOpen, setIsBeautyModalOpen] = useState(false);
  const [draftBeauty, setDraftBeauty] = useState({
    smoothness: settings.beautySmoothness,
    brightness: settings.beautyBrightness,
    sharpness: settings.beautySharpness,
  });
  const [infoModal, setInfoModal] = useState<{
    title: string;
    body: string;
  } | null>(null);
  const [isDropletDragOver, setIsDropletDragOver] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const update = (patch: Partial<PostProcessingNodeSettings>) => {
    onChange({ ...settings, ...patch });
  };

  const openBeautyModal = () => {
    setDraftBeauty({
      smoothness: settings.beautySmoothness,
      brightness: settings.beautyBrightness,
      sharpness: settings.beautySharpness,
    });
    setIsBeautyModalOpen(true);
  };

  const handleSaveBeautyModal = () => {
    update({
      beautySmoothness: draftBeauty.smoothness,
      beautyBrightness: draftBeauty.brightness,
      beautySharpness: draftBeauty.sharpness,
    });
    setIsBeautyModalOpen(false);
    onToast('Pengaturan Beauty Filter berhasil diterapkan!');
  };

  const handleDropletFilePicked = (file: File | undefined) => {
    if (!file) return;
    update({ dropletPath: file.name });
    onToast(`File "${file.name}" dipilih!`);
  };

  const handleTriggerFilePicked = (file: File | undefined) => {
    if (!file) return;
    update({ triggerApp: file.name });
    onToast(`Trigger app "${file.name}" dipilih.`);
  };

  const handleSyncToBooth = () => {
    if (isSyncing) return;
    setIsSyncing(true);
    onToast('Menyinkronkan preset Post Processing ke Webapp Booth...');
    setTimeout(() => {
      setIsSyncing(false);
      onToast('Sinkronisasi Post Processing selesai! Jangan lupa klik Save.');
    }, 650);
  };

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onToast(`${label} berhasil disalin!`);
    } catch {
      onToast(`Gagal menyalin ${label}.`);
    }
  };

  return (
    <>
      {/* Header matching right sidebar */}
      <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <GitFork
            className="w-4 h-4 rotate-180 shrink-0"
            style={{ color: nodeColor }}
          />
          <span className="text-[11px] font-bold tracking-widest text-zinc-300 uppercase truncate">
            {nodeLabel}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              onChange({ ...DEFAULT_POST_PROCESSING_SETTINGS });
              onToast('Pengaturan Post Processing direset ke default.');
            }}
            title="Reset Default"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDeleteNode}
            title="Hapus Node"
            className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
        {/* Description Box */}
        <div className="bg-[#18161f] border border-[#2a2635] rounded-xl p-3.5 text-[11px] text-zinc-300 leading-relaxed">
          Node Post Processing menjalankan{' '}
          <span className="text-[#d8b4fe] font-semibold">
            Editing Otomatis langsung di Webapp
          </span>{' '}
          (Beauty Filter, Preset Filter/LUT, &amp; Auto Polish) dan juga mendukung
          file droplet (<code className="px-1 py-0.5 rounded bg-[#252130] text-[#d8b4fe] text-[10px]">.exe</code> /{' '}
          <code className="px-1 py-0.5 rounded bg-[#252130] text-[#d8b4fe] text-[10px]">.app</code> /{' '}
          <code className="px-1 py-0.5 rounded bg-[#252130] text-[#d8b4fe] text-[10px]">.atn</code>).
        </div>

        {/* Section Header + Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-bold tracking-wider text-[#d8b4fe] uppercase">
            KONFIGURASI POST PROCESSING
          </span>
          <div className="flex items-center gap-1.5">
            {onTestFlow && (
              <button
                type="button"
                onClick={onTestFlow}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#a753d8]/20 hover:bg-[#a753d8]/30 border border-[#a753d8]/45 text-[10px] font-semibold text-[#d8b4fe] transition cursor-pointer"
              >
                <Play className="w-2.5 h-2.5" />
                <span>Test</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setInfoModal({
                  title: 'Source Settings',
                  body: 'Konfigurasi node Post Processing tersimpan langsung pada node Interactive Flow dan dieksekusi otomatis di Webapp saat sesi foto melewati node ini.',
                })
              }
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#201d28] hover:bg-[#2a2636] border border-[#342f42] text-[10px] text-zinc-300 transition cursor-pointer"
            >
              <SlidersHorizontal className="w-2.5 h-2.5 text-[#d8b4fe]" />
              <span>Source</span>
            </button>
          </div>
        </div>

        {/* CARD 1: BEAUTY FILTER */}
        <div className="bg-[#1a1822] border border-[#2a2635] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white">Beauty Filter</span>
            <TogglePill
              checked={settings.beautyEnabled}
              ariaLabel="Toggle Beauty Filter"
              onToggle={() => {
                const next = !settings.beautyEnabled;
                update({ beautyEnabled: next });
                onToast(`Beauty Filter diubah menjadi ${next ? 'ON' : 'OFF'}`);
              }}
            />
          </div>

          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Apply beauty filter to smooth skin and remove blemishes.
          </p>

          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-300">
            <span>Also apply during countdown</span>
            <TogglePill
              small
              checked={settings.beautyApplyDuringCountdown}
              ariaLabel="Toggle Apply Beauty During Countdown"
              onToggle={() =>
                update({
                  beautyApplyDuringCountdown: !settings.beautyApplyDuringCountdown,
                })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={openBeautyModal}
              className="px-3.5 py-1.5 rounded-full bg-transparent hover:bg-[#2a2636] border border-[#494359] text-[11px] font-medium text-zinc-200 transition cursor-pointer"
            >
              Configure
            </button>
            <span className="text-[10px] font-mono text-zinc-400">
              S:{settings.beautySmoothness}% B:{settings.beautyBrightness}% Sh:{settings.beautySharpness}%
            </span>
          </div>
        </div>

        {/* CARD 2: FILTERS */}
        <div className="bg-[#1a1822] border border-[#2a2635] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-white">Filters</span>
              <span className="px-2 py-0.5 rounded-md bg-[#a753d8]/20 border border-[#a753d8]/35 text-[10px] font-medium text-[#d8b4fe] truncate">
                {settings.activeFilter}
              </span>
            </div>
            <TogglePill
              checked={settings.filtersEnabled}
              ariaLabel="Toggle Filters"
              onToggle={() => {
                const next = !settings.filtersEnabled;
                update({ filtersEnabled: next });
                onToast(`Filters diubah menjadi ${next ? 'ON' : 'OFF'}`);
              }}
            />
          </div>

          <p className="text-[11px] text-zinc-400">
            Pilih preset LUT internal yang diterapkan otomatis di Webapp:
          </p>

          <div className="grid grid-cols-3 gap-1.5">
            {FILTER_PRESETS.map((preset) => {
              const isActive = settings.activeFilter === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    update({ activeFilter: preset, filtersEnabled: true });
                    onToast(`Preset filter "${preset}" dipilih.`);
                  }}
                  className={`px-2 py-2 rounded-lg text-[10px] font-semibold border transition cursor-pointer text-center ${
                    isActive
                      ? 'border-[#a753d8] bg-gradient-to-r from-[#c654ab]/20 via-[#a753d8]/20 to-[#8d52fd]/20 text-white shadow-[0_2px_8px_rgba(141,82,253,0.14)]'
                      : 'border-[#322d3e] bg-[#221f2b] text-zinc-300 hover:bg-[#2a2636]'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        {/* CARD 3: POST-PROCESSING (WEBAPP ENGINE / DROPLET) */}
        <div className="bg-[#1a1822] border border-[#2a2635] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-white">Post-Processing</span>
              <span className="px-2 py-0.5 rounded-md bg-blue-500/20 border border-blue-500/30 text-[10px] font-medium text-blue-300 truncate">
                Webapp / Droplet
              </span>
            </div>
            <TogglePill
              checked={settings.postProcEnabled}
              ariaLabel="Toggle Post Processing"
              onToggle={() => {
                const next = !settings.postProcEnabled;
                update({ postProcEnabled: next });
                onToast(`Post-Processing diubah menjadi ${next ? 'ON' : 'OFF'}`);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] text-zinc-400">
              Application / Preset
            </label>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 flex items-center">
                <input
                  type="text"
                  value={settings.dropletPath}
                  onChange={(e) => update({ dropletPath: e.target.value })}
                  placeholder="Droplet_Efek_Konvensional.exe"
                  className="w-full bg-[#131118] border border-[#2e2a3a] rounded-lg pl-2.5 pr-7 py-1.5 text-[11px] text-zinc-200 focus:outline-none focus:border-[#a753d8] font-mono"
                />
                {settings.dropletPath && (
                  <button
                    type="button"
                    onClick={() => {
                      update({ dropletPath: '' });
                      onToast('Path droplet dikosongkan.');
                    }}
                    title="Hapus path"
                    className="absolute right-2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <input
                ref={dropletFileRef}
                type="file"
                accept=".exe,.app,.atn,.jsx,.cube"
                className="hidden"
                onChange={(e) => {
                  handleDropletFilePicked(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => dropletFileRef.current?.click()}
                className="px-3 py-1.5 rounded-full bg-transparent hover:bg-[#2a2636] border border-[#494359] text-[11px] font-medium text-zinc-200 transition shrink-0 cursor-pointer"
              >
                Choose
              </button>
            </div>
          </div>

          {/* Drag & Drop Zone */}
          <div
            onClick={() => dropletFileRef.current?.click()}
            onDragEnter={(e) => {
              e.preventDefault();
              setIsDropletDragOver(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDropletDragOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDropletDragOver(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDropletDragOver(false);
              handleDropletFilePicked(e.dataTransfer.files?.[0]);
            }}
            className={`p-3 rounded-xl border border-dashed transition cursor-pointer space-y-2.5 ${
              isDropletDragOver
                ? 'border-[#a753d8] bg-[#a753d8]/15'
                : 'border-[#a753d8]/40 bg-[#15131c] hover:bg-[#1d1928]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <div className="p-1.5 rounded-lg bg-[#a753d8]/15 text-[#d8b4fe] shrink-0">
                <UploadCloud className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-zinc-200 leading-snug">
                  Seret &amp; lepas file Droplet ke sini, atau klik Choose
                </p>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  Format: .exe, .app, .atn, .jsx, .cube
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSyncToBooth();
              }}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] hover:opacity-90 text-white text-[11px] font-semibold shadow-[0_2px_8px_rgba(141,82,253,0.14)] transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>Sync ke Booth</span>
            </button>
          </div>

          <div className="text-[11px] text-zinc-400 space-y-1">
            <p className="leading-relaxed">
              After photo capture, automatically run post-processing on each photo before Result Screen.
            </p>
            <button
              type="button"
              onClick={() =>
                setInfoModal({
                  title: 'Post-Processing & Droplet',
                  body: 'Di Webapp Cekreks, node Post Processing otomatis menjalankan Beauty Filter, Preset Filter/LUT, dan tonal auto-polish langsung di browser sebelum masuk Result Screen. Field Application & Droplet juga tersimpan untuk referensi/integrasi desktop booth.',
                })
              }
              className="text-[#d8b4fe] hover:text-white font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <span>More Information</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* CARD 4: TRIGGERS */}
        <div className="bg-[#1a1822] border border-[#2a2635] rounded-xl p-4 space-y-3">
          <h3 className="text-xs font-bold text-white">Triggers</h3>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Jalankan aplikasi atau panggil webhook URL otomatis ketika event pemrosesan berlangsung.
          </p>
          <button
            type="button"
            onClick={() =>
              setInfoModal({
                title: 'Triggers Documentation',
                body: 'Parameter event_type yang dikirim ke Trigger URL saat proses berjalan:\n• post_processing\n• event_code\n• filter',
              })
            }
            className="text-blue-400 hover:text-blue-300 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <span>More Information</span>
            <ChevronRight className="w-3 h-3" />
          </button>

          <div className="space-y-1.5">
            <label className="block text-[11px] text-zinc-300">Application</label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={settings.triggerApp}
                onChange={(e) => update({ triggerApp: e.target.value })}
                placeholder="Pilih aplikasi trigger (.exe / .bat)"
                className="flex-1 min-w-0 bg-[#131118] border border-[#2e2a3a] rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-200 focus:outline-none focus:border-blue-500 font-mono"
              />
              <input
                ref={triggerFileRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  handleTriggerFilePicked(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => triggerFileRef.current?.click()}
                className="px-3 py-1.5 rounded-full bg-transparent hover:bg-[#2a2636] border border-[#494359] text-[11px] font-medium text-zinc-200 transition shrink-0 cursor-pointer"
              >
                Browse
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] text-zinc-300">Webhook URL</label>
            <input
              type="text"
              value={settings.triggerUrl}
              onChange={(e) => update({ triggerUrl: e.target.value })}
              placeholder="http://localhost:8000/webhook"
              className="w-full bg-[#131118] border border-[#2e2a3a] rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-200 focus:outline-none focus:border-blue-500 font-mono"
            />
          </div>
        </div>

        {/* CARD 5: API */}
        <div className="bg-[#1a1822] border border-[#2a2635] rounded-xl p-4 space-y-3">
          <h3 className="text-xs font-bold text-white">API</h3>
          <p className="text-[11px] text-zinc-400">
            Gunakan endpoint API berikut untuk integrasi eksternal atau local agent booth.
          </p>
          <button
            type="button"
            onClick={() =>
              setInfoModal({
                title: 'API Documentation',
                body: 'Gunakan HTTP GET request ke URL lokal dengan parameter action dan password.\n\nContoh action:\n• start?mode=print\n• stop\n• status',
              })
            }
            className="text-blue-400 hover:text-blue-300 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <span>API Documentation</span>
            <ChevronRight className="w-3 h-3" />
          </button>

          <div className="space-y-2.5">
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">URL</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={settings.apiUrl}
                  onChange={(e) => update({ apiUrl: e.target.value })}
                  className="flex-1 min-w-0 bg-[#131118] border border-[#2e2a3a] rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-200 font-mono focus:outline-none focus:border-[#a753d8]"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyText(settings.apiUrl, 'URL API')}
                  title="Salin URL"
                  className="p-2 rounded-lg bg-[#272333] hover:bg-[#342e45] border border-[#3e3752] text-zinc-300 transition cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Password</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={settings.apiPassword}
                  onChange={(e) => update({ apiPassword: e.target.value })}
                  className="flex-1 min-w-0 bg-[#131118] border border-[#2e2a3a] rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-200 font-mono focus:outline-none focus:border-[#a753d8]"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(settings.apiPassword, 'Password API')
                  }
                  title="Salin Password"
                  className="p-2 rounded-lg bg-[#272333] hover:bg-[#342e45] border border-[#3e3752] text-zinc-300 transition cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">
                Example URL
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={settings.apiExampleUrl}
                  onChange={(e) => update({ apiExampleUrl: e.target.value })}
                  className="flex-1 min-w-0 bg-[#131118] border border-[#2e2a3a] rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-200 font-mono focus:outline-none focus:border-[#a753d8]"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(settings.apiExampleUrl, 'Example URL')
                  }
                  title="Salin Example URL"
                  className="p-2 rounded-lg bg-[#272333] hover:bg-[#342e45] border border-[#3e3752] text-zinc-300 transition cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-zinc-500 leading-relaxed pt-2 border-t border-white/10">
          Jangan lupa klik <strong>Save</strong> di pojok kanan atas setelah mengatur node Post Processing.
        </p>
      </div>

      {/* MODAL: BEAUTY FILTER CONFIGURE */}
      {isBeautyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1822] border border-[#342f45] rounded-2xl w-full max-w-md p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#d8b4fe]" />
                <span>Configure Beauty Filter</span>
              </h4>
              <button
                type="button"
                onClick={() => setIsBeautyModalOpen(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-300">Skin Smoothing</span>
                  <span className="text-[#d8b4fe] font-mono">
                    {draftBeauty.smoothness}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draftBeauty.smoothness}
                  onChange={(e) =>
                    setDraftBeauty((prev) => ({
                      ...prev,
                      smoothness: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[#a753d8] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-300">Brightness / Whitening</span>
                  <span className="text-[#d8b4fe] font-mono">
                    {draftBeauty.brightness}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draftBeauty.brightness}
                  onChange={(e) =>
                    setDraftBeauty((prev) => ({
                      ...prev,
                      brightness: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[#a753d8] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-300">Sharpness</span>
                  <span className="text-[#d8b4fe] font-mono">
                    {draftBeauty.sharpness}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draftBeauty.sharpness}
                  onChange={(e) =>
                    setDraftBeauty((prev) => ({
                      ...prev,
                      sharpness: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[#a753d8] cursor-pointer"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setIsBeautyModalOpen(false)}
                className="px-4 py-1.5 rounded-lg text-xs text-zinc-300 hover:bg-zinc-800 transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveBeautyModal}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] hover:opacity-90 text-white transition cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: INFO / DOCS */}
      {infoModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1822] border border-[#342f45] rounded-2xl w-full max-w-md p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-white">{infoModal.title}</h4>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
              {infoModal.body}
            </p>
            <div className="flex justify-end mt-5">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] hover:opacity-90 text-white transition cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
