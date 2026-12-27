#!/usr/bin/env node
/**
 * load-hs-basketball-rosters.mjs — verified Utah HS boys basketball load.
 *
 * Loads the 2026-27 boys basketball rosters in
 * ~/workspace/proactivity/myd1-basketball-rosters/ (one CSV per school, the
 * football finals CSV format: player_name, school, classification, position,
 * jersey_number, class_year, sport, source_url) exactly the way the verified
 * Utah finals football load was done:
 *
 *   1. Roster store (data/rosters/): players, one basketball team-season per
 *      school, one roster snapshot per school, and player-team-season edges —
 *      built with the roster system's own modules (store.mjs, class_year.mjs,
 *      snapshot.mjs). School IDs reuse the football load's school nodes
 *      (school-UT-<city>-<school>-<mascot>); player IDs follow the roster
 *      identity convention (name + school + graduation year), so a kid who
 *      plays both football and basketball lands on ONE player record with a
 *      team-season edge per sport.
 *   2. One combined public-import file
 *      (data/imports/public-import-utah-basketball-2026.json) in
 *      roster-backfill-v1 entity format, mirroring
 *      public-import-utah-finals-2026.json, so the directory graph and
 *      public search pick the players up.
 *
 * Scope (Larenzo's call, Dec 26, 2026): full rosters only. Morgan is
 * EXCLUDED — its MaxPreps page lists only 2 players (mid-rebuild stub), so
 * no Morgan basketball team-season, snapshot, or entities are created.
 *
 * Fields the CSVs do not carry stay blank — nothing is invented.
 *
 * Usage: node scripts/ingestion/load-hs-basketball-rosters.mjs
 */
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { currentAcademicSeason } from "../ingestion/types.mjs";
import { normalizePlayerClass, inferGraduationYear } from "./roster/class_year.mjs";
import { FileRosterStore, getRosterBackfillState, makeImportSession, makePlayerId } from "./roster/store.mjs";
import { createRosterSnapshot, linkPlayerToTeamSeason } from "./roster/snapshot.mjs";

