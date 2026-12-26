import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const directory = await mkdtemp(resolve(tmpdir(), "myd1-campaign-test-"));
const code = randomBytes(24).toString("hex");
const socket = createServer();
await new Promise(done => socket.listen(0, "127.0.0.1", done));
const port = socket.address().port;
await new Promise(done => socket.close(done));
const base = "http://127.0.0.1:" + port;
const list = "/operations/campaigns";
const child = spawn(process.execPath, [resolve(root, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], {
  cwd: resolve(root, "web"), stdio: ["ignore", "ignore", "inherit"],
  env: { ...process.env, MYD1_DATA_DIR: directory, MYD1_OPERATOR_ACCESS_CODE: code },
});
let cookie = "";
const decode = value => value.replace(/&(quot|amp|lt|gt|#x27|#x2F);/g, (_, entity) =>
  ({ quot: '"', amp: "&", lt: "<", gt: ">", "#x27": "'", "#x2F": "/" })[entity]);

async function page(path) {
  const response = await fetch(base + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
  if (!response.ok) throw new Error(path + " returned " + response.status);
  return response.text();
}

function formFor(html, marker, extra = "") {
  const selected = [...html.matchAll(/<form\b[\s\S]*?<\/form>/g)].map(match => match[0]).find(form => form.includes(marker) && form.includes(extra));
  assert.ok(selected, "Missing form " + marker + " " + extra);
  const form = new FormData();
  for (const [input] of selected.matchAll(/<input\b[^>]*>/g)) {
    const name = input.match(/\bname="([^"]+)"/)?.[1];
    if (!name || (!name.startsWith("$ACTION_") && !/type="hidden"/.test(input))) continue;
    form.append(decode(name), decode(input.match(/\bvalue="([^"]*)"/)?.[1] || ""));
  }
  assert.ok([...form.keys()].some(key => key.startsWith("$ACTION_")), "Missing server action metadata.");
  return form;
}

async function submit(path, form, values, authenticated = true) {
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return fetch(base + path, {
    method: "POST", redirect: "manual", body: form, headers: { origin: base, ...(authenticated && cookie ? { cookie } : {}) },
  });
}

try {
  let home;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { home = await page("/operations"); break; }
    catch (error) { if (child.exitCode !== null) throw error; await delay(500); }
  }
  assert.ok(home);
  const denied = await fetch(base + list, { redirect: "manual" });
  assert.equal(denied.status, 307);
  assert.match(denied.headers.get("location"), /operator-denied/);
  const signIn = await submit("/operations", formFor(home, 'name="accessCode"'), { accessCode: code });
  cookie = signIn.headers.getSetCookie().find(value => value.startsWith("myd1_operator_access="))?.split(";")[0];
  assert.ok(cookie);
  const brief = {
    name: "Isolated test campaign", sponsor: "Temporary sponsor", goal: "Test the operations workflow", product: "Training gear",
    start: "2027-01-10", end: "2027-02-10", budget: "500", audience: "Utah families", "athlete type": "high school",
    location: "UT", sport: "Football", scope: "Photo shoot and recap",
  };
  const created = await submit(list, formFor(await page(list), "Create campaign"), brief);
  assert.equal(created.status, 303);
  const workboard = created.headers.get("location");
  assert.match(workboard, /\/operations\/campaigns\/[a-f0-9-]+$/);
  const id = workboard.split("/").at(-1);
  const read = async () => JSON.parse(await readFile(resolve(directory, "user-state/athlete-campaigns", id + ".json"), "utf8"));
  const board = async () => page(workboard);
  const save = async (operation, data, extra = "") => submit(workboard, formFor(await board(), `value="${operation}"`, extra), data);
  const expectSaved = response => assert.match(response.headers.get("location") || "", /saved=1/);
  const expectError = response => assert.match(response.headers.get("location") || "", /error=/);

  const first = formFor(await board(), 'value="add-athlete"');
  const athlete = first.get("athleteId");
  assert.ok(athlete);
  const unauthorized = await submit(workboard, first, {}, false);
  assert.match(unauthorized.headers.get("location"), /operator-denied/);
  const added = await save("add-athlete", {});
  expectSaved(added);
  expectError(await submit(workboard, first, {}));
  const duplicate = await submit(workboard, first, { revision: "2" });
  expectError(duplicate);
  expectSaved(await save("myd1-fee", { amount: "175", "payment status": "agreed", method: "Invoice", reference: "Sponsor invoice" }));
  expectSaved(await save("nil", { amount: "250", "payment status": "reported paid", method: "School process", reference: "Sponsor receipt" }));
  const deliverable = { athleteId: athlete, title: "Campaign photo", due: "2027-01-31", stage: "assigned" };
  expectSaved(await save("deliverable", deliverable));
  const item = (await read()).deliverables[0];
  const itemMarker = `value="${item.id}"`;
  expectError(await save("deliverable", { ...deliverable, stage: "in production" }, itemMarker));
  const acceptance = {
    invitation: "accepted", "athlete type": "high school", age: "minor", work: "One approved photo",
    "athlete start": "2027-01-12", "athlete end": "2027-01-31", agreement: "recorded", "image use": "recorded",
    permission: "Photo on the campaign landing page", disclosure: "recorded", "disclosure channel": "School intake", marks: "recorded",
    "myd1 gear": "on", "exclude marks": "on",
  };
  expectSaved(await save("athlete", { ...acceptance, invitation: "declined" }));
  assert.equal((await read()).athletes[0].invitation, "declined");
  expectSaved(await save("athlete", acceptance));
  expectError(await save("deliverable", { ...deliverable, stage: "in production" }, itemMarker));
  expectSaved(await save("athlete", { ...acceptance, "guardian name": "Temporary approving guardian", "guardian approval date": new Date().toISOString().slice(0, 10) }));
  expectSaved(await save("deliverable", { ...deliverable, stage: "scheduled" }, itemMarker));
  expectSaved(await save("deliverable", { ...deliverable, stage: "in production" }, itemMarker));
  expectSaved(await save("deliverable", { ...deliverable, stage: "ready for approval" }, itemMarker));
  expectError(await save("deliverable", { ...deliverable, stage: "completed" }, itemMarker));
  expectSaved(await save("deliverable", { ...deliverable, stage: "completed", evidence: "https://example.com/photo",
    media: "/media/library", result: "One image verified in the publication archive." }, itemMarker));
  const stale = formFor(await board(), 'value="nil"');
  const after = await read();
  assert.equal(after.athletes.length, 1);
  assert.equal(after.athletes[0].guardian.name, "Temporary approving guardian");
  assert.equal(after.myd1Fee.amountCents, 17500);
  assert.equal(after.athletes[0].nil.amountCents, 25000);
  assert.ok(after.deliverables[0].completedAt);
  expectSaved(await save("close", { "confirm close": "on", note: "Evidence verified." }));
  expectError(await submit(workboard, stale, { amount: "500", "payment status": "agreed" }));
  assert.ok((await board()).replace(/<!--[^]*?-->/g, "").includes("1 completed of 1 promised"));
  assert.ok((await read()).audit.some(entry => entry.event === "Recorded guardian approval"));
  console.log("Verified Operator access, persistence, matching, duplicate rejection, payment separation, guardian gates, evidence, audit and locked closeout.");
} finally {
  if (child.exitCode === null) {
    child.kill();
    await new Promise(done => child.once("exit", done));
  }
  await rm(directory, { recursive: true, force: true });
}
