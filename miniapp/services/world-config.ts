import { api } from "./api.js";

interface WorldDetail {
  id: string;
  config: any;
  [key: string]: any;
}

/**
 * Fetches the latest world config, applies a mutation to a fresh copy, and
 * saves it back via a full config PUT. Returns the mutated config.
 *
 * @deprecated Use patchWorldConfig instead — pages should only submit the
 * config keys they own, so concurrent edits to different sections don't
 * overwrite each other. Kept for world-editor (metadata page, full save).
 */
export async function updateWorldConfig(worldId: string, mutate: (config: any) => void): Promise<any> {
  const world = await api<WorldDetail>(`/api/v1/worlds/${worldId}`);
  const config = JSON.parse(JSON.stringify(world.config || {}));
  mutate(config);
  await api(`/api/v1/worlds/${worldId}`, { method: "PUT", data: { config } });
  return config;
}

/**
 * Partially updates a world's config — submits only the given top-level keys,
 * which the server shallow-merges into the stored config. No GET round-trip.
 */
export async function patchWorldConfig(worldId: string, partial: Record<string, unknown>): Promise<any> {
  return api(`/api/v1/worlds/${worldId}/config`, { method: "PATCH", data: { config: partial } });
}

export function toArray(text: string): string[] {
  return text
    .split(/[,，]/)
    .map((s: string) => s.trim())
    .filter(Boolean);
}

export function toLines(text: string): string[] {
  return text
    .split("\n")
    .map((s: string) => s.trim())
    .filter(Boolean);
}

export function joinArray(arr: string[] | undefined): string {
  return Array.isArray(arr) ? arr.join(", ") : "";
}

export function parseJson(text: string, fallback: any, errorCb?: (msg: string) => void): any {
  if (!text || !text.trim()) return fallback;
  try {
    return JSON.parse(text);
  } catch (err: any) {
    if (errorCb) errorCb("JSON 格式错误，请检查");
    return null;
  }
}

export function toJson(text: string | undefined): string {
  if (!text) return "";
  return JSON.stringify(text, null, 2);
}
