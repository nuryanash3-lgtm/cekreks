"use client";

import { useState, useRef, useEffect, useSyncExternalStore } from "react";
import {
  Wand2,
  Sparkles,
  CheckCircle2,
  Grid,
  X,
  Trash2,
  Check,
  Loader2,
  AlertCircle,
  Star,
  ChevronDown,
  ScanSearch,
} from "lucide-react";
import ModalOverlayEditor from "./ModalOverlayEditor";
import {  type DeletedEventMediaResponse,
  type OutputOverlayTemplateItem,
  type OverlayPhotoSlot,
} from "@/lib/event-settings-types";
import {
  detectOverlayPhotoSlots,
  parseOverlayDimensions,
} from "@/lib/overlay-slot-detector";
import { dataUrlToBlob, uploadEventImageToR2 } from "@/lib/client-media-upload";

interface OverlayAlbumItem {
  id: string;
  name: string;
  dimensions: string;
  dataUrl: string;
  source: "upload" | "editor";
  favorite?: boolean;
  photoSlots?: OverlayPhotoSlot[];
}

interface OutputOverlayProps {
  eventCode?: string;
  overlayUrl?: string;
  overlayInfo?: { name: string; dimensions: string };
  customOverlays?: OutputOverlayTemplateItem[];
  onOverlayApplied?: (url: string, name: string, dimensions: string) => void;
  onCustomOverlaysChange?: (items: OutputOverlayTemplateItem[]) => void;
  onPersistCustomOverlays?: (
    items: OutputOverlayTemplateItem[],
    renamedActive?: { url: string; name: string; dimensions: string }
  ) => Promise<boolean> | void;
}

const OVERLAY_ALBUM_STORAGE_KEY = "cekreks_overlay_template_album_v2";
const EMPTY_OVERLAYS: OverlayAlbumItem[] = [];
const overlayAlbumListeners = new Set<() => void>();
let cachedRawOverlayAlbum: string | null = null;
let cachedParsedOverlayAlbum: OverlayAlbumItem[] = EMPTY_OVERLAYS;

