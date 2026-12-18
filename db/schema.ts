import {
  bigserial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// =============================================================================
// A. Users, Roles, Sessions & Rate Limiting
// =============================================================================

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: varchar('code', { length: 32 }).notNull().unique(),
  name: varchar('name', { length: 64 }).notNull(),
  description: text('description').notNull().default(''),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roleId: integer('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 150 }).notNull(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    nip: varchar('nip', { length: 64 }).unique(),
    unitCode: varchar('unit_code', { length: 64 }),
    passwordHash: text('password_hash').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_users_role_id').on(table.roleId),
    index('idx_users_unit_code').on(table.unitCode),
  ],
);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 128 }).notNull().unique(),
    csrfToken: varchar('csrf_token', { length: 128 }).notNull(),
    ipAddress: varchar('ip_address', { length: 64 }),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_user_sessions_user_id').on(table.userId),
    index('idx_user_sessions_expires_at').on(table.expiresAt),
  ],
);

export const loginAttempts = pgTable(
  'login_attempts',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    identifier: varchar('identifier', { length: 255 }).notNull(),
    ipAddress: varchar('ip_address', { length: 64 }).notNull(),
    succeeded: boolean('succeeded').notNull().default(false),
    attemptedAt: timestamp('attempted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_login_attempts_identifier_time').on(table.identifier, table.attemptedAt),
    index('idx_login_attempts_ip_time').on(table.ipAddress, table.attemptedAt),
  ],
);

// =============================================================================
// B. Data Pegawai & Unit Organisasi
// =============================================================================

