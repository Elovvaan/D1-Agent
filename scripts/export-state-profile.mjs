import { copyFile, mkdir, readFile, rename, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [code, flag] = process.argv.slice(2);
if (!/^[A-Z]{2}$/.test(code ?? "") || (flag && flag !== "--write")) {
  console.error("Usage: node scripts/export-state-profile.mjs UT [--write]");
  process.exit(1);
}

const root = fileURLToPath(new URL("../", import.meta.url));
const data = process.env.MYD1_DATA_DIR || resolve(root, "data");
const state = JSON.parse(await readFile(resolve(data, "user-state", "state-profiles", code + ".json"), "utf8"));
if (state.stateCode !== code) throw new Error("State code does not match the saved profile.");
const destination = resolve(root, "web", "public", "state-profiles");
const profile = { stateCode: code };
const assets = [];

for (const key of ["displayName", "tagline", "bio", "primarySport", "accentColor", "updatedAt"]) {
  if (typeof state[key] === "string") profile[key] = state[key];
}
for (const [key, extensions] of Object.entries({
  coverImageUrl: "gif|jpg|jpeg|png|webp",
  badgeImageUrl: "gif|jpg|jpeg|png|webp",
  featureVideoUrl: "mov|mp4|webm",
})) {
  const value = state[key];
  if (!value) continue;
  const local = new RegExp(`^/api/uploads/([a-zA-Z0-9_-][a-zA-Z0-9._-]*\\.(?:${extensions}))$`, "i").exec(value);
  const published = new RegExp(`^/state-profiles/assets/([a-zA-Z0-9_-][a-zA-Z0-9._-]*\\.(?:${extensions}))$`, "i").exec(value);
  if (local) {
    const [, file] = local;
    const source = resolve(data, "user-state", "uploads", file);
    const info = await stat(source);
    if (!info.isFile() || info.size > 25 * 1024 * 1024) throw new Error("Unsupported asset for " + key);
    assets.push({ source, target: resolve(destination, "assets", file) });
    profile[key] = "/state-profiles/assets/" + file;
  } else if (published) {
    await stat(resolve(destination, "assets", published[1]));
    profile[key] = value;
  } else {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid public media URL for " + key);
    profile[key] = url.href;
  }
}

if (flag === "--write") {
  for (const { source, target } of assets) {
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target);
  }
  const { writeFile } = await import("node:fs/promises");
  await mkdir(destination, { recursive: true });
  const target = resolve(destination, code + ".json");
  await writeFile(target + ".new", JSON.stringify(profile, null, 2) + "\n");
  await rename(target + ".new", target);
}
console.log(`${code}: ${assets.length} selected local asset(s). ${flag === "--write" ? "Public snapshot prepared locally." : "Dry run. No files changed."}`);
