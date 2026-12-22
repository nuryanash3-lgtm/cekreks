import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";

const execFileAsync = promisify(execFile);

export interface DetectedSystemPrinter {
  name: string;
  driverName: string;
  portName: string;
  isDefault: boolean;
  workOffline: boolean;
  statusCode: number;
  statusLabel: string;
  isVirtual: boolean;
  paperSizes: string[];
}

export interface PrintersListApiResponse {
  ok: boolean;
  supported: boolean;
  platform: string;
  printers: DetectedSystemPrinter[];
  reason?: string;
  error?: string;
}

function mapWin32PrinterStatus(statusCode: number, workOffline: boolean): string {
  if (workOffline) return "Offline";
  switch (statusCode) {
    case 3:
      return "Ready";
    case 4:
      return "Printing";
    case 5:
      return "Warmup";
    case 6:
      return "Stopped";
    case 7:
      return "Offline";
    default:
      return "Ready";
  }
}

function isVirtualPrinterName(name: string, portName: string): boolean {
  return (
    /print to pdf|xps document writer|onenote|fax|nitro pdf|foxit.*pdf/i.test(
      name
    ) || /^(nul:|portprompt:|shrfax:)/i.test(portName)
  );
}

const LIST_PRINTERS_PS = `
Add-Type -AssemblyName System.Drawing
$printers = @(Get-CimInstance Win32_Printer | ForEach-Object {
  $pName = [string]$_.Name
  $papers = @()
  try {
    $ps = New-Object System.Drawing.Printing.PrinterSettings
    $ps.PrinterName = $pName
    if ($ps.IsValid) {
      $papers = @($ps.PaperSizes | ForEach-Object { $_.PaperName } | Where-Object { $_ } | Select-Object -First 20)
    }
  } catch {}
  [PSCustomObject]@{
    name = $pName
    driverName = [string]$_.DriverName
    portName = [string]$_.PortName
    isDefault = [bool]$_.Default
    workOffline = [bool]$_.WorkOffline
    statusCode = [int]$_.PrinterStatus
    paperSizes = $papers
  }
})
ConvertTo-Json -InputObject $printers -Depth 4 -Compress
`.trim();

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json<PrintersListApiResponse>(
      {
        ok: false,
        supported: false,
        platform: process.platform,
        printers: [],
        error: "Unauthorized",
      },
      { status: 401 }
    );
  }

  try {

    if (process.platform !== "win32") {
      return NextResponse.json<PrintersListApiResponse>({
        ok: true,
        supported: false,
        platform: process.platform,
        printers: [],
        reason:
          "Deteksi printer Windows langsung hanya tersedia saat server berjalan di PC Windows. Gunakan Browser Print untuk mencetak.",
      });
    }

    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", LIST_PRINTERS_PS],
      { timeout: 10000, maxBuffer: 2 * 1024 * 1024 }
    );

    const trimmed = stdout.trim();
    const rawList = trimmed ? (JSON.parse(trimmed) as unknown) : [];
    const items = Array.isArray(rawList) ? rawList : rawList ? [rawList] : [];

    const printers: DetectedSystemPrinter[] = items
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === "object" && typeof (item as Record<string, unknown>).name === "string"
      )
      .map((item) => {
        const name = String(item.name).trim();
        const driverName = String(item.driverName ?? "").trim();
        const portName = String(item.portName ?? "").trim();
        const isDefault = Boolean(item.isDefault);
        const workOffline = Boolean(item.workOffline);
        const statusCode = Number(item.statusCode) || 3;
        const paperSizes = Array.isArray(item.paperSizes)
          ? item.paperSizes
              .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
              .map((p) => p.trim())
          : [];

        return {
          name,
          driverName,
          portName,
          isDefault,
          workOffline,
          statusCode,
          statusLabel: mapWin32PrinterStatus(statusCode, workOffline),
          isVirtual: isVirtualPrinterName(name, portName),
          paperSizes,
        };
      });

    return NextResponse.json<PrintersListApiResponse>({
      ok: true,
      supported: true,
      platform: process.platform,
      printers,
    });
  } catch (error) {
    console.error("GET /api/printers error:", error);
    return NextResponse.json<PrintersListApiResponse>(
      {
        ok: false,
        supported: process.platform === "win32",
        platform: process.platform,
        printers: [],
        error: "Gagal membaca daftar printer dari sistem.",
      },
      { status: 500 }
    );
  }
}
