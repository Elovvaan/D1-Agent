import Link from "next/link";
import { Badge, Button, Card, PageHeader, SectionTitle, StatCard } from "@/components/design-system";
import { listCampaigns } from "@/lib/data/athlete-campaigns";
import { approvedCoverageMedia, coverageKinds, followupStatuses, getCoverageGames, getCoverageRecords, getFollowups, getPublicCoverage, getRosterIdentities } from "@/lib/data/growth-coverage";
import { requireCampaignOperator } from "../campaigns/access";
import { controls, fields, Input, Notice, Select, TextArea } from "../campaigns/fields";
import { saveGrowthAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Coverage and Growth | MYD1", robots: { index: false, follow: false } };

function AthleteSelect({ roster }: { roster: ReturnType<typeof getRosterIdentities> }) {
  return <label className="grid gap-1 text-sm font-semibold">Roster athlete
    <select className={controls} name="athlete" required>
      <option value="">Choose an athlete</option>
      {roster.map(person => <option key={person.athleteId} value={person.athleteId}>{person.athlete} · {person.school} · {person.sport}</option>)}
    </select>
  </label>;
}

function FollowupFields({ item }: { item?: ReturnType<typeof getFollowups>[number] }) {
  return <div className={fields}>
    <Select label="Outreach status" name="status" values={followupStatuses} value={item?.status} />
    <Input label="Follow-up date" name="follow-up date" type="date" value={item?.due} />
    <Input label="Next step" name="next step" max={600} value={item?.next} />
  </div>;
}

export default async function GrowthPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; campaign?: string; q?: string }> }) {
  await requireCampaignOperator();
  const params = await searchParams;
  let records, followups, campaigns, roster, approved;
  try {
    records = getCoverageRecords();
    followups = getFollowups();
    campaigns = listCampaigns();
    roster = getRosterIdentities();
    const ids = new Set(roster.map(person => person.athleteId));
    approved = approvedCoverageMedia().filter(review => ids.has(review.athleteId));
  } catch {
    return <main className="p-6"><Notice error="Growth records could not be loaded. Check the local Operations data directory." /></main>;
  }
  const visible = new Set(getPublicCoverage().map(item => item.id));
  const games = getCoverageGames();
  const completed = campaigns.flatMap(item => item.deliverables).filter(item => item.completedAt).length;
  const due = followups.filter(item => item.status !== "Closed" && item.due && item.due <= new Date().toISOString().slice(0, 10)).length;
  const query = (params.q || "").trim().toLowerCase().slice(0, 120);
  const candidates = (query ? roster.filter(item => `${item.athlete} ${item.school} ${item.sport}`.toLowerCase().includes(query)) : roster).slice(0, 60);
  const links = { Operations: "/operations", "Media review": "/operations/media-connections", Campaigns: "/operations/campaigns",
    Coverage: "/coverage", Recruiting: "/recruiting", Outreach: "/outreach", Opportunities: "/opportunities", Calendar: "/calendar" };
  return <main className="min-h-screen bg-[#F5F7FB] px-4 py-8 text-[#0A1A3F] sm:px-6">
    <div className="mx-auto grid max-w-6xl gap-5">
      <nav aria-label="Growth tools" className="flex flex-wrap gap-4 text-sm font-bold text-[#1B3FA0]">
        {Object.entries(links).map(([label, url]) => <Link key={url} href={url}>{label}</Link>)}
      </nav>
      <PageHeader eyebrow="MYD1 Operations" title="Coverage and growth" description="Review sourced media, publish cleared coverage, and record sponsor fulfillment and recruiting follow-ups." />
      <Notice error={params.error} saved={params.saved} />
      <section aria-label="Growth reporting" className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Published coverage" value={String(visible.size)} detail="Counted from currently visible coverage records" />
        <StatCard label="Sponsor deliverables completed" value={String(completed)} detail="Counted from operator-recorded completions" />
        <StatCard label="Recruiting follow-ups" value={String(followups.length)} detail={`${due} due or past due · manually recorded`} />
      </section>
      <Card><SectionTitle title="Audience measurement" caption="Profile visits, video views, shares, and engagement are unavailable. No verified analytics source is connected." /></Card>
      <Card>
        <SectionTitle title="Associate and queue media" caption="Choose a canonical roster athlete. Review the submitted link in Media review before publishing." />
        <form className="mb-4 flex flex-wrap items-end gap-2">
          <Input label="Find a roster athlete or school" name="q" value={query} max={120} /><Button variant="secondary">Search</Button>
        </form>
        {candidates.length ? <form action={saveGrowthAction} className="grid gap-3">
          <input type="hidden" name="action" value="queue" />
          <div className={fields}><AthleteSelect roster={candidates} /><Input label="Title" name="title" required max={120} />
            <Input label="Public source URL" name="source URL" required />
            <Select label="Platform" name="platform" values={["youtube", "instagram", "tiktok", "facebook", "x"]} />
            <Select label="Media type" name="media type" values={["video", "image", "post"]} /></div>
          <div><Button>Queue for media review</Button></div>
        </form> : <p className="text-sm">No roster matches. Try a name or school.</p>}
      </Card>
      <Card id="publish">
        <SectionTitle title="Publish approved coverage" caption="Publish only media and text cleared for public sharing. Keep contact and guardian details out of public copy." />
        {approved.length ? <form action={saveGrowthAction} className="grid gap-3">
          <input type="hidden" name="action" value="publish" />
          <label className="grid gap-1 text-sm font-semibold">Approved media<select className={controls} name="media review" required>
            <option value="">Choose a reviewed item</option>
            {approved.map(media => <option key={media.id} value={media.id}>{media.title} · {media.athleteName}</option>)}
          </select></label>
          <div className={fields}>
            <Select label="Coverage format" name="kind" values={coverageKinds} />
            <Input label="Public title" name="title" required max={120} />
            <Input label="Season" name="season" required max={35} />
            <label className="grid gap-1 text-sm font-semibold">Existing public game
              <select name="game ID" className={controls}><option value="">No existing game selected</option>
                {games.map(game => <option key={game.id} value={game.id}>{game.title} · {game.gameDate || game.sport}</option>)}
              </select>
            </label>
            <Input label="Game label if no record exists (required for recaps)" name="game" max={160} />
            <Select label="Verified age status" name="age" values={["unverified", "adult", "minor"]} />
            <Input label="Guardian approver (private, required for minors)" name="guardian approver" max={120} />
            <Input label="Guardian approval date (private)" name="guardian approval date" type="date" />
            <label className="grid gap-1 text-sm font-semibold">Sponsor campaign<select className={controls} name="campaign" defaultValue={params.campaign || ""}>
              <option value="">Unsponsored coverage</option>
              {campaigns.filter(item => !item.closed).map(item => <option key={item.id} value={item.id}>{item.name} · {item.sponsor}</option>)}
            </select></label>
          </div>
          <TextArea label="Public summary" name="public summary" required />
          <TextArea label="Rights or permission reference (private)" name="rights record" required />
          <label className="text-sm"><input type="checkbox" name="sponsor disclosure" /> Show the sponsor name with a sponsored label for the selected campaign.</label>
          <label className="text-sm"><input type="checkbox" name="confirm" required /> I verified the required rights and reviewed the public copy.</label>
          <div><Button>Publish on this instance</Button></div>
        </form> : <p className="text-sm">No approved media is linked to an eligible roster record. Queue an item and complete media review first.</p>}
        {!!records.length && <ul className="mt-4 grid gap-2">{records.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DDE3EC] p-3 text-sm">
          <span>{visible.has(item.id) ? <Link className="font-bold text-[#1B3FA0]" href={`/coverage?story=${item.id}`}>{item.title}</Link> : item.title} · {item.school}</span>
          <Badge>{visible.has(item.id) ? "Published" : item.withdrawnAt ? "Withdrawn" : "Hidden by media review"}</Badge>
          {!item.withdrawnAt && <form action={saveGrowthAction}><input type="hidden" name="action" value="withdraw" /><input type="hidden" name="coverage ID" value={item.id} />
            <Button variant="secondary">Withdraw coverage</Button></form>}
        </li>)}</ul>}
      </Card>
      <Card>
        <SectionTitle title="Recruiting follow-ups" caption="Record outreach and next steps manually. This does not send messages or create Calendar events." />
        {!!candidates.length && <form className="grid gap-3" action={saveGrowthAction}>
          <input type="hidden" name="action" value="followup" />
          <div className={fields}><AthleteSelect roster={candidates} /><Input label="Organization" name="organization" required max={120} /></div>
          <FollowupFields /><div><Button>Add follow-up</Button></div>
        </form>}
        <ul className="mt-4 grid gap-3">{followups.map(item => <li className="rounded-xl border border-[#DDE3EC] p-3" key={item.id}>
          <details><summary className="cursor-pointer text-sm font-semibold">{item.athlete} · {item.organization} · {item.status}{item.due && ` · ${item.due}`}</summary>
            <form action={saveGrowthAction} className="mt-3 grid gap-3">
              <input type="hidden" name="action" value="followup" /><input type="hidden" name="record ID" value={item.id} />
              <input type="hidden" name="revision" value={item.updatedAt} />
              <FollowupFields item={item} /><div><Button variant="secondary">Save follow-up</Button></div>
            </form>
            <div className="mt-3 flex flex-wrap gap-3 text-sm font-bold text-[#1B3FA0]">
              <Link href={`/athletes/${encodeURIComponent(item.athleteId)}`}>Athlete profile</Link>
              <Link href={`/coverage?athlete=${encodeURIComponent(item.athleteId)}`}>Athlete coverage</Link>
            </div>
            <ol className="mt-3 grid gap-1 text-xs">{[...item.history].reverse().map((entry, index) => <li key={index}>{entry.at.slice(0, 10)} · {entry.status}{entry.next && ` · ${entry.next}`}</li>)}</ol>
          </details>
        </li>)}</ul>
      </Card>
    </div>
  </main>;
}
