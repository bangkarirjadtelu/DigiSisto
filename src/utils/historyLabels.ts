import type { BadgeTone } from '@/components/ui/Badge';

const EVENT_META_MAP: Record<string, { label: string; tone: BadgeTone }> = {
  CREATED: { label: 'Data Baru', tone: 'green' },
  UPDATED: { label: 'Pembaruan Data', tone: 'gray' },
  POSITION_CHANGED: { label: 'Perubahan Jabatan', tone: 'primary' },
  UNIT_CHANGED: { label: 'Perpindahan Unit', tone: 'amber' },
  STATUS_CHANGED: { label: 'Perubahan Status', tone: 'amber' },
  DEACTIVATED: { label: 'Dinonaktifkan', tone: 'red' },
  EXTERNAL_ASSIGNED: { label: 'Jabatan Eksternal', tone: 'primary' },
  IMPORTED: { label: 'Impor Excel', tone: 'green' },
  ASSIGN: { label: 'Penempatan', tone: 'green' },
  ASSIGNED: { label: 'Penempatan', tone: 'green' },
  REPLACE: { label: 'Pergantian Pemangku', tone: 'amber' },
  REPLACED: { label: 'Pergantian Pemangku', tone: 'amber' },
  VACATE: { label: 'Pengosongan Posisi', tone: 'gray' },
  VACATED: { label: 'Pengosongan Posisi', tone: 'gray' },
  ARCHIVE: { label: 'Diarsipkan', tone: 'gray' },
  ARCHIVED: { label: 'Diarsipkan', tone: 'gray' },
  LEGACY_NOTE: { label: 'Riwayat Sebelumnya', tone: 'gray' },
};

export interface HistoryChangeRow {
  field?: string;
  before?: string;
  after?: string;
  text?: string;
}

export interface FormattedHistoryItem {
  changes: HistoryChangeRow[];
  source?: string;
}

export function getHistoryEventMeta(code?: string | null): {
  label: string;
  tone: BadgeTone;
} {
  const key = (code || '').trim().toUpperCase();
  if (key && EVENT_META_MAP[key]) {
    return EVENT_META_MAP[key];
  }
  const readable = key
    ? key
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
    : 'Aktivitas';
  return { label: readable, tone: 'gray' };
}

export function formatCompactTimestamp(isoOrDate: string): string {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) {
    return isoOrDate;
  }
  const datePart = d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

const VALUE_FIELD_TRACKERS: Array<{ key: string; label: string }> = [
  { key: 'structuralPosition', label: 'Jabatan Struktural' },
  { key: 'unitCode', label: 'Unit Kerja' },
  { key: 'functionalLevel', label: 'Fungsional' },
  { key: 'workLocation', label: 'Lokasi Kerja' },
  { key: 'statusName', label: 'Status Pegawai' },
  { key: 'birthDate', label: 'Tanggal Lahir' },
  { key: 'gender', label: 'Jenis Kelamin' },
  { key: 'isActive', label: 'Status Aktif' },
];

const ID_DATE_VALUE_RE =
  /^\d{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Ags|Sep|Okt|Nov|Des)\s+\d{4}$/i;
const ISO_DATE_VALUE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_VALUE_RE = /^(?:DOSEN|TPA|OUTSOURCE)/i;
const FUNCTIONAL_VALUE_RE = /^(?:NJFA|AA|L|LK|GB|Utama|Madya|Muda|Terampil)(?:\s+\d+)?$/i;