function subscribeOverlayAlbum(callback: () => void): () => void {
  overlayAlbumListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === OVERLAY_ALBUM_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    overlayAlbumListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getOverlayAlbumSnapshot(): OverlayAlbumItem[] {
  try {
    const raw = window.localStorage.getItem(OVERLAY_ALBUM_STORAGE_KEY);
    if (raw === cachedRawOverlayAlbum) {
      return cachedParsedOverlayAlbum;
    }
    cachedRawOverlayAlbum = raw;
    if (!raw) {
      cachedParsedOverlayAlbum = EMPTY_OVERLAYS;
      return cachedParsedOverlayAlbum;
    }
    const parsed = JSON.parse(raw) as Array<
      Omit<Partial<OverlayAlbumItem>, "source"> & {
        isBuiltin?: boolean;
        source?: string;
      }
    >;
    if (!Array.isArray(parsed)) {
      cachedParsedOverlayAlbum = EMPTY_OVERLAYS;
      return cachedParsedOverlayAlbum;
    }
    cachedParsedOverlayAlbum = parsed
      .filter(
        (item) =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.dataUrl === "string" &&
          !item.isBuiltin &&
          item.source !== "builtin"
      )
      .map((item) => ({
        id: item.id as string,
        name: item.name || "overlay_template.png",
        dimensions: item.dimensions || "",
        dataUrl: item.dataUrl as string,
        source: item.source === "editor" ? "editor" : "upload",
        favorite: Boolean((item as { favorite?: unknown }).favorite),
        ...(Array.isArray(item.photoSlots) ? { photoSlots: item.photoSlots } : {}),
      }));
    return cachedParsedOverlayAlbum;
  } catch {
    return EMPTY_OVERLAYS;
  }
}

function getOverlayAlbumServerSnapshot(): OverlayAlbumItem[] {
  return EMPTY_OVERLAYS;
}

function writeOverlayAlbumStorage(allItems: OverlayAlbumItem[]): void {
  try {
    const serialized = JSON.stringify(allItems);
    cachedRawOverlayAlbum = serialized;
    cachedParsedOverlayAlbum = allItems;
    window.localStorage.setItem(OVERLAY_ALBUM_STORAGE_KEY, serialized);
  } catch {
    // Abaikan jika kuota localStorage penuh
  }
  overlayAlbumListeners.forEach((listener) => listener());
}

function createOverlayAlbumItem(
  url: string,
  name: string,
  dimensions: string,
  source: "upload" | "editor",
  photoSlots?: OverlayPhotoSlot[]
): OutputOverlayTemplateItem {
  return {
    id: `${source}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name || "overlay_template.png",
    dimensions,
    url,
    source,
    favorite: false,
    ...(photoSlots && photoSlots.length > 0 ? { photoSlots } : {}),
  };
}

const SAMPLE_PREVIEW_PHOTO =
  "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=600&q=80";

export default function OutputOverlay({
  eventCode = "",
  overlayUrl = "",
  overlayInfo = { name: "custom_editor_frame.png", dimensions: "1205x1795 px" },
  customOverlays,
  onOverlayApplied,
  onCustomOverlaysChange,
  onPersistCustomOverlays,
}: OutputOverlayProps) {
  const parsedOverlayDims = parseOverlayDimensions(
    overlayInfo.dimensions,
    1205,
    1795
  );
  const outputWidth = parsedOverlayDims.width;
  const outputHeight = parsedOverlayDims.height;

  const [mosaicEnabled, setMosaicEnabled] = useState(false);
  const [gridSize, setGridSize] = useState("10x10");

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isAdvancedEditorOpen, setIsAdvancedEditorOpen] = useState(false);
  const [editorText, setEditorText] = useState("ARTBOOTH 2026");

  const [editorColor, setEditorColor] = useState("#8B5CF6");
  const [editorBorderWidth, setEditorBorderWidth] = useState(12);
  const [isUploadingOverlay, setIsUploadingOverlay] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [overlayUploadError, setOverlayUploadError] = useState<string | null>(null);
  const [deletingOverlayId, setDeletingOverlayId] = useState<string | null>(null);
  const [templateFilter, setTemplateFilter] = useState<"all" | "fav">("all");
  const [isTemplateListOpen, setIsTemplateListOpen] = useState(true);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editingNameValue, setEditingNameValue] = useState("");
  const [focusedOverlayId, setFocusedOverlayId] = useState<string | null>(null);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [isScanningSlots, setIsScanningSlots] = useState(false);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const autoScannedUrlsRef = useRef<Set<string>>(new Set());

  const localAlbumSnapshots = useSyncExternalStore(
    subscribeOverlayAlbum,
    getOverlayAlbumSnapshot,
    getOverlayAlbumServerSnapshot
  );

  // Gabungkan daftar overlay dari database (customOverlays) + legacy localStorage jika belum ada di DB
  const savedOverlays: OutputOverlayTemplateItem[] = (() => {
    const dbItems = Array.isArray(customOverlays) ? customOverlays : [];
    const seen = new Set(dbItems.map((i) => i.url));
    const merged: OutputOverlayTemplateItem[] = [...dbItems];
    for (const localItem of localAlbumSnapshots) {
      if (!seen.has(localItem.dataUrl)) {
        seen.add(localItem.dataUrl);
        merged.push({
          id: localItem.id,
          name: localItem.name,
          dimensions: localItem.dimensions,
          url: localItem.dataUrl,
          source: localItem.source,
          favorite: Boolean(localItem.favorite),
          ...(localItem.photoSlots ? { photoSlots: localItem.photoSlots } : {}),
        });
      }
    }
    return merged;
  })();

  const activeMatchedItem = overlayUrl
    ? savedOverlays.find((item) => item.url === overlayUrl) ?? null
    : null;
  const focusedMatchedItem = focusedOverlayId
    ? savedOverlays.find((item) => item.id === focusedOverlayId) ?? null
    : null;
  const previewItem = activeMatchedItem ?? focusedMatchedItem ?? savedOverlays[0] ?? null;
  const favoriteOverlaysCount = savedOverlays.filter((item) => Boolean(item.favorite)).length;
  const filteredOverlays =
    templateFilter === "fav"
      ? savedOverlays.filter((item) => Boolean(item.favorite))
      : savedOverlays;

  useEffect(() => {
    if (!templateNotice) return;
    const timer = setTimeout(() => setTemplateNotice(null), 2600);
    return () => clearTimeout(timer);
  }, [templateNotice]);

  // Auto-scan legacy templates in Settings once and persist photoSlots (including 0-slot results) to DB
  useEffect(() => {
    const dbItems = Array.isArray(customOverlays) ? customOverlays : [];
    const pending = dbItems.filter(
      (item) =>
        Boolean(item.url) &&
        item.photoSlots === undefined &&
        !autoScannedUrlsRef.current.has(item.url)
    );
    if (pending.length === 0) return;

    let cancelled = false;
    void (async () => {
      const scannedMap = new Map<string, OverlayPhotoSlot[]>();
      for (const item of pending) {
        if (cancelled) return;
        autoScannedUrlsRef.current.add(item.url);
        try {
          const detected = await detectOverlayPhotoSlots({
            imageUrl: item.url,
            eventCode,
          });
          scannedMap.set(item.url, detected.slots);
        } catch {
          // Leave unscanned on network/load error so user can retry via Scan button
        }
      }
      if (cancelled || scannedMap.size === 0) return;
      const updated = dbItems.map((item) =>
        scannedMap.has(item.url)
          ? { ...item, photoSlots: scannedMap.get(item.url) }
          : item
      );
      if (onPersistCustomOverlays) {
        await onPersistCustomOverlays(updated);
      } else if (onCustomOverlaysChange) {
        onCustomOverlaysChange(updated);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [customOverlays, eventCode, onCustomOverlaysChange, onPersistCustomOverlays]);

  const persistUpdatedOverlayList = async (
    targetItem: OutputOverlayTemplateItem,
    updater: (item: OutputOverlayTemplateItem) => OutputOverlayTemplateItem,
    renamedActive?: { url: string; name: string; dimensions: string }
  ) => {
    const dbItems = Array.isArray(customOverlays) ? customOverlays : [];
    const existsInDb = dbItems.some(
      (entry) => entry.id === targetItem.id || entry.url === targetItem.url
    );

    if (existsInDb) {
      const nextDb = dbItems.map((entry) =>
        entry.id === targetItem.id || entry.url === targetItem.url
          ? updater(entry)
          : entry
      );
      if (onPersistCustomOverlays) {
        await onPersistCustomOverlays(nextDb, renamedActive);
      } else if (onCustomOverlaysChange) {
        onCustomOverlaysChange(nextDb);
      }
      return;
    }

    const existsInLocal = localAlbumSnapshots.some(
      (entry) => entry.id === targetItem.id || entry.dataUrl === targetItem.url
    );
    if (existsInLocal) {
      const nextLocal = localAlbumSnapshots.map((entry) => {
        if (entry.id !== targetItem.id && entry.dataUrl !== targetItem.url) {
          return entry;
        }
        const updated = updater({
          id: entry.id,
          name: entry.name,
          dimensions: entry.dimensions,
          url: entry.dataUrl,
          source: entry.source,
          favorite: Boolean(entry.favorite),
        });
        return {
          ...entry,
          name: updated.name,
          favorite: Boolean(updated.favorite),
          ...(updated.photoSlots ? { photoSlots: updated.photoSlots } : {}),
        };
      });
      writeOverlayAlbumStorage(nextLocal);
      if (renamedActive && onOverlayApplied) {
        onOverlayApplied(
          renamedActive.url,
          renamedActive.name,
          renamedActive.dimensions
        );
      }
    }
  };

  const handleToggleFavorite = async (item: OutputOverlayTemplateItem) => {
    setOverlayUploadError(null);
    const nextFav = !item.favorite;
    await persistUpdatedOverlayList(item, (entry) => ({
      ...entry,
      favorite: nextFav,
    }));
    if (nextFav && Array.isArray(item.photoSlots) && item.photoSlots.length === 0) {
      setOverlayUploadError(
        `Template "${item.name}" memiliki 0 area transparan. Pastikan template memiliki area transparan agar bisa dipakai di Screen Konvensional.`
      );
    }
    setTemplateNotice(
      nextFav
        ? `"${item.name}" ditandai Favorit ★ (tampil di Kiosk)`
        : `"${item.name}" dihapus dari Favorit`
    );
  };

  const handleToggleEditName = async () => {
    if (!previewItem) return;
    if (!isEditingName) {
      setIsEditingName(true);
      setEditingNameValue(previewItem.name);
      setTimeout(() => {
        nameInputRef.current?.focus();
        nameInputRef.current?.select();
      }, 0);
      return;
    }

    const trimmed = editingNameValue.trim().slice(0, 120);
    const finalName = trimmed || previewItem.name;
    setIsEditingName(false);

    if (finalName === previewItem.name) {
      return;
    }

    const renamedActive =
      previewItem.url === overlayUrl
        ? {
            url: previewItem.url,
            name: finalName,
            dimensions: previewItem.dimensions || overlayInfo.dimensions,
          }
        : undefined;

    await persistUpdatedOverlayList(
      previewItem,
      (entry) => ({
        ...entry,
        name: finalName,
      }),
      renamedActive
    );
    setTemplateNotice(`Nama template diperbarui menjadi "${finalName}"`);
  };

  const handleScanOverlaySlots = async (item: OutputOverlayTemplateItem) => {
    if (isScanningSlots) return;
    setOverlayUploadError(null);
    setIsScanningSlots(true);
    try {
      const detected = await detectOverlayPhotoSlots({
        imageUrl: item.url,
        eventCode,
      });
      await persistUpdatedOverlayList(item, (entry) => ({
        ...entry,
        photoSlots: detected.slots,
      }));
      if (detected.slots.length === 0) {
        setOverlayUploadError(
          `Template "${item.name}" tidak memiliki area transparan (0 kotak). Pastikan Template memiliki area transparan.`
        );
        return;
      }
      setTemplateNotice(
        `Terdeteksi ${detected.slots.length} kotak foto pada "${item.name}"`
      );
    } catch {
      setOverlayUploadError(
        "Gagal memuat atau memindai file PNG template. Periksa koneksi / CORS."
      );
    } finally {
      setIsScanningSlots(false);
    }
  };

  const uploadAndApplyOverlayBlob = async (
    blob: Blob,
    name: string,
    dimensions: string,
    source: "upload" | "editor",
    fallbackDataUrl?: string,
    explicitPhotoSlots?: OverlayPhotoSlot[]
  ) => {
    setOverlayUploadError(null);
    const dims = dimensions || `${outputWidth}x${outputHeight} px`;

    let resolvedSlots: OverlayPhotoSlot[] | undefined =
      Array.isArray(explicitPhotoSlots) ? explicitPhotoSlots : undefined;
    if (resolvedSlots === undefined && fallbackDataUrl) {
      try {
        const detected = await detectOverlayPhotoSlots({
          imageUrl: fallbackDataUrl,
          eventCode,
        });
        resolvedSlots = detected.slots;
      } catch {
        // Leave undefined on read error
      }
    }

    if (eventCode) {
      setIsUploadingOverlay(true);
      try {
        const res = await uploadEventImageToR2({
          eventCode,
          file: blob,
          fileName: name || "overlay_template.png",
          mimeType: "image/png",
          usage: "overlay",
          dimensions: dims,
          source,
        });

        const uploadedUrl = res.media?.url;
        if (!uploadedUrl) {
          throw new Error("URL overlay dari Cloudflare R2 tidak tersedia.");
        }

        const baseList = Array.isArray(res.customOverlays)
          ? res.customOverlays
          : [
              res.overlayItem ??
                createOverlayAlbumItem(uploadedUrl, name, dims, source, resolvedSlots),
              ...(Array.isArray(customOverlays) ? customOverlays : []).filter(
                (item) => item.url !== uploadedUrl
              ),
            ];

        const nextListWithSlots = resolvedSlots
          ? baseList.map((item) =>
              item.url === uploadedUrl ? { ...item, photoSlots: resolvedSlots } : item
            )
          : baseList;

        if (resolvedSlots && onPersistCustomOverlays) {
          await onPersistCustomOverlays(nextListWithSlots);
        } else if (onCustomOverlaysChange) {
          onCustomOverlaysChange(nextListWithSlots);
        }

        if (resolvedSlots !== undefined) {
          if (resolvedSlots.length === 0) {
            setOverlayUploadError(
              `Template "${name || "overlay_template.png"}" memiliki 0 area foto transparan. Pastikan Template memiliki area transparan.`
            );
          } else {
            setTemplateNotice(`Terdeteksi ${resolvedSlots.length} kotak foto pada template`);
          }
        }

        if (onOverlayApplied) {
          onOverlayApplied(uploadedUrl, name || "overlay_template.png", dims);
        }
        return;
      } catch (err) {
        setOverlayUploadError(
          err instanceof Error
            ? err.message
            : "Gagal mengunggah overlay PNG ke Cloudflare R2."
        );
        return;
      } finally {
        setIsUploadingOverlay(false);
      }
    }

    if (fallbackDataUrl) {
      const newItem = createOverlayAlbumItem(
        fallbackDataUrl,
        name,
        dims,
        source,
        resolvedSlots
      );
      const customs = localAlbumSnapshots.filter(
        (item) => item.dataUrl !== fallbackDataUrl
      );
      writeOverlayAlbumStorage([
        {
          id: newItem.id,
          name: newItem.name,
          dimensions: newItem.dimensions,
          dataUrl: newItem.url,
          source: newItem.source,
          ...(resolvedSlots ? { photoSlots: resolvedSlots } : {}),
        },
        ...customs,
      ]);
      if (onOverlayApplied) {
        onOverlayApplied(fallbackDataUrl, name, dims);
      }
    }
  };

  const handleSelectAlbumItem = async (item: OutputOverlayTemplateItem) => {
    setOverlayUploadError(null);
    setFocusedOverlayId(item.id);
    if (isEditingName) {
      setIsEditingName(false);
    }
    const dims = item.dimensions || `${outputWidth}x${outputHeight} px`;
    if (onOverlayApplied) {
      onOverlayApplied(item.url, item.name, dims);
    }
  };

  const handleDeleteAlbumItem = async (
    e: React.MouseEvent,
    item: OutputOverlayTemplateItem
  ) => {
    e.stopPropagation();
    if (deletingOverlayId) return;
    setOverlayUploadError(null);

    const isRemoteOrManaged =
      item.url.startsWith("https://") || item.url.startsWith("/uploads/events/");

    if (eventCode && isRemoteOrManaged) {
      setDeletingOverlayId(item.id);
      try {
        const res = await fetch(
          `/api/events/${encodeURIComponent(eventCode)}/upload-media`,
          {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: item.url }),
          }
        );
        const data = (await res.json().catch(() => null)) as
          | DeletedEventMediaResponse
          | null;
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || "Gagal menghapus overlay dari R2.");
        }
        if (data.outputConfig && onCustomOverlaysChange) {
          onCustomOverlaysChange(data.outputConfig.customOverlays);
        }
      } catch (err) {
        setOverlayUploadError(
          err instanceof Error ? err.message : "Gagal menghapus overlay."
        );
        setDeletingOverlayId(null);
        return;
      } finally {
        setDeletingOverlayId(null);
      }
    } else {
      const nextLocal = localAlbumSnapshots.filter((x) => x.id !== item.id && x.dataUrl !== item.url);
      writeOverlayAlbumStorage(nextLocal);
      if (onCustomOverlaysChange && Array.isArray(customOverlays)) {
        onCustomOverlaysChange(
          customOverlays.filter((x) => x.id !== item.id && x.url !== item.url)
        );
      }
    }

    if (item.url === overlayUrl && onOverlayApplied) {
      onOverlayApplied("", "", "");
    }
  };

  const readPngFileMeta = (file: File): Promise<{ dataUrl: string; dims: string }> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(`Gagal membaca ${file.name}`));
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        const img = new Image();
        img.onerror = () => reject(new Error(`File gambar ${file.name} tidak valid`));
        img.onload = () => {
          resolve({ dataUrl, dims: `${img.width}x${img.height} px` });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });

  const handlePngUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    setOverlayUploadError(null);
    const validFiles: File[] = [];
    const invalidReasons: string[] = [];

    for (const file of files) {
      if (file.type !== "image/png") {
        invalidReasons.push(`${file.name} (bukan PNG)`);
        continue;
      }
      if (file.size > 2 * 1024 * 1024) {
        invalidReasons.push(`${file.name} (> 2MB)`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) {
      setOverlayUploadError(
        `Tidak ada file PNG valid (${invalidReasons.join(", ")}). Maksimal 2MB per file PNG.`
      );
      return;
    }

    if (validFiles.length === 1) {
      try {
        const { dataUrl, dims } = await readPngFileMeta(validFiles[0]);
        await uploadAndApplyOverlayBlob(
          validFiles[0],
          validFiles[0].name,
          dims,
          "upload",
          dataUrl
        );
        if (invalidReasons.length > 0) {
          setOverlayUploadError(`Sebagian file dilewati: ${invalidReasons.join(", ")}`);
        }
      } catch (err) {
        setOverlayUploadError(
          err instanceof Error ? err.message : "Gagal membaca file PNG."
        );
      }
      return;
    }

    // Bulk sequential upload so DB customOverlays updates cleanly without race conditions
    setIsUploadingOverlay(true);
    let latestList: OutputOverlayTemplateItem[] = Array.isArray(customOverlays)
      ? [...customOverlays]
      : [];
    const slotMap = new Map<string, OverlayPhotoSlot[]>();
    const uploadedMeta: Array<{ url: string; name: string; dims: string }> = [];
    const zeroSlotNames: string[] = [];
    const failedNames: string[] = [];

    try {
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        setUploadProgressText(
          `Mengunggah ${i + 1}/${validFiles.length}: ${file.name}...`
        );
        try {
          const { dataUrl, dims } = await readPngFileMeta(file);
          let detectedSlots: OverlayPhotoSlot[] | undefined;
          try {
            const scan = await detectOverlayPhotoSlots({
              imageUrl: dataUrl,
              eventCode,
            });
            detectedSlots = scan.slots;
            if (scan.slots.length === 0) {
              zeroSlotNames.push(file.name);
            }
          } catch {
            // Leave undefined if scan fails
          }

          if (eventCode) {
            const res = await uploadEventImageToR2({
              eventCode,
              file,
              fileName: file.name,
              mimeType: "image/png",
              usage: "overlay",
              dimensions: dims,
              source: "upload",
            });
            const uploadedUrl = res.media?.url;
            if (!uploadedUrl) {
              failedNames.push(file.name);
              continue;
            }
            if (detectedSlots !== undefined) {
              slotMap.set(uploadedUrl, detectedSlots);
            }
            if (Array.isArray(res.customOverlays)) {
              latestList = res.customOverlays;
            } else {
              const newItem =
                res.overlayItem ??
                createOverlayAlbumItem(
                  uploadedUrl,
                  file.name,
                  dims,
                  "upload",
                  detectedSlots
                );
              latestList = [
                newItem,
                ...latestList.filter((item) => item.url !== uploadedUrl),
              ];
            }
            uploadedMeta.push({ url: uploadedUrl, name: file.name, dims });
          } else {
            const newItem = createOverlayAlbumItem(
              dataUrl,
              file.name,
              dims,
              "upload",
              detectedSlots
            );
            latestList = [
              newItem,
              ...latestList.filter((item) => item.url !== dataUrl),
            ];
            uploadedMeta.push({ url: dataUrl, name: file.name, dims });
          }
        } catch {
          failedNames.push(file.name);
        }
      }

      if (slotMap.size > 0) {
        latestList = latestList.map((item) =>
          slotMap.has(item.url)
            ? { ...item, photoSlots: slotMap.get(item.url) }
            : item
        );
      }

      if (eventCode) {
        if (slotMap.size > 0 && onPersistCustomOverlays) {
          await onPersistCustomOverlays(latestList);
        } else if (onCustomOverlaysChange) {
          onCustomOverlaysChange(latestList);
        }
      } else {
        const localCustoms = localAlbumSnapshots.filter(
          (item) => !uploadedMeta.some((u) => u.url === item.dataUrl)
        );
        const addedLocal: OverlayAlbumItem[] = latestList
          .filter((item) => uploadedMeta.some((u) => u.url === item.url))
          .map((item) => ({
            id: item.id,
            name: item.name,
            dimensions: item.dimensions,
            dataUrl: item.url,
            source: item.source,
            ...(item.photoSlots ? { photoSlots: item.photoSlots } : {}),
          }));
        writeOverlayAlbumStorage([...addedLocal, ...localCustoms]);
      }

      const lastSuccess = uploadedMeta[uploadedMeta.length - 1];
      if (lastSuccess && onOverlayApplied) {
        onOverlayApplied(lastSuccess.url, lastSuccess.name, lastSuccess.dims);
      }

      if (uploadedMeta.length > 0) {
        setTemplateNotice(
          `Berhasil mengunggah ${uploadedMeta.length} overlay PNG`
        );
      }

      const warnings: string[] = [];
      if (invalidReasons.length > 0) {
        warnings.push(`File tidak valid: ${invalidReasons.join(", ")}`);
      }
      if (failedNames.length > 0) {
        warnings.push(`Gagal upload: ${failedNames.join(", ")}`);
      }
      if (zeroSlotNames.length > 0) {
        warnings.push(
          `0 area transparan pada: ${zeroSlotNames.join(", ")} (pastikan PNG berlubang transparan)`
        );
      }
      if (warnings.length > 0) {
        setOverlayUploadError(warnings.join(" • "));
      }
    } finally {
      setUploadProgressText(null);
      setIsUploadingOverlay(false);
    }
  };

  const removeOverlay = () => {
    if (onOverlayApplied) {
      onOverlayApplied("", "", "");
    }
  };

  useEffect(() => {
    if (!isEditorOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isPortrait = outputHeight >= outputWidth;
    canvas.width = isPortrait ? 220 : 320;
    canvas.height = isPortrait ? 330 : 213;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = editorColor;
    ctx.lineWidth = editorBorderWidth;
    ctx.strokeRect(
      editorBorderWidth / 2,
      editorBorderWidth / 2,
      canvas.width - editorBorderWidth,
      canvas.height - editorBorderWidth
    );

    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      editorBorderWidth + 6,
      editorBorderWidth + 6,
      canvas.width - (editorBorderWidth + 6) * 2,
      canvas.height - (editorBorderWidth + 6) * 2
    );

    if (editorText.trim() !== "") {
      const bannerH = 28;
      ctx.fillStyle = editorColor;
      ctx.fillRect(
        editorBorderWidth,
        canvas.height - editorBorderWidth - bannerH,
        canvas.width - editorBorderWidth * 2,
        bannerH
      );

      ctx.fillStyle = editorColor === "#FFFFFF" ? "#08050E" : "#FFFFFF";
      ctx.font = "bold 11px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        editorText.toUpperCase(),
        canvas.width / 2,
        canvas.height - editorBorderWidth - bannerH / 2
      );
    }
  }, [isEditorOpen, editorText, editorColor, editorBorderWidth, outputWidth, outputHeight]);

  const applyGeneratedOverlay = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    const dims = `${outputWidth}x${outputHeight} px`;
    const blob = dataUrlToBlob(dataUrl);
    void uploadAndApplyOverlayBlob(
      blob,
      "custom_editor_frame.png",
      dims,
      "editor",
      dataUrl
    );
    setIsEditorOpen(false);
  };

  const downloadGeneratedPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `artbooth-overlay-${outputWidth}x${outputHeight}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="space-y-6 text-white">
      <div className="rounded-xl bg-[#130d22] border border-white/10 p-4 transition-all">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wide">
              ENABLE MOSAIC PHOTO
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Prints coordinates (e.g. A1, B3) on photos for a physical mosaic board.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMosaicEnabled(!mosaicEnabled)}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 flex items-center cursor-pointer shrink-0 ${
              mosaicEnabled ? "bg-[#8b35ff]" : "bg-gray-700"
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full bg-white shadow transform transition-transform duration-200 ${
                mosaicEnabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {mosaicEnabled && (
          <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-purple-300">
              <Grid className="w-4 h-4" />
              <span>
                Sample Coordinate Badge:{" "}
                <strong className="text-white bg-purple-600/40 px-2 py-0.5 rounded">
                  {gridSize === "10x10" ? "A1" : gridSize === "15x20" ? "B12" : "C19"}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[11px] text-gray-400">Grid Size:</label>
              <select
                value={gridSize}
                onChange={(e) => setGridSize(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-[#09090b] border border-white/10 text-xs text-white focus:outline-none focus:border-purple-500"
              >
                <option value="10x10">10 x 10 (100 Tiles)</option>
                <option value="15x20">15 x 20 (300 Tiles)</option>
                <option value="20x25">20 x 25 (500 Tiles)</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* INFORMASI UKURAN TEMPLATE RESPONSIF */}
      <div className="pt-1 text-xs text-gray-300 space-y-1">
        <p>
          Ukuran output otomatis menyesuaikan dimensi asli file PNG template yang dipilih (responsive per template).
        </p>
        <p className="text-amber-400 font-semibold">
          Pastikan file PNG memiliki area transparan untuk slot foto tamu.
        </p>
      </div>

      {/* PANEL BARU: SCREEN OVERLAY TEMPLATE (V2) */}
      <div className="rounded-xl bg-[#160d29] border border-[#321e59] p-4 sm:p-5 shadow-[0_0_24px_rgba(139,53,255,0.14)] space-y-4">
        {/* Top Row Label & Resolution Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] sm:text-xs font-bold tracking-wider uppercase text-purple-300">
              SCREEN OVERLAY TEMPLATE
            </span>
            {templateNotice && (
              <span className="px-2.5 py-0.5 rounded-full bg-purple-600/25 border border-purple-400/40 text-[10px] font-medium text-purple-200">
                {templateNotice}
              </span>
            )}
          </div>
          {previewItem?.dimensions && (
            <span className="px-2.5 py-1 rounded bg-[#231938] border border-[#3e2c63] text-[11px] font-medium text-gray-300">
              {previewItem.dimensions}
            </span>
          )}
        </div>

        {overlayUploadError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{overlayUploadError}</span>
          </div>
        )}

        {isUploadingOverlay && (
          <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-xs text-purple-200 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>
              {uploadProgressText || "Mengunggah PNG overlay ke Cloudflare R2..."}
            </span>
          </div>
        )}

        {/* Grid Area: Kiri (Preview Kartu) & Kanan (Control Panel Name & List Template) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Kolom Kiri: Kartu Preview Template */}
          <div className="lg:col-span-4 flex justify-center lg:justify-start">
            <div className="relative w-full max-w-[260px] aspect-[3/4] rounded-xl overflow-hidden border-2 border-purple-500/70 shadow-[0_0_25px_rgba(147,51,234,0.2)] bg-[#110a20] flex flex-col justify-between transition-all duration-300">
              {/* Top Bar: Tombol Bintang Favorit & Badge */}
              <div className="p-3 z-20 flex justify-between items-start relative">
                <button
                  type="button"
                  disabled={!previewItem}
                  onClick={() => {
                    if (previewItem) {
                      void handleToggleFavorite(previewItem);
                    }
                  }}
                  title={
                    previewItem?.favorite
                      ? "Hapus dari Favorit Kiosk"
                      : "Tandai Favorit (tampil di Template Selection Kiosk)"
                  }
                  className="w-8 h-8 rounded-md bg-black/75 backdrop-blur-sm border border-white/15 flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Star
                    className={`w-4 h-4 transition-colors ${
                      previewItem?.favorite
                        ? "text-yellow-400 fill-yellow-400"
                        : "text-gray-400 hover:text-yellow-300"
                    }`}
                  />
                </button>

                {previewItem && (
                  <div className="flex items-center gap-1.5">
                    {overlayUrl === previewItem.url && (
                      <span className="px-2 py-0.5 rounded bg-emerald-600/90 text-[10px] font-bold text-white shadow">
                        AKTIF
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-purple-600/90 text-[10px] font-bold text-white shadow uppercase">
                      {previewItem.source === "editor" ? "EDITOR" : "UPLOAD"}
                    </span>
                  </div>
                )}
              </div>

              {/* Area Preview Tengah */}
              {previewItem ? (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  {/* Sample photo backdrop agar frame PNG transparan terlihat jelas */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={SAMPLE_PREVIEW_PHOTO}
                    alt="Sample Booth Photo"
                    className="absolute inset-0 w-full h-full object-cover opacity-75"
                  />
                  {/* Layer Overlay PNG */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewItem.url}
                    alt={previewItem.name}
                    className="relative z-10 w-full h-full object-contain"
                  />
                  {/* Indikator Nomor Kotak Foto Terdeteksi */}
                  {previewItem.photoSlots?.map((slot) => (
                    <div
                      key={slot.slotIndex}
                      style={{
                        left: `${slot.x + slot.width / 2}%`,
                        top: `${slot.y + slot.height / 2}%`,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full bg-purple-600/90 border border-white/80 text-white text-[10px] font-bold flex items-center justify-center shadow-lg"
                    >
                      {slot.slotIndex}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center pointer-events-none">
                  <p className="text-xs font-semibold text-gray-300">
                    Belum ada overlay
                  </p>
                  <p className="text-[10px] text-gray-500 mt-1">
                    Upload PNG atau buat lewat Overlay Editor di bawah
                  </p>
                </div>
              )}

              {/* Footer Gradient & Nama Template */}
              <div className="relative z-20 bg-gradient-to-t from-black/95 via-black/65 to-transparent pt-8 pb-3 px-3.5 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-white truncate">
                    {previewItem
                      ? `${previewItem.name} - ${
                          previewItem.source === "editor" ? "EDITOR" : "UPLOAD"
                        }`
                      : "BELUM ADA TEMPLATE"}
                  </p>
                  <p className="text-[10px] text-purple-200/80 truncate mt-0.5">
                    {previewItem?.dimensions || ""}
                    {Array.isArray(previewItem?.photoSlots)
                      ? `${previewItem?.dimensions ? " • " : ""}${previewItem.photoSlots.length} Kotak Foto`
                      : ""}
                  </p>
                </div>
                {previewItem && (
                  <button
                    type="button"
                    disabled={isScanningSlots}
                    onClick={() => void handleScanOverlaySlots(previewItem)}
                    title="Deteksi / Scan ulang jumlah kotak transparan"
                    className="px-2 py-1 rounded-md bg-black/80 hover:bg-purple-700/80 border border-white/20 text-[10px] font-semibold text-purple-200 flex items-center gap-1 shrink-0 cursor-pointer transition disabled:opacity-50"
                  >
                    {isScanningSlots ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <ScanSearch className="w-3 h-3" />
                    )}
                    <span>Scan</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Control Panel Name & Daftar Template */}
          <div className="lg:col-span-8 bg-[#1e192b] border border-white/10 rounded-lg p-3 sm:p-4 shadow-inner">
            {/* Bar Input Name, Dropdown Toggle & Tombol EDIT NAMA */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 pb-3 border-b border-white/10">
              <label
                htmlFor="overlayTemplateNameInput"
                className="text-xs sm:text-sm font-medium text-gray-200 whitespace-nowrap pl-1"
              >
                Name
              </label>

              <div className="relative flex-1 flex items-center min-w-[160px]">
                <input
                  ref={nameInputRef}
                  type="text"
                  id="overlayTemplateNameInput"
                  value={isEditingName ? editingNameValue : previewItem?.name ?? ""}
                  readOnly={!isEditingName}
                  placeholder={previewItem ? "Nama template..." : "Belum ada template"}
                  onChange={(e) => setEditingNameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && isEditingName) {
                      e.preventDefault();
                      void handleToggleEditName();
                    } else if (e.key === "Escape" && isEditingName) {
                      setIsEditingName(false);
                    }
                  }}
                  className={`w-full rounded px-3 py-1.5 text-xs sm:text-sm font-medium focus:outline-none transition ${
                    isEditingName
                      ? "bg-[#120d1d] border border-purple-500 text-white"
                      : "bg-[#151120] border border-white/15 text-gray-200"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setIsTemplateListOpen((prev) => !prev)}
                  title="Buka/Tutup Daftar Template"
                  className="ml-1.5 p-2 rounded bg-[#272038] hover:bg-[#322947] border border-white/15 text-gray-300 transition cursor-pointer shrink-0"
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isTemplateListOpen ? "rotate-0" : "-rotate-90"
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                disabled={!previewItem}
                onClick={() => void handleToggleEditName()}
                className={`w-full sm:w-auto px-5 py-1.5 rounded-full border text-xs font-semibold tracking-wider transition cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                  isEditingName
                    ? "bg-purple-700 hover:bg-purple-600 border-purple-500 text-white"
                    : "bg-[#231d33] hover:bg-[#2f2745] border-white/25 hover:border-purple-400 text-gray-200"
                }`}
              >
                {isEditingName ? "SIMPAN NAMA" : "EDIT NAMA"}
              </button>
            </div>

            {isTemplateListOpen && (
              <>
                {/* Filter Kecil & Info Jumlah */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 pb-1 px-1 text-[11px] text-gray-400">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTemplateFilter("all")}
                      className={`px-2.5 py-0.5 rounded font-medium cursor-pointer transition ${
                        templateFilter === "all"
                          ? "bg-purple-900/60 text-purple-200 border border-purple-600/60"
                          : "hover:bg-white/10 text-gray-400 border border-transparent"
                      }`}
                    >
                      Semua ({savedOverlays.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemplateFilter("fav")}
                      className={`px-2.5 py-0.5 rounded font-medium cursor-pointer transition ${
                        templateFilter === "fav"
                          ? "bg-purple-900/60 text-purple-200 border border-purple-600/60"
                          : "hover:bg-white/10 text-gray-400 border border-transparent"
                      }`}
                    >
                      Favorit ★ ({favoriteOverlaysCount})
                    </button>
                  </div>
                  <span className="hidden sm:inline text-gray-500">
                    Klik bintang untuk Kiosk • Klik item untuk memilih
                  </span>
                </div>

                {/* Daftar Template Scrollable */}
                <div className="mt-2 max-h-[295px] overflow-y-auto pr-1.5 space-y-1.5">
                  {savedOverlays.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-white/10 bg-[#130d22]/60 py-8 px-4 text-center">
                      <p className="text-xs font-medium text-gray-300">
                        Belum ada overlay template yang diunggah.
                      </p>
                      <p className="text-[11px] text-gray-500 mt-1">
                        Unggah file PNG transparan atau buat frame baru lewat Overlay Editor di bawah.
                      </p>
                    </div>
                  ) : filteredOverlays.length === 0 ? (
                    <div className="py-8 px-4 text-center text-xs text-gray-400">
                      Belum ada template favorit. Klik ikon bintang (★) agar tampil di node Template Selection Kiosk.
                    </div>
                  ) : (
                    filteredOverlays.map((item) => {
                      const isSelected =
                        overlayUrl === item.url ||
                        (!overlayUrl && previewItem?.id === item.id);
                      const isApplied = overlayUrl === item.url;

                      return (
                        <div
                          key={item.id}
                          onClick={() => void handleSelectAlbumItem(item)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              void handleSelectAlbumItem(item);
                            }
                          }}
                          className={`group flex items-center gap-3 px-2.5 py-1.5 rounded-lg cursor-pointer transition-all select-none border ${
                            isSelected
                              ? "bg-[#220a42] border-[#4c1d95] shadow-md"
                              : "bg-transparent hover:bg-white/5 border-transparent"
                          }`}
                          title={`${item.name} — Klik untuk memilih template`}
                        >
                          {/* Tombol Bintang Favorit */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleFavorite(item);
                            }}
                            title={
                              item.favorite
                                ? "Hapus dari Favorit Kiosk"
                                : "Tandai Favorit (tampil di Kiosk)"
                            }
                            className="p-1 rounded hover:bg-white/10 focus:outline-none cursor-pointer shrink-0"
                          >
                            <Star
                              className={`w-4 h-4 transition-transform hover:scale-125 ${
                                item.favorite
                                  ? "text-yellow-400 fill-yellow-400"
                                  : "text-gray-500 hover:text-yellow-300"
                              }`}
                            />
                          </button>

                          {/* Thumbnail Miniatur Template */}
                          <div className="w-7 h-10 rounded-[3px] overflow-hidden bg-[#0e091a] border border-white/20 shrink-0 flex items-center justify-center shadow-sm relative">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.url}
                              alt={item.name}
                              className="w-full h-full object-contain"
                            />
                          </div>

                          {/* Nama Template & Tag */}
                          <div className="flex-1 min-w-0 text-xs sm:text-sm tracking-wide truncate">
                            <span className="font-medium text-gray-100">
                              {item.name}
                            </span>
                            <span className="text-gray-500 mx-1">-</span>
                            <span
                              className={
                                isSelected
                                  ? "text-purple-300 font-semibold"
                                  : "text-gray-400 font-normal"
                              }
                            >
                              {item.source === "editor" ? "EDITOR" : "UPLOAD"}
                            </span>
                          </div>

                          {/* Status Aktif & Jumlah Kotak & Tombol Hapus */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {Array.isArray(item.photoSlots) ? (
                              item.photoSlots.length > 0 ? (
                                <span className="px-1.5 py-0.5 rounded bg-purple-950/80 border border-purple-500/40 text-[10px] font-semibold text-purple-200">
                                  {item.photoSlots.length} Kotak
                                </span>
                              ) : (
                                <span
                                  title="Area transparan tidak terdeteksi"
                                  className="px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-500/40 text-[10px] font-semibold text-rose-200"
                                >
                                  0 Kotak
                                </span>
                              )
                            ) : null}
                            {isApplied && (
                              <span
                                title="Template aktif dipakai output"
                                className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center shadow"
                              >
                                <Check className="w-3 h-3 stroke-[3]" />
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={deletingOverlayId === item.id}
                              onClick={(e) => void handleDeleteAlbumItem(e, item)}
                              className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded bg-black/80 hover:bg-rose-600 text-zinc-200 hover:text-white flex items-center justify-center transition-opacity cursor-pointer disabled:opacity-60"
                              title="Hapus overlay"
                            >
                              {deletingOverlayId === item.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {overlayUrl && (
        <div className="flex items-center justify-between p-3 rounded-xl bg-purple-950/40 border border-purple-500/40 text-xs">
          <div className="flex items-center gap-2.5 truncate">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-gray-200 font-medium truncate">{overlayInfo.name}</span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-purple-600/30 text-purple-200 shrink-0">
              {overlayInfo.dimensions}
            </span>
          </div>
          <button
            type="button"
            onClick={removeOverlay}
            className="text-rose-400 hover:text-rose-300 font-semibold px-2 py-1 rounded hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            Remove
          </button>
        </div>
      )}

      <div className="pt-2 flex flex-wrap items-center gap-3">
        <input
          type="file"
          id="png-upload-input"
          accept="image/png"
          multiple
          className="hidden"
          onChange={(e) => void handlePngUpload(e)}
        />

        <button
          type="button"
          disabled={isUploadingOverlay}
          onClick={() => document.getElementById("png-upload-input")?.click()}
          title="Pilih satu atau banyak file PNG sekaligus (Bulk Upload)"
          className="flex-1 sm:flex-none min-w-[200px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#130d22] hover:bg-white/5 border border-white/10 hover:border-purple-500/50 text-white text-xs font-bold tracking-wider uppercase transition-all cursor-pointer active:scale-95 disabled:opacity-50"
        >
          <Wand2 className="w-4 h-4 text-purple-400" />
          <span>UPLOAD PNG OVERLAY (BULK)</span>
        </button>

        <button
          type="button"
          onClick={() => setIsAdvancedEditorOpen(true)}
          className="flex-1 sm:flex-none min-w-[200px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-purple-950/30 hover:bg-purple-900/40 border border-purple-500/40 hover:border-purple-400 text-purple-300 hover:text-white text-xs font-bold tracking-wider uppercase transition-all cursor-pointer active:scale-95"
        >
          <Sparkles className="w-4 h-4 text-purple-400" />
          <span>OVERLAY EDITOR</span>
        </button>
      </div>

      <ModalOverlayEditor
        isOpen={isAdvancedEditorOpen}
        onClose={() => setIsAdvancedEditorOpen(false)}
        onApply={(
          dataUrl: string,
          name: string,
          dimensions: string,
          photoSlots?: OverlayPhotoSlot[]
        ) => {
          const blob = dataUrlToBlob(dataUrl);
          void uploadAndApplyOverlayBlob(
            blob,
            name,
            dimensions,
            "editor",
            dataUrl,
            photoSlots
          );
        }}
        initialWidth={outputWidth}
        initialHeight={outputHeight}
      />

      {isEditorOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#0b061a] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                  PNG Overlay Frame Designer
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
              <div className="flex flex-col items-center justify-center bg-[#070312] border border-white/10 rounded-xl p-4">
                <canvas
                  ref={canvasRef}
                  className="rounded-lg shadow-lg border border-purple-500/30 bg-[#150B24]"
                />
                <span className="text-[10px] text-gray-400 mt-2 font-mono">
                  Target: {outputWidth} x {outputHeight} px
                </span>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-gray-300 uppercase mb-1">
                    Frame Event Text
                  </label>
                  <input
                    type="text"
                    value={editorText}
                    onChange={(e) => setEditorText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#130d22] border border-white/10 text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-300 uppercase mb-1">
                    Border Accent Color
                  </label>
                  <div className="flex items-center gap-2">
                    {["#8B5CF6", "#F59E0B", "#EC4899", "#10B981", "#FFFFFF"].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setEditorColor(hex)}
                        style={{ backgroundColor: hex }}
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                          editorColor === hex ? "border-white scale-110 shadow-lg" : "border-transparent"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-300 uppercase mb-1">
                    Frame Thickness
                  </label>
                  <input
                    type="range"
                    min="4"
                    max="24"
                    value={editorBorderWidth}
                    onChange={(e) => setEditorBorderWidth(Number(e.target.value))}
                    className="w-full accent-purple-500 cursor-pointer"
                  />
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={applyGeneratedOverlay}
                    className="w-full py-2.5 rounded-xl bg-[#8b35ff] hover:bg-purple-500 text-white font-bold uppercase tracking-wider shadow-[0_0_15px_rgba(139,53,255,0.4)] transition-all cursor-pointer"
                  >
                    Apply Frame to Live Preview
                  </button>
                  <button
                    type="button"
                    onClick={downloadGeneratedPng}
                    className="w-full py-2 rounded-xl bg-[#130d22] hover:bg-white/5 border border-white/10 text-gray-300 font-semibold transition-all cursor-pointer"
                  >
                    Download Transparent PNG
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}