/**
 * WEEK 4: Compliance, Logging, and Final Integration
 * Immutable audit log with SHA-256 checksums.
 * PCI-DSS / GDPR compliant logging.
 */
import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { auditLogsTable } from "@workspace/db/schema";
import { eq, sql, desc } from "drizzle-orm";
import { ListAuditLogsQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/audit/logs", async (req, res) => {
  try {
    const query = ListAuditLogsQueryParams.parse(req.query);
    const limit = query.limit ?? 100;
    const offset = query.offset ?? 0;

    const whereClause = query.action
      ? eq(auditLogsTable.action, query.action)
      : undefined;

    const [logs, countResult] = await Promise.all([
      db
        .select()
        .from(auditLogsTable)
        .where(whereClause)
        .orderBy(desc(auditLogsTable.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)` })
        .from(auditLogsTable)
        .where(whereClause),
    ]);

    res.json({
      logs: logs.map(formatLog),
      total: Number(countResult[0]?.count ?? 0),
      limit,
      offset,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to list audit logs");
    res.status(500).json({ error: "internal_error", message: String(err) });
  }
});

function formatLog(row: typeof auditLogsTable.$inferSelect) {
  return {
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
  };
}

export default router;
