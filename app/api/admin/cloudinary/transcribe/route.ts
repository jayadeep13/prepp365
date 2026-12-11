import { NextResponse } from "next/server";

/**
 * Automatic English/Hindi subtitle generation is switched OFF to keep
 * Cloudinary usage within the fixed $29 plan (transcription and translation
 * use extra credits). Subtitles already generated for older videos still play.
 * To re-enable, restore the requestAutoSubtitles() call from git history.
 */
export async function POST() {
  return NextResponse.json({ error: "Automatic subtitles are turned off." }, { status: 410 });
}
