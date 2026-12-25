import { getNcesSeedSchoolResults } from "./nces-seed";
import { getDirectoryGraph } from "./directory-graph";
import { getSmartPullDirectoryResults } from "./smart-pull-directory";
import { getOperationsIntakeDirectoryResults, searchOperationsIntakeDirectory } from "./public-intake-search";
import { getOperatorSchoolResults } from "./operator-schools";
import { searchPublicDirectory, type PublicDirectoryResult } from "./services";
import { decodeHtmlEntities } from "@/lib/text";
import { usStateNameByCode, usStates, stateHref } from "@/lib/us-states";

export type OrgNodeKind = "Country" | "State" | "School" | "Team" | "Person" | "AthleteRole" | "CoachRole" | "Game" | "Season";
export type OrgEdgeKind = "CONTAINS" | "ACTIVE_IN" | "PLAYS_FOR" | "COACHES" | "PARTICIPATED_IN";
export type ReviewState = "resolved" | "pending_review";
export type OrgNode = { id: string; kind: OrgNodeKind; label: string; detail: string; href: string; reviewState: ReviewState; projectionSafe: boolean; sourceTypeLabel?: string; stateCode?: string; raw?: PublicDirectoryResult };
export type OrgEdge = { id: string; kind: OrgEdgeKind; from: string; to: string; seasonId?: string; reviewState: ReviewState };
export type OrganizationGraph = { nodes: OrgNode[]; edges: OrgEdge[] };
export type NavigationTeamNode = { id: string; title: string; detail: string; href: string; athletes: PublicDirectoryResult[]; coaches: PublicDirectoryResult[]; games: PublicDirectoryResult[] };
export type NavigationSchoolNode = { id: string; title: string; detail: string; href: string; teams: NavigationTeamNode[]; athletes: PublicDirectoryResult[]; coaches: PublicDirectoryResult[]; games: PublicDirectoryResult[] };
export type NavigationStateNode = { id: string; code: string; name: string; href: string; schools: NavigationSchoolNode[] };

function normalizeState(value?: string) { return value?.match(/\b([A-Z]{2})\b(?!.*\b[A-Z]{2}\b)/)?.[1] ?? "US"; }
function explicitStateCode(result: PublicDirectoryResult) { return /^[A-Z]{2}$/.test(String(result.stateCode ?? "")) ? result.stateCode : undefined; }
function resolveStateCode(result: PublicDirectoryResult) { return explicitStateCode(result) ?? normalizeState(`${result.title} ${result.detail}`); }
function isSafe(node: OrgNode | undefined, kind?: OrgNodeKind): node is OrgNode { return !!node && (!kind || node.kind === kind) && node.reviewState === "resolved" && node.projectionSafe; }
function mentions(result: PublicDirectoryResult, node: { label: string; id: string }) { const text = `${result.title} ${result.detail} ${result.href}`.toLowerCase(); const contains = (term: string) => (` ${text.replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `).includes(` ${term.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `); return contains(node.label) || contains(node.id); }
function resultToNode(result: PublicDirectoryResult, kind: OrgNodeKind, extra: Partial<OrgNode> = {}): OrgNode { return { id: `${kind.toLowerCase()}-${result.id}`, kind, label: decodeHtmlEntities(result.title), detail: decodeHtmlEntities(result.detail), href: result.href, reviewState: "resolved", projectionSafe: true, sourceTypeLabel: result.typeLabel, raw: result, ...extra }; }
function allResults() { const base = searchPublicDirectory("").flatMap((group) => group.results); const intake = getOperationsIntakeDirectoryResults(); const operatorSchools = getOperatorSchoolResults(); const seeded = getNcesSeedSchoolResults(); const pulled = getSmartPullDirectoryResults(); const unique = new Map<string, PublicDirectoryResult>(); for (const item of [...seeded, ...base, ...intake, ...operatorSchools, ...pulled]) unique.set(`${item.group}-${item.id}-${item.href}-${item.sourceUrl ?? ""}`, item); return [...unique.values()]; }

