import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const safelistEntriesTable = pgTable("safelist_entries", {
  id: serial("id").primaryKey(),
  value: text("value").notNull().unique(),
  type: text("type").notNull().default("ip"),
  description: text("description").notNull().default(""),
  addedBy: text("added_by").notNull().default("system"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertSafelistEntrySchema = createInsertSchema(
  safelistEntriesTable
).omit({ id: true });
export type InsertSafelistEntry = z.infer<typeof insertSafelistEntrySchema>;
export type SafelistEntryRow = typeof safelistEntriesTable.$inferSelect;
