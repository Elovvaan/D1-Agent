"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordMediaImport, type MediaPlatform } from "@/lib/services/media-agent-service";
import { productionReady, readCampaign } from "@/lib/data/athlete-campaigns";
import { approvedCoverageMedia, getRosterIdentities, growthField, GrowthInputError, publishCoverage, publicSourceUrl, recordFollowup, withdrawCoverage } from "@/lib/data/growth-coverage";
import { requireCampaignOperator } from "../campaigns/access";

const path = "/operations/growth";
const platforms: MediaPlatform[] = ["facebook", "instagram", "tiktok", "x", "youtube"];

export async function saveGrowthAction(form: FormData) {
  await requireCampaignOperator();
  try {
    switch (form.get("action")) {
      case "queue": {
        const athlete = getRosterIdentities().find(item => item.athleteId === form.get("athlete"));
        const platform = platforms.find(item => item === form.get("platform"));
        const sourceUrl = publicSourceUrl(growthField(form, "source URL", 2000, true));
        const mediaType = form.get("media type");
        if (!athlete || !platform || !sourceUrl || (mediaType !== "video" && mediaType !== "image" && mediaType !== "post")) {
          throw new GrowthInputError("Choose a roster athlete, platform, media type, and public HTTPS source.");
        }
        await recordMediaImport({ athleteId: athlete.athleteId, athleteName: athlete.athlete, platform, sourceUrl, mediaType,
          title: growthField(form, "title", 120, true) });
        revalidatePath("/operations/media-connections");
        break;
      }
      case "publish": {
        const campaignId = growthField(form, "campaign", 40);
        const campaign = campaignId ? readCampaign(campaignId) : null;
        if (campaignId && (!campaign || campaign.closed)) throw new GrowthInputError("Choose an open sponsor campaign.");
        if (campaign) {
          if (form.get("sponsor disclosure") !== "on") throw new GrowthInputError("Confirm the public sponsor disclosure.");
          const media = approvedCoverageMedia().find(review => review.id === form.get("media review"));
          const athlete = campaign.athletes.find(person => person.id === media?.athleteId);
          if (!athlete || !productionReady(athlete) || athlete.age !== form.get("age")) {
            throw new GrowthInputError("Sponsored coverage requires the athlete’s accepted campaign and recorded production permissions.");
          }
        }
        const record = publishCoverage(form, campaign ? { id: campaign.id, name: campaign.sponsor } : undefined);
        revalidatePath(`/athletes/${record.athleteId}`);
        if (campaign) revalidatePath(`/operations/campaigns/${campaign.id}`);
        break;
      }
      case "withdraw":
        withdrawCoverage(growthField(form, "coverage ID", 40, true));
        break;
      case "followup":
        recordFollowup(form);
        break;
      default:
        throw new GrowthInputError("Choose a valid action.");
    }
  } catch (error) {
    const message = error instanceof GrowthInputError ? error.message : "Could not save the record. Check the local Operations storage.";
    redirect(path + "?error=" + encodeURIComponent(message));
  }
  revalidatePath(path);
  revalidatePath("/coverage");
  redirect(path + "?saved=1");
}
