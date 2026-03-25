import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  threatIndicatorsTable,
  insertThreatIndicatorSchema,
} from "@workspace/db/schema";
import { eq, gte, and, sql, desc } from "drizzle-orm";
import {
  ListIndicatorsQueryParams,
  CreateIndicatorBody,
  GetIndicatorParams,
  DeleteIndicatorParams,
} from "@workspace/api-zod";
import { writeAuditLog } from "../lib/auditLogger";
import { computeRiskScore } from "../lib/riskScorer";

const router: IRouter = Router();

router.get("/indicators", async (req, res) => {
  try {
    const query = ListIndicatorsQueryParams.parse(req.query);
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;

    let conditions: ReturnType<typeof and>[] = [];
    if (query.type) conditions.push(eq(threatIndicatorsTable.type, query.type));
    if (query.minRiskScore !== undefined) {
      conditions.push(gte(threatIndicatorsTable.riskScore, query.minRiskScore));
    }
    if (query.source) conditions.push(eq(threatIndicatorsTable.source, query.source));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [indicators, countResult] = await Promise.all([
      db
        .select()
        .from(threatIndicatorsTable)
        .where(whereClause)
        .orderBy(desc(threatIndicatorsTable.riskScore))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)` })
        .from(threatIndicatorsTable)
        .where(whereClause),
    ]);

    res.json({
      indicators: indicators.map(formatIndicator),
      total: Number(countResult[0]?.count ?? 0),
      limit,
      offset,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to list indicators");
    res.status(500).json({ error: "internal_error", message: "Failed to list indicators" });
  }
});

router.post("/indicators", async (req, res) => {
  try {
    const body = CreateIndicatorBody.parse(req.body);

    const riskScore = body.riskScore ?? computeRiskScore({
      value: body.value,
      type: body.type as "ip" | "domain" | "url" | "hash" | "email",
      source: body.source,
      tags: body.tags ?? [],
    });

    const [created] = await db
      .insert(threatIndicatorsTable)
      .values({
        value: body.value,
        type: body.type,
        source: body.source,
        riskScore,
        tags: JSON.stringify(body.tags ?? []),
        description: body.description ?? null,
      })
      .returning();

    await writeAuditLog({
      action: "INDICATOR_CREATE",
      actor: "operator",
      targetType: "threat_indicator",
      targetValue: body.value,
      details: `Type: ${body.type}. Source: ${body.source}. Risk score: ${riskScore}`,
      severity: riskScore >= 75 ? "critical" : riskScore >= 50 ? "warning" : "info",
    });

    res.status(201).json(formatIndicator(created));
  } catch (err) {
    req.log.error({ err }, "Failed to create indicator");
    res.status(400).json({ error: "validation_error", message: String(err) });
  }
});

router.get("/indicators/:id", async (req, res) => {
  try {
    const { id } = GetIndicatorParams.parse({ id: Number(req.params.id) });
    const rows = await db
      .select()
      .from(threatIndicatorsTable)
      .where(eq(threatIndicatorsTable.id, id))
      .limit(1);

    if (rows.length === 0) {
      return res.status(404).json({ error: "not_found", message: "Indicator not found" });
    }

    res.json(formatIndicator(rows[0]));
  } catch (err) {
    req.log.error({ err }, "Failed to get indicator");
    res.status(500).json({ error: "internal_error", message: String(err) });
  }
});

router.delete("/indicators/:id", async (req, res) => {
  try {
    const { id } = DeleteIndicatorParams.parse({ id: Number(req.params.id) });
    const rows = await db
      .select()
      .from(threatIndicatorsTable)
      .where(eq(threatIndicatorsTable.id, id))
      .limit(1);

    if (rows.length === 0) {
      return res.status(404).json({ error: "not_found", message: "Indicator not found" });
    }

    await db.delete(threatIndicatorsTable).where(eq(threatIndicatorsTable.id, id));

    await writeAuditLog({
      action: "INDICATOR_DELETE",
      actor: "operator",
      targetType: "threat_indicator",
      targetValue: rows[0].value,
      details: `Deleted indicator #${id}`,
      severity: "warning",
    });

    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Failed to delete indicator");
    res.status(500).json({ error: "internal_error", message: String(err) });
  }
});

function formatIndicator(row: typeof threatIndicatorsTable.$inferSelect) {
  let tags: string[] = [];
  try {
    tags = JSON.parse(row.tags) as string[];
  } catch {
    tags = [];
  }

  return {
    id: row.id,
    value: row.value,
    type: row.type,
    source: row.source,
    riskScore: row.riskScore,
    tags,
    country: row.country ?? null,
    description: row.description ?? null,
    firstSeen: row.firstSeen.toISOString(),
    lastSeen: row.lastSeen.toISOString(),
    enforced: row.enforced,
    pulseCount: row.pulseCount,
  };
}

export default router;
