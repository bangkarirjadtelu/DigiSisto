export type RetirementFilterKey =
  | 'all'
  | 'retired'
  | 'within_1y'
  | '1_to_3y'
  | 'beyond_3y'
  | 'missing_dob';

export type RetirementBucket = Exclude<RetirementFilterKey, 'all'> | 'not_applicable';

export const RETIREMENT_FILTER_OPTIONS: ReadonlyArray<{
  value: RetirementFilterKey;
  label: string;
}> = [
  { value: 'all', label: 'Semua Masa Purna' },
  { value: 'retired', label: 'Sudah Purna' },
  { value: 'within_1y', label: 'Purna ≤ 1 Tahun' },
  { value: '1_to_3y', label: 'Purna 1–3 Tahun' },
  { value: 'beyond_3y', label: 'Purna > 3 Tahun' },
  { value: 'missing_dob', label: 'Belum Ada Tgl Lahir' },
];

export function normalizeRetirementFilter(raw: string | null | undefined): RetirementFilterKey {
  const val = (raw || '').trim();
  if (
    val === 'retired' ||
    val === 'within_1y' ||
    val === '1_to_3y' ||
    val === 'beyond_3y' ||
    val === 'missing_dob'
  ) {
    return val;
  }
  return 'all';
}

export function getRetirementBucket(summary: RetirementSummary): RetirementBucket {
  if (!summary.isEligible) return 'not_applicable';
  if (summary.birthDate === null || summary.totalRemainingMonths === null) return 'missing_dob';
  if (summary.isRetired) return 'retired';
  if (summary.totalRemainingMonths <= 12) return 'within_1y';
  if (summary.totalRemainingMonths <= 36) return '1_to_3y';
  return 'beyond_3y';
}

export function matchesRetirementFilter(
  summary: RetirementSummary,
  filter: RetirementFilterKey,
): boolean {
  if (filter === 'all') return true;
  return getRetirementBucket(summary) === filter;
}

export interface RetirementSummary {
  birthDate: string | null;
  ageYears: number | null;
  ageLabel: string;
  retirementAge: number | null;
  retirementDate: string | null;
  isEligible: boolean;
  isRetired: boolean;
  isApproaching: boolean;
  remainingYears: number | null;
  remainingMonths: number | null;
  totalRemainingMonths: number | null;
  overdueYears: number | null;
  overdueMonths: number | null;
  remainingLabel: string;
  detailLabel: string;
  tone: 'red' | 'amber' | 'neutral';
}

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function toIsoDate({ year, month, day }: CalendarDate): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getCurrentJakartaDate(): CalendarDate {
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [y, m, d] = formatted.split('-').map((part) => Number.parseInt(part, 10));
  return { year: y!, month: m!, day: d! };
}

function parseReferenceDate(referenceDate?: Date | string): CalendarDate {
  if (!referenceDate) {
    return getCurrentJakartaDate();
  }
  if (typeof referenceDate === 'string') {
    const parsed = parseBirthDateToIso(referenceDate, 2200);
    if (parsed) {
      const [y, m, d] = parsed.split('-').map((part) => Number.parseInt(part, 10));
      return { year: y!, month: m!, day: d! };
    }
    return getCurrentJakartaDate();
  }
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(referenceDate);
  const [y, m, d] = formatted.split('-').map((part) => Number.parseInt(part, 10));
  return { year: y!, month: m!, day: d! };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function compareDates(a: CalendarDate, b: CalendarDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function fullMonthsBetween(from: CalendarDate, to: CalendarDate): number {
  let months = (to.year - from.year) * 12 + (to.month - from.month);
  if (to.day < from.day) {
    months -= 1;
  }
  return Math.max(0, months);
}

/**
 * Mengonversi nilai tanggal lahir (YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, atau serial Excel)
 * menjadi format ISO YYYY-MM-DD yang valid, atau null jika kosong / tidak valid.
 */
export function parseBirthDateToIso(
  raw: string | number | Date | null | undefined,
  maxYear = new Date().getUTCFullYear(),
): string | null {
  if (raw === null || raw === undefined) return null;

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    const year = raw.getUTCFullYear();
    const month = raw.getUTCMonth() + 1;
    const day = raw.getUTCDate();
    if (year < 1920 || year > maxYear || !isValidCalendarDate(year, month, day)) return null;
    return toIsoDate({ year, month, day });
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1000 && raw < 100000) {
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    const year = dt.getUTCFullYear();
    const month = dt.getUTCMonth() + 1;
    const day = dt.getUTCDate();
    if (year < 1920 || year > maxYear || !isValidCalendarDate(year, month, day)) return null;
    return toIsoDate({ year, month, day });
  }

  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === '-' || trimmed === '—') return null;

  if (/^\d{5}(\.\d+)?$/.test(trimmed)) {
    return parseBirthDateToIso(Number.parseFloat(trimmed), maxYear);
  }

  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const year = Number.parseInt(isoMatch[1]!, 10);
    const month = Number.parseInt(isoMatch[2]!, 10);
    const day = Number.parseInt(isoMatch[3]!, 10);
    if (year < 1920 || year > maxYear || !isValidCalendarDate(year, month, day)) return null;
    return toIsoDate({ year, month, day });
  }

  const idMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (idMatch) {
    const day = Number.parseInt(idMatch[1]!, 10);
    const month = Number.parseInt(idMatch[2]!, 10);
    const year = Number.parseInt(idMatch[3]!, 10);
    if (year < 1920 || year > maxYear || !isValidCalendarDate(year, month, day)) return null;
    return toIsoDate({ year, month, day });
  }

  return null;
}