export const organizationalUnits = pgTable('organizational_units', {
  id: serial('id').primaryKey(),
  code: varchar('code', { length: 64 }).notNull().unique(),
  name: varchar('name', { length: 200 }).notNull(),
  parentCode: varchar('parent_code', { length: 64 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employeeStatuses = pgTable('employee_statuses', {
  id: serial('id').primaryKey(),
  code: varchar('code', { length: 80 }).notNull().unique(),
  name: varchar('name', { length: 120 }).notNull(),
  isActiveEmployment: boolean('is_active_employment').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employees = pgTable(
  'employees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    nip: varchar('nip', { length: 64 }).notNull().unique(),
    name: varchar('name', { length: 200 }).notNull(),
    gender: varchar('gender', { length: 16 }),
    birthDate: date('birth_date'),
    unitId: integer('unit_id')
      .notNull()
      .references(() => organizationalUnits.id, { onDelete: 'restrict' }),
    unitCode: varchar('unit_code', { length: 64 }).notNull(),
    structuralPosition: varchar('structural_position', { length: 200 }).notNull().default(''),
    functionalLevel: varchar('functional_level', { length: 80 }).notNull().default(''),
    workLocation: varchar('work_location', { length: 200 }).notNull().default(''),
    statusId: integer('status_id')
      .notNull()
      .references(() => employeeStatuses.id, { onDelete: 'restrict' }),
    statusName: varchar('status_name', { length: 120 }).notNull(),
    level1: varchar('level_1', { length: 160 }).notNull().default('Rektorat'),
    level2: varchar('level_2', { length: 160 }).notNull().default(''),
    level3: varchar('level_3', { length: 160 }).notNull().default('—'),
    isActive: boolean('is_active').notNull().default(true),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_employees_name').on(table.name),
    index('idx_employees_unit_code').on(table.unitCode),
    index('idx_employees_status_name').on(table.statusName),
    index('idx_employees_is_active').on(table.isActive),
  ],
);

// =============================================================================
// C. Master Formasi & Penugasan
// =============================================================================

export const formationGroups = pgTable('formation_groups', {
  id: serial('id').primaryKey(),
  code: varchar('code', { length: 120 }).notNull().unique(),
  name: varchar('name', { length: 120 }).notNull(),
  level: varchar('level', { length: 32 }).notNull(),
  isExpandable: boolean('is_expandable').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const formations = pgTable(
  'formations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull().unique(),
    sotkTitle: varchar('sotk_title', { length: 255 }).notNull(),
    groupId: integer('group_id')
      .notNull()
      .references(() => formationGroups.id, { onDelete: 'restrict' }),
    groupName: varchar('group_name', { length: 120 }).notNull(),
    level: varchar('level', { length: 32 }).notNull(),
    location0337: varchar('location_0337', { length: 255 }).notNull(),
    unitId: integer('unit_id')
      .notNull()
      .references(() => organizationalUnits.id, { onDelete: 'restrict' }),
    unitCode: varchar('unit_code', { length: 64 }).notNull(),
    quota: integer('quota').notNull().default(1),
    isArchived: boolean('is_archived').notNull().default(false),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_formations_unit_code').on(table.unitCode),
    index('idx_formations_group_name').on(table.groupName),
    index('idx_formations_level').on(table.level),
    index('idx_formations_archived').on(table.isArchived),
  ],
);

export const formationAssignments = pgTable(
  'formation_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    formationId: uuid('formation_id')
      .notNull()
      .unique()
      .references(() => formations.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
    assignedByUserId: uuid('assigned_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    skNumber: varchar('sk_number', { length: 120 }),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_formation_assignments_employee_id').on(table.employeeId)],
);

export const positionHistory = pgTable(
  'position_history',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    formationId: uuid('formation_id')
      .notNull()
      .references(() => formations.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
    employeeNip: varchar('employee_nip', { length: 64 }),
    employeeName: varchar('employee_name', { length: 200 }),
    action: varchar('action', { length: 64 }).notNull(),
    previousEmployeeName: varchar('previous_employee_name', { length: 200 }),
    periodLabel: varchar('period_label', { length: 120 }),
    effectiveFrom: date('effective_from'),
    effectiveTo: date('effective_to'),
    note: text('note'),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_position_history_formation_id').on(table.formationId),
    index('idx_position_history_employee_id').on(table.employeeId),
  ],
);

// =============================================================================
// D. Jabatan Eksternal (YPT & Instansi Lain)
// =============================================================================

export const externalPositions = pgTable(
  'external_positions',
  {
    id: serial('id').primaryKey(),
    title: varchar('title', { length: 255 }).notNull(),
    organization: varchar('organization', { length: 255 }).notNull(),
    category: varchar('category', { length: 32 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_external_positions_title_org').on(table.title, table.organization),
  ],
);

export const externalAssignments = pgTable(
  'external_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull().unique(),
    externalPositionId: integer('external_position_id')
      .notNull()
      .references(() => externalPositions.id, { onDelete: 'restrict' }),
    employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
    employeeNip: varchar('employee_nip', { length: 64 }).notNull(),
    employeeName: varchar('employee_name', { length: 200 }).notNull(),
    homeUnit: varchar('home_unit', { length: 64 }).notNull(),
    externalRole: varchar('external_role', { length: 255 }).notNull(),
    organization: varchar('organization', { length: 255 }).notNull(),
    category: varchar('category', { length: 32 }).notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date'),
    skNumber: varchar('sk_number', { length: 120 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('Aktif'),
    note: text('note').notNull().default(''),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_external_assignments_category').on(table.category),
    index('idx_external_assignments_status').on(table.status),
    index('idx_external_assignments_home_unit').on(table.homeUnit),
    index('idx_external_assignments_nip').on(table.employeeNip),
  ],
);

// =============================================================================
// E. Append-Only Riwayat & Audit Log
// =============================================================================

export const employeeHistory = pgTable(
  'employee_history',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    changeType: varchar('change_type', { length: 64 }).notNull(),
    oldValue: jsonb('old_value').$type<Record<string, unknown> | null>(),
    newValue: jsonb('new_value').$type<Record<string, unknown> | null>(),
    description: text('description').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: varchar('actor_email', { length: 255 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_employee_history_employee_id').on(table.employeeId),
    index('idx_employee_history_created_at').on(table.createdAt),
  ],
);

export const formationHistory = pgTable(
  'formation_history',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    formationId: uuid('formation_id').references(() => formations.id, { onDelete: 'set null' }),
    formationCode: varchar('formation_code', { length: 64 }),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    summary: text('summary').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown> | null>(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: varchar('actor_email', { length: 255 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_formation_history_formation_id').on(table.formationId),
    index('idx_formation_history_created_at').on(table.createdAt),
  ],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: varchar('actor_email', { length: 255 }),
    actorRole: varchar('actor_role', { length: 64 }),
    action: varchar('action', { length: 100 }).notNull(),
    resourceType: varchar('resource_type', { length: 64 }).notNull(),
    resourceId: varchar('resource_id', { length: 128 }),
    status: varchar('status', { length: 32 }).notNull().default('SUCCESS'),
    ipAddress: varchar('ip_address', { length: 64 }),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_audit_logs_actor_user_id').on(table.actorUserId),
    index('idx_audit_logs_action').on(table.action),
    index('idx_audit_logs_created_at').on(table.createdAt),
  ],
);

// =============================================================================
// F. Import Batches & Records
// =============================================================================

export const importBatches = pgTable(
  'import_batches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    batchCode: varchar('batch_code', { length: 64 }).notNull().unique(),
    filename: varchar('filename', { length: 255 }).notNull(),
    fileHash: varchar('file_hash', { length: 128 }).notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    totalRows: integer('total_rows').notNull(),
    validRows: integer('valid_rows').notNull(),
    insertedRows: integer('inserted_rows').notNull().default(0),
    updatedRows: integer('updated_rows').notNull().default(0),
    failedRows: integer('failed_rows').notNull().default(0),
    status: varchar('status', { length: 32 }).notNull().default('PREVIEW'),
    uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    committedAt: timestamp('committed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_import_batches_file_hash').on(table.fileHash),
    index('idx_import_batches_status').on(table.status),
  ],
);

export const importRecords = pgTable(
  'import_records',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => importBatches.id, { onDelete: 'cascade' }),
    rowNumber: integer('row_number').notNull(),
    nip: varchar('nip', { length: 64 }),
    rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>().notNull(),
    validationStatus: varchar('validation_status', { length: 32 }).notNull(),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_import_records_batch_id').on(table.batchId)],
);