const PARSER_LABEL = "myd1-verified-roster-load-v1";
const RUN_ID = "public-import-utah-basketball-2026";
const CSV_DIR = resolve(process.env.HOME, "workspace/proactivity/myd1-basketball-rosters");
const repoRoot = resolve(new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const SOURCE = { id: "SRC_maxpreps_com" };
const SOURCE_NAME = "maxpreps.com";
const AGGREGATOR_URL = "https://www.maxpreps.com/ut/basketball/";

// csv file, city, mascot — city/mascot reproduce the football load's
// school_id for each school so basketball reuses the same school nodes.
// Morgan is intentionally absent (see header).
const SCHOOLS = [
  ["6A-corner-canyon.csv", "Draper", "Chargers"],
  ["6A-skyridge.csv", "Lehi", "Falcons"],
  ["5A-west-high.csv", "Salt Lake City", "Panthers"],
  ["5A-orem.csv", "Orem", "Tigers"],
  ["5A-skyline.csv", "Salt Lake City", "Eagles"],
  ["4A-ridgeline.csv", "Millville", "Riverhawks"],
  ["3A-logan.csv", "Logan", "Grizzlies"],
  ["3A-delta.csv", "Delta", "Rabbits"],
  ["2A-san-juan.csv", "Blanding", "Broncos"],
  ["2A-duchesne.csv", "Duchesne", "Eagles"],
  ["2A-beaver.csv", "Beaver", "Beavers"],
  ["1A-rich.csv", "Randolph", "Rebels"],
  ["1A-milford.csv", "Milford", "Tigers"]
];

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

const season = currentAcademicSeason();
const store = new FileRosterStore();
const runFetchedAt = new Date().toISOString();
const existingById = new Map((await getRosterBackfillState()).players.map((item) => [item.id, item]));

const entities = [];
let totalCreated = 0;
let totalMerged = 0;

for (const [csvFile, city, mascot] of SCHOOLS) {
  const csvRows = parseCsv(await readFile(resolve(CSV_DIR, csvFile), "utf8"));
  if (!csvRows.length) throw new Error(`No rows parsed from ${csvFile}`);
  const rosterUrl = csvRows[0].source_url;
  if (!rosterUrl || csvRows.some((row) => row.source_url !== rosterUrl)) {
    throw new Error(`${csvFile}: rows must share exactly one source_url.`);
  }
  const schoolName = csvRows[0].school;
  if (csvRows.some((row) => row.school !== schoolName)) throw new Error(`${csvFile}: mixed school values.`);
  const classification = csvRows[0].classification;
  const sportLabel = csvRows[0].sport || "Basketball";
  const sport = sportLabel.toLowerCase();

  const schoolId = `school-UT-${slugify(city)}-${slugify(schoolName)}-${slugify(mascot)}`;
  const teamId = `team-UT-${slugify(city)}-${slugify(schoolName)}-${slugify(mascot)}-${sport}`;

  const session = makeImportSession(SOURCE, rosterUrl);
  session.fetched_at = runFetchedAt;
  const fetchedAt = runFetchedAt;

  const teamSeason = await store.resolveTeamSeason({
    team_id: teamId,
    school_id: schoolId,
    season,
    sport,
    gender: "boys",
    level: "hs",
    source_url: rosterUrl
  });

  const parsedRows = csvRows.map((row, index) => ({
    index,
    jersey_raw: row.jersey_number ?? "",
    name_raw: row.player_name ?? "",
    position_raw: row.position ?? "",
    class_year_raw: row.class_year ?? "",
    height_raw: "",
    weight_raw: "",
    player_url: ""
  }));

  const snapshot = createRosterSnapshot({
    parsed: { ok: true, warnings: [], rows: parsedRows },
    teamSeason,
    session,
    source: SOURCE
  });
  await store.insertSnapshot(snapshot);

  let created = 0;
  let merged = 0;
  for (const [index, csvRow] of csvRows.entries()) {
    const row = parsedRows[index];
    const cls = normalizePlayerClass(row.class_year_raw, "hs");
    const grad = inferGraduationYear({ resolution: cls, season: season.id, level: "hs" });
    const player = {
      id: makePlayerId(row.name_raw, schoolId, grad.graduation_year),
      name_canonical: row.name_raw.replace(/\s+/g, " ").trim(),
      name_raw: row.name_raw,
      aliases: [],
      level: "hs",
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
      merged++;
    } else {
      created++;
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

    const attribution = { sourceUrl: rosterUrl, fetchedAt, parser: PARSER_LABEL, rawSnippet: row.name_raw };
    const field = (name, value) => (value === undefined || value === null || value === "" ? null : { name, value: String(value), attribution });
    const fields = [
      field("name", row.name_raw),
      field("athleteName", row.name_raw),
      field("profileUrl", rosterUrl),
      field("teamUrl", rosterUrl),
      field("schoolName", schoolName),
      field("teamName", schoolName),
      field("sport", sportLabel),
      field("classification", classification),
      field("jerseyNumber", row.jersey_raw),
      field("position", row.position_raw),
      field("classYear", row.class_year_raw),
      field("classYearNormalized", cls.normalized !== "unknown" ? cls.normalized : ""),
      field("graduationYear", grad.graduation_year ?? ""),
      field("rosterStatus", "active"),
      field("teamSeasonId", teamSeason.id),
      field("sourceName", SOURCE_NAME),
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
        sourceName: SOURCE_NAME,
        reviewStatus: "verified_roster",
        player
      }
    });
  }

  totalCreated += created;
  totalMerged += merged;
  console.log(`${schoolName}: ${csvRows.length} rows — ${created} new players, ${merged} merged into existing records; team_season ${teamSeason.id}; snapshot ${snapshot.id}`);
}

const importRun = {
  runId: RUN_ID,
  sourceUrl: AGGREGATOR_URL,
  fetchedAt: runFetchedAt,
  sourceTitle: "Utah Boys Basketball Rosters 2026-27 — MaxPreps (verified)",
  sourceRegistry: null,
  publisherOrganization: {
    org_type: "AGGREGATOR",
    name: SOURCE_NAME,
    state: "UT",
    source_url: AGGREGATOR_URL,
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

const importPath = resolve(repoRoot, "data", "imports", `${RUN_ID}.json`);
await writeFile(importPath, `${JSON.stringify(importRun, null, 2)}\n`, "utf8");

console.log(`TOTAL: ${entities.length} entities — ${totalCreated} new players, ${totalMerged} merged`);
console.log(`import file: ${importPath}`);
