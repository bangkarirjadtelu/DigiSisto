const FORMULA_PREFIX_RE = /^[\s]*[=+\-@\t\r]/;

export function sanitizeCsvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const safeValue = FORMULA_PREFIX_RE.test(normalized) ? `'${normalized}` : normalized;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map((item) => sanitizeCsvCell(item)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','));
  // BOM UTF-8 agar Excel membaca karakter Unicode / tanda hubung em dengan benar
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}
