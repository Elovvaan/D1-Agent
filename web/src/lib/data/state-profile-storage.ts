import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { usStateNameByCode } from "@/lib/us-states";
import { operatorUploadsPath, platformDataPath } from "./platform-storage";
import type { StateProfile } from "./state-profiles";
import { stateAssetPath, stateBlobMode, stateCloudPhotoLimit, stateProfileStore } from "./state-blob-storage";

const types = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov",
} as const;
const localAsset = /^\/api\/uploads\/[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
const publishedAsset = /^\/state-profiles\/assets\/[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

function field(form: FormData, key: string, max = 500) {
  const input = form.get(key);
  return typeof input === "string" ? input.trim().slice(0, max) : "";
}

export function stateProfilePath(code: string) {
  return platformDataPath("user-state", "state-profiles", code + ".json");
}

export async function writeStateProfile(form: FormData): Promise<StateProfile> {
  const stateCode = field(form, "stateCode", 16).toUpperCase();
  if (!Object.hasOwn(usStateNameByCode, stateCode)) throw new Error("Choose a valid state.");
  if (process.env.MYD1_STATE_STORAGE_MODE === "readonly") throw new Error("Save State is disabled in deployment previews.");
  const store = stateBlobMode ? stateProfileStore() : undefined;
  const created: string[] = [];
  const record: StateProfile = {
    stateCode,
    displayName: field(form, "displayName"),
    tagline: field(form, "tagline"),
    bio: field(form, "bio", 20_000),
    primarySport: field(form, "primarySport"),
    accentColor: /^#[a-f0-9]{6}$/i.test(field(form, "accentColor")) ? field(form, "accentColor") : undefined,
    updatedAt: new Date().toISOString(),
  };

  async function asset(slot: "coverImage" | "badgeImage" | "featureVideo") {
    const selected = form.get(slot + "File");
    if (!(selected instanceof File) || selected.size === 0) {
      const current = field(form, slot + "Url", 2000);
      if (!current || localAsset.test(current) || publishedAsset.test(current)) return current;
      const url = new URL(current);
      if (url.protocol !== "https:" || url.username || url.password) throw new Error("Use an HTTPS media URL.");
      return url.href;
    }
    const ext = Object.hasOwn(types, selected.type) ? types[selected.type as keyof typeof types] : undefined;
    const expected = slot === "featureVideo" ? "video/" : "image/";
    if (store && (slot === "featureVideo" || selected.size > stateCloudPhotoLimit)) {
      throw new Error("For online saves, use images up to 1.5 MB and an existing link for video.");
    }
    if (!ext || !selected.type.startsWith(expected) || selected.size > 25 * 1024 * 1024) {
      throw new Error("Choose a supported photo or video under 25 MB.");
    }
    const fileName = `state-${stateCode.toLowerCase()}-${slot}-${randomUUID()}.${ext}`;
    if (store) {
      await store.set(`assets/${fileName}`, await selected.arrayBuffer(), { onlyIfNew: true });
      return stateAssetPath(fileName);
    }
    const destination = operatorUploadsPath(fileName);
    await mkdir(operatorUploadsPath(), { recursive: true });
    created.push(destination);
    await writeFile(destination, Buffer.from(await selected.arrayBuffer()), { flag: "wx" });
    return stateAssetPath(fileName);
  }

  const temporary = stateProfilePath(stateCode) + "." + randomUUID() + ".new";
  try {
    record.coverImageUrl = await asset("coverImage");
    record.badgeImageUrl = await asset("badgeImage");
    record.featureVideoUrl = await asset("featureVideo");
    if (store) {
      await store.setJSON(`profiles/${stateCode}`, record);
      return record;
    }
    await mkdir(platformDataPath("user-state", "state-profiles"), { recursive: true });
    await writeFile(temporary, JSON.stringify(record, null, 2) + "\n", { flag: "wx" });
    await rename(temporary, stateProfilePath(stateCode));
  } catch (error) {
    await Promise.allSettled([temporary, ...created].map(file => rm(file, { force: true })));
    throw error;
  }
  return record;
}
