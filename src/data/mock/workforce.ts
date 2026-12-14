import rawSotkRows from '@/data/mock/sotk-0337.json';
import type {
  Assignment,
  Employee,
  FormationRow,
  Position,
  PositionHistoryEntry,
} from '@/types/workforce';

export const SOTK_PERIOD_LABEL = 'November 2026';
export const SOTK_EFFECTIVE_DATE = '2026-11-01';

export const SOTK_LEVELS = [
  'Level I',
  'Level II',
  'Level III',
  'Level IV',
  'Level V – VI',
] as const;

export const sheetRows: FormationRow[] = rawSotkRows as FormationRow[];

export const SOTK_UNITS: string[] = Array.from(
  new Set(sheetRows.map((row) => row.group.faculty).filter(Boolean)),
);

const seenEmployeeNips = new Set<string>();
export const employees: Employee[] = sheetRows.reduce<Employee[]>((acc, row) => {
  if (!row.nip || seenEmployeeNips.has(row.nip)) {
    return acc;
  }
  seenEmployeeNips.add(row.nip);
  acc.push({
    nip: row.nip,
    name: row.name,
    job: row.sotk || row.group.name,
    unit: row.faculty || row.group.faculty,
    level: `Level ${row.group.level}`,
    location: row.group.location0337,
    status: row.status,
    functional: row.functional || '—',
  });
  return acc;
}, []);

type PositionBucket = {
  name: string;
  unit: string;
  level: string;
  sotks: Set<string>;
  quota: number;
  filled: number;
  nips: string[];
};

const buckets = new Map<string, PositionBucket>();

for (const row of sheetRows) {
  const levelLabel = `Level ${row.group.level}`;
  const key = `${row.group.name}||${levelLabel}||${row.group.faculty}`;
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = {
      name: row.group.name,
      unit: row.group.faculty,
      level: levelLabel,
      sotks: new Set<string>(),
      quota: 0,
      filled: 0,
      nips: [],
    };
    buckets.set(key, bucket);
  }
  if (row.sotk) {
    bucket.sotks.add(row.sotk);
  }
  if (row.status !== 'FORMASI 0') {
    bucket.quota += 1;
    if (row.nip) {
      bucket.filled += 1;
      bucket.nips.push(row.nip);
    }
  }
}

export const initialPositions: Position[] = [];
export const assignments: Assignment[] = [];

let posIdx = 0;
for (const bucket of buckets.values()) {
  if (bucket.quota === 0) continue;
  posIdx += 1;
  const code = `FRM-${String(posIdx).padStart(3, '0')}`;
  const sotkList = Array.from(bucket.sotks);
  const sotkSummary =
    sotkList.length === 0
      ? undefined
      : sotkList.length === 1
        ? sotkList[0]
        : `${sotkList[0]} (+${sotkList.length - 1} lainnya)`;

  initialPositions.push({
    name: bucket.name,
    code,
    unit: bucket.unit,
    level: bucket.level,
    sotk: sotkSummary,
    quota: bucket.quota,
    filled: bucket.filled,
    active: true,
  });

  for (const nip of bucket.nips.slice(0, 10)) {
    assignments.push({
      groupCode: code,
      nip,
      start: SOTK_EFFECTIVE_DATE,
      end: null,
    });
  }
}

export const formationHistoryByRowId: Record<string, PositionHistoryEntry[]> = {};
