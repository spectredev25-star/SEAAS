export type ImportType = "students" | "course_registrations";
export type CsvTable = { headers: string[]; rows: string[][]; delimiter: "," | ";" | "\t" | "xlsx" };

const MAX_CHARACTERS = 10 * 1024 * 1024;
const MAX_ROWS = 25_000;
const MAX_COLUMNS = 100;

function detectDelimiter(source: string): "," | ";" | "\t" {
  let quoted = false;
  const counts = new Map([[",", 0], [";", 0], ["\t", 0]]);
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { i += 1; continue; }
      quoted = !quoted;
    } else if (!quoted && (char === "\n" || char === "\r")) break;
    else if (!quoted && counts.has(char)) counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  return [",", ";", "\t"].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0))[0] as "," | ";" | "\t";
}

export function parseCsv(sourceText: string): CsvTable {
  if (sourceText.length > MAX_CHARACTERS) throw new Error("CSV exceeds the 10 MiB processing limit.");
  const source = sourceText.replace(/^\uFEFF/, "");
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(source)) {
    throw new Error("CSV contains unsupported control characters.");
  }
  const delimiter = detectDelimiter(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closedQuote = false;

  const pushField = () => {
    row.push(field);
    field = "";
    closedQuote = false;
    if (row.length > MAX_COLUMNS) throw new Error("CSV contains more than 100 columns.");
  };
  const pushRow = () => {
    pushField();
    if (row.some((cell) => cell.trim() !== "")) {
      rows.push(row);
      if (rows.length > MAX_ROWS + 1) throw new Error("CSV contains more than 25,000 data rows.");
    }
    row = [];
  };

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') { quoted = false; closedQuote = true; }
      else field += char;
      continue;
    }
    if (closedQuote && char !== delimiter && char !== "\r" && char !== "\n" && char !== " " && char !== "\t") {
      throw new Error("CSV contains characters after a closing quote.");
    }
    if (char === '"' && field.length === 0 && !closedQuote) quoted = true;
    else if (char === '"' && !closedQuote) throw new Error("CSV contains a quote inside an unquoted field.");
    else if (char === delimiter) pushField();
    else if (char === "\r" || char === "\n") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      pushRow();
    } else if (!closedQuote) field += char;
  }
  if (quoted) throw new Error("CSV contains an unterminated quoted field.");
  if (field.length > 0 || row.length > 0) pushRow();
  if (rows.length < 2) throw new Error("CSV must contain a header and at least one data row.");

  const headers = rows[0].map((header) => header.trim());
  if (headers.some((header) => !header)) throw new Error("Every CSV column must have a header.");
  const normalized = headers.map(normalizeHeader);
  if (new Set(normalized).size !== normalized.length) throw new Error("CSV contains duplicate column headers.");
  return { headers, rows: rows.slice(1), delimiter };
}

export function normalizeHeader(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

const ALIASES: Record<ImportType, Record<string, readonly string[]>> = {
  students: {
    matric_number: ["matric_number", "matric_no", "matriculation_number", "registration_number", "reg_no", "student_id"],
    first_name: ["first_name", "firstname", "given_name"],
    middle_name: ["middle_name", "middlename"],
    last_name: ["last_name", "lastname", "surname", "family_name"],
    student_name: ["student_name", "full_name", "name"],
    department: ["department", "department_name", "faculty_department"],
    programme: ["programme", "program", "programme_of_study", "course_of_study"],
    current_level: ["current_level", "level", "study_level"],
    admission_year: ["admission_year", "year_of_admission", "entry_year"],
    student_status: ["student_status", "status"],
    gender: ["gender", "sex"],
  },
  course_registrations: {
    matric_number: ["matric_number", "matric_no", "matriculation_number", "registration_number", "reg_no", "student_id"],
    course_code: ["course_code", "course", "course_id_code"],
    status: ["registration_status", "status"],
  },
};

export function suggestColumnMapping(headers: readonly string[], importType: ImportType): Record<string, string> {
  const normalizedHeaders = headers.map((header) => ({ original: header, normalized: normalizeHeader(header) }));
  const mapping: Record<string, string> = {};
  for (const [field, aliases] of Object.entries(ALIASES[importType])) {
    const matches = normalizedHeaders.filter((header) => aliases.includes(header.normalized));
    if (matches.length === 1) mapping[field] = matches[0].original;
  }
  return mapping;
}

export function splitUnambiguousStudentName(value: string): { first_name: string; last_name: string } | null {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length !== 2) return null;
  return { first_name: parts[0], last_name: parts[1] };
}
