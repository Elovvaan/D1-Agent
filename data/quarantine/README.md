# Quarantine — removed from public search 2026-12-25

These import runs were moved out of `data/imports/` (which the public directory
graph and search scan wholesale) because they are generic-crawler output, not
verified roster data. Nothing was deleted; move a file back to restore it.

- `imports/public-import-5c2632115b7844.json` — U.S. Air Force Academy COLLEGE
  football roster (goairforcefalcons.com) imported by the generic public-URL
  crawler: 143 college players surfaced as high-school athletes, plus a fake
  "school" node generated per player.
- `imports/deep-import-8a970847-....json` and `imports/deep-import-c18db85c-....json`
  — two identical crawls of the MaxPreps national basketball rankings page
  (deep-import / "Smart Pull"): duplicate stat/team/player fragments that
  polluted public search and rankings.

Note: the St. Paul VI roster run (`deep-import-2c7a2efd-...`) was NOT moved.
Its entities were re-flagged in place from `auto_commit_ready` to
`roster_store_managed` so Smart Pull no longer duplicates players that the
directory graph already lists; the records themselves are unchanged.
