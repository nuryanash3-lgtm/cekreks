import { readFile } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { GoogleGenAI, type Part } from "@google/genai";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_PROMPT_OUTPUT_CHARS = 6000;
const IMAGE_FETCH_TIMEOUT_MS = 10_000;

const GEMINI_VISION_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.0-flash",
] as const;

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const ipBuckets = new Map<string, number[]>();

function isRateLimited(bucketKey: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (ipBuckets.get(bucketKey) || []).filter(
    (ts) => ts > windowStart
  );

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipBuckets.set(bucketKey, timestamps);
    return true;
  }

  timestamps.push(now);
  ipBuckets.set(bucketKey, timestamps);

  if (ipBuckets.size > 1000) {
    for (const [key, list] of ipBuckets.entries()) {
      const fresh = list.filter((ts) => ts > windowStart);
      if (fresh.length === 0) {
        ipBuckets.delete(key);
      }
    }
  }

  return false;
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower === "0.0.0.0"
  ) {
    return true;
  }

  const ipType = net.isIP(lower);
  if (ipType === 4) {
    const parts = lower.split(".").map((n) => Number(n));
    const [a, b] = parts;
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  } else if (ipType === 6) {
    if (
      lower === "::1" ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("fe80:")
    ) {
      return true;
    }
  }

  return false;
}

function inferImageMimeFromPath(filePath: string): string | null {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return null;
}

async function loadImageAsInlinePart(
  rawUrl: string
): Promise<{ part: Part; sourceType: string } | null> {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // 1. Base64 data URI
  const dataUriMatch = trimmed.match(
    /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([a-z0-9+/=]+)$/i
  );
  if (dataUriMatch) {
    const mimeType =
      dataUriMatch[1].toLowerCase() === "image/jpg"
        ? "image/jpeg"
        : dataUriMatch[1].toLowerCase();
    const base64Data = dataUriMatch[2];
    const approxBytes = Math.floor((base64Data.length * 3) / 4);
    if (approxBytes <= 0 || approxBytes > MAX_IMAGE_BYTES) {
      return null;
    }
    return {
      part: { inlineData: { data: base64Data, mimeType } },
      sourceType: "data-uri",
    };
  }

  // 2. Local /uploads/... path
  if (trimmed.startsWith("/uploads/") && !trimmed.includes("..")) {
    const uploadsRoot = path.resolve(process.cwd(), "public", "uploads");
    const relativePath = trimmed.replace(/^\/+/, "");
    const resolved = path.resolve(process.cwd(), "public", relativePath);
    if (!resolved.startsWith(`${uploadsRoot}${path.sep}`)) {
      return null;
    }
    const mimeType = inferImageMimeFromPath(resolved);
    if (!mimeType) return null;

    const buf = await readFile(resolved).catch(() => null);
    if (!buf || buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) {
      return null;
    }
    return {
      part: { inlineData: { data: buf.toString("base64"), mimeType } },
      sourceType: "local-upload",
    };
  }

  // 3. Remote HTTPS URL
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") {
    return null;
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return null;
  }

  const res = await fetch(parsed.toString(), {
    method: "GET",
    redirect: "follow",
    signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
  }).catch(() => null);

  if (!res || !res.ok) {
    return null;
  }

  const finalUrl = res.url ? new URL(res.url) : parsed;
  if (
    finalUrl.protocol !== "https:" ||
    isPrivateOrBlockedHost(finalUrl.hostname)
  ) {
    return null;
  }

  const rawContentType =
    res.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  const normalizedMime =
    rawContentType === "image/jpg" ? "image/jpeg" : rawContentType;
  const fallbackMime = inferImageMimeFromPath(finalUrl.pathname);
  const mimeType = ALLOWED_IMAGE_MIMES.has(normalizedMime)
    ? normalizedMime
    : fallbackMime;

  if (!mimeType || !ALLOWED_IMAGE_MIMES.has(mimeType)) {
    return null;
  }

  const arrayBuffer = await res.arrayBuffer().catch(() => null);
  if (
    !arrayBuffer ||
    arrayBuffer.byteLength === 0 ||
    arrayBuffer.byteLength > MAX_IMAGE_BYTES
  ) {
    return null;
  }

  return {
    part: {
      inlineData: {
        data: Buffer.from(arrayBuffer).toString("base64"),
        mimeType,
      },
    },
    sourceType: "remote-https",
  };
}

function getApiErrorStatus(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null) {
    const record = err as { status?: unknown; code?: unknown };
    if (typeof record.status === "number") return record.status;
    if (typeof record.code === "number") return record.code;
  }
  return undefined;
}

