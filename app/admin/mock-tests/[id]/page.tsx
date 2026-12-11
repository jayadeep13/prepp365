"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { Plus, Trash2, X, AlertTriangle, Lock, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CloudinaryUploader } from "@/components/admin/cloudinary-uploader";
import { MOCK_TEST_AI_PROMPT, MOCK_TEST_TEMPLATE } from "@/lib/mocktest-pdf-parser";
import { ReorderControls, dragItemClass, moveItem, useDragReorder } from "@/components/admin/reorder";

type MatchItem = { text: string; textHindi?: string };
type Question = {
  _id?: string;
  text: string;
  textHindi?: string;
  options: string[];
  optionsHindi?: string[];
  correctIndex: number;
  marks: number;
  negativeMarks?: number;
  matchLeft?: MatchItem[];
  matchRight?: MatchItem[];
  context?: string;
  explanation?: string;
};
type TestData = {
  _id: string;
  title: string;
  examTag: string;
  type: "full-length" | "chapter-wise" | "previous-paper";
  durationMinutes: number;
  negativeMarking: number;
  marksPerCorrect?: number;
  negativeMarksPerWrong?: number;
  isPublished: boolean;
  isFree: boolean;
  questions: Question[];
};

const emptyQuestion = (marks = 1, negativeMarks?: number): Question => ({
  text: "",
  textHindi: "",
  options: ["", ""],
  optionsHindi: ["", ""],
  correctIndex: 0,
  marks,
  negativeMarks,
});

/** Test-wide defaults. Legacy tests only stored a fraction (negativeMarking), so derive from it. */
function testDefaults(t: Partial<TestData>) {
  const marks = t.marksPerCorrect ?? 1;
  const negative = t.negativeMarksPerWrong ?? Math.round(marks * (t.negativeMarking ?? 0) * 100) / 100;
  return { marks, negative };
}

