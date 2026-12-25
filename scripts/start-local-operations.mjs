import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const web = resolve(root, "web");
await access(resolve(web, ".next", "BUILD_ID"));

const state = resolve(root, "data", "user-state");
const codeFile = resolve(state, "local-operator-code.txt");
await mkdir(state, { recursive: true });
try {
  await writeFile(codeFile, randomBytes(24).toString("hex") + "\n", { flag: "wx", mode: 0o600 });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}
const code = (await readFile(codeFile, "utf8")).trim();
if (!/^[a-f0-9]{48}$/.test(code)) throw new Error("The local Operator code file has an invalid format.");

console.log("MYD1 Local Operations: http://127.0.0.1:3000/operations?state=UT");
console.log("Read the local sign-in code privately from " + codeFile);
const server = spawn(process.execPath, [resolve(root, "node_modules", "next", "dist", "bin", "next"), "start", "-H", "127.0.0.1", "-p", "3000"], {
  cwd: web, stdio: "inherit",
  env: { ...process.env, MYD1_OPERATOR_ACCESS_CODE: code, MYD1_DATA_DIR: resolve(root, "data") },
});
server.on("exit", code => { process.exitCode = code ?? 1; });
