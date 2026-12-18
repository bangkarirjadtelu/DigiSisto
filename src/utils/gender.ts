export type GenderCode = 'L' | 'P';

/**
 * Menormalisasi input jenis kelamin dari Excel/form menjadi kode singkat 'L' atau 'P'.
 * - Laki-laki / Pria / L / M / Male -> 'L'
 * - Perempuan / Wanita / P / W / F / Female -> 'P'
 * - Kosong / tidak dikenali -> null
 */
export function normalizeGenderCode(raw: string | null | undefined): GenderCode | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z]+/g, ' ').trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') return null;

  if (
    cleaned === 'L' ||
    cleaned === 'LK' ||
    cleaned === 'PRIA' ||
    cleaned === 'LAKI LAKI' ||
    cleaned === 'LAKILAKI' ||
    cleaned === 'MALE' ||
    cleaned === 'M'
  ) {
    return 'L';
  }

  if (
    cleaned === 'P' ||
    cleaned === 'PR' ||
    cleaned === 'WANITA' ||
    cleaned === 'PEREMPUAN' ||
    cleaned === 'FEMALE' ||
    cleaned === 'F' ||
    cleaned === 'W'
  ) {
    return 'P';
  }

  return null;
}

export function formatGenderLabel(gender: string | null | undefined): string {
  const code = normalizeGenderCode(gender);
  if (code === 'L') return 'Laki-laki';
  if (code === 'P') return 'Perempuan';
  return '—';
}
