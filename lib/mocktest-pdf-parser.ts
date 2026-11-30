export type MatchItem = { text: string; textHindi?: string };

export type ParsedQuestion = {
  text: string;
  textHindi?: string;
  options: string[];
  optionsHindi?: string[];
  correctIndex: number;
  /** Undefined when the file had no "Marks:" line — the editor fills in the test default. */
  marks?: number;
  /** Undefined when the file had no "Negative:" line — the editor fills in the test default. */
  negativeMarks?: number;
  matchLeft?: MatchItem[];
  matchRight?: MatchItem[];
  /** Shared passage / data table printed above the question ("Study the table below…"). Tables are "| a | b |" rows. */
  context?: string;
  /** Worked solution — shown only on the result page, never while attempting. */
  explanation?: string;
};

// The exact format admins must follow when typing a question paper in Word
// (.docx — recommended, keeps Hindi intact) or exporting it to PDF. Shown in
// the admin UI next to the upload button. A Hindi line placed directly below
// its English question/option line is picked up as that line's translation.
export const MOCK_TEST_TEMPLATE = `Q1. What is the capital of France?
फ्रांस की राजधानी क्या है?
A) London
लंदन
B) Paris
पेरिस
C) Berlin
बर्लिन
D) Madrid
मैड्रिड
Answer: B
Solution: Paris is the capital of France.
समाधान: फ्रांस की राजधानी पेरिस है।
Marks: 2
Negative: 0.5

Study the table below and answer the question.
Year Sales Profit
2021 150 25
2022 225 40
Q2. In which year was the profit higher?
A) 2021
B) 2022
Answer: B

Q3. Match the following:
List-I | List-II
A. Tiger | 1. Bird
B. Eagle | 2. Reptile
C. Cobra | 3. Mammal
A) A-3, B-1, C-2
B) A-1, B-2, C-3
C) A-2, B-3, C-1
D) A-3, B-2, C-1
Answer: A

Q4. Arrange the following in increasing order:
A 0.5
B 0.05
C 0.005
A) A, B, C
B) C, B, A
Answer: B`;

const QUESTION_START = /^Q\s*\d+\s*[.):]/i;
// "A) text", "A. text", "A: text", "(a) text", "(A) text"
const OPTION_LINE = /^(?:\(([A-Za-z])\)|([A-Za-z])[.):])\s*(.+)$/;
const ANSWER_LINE = /^(?:Answer|Ans|Correct\s*Answer)\s*[:.\-]\s*\(?([A-Za-z])\)?/i;
const MARKS_LINE = /^Marks?\s*[:\-]\s*\+?(\d+(?:\.\d+)?)/i;
const NEGATIVE_LINE = /^(?:Negative(?:\s*Marks?)?|Minus)\s*[:\-]\s*-?(\d+(?:\.\d+)?)/i;
const DEVANAGARI_TEXT = /[ऀ-ॿ]/;
// "Solution: …", "Explanation - …", "समाधान: …" — the worked answer that follows "Answer: X".
const SOLUTION_LINE = /^(?:Solution|Explanation|Sol|Expl?|Rationale|समाधान|व्याख्या)\s*[:.\-–]\s*/i;
// The first line of a shared passage / data table that belongs to the NEXT question.
const PREAMBLE_LINE =
  /^(?:Study|Read|Directions?|Consider the following|Refer|Answer the (?:following|questions)|Given below is|Passage|Comprehension|Look at|Observe|निर्देश|गद्यांश)\b/i;
