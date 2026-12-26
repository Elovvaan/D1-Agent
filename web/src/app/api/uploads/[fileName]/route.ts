import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { operatorUploadsPath } from "@/lib/data/platform-storage";
import { NextResponse } from "next/server";
import { stateAssetPath, stateBlobAsset, stateBlobMode, stateProfileStore } from "@/lib/data/state-blob-storage";

const allowedExtensions: Record<string, string> = {
  ".gif": "image/gif",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mov": "video/quicktime",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".webm": "video/webm",
  ".webp": "image/webp"
};

function cleanFileName(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "");
}

function contentTypeFor(fileName: string) {
  const lower = fileName.toLowerCase();
  const extension = Object.keys(allowedExtensions).find((item) => lower.endsWith(item));
  return extension ? allowedExtensions[extension] : "application/octet-stream";
}

export async function GET(_request: Request, { params }: { params: Promise<{ fileName: string }> }) {
  const { fileName } = await params;
  const safeName = cleanFileName(fileName);
  if (!safeName || safeName !== fileName || safeName === "." || safeName === "..") {
    return new NextResponse("Not found", { status: 404 });
  }

  const state = stateBlobMode && stateBlobAsset.exec(safeName);
  if (state) {
    try {
      const store = stateProfileStore();
      const profile = await store.get(`profiles/${state[1].toUpperCase()}`, { type: "json" }) as { coverImageUrl?: string; badgeImageUrl?: string } | null;
      if (profile?.coverImageUrl !== stateAssetPath(safeName) && profile?.badgeImageUrl !== stateAssetPath(safeName)) {
        return new NextResponse("Not found", { status: 404 });
      }
      const stream = await store.get(`assets/${safeName}`, { type: "stream" });
      return stream ? new NextResponse(stream, { headers: {
        "Content-Type": contentTypeFor(safeName), "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"
      } }) : new NextResponse("Not found", { status: 404 });
    } catch {
      return new NextResponse("Image temporarily unavailable", { status: 503 });
    }
  }

  const filePath = operatorUploadsPath(safeName);
  if (!existsSync(filePath)) return new NextResponse("Not found", { status: 404 });

  const body = await readFile(filePath);
  return new NextResponse(body, {
    headers: {
      "Content-Type": contentTypeFor(safeName),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store"
    }
  });
}
