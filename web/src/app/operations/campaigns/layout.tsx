import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Athlete Campaigns | MYD1", robots: { index: false, follow: false } };

export default function CampaignLayout({ children }: { children: React.ReactNode }) {
  return <main className="min-h-screen bg-[#F5F7FB] px-4 py-8 text-[#0A1A3F] sm:px-6">
    <div className="mx-auto max-w-6xl">
      <nav aria-label="Campaigns navigation" className="mb-5 flex flex-wrap gap-4 text-sm font-black text-[#1B3FA0]">
        <Link href="/operations">Operations</Link>
        <Link href="/operations/campaigns">Athlete Campaigns</Link>
      </nav>
      {children}
    </div>
  </main>;
}
