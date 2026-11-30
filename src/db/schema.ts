/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// Authenticated Firebase Auth users linked to Cloud SQL
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('operator'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Authoritative Student Master Registry
export const students = pgTable(
  'students',
  {
    studentKey: text('student_key').primaryKey(),
    localId: text('local_id'),
    rollNumber: text('roll_number').notNull().default(''),
    scholarNo: text('scholar_no').notNull().default(''),
    studentName: text('student_name').notNull(),
    fatherName: text('father_name').notNull().default(''),
    motherName: text('mother_name').notNull().default(''),
    admissionDate: text('admission_date').notNull().default(''),
    className: text('class_name').notNull().default(''),
    section: text('section').notNull().default(''),
    dob: text('dob').notNull().default(''),
    gender: text('gender').notNull().default(''),
    mobile: text('mobile').notNull().default(''),
    address: text('address').notNull().default(''),
    tcIssueDate: text('tc_issue_date').notNull().default(''),
    samagraId: text('samagra_id').notNull().default(''),
    penNumber: text('pen_number').notNull().default(''),
    apaarId: text('apaar_id').notNull().default(''),
    religion: text('religion').notNull().default(''),
    caste: text('caste').notNull().default(''),
    subCaste: text('sub_caste').notNull().default(''),
    lastClassStudy: text('last_class_study').notNull().default(''),
    lastClassYear: text('last_class_year').notNull().default(''),
    lastClassResult: text('last_class_result').notNull().default(''),
    isTcGenerated: boolean('is_tc_generated').notNull().default(false),
    tcGeneratedAt: bigint('tc_generated_at', { mode: 'number' }),
    generatedTcDetails: jsonb('generated_tc_details').$type<Record<string, any> | null>(),
    scholarRegisterPage: jsonb('scholar_register_page').$type<Record<string, any> | null>(),
    remarks: text('remarks').notNull().default(''),
    isDeleted: boolean('is_deleted').notNull().default(false),
    revision: integer('revision').notNull().default(1),
    updatedByUid: text('updated_by_uid').references(() => users.uid, { onDelete: 'set null' }),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    index('idx_students_revision').on(table.revision),
    index('idx_students_is_deleted').on(table.isDeleted),
    index('idx_students_roll_number').on(table.rollNumber),
  ]
);

// Configured Scholar Registers (Register 1..N)
export const studentRegisters = pgTable('student_registers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  registerNumber: integer('register_number').notNull(),
  scholarFrom: integer('scholar_from').notNull(),
  scholarTo: integer('scholar_to').notNull(),
  description: text('description').notNull().default(''),
  status: text('status').notNull().default('active'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// School Portal RBAC Operator / Admin Accounts
export const portalUsers = pgTable('portal_users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email'),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull().default('Operator'),
  permissions: jsonb('permissions').$type<Record<string, any>>().notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Global Authoritative Revision, Hash & School Metadata Singleton ('global')
export const syncState = pgTable('sync_state', {
  id: text('id').primaryKey(),
  revision: integer('revision').notNull().default(1),
  lastUpdated: bigint('last_updated', { mode: 'number' }).notNull(),
  explicitWipe: boolean('explicit_wipe').notNull().default(false),
  schoolLogo: text('school_logo').notNull().default(''),
  tcShowWatermark: boolean('tc_show_watermark').notNull().default(true),
  dataHash: text('data_hash').notNull().default(''),
  activeStudentCount: integer('active_student_count').notNull().default(0),
  updatedByUid: text('updated_by_uid').references(() => users.uid, { onDelete: 'set null' }),
});

// Reconciliation & Revision Audit Log
export const syncChangeLog = pgTable(
  'sync_change_log',
  {
    id: serial('id').primaryKey(),
    fromRevision: integer('from_revision').notNull(),
    toRevision: integer('to_revision').notNull(),
    action: text('action').notNull(),
    upsertedCount: integer('upserted_count').notNull().default(0),
    deletedCount: integer('deleted_count').notNull().default(0),
    source: text('source').notNull().default('client-sync'),
    actorUid: text('actor_uid').references(() => users.uid, { onDelete: 'set null' }),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [index('idx_sync_change_log_to_rev').on(table.toRevision)]
);

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  updatedStudents: many(students),
  changeLogs: many(syncChangeLog),
}));

export const studentsRelations = relations(students, ({ one }) => ({
  updatedBy: one(users, {
    fields: [students.updatedByUid],
    references: [users.uid],
  }),
}));

export const syncChangeLogRelations = relations(syncChangeLog, ({ one }) => ({
  actor: one(users, {
    fields: [syncChangeLog.actorUid],
    references: [users.uid],
  }),
}));
