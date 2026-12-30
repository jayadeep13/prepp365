"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Pencil, X } from "lucide-react";

/**
 * A title with a pencil button that turns it into a text box.
 * Enter or the tick saves, Esc or the cross cancels. `onSave` should throw
 * (or reject) on failure; the box then stays open with the error shown.
 */
export function EditableTitle({
  value,
  onSave,
  label = "title",
  className = "flex-1 text-sm text-white/90",
}: {
  value: string;
  onSave: (next: string) => Promise<void>;
  label?: string;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  async function save() {
    const next = draft.trim();
    if (!next) return setError("The name can't be empty.");
    if (next === value) return setEditing(false);
    setSaving(true);
    setError(null);
    try {
      await onSave(next);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rename");
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setDraft(value);
    setError(null);
    setEditing(false);
  }

  if (!editing) {
    return (
      <span className={`group flex min-w-0 items-center gap-2 ${className}`}>
        <span className="min-w-0">{value}</span>
        <button
          type="button"
          onClick={() => setEditing(true)}
          title={`Rename ${label}`}
          aria-label={`Rename ${label}`}
          className="shrink-0 rounded p-1 text-white/30 hover:bg-white/10 hover:text-white"
        >
          <Pencil size={13} />
        </button>
      </span>
    );
  }

  return (
    <span className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          value={draft}
          disabled={saving}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") {
              cancel();
            }
          }}
          aria-label={`New ${label} name`}
          className="min-w-0 flex-1 rounded-lg border border-purple-400/60 bg-white/5 px-2.5 py-1.5 text-sm text-white outline-none focus:border-purple-400"
        />
        <button
          type="button"
          onClick={save}
          disabled={saving}
          title="Save"
          aria-label="Save name"
          className="rounded-lg bg-purple-500/80 p-1.5 text-white hover:bg-purple-500 disabled:opacity-50"
        >
          <Check size={14} />
        </button>
        <button
          type="button"
          onClick={cancel}
          disabled={saving}
          title="Cancel"
          aria-label="Cancel rename"
          className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
        >
          <X size={14} />
        </button>
      </span>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </span>
  );
}
