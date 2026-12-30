import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowLeft, Bot, FileText, ShieldCheck } from "lucide-react";
import { signInOperator } from "../actions";
import { generateCoverageDraft } from "@/app/actions/coverage-agent-actions";
import { listCoverageAgentDrafts } from "@/lib/services/coverage-agent-service";
import { OPERATOR_COOKIE, verifyOperatorSession } from "@/lib/data/operator-session";

function UnlockPanel() {
  return <main className="min-h-screen bg-[#061331] px-6 py-10 text-white"><div className="mx-auto max-w-xl rounded-[34px] border border-white/10 bg-[#0A1A3F] p-6"><p className="text-xs font-black uppercase tracking-[0.24em] text-[#F2C200]">MyD1 Private Back Window</p><h1 className="mt-3 text-4xl font-black">Unlock Coverage Agent</h1><form action={signInOperator} className="mt-6 grid gap-3"><input className="min-h-12 rounded-2xl bg-white px-4 text-sm font-black text-[#061331] outline-none" name="accessCode" placeholder="Operator access code" type="password" /><button className="min-h-12 rounded-2xl bg-[#F2C200] px-5 text-sm font-black text-[#061331]" type="submit">Unlock Operations</button></form></div></main>;
}

function Input({ label, name, required = false, placeholder = "" }: { label: string; name: string; required?: boolean; placeholder?: string }) {
  return <label className="grid gap-2 text-sm font-black text-white"><span>{label}</span><input name={name} required={required} placeholder={placeholder} className="min-h-12 rounded-2xl bg-white px-4 text-sm font-semibold text-[#061331] outline-none" /></label>;
}
function TextArea({ label, name, required = false, placeholder = "" }: { label: string; name: string; required?: boolean; placeholder?: string }) {
  return <label className="grid gap-2 text-sm font-black text-white"><span>{label}</span><textarea name={name} required={required} placeholder={placeholder} className="min-h-28 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-[#061331] outline-none" /></label>;
}

const messages: Record<string, string> = {
  operator: "Your Operations session expired. Unlock it again to continue.",
  required: "Enter the athlete, sport, and confirmed facts before generating a draft.",
  setup: "Add OPENAI_API_KEY to the server environment to turn on draft generation.",
  agent: "The AI request did not complete. Check the server key, model access, and connection.",
  empty: "The AI returned no draft. Try again with more confirmed detail.",
};

