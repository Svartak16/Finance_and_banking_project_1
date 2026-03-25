import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const feedStatusTable = pgTable("feed_status", {
  id: serial("id").primaryKey(),
  feedName: text("feed_name").notNull().unique(),
  lastRun: timestamp("last_run"),
  lastCount: integer("last_count"),
  status: text("status").notNull().default("never_run"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertFeedStatusSchema = createInsertSchema(
  feedStatusTable
).omit({ id: true });
export type InsertFeedStatus = z.infer<typeof insertFeedStatusSchema>;
export type FeedStatus = typeof feedStatusTable.$inferSelect;
