import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db/connect";
import { MockTestModel } from "@/models/MockTest";
import { requireRole } from "@/lib/auth/session";

/**
 * Saves the order of the mock tests list (admin list and the student page use
 * the same order). The full list of test ids is sent in the new order; every
 * test must be present exactly once, so a stale page can't drop or duplicate one.
 */
const bodySchema = z.object({ ids: z.array(z.string()).min(1) });

export async function PATCH(req: NextRequest) {
  const check = await requireRole(["admin", "faculty"]);
  if ("error" in check) return NextResponse.json({ error: check.error }, { status: check.status });

  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  const { ids } = parsed.data;

  try {
    await connectDB();
  } catch {
    return NextResponse.json({ error: "Database not connected." }, { status: 503 });
  }

  const existing = (await MockTestModel.find().select("_id").lean()).map((t) => String(t._id));
  const sameSet = ids.length === existing.length && new Set(ids).size === ids.length && ids.every((id) => existing.includes(id));
  if (!sameSet) {
    return NextResponse.json({ error: "The list changed since it was loaded. Reload the page and try again." }, { status: 409 });
  }

  await MockTestModel.bulkWrite(
    ids.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { $set: { sortOrder: index } } } }))
  );
  return NextResponse.json({ ok: true });
}
