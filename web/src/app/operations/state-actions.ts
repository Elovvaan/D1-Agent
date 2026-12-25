"use server";

import { saveStateProfile } from "./actions";

export async function saveStateProfileV2(formData: FormData) {
  return saveStateProfile(formData);
}
