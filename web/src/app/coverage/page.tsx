import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge, Button, Card, PageHeader } from "@/components/design-system";
import { PublicSiteShell } from "@/components/public-site-shell";
import { getPublicCoverage, type PublicCoverage } from "@/lib/data/growth-coverage";

export const dynamic = "force-dynamic";
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ story?: string }> }): Promise<Metadata> {
  const { story } = await searchParams;
  const item = story ? getPublicCoverage().find(coverage => coverage.id === story) : undefined;
  if (!item) return { title: "School and Athlete Coverage | MYD1" };
  const title = item.title + " | MYD1";
  const description = item.summary.slice(0, 160);
  return { title, description, openGraph: { title, description } };
}

function Story({ item, detail }: { item: PublicCoverage; detail: boolean }) {
  return <Card className="grid min-w-0 gap-3 break-words">
    <div className="flex flex-wrap gap-2"><Badge>{item.kind}</Badge>{item.sponsor && <Badge tone="yellow">Sponsored by {item.sponsor}</Badge>}</div>
    {detail ? <h1 className="text-3xl font-black">{item.title}</h1> :
      <h2 className="text-xl font-black"><Link href={`/coverage?story=${item.id}`}>{item.title}</Link></h2>}
    <p className="text-sm text-[#66718F]">{[item.school, item.sport, item.season, item.game].filter(Boolean).join(" · ")}</p>
    <p className="whitespace-pre-wrap text-sm leading-6">{item.summary}</p>
    <div className="flex flex-wrap gap-2">
      <Button href={item.sourceUrl} variant="primary">Open approved media</Button>
      <Button href={`/athletes/${encodeURIComponent(item.athleteId)}`} variant="secondary">{item.athlete}’s profile</Button>
      <Button href={`/coverage?school=${encodeURIComponent(item.schoolId)}`} variant="secondary">School coverage</Button>
      {item.gameId && <Button href={`/games/${encodeURIComponent(item.gameId)}`} variant="secondary">Game page</Button>}
    </div>
  </Card>;
}

export default async function CoveragePage({ searchParams }: { searchParams: Promise<{
  school?: string; athlete?: string; sport?: string; season?: string; game?: string; gameId?: string; story?: string;
}> }) {
  const params = await searchParams;
  const records = getPublicCoverage();
  const story = params.story ? records.find(item => item.id === params.story) : undefined;
  if (params.story && !story) notFound();
  const filters = { sport: params.sport, season: params.season, game: params.game };
  const matches = records.filter(item => (!params.athlete || item.athleteId === params.athlete) &&
    (!params.gameId || item.gameId === params.gameId) &&
    (!params.school || item.schoolId === params.school) &&
    (!filters.sport || item.sport.toLowerCase() === filters.sport.toLowerCase()) &&
    (!filters.season || item.season.toLowerCase() === filters.season.toLowerCase()) &&
    (!filters.game || item.game.toLowerCase().includes(filters.game.slice(0, 160).toLowerCase())));
  return <PublicSiteShell>
    <div className="mx-auto grid max-w-6xl gap-5 px-4 py-10 sm:px-6">
      {story ? <>
        <Link href="/coverage" className="text-sm font-bold text-[#1B3FA0]">All coverage</Link>
        <Story item={story} detail />
      </> : <>
        <PageHeader eyebrow="MYD1 Sports" title="School and athlete coverage" description="Game recaps, athlete features, and highlight reels." />
        <form className="grid gap-3 sm:grid-cols-4">
          {params.athlete && <input type="hidden" name="athlete" value={params.athlete} />}
          {params.gameId && <input type="hidden" name="gameId" value={params.gameId} />}
          <label className="grid gap-1 text-sm font-bold">School<select name="school" className="min-h-10 rounded-lg border p-2" defaultValue={params.school || ""}>
            <option value="">All schools</option>
            {[...new Map(records.map(item => [item.schoolId, item.school]))].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          {(["sport", "season"] as const).map(key => <label key={key} className="grid gap-1 text-sm font-bold capitalize">{key}
            <select name={key} defaultValue={filters[key] || ""} className="min-h-10 rounded-lg border p-2">
              <option value="">{key === "sport" ? "All sports" : "All seasons"}</option>
              {[...new Set(records.map(item => item[key]))].sort().map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>)}
          <label className="grid gap-1 text-sm font-bold">Game<input className="min-h-10 rounded-lg border p-2" name="game" defaultValue={params.game} maxLength={160} /></label>
          <div><Button>Filter coverage</Button></div>
        </form>
        {matches.length ? <div className="grid gap-4 md:grid-cols-2">
          {matches.map(item => <Story key={item.id} item={item} detail={false} />)}
        </div> : <Card><p className="text-sm">No published coverage matches these filters.</p></Card>}
      </>}
    </div>
  </PublicSiteShell>;
}
