"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { OPERATOR_COOKIE, verifyOperatorSession } from "@/lib/data/operator-session";
import { saveCoverageAgentDraft } from "@/lib/services/coverage-agent-service";

function field(form: FormData, name: string, max: number, required = false) {
  const raw = form.get(name);
  const text = typeof raw === "string" ? raw.trim() : "";
  if (required && !text) return "";
  return text.slice(0, max);
}

export async function generateCoverageDraft(form: FormData) {
  const cookieStore = await cookies();
  if (!verifyOperatorSession(cookieStore.get(OPERATOR_COOKIE)?.value)) {
    redirect("/operations/coverage-agent?error=operator");
  }

  const athlete = field(form, "athlete", 120, true);
  const school = field(form, "school", 120);
  const sport = field(form, "sport", 80, true);
  const matchup = field(form, "matchup", 160);
  const verifiedFacts = field(form, "verifiedFacts", 5000, true);
  const angle = field(form, "angle", 500);
  if (!athlete || !sport || !verifiedFacts) {
    redirect("/operations/coverage-agent?error=required");
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) redirect("/operations/coverage-agent?error=setup");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-6.3-astra",
      instructions: [
        "You are the MYD1 Sports coverage desk assistant.",
        "Create a concise game recap draft and a separate social caption from the provided facts.",
        "Use only supplied facts. Never invent statistics, quotes, results, rankings, awards, recruiting interest, or athlete details.",
        "If facts are insufficient, say what needs verification instead of filling gaps.",
        "Keep the tone direct, respectful, and suitable for a high-school sports audience.",
        "Do not select or rank athletes for First Team or Second Team. Do not publish or claim that anything is approved.",
        "Return plain text with these headings: GAME RECAP, SOCIAL CAPTION, FACTS TO VERIFY."
      ].join(" "),
      input: [
        "Athlete: " + athlete,
        "School: " + (school || "Not supplied"),
        "Sport: " + sport,
        "Matchup or event: " + (matchup || "Not supplied"),
        "Requested angle: " + (angle || "Straight game coverage"),
        "Confirmed facts from the operator: " + verifiedFacts
      ].join("\n"),
      max_output_tokens: 1000,
    }),
    signal: AbortSignal.timeout(45000),
    cache: "no-store",
  }).catch(() => null);

  if (!response?.ok) {
    redirect("/operations/coverage-agent?error=agent");
  }

  const payload = await response.json().catch(() => ({})) as { output_text?: unknown; output?: Array<{ content?: Array<{ type?: string; text?: string }> }> };
  const outputText = typeof payload.output_text === "string" ? payload.output_text : (payload.output ?? []).flatMap((item) => item.content ?? []).filter((item) => item.type === "output_text" && typeof item.text === "string").map((item) => item.text).join("\\n");
  const generatedCopy = outputText.trim();
  if (!generatedCopy) redirect("/operations/coverage-agent?error=empty");

  await saveCoverageAgentDraft({ athlete, school, sport, matchup, verifiedFacts, angle, generatedCopy });
  revalidatePath("/operations/coverage-agent");
  revalidatePath("/operations/agent-activity");
  redirect("/operations/coverage-agent?created=" + randomUUID());
}
