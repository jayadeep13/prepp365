"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, GripVertical } from "lucide-react";

/** Returns a copy of `list` with the item at `from` moved to `to`. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

type DragState = { group: string; from: number; armed: boolean } | null;

/**
 * Native HTML5 drag-and-drop for a vertical list. Dragging starts only from the
 * grip handle, so text inside inputs can still be selected normally.
 * One hook instance can serve several lists (e.g. lessons in each chapter):
 * pass a different `group` per list — items never move between groups.
 * Nested lists work: an event a list doesn't own bubbles up to its parent list.
 */
export function useDragReorder(onMove: (group: string, from: number, to: number) => void) {
  const [drag, setDrag] = useState<DragState>(null);
  const [over, setOver] = useState<{ group: string; index: number } | null>(null);

  function itemProps(group: string, index: number) {
    const mine = drag?.group === group;
    return {
      draggable: mine && drag?.from === index && drag.armed,
      onDragStart: (e: React.DragEvent) => {
        if (!mine || drag?.from !== index) return;
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(index));
      },
      onDragOver: (e: React.DragEvent) => {
        if (!mine) return;
        e.preventDefault();
        e.stopPropagation();
        if (over?.group !== group || over.index !== index) setOver({ group, index });
      },
      onDrop: (e: React.DragEvent) => {
        if (!mine || !drag) return;
        e.preventDefault();
        e.stopPropagation();
        if (drag.from !== index) onMove(group, drag.from, index);
        setDrag(null);
        setOver(null);
      },
      onDragEnd: () => {
        if (!mine) return;
        setDrag(null);
        setOver(null);
      },
      "data-drop-target": mine && over?.group === group && over.index === index && drag?.from !== index ? "" : undefined,
      "data-dragging": mine && drag?.from === index ? "" : undefined,
    };
  }

  function handleProps(group: string, index: number) {
    return {
      onMouseDown: () => setDrag({ group, from: index, armed: true }),
      onMouseUp: () => setDrag((d) => (d && d.group === group && d.from === index ? null : d)),
    };
  }

  return { itemProps, handleProps };
}

/** Classes to add to each draggable item so the drop position is visible. */
export const dragItemClass =
  "transition-colors data-[dragging]:opacity-40 data-[drop-target]:ring-2 data-[drop-target]:ring-purple-400";

/** Grip handle plus up/down buttons. The buttons also work on touch screens. */
export function ReorderControls({
  index,
  count,
  onMove,
  handle,
  label = "item",
  disabled = false,
}: {
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
  handle: { onMouseDown: () => void; onMouseUp: () => void };
  label?: string;
  disabled?: boolean;
}) {
  const btn =
    "rounded p-0.5 text-white/40 hover:bg-white/10 hover:text-white disabled:opacity-20 disabled:hover:bg-transparent disabled:hover:text-white/40";
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <span
        {...handle}
        title={`Drag to reorder this ${label}`}
        className={`cursor-grab rounded p-0.5 text-white/30 hover:text-white/70 active:cursor-grabbing ${disabled ? "pointer-events-none opacity-20" : ""}`}
      >
        <GripVertical size={15} />
      </span>
      <div className="flex flex-col">
        <button
          type="button"
          className={btn}
          disabled={disabled || index === 0}
          onClick={() => onMove(index, index - 1)}
          title={`Move ${label} up`}
          aria-label={`Move ${label} up`}
        >
          <ChevronUp size={13} />
        </button>
        <button
          type="button"
          className={btn}
          disabled={disabled || index === count - 1}
          onClick={() => onMove(index, index + 1)}
          title={`Move ${label} down`}
          aria-label={`Move ${label} down`}
        >
          <ChevronDown size={13} />
        </button>
      </div>
    </div>
  );
}
