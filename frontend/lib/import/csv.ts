/**
 * A CSV reader for Devpost gallery exports.
 *
 * The export is whatever the organizer downloaded, so quoted commas and
 * doubled quotes have to survive. A split on commas would break the first
 * project whose title contains one.
 */

export function parseCsv(text: string): Record<string, string>[] {
  const rows = splitRows(text.replace(/^\uFEFF/, ""));

  if (rows.length === 0) {
    return [];
  }

  const headers = rows[0]!.map((header) => header.trim());
  const records: Record<string, string>[] = [];

  for (const row of rows.slice(1)) {
    if (row.every((cell) => cell.trim().length === 0)) {
      continue;
    }

    const record: Record<string, string> = {};

    for (let i = 0; i < headers.length; i += 1) {
      const header = headers[i];
      if (header === undefined || header.length === 0) {
        continue;
      }
      record[header] = (row[i] ?? "").trim();
    }

    records.push(record);
  }

  return records;
}

function splitRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;

    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
      continue;
    }

    if (char === ",") {
      row.push(cell);
      cell = "";
      continue;
    }

    if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }

    if (char === "\r") {
      continue;
    }

    cell += char;
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

export function csvField(record: Record<string, string>, names: string[]): string {
  const keys = Object.keys(record);

  for (const name of names) {
    const found = keys.find((key) => key.toLowerCase() === name.toLowerCase());
    if (found !== undefined) {
      return record[found] ?? "";
    }
  }

  return "";
}
