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
