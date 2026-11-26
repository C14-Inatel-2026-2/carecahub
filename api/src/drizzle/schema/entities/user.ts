import {
  type AnyPgColumn,
  bigint,
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { userRoleEnum, userStatusEnum } from '../enums/userEnums'
import { classrooms } from './classroom'
import { groups } from './group'

const userTable = pgTable(
  'User',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    groupId: uuid('group_id').references((): AnyPgColumn => groups.id, {
      onDelete: 'set null',
    }),
    registration: integer('registration').unique(),
    githubName: varchar('github_name', { length: 39 }).unique(),
    githubUserId: bigint('github_user_id', { mode: 'bigint' }),
    githubLinkedAt: timestamp('github_linked_at', { withTimezone: true }),
    classroomId: uuid('classroom_id').references((): AnyPgColumn => classrooms.id, {
      onDelete: 'set null',
    }),
    email: varchar('email', { length: 255 }).notNull().unique(),
    password: text('password'),
    role: userRoleEnum('role').notNull().default('student'),
    status: userStatusEnum('status').notNull().default('active'),
    two_factor: boolean('two_factor').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [uniqueIndex('User_github_user_id_unique').on(table.githubUserId)],
)

export const userPublicColumns = {
  id: userTable.id,
  groupId: userTable.groupId,
  name: userTable.name,
  registration: userTable.registration,
  githubName: userTable.githubName,
  classroomId: userTable.classroomId,
  email: userTable.email,
  role: userTable.role,
  status: userTable.status,
  two_factor: userTable.two_factor,
  createdAt: userTable.createdAt,
  updatedAt: userTable.updatedAt,
  deletedAt: userTable.deletedAt,
}

export { userTable as users }
