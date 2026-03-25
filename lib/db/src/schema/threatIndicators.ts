import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  real,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const threatIndicatorsTable = pgTable("threat_indicators", {
  id: serial("id").primaryKey(),
  value: text("value").notNull().unique(),
  type: text("type").notNull(),
  source: text("source").notNull(),
  riskScore: real("risk_score").notNull().default(0),
  tags: text("tags").notNull().default("[]"),
  country: text("country"),
  description: text("description"),
  firstSeen: timestamp("first_seen").notNull().defaultNow(),
  lastSeen: timestamp("last_seen").notNull().defaultNow(),
  enforced: boolean("enforced").notNull().default(false),
  pulseCount: integer("pulse_count").notNull().default(1),
  rawData: text("raw_data"),
});

export const insertThreatIndicatorSchema = createInsertSchema(
  threatIndicatorsTable
).omit({ id: true });
export type InsertThreatIndicator = z.infer<typeof insertThreatIndicatorSchema>;
export type ThreatIndicatorRow = typeof threatIndicatorsTable.$inferSelect;