const SECTION_TITLES = [
  "Deskripsi Umum",
  "Deteksi Otomatis Subjek",
  "Pelestarian Identitas",
  "Konsep Inti",
  "Pakaian",
  "Latar Belakang",
  "Pencahayaan",
  "Pose",
  "Komposisi",
  "Prompt Negatif",
] as const;

function cleanGeneratedPrompt(raw: string): string {
  const normalizedLines = raw
    .replace(/\r\n/g, "\n")
    .replace(/^```[\w-]*\s*/i, "")
    .replace(/```\s*$/i, "")
    .split("\n")
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, "")
        .replace(/\*\*/g, "")
        .replace(/[ \t]{2,}/g, " ")
        .trim()
    );

  let cleaned = normalizedLines
    .join("\n")
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Ensure consistent blank line spacing before each section heading
  for (const title of SECTION_TITLES) {
    const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const headingRegex = new RegExp(`(?:^|\\n+)${escaped}\\s*:?\\s*(?:\\n+)?`, "gi");
    cleaned = cleaned.replace(headingRegex, (match, offset: number) => {
      return offset === 0 ? `${title}:\n` : `\n\n${title}:\n`;
    });
  }

  cleaned = cleaned.replace(/\n{3,}/g, "\n\n").trim();

  if (cleaned.length <= MAX_PROMPT_OUTPUT_CHARS) {
    return cleaned;
  }
  const sliced = cleaned.slice(0, MAX_PROMPT_OUTPUT_CHARS);
  const lastStop = Math.max(
    sliced.lastIndexOf("\n\n"),
    sliced.lastIndexOf("."),
    sliced.lastIndexOf(",")
  );
  return (lastStop > 1200 ? sliced.slice(0, lastStop + 1) : sliced).trim();
}

