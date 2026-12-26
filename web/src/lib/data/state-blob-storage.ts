import "server-only";
import { getStore } from "@netlify/blobs";
import { usStateNameByCode } from "@/lib/us-states";
import { getStateProfile, type StateProfile } from "./state-profiles";

export const stateBlobMode = process.env.MYD1_STATE_STORAGE_MODE === "blobs";
export const stateCloudPhotoLimit = 1536 * 1024;
export const stateBlobAsset = /^state-([a-z]{2})-(?:coverImage|badgeImage)-[a-f0-9-]{36}\.(?:jpg|png|webp|gif)$/;

export function stateProfileStore() {
  return getStore({ name: "myd1-public-state-profiles", consistency: "strong" });
}

export function stateAssetPath(name: string) {
  return "/api/uploads/" + name;
}

export async function loadStateProfile(stateCode: string): Promise<StateProfile | undefined> {
  const code = stateCode.toUpperCase();
  if (!Object.hasOwn(usStateNameByCode, code)) return undefined;
  if (stateBlobMode) {
    try {
      const profile = await Promise.race([
        stateProfileStore().get(`profiles/${code}`, { type: "json" }) as Promise<StateProfile | null>,
        new Promise<null>((resolveRace) => setTimeout(() => resolveRace(null), 2500)),
      ]);
      if (profile?.stateCode === code) return profile;
    } catch {
      console.warn("State profile storage could not be read. Serving the published snapshot.");
    }
  }
  return getStateProfile(code);
}