export function formatBirthDateId(birthDate: string | null | undefined): string {
  const iso = parseBirthDateToIso(birthDate, 2200);
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map((part) => Number.parseInt(part, 10));
  const monthName = MONTH_NAMES_ID[(m || 1) - 1] || '';
  return `${d} ${monthName} ${y}`;
}

/**
 * Menentukan Batas Usia Pensiun (BUP) aktif pegawai berdasarkan status & JFA:
 * - TPA (Tetap, Profesional Full Time, Perbantuan): 56 tahun
 * - Dosen (Tetap, Profesional Full Time, Perbantuan) NJFA / AA / L / LK: 65 tahun
 * - Dosen (Tetap, Profesional Full Time, Perbantuan) GB (Guru Besar): 70 tahun
 * - Part Time, Kontrak, Outsourcing, Nonaktif: null (tampil "—")
 */
export function resolveRetirementAgeLimit(
  statusName: string | null | undefined,
  functionalLevel?: string | null,
): number | null {
  const upperStatus = (statusName || '').trim().toUpperCase();
  if (!upperStatus) return null;

  if (
    upperStatus.includes('NONAKTIF') ||
    upperStatus.includes('OUTSOURC') ||
    upperStatus.includes('PART TIME') ||
    upperStatus.includes('PART-TIME') ||
    upperStatus.includes('KONTRAK')
  ) {
    return null;
  }

  const isEligibleCategory =
    upperStatus.includes('TETAP') ||
    upperStatus.includes('FULL TIME') ||
    upperStatus.includes('FULLTIME') ||
    upperStatus.includes('PERBANTUAN');

  if (!isEligibleCategory) return null;

  if (upperStatus.includes('DOSEN')) {
    const cleanedFunc = (functionalLevel || '').trim().toUpperCase().replace(/—/g, '').trim();
    const firstToken = cleanedFunc.split(/[\s/\-_.,()]+/)[0] || '';
    if (firstToken === 'GB' || cleanedFunc.includes('GURU BESAR')) {
      return 70;
    }
    if (
      !firstToken ||
      firstToken === 'NJFA' ||
      firstToken === 'AA' ||
      firstToken === 'L' ||
      firstToken === 'LK' ||
      cleanedFunc.includes('LEKTOR') ||
      cleanedFunc.includes('ASISTEN AHLI')
    ) {
      return 65;
    }
    return 65;
  }

  if (upperStatus.includes('TPA')) {
    return 56;
  }

  return null;
}

