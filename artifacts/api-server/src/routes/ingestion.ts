import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { feedStatusTable } from "@workspace/db/schema";
import { TriggerIngestionBody } from "@workspace/api-zod";
import { runIngestion, FEED_METADATA, type FeedName } from "../lib/osintIngestor";
import { writeAuditLog } from "../lib/auditLogger";

const router: IRouter = Router();

router.post("/ingestion/run", async (req, res) => {
  try {
    const body = TriggerIngestionBody.safeParse(req.body);
    const feeds = body.success ? (body.data.feeds as FeedName[] | undefined) : undefined;

    const start = Date.now();
    const result = await runIngestion(feeds);
    const durationMs = Date.now() - start;

    await writeAuditLog({
      action: "INGESTION_RUN",
      actor: "operator",
      targetType: "osint_feeds",
      details: `Feeds: ${result.feedResults.map((r) => r.feed).join(", ")}. Ingested: ${result.ingested}. Duration: ${durationMs}ms`,
      severity: "info",
    });

    res.json({
      ingested: result.ingested,
      deduplicated: result.deduplicated,
      newIndicators: result.newIndicators,
      feedResults: result.feedResults.map((r) => ({
        feed: r.feed,
        status: r.status,
        count: r.count,
        error: r.error ?? null,
      })),
      durationMs,
    });
  } catch (err) {
    req.log.error({ err }, "Ingestion run failed");
    res.status(500).json({ error: "internal_error", message: String(err) });
  }
});

router.get("/ingestion/feeds", async (_req, res) => {
  try {
    const statusRows = await db.select().from(feedStatusTable);
    const statusMap = new Map(statusRows.map((r) => [r.feedName, r]));

    const feeds = FEED_METADATA.map((meta) => {
      const status = statusMap.get(meta.name);
      const configured = !meta.requiresApiKey || !!process.env[meta.envKey ?? ""];

      return {
        name: meta.name,
        label: meta.label,
        enabled: configured,
        requiresApiKey: meta.requiresApiKey,
        lastRun: status?.lastRun?.toISOString() ?? null,
        lastCount: status?.lastCount ?? null,
        status: status?.status ?? (configured ? "never_run" : "unconfigured"),
      };
    });

    res.json({ feeds });
  } catch (err) {
    req.log.error({ err }, "Failed to list feeds");
    res.status(500).json({ error: "internal_error", message: String(err) });
  }
});

export default router;
