import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { OPERATOR_COOKIE, verifyOperatorSession } from "@/lib/data/operator-session";

export async function requireCampaignOperator() {
  const cookie = (await cookies()).get(OPERATOR_COOKIE)?.value;
  if (!verifyOperatorSession(cookie)) redirect("/operations?status=operator-denied");
}
