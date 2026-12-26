import { Badge, Button, Card, PageHeader, SectionTitle } from "@/components/design-system";
import { athleteTypes, listCampaigns } from "@/lib/data/athlete-campaigns";
import { requireCampaignOperator } from "./access";
import { saveCampaignBrief } from "./actions";
import { dollars, fields, Input, Notice, Select, TextArea } from "./fields";

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireCampaignOperator();
  const { error } = await searchParams;
  let campaigns;
  try { campaigns = listCampaigns(); }
  catch { return <Notice error="Campaign storage could not be read. Check the local MYD1 data directory." />; }
  return <>
    <PageHeader eyebrow="MYD1 Operations" title="Athlete Campaigns" description="Manage sponsor briefs, athlete participation, production, and closeout." />
    <Notice error={error} />
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card>
        <SectionTitle title="Campaigns" />
        {campaigns.length ? <ul className="grid gap-3">
          {campaigns.map(campaign => <li key={campaign.id} className="rounded-xl border border-[#DDE3EC] p-3">
            <div className="flex flex-wrap items-start justify-between gap-2"><strong>{campaign.name}</strong><Badge>{campaign.closed ? "Closed" : "Open"}</Badge></div>
            <p className="my-2 text-sm">{campaign.sponsor} · {campaign.start} to {campaign.end} · {dollars(campaign.budgetCents)}</p>
            <Button href={`/operations/campaigns/${campaign.id}`} variant="secondary">Open workboard</Button>
          </li>)}
        </ul> : <p className="text-sm">Create a sponsor brief to start your first campaign.</p>}
      </Card>
      <Card>
        <SectionTitle title="Create a campaign" />
        <form action={saveCampaignBrief} className="grid gap-3">
          <div className={fields}>
            <Input label="Campaign name" name="name" required max={120} />
            <Input label="Sponsor or business" name="sponsor" required max={120} />
            <Input label="Sponsor package name" name="package name" max={120} />
            <Input label="Start date" name="start" type="date" required />
            <Input label="End date" name="end" type="date" required />
            <Input label="Sponsor budget (USD)" name="budget" max={16} />
            <Input label="Public product or service" name="product" required max={500} />
            <Input label="Target audience" name="audience" required max={400} />
            <Select label="Requested athlete type" name="athlete type" values={athleteTypes} />
            <Input label="Requested location" name="location" max={120} />
            <Input label="Requested sport" name="sport" max={100} />
          </div>
          <TextArea label="Campaign goal" name="goal" required />
          <TextArea label="MYD1 production scope" name="scope" required />
          <div><Button>Create campaign</Button></div>
        </form>
      </Card>
    </div>
  </>;
}
