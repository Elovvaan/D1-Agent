import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogPostView } from "@/components/blog-post-view";
import { brandConfig, publicProfileUrl } from "@/lib/domain-config";
import { getPublishedBlogPost } from "@/lib/data/blog";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedBlogPost(slug);
  if (!post) return { title: `Blog | ${brandConfig.primaryBrand}` };
  return {
    title: `${post.title} | ${brandConfig.primaryBrand}`,
    description: post.dek,
    openGraph: {
      title: `${post.title} | ${brandConfig.primaryBrand}`,
      description: post.dek,
      url: publicProfileUrl(`/blog/${post.slug}`),
      siteName: brandConfig.primaryBrand,
      type: "article"
    }
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Only published posts render publicly. Drafts 404 here and are
  // previewed through /admin/blog-preview/<slug> instead.
  const post = await getPublishedBlogPost(slug);
  if (!post) notFound();
  return <BlogPostView post={post} />;
}
