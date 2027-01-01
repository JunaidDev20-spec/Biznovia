import { z } from "zod";

export const ROSTER_CSV_TEMPLATE = "studentId,fullName,classGrade,section,email\n";

const HEADERS = ["studentId", "fullName", "classGrade", "section", "email"] as const;

export interface RosterCsvRow {
  rowNumber: number;
  studentCode: string;
  fullName: string;
  classGrade: string;
  section: string | null;
  email: string;
}

export interface RosterCsvIssue {
  rowNumber: number;
  studentCode?: string;
  message: string;
}

export interface RosterCsvParseResult {
  rows: RosterCsvRow[];
  rejected: RosterCsvIssue[];
  duplicates: RosterCsvIssue[];
}

function parseRecords(text: string): { records: string[][]; malformedRow: number | null } {
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let rowNumber = 1;
  let malformedRow: number | null = null;

  const pushRow = () => {
    row.push(field);
    const isBlank = row.every((value) => value.trim() === "");
    if (!isBlank) records.push(row);
    row = [];
    field = "";
    rowNumber += 1;
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i] ?? "";
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
        if (char === "\n") rowNumber += 1;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      pushRow();
    } else {
      field += char;
    }
  }

  if (inQuotes) malformedRow = rowNumber;
  if (field.length > 0 || row.length > 0) pushRow();
  return { records, malformedRow };
}

export function studentCodeKey(studentCode: string): string {
  return studentCode.trim().toLowerCase();
}

export function parseRosterCsv(input: string): RosterCsvParseResult {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (text.trim().length === 0) {
    return {
      rows: [],
      rejected: [{ rowNumber: 1, message: "CSV is empty" }],
      duplicates: [],
    };
  }

  const { records, malformedRow } = parseRecords(text);
  if (malformedRow !== null) {
    return {
      rows: [],
      rejected: [{ rowNumber: malformedRow, message: "A quoted value is missing its closing quote" }],
      duplicates: [],
    };
  }
  if (records.length === 0) {
    return {
      rows: [],
      rejected: [{ rowNumber: 1, message: "CSV is empty" }],
      duplicates: [],
    };
  }

  const header = records[0]?.map((value) => value.trim()) ?? [];
  const headerMatches = HEADERS.every((name, index) => header[index] === name) && header.length === HEADERS.length;
  if (!headerMatches) {
    return {
      rows: [],
      rejected: [{
        rowNumber: 1,
        message: "CSV header must be studentId,fullName,classGrade,section,email",
      }],
      duplicates: [],
    };
  }

  const dataRecords = records.slice(1);
  if (dataRecords.length === 0) {
    return {
      rows: [],
      rejected: [{ rowNumber: 2, message: "CSV has no student rows" }],
      duplicates: [],
    };
  }
  if (dataRecords.length > 500) {
    return {
      rows: [],
      rejected: [{ rowNumber: 2, message: "CSV cannot contain more than 500 students" }],
      duplicates: [],
    };
  }

  const rows: RosterCsvRow[] = [];
  const rejected: RosterCsvIssue[] = [];
  const duplicates: RosterCsvIssue[] = [];
  const seen = new Set<string>();

  dataRecords.forEach((record, index) => {
    const rowNumber = index + 2;
    const studentCode = (record[0] ?? "").trim();
    const fullName = (record[1] ?? "").trim();
    const classGrade = (record[2] ?? "").trim();
    const sectionRaw = (record[3] ?? "").trim();
    const emailRaw = (record[4] ?? "").trim().toLowerCase();
    const extra = record.length > HEADERS.length;

    if (!studentCode || !fullName || !classGrade || extra) {
      const missing = [
        !studentCode ? "student ID" : null,
        !fullName ? "full name" : null,
        !classGrade ? "class/grade" : null,
      ].filter(Boolean);
      rejected.push({
        rowNumber,
        studentCode: studentCode || undefined,
        message: extra
          ? "Row has more columns than the template"
          : `Missing required ${missing.join(", ")}`,
      });
      return;
    }
    if (studentCode.length > 64 || fullName.length > 128 || classGrade.length > 32 || sectionRaw.length > 32) {
      rejected.push({ rowNumber, studentCode, message: "A field exceeds its maximum length" });
      return;
    }
    if (!emailRaw) {
      rejected.push({ rowNumber, studentCode, message: "Personal email is required" });
      return;
    }
    if (emailRaw.length > 254 || !z.string().email().safeParse(emailRaw).success) {
      rejected.push({ rowNumber, studentCode, message: "Email is not valid" });
      return;
    }

    const key = studentCodeKey(studentCode);
    if (seen.has(key)) {
      duplicates.push({
        rowNumber,
        studentCode,
        message: "Duplicate student ID in this file",
      });
      return;
    }
    seen.add(key);
    rows.push({
      rowNumber,
      studentCode,
      fullName,
      classGrade,
      section: sectionRaw || null,
      email: emailRaw,
    });
  });

  return { rows, rejected, duplicates };
}
