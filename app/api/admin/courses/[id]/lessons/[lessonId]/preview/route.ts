import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { CourseModel } from "@/models/Course";
import { requireRole } from "@/lib/auth/session";
import { streamingVideoSources, deliveryTypeOf } from "@/lib/cloudinary";

/**
 * What a student would get for this lesson, so admins can check an upload
 * from the course editor: the same (signed, optimised-where-available)
 * video URLs the lesson page uses, or the PDF URL.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; lessonId: string }> }
) {
  const check = await requireRole(["admin", "faculty"]);
  if ("error" in check) return NextResponse.json({ error: check.error }, { status: check.status });

  const { id, lessonId } = await params;
  try {
    await connectDB();
  } catch {
    return NextResponse.json({ error: "Database not connected." }, { status: 503 });
  }

  const course = await CourseModel.findById(id).select("curriculum").lean();
  const lesson = course?.curriculum?.flatMap((ch) => ch.lessons).find((l) => String(l._id) === lessonId);
  if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });

  if (lesson.type === "video") {
    if (!lesson.videoUrl) return NextResponse.json({ error: "No video has been uploaded to this lesson." }, { status: 404 });
    return NextResponse.json({
      type: "video",
      video: streamingVideoSources(lesson.videoUrl, lesson.videoPublicId),
      publicId: lesson.videoPublicId ?? undefined,
      deliveryType: deliveryTypeOf(lesson.videoUrl),
    });
  }
  if (lesson.type === "pdf") {
    if (!lesson.pdfUrl) return NextResponse.json({ error: "No PDF has been uploaded to this lesson." }, { status: 404 });
    return NextResponse.json({ type: "pdf", pdfUrl: lesson.pdfUrl });
  }
  return NextResponse.json({ error: "Test lessons are previewed from Mock Tests." }, { status: 400 });
}
