import { createHmac, timingSafeEqual } from "node:crypto";

export const OPERATOR_COOKIE = "myd1_operator_access";
export const OPERATOR_SESSION_SECONDS = 8 * 60 * 60;

function signature(code: string, expiry: string) {
  return createHmac("sha256", code).update("myd1-operator-session:" + expiry).digest();
}

export function createOperatorSession(code: string) {
  const expiry = String(Math.floor(Date.now() / 1000) + OPERATOR_SESSION_SECONDS);
  return expiry + "." + signature(code, expiry).toString("hex");
}

export function verifyOperatorSession(session?: string, code = process.env.MYD1_OPERATOR_ACCESS_CODE) {
  if (!code || !session || !/^\d{1,12}\.[a-f0-9]{64}$/.test(session)) return false;
  const [expiry, token] = session.split(".");
  if (Number(expiry) <= Math.floor(Date.now() / 1000)) return false;
  return timingSafeEqual(signature(code, expiry), Buffer.from(token, "hex"));
}
