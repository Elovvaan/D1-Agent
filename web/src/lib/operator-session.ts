import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

function signature(expiry: string) {
  const key = process.env.MYD1_SESSION_SECRET || process.env.MYD1_OPERATOR_ACCESS_CODE;
  if (!key) throw new Error("Operations is not configured");
  return createHmac("sha256", key).update("operator:" + expiry).digest("hex");
}

export function issueSession() {
  const expiry = String(Date.now() + 8 * 3600000);
  return expiry + "." + signature(expiry);
}

export function validSession(token?: string) {
  if (!process.env.MYD1_OPERATOR_ACCESS_CODE || !token || !/^\d{13}\.[a-f0-9]{64}$/.test(token)) return false;
  const [expiry, mac] = token.split(".");
  return Number(expiry) > Date.now() && timingSafeEqual(Buffer.from(mac), Buffer.from(signature(expiry)));
}

export async function requireOperator() {
  if (!validSession((await cookies()).get("myd1_operator_access")?.value)) {
    throw new Error("Operator sign-in required");
  }
}
