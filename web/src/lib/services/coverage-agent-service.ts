import "server-only";
import { randomUUID } from "node:crypto";
import { appendUserState, readJsonSync, userStatePath } from "@/lib/data/platform-storage";

export type CoverageAgentDraft = {
  id: string;
  athlete: string;
  school: string;
  sport: string;
  matchup: string;
  verifiedFacts: string;
  angle: string;
  generatedCopy: string;
  status: "needs_review";
  createdAt: string;
};

const FILE = "coverage-agent-drafts.json";

export function listCoverageAgentDrafts() {
  return readJsonSync<{ items?: CoverageAgentDraft[] }>(userStatePath(FILE), { items: [] }).items ?? [];
}

export async function saveCoverageAgentDraft(input: Omit<CoverageAgentDraft, "id" | "status" | "createdAt">) {
  const draft: CoverageAgentDraft = {
    ...input,
    id: "coverage-draft-" + randomUUID(),
    status: "needs_review",
    createdAt: new Date().toISOString(),
  };
  await appendUserState(FILE, draft, 500);
  return draft;
}
