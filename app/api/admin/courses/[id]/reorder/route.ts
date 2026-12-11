import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db/connect";
import { CourseModel } from "@/models/Course";
import { requireRole } from "@/lib/auth/session";

/**
 * Reorders a course's chapters, the lessons inside each chapter, and/or its
 * study materials. Only ids are sent; existing entries are rearranged as-is,
 * so no lesson or file data can be lost. Every id must be present exactly once.
 */
const bodySchema = z
  .object({
    chapters: z.array(z.object({ id: z.string(), lessonIds: z.array(z.string()) })).optional(),
    materials: z.array(z.string()).optional(),
  })
  .refine((b) => b.chapters || b.materials, { message: "Nothing to reorder" });

function sameIds(a: string[], b: string[]) {
  return a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireRole(["admin", "faculty"]);
  if ("error" in check) return NextResponse.json({ error: check.error }, { status: check.status });

  const { id } = await params;
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request body" }, { status: 400 });
  }

  try {
    await connectDB();
  } catch {
    return NextResponse.json({ error: "Database not connected." }, { status: 503 });
  }

  const course = await CourseModel.findById(id);
  if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });

  const stale = NextResponse.json(
    { error: "The course changed in another tab. Reload the page and try again." },
    { status: 409 }
  );

  const { chapters, materials } = parsed.data;

  if (chapters) {
    const current = course.curriculum;
    const currentIds = current.map((c) => String(c._id));
    if (!sameIds(chapters.map((c) => c.id), currentIds)) return stale;

    const reordered = [];
    for (const { id: chapterId, lessonIds } of chapters) {
      const chapter = current.find((c) => String(c._id) === chapterId)!;
      const lessonList = chapter.lessons.map((l) => String(l._id));
      if (!sameIds(lessonIds, lessonList)) return stale;
      const plain = chapter.toObject();
      reordered.push({
        ...plain,
        lessons: lessonIds.map((lid) => plain.lessons.find((l) => String(l._id) === lid)!),
      });
    }
    course.set("curriculum", reordered);
  }

  if (materials) {
    const current = course.materials.map((m) => m.toObject());
    if (!sameIds(materials, current.map((m) => String(m._id)))) return stale;
    course.set(
      "materials",
      materials.map((mid) => current.find((m) => String(m._id) === mid))
    );
  }

  await course.save();
  return NextResponse.json({ course: course.toObject() });
}
