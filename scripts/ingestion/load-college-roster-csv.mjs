#!/usr/bin/env node
/**
 * load-college-roster-csv.mjs — verified college roster load (one school per run).
 *
 * Reads a MYD1 college-roster CSV (the format in
 * ~/workspace/proactivity/myd1-college-rosters/: player_name, school, level,
 * position, jersey_number, class_year, height_weight, hometown, high_school,
 * sport, source_url) and loads it exactly the way the verified Utah finals
 * high-school load was done:
 *
 *   1. Roster store (data/rosters/): players, one team-season, one roster
 *      snapshot, and player-team-season edges — built with the roster
 *      system's own modules (store.mjs, class_year.mjs, snapshot.mjs).
 *   2. A public-import file (data/imports/<run-id>.json) in
 *      roster-backfill-v1 entity format, mirroring
 *      public-import-utah-finals-2026.json, so the directory graph and
 *      public search pick the players up.
 *
 * College-specific: level is "college" (graduation years are the system's
 * nominal college inference), and each entity carries explicit
 * schoolState / schoolCity / schoolSlug / mascot fields so
 * web/src/lib/data/directory-graph.ts can resolve a real school node from
 * a Sidearm roster URL (mgoblue.com, utahutes.com, ...) that does not
 * follow the MaxPreps URL pattern.
 *
 * Fields the CSV does not carry stay blank — nothing is invented.
 *
 * Usage:
 *   node scripts/ingestion/load-college-roster-csv.mjs \
 *     --csv ~/workspace/proactivity/myd1-college-rosters/michigan.csv \
 *     --school-name Michigan --city "Ann Arbor" --state MI \
 *     --mascot Wolverines --source-name mgoblue.com \
 *     --source-id SRC_mgoblue_com \
 *     --run-id public-import-michigan-football-2026 \
 *     --title "Michigan Wolverines Football Roster 2026-27 — mgoblue.com (verified)"
 */
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { currentAcademicSeason } from "../ingestion/types.mjs";
import { normalizePlayerClass, inferGraduationYear } from "./roster/class_year.mjs";
import { FileRosterStore, getRosterBackfillState, makeImportSession, makePlayerId } from "./roster/store.mjs";
import { createRosterSnapshot, linkPlayerToTeamSeason } from "./roster/snapshot.mjs";

const PARSER_LABEL = "myd1-verified-roster-load-v1";
const repoRoot = resolve(new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    if (!key?.startsWith("--")) throw new Error(`Unexpected argument: ${key}`);
    args[key.slice(2)] = argv[i + 1];
  }
  return args;
}

function slugify(value) {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ""));
  return body.map((cells) => Object.fromEntries(header.map((name, index) => [name.trim(), (cells[index] ?? "").trim()])));
}

function splitHeightWeight(raw) {
  const match = String(raw ?? "").match(/^(\d-\d+)\s*\/\s*(\d+)$/);
  if (match) return { height: match[1], weight: match[2] };
  return { height: "", weight: "" };
}

const args = parseArgs(process.argv.slice(2));
for (const required of ["csv", "school-name", "city", "state", "mascot", "source-name", "source-id", "run-id", "title"]) {
  if (!args[required]) throw new Error(`Missing --${required}`);
}

const csvRows = parseCsv(await readFile(resolve(args.csv), "utf8"));
if (!csvRows.length) throw new Error(`No rows parsed from ${args.csv}`);
const rosterUrl = csvRows[0].source_url;
if (!rosterUrl || csvRows.some((row) => row.source_url !== rosterUrl)) {
  throw new Error("CSV rows must share exactly one source_url (one roster page per load).");
}
const classification = csvRows[0].level; // e.g. "NCAA FBS - Big Ten"
const sportLabel = csvRows[0].sport || "Football";
const sport = sportLabel.toLowerCase();

const schoolSlug = slugify(args["school-name"]);
const mascotSlug = slugify(args.mascot);
const citySlug = slugify(args.city);
const stateCode = args.state.toUpperCase();
const schoolId = `school-${stateCode}-${citySlug}-${schoolSlug}-${mascotSlug}`;
const teamId = `team-${stateCode}-${citySlug}-${schoolSlug}-${mascotSlug}-${sport}`;

const season = currentAcademicSeason();
const store = new FileRosterStore();
const source = { id: args["source-id"] };
const session = makeImportSession(source, rosterUrl);
const fetchedAt = session.fetched_at;

const teamSeason = await store.resolveTeamSeason({
  team_id: teamId,
  school_id: schoolId,
  season,
  sport,
  gender: "mens",
  level: "college",
  source_url: rosterUrl
});

const parsedRows = csvRows.map((row, index) => {
  const { height, weight } = splitHeightWeight(row.height_weight);
  return {
    index,
    jersey_raw: row.jersey_number ?? "",
    name_raw: row.player_name ?? "",
    position_raw: row.position ?? "",
    class_year_raw: row.class_year ?? "",
    height_raw: height,
    weight_raw: weight,
    player_url: "",
    hometown_raw: row.hometown ?? ""
  };
});

