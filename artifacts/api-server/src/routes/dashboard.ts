import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  threatIndicatorsTable,
  enforcementRulesTable,
  auditLogsTable,
} from "@workspace/db/schema";
import { eq, gte, sql, desc } from "drizzle-orm";
import { DAEMON_STATE } from "../lib/enforcementDaemon";

const router: IRouter = Router();

router.get("/dashboard/stats", async (req, res) => {
  try {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      totalResult,
      highRiskResult,
      activeBlocksResult,
      last24hResult,
      topSourcesResult,
      typeBreakdownResult,
      recentActivity,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(threatIndicatorsTable),
      db
        .select({ count: sql<number>`count(*)` })
        .from(threatIndicatorsTable)
        .where(gte(threatIndicatorsTable.riskScore, 75)),
      db
        .select({ count: sql<number>`count(*)` })
        .from(enforcementRulesTable)
        .where(eq(enforcementRulesTable.active, true)),
      db
        .select({ count: sql<number>`count(*)` })
        .from(threatIndicatorsTable)
        .where(gte(threatIndicatorsTable.firstSeen, yesterday)),
      db
        .select({
          source: threatIndicatorsTable.source,
          count: sql<number>`count(*)`,
        })
        .from(threatIndicatorsTable)
        .groupBy(threatIndicatorsTable.source)
        .orderBy(desc(sql`count(*)`))
        .limit(5),
      db
        .select({
          type: threatIndicatorsTable.type,
          count: sql<number>`count(*)`,
        })
        .from(threatIndicatorsTable)
        .groupBy(threatIndicatorsTable.type),
      db
        .select()
        .from(auditLogsTable)
        .orderBy(desc(auditLogsTable.createdAt))
        .limit(10),
    ]);

    const riskDistribution = await buildRiskDistribution();

    res.json({
      totalIndicators: Number(totalResult[0]?.count ?? 0),
      highRiskIndicators: Number(highRiskResult[0]?.count ?? 0),
      activeBlocks: Number(activeBlocksResult[0]?.count ?? 0),
      indicatorsLast24h: Number(last24hResult[0]?.count ?? 0),
      topSources: topSourcesResult.map((r) => ({ source: r.source, count: Number(r.count) })),
      riskDistribution,
      indicatorTypeBreakdown: typeBreakdownResult.map((r) => ({ type: r.type, count: Number(r.count) })),
      recentActivity: recentActivity.map((row) => ({
        id: row.id,
        action: row.action,
        actor: row.actor,
        targetType: row.targetType,
        targetValue: row.targetValue ?? null,
        details: row.details ?? null,
        ipAddress: row.ipAddress ?? null,
        severity: row.severity as "info" | "warning" | "critical",
        checksum: row.checksum,
        createdAt: row.createdAt.toISOString(),
      })),
      daemonStatus: {
        running: DAEMON_STATE.running,
        lastScan: DAEMON_STATE.lastScan?.toISOString() ?? null,
        blockedThisSession: DAEMON_STATE.blockedThisSession,
        riskThreshold: DAEMON_STATE.riskThreshold,
        scanIntervalSeconds: DAEMON_STATE.scanIntervalSeconds,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get dashboard stats");
    res.status(500).json({ error: "internal_error", message: String(err) });
  }
});

async function buildRiskDistribution() {
  const buckets = [
    { min: 0, max: 24, label: "Low (0-24)", range: "0-24" },
    { min: 25, max: 49, label: "Medium (25-49)", range: "25-49" },
    { min: 50, max: 74, label: "High (50-74)", range: "50-74" },
    { min: 75, max: 100, label: "Critical (75-100)", range: "75-100" },
  ];

  return Promise.all(
    buckets.map(async (bucket) => {
      const result = await db
        .select({ count: sql<number>`count(*)` })
        .from(threatIndicatorsTable)
        .where(
          sql`${threatIndicatorsTable.riskScore} >= ${bucket.min} AND ${threatIndicatorsTable.riskScore} <= ${bucket.max}`
        );
      return {
        range: bucket.range,
        label: bucket.label,
        count: Number(result[0]?.count ?? 0),
      };
    })
  );
}

export default router;
