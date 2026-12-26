"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CampaignInputError, createCampaign, updateCampaign } from "@/lib/data/athlete-campaigns";
import { requireCampaignOperator } from "./access";

export async function saveCampaignBrief(form: FormData) {
  await requireCampaignOperator();
  let id: string;
  try { id = createCampaign(form).id; }
  catch (error) {
    const message = error instanceof CampaignInputError ? error.message : "Campaign could not be saved.";
    redirect("/operations/campaigns?error=" + encodeURIComponent(message));
  }
  revalidatePath("/operations/campaigns");
  redirect("/operations/campaigns/" + id);
}

export async function saveCampaignWorkboard(id: string, form: FormData) {
  await requireCampaignOperator();
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) redirect("/operations/campaigns");
  const path = "/operations/campaigns/" + id;
  try { updateCampaign(id, form); }
  catch (error) {
    const message = error instanceof CampaignInputError ? error.message : "Campaign could not be updated.";
    redirect(path + "?error=" + encodeURIComponent(message));
  }
  revalidatePath(path);
  revalidatePath("/operations/campaigns");
  redirect(path + "?saved=1");
}
