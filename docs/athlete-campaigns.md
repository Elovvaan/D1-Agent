# Athlete Campaigns

Open Operations → Athlete Campaigns. The list and creation form live at
`/operations/campaigns`. Each brief, workboard, and closeout lives at
`/operations/campaigns/[id]`. Run the local app with the existing
`Start-MyD1-Operations.cmd` launcher.

- Create the sponsor brief, then search sourced roster records. Recording an invitation logs an action already taken by the operator. The app sends nothing.
- Record the athlete response, dates, committed work, campaign image permissions, disclosure channel and creative restrictions. Verify age and athlete type manually. For a minor, record the guardian approver and approval date before starting production.
- Keep the MYD1 service invoice and sponsor-direct NIL compensation in their separate sections. Use references, not bank details. These fields record external activity and never initiate a payment.
- Assign deliverables, set dates and production status, and add existing media or completion evidence links. Progress and overdue status feed the closeout report. Record only measured results and their sources.
- Closeout locks the workboard. Include a note explaining outstanding work or discrepancies before closing.

## Storage and access

Campaigns use the existing `MYD1_DATA_DIR` convention. Each campaign and its audit trail are written together under `user-state/athlete-campaigns`, outside public assets and excluded from Git. The signed Operator session is checked on every read page and server action. The current sign-in identifies the shared operator role, so the audit identifies **MYD1 Operator**, not an individual staff member. Keep backups of the private directory. Per-campaign filesystem locks and revision checks stop simultaneous or stale updates on a single writable data drive. If a crashed process leaves a lock directory, verify that the process has stopped before removing that specific empty lock directory.

## Manual workflows and deployment boundary

Athlete and guardian responses, agreements, disclosures, completion evidence, and compensation are operator records. The checklist is not legal clearance. Existing public roster facts inform matching. The app does not guess age, audience reach, or eligibility. Calendar entry, uploading files to Media, and obtaining signatures and approvals happen separately. Record a link to an existing asset or evidence; the workboard never makes a private asset public.

The current read-only Netlify application filesystem cannot persist campaigns across function invocations. A writable persistent data drive works locally. Provision durable private storage, per-operator identity if individual attribution is needed, and an appropriate access policy before enabling this workflow on a hosted instance.

Run `npm run build`, then `node scripts/test-athlete-campaigns-local.mjs` to check the local workflow with temporary records.
