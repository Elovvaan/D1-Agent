#!/usr/bin/env node
/**
 * run-registry-refresh.mjs — per-school roster refresh runner.
 *
 * The driver the roster system was missing. It works ONLY from the source
 * registry (data/sources/public-sources.json, entries with
 * source_type "school_roster"): there is no link discovery and no
 * crawling, so it can only ever pull the roster URLs Larenzo has
 * approved into the registry.
 *
 * For each registered school it:
 *   1. Fetches the roster URL and parses it with the existing roster
 *      adapter (MaxPreps today; schools on other hosts are skipped with
 *      a clear log line until an adapter exists).
 *   2. Diffs the fresh rows against the school's latest roster snapshot
 *      in the roster store (data/rosters/roster-snapshots.json).
 *   3. Prints a plain diff summary: added / changed / removed per school.
 *      Removed players are REPORT ONLY — the runner never deletes or
 *      unpublishes anything.
 *   4. Unless --dry-run is passed, writes each NEW or CHANGED player to
 *      the roster review queue (data/rosters/review-queue-items.json)
 *      with review reason registry_refresh_new_player /
 *      registry_refresh_changed_player and the staged record in
 *      `candidates`. Nothing goes public from this runner: a human (or a
 *      later approved load) promotes records out of pending_review.
 *
 * A school whose page fails to fetch or parse is logged and skipped;
 * its last good snapshot stays live.
 *
 * Usage:
 *   node scripts/ingestion/run-registry-refresh.mjs [--school West] [--dry-run]
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { currentAcademicSeason, ulid } from "../ingestion/types.mjs";
import { publicFetchPort } from "./roster/fetch_port.mjs";
import { maxprepsRosterAdapter } from "./roster/maxpreps_roster.mjs";
import { normalizeName } from "./roster/identity.mjs";
import { normalizePlayerClass, inferGraduationYear } from "./roster/class_year.mjs";
import { FileRosterStore, getRosterBackfillState, makePlayerId } from "./roster/store.mjs";

const repoRoot = resolve(new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const registryPath = resolve(repoRoot, "data", "sources", "public-sources.json");
const MAX_LIST = 25;

const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
const schoolFilter = (() => {
  const index = argv.indexOf("--school");
  return index >= 0 ? String(argv[index + 1] ?? "").toLowerCase() : null;
})();

const ADAPTERS = [maxprepsRosterAdapter];

function adapterFor(url) {
  let host = "";
  try { host = new URL(url).hostname; } catch { return null; }
  return ADAPTERS.find((adapter) => adapter.matches(url, host)) ?? null;
}

function clean(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function rowKey(row) {
  return normalizeName(row.name_raw);
}

function rowChanged(before, after) {
  const fields = ["jersey_raw", "position_raw", "class_year_raw"];
  return fields.some((name) => clean(before[name]) !== clean(after[name]));
}

function describeRow(row) {
  const bits = [clean(row.jersey_raw) ? `#${clean(row.jersey_raw)}` : "", clean(row.position_raw), clean(row.class_year_raw)].filter(Boolean);
  return bits.length ? ` (${bits.join(", ")})` : "";
}

function listNames(label, rows) {
  if (!rows.length) return;
  const shown = rows.slice(0, MAX_LIST);
  for (const row of shown) console.log(`    ${label} ${row.name_raw}${describeRow(row)}`);
  if (rows.length > shown.length) console.log(`    ${label} …and ${rows.length - shown.length} more`);
}

const registry = JSON.parse(await readFile(registryPath, "utf8"));
const season = currentAcademicSeason();
const state = await getRosterBackfillState();
const store = new FileRosterStore();

const entries = registry.filter((entry) => {
  if (entry.enabled === false) return false;
  if (String(entry.source_type ?? "").toLowerCase() !== "school_roster") return false;
  if (schoolFilter && !String(entry.school ?? entry.source_name ?? "").toLowerCase().includes(schoolFilter)) return false;
  return true;
});

if (!entries.length) {
  console.log("No enabled school_roster registry entries matched.");
  process.exit(0);
}

console.log(`Registry refresh — season ${season.id}${dryRun ? " (DRY RUN: nothing will be written)" : ""}`);
console.log(`Schools in scope: ${entries.length}\n`);

let totals = { added: 0, changed: 0, removed: 0, queued: 0, skipped: 0, failed: 0 };

for (const entry of entries) {
  const school = entry.school ?? entry.source_name;
  const url = entry.roster_url ?? entry.source_url;
  const adapter = adapterFor(url);
  if (!adapter) {
    console.log(`${school}: SKIPPED — no roster adapter for ${(() => { try { return new URL(url).hostname; } catch { return url; } })()} yet (manual refresh only)`);
    totals.skipped++;
    continue;
  }

  const fetched = await publicFetchPort(url);
  if (!fetched.ok) {
    console.log(`${school}: FETCH FAILED (status ${fetched.status}) — last good snapshot kept, nothing changed`);
    totals.failed++;
    continue;
  }
  const parsed = adapter.parse(fetched.html, url);
  if (!parsed.ok || !parsed.rows.length) {
    console.log(`${school}: PARSE FAILED (${(parsed.warnings ?? []).join(", ") || "no rows"}) — last good snapshot kept, nothing changed`);
    totals.failed++;
    continue;
  }

  const teamSeason = state.teamSeasons.find((item) => item.team_id === entry.team_id && item.season_id === season.id);
  const snapshots = teamSeason
    ? state.snapshots.filter((item) => item.team_season_id === teamSeason.id).sort((a, b) => String(b.fetched_at).localeCompare(String(a.fetched_at)))
    : [];
  const baseline = snapshots[0];
  const baselineRows = new Map((baseline?.rows_raw ?? []).map((row) => [rowKey(row), row]));
  const freshRows = new Map(parsed.rows.map((row) => [rowKey(row), row]));

  const added = [...freshRows.entries()].filter(([key]) => !baselineRows.has(key)).map(([, row]) => row);
  const removed = [...baselineRows.entries()].filter(([key]) => !freshRows.has(key)).map(([, row]) => row);
  const changed = [...freshRows.entries()]
    .filter(([key]) => baselineRows.has(key) && rowChanged(baselineRows.get(key), freshRows.get(key)))
    .map(([, row]) => row);

  console.log(`${school}: ${parsed.rows.length} fresh rows vs ${baselineRows.size} in latest snapshot${baseline ? ` (${baseline.fetched_at})` : " (none — everything is new)"}`);
  console.log(`  +${added.length} new, ~${changed.length} changed, -${removed.length} removed (report only)`);
  listNames("+", added);
  listNames("~", changed);
  listNames("-", removed);
  totals.added += added.length;
  totals.changed += changed.length;
  totals.removed += removed.length;

  if (!dryRun) {
    const teamSeasonId = teamSeason?.id ?? `TS_${entry.team_id}_${season.id}`.replace(/[^A-Za-z0-9_-]/g, "_");
    const stage = async (row, reason) => {
      const cls = normalizePlayerClass(row.class_year_raw, entry.level ?? "hs");
      const grad = inferGraduationYear({ resolution: cls, season: season.id, level: entry.level ?? "hs" });
      await store.enqueueReview({
        id: ulid("RV_"),
        import_session_id: "",
        ref_type: "Player",
        ref_id: makePlayerId(row.name_raw, entry.school_id, grad.graduation_year),
        reason,
        candidates: {
          staged: {
            name: row.name_raw,
            school_id: entry.school_id,
            team_season_id: teamSeasonId,
            jersey: clean(row.jersey_raw) || undefined,
            position: clean(row.position_raw) || undefined,
            class_year_raw: clean(row.class_year_raw) || undefined,
            source_url: url
          },
          ...(reason === "registry_refresh_changed_player"
            ? { previous: { jersey: clean(baselineRows.get(rowKey(row))?.jersey_raw) || undefined, position: clean(baselineRows.get(rowKey(row))?.position_raw) || undefined, class_year_raw: clean(baselineRows.get(rowKey(row))?.class_year_raw) || undefined } }
            : {})
        }
      });
      totals.queued++;
    };
    for (const row of added) await stage(row, "registry_refresh_new_player");
    for (const row of changed) await stage(row, "registry_refresh_changed_player");
    if (added.length || changed.length) console.log(`  -> ${added.length + changed.length} record(s) written to review queue as pending_review`);
  }
  console.log("");
}

console.log(`Done: +${totals.added} new, ~${totals.changed} changed, -${totals.removed} removed (report only), ${totals.queued} queued for review, ${totals.skipped} skipped (no adapter), ${totals.failed} failed`);
if (dryRun) console.log("Dry run — no review-queue items were written and no public data changed.");
