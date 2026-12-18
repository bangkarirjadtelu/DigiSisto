export type Employee = {
  id?: string;
  nip: string;
  name: string;
  gender?: 'L' | 'P' | null;
  birthDate?: string | null;
  job: string;
  unit: string;
  level: string;
  location: string;
  status: string;
  functional?: string;
  isActive?: boolean;
};

export type Position = {
  name: string;
  code: string;
  unit: string;
  level: string;
  sotk?: string;
  quota: number;
  filled: number;
  active: boolean;
};

export type Assignment = {
  groupCode: string;
  nip: string;
  start: string;
  end: string | null;
};

export type PositionHistoryEntry = {
  id: string | number;
  occupantName: string;
  nip?: string;
  startDate: string;
  endDate: string | null;
  note?: string;
  action?: string;
  previousEmployeeName?: string | null;
  periodLabel?: string | null;
  createdAt?: string;
};

export type FormationRow = {
  id: string;
  code?: string;
  sotk?: string;
  group: {
    name: string;
    level: string;
    location0337: string;
    faculty: string;
  };
  nip: string;
  name: string;
  faculty: string;
  functional: string;
  status: string;
  history: string;
  isExpandable?: boolean;
  isArchived?: boolean;
  quota?: number;
  employeeId?: string | null;
  occupantHistory?: PositionHistoryEntry[];
};

export type ImportLog = {
  id?: string;
  batchCode?: string;
  name: string;
  date: string;
  status: string;
  totalRows?: number;
  insertedRows?: number;
  updatedRows?: number;
  failedRows?: number;
};

export type FormationEvent = {
  id: string | number;
  formationCode?: string | null;
  eventType?: string;
  text: string;
  date: string;
  actorEmail?: string | null;
};

export type FormationStore = {
  rows: FormationRow[];
  archived: FormationRow[];
  events: FormationEvent[];
};

export type ExternalCategory = 'YPT' | 'Instansi Lain';
export type ExternalPositionStatus = 'Aktif' | 'Selesai';

export type ExternalAssignment = {
  id: string;
  code?: string;
  nip: string;
  employeeName: string;
  homeUnit: string;
  externalRole: string;
  organization: string;
  category: ExternalCategory;
  startDate: string;
  endDate: string | null;
  skNumber?: string;
  status: ExternalPositionStatus;
  note?: string;
};

export interface DashboardSummaryData {
  scope: { unit: string; level: string };
  metrics: {
    totalEmployees: number;
    totalFormations: number;
    filledFormations: number;
    vacantFormations: number;
    occupancyRate: number;
    externalTotal: number;
    externalActive: number;
    externalYptActive: number;
    externalOtherActive: number;
  };
  distributions: {
    byLevel: Array<{ label: string; filled: number; vacant: number; total: number }>;
    byGroup: Array<{ label: string; filled: number; vacant: number; total: number }>;
    byUnitFormations: Array<{ label: string; filled: number; vacant: number; total: number }>;
    byUnitEmployees: Array<{ unitCode: string; count: number }>;
    byStatus: Array<{ statusName: string; count: number }>;
  };
  recentActivities: Array<{
    id: string;
    type: string;
    reference: string;
    description: string;
    actor: string;
    createdAt: string;
  }>;
  retirement?: {
    counts: {
      retired: number;
      withinOneYear: number;
      oneToThreeYears: number;
      beyondThreeYears: number;
      missingBirthDate: number;
      notApplicable: number;
      eligibleWithBirthDate: number;
    };
    upcomingEmployees: Array<{
      id: string;
      nip: string;
      name: string;
      unitCode: string;
      statusName: string;
      functionalLevel: string;
      ageYears: number | null;
      retirementAge: number | null;
      remainingLabel: string;
      detailLabel: string;
      tone: 'red' | 'amber' | 'neutral';
    }>;
  };
}

export interface ApiPaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
