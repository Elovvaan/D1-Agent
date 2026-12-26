import "server-only";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getMediaReviewQueue } from "@/lib/services/media-agent-service";
import { getDirectoryGraph } from "./directory-graph";
import { productionReady, readCampaign, type AthleteCampaign } from "./athlete-campaigns";
import { platformDataPath, readJsonSync, userStatePath } from "./platform-storage";

export const coverageKinds = ["Game recap", "Athlete feature", "Highlight reel"] as const;
export const followupStatuses = ["To contact", "Contacted", "Follow-up due", "Closed"] as const;
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const root = () => platformDataPath("user-state", "growth");
type Identity = { athleteId: string; athlete: string; schoolId: string; school: string; sport: string };
type Coverage = Identity & {
  id: string; kind: typeof coverageKinds[number]; title: string; summary: string; season: string; game: string; gameId?: string;
  reviewId: string; sourceUrl: string; age: "adult" | "minor"; rights: string;
  guardian?: { name: string; date: string }; reviewedAt: string;
  campaignId?: string; sponsor?: string; publishedAt: string; withdrawnAt?: string;
};
export type PublicCoverage = Pick<Coverage, "id" | "kind" | "title" | "summary" | "season" | "game" | "gameId" | "sourceUrl" | "sponsor" | "publishedAt"> & Identity;
export type Followup = Identity & {
  id: string; organization: string; status: typeof followupStatuses[number]; next: string; due: string; updatedAt: string;
  history: Array<{ status: typeof followupStatuses[number]; next: string; due: string; at: string }>;
};

export class GrowthInputError extends Error {}

