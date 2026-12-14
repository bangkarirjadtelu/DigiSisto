import { SOTK_UNITS } from '@/constants/sotk';

export type DynamicPositionTemplate = {
  name: string;
  label: string;
  level: string;
  defaultFaculty: string;
  placeholder: string;
};

export const DYNAMIC_POSITION_TEMPLATES: DynamicPositionTemplate[] = [
  {
    name: 'KETUA PROGRAM STUDI',
    label: 'KETUA PROGRAM STUDI (Kaprodi) · Level III',
    level: 'III',
    defaultFaculty: 'FIF',
    placeholder: 'Contoh: PROGRAM STUDI S1 INFORMATIKA',
  },
  {
    name: 'SEKRETARIS PROGRAM STUDI',
    label: 'SEKRETARIS PROGRAM STUDI (Sekprodi) · Level IV',
    level: 'IV',
    defaultFaculty: 'FTE',
    placeholder: 'Contoh: PROGRAM STUDI S1 TEKNIK TELEKOMUNIKASI',
  },
  {
    name: 'KETUA KELOMPOK KEAHLIAN',
    label: 'KETUA KELOMPOK KEAHLIAN (Ketua KK) · Level III',
    level: 'III',
    defaultFaculty: 'FRI',
    placeholder: 'Contoh: KELOMPOK KEAHLIAN ENTERPRISE SYSTEM',
  },
  {
    name: 'HEAD (PRATAMA)',
    label: 'HEAD (PRATAMA) · CoE · Level III',
    level: 'III',
    defaultFaculty: 'COE',
    placeholder: 'Contoh: CoE SMART CAMPUS',
  },
  {
    name: 'MANAGER (MADYA)',
    label: 'MANAGER (MADYA) · CoE · Level III',
    level: 'III',
    defaultFaculty: 'COE',
    placeholder: 'Contoh: CoE ARTIFICIAL INTELLIGENCE',
  },
];

export const FORMATION_FACULTIES = SOTK_UNITS;

const EXPANDABLE_GROUP_NAMES = new Set([
  'KETUA PROGRAM STUDI',
  'SEKRETARIS PROGRAM STUDI',
  'KETUA KELOMPOK KEAHLIAN',
  'KAPRODI',
  'SEKPRODI',
  'KETUA KK',
  'COE',
]);

export function isExpandablePositionGroup(
  groupName: string,
  faculty?: string,
): boolean {
  const normalizedGroup = groupName.trim().toUpperCase();
  const normalizedFaculty = (faculty || '').trim().toUpperCase();

  if (EXPANDABLE_GROUP_NAMES.has(normalizedGroup)) {
    return true;
  }

  if (normalizedFaculty === 'COE' || normalizedGroup.includes('COE')) {
    return true;
  }

  return false;
}