// Page footers that PDF extraction inserts, e.g. "-- 7 of 30 --", "Page 3 of 10".
const PAGE_MARKER = /^(?:--\s*\d+\s+of\s+\d+\s*--|Page\s+\d+\s+(?:of\s+\d+)?)$/i;
// "A 0.0001" / "(B) Interpersonal" — a lettered statement row inside the question (no "." after the letter).
const STATEMENT_ROW = /^\(?([A-H])\)?\s+(\S.*)$/;
const INSTRUCTION_LINE = /^(?:Choose|Select|Identify|Pick|Mark|In the light of)\b/i;
const HINDI_INSTRUCTION = /^(?:नीचे|उपर्युक्त|उपयुक्त|निम्नलिखित विकल्प)/;
const OWN_LINE = /^(?:Assertion|Reason|Statement\s*(?:I{1,2}|[12])\b)\s*[A-Z]?\s*[:(]/i;

// Match-the-following helpers.
const MATCH_QUESTION = /match|list\s*[-–]?\s*i\b|column\s*[-–]?\s*(?:i\b|a\b|1\b)|सुमेलित|मिलान/i;
// A line made up only of column headers, e.g. "List-I", "List-I | List-II", "Column A   Column B".
// Also "LIST-I (Syllogism)" and "सूची-II (मूड और आकृति)" — a header with a parenthesised caption.
const MATCH_HEADER = /^(?:(?:list|column|सूची|स्तंभ)\s*[-–]?\s*(?:i{1,2}|[12ab])\s*(?:\([^)]*\)?)?\s*[|\t]?\s*)+$/i;
const MATCH_LEFT = /^\(?([A-Z])[.)]\s*(.+)$/;
const MATCH_RIGHT = /^\(?(\d{1,2}|i{1,3}|iv|v|vi{1,3}|ix|x)[.)]\s*(.+)$/;
const MATCH_COMBINED = /^\(?([A-Z])[.)]\s*(.+?)\s+\(?(\d{1,2}|i{1,3}|iv|v|vi{1,3})[.)]\s*(.+)$/;
// An option whose body is an answer code such as "A-2, B-1, C-3", "A→2 B→1" or "2 1 3 4".
const MAPPING_OPTION = /^(?:[A-Z]\s*[-–→:=>]+\s*\(?(?:\d{1,2}|[ivx]{1,4})\)?[\s,;]*){2,}$|^(?:\(?(?:\d{1,2}|[ivx]{1,4})\)?[\s,;-]+){1,}\(?(?:\d{1,2}|[ivx]{1,4})\)?$/i;

function optionMatch(line: string): { letter: string; body: string } | null {
  const m = line.match(OPTION_LINE);
  if (!m) return null;
  return { letter: (m[1] ?? m[2]).toUpperCase(), body: m[3].trim() };
}

function appendHindi(item: MatchItem, line: string) {
  item.textHindi = item.textHindi ? `${item.textHindi} ${line}` : line;
}

// ---- Shared passage / table ("context") formatting ----

const NUMERIC_TOKEN = /^[-+]?[\d.,%₹$]+$/;

/** Splits a table row on whitespace, gluing "B." + "Com." back into one header cell. */
function tableCells(line: string): string[] {
  if (line.includes("\t")) return line.split(/\t+/).map((c) => c.trim()).filter(Boolean);
  const raw = line.split(/\s+/);
  const cells: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (/^[A-Za-z]\.$/.test(raw[i]) && i + 1 < raw.length && !NUMERIC_TOKEN.test(raw[i + 1])) {
      cells.push(`${raw[i]} ${raw[i + 1]}`);
      i++;
    } else cells.push(raw[i]);
  }
  return cells;
}

/** A data row: 3+ cells, every cell after the first is a number ("2021 150 25 50"). */
function isNumericRow(line: string) {
  const cells = tableCells(line);
  return cells.length >= 3 && cells.slice(1).every((c) => NUMERIC_TOKEN.test(c));
}

/**
 * Turns the raw lines of a passage / data-table preamble into display text:
 * wrapped lines are re-joined into paragraphs (one per line in the output) and
 * data tables become "| a | b |" rows that the question page renders as a table.
 */
