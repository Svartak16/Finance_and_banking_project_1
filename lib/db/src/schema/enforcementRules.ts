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

export const enforcementRulesTable = pgTable("enforcement_rules", {
  id: serial("id").primaryKey(),
  ipAddress: text("ip_address").notNull(),
  indicatorId: integer("indicator_id"),
  reason: text("reason").notNull(),
  riskScore: real("risk_score").notNull().default(0),
  autoBlocked: boolean("auto_blocked").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  removedAt: timestamp("removed_at"),
});

export const insertEnforcementRuleSchema = createInsertSchema(
  enforcementRulesTable
).omit({ id: true });
export type InsertEnforcementRule = z.infer<typeof insertEnforcementRuleSchema>;
export type EnforcementRuleRow = typeof enforcementRulesTable.$inferSelect;