export default async function CoverageAgentPage({ searchParams }: { searchParams?: Promise<{ error?: string; created?: string }> }) {
  const params = searchParams ? await searchParams : {};
  const cookieStore = await cookies();
  if (!verifyOperatorSession(cookieStore.get(OPERATOR_COOKIE)?.value)) return <UnlockPanel />;
  const drafts = listCoverageAgentDrafts();

  return <main className="min-h-screen bg-[#061331] px-4 py-6 text-white sm:px-6 lg:px-8"><div className="mx-auto max-w-[1500px]">
    <header className="rounded-[30px] border border-white/10 bg-[#0A1A3F] p-5">
      <Link href="/operations" className="inline-flex items-center gap-2 text-sm font-black text-[#CAD7FF]"><ArrowLeft size={16} /> Back to Operations</Link>
      <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"><div><p className="text-xs font-black uppercase tracking-[0.24em] text-[#F2C200]">MYD1 Coverage Agent</p><h1 className="mt-2 text-4xl font-black">Turn confirmed notes into coverage drafts</h1><p className="mt-2 max-w-3xl text-sm font-semibold leading-6 text-[#CAD7FF]">Build a recap and social caption from facts you provide. Every result stays in Operations for your review.</p></div><div className="flex gap-2"><Link href="/operations/agent-activity" className="rounded-2xl border border-white/10 bg-white/[0.08] px-4 py-3 text-sm font-black">Agent activity</Link><Link href="/operations/ai-builder" className="rounded-2xl bg-[#F2C200] px-4 py-3 text-sm font-black text-[#061331]">AI Builder</Link></div></div>
      {params.error ? <p role="alert" className="mt-4 rounded-2xl border border-[#F2C200]/30 bg-[#F2C200]/10 px-4 py-3 text-sm font-bold text-[#FFE27A]">{messages[params.error] || "Could not generate the draft."}</p> : null}
      {params.created ? <p className="mt-4 rounded-2xl border border-[#8CFF00]/30 bg-[#8CFF00]/10 px-4 py-3 text-sm font-bold text-[#8CFF00]">Draft created and saved for review.</p> : null}
    </header>

    <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <form action={generateCoverageDraft} className="rounded-[30px] border border-white/12 bg-[#071A43] p-5">
        <div className="flex items-center gap-3"><Bot className="text-[#F2C200]" /><div><h2 className="text-2xl font-black">Create coverage draft</h2><p className="text-sm font-semibold text-[#9DB5FF]">AI-generated text uses only the facts entered below.</p></div></div>
        <div className="mt-5 grid gap-4 md:grid-cols-2"><Input label="Athlete" name="athlete" required placeholder="Athlete name" /><Input label="School" name="school" placeholder="School name" /><Input label="Sport" name="sport" required placeholder="Football" /><Input label="Matchup or event" name="matchup" placeholder="School vs. opponent / event" /></div>
        <div className="mt-4 grid gap-4"><TextArea label="Confirmed facts" name="verifiedFacts" required placeholder="Paste verified score, stats, play details, and source notes. Leave out anything you have not confirmed." /><TextArea label="Coverage angle (optional)" name="angle" placeholder="Example: focus on the athlete's role in the team's win." /></div>
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.05] p-4 text-sm font-semibold leading-6 text-[#CAD7FF]"><ShieldCheck size={19} className="mt-0.5 shrink-0 text-[#F2C200]" /><p>Draft only. The agent does not publish, select First Team or Second Team, or add facts that were not provided.</p></div>
        <button className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#F2C200] px-5 text-sm font-black text-[#061331]" type="submit"><FileText size={17} /> Generate draft for review</button>
      </form>
      <aside className="rounded-[30px] border border-white/12 bg-white/[0.06] p-5"><h2 className="text-xl font-black">What this first agent does</h2><div className="mt-4 grid gap-3 text-sm font-semibold leading-6 text-[#CAD7FF]"><p className="rounded-2xl bg-[#071A43] p-4">Creates a game recap, social caption, and facts-to-verify list.</p><p className="rounded-2xl bg-[#071A43] p-4">Saves each draft in local Operations storage.</p><p className="rounded-2xl bg-[#071A43] p-4">Keeps season honors independent from postseason Position Bowl results.</p><p className="rounded-2xl border border-[#F2C200]/20 bg-[#F2C200]/[0.06] p-4 text-[#FFE27A]">Set OPENAI_API_KEY on the server before draft generation is available.</p></div></aside>
    </section>

    <section className="mt-6"><div className="mb-3 flex items-end justify-between"><div><p className="text-xs font-black uppercase tracking-[0.22em] text-[#F2C200]">Review queue</p><h2 className="mt-1 text-2xl font-black">Saved coverage drafts</h2></div><span className="rounded-full bg-white/10 px-3 py-1 text-xs font-black">{drafts.length} drafts</span></div>
      {drafts.length ? <div className="grid gap-4 lg:grid-cols-2">{drafts.slice(0, 30).map((draft) => <article key={draft.id} className="rounded-[26px] border border-white/10 bg-[#0A1A3F] p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-black">{draft.athlete}{draft.school ? " · " + draft.school : ""}</h3><p className="mt-1 text-xs font-bold text-[#9DB5FF]">{draft.sport}{draft.matchup ? " · " + draft.matchup : ""}</p></div><span className="rounded-full border border-[#F2C200]/30 bg-[#F2C200]/10 px-3 py-1 text-[10px] font-black uppercase text-[#FFE27A]">Needs review</span></div><pre className="mt-4 whitespace-pre-wrap rounded-2xl bg-[#061331] p-4 text-sm leading-6 text-[#E5ECFF]">{draft.generatedCopy}</pre><p className="mt-3 text-[11px] font-semibold text-[#9DB5FF]">Created {new Date(draft.createdAt).toLocaleString("en-US", { timeZone: "America/Denver" })}</p></article>)}</div> : <div className="rounded-[26px] border border-white/10 bg-[#0A1A3F] p-5 text-sm font-semibold text-[#CAD7FF]">No drafts yet. Add confirmed game details to create the first one.</div>}
    </section>
  </div></main>;
}
