import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import { PublicSiteShell } from "@/components/public-site-shell";
import { formatBlogDate, type BlogPost } from "@/lib/data/blog";
import { getDirectoryGraph } from "@/lib/data/directory-graph";

// Minimal, safe Markdown rendering for post bodies: paragraphs, ## / ###
// headings, "- " bullet lists, **bold**, *italic*, and [text](url) links.
// Everything renders as React nodes (never dangerouslySetInnerHTML), so
// post copy cannot inject markup.
function renderInline(text: string, keyPrefix: string) {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)\s]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${i++}`;
    if (token.startsWith("**")) nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith("*")) nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    else {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        nodes.push(href.startsWith("/") ? <Link className="font-bold text-[#1B3FA0] underline" href={href} key={key}>{label}</Link> : <a className="font-bold text-[#1B3FA0] underline" href={href} key={key} rel="noreferrer" target="_blank">{label}</a>);
      } else nodes.push(token);
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

export function BlogBody({ body }: { body: string }) {
  const blocks = body.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  return (
    <div className="space-y-5">
      {blocks.map((block, index) => {
        if (block.startsWith("### ")) return <h3 className="text-xl font-black text-[#0A1A3F]" key={index}>{renderInline(block.slice(4), `h3-${index}`)}</h3>;
        if (block.startsWith("## ")) return <h2 className="text-2xl font-black text-[#0A1A3F]" key={index}>{renderInline(block.slice(3), `h2-${index}`)}</h2>;
        const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
        if (lines.length > 0 && lines.every((line) => line.startsWith("- "))) {
          return (
            <ul className="list-disc space-y-2 pl-6 text-[17px] font-medium leading-8 text-[#2A3550]" key={index}>
              {lines.map((line, lineIndex) => <li key={lineIndex}>{renderInline(line.slice(2), `li-${index}-${lineIndex}`)}</li>)}
            </ul>
          );
        }
        return <p className="text-[17px] font-medium leading-8 text-[#2A3550]" key={index}>{renderInline(block, `p-${index}`)}</p>;
      })}
    </div>
  );
}

const typeLabels: Record<BlogPost["type"], string> = {
  signing: "Signing",
  "roster-drop": "Roster Drop",
  recap: "Recap",
  spotlight: "Spotlight"
};

export function BlogPostView({ post, preview = false }: { post: BlogPost; preview?: boolean }) {
  const graph = getDirectoryGraph();
  const nodeName = (id: string) => graph.nodes.find((node) => node.id === id)?.name ?? id;
  const related = [
    ...(post.relatedAthletes ?? []).map((id) => ({ href: `/athletes/${id}`, label: nodeName(id), kind: "Athlete" })),
    ...(post.relatedSchools ?? []).map((id) => ({ href: `/directory/school/${id}`, label: nodeName(id), kind: "School" })),
    ...(post.relatedTeams ?? []).map((id) => ({ href: `/directory/team/${id}`, label: nodeName(id), kind: "Team" }))
  ];

  return (
    <PublicSiteShell>
      <article className="bg-white px-4 py-12 text-[#0A1A3F] sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl">
          {preview ? (
            <div className="mb-8 rounded-2xl border border-[#F2C200]/60 bg-[#F2C200]/15 px-5 py-4 text-sm font-bold text-[#6B5300]">
              Draft preview — this post is <span className="font-black">not public</span>. It appears on /blog only after its status is flipped to “published”.
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-3 text-xs font-black uppercase tracking-[0.18em]">
            <span className="rounded-full bg-[#0A1A3F] px-3 py-1 text-[#F2C200]">{typeLabels[post.type]}</span>
            <span className="text-[#66718F]">{formatBlogDate(post.publishedAt)}</span>
          </div>
          <h1 className="mt-5 text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl">{post.title}</h1>
          <p className="mt-4 text-lg font-semibold leading-8 text-[#44507A]">{post.dek}</p>

          {post.heroMedia ? (
            <figure className="mt-8">
              {post.heroMedia.kind === "video-embed" ? (
                <div className="aspect-video w-full overflow-hidden rounded-[24px] border border-[#DDE3EC]">
                  <iframe allowFullScreen className="h-full w-full" src={post.heroMedia.src} title={post.title} />
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img alt={post.title} className="w-full rounded-[24px] border border-[#DDE3EC] object-cover" src={post.heroMedia.src} />
              )}
              <figcaption className="mt-2 text-xs font-semibold text-[#66718F]">Credit: {post.heroMedia.credit}</figcaption>
            </figure>
          ) : null}

          <div className="mt-9">
            <BlogBody body={post.body} />
          </div>

          {related.length ? (
            <div className="mt-12 border-t border-[#DDE3EC] pt-8">
              <div className="text-xs font-black uppercase tracking-[0.22em] text-[#66718F]">On MYD1</div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {related.map((item) => (
                  <Link className="group flex items-center justify-between rounded-2xl border border-[#DDE3EC] bg-white px-5 py-4 shadow-[0_14px_35px_rgba(10,26,63,0.05)]" href={item.href} key={item.href}>
                    <span>
                      <span className="block text-[11px] font-black uppercase tracking-[0.18em] text-[#1B3FA0]">{item.kind}</span>
                      <span className="mt-1 block font-black">{item.label}</span>
                    </span>
                    <ArrowRight className="text-[#1B3FA0] transition group-hover:translate-x-1" size={18} />
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {(post.sourceUrls ?? []).length ? (
            <div className="mt-10 border-t border-[#DDE3EC] pt-6">
              <div className="text-xs font-black uppercase tracking-[0.22em] text-[#66718F]">Sources</div>
              <ul className="mt-3 space-y-2">
                {post.sourceUrls!.map((url) => (
                  <li key={url}>
                    <a className="inline-flex items-center gap-2 break-all text-sm font-bold text-[#1B3FA0] underline" href={url} rel="noreferrer" target="_blank">
                      <ExternalLink size={14} /> {url.replace(/^https?:\/\//, "")}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="mt-12 text-center text-sm font-black uppercase tracking-[0.24em] text-[#0A1A3F]">Before they go pro.</p>
        </div>
      </article>
    </PublicSiteShell>
  );
}
