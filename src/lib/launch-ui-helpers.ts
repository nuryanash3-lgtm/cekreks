import type {
  ButtonShapeType,
  ButtonSizeType,
  ButtonWidthType,
  EventIdentityConfig,
} from "./event-settings-types";

export function hexToRgba(hex: string, opacityPercent: number): string {
  let cleanHex = hex.replace("#", "").trim();
  if (cleanHex.length === 3) {
    cleanHex = cleanHex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9A-Fa-f]{6}$/.test(cleanHex)) {
    return `rgba(147, 51, 234, ${opacityPercent / 100})`;
  }
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacityPercent / 100})`;
}

export function getLaunchFontFamily(fontKey: string): string {
  switch (fontKey) {
    case "font-display":
      return "var(--font-orbitron), sans-serif";
    case "font-mono":
      return "var(--font-jetbrains), monospace";
    case "font-serif":
      return "var(--font-cinzel), serif";
    case "font-editorial":
      return "var(--font-playfair), serif";
    case "font-sans":
    default:
      return "var(--font-inter), sans-serif";
  }
}

export function getLaunchButtonRadius(shape: ButtonShapeType): string {
  switch (shape) {
    case "rounded":
      return "10px";
    case "pill":
      return "9999px";
    case "square":
      return "0px";
    case "sharp":
    default:
      return "4px";
  }
}

export function getLaunchButtonSizeClasses(
  size: ButtonSizeType,
  variant: "preview" | "full"
): string {
  if (variant === "preview") {
    switch (size) {
      case "sm":
        return "py-1 px-2.5 text-[8px]";
      case "lg":
        return "py-2 px-4 text-[10px]";
      case "md":
      default:
        return "py-1.5 px-3 text-[9px]";
    }
  }

  switch (size) {
    case "sm":
      return "py-2.5 px-5 text-xs";
    case "lg":
      return "py-4 px-8 text-base";
    case "md":
    default:
      return "py-3.5 px-6 text-sm";
  }
}

export function getLaunchButtonWidthClasses(
  width: ButtonWidthType,
  variant: "preview" | "full"
): string {
  if (variant === "preview") {
    switch (width) {
      case "auto":
        return "w-auto";
      case "wide":
        return "min-w-[116px]";
      case "full":
        return "w-full";
      case "medium":
      default:
        return "min-w-[84px]";
    }
  }

  switch (width) {
    case "auto":
      return "w-auto";
    case "wide":
      return "w-full sm:w-auto sm:min-w-[240px]";
    case "full":
      return "w-full";
    case "medium":
    default:
      return "w-full sm:w-auto sm:min-w-[180px]";
  }
}

export function getJustifyAlignClass(align: EventIdentityConfig["logoAlign"]): string {
  switch (align) {
    case "left":
      return "justify-start";
    case "right":
      return "justify-end";
    case "center":
    default:
      return "justify-center";
  }
}
