import { listFilesSync, platformDataPath, readJsonSync, userStatePath } from "@/lib/data/platform-storage";
import { resolve } from "node:path";

export type StateProfile = {
  stateCode: string;
  displayName?: string;
  tagline?: string;
  bio?: string;
  coverImageUrl?: string;
  badgeImageUrl?: string;
  featureVideoUrl?: string;
  primarySport?: string;
  accentColor?: string;
  updatedAt?: string;
};

export function getStateProfiles() {
  const stored = readJsonSync<{ items?: StateProfile[] }>(userStatePath("state-profiles.json"), { items: [] }).items ?? [];
  const latest = new Map<string, StateProfile>();
  for (const profile of stored) {
    if (!profile.stateCode) continue;
    const stateCode = profile.stateCode.toUpperCase();
    if (latest.has(stateCode)) continue;
    latest.set(stateCode, { ...profile, stateCode });
  }
  const published = resolve(process.cwd(), "public", "state-profiles");
  const local = platformDataPath("user-state", "state-profiles");
  for (const directory of [published, local]) {
    for (const file of listFilesSync(directory)) {
      if (!/^[A-Z]{2}\.json$/.test(file)) continue;
      const profile = readJsonSync<StateProfile | null>(resolve(directory, file), null);
      if (profile?.stateCode === file.slice(0, 2)) latest.set(profile.stateCode, profile);
    }
  }
  return latest;
}

export function getStateProfile(stateCode: string) {
  return getStateProfiles().get(stateCode.toUpperCase());
}
