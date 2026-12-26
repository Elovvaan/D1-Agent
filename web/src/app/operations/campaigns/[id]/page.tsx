import { notFound } from "next/navigation";
import Link from "next/link";
import { getCoverageRecords, getPublicCoverage } from "@/lib/data/growth-coverage";
import { Badge, Button, Card, PageHeader, SectionTitle } from "@/components/design-system";
import { athleteTypes, deliverableStatus, invitationStatuses, matchCandidates, paymentStatuses,
  productionReady, readCampaign, reviewStatuses, stages,
  type AthleteCampaign, type CampaignAthlete, type Deliverable } from "@/lib/data/athlete-campaigns";
import { requireCampaignOperator } from "../access";
import { saveCampaignWorkboard } from "../actions";
import { controls, dollars, fields, Input, Notice, Select, TextArea } from "../fields";

type Workboard = { campaign: AthleteCampaign };

function Edit({ campaign, operation, athleteId, itemId, children, label }: Workboard & {
  operation: string; athleteId?: string; itemId?: string; children?: React.ReactNode; label: string;
}) {
  return <form action={saveCampaignWorkboard.bind(null, campaign.id)} className="grid gap-3">
    <input type="hidden" name="revision" value={campaign.audit.length} />
    <input type="hidden" name="operation" value={operation} />
    {athleteId && <input type="hidden" name="athleteId" value={athleteId} />}
    {itemId && <input type="hidden" name="deliverableId" value={itemId} />}
    {children}<div><Button variant="secondary">{label}</Button></div>
  </form>;
}

function Payment({ campaign, athlete }: Workboard & { athlete?: CampaignAthlete }) {
  const payment = athlete?.nil ?? campaign.myd1Fee;
  return <div className="grid gap-3">
    <SectionTitle title={athlete ? "Athlete NIL compensation" : "MYD1 service fee"}
      caption={athlete ? `${campaign.sponsor} pays ${athlete.name} directly, following the applicable school process. This is a record of an outside payment.` :
        `MYD1 bills ${campaign.sponsor} for campaign and production services.`} />
    <p className="break-words text-sm">{dollars(payment.amountCents)} · {payment.status} {[payment.method, payment.reference].filter(Boolean).join(" · ")}</p>
    {!campaign.closed && <Edit campaign={campaign} operation={athlete ? "nil" : "myd1-fee"} athleteId={athlete?.id} label="Save payment record">
      <div className={fields}>
        <Input label="Amount (USD)" name="amount" value={payment.amountCents === null ? "" : (payment.amountCents / 100).toFixed(2)} />
        <Select label="Status" name="payment status" value={payment.status} values={paymentStatuses} />
        <Input label="Payment method" name="method" value={payment.method} max={100} />
        <Input label="Invoice or confirmation reference" name="reference" value={payment.reference} max={150} />
      </div>
    </Edit>}
  </div>;
}

function Athlete({ campaign, athlete }: Workboard & { athlete: CampaignAthlete }) {
  return <Card className="grid gap-4">
    <SectionTitle title={athlete.name} action={<Badge>{athlete.invitation}</Badge>}
      caption={[athlete.school, athlete.sport, athlete.position].filter(Boolean).join(" · ")} />
    <p className="text-sm">{productionReady(athlete) ? "Production checklist recorded." : "Production checklist incomplete."}
      {athlete.respondedAt && ` Response recorded ${athlete.respondedAt.slice(0, 10)}.`}</p>
    {athlete.guardian && <p className="text-sm">Guardian approval: {athlete.guardian.name} · {athlete.guardian.date}</p>}
    {campaign.closed ? <div className="grid gap-1 break-words text-sm">
      <p>{athlete.type} · {athlete.age} · {athlete.start || "Date unset"} to {athlete.end || "date unset"}</p>
      <p>{athlete.work || "No agreed work recorded."}</p>
      <p>Agreement: {athlete.agreement} · Image use: {athlete.imageUse} · Marks: {athlete.marks}</p>
      <p>Disclosure: {athlete.disclosure} {athlete.disclosureChannel}</p>
      <p>Media permission: {athlete.permission || "Not recorded"}</p>
      <p>MYD1 gear: {athlete.myd1Gear ? "yes" : "no"} · Exclude school marks: {athlete.excludeSchoolMarks ? "yes" : "no"}</p>
      {athlete.creativeNotes && <p>{athlete.creativeNotes}</p>}
    </div> : <Edit campaign={campaign} operation="athlete" athleteId={athlete.id} label="Save participation and checklist">
      <div className={fields}>
        <Select label="Invitation response" name="invitation" value={athlete.invitation} values={invitationStatuses} />
        <Select label="Athlete type" name="athlete type" value={athlete.type} values={athleteTypes} />
        <Select label="Age status (verified by operator)" name="age" value={athlete.age} values={["unknown", "minor", "adult"]} />
        <Input label="Guardian approver name (minors only)" name="guardian name" value={athlete.guardian?.name} max={150} />
        <Input label="Guardian approval date" name="guardian approval date" type="date" value={athlete.guardian?.date} />
        <Input label="Athlete start" name="athlete start" type="date" value={athlete.start} />
        <Input label="Athlete end" name="athlete end" type="date" value={athlete.end} />
        <Select label="Campaign agreement status" name="agreement" value={athlete.agreement} values={reviewStatuses} />
        <Select label="Image-use agreement status" name="image use" value={athlete.imageUse} values={reviewStatuses} />
        <Select label="School or exchange disclosure status" name="disclosure" value={athlete.disclosure} values={reviewStatuses} />
        <Input label="Applicable disclosure channel" name="disclosure channel" value={athlete.disclosureChannel} max={200} />
        <Select label="School marks and affiliation review" name="marks" value={athlete.marks} values={reviewStatuses} />
      </div>
      <TextArea label="Agreed deliverables" name="work" value={athlete.work} />
      <TextArea label="Campaign media permission and limits" name="permission" value={athlete.permission} />
      <label className="text-sm"><input type="checkbox" name="myd1 gear" defaultChecked={athlete.myd1Gear} /> Use MYD1 gear or creative</label>
      <label className="text-sm"><input type="checkbox" name="exclude marks" defaultChecked={athlete.excludeSchoolMarks} /> Exclude school marks, uniforms, and team affiliation</label>
      <TextArea label="Creative notes" name="creative notes" value={athlete.creativeNotes} />
    </Edit>}
    <div className="border-t border-[#DDE3EC] pt-4"><Payment campaign={campaign} athlete={athlete} /></div>
  </Card>;
}

