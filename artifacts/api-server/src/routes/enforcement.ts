import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { enforcementRulesTable } from "@workspace/db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import {
  CreateEnforcementRuleBody,
  DeleteEnforcementRuleParams,
} from "@workspace/api-zod";
import {
  DAEMON_STATE,
  manualBlock,
  manualUnblock,
} from "../lib/enforcementDaemon";

const router: IRouter = Router();

router.get("/enforcement/rules", async (req, res) => {
  try {
    const [rules, countResult] = await Promise.all([
      db
        .select()
        .from(enforcementRulesTable)
        .where(eq(enforcementRulesTable.active, true))
        .orderBy(desc(enforcementRulesTable.createdAt))
        .limit(200),
      db
        .select({ count: sql<number>`count(*)` })
        .from(enforcementRulesTable)
        .where(eq(enforcementRulesTable.active, true)),
    ]);

    res.json({
      rules: rules.map(formatRule),
      total: Number(countResult[0]?.count ?? 0),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to list enforcement rules");
    res.status(500).json({ error: "internal_error", message: String(err) });
  }
});

router.post("/enforcement/rules", async (req, res) => {
  try {
    const body = CreateEnforcementRuleBody.parse(req.body);

    const success = await manualBlock(
      body.ipAddress,
      body.reason,
      body.riskScore ?? 0,
      "operator"
    );

    if (!success) {
      return res.status(409).json({
        error: "blocked",
        message: "IP is safelisted or block failed",
      });
    }

    const rows = await db
      .select()
      .from(enforcementRulesTable)
      .where(
        and(
          eq(enforcementRulesTable.ipAddress, body.ipAddress),
          eq(enforcementRulesTable.active, true)
        )
      )
      .orderBy(desc(enforcementRulesTable.createdAt))
      .limit(1);

    res.status(201).json(formatRule(rows[0]));
  } catch (err) {
    req.log.error({ err }, "Failed to create enforcement rule");
    res.status(400).json({ error: "validation_error", message: String(err) });
  }
});

router.delete("/enforcement/rules/:id", async (req, res) => {
  try {
    const { id } = DeleteEnforcementRuleParams.parse({ id: Number(req.params.id) });
    const success = await manualUnblock(id);

    if (!success) {
      return res.status(404).json({ error: "not_found", message: "Rule not found or already removed" });
    }

    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Failed to delete enforcement rule");
    res.status(500).json({ error: "internal_error", message: String(err) });
  }
});

router.get("/enforcement/daemon", (_req, res) => {
  res.json({
    running: DAEMON_STATE.running,
    lastScan: DAEMON_STATE.lastScan?.toISOString() ?? null,
    blockedThisSession: DAEMON_STATE.blockedThisSession,
    riskThreshold: DAEMON_STATE.riskThreshold,
    scanIntervalSeconds: DAEMON_STATE.scanIntervalSeconds,
  });
});

function formatRule(row: typeof enforcementRulesTable.$inferSelect) {
  return {
    id: row.id,
    ipAddress: row.ipAddress,
    indicatorId: row.indicatorId ?? null,
    reason: row.reason,
    riskScore: row.riskScore,
    autoBlocked: row.autoBlocked,
    createdAt: row.createdAt.toISOString(),
    active: row.active,
  };
}

export default router;
