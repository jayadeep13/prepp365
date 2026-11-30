import { cn } from "@/lib/utils";

/**
 * Shared passage / data table printed above a question ("Study the table below…").
 * Stored as one paragraph per line; rows written "| a | b | c |" form a table
 * whose first row is the header.
 */
export function QuestionContext({ text, compact = false }: { text?: string; compact?: boolean }) {
  if (!text?.trim()) return null;

  // Group consecutive table rows together, keep everything else as paragraphs.
  const blocks: ({ kind: "p"; text: string } | { kind: "table"; rows: string[][] })[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    if (/^\|.*\|$/.test(line)) {
      const cells = line.slice(1, -1).split("|").map((c) => c.trim());
      const last = blocks[blocks.length - 1];
      if (last?.kind === "table") last.rows.push(cells);
      else blocks.push({ kind: "table", rows: [cells] });
    } else {
      blocks.push({ kind: "p", text: line });
    }
  }

  return (
    <div
      className={cn(
        "rounded-xl border border-purple-100 bg-purple-50/40",
        // Long reading passages scroll inside their box so the question stays in reach.
        compact ? "mb-2 p-3 text-xs" : "mb-4 max-h-[55vh] overflow-y-auto p-4 text-sm"
      )}
    >
      <div className={cn("space-y-2 leading-relaxed text-ink-soft", compact && "space-y-1.5")}>
        {blocks.map((b, i) =>
          b.kind === "p" ? (
            <p key={i}>{b.text}</p>
          ) : (
            <div key={i} className="overflow-x-auto">
              <table className="min-w-full border-collapse overflow-hidden rounded-lg bg-white text-center">
                <thead>
                  <tr>
                    {b.rows[0].map((c, ci) => (
                      <th key={ci} className="border border-surface-line bg-purple-100/60 px-3 py-1.5 font-semibold text-ink">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.slice(1).map((r, ri) => (
                    <tr key={ri}>
                      {r.map((c, ci) => (
                        <td key={ci} className="border border-surface-line px-3 py-1.5 text-ink tabular-nums">
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>
    </div>
  );
}
