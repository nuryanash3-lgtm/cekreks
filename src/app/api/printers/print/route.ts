import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";

const execFileAsync = promisify(execFile);

const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface PrintJobApiResponse {
  ok: boolean;
  printerName?: string;
  copies?: number;
  fallbackToBrowser?: boolean;
  reason?: string;
  error?: string;
}

const PRINT_IMAGE_PS = `
Add-Type -AssemblyName System.Drawing

$printerName = $env:CEKREKS_PRINTER_NAME
$imagePath = $env:CEKREKS_IMAGE_PATH
$paperHint = $env:CEKREKS_PAPER_HINT
$orientation = $env:CEKREKS_ORIENTATION
$copies = [int]$env:CEKREKS_COPIES
$jobTitle = $env:CEKREKS_JOB_TITLE

if (-not (Test-Path -LiteralPath $imagePath)) {
  throw "File gambar tidak ditemukan."
}

$img = [System.Drawing.Image]::FromFile($imagePath)
try {
  $doc = New-Object System.Drawing.Printing.PrintDocument
  $doc.DocumentName = if ($jobTitle) { $jobTitle } else { "Cekreks Photo Print" }
  $doc.PrintController = New-Object System.Drawing.Printing.StandardPrintController

  if ($printerName) {
    $doc.PrinterSettings.PrinterName = $printerName
  }

  if (-not $doc.PrinterSettings.IsValid) {
    throw "PRINTER_NOT_FOUND:$($doc.PrinterSettings.PrinterName)"
  }

  if ($copies -lt 1) { $copies = 1 }
  if ($copies -gt 20) { $copies = 20 }
  $doc.PrinterSettings.Copies = [int16]$copies

  $isLandscape = $false
  if ($orientation -eq "LANDSCAPE") {
    $isLandscape = $true
  } elseif ($orientation -eq "PORTRAIT") {
    $isLandscape = $false
  } else {
    $isLandscape = ($img.Width -gt $img.Height)
  }
  $doc.DefaultPageSettings.Landscape = $isLandscape
  $doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)

  if ($paperHint) {
    $tokens = @()
    if ($paperHint -match "4x6|10x15") { $tokens = @("4x6", "4 x 6", "10x15", "100x150", "KG", "Hagaki") }
    elseif ($paperHint -match "5x7|13x18") { $tokens = @("5x7", "5 x 7", "13x18", "2L") }
    elseif ($paperHint -match "6x8|15x20") { $tokens = @("6x8", "6 x 8", "15x20") }
    elseif ($paperHint -match "A4") { $tokens = @("A4") }
    elseif ($paperHint -match "A5") { $tokens = @("A5") }
    else { $tokens = @($paperHint) }

    foreach ($ps in $doc.PrinterSettings.PaperSizes) {
      $matched = $false
      foreach ($tk in $tokens) {
        if ($ps.PaperName -like "*$tk*") {
          $doc.DefaultPageSettings.PaperSize = $ps
          $matched = $true
          break
        }
      }
      if ($matched) { break }
    }
  }

  $doc.add_PrintPage({
    param($sender, $e)
    $bounds = $e.PageBounds
    if ($bounds.Width -le 0 -or $bounds.Height -le 0) {
      $bounds = $e.MarginBounds
    }

    $e.Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $e.Graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $e.Graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

    $imgAspect = [double]$img.Width / [Math]::Max(1.0, [double]$img.Height)
    $pageAspect = [double]$bounds.Width / [Math]::Max(1.0, [double]$bounds.Height)

    if ($imgAspect -gt $pageAspect) {
      $drawW = [float]$bounds.Width
      $drawH = [float]($bounds.Width / $imgAspect)
      $drawX = [float]$bounds.X
      $drawY = [float]($bounds.Y + ($bounds.Height - $drawH) / 2.0)
    } else {
      $drawH = [float]$bounds.Height
      $drawW = [float]($bounds.Height * $imgAspect)
      $drawX = [float]($bounds.X + ($bounds.Width - $drawW) / 2.0)
      $drawY = [float]$bounds.Y
    }

    $e.Graphics.DrawImage($img, $drawX, $drawY, $drawW, $drawH)
    $e.HasMorePages = $false
  })

  $doc.Print()
  Write-Output $doc.PrinterSettings.PrinterName
} finally {
  $img.Dispose()
}
`.trim();

