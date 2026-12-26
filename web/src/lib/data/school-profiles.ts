import { cache } from "react";
import { readJsonSync, userStatePath } from "@/lib/data/platform-storage";
import { resolve } from "node:path";

export type SchoolProfile = {
  schoolId: string;
  logoImageUrl?: string;
  coverImageUrl?: string;
  updatedAt?: string;
};

export const getSchoolProfiles = cache(() => {
  const stored = readJsonSync<{ items?: SchoolProfile[] }>(userStatePath("school-profiles.json"), { items: [] }).items ?? [];
  const latest = new Map<string, SchoolProfile>();
  for (const profile of stored) {
    if (!profile.schoolId) continue;
    if (latest.has(profile.schoolId)) continue;
    latest.set(profile.schoolId, profile);
  }
  const published = readJsonSync<{ items?: SchoolProfile[] }>(resolve(process.cwd(), "public", "school-profiles.json"), { items: [] }).items ?? [];
  for (const profile of published) {
    if (!profile.schoolId) continue;
    latest.set(profile.schoolId, profile);
  }
  return latest;
});

export function getSchoolProfile(schoolId: string) {
  return getSchoolProfiles().get(schoolId);
}