function normVal(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function inferFieldLabel(
  before: string,
  after: string,
  oldValue?: Record<string, unknown> | null,
  newValue?: Record<string, unknown> | null,
  usedKeys?: Set<string>,
): string {
  if (oldValue && newValue) {
    for (const tracker of VALUE_FIELD_TRACKERS) {
      if (usedKeys?.has(tracker.key)) continue;
      const oldRaw = normVal(oldValue[tracker.key]);
      const newRaw = normVal(newValue[tracker.key]);
      if (oldRaw === newRaw) continue;
      if (
        oldRaw.toUpperCase() === before.toUpperCase() ||
        newRaw.toUpperCase() === after.toUpperCase()
      ) {
        usedKeys?.add(tracker.key);
        return tracker.label;
      }
    }
  }

  const probe = after !== '—' && after !== '-' && after ? after : before;
  if (/^(?:Laki-laki|Perempuan|L|P)$/i.test(probe)) return 'Jenis Kelamin';
  if (ID_DATE_VALUE_RE.test(probe) || ISO_DATE_VALUE_RE.test(probe)) return 'Tanggal Lahir';
  if (/^(?:Aktif|Nonaktif)$/i.test(probe)) return 'Status Aktif';
  if (STATUS_VALUE_RE.test(probe)) return 'Status Pegawai';
  if (FUNCTIONAL_VALUE_RE.test(probe)) return 'Fungsional';
  return 'Perubahan Data';
}

function capitalizeWords(text: string): string {
  return text.trim().replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function splitBalancedSegments(text: string): string[] {
  const segments: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;
    else if (ch === ',' && depth === 0) {
      const seg = text.slice(start, i).trim();
      if (seg) segments.push(seg);
      start = i + 1;
    }
  }
  const tail = text.slice(start).trim();
  if (tail) segments.push(tail);
  return segments;
}

/**
 * Formats an employee history description into clear per-field change rows
 * and an optional source caption so users immediately see what changed.
 */
export function formatHistoryItem(item: {
  description: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
}): FormattedHistoryItem {
  const description = (item.description || '').trim();
  if (!description) {
    return { changes: [{ text: 'Tidak ada rincian.' }] };
  }

  const importUpdateMatch = description.match(
    /^Diperbarui melalui impor\s+([^:]+):\s*(.+?)\.?$/,
  );
  if (importUpdateMatch) {
    const filename = importUpdateMatch[1]!.trim();
    const rest = importUpdateMatch[2]!.trim();
    const source = `Impor Excel · ${filename}`;

    // Structured format: "Jenis kelamin: — → Laki-laki; Tanggal lahir: — → 10 Mei 1993"
    const segments = rest.split(/\s*;\s*/).filter(Boolean);
    const structuredSegments = segments.map((seg) =>
      seg.match(/^([^:→]+?):\s*(.+?)\s*→\s*(.+)$/),
    );

    if (segments.length > 0 && structuredSegments.every((m): m is RegExpMatchArray => Boolean(m))) {
      return {
        source,
        changes: structuredSegments.map((m) => ({
          field: capitalizeWords(m[1]!),
          before: m[2]!.trim(),
          after: m[3]!.trim(),
        })),
      };
    }

    // Legacy summary format: "prev1 | prev2 → next1 | next2"
    const arrowIdx = rest.indexOf(' → ');
    if (arrowIdx !== -1) {
      const prevParts = rest.slice(0, arrowIdx).split(/\s*\|\s*/);
      const nextParts = rest.slice(arrowIdx + 3).split(/\s*\|\s*/);
      if (prevParts.length === nextParts.length) {
        const usedKeys = new Set<string>();
        return {
          source,
          changes: prevParts.map((prev, idx) => {
            const before = prev.trim() || '—';
            const after = (nextParts[idx] ?? '').trim() || '—';
            return {
              field: inferFieldLabel(before, after, item.oldValue, item.newValue, usedKeys),
              before,
              after,
            };
          }),
        };
      }
    }

    return { source, changes: [{ text: rest }] };
  }

  const importCreateMatch = description.match(
    /^Pegawai baru ditambahkan melalui impor\s+(.+?)\.?$/,
  );
  if (importCreateMatch) {
    return {
      source: `Impor Excel · ${importCreateMatch[1]!.trim()}`,
      changes: [{ text: 'Pegawai baru didaftarkan ke database aktif.' }],
    };
  }

  const importDeactivateMatch = description.match(
    /^Dinonaktifkan melalui sinkronisasi Excel\s*\(([^)]+)\)\s*(.+?)\.?$/,
  );
  if (importDeactivateMatch) {
    const reason = importDeactivateMatch[2]!.trim();
    return {
      source: `Impor Excel · ${importDeactivateMatch[1]!.trim()}`,
      changes: [{ text: `Dinonaktifkan ${reason}.` }],
    };
  }

  const manualEditMatch = description.match(/^Pembaruan data\s+[^:]+:\s*(.+?)\.?$/);
  if (manualEditMatch) {
    const rawParts = splitBalancedSegments(manualEditMatch[1]!);
    const parsedRows: HistoryChangeRow[] = [];

    for (const part of rawParts) {
      const m = part.match(/^([^(]+)\((.+?)\s*→\s*(.+)\)$/);
      if (m) {
        parsedRows.push({
          field: capitalizeWords(m[1]!),
          before: m[2]!.trim(),
          after: m[3]!.trim(),
        });
      }
    }

    if (parsedRows.length > 0) {
      return { source: 'Edit manual', changes: parsedRows };
    }
  }

  return { changes: [{ text: description }] };
}