function parseDataUrlImage(dataUrl: string): { ext: string; buffer: Buffer } | null {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  const subtype = match[1].toLowerCase();
  const ext = subtype === "jpeg" || subtype === "jpg" ? "jpg" : subtype;
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    return null;
  }
  return { ext, buffer };
}

export async function POST(req: Request) {
  let tempFilePath: string | null = null;
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json<PrintJobApiResponse>(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (process.platform !== "win32") {
      return NextResponse.json<PrintJobApiResponse>({
        ok: false,
        fallbackToBrowser: true,
        reason: "Direct OS print hanya tersedia di Windows host.",
      });
    }

    const body = (await req.json().catch(() => null)) as {
      printerName?: unknown;
      imageDataUrl?: unknown;
      paperSize?: unknown;
      orientation?: unknown;
      copies?: unknown;
      jobTitle?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json<PrintJobApiResponse>(
        { ok: false, error: "Payload cetak tidak valid." },
        { status: 400 }
      );
    }

    const rawImage =
      typeof body.imageDataUrl === "string" ? body.imageDataUrl : "";
    const parsedImage = parseDataUrlImage(rawImage);
    if (!parsedImage) {
      return NextResponse.json<PrintJobApiResponse>(
        { ok: false, error: "Format gambar cetak tidak valid atau terlalu besar." },
        { status: 400 }
      );
    }

    const printerName =
      typeof body.printerName === "string" ? body.printerName.trim().slice(0, 140) : "";

    if (/print to pdf|xps document writer|onenote|fax/i.test(printerName)) {
      return NextResponse.json<PrintJobApiResponse>({
        ok: false,
        printerName,
        fallbackToBrowser: true,
        reason: `Printer virtual "${printerName}" membutuhkan dialog Save As browser.`,
      });
    }

    const orientation =
      body.orientation === "PORTRAIT" ||
      body.orientation === "LANDSCAPE" ||
      body.orientation === "AUTO"
        ? body.orientation
        : "AUTO";
    const paperSize =
      typeof body.paperSize === "string" ? body.paperSize.trim().slice(0, 60) : "";
    const rawCopies = Number(body.copies);
    const copies = Number.isFinite(rawCopies)
      ? Math.min(20, Math.max(1, Math.round(rawCopies)))
      : 1;
    const jobTitle =
      typeof body.jobTitle === "string" && body.jobTitle.trim()
        ? body.jobTitle.trim().slice(0, 100)
        : "Cekreks Photo Print";

    const uniqueName = `cekreks-print-${Date.now()}-${crypto.randomUUID()}.${parsedImage.ext}`;
    tempFilePath = path.join(os.tmpdir(), uniqueName);
    await fs.writeFile(tempFilePath, parsedImage.buffer);

    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", PRINT_IMAGE_PS],
      {
        timeout: 25000,
        env: {
          ...process.env,
          CEKREKS_PRINTER_NAME: printerName,
          CEKREKS_IMAGE_PATH: tempFilePath,
          CEKREKS_PAPER_HINT: paperSize,
          CEKREKS_ORIENTATION: orientation,
          CEKREKS_COPIES: String(copies),
          CEKREKS_JOB_TITLE: jobTitle,
        },
      }
    );

    const resolvedPrinter = stdout.trim() || printerName || "Default Printer";

    return NextResponse.json<PrintJobApiResponse>({
      ok: true,
      printerName: resolvedPrinter,
      copies,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes("PRINTER_NOT_FOUND")) {
      return NextResponse.json<PrintJobApiResponse>({
        ok: false,
        fallbackToBrowser: true,
        reason:
          "Printer yang dipilih tidak ditemukan di Windows host. Mengalihkan ke Browser Print.",
      });
    }
    console.error("POST /api/printers/print error:", error);
    return NextResponse.json<PrintJobApiResponse>(
      {
        ok: false,
        fallbackToBrowser: true,
        error: "Gagal mencetak langsung via Windows spooler.",
      },
      { status: 500 }
    );
  } finally {
    if (tempFilePath) {
      await fs.unlink(tempFilePath).catch(() => {});
    }
  }
}
