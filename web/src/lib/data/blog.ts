import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { platformDataPath } from "@/lib/data/platform-storage";

// Blog layer — the platform as content hub (scope:
// ~/workspace/proactivity/myd1-blog-automation-scope-dec25.md).
//
// Posts live as one JSON file per post in data/blog/posts/<slug>.json,
// the same file-based pattern as data/imports and data/rosters. Draft vs
// published is a field on the post: only status "published" ever renders
// on the public /blog routes. Drafts are previewed through the
// sign-in-gated /admin/blog-preview/<slug> surface until Larenzo
// approves flipping the status.

export type BlogPostStatus = "draft" | "published";
export type BlogPostType = "signing" | "roster-drop" | "recap" | "spotlight";

export interface BlogHeroMedia {
  kind: "image" | "video-embed";
  src: string;
  // Editorial credit is REQUIRED whenever hero media is present
  // (verified linked picture + credit rule, Dec 21, 2026).
  credit: string;
}

export interface BlogShareCopy {
  facebook?: string;
  instagram?: string;
  threads?: string;
  sharedAt?: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  dek: string;
  type: BlogPostType;
  publishedAt: string;
  status: BlogPostStatus;
  body: string;
  heroMedia?: BlogHeroMedia | null;
  relatedAthletes?: string[];
  relatedSchools?: string[];
  relatedTeams?: string[];
  tags?: string[];
  share?: BlogShareCopy;
  sourceUrls?: string[];
}

const postsDir = platformDataPath("blog", "posts");

export async function getBlogPosts(): Promise<BlogPost[]> {
  let files: string[] = [];
  try {
    files = await readdir(postsDir);
  } catch {
    return [];
  }
  const posts = await Promise.all(
    files
      .filter((file) => file.endsWith(".json"))
      .map(async (file) => {
        try {
          return JSON.parse(await readFile(join(postsDir, file), "utf8")) as BlogPost;
        } catch {
          return null;
        }
      })
  );
  return posts
    .filter((post): post is BlogPost => post !== null && Boolean(post.slug))
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

export async function getPublishedBlogPosts(): Promise<BlogPost[]> {
  return (await getBlogPosts()).filter((post) => post.status === "published");
}

export async function getBlogPost(slug: string): Promise<BlogPost | null> {
  const posts = await getBlogPosts();
  return posts.find((post) => post.slug === slug) ?? null;
}

export async function getPublishedBlogPost(slug: string): Promise<BlogPost | null> {
  const post = await getBlogPost(slug);
  return post && post.status === "published" ? post : null;
}

export function formatBlogDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  }).format(new Date(value));
}