export default function AdminMockTestManagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [test, setTest] = useState<TestData | null>(null);
  const [detailsForm, setDetailsForm] = useState<Partial<TestData> | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [parsing, setParsing] = useState(false);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTemplate, setShowTemplate] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);

  async function copyAiPrompt() {
    try {
      await navigator.clipboard.writeText(MOCK_TEST_AI_PROMPT);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 2500);
    } catch {
      setShowTemplate(true);
    }
  }
  const [applyToAll, setApplyToAll] = useState(true);
  const [orderChanged, setOrderChanged] = useState(false);

  function load() {
    fetch(`/api/admin/mock-tests/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error("Request failed");
        return res.json();
      })
      .then((data) => {
        if (data.test) {
          const d = testDefaults(data.test);
          setTest(data.test);
          setDetailsForm({ ...data.test, marksPerCorrect: d.marks, negativeMarksPerWrong: d.negative });
          setQuestions(data.test.questions ?? []);
        }
      })
      .catch(() => setError("Couldn't load this test. It may have been deleted."));
  }
  useEffect(load, [id]);

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    if (!detailsForm) return;
    setSavingDetails(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/mock-tests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: detailsForm.title,
          examTag: detailsForm.examTag,
          type: detailsForm.type,
          durationMinutes: Number(detailsForm.durationMinutes),
          marksPerCorrect: Number(detailsForm.marksPerCorrect),
          negativeMarksPerWrong: Number(detailsForm.negativeMarksPerWrong),
          applyMarksToAllQuestions: applyToAll,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save details");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save details");
    } finally {
      setSavingDetails(false);
    }
  }

  async function toggleFree() {
    if (!test) return;
    await fetch(`/api/admin/mock-tests/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFree: !test.isFree }),
    });
    load();
  }

  async function togglePublish() {
    if (!test) return;
    if (!test.isPublished && questions.length === 0) {
      setError("Add and save at least one question before publishing.");
      return;
    }
    await fetch(`/api/admin/mock-tests/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished: !test.isPublished }),
    });
    load();
  }

  async function handlePdfUploaded(pdfUrl: string) {
    setParsing(true);
    setParseErrors([]);
    setError(null);
    try {
      const res = await fetch(`/api/admin/mock-tests/${id}/parse-pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdfUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not parse that file");
      const d = testDefaults(test ?? {});
      const parsed: Question[] = (data.questions as Question[]).map((q) => ({
        ...q,
        marks: q.marks ?? d.marks,
        negativeMarks: q.negativeMarks ?? d.negative,
      }));
      setQuestions((prev) => [...prev, ...parsed]);
      setParseErrors(data.errors ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse that file");
    } finally {
      setParsing(false);
    }
  }

  function updateQuestion(index: number, patch: Partial<Question>) {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }
  function updateOption(qIndex: number, optIndex: number, value: string) {
    setQuestions((prev) =>
      prev.map((q, i) => (i === qIndex ? { ...q, options: q.options.map((o, oi) => (oi === optIndex ? value : o)) } : q))
    );
  }
  function updateOptionHindi(qIndex: number, optIndex: number, value: string) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const optionsHindi = [...(q.optionsHindi ?? q.options.map(() => ""))];
        optionsHindi[optIndex] = value;
        return { ...q, optionsHindi };
      })
    );
  }
  function addOption(qIndex: number) {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIndex ? { ...q, options: [...q.options, ""], optionsHindi: [...(q.optionsHindi ?? q.options.map(() => "")), ""] } : q
      )
    );
  }
  function removeOption(qIndex: number, optIndex: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const options = q.options.filter((_, oi) => oi !== optIndex);
        const optionsHindi = (q.optionsHindi ?? q.options.map(() => "")).filter((_, oi) => oi !== optIndex);
        // Removing the option that was marked correct must reset to an explicit choice —
        // never silently let a different option inherit "correct" just because it shifted into that slot.
        const correctIndex =
          q.correctIndex === optIndex ? 0 : q.correctIndex > optIndex ? q.correctIndex - 1 : q.correctIndex;
        return { ...q, options, optionsHindi, correctIndex };
      })
    );
  }
  function removeQuestion(index: number) {
    if (!confirm("Delete this question? This can't be undone.")) return;
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  }
  function moveQuestion(from: number, to: number) {
    if (from === to || to < 0 || to >= questions.length) return;
    setQuestions((prev) => moveItem(prev, from, to));
    setOrderChanged(true);
    setSaved(false);
  }
  function promptMoveQuestion(from: number) {
    const answer = prompt(`Move Q${from + 1} to which position? (1–${questions.length})`, String(from + 1));
    if (answer === null) return;
    const to = Number.parseInt(answer, 10);
    if (Number.isNaN(to) || to < 1 || to > questions.length) return alert(`Enter a number from 1 to ${questions.length}.`);
    moveQuestion(from, to - 1);
  }
  const dnd = useDragReorder((_group, from, to) => moveQuestion(from, to));
  function addQuestion() {
    const d = testDefaults(test ?? {});
    setQuestions((prev) => [...prev, emptyQuestion(d.marks, d.negative)]);
  }

  // ---- Match-the-following table editing ----
  function toggleMatch(qIndex: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        if (q.matchLeft || q.matchRight) return { ...q, matchLeft: undefined, matchRight: undefined };
        return { ...q, matchLeft: [{ text: "" }, { text: "" }], matchRight: [{ text: "" }, { text: "" }] };
      })
    );
  }
  function updateMatchItem(qIndex: number, side: "matchLeft" | "matchRight", itemIndex: number, patch: Partial<MatchItem>) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const list = [...(q[side] ?? [])];
        while (list.length <= itemIndex) list.push({ text: "" });
        list[itemIndex] = { ...list[itemIndex], ...patch };
        return { ...q, [side]: list };
      })
    );
  }
  function addMatchRow(qIndex: number) {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIndex
          ? { ...q, matchLeft: [...(q.matchLeft ?? []), { text: "" }], matchRight: [...(q.matchRight ?? []), { text: "" }] }
          : q
      )
    );
  }
  function removeMatchRow(qIndex: number, rowIndex: number) {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIndex
          ? {
              ...q,
              matchLeft: (q.matchLeft ?? []).filter((_, mi) => mi !== rowIndex),
              matchRight: (q.matchRight ?? []).filter((_, mi) => mi !== rowIndex),
            }
          : q
      )
    );
  }

  async function saveQuestions() {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const res = await fetch(`/api/admin/mock-tests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questions: questions.map((q) => ({
            ...q,
            matchLeft: q.matchLeft?.filter((m) => m.text.trim()),
            matchRight: q.matchRight?.filter((m) => m.text.trim()),
            context: q.context?.trim() || undefined,
            explanation: q.explanation?.trim() || undefined,
            negativeMarks: q.negativeMarks === undefined || Number.isNaN(q.negativeMarks) ? undefined : q.negativeMarks,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save questions");
      setSaved(true);
      setOrderChanged(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save questions");
    } finally {
      setSaving(false);
    }
  }

  if (!test || !detailsForm) {
    return (
      <div className="text-white/50 py-16 text-center">
        {error ?? "Loading…"}
        {error && (
          <div className="mt-3">
            <Link href="/admin/mock-tests" className="text-sm font-semibold text-purple-400">← All mock tests</Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <Link href="/admin/mock-tests" className="text-sm font-semibold text-purple-400">← All mock tests</Link>
      <div className="mt-2 flex items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold text-white">{test.title}</h1>
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={toggleFree}
            title="Click to toggle free / paid"
            className={`flex items-center gap-1 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              test.isFree ? "bg-green-500/15 text-green-400 hover:bg-green-500/25" : "bg-white/10 text-white/60 hover:bg-white/20"
            }`}
          >
            {test.isFree ? <Unlock size={13} /> : <Lock size={13} />}
            {test.isFree ? "Free" : "Paid"}
          </button>
          <button
            onClick={togglePublish}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              test.isPublished ? "bg-green-500/15 text-green-400 hover:bg-green-500/25" : "bg-white/10 text-white/60 hover:bg-white/20"
            }`}
          >
            {test.isPublished ? "Published — click to unpublish" : "Draft — click to publish"}
          </button>
        </div>
      </div>
      <p className="text-sm text-white/50">Manage test details and questions.</p>

      {/* Details */}
      <form onSubmit={saveDetails} className="mt-6 rounded-card border border-white/10 bg-white/5 p-6 grid sm:grid-cols-2 gap-4">
        <Field label="Title">
          <input value={detailsForm.title ?? ""} onChange={(e) => setDetailsForm({ ...detailsForm, title: e.target.value })} className={inputClass} />
        </Field>
        <Field label="Exam tag">
          <input value={detailsForm.examTag ?? ""} onChange={(e) => setDetailsForm({ ...detailsForm, examTag: e.target.value })} className={inputClass} />
        </Field>
        <Field label="Type">
          <select
            value={detailsForm.type ?? "chapter-wise"}
            onChange={(e) => setDetailsForm({ ...detailsForm, type: e.target.value as TestData["type"] })}
            className={inputClass}
          >
            <option value="chapter-wise">Chapter-wise</option>
            <option value="full-length">Full-length</option>
            <option value="previous-paper">Previous paper</option>
          </select>
        </Field>
        <Field label="Duration (minutes)">
          <input
            type="number"
            min={1}
            value={detailsForm.durationMinutes ?? 30}
            onChange={(e) => setDetailsForm({ ...detailsForm, durationMinutes: Number(e.target.value) })}
            className={inputClass}
          />
        </Field>
        <Field label="Marks for each correct answer (+)">
          <input
            type="number"
            min={0.25}
            step={0.25}
            value={detailsForm.marksPerCorrect ?? 1}
            onChange={(e) => setDetailsForm({ ...detailsForm, marksPerCorrect: Number(e.target.value) })}
            className={inputClass}
          />
        </Field>
        <Field label="Negative marks for each wrong answer (−)">
          <input
            type="number"
            min={0}
            step={0.01}
            value={detailsForm.negativeMarksPerWrong ?? 0}
            onChange={(e) => setDetailsForm({ ...detailsForm, negativeMarksPerWrong: Number(e.target.value) })}
            className={inputClass}
          />
          <p className="mt-1 text-[11px] text-white/30">Enter 0 for no negative marking. Unattempted questions score 0.</p>
        </Field>
        <label className="sm:col-span-2 flex items-center gap-2 text-xs text-white/60">
          <input type="checkbox" checked={applyToAll} onChange={(e) => setApplyToAll(e.target.checked)} className="h-4 w-4" />
          Apply these marks to all existing questions (you can still change individual questions below)
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" size="sm" disabled={savingDetails}>{savingDetails ? "Saving…" : "Save details"}</Button>
        </div>
      </form>

      {/* PDF upload */}
      <div className="mt-8 rounded-card border border-white/10 bg-white/5 p-6">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <p className="font-display text-sm font-semibold text-white">Upload questions from a Word (.docx) or PDF file</p>
          <div className="flex items-center gap-4">
            <button type="button" onClick={copyAiPrompt} className="text-xs font-semibold text-purple-400">
              {promptCopied ? "Copied ✓" : "Copy AI instructions"}
            </button>
            <button type="button" onClick={() => setShowTemplate((v) => !v)} className="text-xs font-semibold text-purple-400">
              {showTemplate ? "Hide required format" : "Show required format"}
            </button>
          </div>
        </div>
        {showTemplate && (
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/40">Example of each question type</p>
              <pre className="whitespace-pre-wrap rounded-xl bg-black/30 p-4 text-xs text-white/70 font-mono">{MOCK_TEST_TEMPLATE}</pre>
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/40">
                Instructions to paste into ChatGPT / Claude with your questions
              </p>
              <pre className="whitespace-pre-wrap rounded-xl bg-black/30 p-4 text-xs text-white/70 font-mono">{MOCK_TEST_AI_PROMPT}</pre>
            </div>
          </div>
        )}
        <p className="mt-3 text-xs text-white/40">
          The file must follow that format — each question starts with "Q1.", lettered options, then an "Answer: X" line
          (optional "Marks: 2" and "Negative: 0.5" lines override the test defaults). Put the worked answer on a
          "Solution:" (or "समाधान:") line after the answer — students only see it on the result page. A passage or data
          table (use a real Word table) placed above a question, starting "Study…", "Read…" or "Directions…", is shown above that
          question — repeat it above every question of the set, or say "Questions 1–5" in the directions to share it.
          Statements are lettered "A.", "B."… and options "(A)", "(B)"…; students see the statements again under the Hindi question. A Hindi line placed directly below its
          English question or option is picked up as that line's translation. For "Match the following", put the List-I / List-II
          rows (or a 2-column Word table) before the options, and write the options as codes like "A-3, B-1, C-2".
          <strong className="text-white/60"> For Hindi, upload a Word (.docx) file typed in a Unicode font (e.g. Mangal / Nirmala UI)</strong> —
          PDFs often scramble Hindi text when it is extracted. Legacy fonts like Kruti Dev are not Unicode and can't be read.
        </p>
        <div className="mt-4">
          <CloudinaryUploader
            resourceType="raw"
            folder="mocktest-pdfs"
            allowedFormats={["docx", "pdf"]}
            label={parsing ? "Parsing…" : "Upload Word / PDF"}
            onUploaded={(r) => handlePdfUploaded(r.secureUrl)}
          />
        </div>
        {parseErrors.length > 0 && (
          <div className="mt-4 rounded-xl border border-orange-500/20 bg-orange-500/10 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-orange-300">
              <AlertTriangle size={13} /> {parseErrors.length} question{parseErrors.length === 1 ? "" : "s"} couldn't be parsed:
            </p>
            <ul className="mt-2 space-y-1 text-xs text-orange-200/80 list-disc list-inside">
              {parseErrors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {error && <p className="mt-4 text-xs text-red-400">{error}</p>}

      {/* Questions */}
      <div className="mt-8 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <p className="font-display text-sm font-semibold text-white">Questions ({questions.length})</p>
          <div className="flex items-center gap-3">
            <button type="button" onClick={addQuestion} className="flex items-center gap-1 text-xs font-semibold text-purple-400">
              <Plus size={13} /> Add question
            </button>
            <Button size="sm" onClick={saveQuestions} disabled={saving}>
              {saving ? "Saving…" : "Save questions"}
            </Button>
            {saved && <span className="text-xs text-green-400">Saved</span>}
          </div>
        </div>
        {questions.length > 1 && (
          <p className="text-xs text-white/50">
            Reorder questions by dragging the grip handle, using the arrows, or clicking a question number (e.g. Q12) to jump it to a position.
          </p>
        )}
        {orderChanged && (
          <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2 text-xs text-amber-200">
            Question order changed — click <span className="font-semibold">Save questions</span> to apply it for students.
          </p>
        )}

        {questions.map((q, qi) => (
          <div key={qi} {...dnd.itemProps("questions", qi)} className={`rounded-card border border-white/10 bg-white/5 p-5 ${dragItemClass}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="mt-1 flex shrink-0 flex-col items-center gap-1">
                <ReorderControls
                  index={qi}
                  count={questions.length}
                  onMove={moveQuestion}
                  handle={dnd.handleProps("questions", qi)}
                  label="question"
                />
                <button
                  type="button"
                  onClick={() => promptMoveQuestion(qi)}
                  title="Move this question to a specific position"
                  className="text-xs font-mono text-white/30 hover:text-purple-300"
                >
                  Q{qi + 1}
                </button>
              </div>
              <div className="flex-1 space-y-1.5">
                {(q.context !== undefined || !q.text) && (
                  <textarea
                    value={q.context ?? ""}
                    onChange={(e) => updateQuestion(qi, { context: e.target.value })}
                    rows={q.context ? Math.min(8, q.context.split("\n").length + 1) : 2}
                    placeholder={'Passage / data table shown above the question — optional. One paragraph per line; table rows like "| Year | Sales |".'}
                    className={`${inputClass} text-white/60 text-xs font-mono`}
                  />
                )}
                <textarea
                  value={q.text}
                  onChange={(e) => updateQuestion(qi, { text: e.target.value })}
                  rows={2}
                  placeholder="Question text (English)"
                  className={inputClass}
                />
                <textarea
                  value={q.textHindi ?? ""}
                  onChange={(e) => updateQuestion(qi, { textHindi: e.target.value })}
                  rows={2}
                  placeholder="प्रश्न (हिंदी) — optional"
                  className={`${inputClass} text-white/70`}
                />
              </div>
              <button onClick={() => removeQuestion(qi)} className="mt-2 shrink-0 text-red-400 hover:text-red-300">
                <Trash2 size={15} />
              </button>
            </div>

            <div className="mt-3 ml-14">
              <button type="button" onClick={() => toggleMatch(qi)} className="text-xs font-semibold text-purple-400">
                {q.matchLeft || q.matchRight ? "− Remove match-the-following table" : "+ Make this a match-the-following question"}
              </button>
              {(q.matchLeft || q.matchRight) && (
                <div className="mt-2 rounded-xl border border-white/10 p-3 space-y-2">
                  <div className="grid grid-cols-[1fr_1fr_20px] gap-2 text-[11px] font-semibold text-white/40">
                    <span>List-I</span>
                    <span>List-II</span>
                    <span />
                  </div>
                  {Array.from({ length: Math.max(q.matchLeft?.length ?? 0, q.matchRight?.length ?? 0) }).map((_, ri) => (
                    <div key={ri} className="grid grid-cols-[1fr_1fr_20px] gap-2 items-start">
                      {(["matchLeft", "matchRight"] as const).map((side) => (
                        <div key={side} className="space-y-1">
                          <input
                            value={q[side]?.[ri]?.text ?? ""}
                            onChange={(e) => updateMatchItem(qi, side, ri, { text: e.target.value })}
                            placeholder={side === "matchLeft" ? `${String.fromCharCode(65 + ri)}.` : `${ri + 1}.`}
                            className={inputClass}
                          />
                          <input
                            value={q[side]?.[ri]?.textHindi ?? ""}
                            onChange={(e) => updateMatchItem(qi, side, ri, { textHindi: e.target.value })}
                            placeholder="हिंदी — optional"
                            className={`${inputClass} text-white/70`}
                          />
                        </div>
                      ))}
                      <button type="button" onClick={() => removeMatchRow(qi, ri)} className="mt-3 text-white/30 hover:text-red-400">
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={() => addMatchRow(qi)} className="text-xs font-semibold text-purple-400">
                    + Add row
                  </button>
                  <p className="text-[11px] text-white/30">Write the options below as codes, e.g. "A-3, B-1, C-2".</p>
                </div>
              )}
            </div>

            <div className="mt-3 ml-14 space-y-2">
              {q.options.map((opt, oi) => (
                <div key={oi} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`correct-${qi}`}
                    checked={q.correctIndex === oi}
                    onChange={() => updateQuestion(qi, { correctIndex: oi })}
                    className="h-4 w-4 shrink-0 text-purple-600"
                  />
                  <div className="flex-1 space-y-1.5">
                    <input
                      value={opt}
                      onChange={(e) => updateOption(qi, oi, e.target.value)}
                      placeholder={`Option ${String.fromCharCode(65 + oi)} (English)`}
                      className={inputClass}
                    />
                    <input
                      value={q.optionsHindi?.[oi] ?? ""}
                      onChange={(e) => updateOptionHindi(qi, oi, e.target.value)}
                      placeholder={`विकल्प ${String.fromCharCode(65 + oi)} (हिंदी) — optional`}
                      className={`${inputClass} text-white/70`}
                    />
                  </div>
                  {q.options.length > 2 && (
                    <button onClick={() => removeOption(qi, oi)} className="shrink-0 text-white/30 hover:text-red-400">
                      <X size={14} />
                    </button>
                  )}
                </div>
              ))}
              <div className="flex items-center gap-4 pt-1">
                <button type="button" onClick={() => addOption(qi)} className="text-xs font-semibold text-purple-400">
                  + Add option
                </button>
                <label className="flex items-center gap-1.5 text-xs text-white/50">
                  Marks (+):
                  <input
                    type="number"
                    min={0.25}
                    step={0.25}
                    value={q.marks}
                    onChange={(e) => updateQuestion(qi, { marks: Number(e.target.value) })}
                    className="w-16 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-white outline-none"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-xs text-white/50">
                  Negative (−):
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={q.negativeMarks ?? ""}
                    placeholder={String(testDefaults(test).negative)}
                    onChange={(e) =>
                      updateQuestion(qi, { negativeMarks: e.target.value === "" ? undefined : Number(e.target.value) })
                    }
                    className="w-16 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-white outline-none"
                  />
                </label>
                {q.context === undefined && q.text && (
                  <button
                    type="button"
                    onClick={() => updateQuestion(qi, { context: "" })}
                    className="text-xs font-semibold text-purple-400"
                  >
                    + Add passage / table
                  </button>
                )}
              </div>
              <textarea
                value={q.explanation ?? ""}
                onChange={(e) => updateQuestion(qi, { explanation: e.target.value })}
                rows={q.explanation ? 3 : 1}
                placeholder="Solution / explanation — optional. Students see it only on the result page, after submitting."
                className={`${inputClass} text-xs text-green-200/80`}
              />
            </div>
          </div>
        ))}

        {questions.length === 0 && (
          <div className="rounded-card border border-dashed border-white/10 py-10 text-center text-sm text-white/40">
            No questions yet. Upload a Word / PDF file above or add one manually.
          </div>
        )}
      </div>
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-400 placeholder:text-white/30";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs font-semibold text-white/50 mb-1.5 block">{label}</label>
      {children}
    </div>
  );
}