function DeliverableEditor({ campaign, item }: Workboard & { item?: Deliverable }) {
  return <Edit campaign={campaign} operation="deliverable" athleteId={item?.athleteId} itemId={item?.id} label={item ? "Save deliverable" : "Assign deliverable"}>
    <div className={fields}>
      {!item && <label className="grid gap-1 text-sm font-semibold">Athlete<select name="athleteId" className={controls} required>
        <option value="">Choose an athlete</option>
        {campaign.athletes.map(athlete => <option key={athlete.id} value={athlete.id}>{athlete.name} · {athlete.school}</option>)}
      </select></label>}
      <Input label="Deliverable" name="title" value={item?.title} required max={150} />
      <Input label="Due date" name="due" value={item?.due} required type="date" />
      <Select label="Production status" name="stage" value={item?.stage} values={stages} />
      <Input label="Existing asset or Media link" name="media" value={item?.media} />
      <Input label="Completion evidence link" name="evidence" value={item?.evidence} />
    </div>
    <TextArea label="Observed result and measurement source, if recorded" name="result" value={item?.result} />
  </Edit>;
}

export default async function WorkboardPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; error?: string; saved?: string }>;
}) {
  await requireCampaignOperator();
  const { id } = await params;
  const { q, error, saved } = await searchParams;
  let campaign;
  try { campaign = readCampaign(id); }
  catch { return <Notice error="Campaign storage could not be read. Check the local data directory." />; }
  if (!campaign) notFound();
  const query = (q || "").slice(0, 120);
  const matches = campaign.closed ? [] : matchCandidates(campaign, query);
  const reportDate = campaign.closed?.at.slice(0, 10);
  const completed = campaign.deliverables.filter(item => item.completedAt).length;
  const overdue = campaign.deliverables.filter(item => deliverableStatus(item, reportDate) === "overdue").length;
  const publishedCoverage = new Set(getPublicCoverage().map(item => item.id));
  let coverage: ReturnType<typeof getCoverageRecords> = [];
  try { coverage = getCoverageRecords().filter(item => item.campaignId === campaign.id); } catch {}
  return <div className="grid gap-5">
    <PageHeader eyebrow="Athlete Campaigns" title={campaign.name} description={`${campaign.sponsor} · ${campaign.start} to ${campaign.end}`} action={<Badge>{campaign.closed ? "Closed" : "Open"}</Badge>} />
    <Notice error={error} saved={saved} />
    <Card><SectionTitle title="Sponsor brief" />
      <dl className="grid gap-3 text-sm sm:grid-cols-2">{Object.entries({
        Package: campaign.packageName, Product: campaign.product, Goal: campaign.goal, Audience: campaign.audience, "MYD1 production scope": campaign.scope,
        "Requested athlete type": campaign.requestedType, "Requested location": campaign.location, "Requested sport": campaign.sport,
        Budget: dollars(campaign.budgetCents),
      }).map(([label, value]) => <div className="min-w-0 break-words" key={label}><dt className="font-bold">{label}</dt><dd>{value || "Not specified"}</dd></div>)}</dl>
      <p className="mt-3 text-sm">Dates are tracked here. Calendar entries are manual.</p>
    </Card>
    <Card>
      <SectionTitle title="Sponsored coverage" caption="Link approved coverage to this campaign. Record completion separately on the deliverable." />
      {coverage.length ? <ul className="grid gap-2 text-sm">{coverage.map(item => <li key={item.id}>
        {publishedCoverage.has(item.id) ? <Link className="font-bold text-[#1B3FA0]" href={`/coverage?story=${item.id}`}>{item.title}</Link> : <span>{item.title} · Not public</span>}
      </li>)}</ul> : <p className="text-sm">No coverage linked yet.</p>}
      {!campaign.closed && <Link className="mt-3 inline-block text-sm font-bold text-[#1B3FA0]" href={`/operations/growth?campaign=${campaign.id}#publish`}>Open coverage desk</Link>}
    </Card>
    <Card><Payment campaign={campaign} /></Card>
    {!campaign.closed && <Card>
      <SectionTitle title="Find roster matches" caption="Matches use recorded roster fields. Confirm athlete type, age, and availability privately. Recording an invitation sends no message." />
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <Input label="Search by name, school, sport, or location" name="q" value={query} max={120} /><Button variant="secondary">Find athletes</Button>
      </form>
      {matches.length ? <ul className="grid gap-3 sm:grid-cols-2">{matches.map(candidate =>
        <li className="rounded-xl border border-[#DDE3EC] p-3" key={candidate.id}>
          <strong>{candidate.name}</strong><p className="text-sm">{[candidate.school, candidate.sport, candidate.position].filter(Boolean).join(" · ")}</p>
          <ul className="my-2 list-inside list-disc text-sm">{candidate.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
          {candidate.sourceUrl && <a className="mb-2 block text-sm font-semibold text-[#1B3FA0]" href={candidate.sourceUrl}>Roster source</a>}
          <Edit campaign={campaign} operation="add-athlete" athleteId={candidate.id} label="Record invitation" />
        </li>)}</ul> : <p className="text-sm">No matching unassigned athletes. Try a school or athlete name.</p>}
    </Card>}
    <section className="grid gap-3">
      <h2 className="text-xl font-black">Athlete participation and rights</h2>
      <p className="text-sm">This checklist records permissions and review. It does not provide legal clearance.</p>
      {campaign.athletes.map(athlete => <Athlete key={athlete.id} campaign={campaign} athlete={athlete} />)}
      {!campaign.athletes.length && <p className="text-sm">No invitations recorded.</p>}
    </section>
    <Card>
      <SectionTitle title="Deliverable tracker" caption="Use existing Media or completion links. Uploads are handled separately." />
      {campaign.deliverables.map(item => <div key={item.id} className="mb-3 rounded-xl border border-[#DDE3EC] p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2"><strong>{item.title}</strong><Badge>{deliverableStatus(item, reportDate)}</Badge></div>
        <p className="mb-2 text-sm">{campaign.athletes.find(athlete => athlete.id === item.athleteId)?.name} · Due {item.due}
          {item.completedAt && ` · Finished ${item.completedAt.slice(0, 10)}`}</p>
        {item.media && <a className="mr-3 text-sm font-bold text-[#1B3FA0]" href={item.media}>Linked media</a>}
        {item.evidence && <a className="text-sm font-bold text-[#1B3FA0]" href={item.evidence}>Completion evidence</a>}
        {!campaign.closed && <DeliverableEditor campaign={campaign} item={item} />}
      </div>)}
      {!campaign.closed && campaign.athletes.length > 0 && <details><summary className="mb-3 cursor-pointer font-bold">Assign a deliverable</summary><DeliverableEditor campaign={campaign} /></details>}
      {!campaign.athletes.length && <p className="text-sm">Record an invitation before assigning deliverables.</p>}
    </Card>
    <Card>
      <SectionTitle title="Closeout report" />
      <p className="mb-3 font-bold">{completed} completed of {campaign.deliverables.length} promised · {overdue} overdue</p>
      <ul className="mb-4 grid gap-2 break-words text-sm">{campaign.deliverables.map(item => <li key={item.id}>
        <strong>{item.title}</strong> · {deliverableStatus(item, reportDate)}<p>{item.result || "No result recorded."}</p>
      </li>)}</ul>
      {campaign.closed ? <p className="whitespace-pre-wrap text-sm">Closed {campaign.closed.at.slice(0, 10)}. {campaign.closed.note}</p> :
        campaign.deliverables.length ? <Edit campaign={campaign} operation="close" label="Close and lock campaign">
          <TextArea label="Closeout note, including any outstanding work" name="note" required />
          <label className="text-sm"><input type="checkbox" name="confirm close" required /> Confirm this campaign is ready to close.</label>
        </Edit> : <p className="text-sm">Add promised deliverables before closeout.</p>}
    </Card>
    <Card><SectionTitle title="Operator audit trail" />
      <ol className="grid gap-1 text-sm">{[...campaign.audit].reverse().map((entry, index) =>
        <li key={index}><time dateTime={entry.at}>{entry.at.slice(0, 16).replace("T", " ")} UTC</time> · {entry.actor} · {entry.event}
          {entry.subject && ` · ${campaign.athletes.find(athlete => athlete.id === entry.subject)?.name ?? campaign.deliverables.find(item => item.id === entry.subject)?.title ?? entry.subject}`}
          {entry.detail && ` · ${entry.detail}`}</li>)}</ol>
    </Card>
  </div>;
}
