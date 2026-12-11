/**
 * Word (.docx) → plain text for the mock-test parser.
 *
 * mammoth's raw-text mode flattens a Word table into one cell per line, which
 * loses data-interpretation tables completely. Converting to HTML first keeps
 * the table structure, so each row comes out as "| a | b | c |" — the format
 * the parser and the question page already use for tables. A cell with
 * several lines (e.g. "Year" + "वर्ष") becomes "Year / वर्ष".
 */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

/** Inline HTML → text, with <br> as a newline. */
function inlineText(html: string): string {
  return decode(html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""));
}

function cellText(cellHtml: string): string {
  const paras = [...cellHtml.matchAll(/<(p|h\d|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => inlineText(m[2]));
  const parts = (paras.length ? paras : [inlineText(cellHtml)])
    .flatMap((p) => p.split("\n"))
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  // "|" inside a cell would break the row format.
  return parts.join(" / ").replace(/\|/g, "/");
}

function tableToLines(tableHtml: string): string[] {
  const rows = [...tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  return rows
    .map((r) => [...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => cellText(c[1])))
    .filter((cells) => cells.some(Boolean))
    .map((cells) => `| ${cells.join(" | ")} |`);
}

export function docxHtmlToText(html: string): string {
  const out: string[] = [];
  // Tables first (they can contain <p>), then the paragraphs between them.
  const parts = html.split(/(<table\b[\s\S]*?<\/table>)/i);
  for (const part of parts) {
    if (/^<table\b/i.test(part)) {
      out.push(...tableToLines(part));
      continue;
    }
    for (const m of part.matchAll(/<(p|h\d|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
      for (const line of inlineText(m[2]).split("\n")) out.push(line.replace(/[ \t]+/g, " ").trim());
    }
  }
  return out.join("\n");
}

export async function docxToText(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.convertToHtml({ buffer });
  return docxHtmlToText(value);
}
