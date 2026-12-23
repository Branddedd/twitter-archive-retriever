import { int, longtext, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  teamRole: varchar("teamRole", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/** Website-triggered Manus tasks and their validated structured archive results. */
export const archiveJobs = mysqlTable("archive_jobs", {
  id: varchar("id", { length: 32 }).primaryKey(),
  handle: varchar("handle", { length: 15 }).notNull(),
  profileUrl: varchar("profileUrl", { length: 255 }).notNull(),
  manusTaskId: varchar("manusTaskId", { length: 64 }).notNull().unique(),
  status: mysqlEnum("status", ["running", "waiting", "completed", "failed"]).default("running").notNull(),
  statusMessage: text("statusMessage"),
  errorMessage: text("errorMessage"),
  resultJson: longtext("resultJson"),
  lastPolledAt: timestamp("lastPolledAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ArchiveJob = typeof archiveJobs.$inferSelect;
export type InsertArchiveJob = typeof archiveJobs.$inferInsert;