const snapshot = createRosterSnapshot({
  parsed: { ok: true, warnings: [], rows: parsedRows },
  teamSeason,
  session,
  source
});
await store.insertSnapshot(snapshot);

const entities = [];
let playersCreated = 0;
let playersMerged = 0;
const existingById = new Map((await getRosterBackfillState()).players.map((item) => [item.id, item]));

for (const [index, csvRow] of csvRows.entries()) {
  const row = parsedRows[index];
  const cls = normalizePlayerClass(row.class_year_raw, "college");
  const grad = inferGraduationYear({ resolution: cls, season: season.id, level: "college" });
  const player = {
    id: makePlayerId(row.name_raw, schoolId, grad.graduation_year),
    name_canonical: row.name_raw.replace(/\s+/g, " ").trim(),
    name_raw: row.name_raw,
    aliases: [],
    level: "college",
    primary_school_id: schoolId,
    graduation_year: grad.graduation_year ?? undefined,
    graduation_year_confidence: grad.confidence,
    first_seen: fetchedAt,
    last_seen: fetchedAt,
    roster_status: "active",
    confidence: 0.9,
    review_status: "auto",
    source_urls: [rosterUrl]
  };
  const existing = existingById.get(player.id);
  if (existing) {
    player.first_seen = existing.first_seen < fetchedAt ? existing.first_seen : fetchedAt;
    player.source_urls = [...new Set([...(existing.source_urls ?? []), rosterUrl])];
    playersMerged++;
  } else {
    playersCreated++;
  }
  await store.upsertPlayer(player);
  existingById.set(player.id, player);

  const edge = linkPlayerToTeamSeason({
    player,
    teamSeason,
    snapshot,
    row,
    status: "active",
    confidence: Math.min(player.confidence, grad.confidence || 0.5, snapshot.confidence ?? 0.9)
  });
  await store.insertEdge(edge);

  const { height, weight } = splitHeightWeight(csvRow.height_weight);
  const attribution = { sourceUrl: rosterUrl, fetchedAt, parser: PARSER_LABEL, rawSnippet: row.name_raw };
  const field = (name, value) => (value === undefined || value === null || value === "" ? null : { name, value: String(value), attribution });
  const fields = [
    field("name", row.name_raw),
    field("athleteName", row.name_raw),
    field("profileUrl", rosterUrl),
    field("teamUrl", rosterUrl),
    field("schoolName", args["school-name"]),
    field("teamName", args["school-name"]),
    field("sport", sportLabel),
    field("classification", classification),
    field("level", "college"),
    field("schoolState", stateCode),
    field("schoolCity", args.city),
    field("schoolSlug", schoolSlug),
    field("mascot", args.mascot),
    field("position", row.position_raw),
    field("jerseyNumber", row.jersey_raw),
    field("classYear", row.class_year_raw),
    field("classYearNormalized", cls.normalized !== "unknown" ? cls.normalized : ""),
    field("graduationYear", grad.graduation_year ?? ""),
    field("hometown", csvRow.hometown),
    field("highSchool", csvRow.high_school),
    field("height", height),
    field("weight", weight),
    field("rosterStatus", "active"),
    field("teamSeasonId", teamSeason.id),
    field("sourceName", args["source-name"]),
    field("sourceType", "roster_backfill"),
    field("confidenceScore", "0.95"),
    field("reviewStatus", "verified_roster"),
    field("importedAt", fetchedAt)
  ].filter(Boolean);

  entities.push({
    id: `roster-player-${randomUUID()}`,
    type: "player",
    sourceUrl: rosterUrl,
    sourceRef: "roster_backfill",
    fields,
    raw: {
      sourceLabel: "Public Record",
      sourceName: args["source-name"],
      reviewStatus: "verified_roster",
      player
    }
  });
}

const importRun = {
  runId: args["run-id"],
  sourceUrl: rosterUrl,
  fetchedAt,
  sourceTitle: args.title,
  sourceRegistry: null,
  publisherOrganization: {
    org_type: "SCHOOL",
    name: args["source-name"],
    state: stateCode,
    source_url: rosterUrl,
    review_status: "pending"
  },
  entities,
  matches: [],
  reviewQueue: [],
  claimRequests: [],
  coachVerificationRequests: [],
  discoveredLinks: [],
  blockedByRobots: false
};

const importPath = resolve(repoRoot, "data", "imports", `${args["run-id"]}.json`);
await writeFile(importPath, `${JSON.stringify(importRun, null, 2)}\n`, "utf8");

console.log(`${args["school-name"]}: ${csvRows.length} CSV rows`);
console.log(`  school_id: ${schoolId}`);
console.log(`  team_season_id: ${teamSeason.id}`);
console.log(`  snapshot: ${snapshot.id} (${snapshot.row_count} rows)`);
console.log(`  players: ${playersCreated} new, ${playersMerged} merged; edges written per player`);
console.log(`  import file: ${importPath} (${entities.length} entities)`);
