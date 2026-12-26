import "server-only";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { platformDataPath } from "./platform-storage";
import { getDirectoryGraph } from "./directory-graph";

export const athleteTypes = ["unknown", "high school", "college", "other"] as const;
export const reviewStatuses = ["pending", "recorded", "not applicable"] as const;
export const invitationStatuses = ["invited", "accepted", "declined"] as const;
export const stages = ["assigned", "scheduled", "in production", "ready for approval", "published", "completed"] as const;
export const paymentStatuses = ["not recorded", "agreed", "reported paid", "disputed"] as const;
type AthleteType = typeof athleteTypes[number];
type Review = typeof reviewStatuses[number];
type Stage = typeof stages[number];

type Payment = { amountCents: number | null; status: typeof paymentStatuses[number]; reference: string; method: string };
type Candidate = { id: string; name: string; school: string; sport: string; position: string; location: string; sourceUrl?: string };
export type CampaignAthlete = Candidate & {
  invitation: typeof invitationStatuses[number]; respondedAt?: string;
  type: AthleteType; age: "unknown" | "minor" | "adult";
  work: string; start: string; end: string;
  guardian?: { name: string; date: string; recordedAt: string };
  agreement: Review; imageUse: Review; permission: string;
  disclosure: Review; disclosureChannel: string; marks: Review;
  myd1Gear: boolean; excludeSchoolMarks: boolean; creativeNotes: string;
  nil: Payment;
};
export type Deliverable = {
  id: string; athleteId: string; title: string; due: string; stage: Stage;
  media: string; evidence: string; result: string; completedAt?: string;
};
export type AthleteCampaign = {
  id: string; name: string; sponsor: string; goal: string; product: string; packageName?: string;
  start: string; end: string; budgetCents: number | null;
  audience: string; requestedType: AthleteType; location: string; sport: string; scope: string;
  myd1Fee: Payment;
  athletes: CampaignAthlete[];
  deliverables: Deliverable[];
  createdAt: string;
  closed?: { at: string; note: string };
  audit: Array<{ at: string; event: string; subject?: string; detail?: string; actor: "MYD1 Operator" }>;
};

export class CampaignInputError extends Error {}
const unavailable = () => new CampaignInputError("Campaign storage is unavailable. Use the local Operator on a writable data drive.");
const directory = () => platformDataPath("user-state", "athlete-campaigns");
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const emptyPayment = (): Payment => ({ amountCents: null, status: "not recorded", reference: "", method: "" });
const now = () => new Date().toISOString();
const fileFor = (id: string) => join(directory(), id + ".json");

export function readCampaign(id: string): AthleteCampaign | null {
  if (!uuid.test(id)) return null;
  try { return JSON.parse(readFileSync(fileFor(id), "utf8")) as AthleteCampaign; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw unavailable();
  }
}

