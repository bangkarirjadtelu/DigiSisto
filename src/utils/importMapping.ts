export type ImportMappingFieldKey =
  | 'nip'
  | 'name'
  | 'gender'
  | 'birthDate'
  | 'structuralPosition'
  | 'functionalLevel'
  | 'statusName'
  | 'explicitUnit'
  | 'lokasiSotk'
  | 'workLocation'
  | 'level1'
  | 'level2'
  | 'level3';

export type ImportColumnMapping = Partial<Record<ImportMappingFieldKey, string>>;

export interface ImportFieldSpec {
  key: ImportMappingFieldKey;
  label: string;
  required: boolean;
  aliases: string[];
  hint: string;
}

export interface DetectedExcelHeader {
  name: string;
  sample: string;
}

export const IMPORT_FIELD_SPECS: readonly ImportFieldSpec[] = [
  {
    key: 'nip',
    label: 'NIP',
    required: true,
    aliases: ['NIP', 'NO PEGAWAI', 'NOMOR INDUK PEGAWAI', 'ID PEGAWAI'],
    hint: 'Kunci pencocokan pegawai dengan database',
  },
  {
    key: 'name',
    label: 'Nama Lengkap',
    required: true,
    aliases: ['NAMA', 'NAMA LENGKAP', 'NAMA PEGAWAI'],
    hint: 'Nama lengkap pegawai',
  },
  {
    key: 'gender',
    label: 'Jenis Kelamin (L/P)',
    required: false,
    aliases: ['JENIS KELAMIN', 'GENDER', 'L P', 'JK', 'KELAMIN'],
    hint: 'Otomatis dinormalisasi ke L (Laki-laki) / P (Perempuan)',
  },
  {
    key: 'birthDate',
    label: 'Tanggal Lahir',
    required: false,
    aliases: ['TANGGAL LAHIR', 'TGL LAHIR', 'BIRTH DATE', 'DOB'],
    hint: 'Dipakai untuk menghitung Usia & Sisa Masa Purna',
  },
  {
    key: 'statusName',
    label: 'Status Pegawai',
    required: false,
    aliases: ['STATUS', 'STATUS PEGAWAI', 'STATUS KEPEGAWAIAN'],
    hint: 'Menentukan batas purna (TPA 56 / Dosen 65-70)',
  },
  {
    key: 'functionalLevel',
    label: 'Fungsional (JFA)',
    required: false,
    aliases: ['FUNGSIONAL', 'JABATAN FUNGSIONAL', 'KELP FUNGSIONAL', 'JFA'],
    hint: 'Menentukan batas purna Dosen (GB 70 / lainnya 65)',
  },
  {
    key: 'structuralPosition',
    label: 'Jabatan Struktural',
    required: false,
    aliases: ['JABATAN', 'JABATAN STRUKTURAL', 'SOTK', 'NAMA POSISI'],
    hint: 'Posisi struktural atau jabatan SOTK',
  },
  {
    key: 'explicitUnit',
    label: 'Unit Kerja / Fakultas',
    required: false,
    aliases: ['UNIT', 'UNIT KERJA', 'UNIT POSISI', 'UNIT PEGAWAI', 'FAKULTAS', 'DIREKTORAT'],
    hint: 'Kode atau nama unit kerja utama',
  },
  {
    key: 'lokasiSotk',
    label: 'Lokasi Kerja SOTK',
    required: false,
    aliases: ['LOKASI KERJA SOTK', 'LOKASI 0337'],
    hint: 'Prioritas pemetaan unit SOTK 0337',
  },
  {
    key: 'workLocation',
    label: 'Lokasi Kerja',
    required: false,
    aliases: ['LOKASI', 'LOKASI KERJA', 'LOKASI 0337'],
    hint: 'Lokasi penugasan / prodi / bagian',
  },
  {
    key: 'level1',
    label: 'Level 1',
    required: false,
    aliases: ['LEVEL 1', 'LEVEL1'],
    hint: 'Hirarki organisasi tingkat 1',
  },
  {
    key: 'level2',
    label: 'Level 2',
    required: false,
    aliases: ['LEVEL 2', 'LEVEL2'],
    hint: 'Hirarki organisasi tingkat 2',
  },
  {
    key: 'level3',
    label: 'Level 3',
    required: false,
    aliases: ['LEVEL 3', 'LEVEL3'],
    hint: 'Hirarki organisasi tingkat 3',
  },
];

export function normalizeImportHeader(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

export function resolveAutoColumnMapping(
  headerNames: string[],
  overrides?: ImportColumnMapping,
): Record<ImportMappingFieldKey, string> {
  const normalizedToActual = new Map<string, string>();
  const actualSet = new Set<string>();

  for (const header of headerNames) {
    const clean = header.trim();
    if (!clean) continue;
    actualSet.add(clean);
    const norm = normalizeImportHeader(clean);
    if (norm && !normalizedToActual.has(norm)) {
      normalizedToActual.set(norm, clean);
    }
  }

  const result = {} as Record<ImportMappingFieldKey, string>;

  for (const spec of IMPORT_FIELD_SPECS) {
    const override = overrides?.[spec.key];
    if (override !== undefined) {
      if (override === '') {
        result[spec.key] = '';
        continue;
      }
      if (actualSet.has(override.trim())) {
        result[spec.key] = override.trim();
        continue;
      }
      const normOverride = normalizeImportHeader(override);
      const matchedOverride = normalizedToActual.get(normOverride);
      if (matchedOverride) {
        result[spec.key] = matchedOverride;
        continue;
      }
      result[spec.key] = '';
      continue;
    }

    let matched = '';
    for (const alias of spec.aliases) {
      const found = normalizedToActual.get(normalizeImportHeader(alias));
      if (found) {
        matched = found;
        break;
      }
    }
    result[spec.key] = matched;
  }

  return result;
}
