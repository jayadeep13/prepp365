import { NextRequest, NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { connectDB } from "@/lib/db/connect";
import { CourseModel } from "@/models/Course";
import { requireRole } from "@/lib/auth/session";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; materialId: string }> }
) {
  const check = await requireRole(["admin", "faculty"]);
  if ("error" in check) return NextResponse.json({ error: check.error }, { status: check.status });

  const { id, materialId } = await params;
  const body = await req.json().catch(() => ({}));

  // Only the fields sent are changed (renaming must not reset Free/Paid).
  const set: Record<string, unknown> = {};
  if ("isFreePreview" in body) set["materials.$[mat].isFreePreview"] = Boolean(body.isFreePreview);
  if ("title" in body) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json({ error: "The material name can't be empty." }, { status: 400 });
    }
    set["materials.$[mat].title"] = body.title.trim().slice(0, 300);
  }
  if (Object.keys(set).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  try {
    await connectDB();
  } catch {
    return NextResponse.json({ error: "Database not connected." }, { status: 503 });
  }

  const course = await CourseModel.findByIdAndUpdate(
    id,
    { $set: set },
    { new: true, arrayFilters: [{ "mat._id": materialId }] }
  ).lean();

  if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
  return NextResponse.json({ course });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; materialId: string }> }
) {
  const check = await requireRole(["admin"]);
  if ("error" in check) return NextResponse.json({ error: check.error }, { status: check.status });

  const { id, materialId } = await params;

  try {
    await connectDB();
  } catch {
    return NextResponse.json({ error: "Database not connected." }, { status: 503 });
  }

  const before = await CourseModel.findById(id).lean();
  const material = before?.materials?.find((m) => m._id.toString() === materialId);

  if (material?.filePublicId && process.env.CLOUDINARY_API_SECRET) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
    await cloudinary.uploader.destroy(material.filePublicId, { resource_type: "raw" }).catch(() => {});
  }

  const course = await CourseModel.findByIdAndUpdate(
    id,
    { $pull: { materials: { _id: materialId } } },
    { new: true }
  ).lean();

  if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
  return NextResponse.json({ course });
}
