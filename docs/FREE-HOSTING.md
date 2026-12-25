# MyD1 staging and recovery

This branch is for staging. Production DNS stays unchanged. Compare the branch against the restored Windows checkout before merging. Preserve local environment files and back up data before testing. Do not replace an existing checkout with a ZIP.

## Local Operations

Use Node 24 and npm from the repository root. Run npm ci, npm run typecheck and npm run build when dependencies or source change. Start-Operations.cmd reuses an existing MyD1 server on localhost port 3000 or starts the production build on loopback. It does not restart an existing development server. Keep the console open. The launcher has not been tested on Windows.

Keep MYD1_OPERATOR_ACCESS_CODE in the existing local environment. Use a separate random MYD1_SESSION_SECRET in web/.env.local. Restart after changes. Existing operator sessions require a new login. Never publish the local server, pipeline, environment files or raw data directory.

The default storage is the repository data directory. MYD1_DATA_DIR can point to an absolute persistent path. Back up both locations if previously configured because older code mixed them. Reconcile before switching. Use a single writer. JSON writes lack database transactions. The desktop needs to remain running for live reads. Run Python processing locally with the pipeline requirements and bind Uvicorn to loopback.

## Verification

After building, run node scripts/test-migration.mjs on a clean checkout with ports 3127 and 8787 available. The test starts its own server with a temporary directory, signs in, publishes an Events headline and checks the read-only boundary. Temporary test files remain in the OS temp directory.

For local review run node scripts/public-preview.mjs against the production server on port 3000. It listens on 127.0.0.1 port 8787. Only selected anonymous GET and HEAD routes are available. Check any records for public release before sharing. Run node scripts/export-staging.mjs for a fresh dist/staging-* directory. Only that directory is a candidate for a Netlify Free draft deploy. This visual snapshot omits scripts, submissions, private routes and uploaded media. Links outside the snapshot will fail. Repeat export and deploy to refresh it. No continuous remote sync is configured.

[Netlify Free](https://www.netlify.com/blog/introducing-netlify-free-plan/) allows commercial projects. Verify Free team status, current credits and hard limits before deployment. Avoid automatic paid upgrades. A static snapshot cannot host full Next.js server actions. Serverless local files cannot serve as the persistent user store. Full production needs authenticated per-user storage, server-side role checks, an approved media store and verified sync. The existing general sign-in uses email and role without checking the password and shares current-user state. Do not publish it.

## Railway recovery and cutover

Inventory projects, environments, mounts, volume backups, PostgreSQL and buckets including any external R2 destination configured through RAILWAY_R2_* settings. Preserve the original services. Export read-only copies to separate private directories. Include user-state/uploads, user-state JSON, imports, public-actions and session records. Check both the mounted root and legacy application data path. Keep database dumps separate.

Run node scripts/recovery-inventory.mjs SOURCE NEW_MANIFEST outside public storage with absolute paths. Manifest paths can contain personal information. Compare hashes and counts before merging into a separate staging copy. Resolve conflicts manually and verify restored media links. Never restore over live data.

Before DNS changes verify authentication isolation, uploads, publication, rollback, free-tier usage and all routes on a temporary hostname. Record current DNS and TTL for rollback. Leave Railway resources intact pending explicit authorization.

## Verified staging deployment

The approved public review site is https://myd1-sports-staging.netlify.app/ on the Netlify Free team. Deployment 6b2dcb03367dec7b1edd01b8 contains only the exported staging directory. Anonymous checks returned 200 for all 13 HTML routes, the stylesheet and the logo. Operations, admin and an upload API probe returned 404. This project is publicly visible. Never deploy the repository root or private files here.

The full production build and local test ran on Linux with Node 24. General user authentication, Windows launch, Railway recovery, public form submission and multi-user operation remain unverified. The original domain returned an application-not-found response before deployment and was left unchanged.
