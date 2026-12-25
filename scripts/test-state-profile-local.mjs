import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const temporary = await mkdtemp(resolve(tmpdir(), "myd1-state-check-"));
const reserve = createServer();
await new Promise((done) => reserve.listen(0, "127.0.0.1", done));
const port = reserve.address().port;
await new Promise((done) => reserve.close(done));
const base = `http://127.0.0.1:${port}`;
const code = randomBytes(24).toString("hex");
const env = { ...process.env, MYD1_DATA_DIR: temporary, MYD1_OPERATOR_ACCESS_CODE: code };
const child = spawn(process.execPath, [resolve(root, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], {
  cwd: resolve(root, "web"), env, stdio: ["ignore", "ignore", "inherit"],
});
const command = "/operations?state=UT";
const photo = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lxsAAAAASUVORK5CYII=", "base64");

async function page(path, cookie = "") {
  const response = await fetch(base + path, { headers: cookie ? { cookie } : {} });
  assert.equal(response.status, 200, path);
  return response.text();
}

function actionFor(html, marker) {
  const form = [...html.matchAll(/<form\b[\s\S]*?<\/form>/g)].map(match => match[0]).find(item => item.includes(marker));
  const action = form?.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(action, "Could not find server action for " + marker);
  return action;
}

async function submit(action, data, cookie = "") {
  const form = new FormData();
  form.set(action, "");
  for (const [key, value] of Object.entries(data)) form.set(key, value);
  return fetch(base + command, {
    method: "POST", redirect: "manual", body: form,
    headers: { origin: base, ...(cookie ? { cookie } : {}) },
  });
}

try {
  let home;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { home = await page(command); break; }
    catch (error) { if (child.exitCode !== null) throw error; await delay(500); }
  }
  assert.ok(home, "Local server did not start.");
  const loginAction = actionFor(home, 'name="accessCode"');
  const login = await submit(loginAction, { accessCode: code });
  assert.equal(login.status, 303, "Sign in redirects");
  const cookie = login.headers.getSetCookie().find(value => value.startsWith("myd1_operator_access="))?.split(";")[0];
  assert.ok(cookie, "Operator session cookie exists.");
  const editor = await page(command, cookie);
  const action = actionFor(editor, "Save state");

  const denied = await submit(action, { stateCode: "UT", tagline: "Unauthorized" });
  assert.match(denied.headers.get("location") ?? "", /operator-denied/);
  const invalid = await submit(action, { stateCode: "UT", coverImageFile: new File(["invalid"], "bad.txt", { type: "text/plain" }) }, cookie);
  assert.match(invalid.headers.get("location") ?? "", /state-profile-save-failed/);

  const values = {
    stateCode: "UT", displayName: "Utah", tagline: "Utah local verification", bio: "Isolated state profile save.",
    coverImageFile: new File([photo], "cover.png", { type: "image/png" }),
    badgeImageFile: new File([photo], "badge.png", { type: "image/png" }),
  };
  const saved = await submit(action, values, cookie);
  assert.equal(saved.status, 303);
  assert.match(saved.headers.get("location") ?? "", /state-profile-saved/);
  const profile = JSON.parse(await readFile(resolve(temporary, "user-state/state-profiles/UT.json"), "utf8"));
  assert.equal(profile.tagline, values.tagline);
  const publicPage = await page("/schools/ut");
  assert.ok(publicPage.includes(values.tagline) && publicPage.includes(values.bio));
  for (const media of [profile.coverImageUrl, profile.badgeImageUrl]) {
    const response = await fetch(base + media);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), photo);
  }
  assert.ok((await page(command, cookie)).includes(values.tagline), "Editor loads the saved profile.");

  const releaseRoot = resolve(temporary, "release");
  await mkdir(resolve(releaseRoot, "scripts"), { recursive: true });
  const release = resolve(releaseRoot, "scripts/export-state-profile.mjs");
  await copyFile(resolve(root, "scripts/export-state-profile.mjs"), release);
  execFileSync(process.execPath, [release, "UT", "--write"], { env });
  const snapshot = JSON.parse(await readFile(resolve(releaseRoot, "web/public/state-profiles/UT.json"), "utf8"));
  assert.equal(snapshot.tagline, values.tagline);
  assert.match(snapshot.coverImageUrl, /^\/state-profiles\/assets\//);
  assert.deepEqual(await readFile(resolve(releaseRoot, "web/public", snapshot.coverImageUrl.slice(1))), photo);
  assert.match((await page(command, "myd1_operator_access=granted")), /name="accessCode"/);
  console.log("Verified sign-in, rejected unauthorized and invalid saves, Utah text and media save/readback, and local public export.");
} finally {
  if (child.exitCode === null) {
    child.kill();
    await new Promise(done => child.once("exit", done));
  }
  await rm(temporary, { recursive: true, force: true });
}
