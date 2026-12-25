import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicSiteShell } from "@/components/public-site-shell";
import { formatBlogDate, getPublishedBlogPosts } from "@/lib/data/blog";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Blog | MyD1",
  description: "Signing news, roster drops, game recaps, and player spotlights from MyD1 — before they go pro, we cover the journey."
};

const typeLabels: Record<string, string> = {
  signing: "Signing",
  "roster-drop": "Roster Drop",
  recap: "Recap",
  spotlight: "Spotlight"
};

export default async function BlogIndexPage() {
  const posts = await getPublishedBlogPosts();
  return (
    <PublicSiteShell variant="dark">
      <section className="relative overflow-hidden bg-[#061331] text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_30%,rgba(27,63,160,0.7),transparent_35%),linear-gradient(135deg,#061331,#08245B_56%,#061331)]" />
        <div className="relative mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-8">
          <div className="text-xs font-black uppercase tracking-[0.28em] text-[#F2C200]">The MyD1 Blog</div>
          <h1 className="mt-5 max-w-3xl text-5xl font-black leading-[0.98] tracking-tight sm:text-6xl">
            The journey, <span className="text-[#F2C200]">in writing.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-sm font-semibold leading-7 text-[#DCE7FF]">
            Signing news, roster drops, game recaps, and player spotlights — published here first, on the platform, then shared out. Before they go pro, we cover the journey.
          </p>
        </div>
      </section>
      <section className="bg-white px-4 py-14 text-[#0A1A3F] sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1440px]">
          {posts.length === 0 ? (
            <div className="rounded-[28px] border border-[#DDE3EC] bg-white p-10 text-center shadow-[0_20px_55px_rgba(10,26,63,0.06)]">
              <div className="text-2xl font-black">Stories are on the way.</div>
              <p className="mx-auto mt-3 max-w-xl text-sm font-semibold leading-7 text-[#66718F]">
                The first MyD1 stories are being prepared from the same verified records that power the directory. When they publish, they will live here — start with the athletes already on the platform.
              </p>
              <Link className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#F2C200] px-5 py-2 text-sm font-black text-[#0A1A3F] shadow-[0_14px_28px_rgba(242,194,0,0.25)]" href="/search">
                Search the Directory <ArrowRight size={16} />
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <Link className="group flex flex-col rounded-[28px] border border-[#DDE3EC] bg-white p-6 shadow-[0_20px_55px_rgba(10,26,63,0.06)]" href={`/blog/${post.slug}`} key={post.slug}>
                  <div className="flex items-center gap-3 text-[11px] font-black uppercase tracking-[0.18em]">
                    <span className="rounded-full bg-[#0A1A3F] px-3 py-1 text-[#F2C200]">{typeLabels[post.type] ?? post.type}</span>
                    <span className="text-[#66718F]">{formatBlogDate(post.publishedAt)}</span>
                  </div>
                  <h2 className="mt-4 text-2xl font-black leading-tight">{post.title}</h2>
                  <p className="mt-3 flex-1 text-sm font-semibold leading-7 text-[#44507A]">{post.dek}</p>
                  <span className="mt-5 inline-flex items-center gap-2 text-sm font-black text-[#1B3FA0]">
                    Read the story <ArrowRight className="transition group-hover:translate-x-1" size={16} />
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </PublicSiteShell>
  );
}
