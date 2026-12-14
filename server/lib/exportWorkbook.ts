import * as XLSX from 'xlsx';

const FORMULA_PREFIX_RE = /^[\s]*[=+\-@\t\r]/;

function sanitizeWorkbookCell(value: unknown): string | number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  const text = value === null || value === undefined ? '' : String(value);
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return FORMULA_PREFIX_RE.test(normalized) ? `'${normalized}` : normalized;
}

export function buildXlsxBuffer(
  sheetName: string,
  headers: string[],
  rows: Array<Array<unknown>>,
): Buffer {
  const safeSheetName = sheetName.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Laporan';
  const matrix: Array<Array<string | number>> = [
    headers.map((h) => sanitizeWorkbookCell(h)),
    ...rows.map((row) => row.map((cell) => sanitizeWorkbookCell(cell))),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(matrix);

  // Hitung lebar kolom otomatis agar semua teks terbaca rapi tanpa menumpuk
  const colWidths = headers.map((header, colIdx) => {
    let maxLen = String(header).length;
    for (const row of rows) {
      const val = row[colIdx];
      const len = val === null || val === undefined ? 0 : String(val).length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 4, 10), 48) };
  });
  worksheet['!cols'] = colWidths;

  if (headers.length > 0 && rows.length > 0) {
    const endCol = XLSX.utils.encode_col(headers.length - 1);
    worksheet['!autofilter'] = { ref: `A1:${endCol}${rows.length + 1}` };
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName);
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
