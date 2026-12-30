import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db/connect";
import { CourseModel } from "@/models/Course";
import { requireRole } from "@/lib/auth/session";

const bodySchema = z.object({ title: z.string().trim().min(1, "The chapter name can't be empty.").max(300) });

/** Renames a chapter. Its lessons are untouched. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; chapterId: string }> }
) {
  const check = await requireRole(["faculty", "admin"]);
  if ("error" in check) return NextResponse.json({ error: check.error }, { status: check.status });

  const { id, chapterId } = await params;
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request body" }, { status: 400 });
  }

  try {
    await connectDB();
  } catch {
    return NextResponse.json({ error: "Database not connected." }, { status: 503 });
  }

  const course = await CourseModel.findOneAndUpdate(
    { _id: id, "curriculum._id": chapterId },
    { $set: { "curriculum.$.title": parsed.data.title } },
    { new: true }
  ).lean();

  if (!course) return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
  return NextResponse.json({ course });
}