export interface OptimizeConceptPromptResponse {
  ok: boolean;
  prompt?: string;
  modelUsed?: string;
  analyzedImagesCount?: number;
  error?: string;
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json<OptimizeConceptPromptResponse>(
        { ok: false, error: "Autentikasi diperlukan." },
        { status: 401 }
      );
    }

    if (session.role !== "admin" && session.role !== "user") {
      return NextResponse.json<OptimizeConceptPromptResponse>(
        { ok: false, error: "Akses ditolak." },
        { status: 403 }
      );
    }

    if (isRateLimited(session.sub || "anonymous")) {
      return NextResponse.json<OptimizeConceptPromptResponse>(
        {
          ok: false,
          error:
            "Terlalu banyak permintaan optimasi prompt. Tunggu sebentar lalu coba lagi.",
        },
        { status: 429 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json<OptimizeConceptPromptResponse>(
        {
          ok: false,
          error:
            "GEMINI_API_KEY belum dikonfigurasi di server. Silakan cek environment variable.",
        },
        { status: 500 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      conceptName?: unknown;
      thumbnailUrl?: unknown;
      referenceImages?: unknown;
      currentPrompt?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json<OptimizeConceptPromptResponse>(
        { ok: false, error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    const conceptName =
      typeof body.conceptName === "string"
        ? body.conceptName.trim().slice(0, 120)
        : "";
    const thumbnailUrl =
      typeof body.thumbnailUrl === "string" ? body.thumbnailUrl.trim() : "";
    const currentPrompt =
      typeof body.currentPrompt === "string"
        ? body.currentPrompt.trim().slice(0, MAX_PROMPT_OUTPUT_CHARS)
        : "";

    const rawRefList = Array.isArray(body.referenceImages)
      ? body.referenceImages.filter(
          (item): item is string =>
            typeof item === "string" && item.trim().length > 0
        )
      : [];
    const referenceUrls = rawRefList.slice(0, 4);

    const imageParts: Part[] = [];
    const imageLabels: string[] = [];

    if (thumbnailUrl) {
      const loadedThumb = await loadImageAsInlinePart(thumbnailUrl);
      if (loadedThumb) {
        imageParts.push(loadedThumb.part);
        imageLabels.push("Gambar 1 adalah THUMBNAIL UTAMA konsep.");
      }
    }

    for (let i = 0; i < referenceUrls.length; i += 1) {
      const loadedRef = await loadImageAsInlinePart(referenceUrls[i]);
      if (loadedRef) {
        imageParts.push(loadedRef.part);
        imageLabels.push(
          `Gambar ${imageParts.length} adalah GAMBAR REFERENSI ${i + 1} (pakaian/latar/properti/gaya tambahan).`
        );
      }
    }

    if (imageParts.length === 0 && !currentPrompt && !conceptName) {
      return NextResponse.json<OptimizeConceptPromptResponse>(
        {
          ok: false,
          error:
            "Unggah gambar thumbnail/referensi atau isi deskripsi awal konsep terlebih dahulu.",
        },
        { status: 400 }
      );
    }

    const instructionText = `Anda adalah Prompt Engineer visual forensik dan direktur fotografi ahli untuk sistem AI Photobooth interaktif (Cekreks.id).
Tugas Anda adalah menganalisis gambar konsep secara sangat teliti hingga ke detail mikro, lalu menyusun PROMPT INSTRUKSI berbahasa Indonesia yang terstruktur, spesifik, dan siap dipakai agar hasil generasi foto di kiosk maupun model image generation (seperti Gemini Nano Banana) sangat akurat menyerupai konsep referensi sambil mempertahankan wajah asli subjek kamera.

Konteks Input:
- Nama Konsep: ${conceptName || "Konsep Photobooth AI"}
- Catatan / Prompt Awal Admin: ${currentPrompt ? `"${currentPrompt}"` : "(Belum diisi — buat otomatis sepenuhnya dari analisis visual gambar)"}
- Jumlah Gambar yang Dilampirkan: ${imageParts.length}
${imageLabels.length > 0 ? imageLabels.join("\n") : "- Tidak ada gambar yang berhasil dimuat; kembangkan secara sangat spesifik dari nama konsep dan catatan awal."}

FORMAT OUTPUT WAJIB:
Hasil HARUS menggunakan tepat 10 sub-judul berikut secara berurutan, masing-masing diikuti tanda titik dua (:) lalu isi deskripsinya di baris baru, dan dipisahkan SATU BARIS KOSONG (spasi antar-bagian) antar setiap sub-judul. JANGAN gunakan simbol markdown (#, **, *, bullet point -, atau penomoran 1. 2.), JANGAN sertakan kalimat pengantar atau penutup.

Struktur tepat yang harus Anda ikuti:

Deskripsi Umum:
Jelaskan ringkasan visual keseluruhan foto konsep secara padat namun kaya: tema utama, nuansa artistik/editorial, era/gaya visual, kualitas tekstur foto (misalnya ultra-fotorealistik, grain analog halus, cetakan majalah, atau ilustrasi khusus), serta impresi warna secara menyeluruh.

Deteksi Otomatis Subjek:
Deteksi secara otomatis profil subjek pada foto konsep (jumlah subjek: solo/pasangan/grup, perkiraan rentang usia visual, gaya gender/penampilan, proporsi tubuh dalam frame). Jelaskan juga aturan adaptasi otomatis saat foto kamera pengunjung masuk: sistem mendeteksi otomatis jumlah dan posisi wajah dari kamera lalu memetakannya secara alami ke peran subjek di konsep ini.

Pelestarian Identitas:
Tuliskan instruksi penguncian identitas yang sangat tegas: wajib mempertahankan 100% struktur wajah asli subjek dari foto kamera pengunjung (bentuk mata, alis, hidung, bibir, garis rahang, pipi, warna kulit asli, tahi lalat/lesung pipi/ciri khas wajah, serta ekspresi natural) agar wajah tetap sama persis dan tidak berubah menjadi wajah orang di gambar konsep referensi.

Konsep Inti:
Jabarkan elemen kunci yang mendefinisikan konsep ini secara spesifik: suasana/mood emosional, elemen artistik khas, properti utama yang dipegang atau berada di sekitar subjek, efek grafis/bingkai/teks bila terlihat pada gambar konsep (sebutkan isi teks, gaya tipografi, dan posisinya bila ada), serta karakter estetika yang membedakannya dari konsep lain.

Pakaian:
Uraikan busana secara sangat spesifik dari atas ke bawah berdasarkan gambar konsep: jenis pakaian (jas, kemeja, blazer, gaun, seragam, jaket, kebaya, batik, dll.), potongan kerah/lengan, jenis & tekstur bahan kain (katun, wol, denim, satin, rajut, kulit), warna persis, motif/corak/tulisan pada kain, lapisan pakaian (outer/inner), serta detail aksesori (kacamata, topi, dasi, anting, kalung, jam tangan, bros, sepatu bila terlihat).

Latar Belakang:
Deskripsikan latar belakang secara mendetail per zona (belakang subjek, sisi kiri, sisi kanan, latar depan jika ada): jenis backdrop/lokasi (studio polos bertekstur, ruang kelas, jalanan neon malam, taman, kafe, kolase kertas, dll.), warna dan gradasi, benda/furnitur/ornamen spesifik beserta posisinya, kedalaman blur (bokeh), serta nuansa kebersihan atau tekstur permukaan.

Pencahayaan:
Jelaskan setup pencahayaan secara teknis dan spesifik: arah sumber cahaya utama/key light (misalnya softbox dari kiri atas 45 derajat), cahaya pengisi/fill light, rim light atau backlight beserta warnanya (putih netral, hangat keemasan, magenta/cyan neon, dll.), karakter bayangan (lembut/keras), sorotan specular pada kulit dan pakaian, serta tone/color grading keseluruhan (warm, cool, moody, vibrant, filmic).

Pose:
Rincikan posisi tubuh dan gestur secara presisi: kemiringan kepala, arah tatapan mata (langsung ke kamera atau menoleh ke sudut tertentu), posisi bahu dan torso, posisi kedua tangan/jari (sedang menyentuh properti, di saku, menyilang, menopang dagu, atau santai), serta ekspresi wajah (senyum tipis, percaya diri, candid, editorial serius) yang tetap mengikuti ekspresi alami subjek kamera.

Komposisi:
Jelaskan framing dan spesifikasi kamera virtual: jenis bidikan (close-up, medium close-up, half-body/waist-up, atau three-quarter), sudut kamera (eye-level, slightly low-angle, high-angle), penempatan subjek terhadap frame (center, rule of thirds), perkiraan panjang fokus lensa dan bukaan (misal 85mm f/1.8 untuk bokeh halus atau 35mm untuk ruang luas), ketajaman fokus pada mata, serta rasio ruang kosong di atas/samping kepala.

Prompt Negatif:
Tuliskan daftar hal yang wajib dihindari secara spesifik dalam bentuk kalimat koma yang rapi: perubahan struktur wajah, wajah terlihat seperti orang lain atau model referensi, kulit plastik/terlalu halus tidak natural, anatomi tangan atau jari berlebih/cacat, pakaian meleset dari deskripsi konsep, latar belakang berantakan atau artefak teks acak yang rusak, pencahayaan datar, distorsi lensa, blur tidak wajar, watermark, atau kualitas gambar rendah.

Catatan tambahan jika Admin sudah menulis catatan/prompt awal: pertahankan seluruh maksud utama dari catatan Admin tersebut, lalu lengkapi dan susun ulang ke dalam 10 bagian di atas secara konsisten.`;

    const ai = new GoogleGenAI({ apiKey });
    let lastError: unknown = null;

    for (const modelName of GEMINI_VISION_MODELS) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: [
            {
              role: "user",
              parts: [...imageParts, { text: instructionText }],
            },
          ],
        });

        const rawText = response.text?.trim() ?? "";
        if (!rawText) {
          continue;
        }

        const finalPrompt = cleanGeneratedPrompt(rawText);
        if (!finalPrompt) {
          continue;
        }

        return NextResponse.json<OptimizeConceptPromptResponse>({
          ok: true,
          prompt: finalPrompt,
          modelUsed: modelName,
          analyzedImagesCount: imageParts.length,
        });
      } catch (err) {
        lastError = err;
        const status = getApiErrorStatus(err);
        console.warn(
          `Gemini optimize-prompt failed on model ${modelName} (status=${status ?? "unknown"}):`,
          err
        );
        // Stop retrying if rate-limited or quota exhausted across the key
        if (status === 429) {
          return NextResponse.json<OptimizeConceptPromptResponse>(
            {
              ok: false,
              error:
                "Kuota gratis Gemini API sedang mencapai batas sementara. Coba lagi beberapa saat lagi.",
            },
            { status: 429 }
          );
        }
      }
    }

    const lastStatus = getApiErrorStatus(lastError);
    if (lastStatus === 503) {
      return NextResponse.json<OptimizeConceptPromptResponse>(
        {
          ok: false,
          error:
            "Server Gemini AI sedang padat saat ini. Silakan coba lagi sebentar lagi.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json<OptimizeConceptPromptResponse>(
      {
        ok: false,
        error:
          "Gagal menganalisis gambar konsep dengan Gemini AI. Pastikan gambar valid dan coba lagi.",
      },
      { status: 500 }
    );
  } catch (error) {
    console.error("POST /api/concepts/optimize-prompt error:", error);
    return NextResponse.json<OptimizeConceptPromptResponse>(
      {
        ok: false,
        error: "Terjadi kesalahan server saat mengoptimalkan prompt konsep.",
      },
      { status: 500 }
    );
  }
}
