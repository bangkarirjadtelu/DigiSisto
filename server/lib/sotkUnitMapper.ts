const SOTK_LOCATION_TO_UNIT: Array<[RegExp, string]> = [
  [/DIREKTORAT AKADEMIK/i, 'AKD'],
  [/DIREKTORAT ASET DAN SUSTAINABILITY/i, 'ASSUST'],
  [/BANDUNG TECHNO PARK|BTP/i, 'BTP & PB'],
  [/KAMPUS JAKARTA/i, 'TUJ'],
  [/KAMPUS PURWOKERTO/i, 'TUP'],
  [/KAMPUS SURABAYA/i, 'TUS'],
  [/KEMAHASISWAAN, PENGEMBANGAN KARIER, DAN ALUMNI/i, 'KKA'],
  [/DIREKTORAT KEUANGAN/i, 'KUG'],
  [/PASCASARJANA DAN KANTOR INTERNASIONAL/i, 'PSKI'],
  [/PEMASARAN DAN ADMISI/i, 'PADMI'],
  [/PEMBELAJARAN DIGITAL DAN PUSAT BAHASA/i, 'PDPB'],
  [/PENELITIAN DAN PENGABDIAN MASYARAKAT|RESEARCH INSTITUTE/i, 'PPM'],
  [/PENGELOLA DANA ABADI/i, 'PDA'],
  [/PERENCANAAN STRATEGIS DAN PENJAMINAN MUTU/i, 'PSPM'],
  [/PUSAT TEKNOLOGI INFORMASI/i, 'PUTI'],
  [/SUMBER DAYA MANUSIA/i, 'SDM'],
  [/FAKULTAS EKONOMI DAN BISNIS/i, 'FEB'],
  [/FAKULTAS ILMU TERAPAN/i, 'FIT'],
  [/FAKULTAS INDUSTRI KREATIF/i, 'FIK'],
  [/FAKULTAS INFORMATIKA/i, 'FIF'],
  [/FAKULTAS KEDOKTERAN/i, 'FK'],
  [/FAKULTAS KOMUNIKASI DAN ILMU SOSIAL/i, 'FKS'],
  [/FAKULTAS REKAYASA INDUSTRI/i, 'FRI'],
  [/FAKULTAS TEKNIK ELEKTRO/i, 'FTE'],
  [/KOMITE TRANSFORMASI/i, 'KTUT'],
  [/SDGS CENTER/i, 'SDGS'],
  [/^COE\b|CENTER OF EXCELLENCE/i, 'COE'],
  [/WAKIL REKTOR.*AKADEMIK/i, 'WAREK I'],
  [/WAKIL REKTOR.*KEUANGAN|ASET|SDM/i, 'WAREK II'],
  [/WAKIL REKTOR.*ADMISI|KEMAHASISWAAN/i, 'WAREK III'],
  [/WAKIL REKTOR.*RISET|INOVASI/i, 'WAREK IV'],
  [/REKTORAT|UNIVERSITAS TELKOM|YAYASAN PENDIDIKAN TELKOM/i, 'REKTORAT'],
];

const KNOWN_UNIT_CODES = new Set([
  'REKTORAT',
  'KTUT',
  'KAPRO',
  'WAREK I',
  'AKD',
  'PDPB',
  'PSKI',
  'PSPM',
  'WAREK II',
  'ASSUST',
  'KUG',
  'SDM',
  'PUTI',
  'WAREK III',
  'PADMI',
  'KKA',
  'PDA',
  'WAREK IV',
  'PPM',
  'BTP & PB',
  'SDGS',
  'COE',
  'FTE',
  'FRI',
  'FIF',
  'FEB',
  'FKS',
  'FIK',
  'FIT',
  'FK',
  'TUJ',
  'TUS',
  'TUP',
]);

export function resolveUnitCodeFromExcelFields(params: {
  explicitUnit?: string;
  lokasiSotk?: string;
  workLocation?: string;
  level1?: string;
  level2?: string;
  level3?: string;
  fallbackUnit?: string;
}): string {
  // 1. Prioritaskan unit eksplisit jika tersedia (kolom UNIT / UNIT KERJA)
  const direct = (params.explicitUnit || '').trim().toUpperCase();
  if (direct && KNOWN_UNIT_CODES.has(direct)) {
    return direct;
  }

  // 2. Prioritaskan LOKASI KERJA SOTK / LOKASI 0337 sebelum homebase prodi dalam tanda kurung
  const cleanLokasiSotk = (params.lokasiSotk || '').trim();
  if (cleanLokasiSotk) {
    const sotkBracket = cleanLokasiSotk.match(/\(([A-Z0-9 &]{2,10})\)\s*$/i);
    if (sotkBracket?.[1]) {
      const code = sotkBracket[1].trim().toUpperCase();
      if (KNOWN_UNIT_CODES.has(code)) {
        return code;
      }
    }
    for (const [pattern, code] of SOTK_LOCATION_TO_UNIT) {
      if (pattern.test(cleanLokasiSotk)) {
        return code;
      }
    }
  }

  // 3. Cek kode unit dalam tanda kurung pada lokasi kerja / LEVEL_1 / LEVEL_2, misalnya "... (FKS)"
  const bracketSources = [params.workLocation, params.level1, params.level2];
  for (const src of bracketSources) {
    if (!src) continue;
    const match = src.match(/\(([A-Z0-9 &]{2,10})\)\s*$/i);
    if (match?.[1]) {
      const code = match[1].trim().toUpperCase();
      if (KNOWN_UNIT_CODES.has(code)) {
        return code;
      }
    }
  }

  // 4. Fallback cocokkan teks LEVEL_2, LEVEL_3, LOKASI KERJA, lalu unit langsung
  const textCandidates = [
    params.level2,
    params.level3,
    params.workLocation,
    direct,
  ];
  for (const text of textCandidates) {
    const clean = (text || '').trim();
    if (!clean) continue;
    for (const [pattern, code] of SOTK_LOCATION_TO_UNIT) {
      if (pattern.test(clean)) {
        return code;
      }
    }
  }

  if (direct) return direct.slice(0, 64);
  return (params.fallbackUnit || 'REKTORAT').trim().toUpperCase();
}