function readFolder<T>(folder: string): T[] {
  const dir = join(root(), folder);
  let files: string[];
  try { files = readdirSync(dir); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  return files.filter(file => idPattern.test(file.slice(0, -5)) && file.endsWith(".json"))
    .map(file => JSON.parse(readFileSync(join(dir, file), "utf8")) as T);
}

function save<T extends { id: string }>(folder: string, record: T, expected?: string) {
  const dir = join(root(), folder);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const target = join(dir, record.id + ".json");
  const lock = target + ".lock";
  const scratch = target + "." + randomUUID() + ".new";
  try { mkdirSync(lock); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new GrowthInputError("Another edit is in progress. Refresh and try again.");
    throw error;
  }
  try {
    if (expected !== undefined) {
      const current = JSON.parse(readFileSync(target, "utf8")) as { updatedAt?: string; withdrawnAt?: string };
      if ((current.updatedAt ?? current.withdrawnAt ?? "") !== expected) {
        throw new GrowthInputError("This record changed. Refresh and try again.");
      }
    }
    writeFileSync(scratch, JSON.stringify(record, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    renameSync(scratch, target);
  } finally {
    try { unlinkSync(scratch); } catch {}
    rmdirSync(lock);
  }
}

export function growthField(form: FormData, name: string, max: number, required = false) {
  const raw = form.get(name);
  const value = typeof raw === "string" ? raw.trim() : "";
  if ((required && !value) || value.length > max) throw new GrowthInputError(`Enter ${name} (up to ${max} characters).`);
  return value;
}

function date(form: FormData, name: string, required = false) {
  const value = growthField(form, name, 10, required);
  if (!value) return "";
  const parsed = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new GrowthInputError(`Enter a valid ${name}.`);
  }
  return value;
}

export function getRosterIdentities(): Identity[] {
  const { nodes, edges } = getDirectoryGraph();
  const teams = new Map(edges.filter(edge => edge.relation === "plays_for").map(edge => [edge.fromId, edge.toId]));
  const schools = new Map(edges.filter(edge => edge.relation === "belongs_to_school").map(edge => [edge.fromId, edge.toId]));
  const schoolNodes = new Map(nodes.filter(node => node.type === "school").map(node => [node.id, node.name]));
  return nodes.filter(node => node.type === "player").flatMap(node => {
    const schoolId = schools.get(teams.get(node.id) ?? "");
    const school = schoolId && schoolNodes.get(schoolId);
    const sport = node.fields.find(field => field.name === "sport")?.value;
    return schoolId && school && sport ? [{ athleteId: node.id, athlete: node.name, schoolId, school, sport }] : [];
  }).sort((a, b) => a.athlete.localeCompare(b.athlete));
}

function rosterIdentity(id: string) {
  const identity = getRosterIdentities().find(person => person.athleteId === id);
  if (!identity) throw new GrowthInputError("Choose a roster athlete linked to an existing school and sport.");
  return identity;
}

export function publicSourceUrl(value: string) {
  try {
    const url = new URL(value);
    const hasCredentials = [...url.searchParams.keys()].some(key =>
      /^(?:x-amz-|x-goog-)|^(?:access_token|token|signature|sig|key-pair-id|policy|auth|api_key|apikey|credential)$/i.test(key));
    if (url.protocol === "https:" && !url.username && !url.password && !hasCredentials) return url.href;
  } catch {}
  return "";
}

export function approvedCoverageMedia() {
  const latest = new Map<string, ReturnType<typeof getMediaReviewQueue>[number]>();
  for (const review of getMediaReviewQueue()) if (!latest.has(review.id)) latest.set(review.id, review);
  return [...latest.values()].filter(review => review.status === "approved" && !!review.reviewedAt && !!publicSourceUrl(review.sourceUrl));
}

export function getCoverageRecords() {
  return readFolder<Coverage>("coverage").sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function getCoverageGames() {
  type Game = { id: string; title: string; sport: string; gameDate?: string; publishTo?: string[] };
  return (readJsonSync<{ items?: Game[] }>(userStatePath("games.json"), {}).items ?? [])
    .filter(game => game.id && game.title && game.sport && game.publishTo?.includes("games"));
}

export function getPublicCoverage(): PublicCoverage[] {
  try {
    const approved = new Map(approvedCoverageMedia().map(media => [media.id, media]));
    const campaigns = new Map<string, AthleteCampaign | null>();
    return getCoverageRecords().flatMap(item => {
      const media = approved.get(item.reviewId);
      if (!media || media.reviewedAt !== item.reviewedAt || item.withdrawnAt || !item.rights || (item.age === "minor" && !item.guardian) ||
          media.athleteId !== item.athleteId || publicSourceUrl(media.sourceUrl) !== item.sourceUrl) return [];
      if (item.campaignId) {
        if (!campaigns.has(item.campaignId)) campaigns.set(item.campaignId, readCampaign(item.campaignId));
        const athlete = campaigns.get(item.campaignId)?.athletes.find(person => person.id === item.athleteId);
        if (!athlete || athlete.age !== item.age || !productionReady(athlete)) return [];
      }
      const { id, kind, title, summary, season, game, gameId, sourceUrl, sponsor, publishedAt, athleteId, athlete, schoolId, school, sport } = item;
      return [{ id, kind, title, summary, season, game, gameId, sourceUrl, sponsor, publishedAt, athleteId, athlete, schoolId, school, sport }];
    });
  } catch {
    // A storage or review error must never make unreviewed records visible.
    return [];
  }
}

export function publishCoverage(form: FormData, sponsor?: { id: string; name: string }) {
  const reviewId = growthField(form, "media review", 120, true);
  const media = approvedCoverageMedia().find(review => review.id === reviewId);
  if (!media) throw new GrowthInputError("Choose an approved HTTPS media item from the review queue.");
  const identity = rosterIdentity(media.athleteId);
  const kind = coverageKinds.find(value => value === form.get("kind"));
  if (!kind) throw new GrowthInputError("Choose a coverage format.");
  const age = form.get("age");
  if (age !== "adult" && age !== "minor") throw new GrowthInputError("Verify the athlete’s age status before publishing.");
  const gameId = growthField(form, "game ID", 180);
  const gameRecord = gameId ? getCoverageGames().find(game => game.id === gameId) : undefined;
  if (gameId && (!gameRecord || gameRecord.sport.toLowerCase() !== identity.sport.toLowerCase())) {
    throw new GrowthInputError("Choose a published game with the athlete’s roster sport.");
  }
  const game = gameRecord?.title || growthField(form, "game", 160, kind === "Game recap");
  const rights = growthField(form, "rights record", 800, true);
  if (form.get("confirm") !== "on") throw new GrowthInputError("Confirm publication rights and public copy before publishing.");
  const now = new Date().toISOString();
  const guardian = age === "minor" ? {
    name: growthField(form, "guardian approver", 120, true),
    date: date(form, "guardian approval date", true),
  } : undefined;
  if (guardian && guardian.date > now.slice(0, 10)) throw new GrowthInputError("Guardian approval must already have been received.");
  const record: Coverage = { ...identity, id: randomUUID(), kind, age, rights, guardian, game, gameId: gameRecord?.id, reviewId,
    title: growthField(form, "title", 120, true), summary: growthField(form, "public summary", 1500, true),
    season: growthField(form, "season", 35, true), sourceUrl: publicSourceUrl(media.sourceUrl),
    reviewedAt: media.reviewedAt!, publishedAt: now, campaignId: sponsor?.id, sponsor: sponsor?.name };
  save("coverage", record);
  return record;
}

export function withdrawCoverage(id: string) {
  const record = getCoverageRecords().find(item => item.id === id);
  if (!record || record.withdrawnAt) throw new GrowthInputError("Coverage is unavailable or already withdrawn.");
  save("coverage", { ...record, withdrawnAt: new Date().toISOString() }, "");
}

export function getFollowups() {
  return readFolder<Followup>("followups").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function recordFollowup(form: FormData) {
  const id = growthField(form, "record ID", 40);
  const current = id ? getFollowups().find(item => item.id === id) : undefined;
  if (id && !current) throw new GrowthInputError("Follow-up record not found.");
  const revision = current ? growthField(form, "revision", 40, true) : undefined;
  const identity = current ?? rosterIdentity(growthField(form, "athlete", 180, true));
  const status = followupStatuses.find(value => value === form.get("status"));
  if (!status) throw new GrowthInputError("Choose an outreach status.");
  const next = growthField(form, "next step", 600, status !== "Closed");
  const due = date(form, "follow-up date", status === "Follow-up due");
  const at = new Date().toISOString();
  const organization = current?.organization ?? growthField(form, "organization", 120, true);
  const record: Followup = { ...identity, id: current?.id ?? randomUUID(), organization, status, next, due, updatedAt: at,
    history: [...(current?.history ?? []), { status, next, due, at }] };
  save("followups", record, revision);
}