export function formatContext(lines: string[]): string {
  const out: string[] = [];
  let para = "";
  const flush = () => {
    if (para) out.push(para.trim());
    para = "";
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const numeric = isNumericRow(line);
    const nextNumeric = i + 1 < lines.length && isNumericRow(lines[i + 1]);
    // Header row directly above numeric rows with the same column count.
    const header =
      !numeric && nextNumeric && !DEVANAGARI_TEXT.test(line) && tableCells(line).length === tableCells(lines[i + 1]).length;
    if (numeric || header) {
      flush();
      out.push(`| ${tableCells(line).join(" | ")} |`);
      continue;
    }
    const prev = para.trim();
    const scriptChanged = prev && DEVANAGARI_TEXT.test(prev) !== DEVANAGARI_TEXT.test(line);
    if (prev && (/[.?!:।]$/.test(prev) || scriptChanged)) flush();
    para += para ? ` ${line}` : line;
  }
  flush();
  return out.join("\n");
}

/** True when a later line of the question body (before the options) starts with statement row `letter`. */
function hasLaterRow(lines: string[], from: number, letter: string): boolean {
  for (let j = from + 1; j < lines.length; j++) {
    const l = lines[j];
    if (optionMatch(l) || ANSWER_LINE.test(l)) return false;
    if (new RegExp(`^\\(?${letter}\\)?(?:\\s|$)`).test(l)) return true;
  }
  return false;
}

type BlockResult =
  | { question?: ParsedQuestion; error?: string; usedMatch: boolean; trailing: string[] }
  | null;

