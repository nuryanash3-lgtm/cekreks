import type { MasterConcept } from "@/db/schema";
import type { MasterConceptRecord } from "@/lib/event-settings-types";

/**
 * Validates whether a URL or base64 data URI is allowed as a concept thumbnail or reference image.
 */
export function isAllowedMasterConceptImageUrl(value: string): boolean {
  if (!value) return false;
  if (value.startsWith("/uploads/") && !value.includes("..")) {
    return true;
  }
  if (
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(value) &&
    value.length <= 3_000_000
  ) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Normalizes and validates up to 4 optional reference image URLs.
 */
export function sanitizeReferenceImages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || !isAllowedMasterConceptImageUrl(trimmed)) continue;
    result.push(trimmed);
    if (result.length >= 4) break;
  }
  return result;
}

/**
 * Serializes a master_concepts DB row into the API response shape.
 */
export function serializeMasterConcept(row: MasterConcept): MasterConceptRecord {
  const refs = Array.isArray(row.referenceImagesJson)
    ? row.referenceImagesJson.filter((item): item is string => typeof item === "string")
    : [];

  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    tag: row.tag,
    thumbnailUrl: row.thumbnailUrl,
    referenceImages: refs,
    prompt: row.prompt,
    modelOverride: row.modelOverride,
    isActive: row.isActive,
    isPremium: Boolean(row.isPremium),
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