export function calculateRetirementSummary(params: {
  birthDate?: string | null;
  statusName?: string | null;
  functionalLevel?: string | null;
  referenceDate?: Date | string;
}): RetirementSummary {
  const normalizedBirthDate = parseBirthDateToIso(params.birthDate);
  const retirementAge = resolveRetirementAgeLimit(params.statusName, params.functionalLevel);
  const today = parseReferenceDate(params.referenceDate);

  if (!normalizedBirthDate) {
    return {
      birthDate: null,
      ageYears: null,
      ageLabel: '—',
      retirementAge,
      retirementDate: null,
      isEligible: retirementAge !== null,
      isRetired: false,
      isApproaching: false,
      remainingYears: null,
      remainingMonths: null,
      totalRemainingMonths: null,
      overdueYears: null,
      overdueMonths: null,
      remainingLabel: '—',
      detailLabel: retirementAge ? `BUP ${retirementAge} thn · Tanggal lahir belum diisi` : '—',
      tone: 'neutral',
    };
  }

  const [bY, bM, bD] = normalizedBirthDate.split('-').map((p) => Number.parseInt(p, 10));
  const birth: CalendarDate = { year: bY!, month: bM!, day: bD! };

  let ageYears = today.year - birth.year;
  if (today.month < birth.month || (today.month === birth.month && today.day < birth.day)) {
    ageYears -= 1;
  }
  ageYears = Math.max(0, ageYears);
  const ageLabel = `${ageYears} thn`;

  if (retirementAge === null) {
    return {
      birthDate: normalizedBirthDate,
      ageYears,
      ageLabel,
      retirementAge: null,
      retirementDate: null,
      isEligible: false,
      isRetired: false,
      isApproaching: false,
      remainingYears: null,
      remainingMonths: null,
      totalRemainingMonths: null,
      overdueYears: null,
      overdueMonths: null,
      remainingLabel: '—',
      detailLabel: 'Tidak berlaku batas masa purna',
      tone: 'neutral',
    };
  }

  const targetYear = birth.year + retirementAge;
  const retireDateObj: CalendarDate = {
    year: targetYear,
    month: birth.month,
    day: Math.min(birth.day, daysInMonth(targetYear, birth.month)),
  };
  const retirementDate = toIsoDate(retireDateObj);
  const retirementDateId = formatBirthDateId(retirementDate);

  if (compareDates(today, retireDateObj) >= 0) {
    const overdueTotalMonths = fullMonthsBetween(retireDateObj, today);
    const overdueYears = Math.floor(overdueTotalMonths / 12);
    const overdueMonths = overdueTotalMonths % 12;

    const overdueText =
      overdueYears > 0
        ? `lewat ${overdueYears} thn`
        : overdueMonths > 0
          ? `lewat ${overdueMonths} bln`
          : 'baru tercapai';

    const exactOverdue =
      overdueYears > 0 && overdueMonths > 0
        ? `lewat ${overdueYears} thn ${overdueMonths} bln`
        : overdueText;

    return {
      birthDate: normalizedBirthDate,
      ageYears,
      ageLabel,
      retirementAge,
      retirementDate,
      isEligible: true,
      isRetired: true,
      isApproaching: false,
      remainingYears: 0,
      remainingMonths: 0,
      totalRemainingMonths: -overdueTotalMonths,
      overdueYears,
      overdueMonths,
      remainingLabel: `Sudah Purna (${overdueText})`,
      detailLabel: `BUP ${retirementAge} thn · Purna ${retirementDateId} (${exactOverdue})`,
      tone: 'red',
    };
  }

  const totalRemainingMonths = fullMonthsBetween(today, retireDateObj);
  const remainingYears = Math.floor(totalRemainingMonths / 12);
  const remainingMonths = totalRemainingMonths % 12;

  let remainingLabel: string;
  if (remainingYears > 0 && remainingMonths > 0) {
    remainingLabel = `${remainingYears} thn ${remainingMonths} bln`;
  } else if (remainingYears > 0) {
    remainingLabel = `${remainingYears} thn`;
  } else if (remainingMonths > 0) {
    remainingLabel = `${remainingMonths} bln`;
  } else {
    remainingLabel = '< 1 bln';
  }

  const isApproaching = totalRemainingMonths <= 12;

  return {
    birthDate: normalizedBirthDate,
    ageYears,
    ageLabel,
    retirementAge,
    retirementDate,
    isEligible: true,
    isRetired: false,
    isApproaching,
    remainingYears,
    remainingMonths,
    totalRemainingMonths,
    overdueYears: 0,
    overdueMonths: 0,
    remainingLabel,
    detailLabel: `BUP ${retirementAge} thn · Perkiraan purna ${retirementDateId}`,
    tone: isApproaching ? 'amber' : 'neutral',
  };
}