function parseBlock(block: string, allowMatch: boolean, context?: string): BlockResult {
  const lines = block
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !PAGE_MARKER.test(l));
  if (lines.length === 0 || !QUESTION_START.test(lines[0])) return null;

  const firstLineMatch = lines[0].match(/^Q\s*\d+\s*[.):]\s*(.*)$/i);
  let questionText = firstLineMatch?.[1]?.trim() ?? "";
  let questionTextHindi = "";
  const options: string[] = [];
  const optionsHindi: string[] = [];
  const matchLeft: MatchItem[] = [];
  const matchRight: MatchItem[] = [];
  let lastMatchItem: MatchItem | null = null;
  let answerLetter: string | null = null;
  let marks: number | undefined;
  let negativeMarks: number | undefined;
  let nextStatement = "A";
  let statementLetter: string | null = null;
  let hindiPrefixed = false;

  let i = 1;
  const isControlLine = (l: string) => ANSWER_LINE.test(l) || MARKS_LINE.test(l) || NEGATIVE_LINE.test(l);

  // Question body: everything up to the first option. A Devanagari line here is the
  // question's Hindi translation. Match-the-following questions also carry a
  // two-column table here, whose rows look like options ("A. Tiger") — those are
  // only treated as the real options once their body is an answer code ("A-2, B-1").
  const isMatch = () => allowMatch && (MATCH_QUESTION.test(questionText) || MATCH_QUESTION.test(questionTextHindi));

  while (i < lines.length && !isControlLine(lines[i])) {
    const line = lines[i];

    if (isMatch()) {
      const opt = optionMatch(line);
      if (opt && MAPPING_OPTION.test(opt.body.replace(/\s+/g, " "))) break; // options start here

      if (MATCH_HEADER.test(line)) {
        // The header repeats when a table breaks across pages; what follows continues the
        // List-I cell of the row that was cut, not the List-II cell printed before the break.
        if (matchLeft.length) lastMatchItem = matchLeft[matchLeft.length - 1];
        i++;
        continue;
      }
      if (INSTRUCTION_LINE.test(line) || HINDI_INSTRUCTION.test(line)) lastMatchItem = null;
      if (line.includes("|") || line.includes("\t")) {
        const [l, r] = line.split(/\s*[|\t]+\s*/);
        const left = l?.match(MATCH_LEFT);
        const right = r?.match(MATCH_RIGHT);
        if (left || right) {
          if (left) matchLeft.push((lastMatchItem = { text: left[2].trim() }));
          if (right) matchRight.push((lastMatchItem = { text: right[2].trim() }));
          i++;
          continue;
        }
      }
      const combined = line.match(MATCH_COMBINED);
      if (combined) {
        matchLeft.push({ text: combined[2].trim() });
        matchRight.push((lastMatchItem = { text: combined[4].trim() }));
        i++;
        continue;
      }
      const right = line.match(MATCH_RIGHT);
      if (right) {
        matchRight.push((lastMatchItem = { text: right[2].trim() }));
        i++;
        continue;
      }
      const left = line.match(MATCH_LEFT);
      if (left) {
        matchLeft.push((lastMatchItem = { text: left[2].trim() }));
        i++;
        continue;
      }
      if (DEVANAGARI_TEXT.test(line) && lastMatchItem) {
        appendHindi(lastMatchItem, line);
        i++;
        continue;
      }
      // A List-I / List-II cell that wrapped onto a second line.
      if (lastMatchItem && !INSTRUCTION_LINE.test(line)) {
        lastMatchItem.text += ` ${line}`;
        i++;
        continue;
      }
    } else {
      if (optionMatch(line)) break;

      // Statement table rows: "A 0.0001", "B Interpersonal" (or, from a Word table, "A" alone
      // with the statement on the next line). Rewritten as "A. …" so the page lists them.
      let row = line.match(STATEMENT_ROW);
      let consumed = 1;
      if (!row && line === nextStatement && i + 1 < lines.length) {
        row = [line, line, lines[i + 1]] as unknown as RegExpMatchArray;
        consumed = 2;
      }
      if (row && row[1] === nextStatement && (nextStatement !== "A" || hasLaterRow(lines, i, "B"))) {
        questionText += ` ${row[1]}. ${row[2].trim()}`;
        statementLetter = row[1];
        hindiPrefixed = false;
        nextStatement = String.fromCharCode(row[1].charCodeAt(0) + 1);
        i += consumed;
        continue;
      }
      if (INSTRUCTION_LINE.test(line)) statementLetter = null;
    }

    if (DEVANAGARI_TEXT.test(line)) {
      // Hindi under a statement row is that statement's translation — label it the same way.
      const piece = statementLetter && !hindiPrefixed ? `${statementLetter}. ${line}` : line;
      if (statementLetter) hindiPrefixed = true;
      const sep = HINDI_INSTRUCTION.test(line) || /^(?:अभिकथन|कारण|कथन)\s/.test(line) ? "\n" : " ";
      questionTextHindi += questionTextHindi ? `${sep}${piece}` : piece;
    } else {
      // "Choose the correct answer…", "Assertion A: …", "Reason R: …" start their own line.
      const sep = INSTRUCTION_LINE.test(line) || OWN_LINE.test(line) ? "\n" : " ";
      questionText += questionText ? `${sep}${line}` : line;
    }
    i++;
  }

  // Options, then "Answer:", then the solution. Anything after the solution that starts a new
  // passage / table ("Study the table below…") belongs to the next question.
  let mode: "options" | "after" | "solution" | "trailing" = "options";
  const explanationParts: string[] = [];
  const trailing: string[] = [];
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (mode === "trailing") {
      trailing.push(line);
      continue;
    }
    const answerMatch = line.match(ANSWER_LINE);
    const marksMatch = line.match(MARKS_LINE);
    const negativeMatch = line.match(NEGATIVE_LINE);
    const solutionMatch = line.match(SOLUTION_LINE);
    const opt = optionMatch(line);
    if (answerMatch) {
      answerLetter = answerMatch[1].toUpperCase();
      if (mode === "options") mode = "after";
    } else if (marksMatch) {
      marks = parseFloat(marksMatch[1]);
    } else if (negativeMatch) {
      negativeMarks = parseFloat(negativeMatch[1]);
    } else if (mode !== "options" && PREAMBLE_LINE.test(line)) {
      mode = "trailing";
      trailing.push(line);
    } else if (solutionMatch) {
      mode = "solution";
      const body = line.slice(solutionMatch[0].length).trim();
      if (body) explanationParts.push(body);
      else explanationParts.push("");
    } else if (mode !== "options") {
      // Wrapped solution text (never an option — options are closed once the answer is given).
      if (explanationParts.length === 0) explanationParts.push(line);
      else {
        const last = explanationParts.length - 1;
        explanationParts[last] = explanationParts[last] ? `${explanationParts[last]} ${line}` : line;
      }
    } else if (opt) {
      options.push(opt.body);
      optionsHindi.push("");
    } else if (DEVANAGARI_TEXT.test(line) && options.length > 0) {
      // An unlettered Devanagari line right after an option is that option's Hindi translation.
      const last = options.length - 1;
      optionsHindi[last] = optionsHindi[last] ? `${optionsHindi[last]} ${line}` : line;
    } else if (options.length > 0) {
      // Wrapped continuation of the previous option.
      options[options.length - 1] += ` ${line}`;
    }
  }

  const preview = questionText.slice(0, 60) || block.slice(0, 60).trim();
  const usedMatch = matchLeft.length + matchRight.length > 0;
  const fail = (error: string) => ({ error, usedMatch, trailing });
  if (!questionText) return fail(`Skipped a block with no question text near: "${preview}..."`);
  if (options.length < 2) return fail(`"${preview}..." — found fewer than 2 options, skipped.`);
  if (!answerLetter) return fail(`"${preview}..." — no "Answer: <letter>" line found, skipped.`);
  const correctIndex = answerLetter.charCodeAt(0) - "A".charCodeAt(0);
  if (correctIndex < 0 || correctIndex >= options.length) {
    return fail(`"${preview}..." — answer letter "${answerLetter}" doesn't match any option, skipped.`);
  }

  const explanation = explanationParts.map((p) => p.trim()).filter(Boolean).join("\n");
  return {
    usedMatch,
    trailing,
    question: {
      text: questionText.trim(),
      textHindi: questionTextHindi.trim() || undefined,
      options,
      optionsHindi: optionsHindi.some(Boolean) ? optionsHindi : undefined,
      correctIndex,
      marks,
      negativeMarks,
      matchLeft: usedMatch ? matchLeft : undefined,
      matchRight: usedMatch ? matchRight : undefined,
      context: context || undefined,
      explanation: explanation || undefined,
    },
  };
}

