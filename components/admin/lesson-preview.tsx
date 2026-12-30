"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { VideoPlayer } from "@/components/learn/video-player";
import { PdfViewer } from "@/components/learn/pdf-viewer";

type Preview =
  | {
      type: "video";
      video: { src: string; fallbackSrc?: string; poster?: string };
      publicId?: string;
      deliveryType: "authenticated" | "upload";
    }
  | { type: "pdf"; pdfUrl: string };

/**
 * Plays a lesson inside the admin course editor, exactly as students get it,
 * so an upload can be checked without leaving the page. No watch progress is saved.
 */
export function LessonPreview({ courseId, lessonId, title }: { courseId: string; lessonId: string; title: string }) {
  const [data, setData] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    fetch(`/api/admin/courses/${courseId}/lessons/${lessonId}/preview`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Could not load the lesson");
        if (!cancelled) setData(body as Preview);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : "Could not load the lesson"));
    return () => {
      cancelled = true;
    };
  }, [courseId, lessonId]);

  if (error) return <p className="text-sm text-red-400">{error}</p>;
  if (!data) {
    return (
      <p className="flex items-center gap-2 text-sm text-white/50">
        <Loader2 size={15} className="animate-spin" /> Loading preview…
      </p>
    );
  }
  if (data.type === "pdf") return <PdfViewer src={data.pdfUrl} title={title} unlocked watermark="Prepp365" />;
  return (
    <div className="max-w-3xl">
      <VideoPlayer {...data.video} publicId={data.publicId} deliveryType={data.deliveryType} />
    </div>
  );
}