export function getOrganizationGraph(): OrganizationGraph {
  const results = allResults();
  const nodes: OrgNode[] = [{ id: "country-us", kind: "Country", label: "United States", detail: "National MyD1 directory", href: "/schools", reviewState: "resolved", projectionSafe: true }];
  const edges: OrgEdge[] = [];
  const stateIds = new Map<string, string>();
  const schools = new Map<string, OrgNode>();
  const affiliations = getDirectoryGraph().edges;
  const schoolByTeam = new Map(affiliations.filter(edge => edge.relation === "belongs_to_school").map(edge => [edge.fromId, edge.toId]));
  const teamByPlayer = new Map(affiliations.filter(edge => edge.relation === "plays_for").map(edge => [edge.fromId, edge.toId]));
  const ensureState = (code: string) => { const id = `state-${code.toLowerCase()}`; if (!stateIds.has(code)) { stateIds.set(code, id); nodes.push({ id, kind: "State", label: usStateNameByCode[code] ?? (code === "US" ? "National / Unsorted" : code), detail: `${code} state directory`, href: `/schools/${code === "US" ? "national" : code.toLowerCase()}`, reviewState: "resolved", projectionSafe: true, stateCode: code }); edges.push({ id: `country-us-contains-${id}`, kind: "CONTAINS", from: "country-us", to: id, reviewState: "resolved" }); } return id; };

  for (const item of results.filter((result) => result.group === "Schools")) { const code = resolveStateCode(item); const stateId = ensureState(code); const school = resultToNode(item, "School", { stateCode: code }); nodes.push(school); edges.push({ id: `${stateId}-contains-${school.id}`, kind: "CONTAINS", from: stateId, to: school.id, reviewState: "resolved" }); schools.set(school.label.toLowerCase(), school); schools.set(item.id, school); }

  const teamNodes: OrgNode[] = [];
  for (const item of results.filter((result) => result.group === "Teams")) { const schoolId = schoolByTeam.get(item.id); const school = schoolId ? schools.get(schoolId) : [...schools.values()].find((candidate) => mentions(item, candidate)); if (!school) continue; const team = resultToNode(item, "Team", { stateCode: school.stateCode }); nodes.push(team); teamNodes.push(team); edges.push({ id: `${school.id}-active-${team.id}`, kind: "ACTIVE_IN", from: school.id, to: team.id, seasonId: "current", reviewState: "resolved" }); }

  for (const item of results.filter((result) => result.group === "Athletes" || result.group === "Coaches")) { const isAthlete = item.group === "Athletes"; const teamId = teamByPlayer.get(item.id); const team = teamId ? teamNodes.find(candidate => candidate.raw?.id === teamId) : teamNodes.find(candidate => mentions(item, candidate)); const explicitSchoolId = teamId && schoolByTeam.get(teamId); const school = team ? undefined : explicitSchoolId ? schools.get(explicitSchoolId) : teamId ? undefined : [...schools.values()].find(candidate => mentions(item, candidate)); if (!team && !school) continue; const person = resultToNode(item, "Person", { stateCode: team?.stateCode ?? school?.stateCode ?? explicitStateCode(item) }); const role = resultToNode(item, isAthlete ? "AthleteRole" : "CoachRole", { id: `${isAthlete ? "athlete" : "coach"}-role-${item.id}`, stateCode: person.stateCode }); nodes.push(person, role); edges.push({ id: `${person.id}-active-${role.id}`, kind: "ACTIVE_IN", from: person.id, to: role.id, seasonId: "current", reviewState: "resolved" }); edges.push({ id: `${role.id}-${isAthlete ? "plays-for" : "coaches"}-${team?.id ?? school?.id}`, kind: isAthlete ? "PLAYS_FOR" : "COACHES", from: role.id, to: team?.id ?? school!.id, seasonId: "current", reviewState: "resolved" }); }

  for (const item of results.filter((result) => result.group === "Games")) { const game = resultToNode(item, "Game"); const teams = teamNodes.filter((team) => mentions(item, team)).slice(0, 2); if (teams.length !== 2) continue; nodes.push(game); for (const team of teams) edges.push({ id: `${team.id}-participated-${game.id}`, kind: "PARTICIPATED_IN", from: team.id, to: game.id, seasonId: "current", reviewState: "resolved" }); }
  return { nodes, edges };
}

export function getNavigationGraph(): NavigationStateNode[] {
  const graph = getOrganizationGraph();
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const childNodes = (id: string, edgeKind: OrgEdgeKind, kind?: OrgNodeKind) => graph.edges.filter((edge) => edge.from === id && edge.kind === edgeKind).map((edge) => byId.get(edge.to)).filter((node): node is OrgNode => isSafe(node, kind));
  const incoming = (id: string, edgeKind: OrgEdgeKind, kind: OrgNodeKind) => graph.edges.filter((edge) => edge.to === id && edge.kind === edgeKind).map((edge) => byId.get(edge.from)).filter((node): node is OrgNode => isSafe(node, kind));
  const toResult = (node: OrgNode): PublicDirectoryResult => node.raw ?? { id: node.id, title: node.label, detail: node.detail, href: node.href, group: node.kind === "Game" ? "Games" : node.kind === "CoachRole" ? "Coaches" : node.kind === "AthleteRole" ? "Athletes" : "Organizations", typeLabel: node.sourceTypeLabel ?? node.kind, sourceLabel: "Public Record", stateCode: node.stateCode };
  const schoolRoster = (schoolId: string) => {
    const direct = incoming(schoolId, "PLAYS_FOR", "AthleteRole");
    const teamMembers = childNodes(schoolId, "ACTIVE_IN", "Team").flatMap(team => incoming(team.id, "PLAYS_FOR", "AthleteRole"));
    return [...new Map([...direct, ...teamMembers].map(node => [node.raw?.id ?? node.id, toResult(node)])).values()];
  };
  const liveStates: NavigationStateNode[] = childNodes("country-us", "CONTAINS", "State").map((state) => ({ id: state.id, code: state.stateCode ?? "US", name: state.label, href: state.href, schools: childNodes(state.id, "CONTAINS", "School").map((school) => ({ id: school.raw?.id ?? school.id, title: school.label, detail: school.detail, href: school.href, teams: childNodes(school.id, "ACTIVE_IN", "Team").map((team) => ({ id: team.raw?.id ?? team.id, title: team.label, detail: team.detail, href: team.href, athletes: incoming(team.id, "PLAYS_FOR", "AthleteRole").map(toResult), coaches: incoming(team.id, "COACHES", "CoachRole").map(toResult), games: childNodes(team.id, "PARTICIPATED_IN", "Game").map(toResult) })), athletes: schoolRoster(school.id), coaches: incoming(school.id, "COACHES", "CoachRole").map(toResult), games: [] })) }));
  const liveCodes = new Set(liveStates.map((state) => state.code));
  const emptyStates: NavigationStateNode[] = usStates.filter((state) => !liveCodes.has(state.code)).map((state) => ({ id: `state-${state.code.toLowerCase()}`, code: state.code, name: state.name, href: stateHref(state.code), schools: [] }));
  return [...liveStates, ...emptyStates].sort((a, b) => a.name.localeCompare(b.name));
}

export function searchNavigation(query: string) { return searchOperationsIntakeDirectory(query); }