export function listCampaigns() {
  try {
    return readdirSync(directory())
      .filter(file => file.endsWith(".json"))
      .map(file => readCampaign(file.slice(0, -5)))
      .filter((campaign): campaign is AthleteCampaign => campaign !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw unavailable();
  }
}

function persist(campaign: AthleteCampaign) {
  const temporary = join(directory(), campaign.id + "." + randomUUID() + ".new");
  try {
    writeFileSync(temporary, JSON.stringify(campaign, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    renameSync(temporary, fileFor(campaign.id));
  } catch {
    try { unlinkSync(temporary); } catch {}
    throw unavailable();
  }
}

function audit(campaign: AthleteCampaign, event: string, subject?: string, detail?: string) {
  campaign.audit.push({ at: now(), event, subject, detail, actor: "MYD1 Operator" });
}

function text(form: FormData, field: string, label: string, max = 2000, required = false) {
  const raw = form.get(field);
  const value = typeof raw === "string" ? raw.trim() : "";
  if ((required && !value) || value.length > max) throw new CampaignInputError(`Enter ${label} (up to ${max} characters).`);
  return value;
}

function choice<T extends string>(form: FormData, key: string, options: readonly T[]): T {
  const value = form.get(key);
  if (typeof value !== "string" || !options.includes(value as T)) throw new CampaignInputError(`Choose a valid ${key}.`);
  return value as T;
}

function date(form: FormData, key: string, required = true) {
  const value = text(form, key, key, 10, required);
  if (!value) return "";
  const time = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(time.valueOf()) || time.toISOString().slice(0, 10) !== value) {
    throw new CampaignInputError(`Enter a valid date for ${key}.`);
  }
  return value;
}

function money(form: FormData, key: string) {
  const value = text(form, key, key, 16);
  if (!value) return null;
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(value)) throw new CampaignInputError("Enter a nonnegative USD amount with up to two decimal places.");
  return Math.round(Number(value) * 100);
}

function payment(form: FormData): Payment {
  const amountCents = money(form, "amount");
  const status = choice(form, "payment status", paymentStatuses);
  const reference = text(form, "reference", "payment reference", 150);
  const method = text(form, "method", "payment method", 100);
  if (status !== "not recorded" && amountCents === null) throw new CampaignInputError("Enter the recorded amount.");
  if (status === "reported paid" && (!reference || !method)) throw new CampaignInputError("Enter a method and reference for a reported payment.");
  return { amountCents, status, reference, method };
}

function link(form: FormData, field: string) {
  const value = text(form, field, field + " URL", 2000);
  if (!value) return "";
  if (/^\/coverage\?story=[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)) return value;
  if (/^\/(?:media|api\/uploads|state-profiles\/assets)\/[a-zA-Z0-9_./%-]+$/.test(value) && !value.includes("..") && !value.includes("%")) return value;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {}
  throw new CampaignInputError("Use an HTTPS evidence or media link, or a supported local Media path.");
}

export function candidates() {
  return getDirectoryGraph().nodes.filter(node => node.type === "player").map(node => {
    const field = (...keys: string[]) => keys.map(key => node.fields.find(item => item.name === key)?.value).find(Boolean) ?? "";
    const sourceUrl = node.sourceUrl?.startsWith("https://") ? node.sourceUrl : undefined;
    return { id: node.id, name: node.name, school: field("schoolName", "teamName"),
      sport: field("sport"), position: field("position"), location: field("state", "city") || node.detail, sourceUrl };
  });
}

export function matchCandidates(campaign: AthleteCampaign, query = "") {
  const normalize = (value: string) => value.trim().toLowerCase();
  const matches = (value: string, term: string) => Boolean(term.trim() && normalize(value).includes(normalize(term)));
  const linked = new Set(campaign.athletes.map(athlete => athlete.id));
  return candidates().filter(candidate => !linked.has(candidate.id) &&
    (!query.trim() || matches([candidate.name, candidate.school, candidate.sport, candidate.location].join(" "), query)))
    .map(candidate => {
      const reasons = [
        matches(candidate.sport, campaign.sport) ? "Roster sport: " + candidate.sport : "",
        matches(candidate.location, campaign.location) ? "Roster location matches: " + campaign.location : "",
        query.trim() ? "Matches your directory search" : "",
      ].filter(Boolean);
      return { ...candidate, reasons };
    })
    .filter(candidate => candidate.reasons.length > 0)
    .sort((a, b) => b.reasons.length - a.reasons.length || a.name.localeCompare(b.name))
    .slice(0, 25);
}

export function createCampaign(form: FormData) {
  const start = date(form, "start"), end = date(form, "end");
  if (start > end) throw new CampaignInputError("The campaign end must be on or after its start.");
  const campaign: AthleteCampaign = {
    id: randomUUID(), createdAt: now(),
    name: text(form, "name", "a campaign name", 120, true),
    sponsor: text(form, "sponsor", "a sponsor or business", 120, true),
    packageName: text(form, "package name", "the sponsor package name", 120),
    goal: text(form, "goal", "a campaign goal", 2000, true),
    product: text(form, "product", "the public product or service", 500, true),
    start, end, budgetCents: money(form, "budget"),
    audience: text(form, "audience", "a target audience", 400, true),
    requestedType: choice(form, "athlete type", athleteTypes),
    location: text(form, "location", "the requested location", 120),
    sport: text(form, "sport", "a requested sport", 100),
    scope: text(form, "scope", "the MYD1 production scope", 2000, true),
    myd1Fee: emptyPayment(), athletes: [], deliverables: [], audit: [],
  };
  try { mkdirSync(directory(), { recursive: true, mode: 0o700 }); } catch { throw unavailable(); }
  audit(campaign, "Created campaign");
  persist(campaign);
  return campaign;
}

export function productionReady(athlete: CampaignAthlete) {
  return athlete.invitation === "accepted" && Boolean(athlete.work && athlete.start && athlete.end) &&
    athlete.age !== "unknown" && athlete.type !== "unknown" &&
    (athlete.age !== "minor" || Boolean(athlete.guardian)) &&
    athlete.agreement === "recorded" && athlete.imageUse === "recorded" &&
    !!athlete.permission && athlete.disclosure !== "pending" && athlete.marks !== "pending";
}

export function updateCampaign(id: string, form: FormData) {
  if (!uuid.test(id)) throw new CampaignInputError("Campaign not found.");
  const lock = join(directory(), id + ".lock");
  try { mkdirSync(lock); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new CampaignInputError("Another edit is in progress. Refresh and retry.");
    throw unavailable();
  }
  try {
    const campaign = readCampaign(id);
    if (!campaign) throw new CampaignInputError("Campaign not found.");
    if (campaign.closed) throw new CampaignInputError("This campaign is closed.");
    if (form.get("revision") !== String(campaign.audit.length)) throw new CampaignInputError("This campaign changed. Review the latest version and retry.");
    const operation = form.get("operation");
    const athleteId = form.get("athleteId");
    const athlete = campaign.athletes.find(item => item.id === athleteId);
    switch (operation) {
      case "add-athlete": {
        if (athlete) throw new CampaignInputError("That athlete is already in this campaign.");
        const candidate = candidates().find(item => item.id === athleteId);
        if (!candidate) throw new CampaignInputError("Choose an athlete from the directory.");
        campaign.athletes.push({ ...candidate, invitation: "invited", type: "unknown", age: "unknown",
          work: "", start: "", end: "", agreement: "pending", imageUse: "pending", permission: "",
          disclosure: "pending", disclosureChannel: "", marks: "pending", myd1Gear: false,
          excludeSchoolMarks: false, creativeNotes: "", nil: emptyPayment() });
        audit(campaign, "Recorded invitation", candidate.id);
        break;
      }
      case "athlete": {
        if (!athlete) throw new CampaignInputError("Athlete not found.");
        const invitation = choice(form, "invitation", invitationStatuses);
        const age = choice(form, "age", ["unknown", "minor", "adult"] as const);
        const type = choice(form, "athlete type", athleteTypes);
        const start = date(form, "athlete start", false), end = date(form, "athlete end", false);
        const approvedBy = text(form, "guardian name", "guardian name", 150);
        const approvedOn = date(form, "guardian approval date", false);
        if (Boolean(approvedBy) !== Boolean(approvedOn) || approvedOn > now().slice(0, 10)) throw new CampaignInputError("Enter the guardian approver and a valid approval date together.");
        if (start && end && start > end) throw new CampaignInputError("Athlete end date must be on or after the start.");
        const disclosure = choice(form, "disclosure", reviewStatuses);
        const disclosureChannel = text(form, "disclosure channel", "the disclosure channel", 200);
        if (disclosure === "recorded" && !disclosureChannel) throw new CampaignInputError("Enter the school, exchange, or other recorded disclosure channel.");
        if (invitation !== athlete.invitation) athlete.respondedAt = invitation === "invited" ? undefined : now();
        const previousApproval = athlete.guardian;
        const guardian = age === "minor" && approvedBy && approvedOn ?
          (previousApproval?.name === approvedBy && previousApproval.date === approvedOn ? previousApproval :
            { name: approvedBy, date: approvedOn, recordedAt: now() }) : undefined;
        Object.assign(athlete, { invitation, type, age, guardian, start, end,
          work: text(form, "work", "agreed deliverables"),
          agreement: choice(form, "agreement", reviewStatuses),
          imageUse: choice(form, "image use", reviewStatuses),
          permission: text(form, "permission", "campaign-specific media permission"),
          disclosure, disclosureChannel, marks: choice(form, "marks", reviewStatuses),
          myd1Gear: form.has("myd1 gear"), excludeSchoolMarks: form.has("exclude marks"),
          creativeNotes: text(form, "creative notes", "creative and affiliation notes") });
        audit(campaign, "Updated participation and rights", athlete.id, invitation);
        if (guardian && guardian !== previousApproval) {
          audit(campaign, "Recorded guardian approval", athlete.id, guardian.name + " · " + guardian.date);
        } else if (!guardian && previousApproval) {
          audit(campaign, "Removed guardian approval from checklist", athlete.id);
        }
        break;
      }
      case "myd1-fee":
        campaign.myd1Fee = payment(form);
        audit(campaign, "Updated MYD1 service fee record");
        break;
      case "nil":
        if (!athlete) throw new CampaignInputError("Athlete not found.");
        athlete.nil = payment(form);
        audit(campaign, "Updated sponsor-direct NIL payment record", athlete.id);
        break;
      case "deliverable": {
        if (!athlete) throw new CampaignInputError("Choose a campaign athlete.");
        const deliverableId = form.get("deliverableId");
        const existing = campaign.deliverables.find(item => item.id === deliverableId);
        if (deliverableId && (!existing || existing.athleteId !== athlete.id)) throw new CampaignInputError("Deliverable not found.");
        const stage = choice(form, "stage", stages);
        const evidence = link(form, "evidence");
        const complete = stage === "published" || stage === "completed";
        if (stages.indexOf(stage) >= 2 && !productionReady(athlete)) throw new CampaignInputError("Record acceptance, dates, permissions and the applicable checklist before starting production.");
        if (complete && !evidence) throw new CampaignInputError("Add a completion evidence link.");
        const record: Deliverable = { id: existing?.id ?? randomUUID(), athleteId: athlete.id,
          title: text(form, "title", "a deliverable title", 150, true), due: date(form, "due"), stage,
          media: link(form, "media"), evidence, result: text(form, "result", "a recorded result"),
          completedAt: complete ? existing?.completedAt ?? now() : undefined };
        if (existing) Object.assign(existing, record);
        else campaign.deliverables.push(record);
        audit(campaign, existing ? "Updated deliverable" : "Added deliverable", record.id, stage);
        break;
      }
      case "close":
        if (form.get("confirm close") !== "on") throw new CampaignInputError("Confirm the campaign is ready to close.");
        if (!campaign.deliverables.length) throw new CampaignInputError("Record at least one promised deliverable before closeout.");
        campaign.closed = { at: now(), note: text(form, "note", "a closeout note", 4000, true) };
        audit(campaign, "Closed campaign");
        break;
      default:
        throw new CampaignInputError("Unknown campaign action.");
    }
    persist(campaign);
  } finally {
    rmdirSync(lock);
  }
}

export function deliverableStatus(item: Deliverable, asOf = now().slice(0, 10)) {
  return !item.completedAt && item.due < asOf ? "overdue" : item.stage;
}
