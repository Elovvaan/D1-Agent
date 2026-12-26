# MYD1 growth workflow

## Baseline

MYD1 is an npm workspace with a Next.js App Router web app, shared TypeScript
contracts, a FastAPI pipeline, and PostgreSQL migrations. The migrations
describe athletes, parent links, media assets, highlights, reels, games,
recruiting outreach, opportunities, messages, events, and audit records. They
are a schema reference for this change. No production database connection or
applied migration was assumed or inspected.

The current web implementation reads seeded, imported, and operator-managed
records. The directory graph links roster athletes, teams, and schools.
`/athletes/[athleteId]` exposes the curated roster fields or the specifically
published current profile. `/schools/[stateCode]/[schoolSlug]` uses canonical
roster relationships. Game intake and media intake/review already exist under
Operations. Media review records are versioned by repeated IDs with the newest
decision first. Media import is manual and some sync actions are placeholders.

The signed Operator session is separate from the application's role-cookie
navigation. The latter is not used to authorize new privileged reads or writes.
Recruiting Outreach, Opportunities, Messages and Calendar have unavailable
actions in their current interfaces. Public recruiter interest already
records a request without revealing private contact details. No verified
profile-visit, video-view, or share counters were found. The local Athlete
Campaigns workboard already tracks sponsor briefs, rights, deliverables,
closeout, and sponsor-direct compensation separately from MYD1 service fees.

Local Operations runs at loopback port 3000 via `Start-MyD1-Operations.cmd`.
Operator data uses `MYD1_DATA_DIR` or the local data directory. Public
`myd1sports.pro` runs on the GitHub-linked Netlify project. The live runtime
cannot persist files in the deployed bundle. This change only targets the
existing local workflow and does not change domains or deploy configuration.

## Scope and impact

Coverage and recruiting follow-ups add private local records under
`data/user-state/growth`. There is no backfill, destructive migration, or
automatic public sharing. Public coverage exposes a selected projection
only when the latest media decision is approved, the media matches the
canonical athlete, and the operator records campaign-specific rights and
guardian approval for a minor. Later revocation or withdrawal hides the
post. Coverage URLs link to the approved source rather than copying files.

Sponsor packages use the Athlete Campaigns brief and existing MYD1 service
fee. A coverage record can reference a campaign and display the sponsor
name with an explicit sponsored label. No price, athlete compensation,
guardian record, or campaign notes appear in coverage. The workboard's
existing deliverable controls remain the source for fulfillment and closeout.

Follow-ups are manual Operator records. Dates do not create Calendar events
and statuses do not send messages. The report counts publication records,
completed sponsor deliverables, and operator-entered follow-ups separately.
Profile visits, playback, and shares show as unavailable until a reliable
source exists. Hosted rollout needs durable storage and a real access review.

## Local review

After approving a local build, start the app from `D:\MyD1-Sports` using
`npm.cmd run build` and `Start-MyD1-Operations.cmd`. If the current local
server is already running, stop that instance before relaunching it.

1. Unlock `http://127.0.0.1:3000/operations` and open **Coverage and Growth**.
2. Find a roster athlete, queue a public media URL, and review it in
   **Media review**. The review queue does not expose it to public coverage.
3. In a local test dataset, record the rights and applicable guardian
   approval. Pick the reviewed asset, season, and coverage format. Link an
   existing public game or enter a game label for a recap. If sponsored,
   use an open campaign with accepted participation and recorded rights.
4. Review the coverage hub, the individual story URL, the athlete profile,
   and the school or game coverage link. Withdraw the piece or revoke
   media approval and confirm the story disappears.
5. Use **Recruiting follow-ups** to record a manual status and next step.
   For a sponsored story, open the campaign, link its story URL on the
   deliverable, and record the fulfillment status separately.