/**
 * Parses text extracted from an admin-authored PDF / Word file into
 * structured questions. Expects the MOCK_TEST_TEMPLATE format — one question
 * per block starting with "Q<number>.", lettered options, an "Answer: <letter>"
 * line, optional "Solution:" lines, and optional "Marks: <n>" / "Negative: <n>" lines.
 * A passage or data table printed above a question is attached to that question as its context.
 */
export function parseMockTestText(raw: string): { questions: ParsedQuestion[]; errors: string[] } {
  const errors: string[] = [];
  const questions: ParsedQuestion[] = [];

  const text = raw.replace(/\r\n/g, "\n").replace(/\u00a0/g, " ");
  const blocks = text.split(/\n(?=\s*Q\s*\d+\s*[.):])/i);

  // Lines that precede a question (before Q1, or after the previous question's solution).
  let pending: string[] = [];
  const cleanLines = (b: string) =>
    b.split("\n").map((l) => l.trim()).filter((l) => l && !PAGE_MARKER.test(l));

  for (const block of blocks) {
    if (!QUESTION_START.test(block.trim())) {
      pending = cleanLines(block);
      continue;
    }
    const context = pending.length ? formatContext(pending) : undefined;
    let result = parseBlock(block, true, context);
    // A normal question that merely mentions "match" (e.g. "Who won the match?") —
    // retry it as a plain MCQ if the match-table reading didn't work out.
    if (result?.error && result.usedMatch) result = parseBlock(block, false, context) ?? result;
    pending = result?.trailing ?? [];
    if (!result) continue;
    if (result.error) errors.push(result.error);
    else if (result.question) questions.push(result.question);
  }

  return { questions, errors };
}
