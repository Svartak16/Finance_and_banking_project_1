/**
 * WEEK 1: OSINT Ingestion Engine
 * Connects to AlienVault OTX, VirusTotal, Blocklist.de, Feodo Tracker, Abuse.ch
 * Deduplicates and stores threat indicators in PostgreSQL.
 */
import { db } from "@workspace/db";
import {
  threatIndicatorsTable,
  feedStatusTable,
} from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "./logger";
import { computeRiskScore, type RawIndicator } from "./riskScorer";
import { isSafelisted } from "./safelistChecker";

export type FeedName =
  | "alienvault_otx"
  | "virustotal"
  | "blocklist_de"
  | "feodo_tracker"
  | "abuse_ch";

export interface FeedResult {
  feed: FeedName;
  status: "success" | "error" | "skipped";
  count: number;
  error?: string;
}

async function updateFeedStatus(
  feedName: string,
  status: string,
  count: number
): Promise<void> {
  await db
    .insert(feedStatusTable)
    .values({ feedName, status, lastRun: new Date(), lastCount: count })
    .onConflictDoUpdate({
      target: feedStatusTable.feedName,
      set: {
        status,
        lastRun: new Date(),
        lastCount: count,
        updatedAt: new Date(),
      },
    });
}

async function storeIndicators(indicators: RawIndicator[]): Promise<{ ingested: number; deduped: number }> {
  let ingested = 0;
  let deduped = 0;

  for (const raw of indicators) {
    if (await isSafelisted(raw.value)) {
      deduped++;
      continue;
    }

    const riskScore = computeRiskScore(raw);
    const tagsJson = JSON.stringify(raw.tags ?? []);

    try {
      const existing = await db
        .select()
        .from(threatIndicatorsTable)
        .where(eq(threatIndicatorsTable.value, raw.value))
        .limit(1);

      if (existing.length > 0) {
        await db
          .update(threatIndicatorsTable)
          .set({
            riskScore: Math.max(existing[0].riskScore, riskScore),
            lastSeen: new Date(),
            pulseCount: existing[0].pulseCount + 1,
            tags: tagsJson,
          })
          .where(eq(threatIndicatorsTable.value, raw.value));
        deduped++;
      } else {
        await db.insert(threatIndicatorsTable).values({
          value: raw.value,
          type: raw.type,
          source: raw.source,
          riskScore,
          tags: tagsJson,
          country: raw.country ?? null,
          description: raw.description ?? null,
          rawData: raw.rawData ? JSON.stringify(raw.rawData) : null,
        });
        ingested++;
      }
    } catch (err) {
      logger.warn({ err, value: raw.value }, "Failed to store indicator");
    }
  }

  return { ingested, deduped };
}

async function ingestAlienVaultOTX(): Promise<FeedResult> {
  const apiKey = process.env.OTX_API_KEY;
  if (!apiKey) {
    return { feed: "alienvault_otx", status: "skipped", count: 0, error: "OTX_API_KEY not configured" };
  }

  try {
    const response = await fetch(
      "https://otx.alienvault.com/api/v1/pulses/subscribed?limit=50",
      { headers: { "X-OTX-API-KEY": apiKey } }
    );

    if (!response.ok) {
      throw new Error(`OTX API error: ${response.status}`);
    }

    const data = (await response.json()) as {
      results?: Array<{
        name?: string;
        tags?: string[];
        indicators?: Array<{
          indicator: string;
          type: string;
          description?: string;
          country_code?: string;
        }>;
      }>;
    };

    const rawIndicators: RawIndicator[] = [];
    for (const pulse of data.results ?? []) {
      for (const ioc of pulse.indicators ?? []) {
        const type = mapOTXType(ioc.type);
        if (!type) continue;
        rawIndicators.push({
          value: ioc.indicator,
          type,
          source: "alienvault_otx",
          tags: pulse.tags ?? [],
          country: ioc.country_code,
          description: ioc.description ?? pulse.name,
        });
      }
    }

    const { ingested, deduped } = await storeIndicators(rawIndicators);
    const total = ingested + deduped;
    await updateFeedStatus("alienvault_otx", "active", total);
    logger.info({ feed: "alienvault_otx", ingested, deduped }, "OTX ingestion complete");
    return { feed: "alienvault_otx", status: "success", count: total };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.error({ err }, "OTX ingestion failed");
    await updateFeedStatus("alienvault_otx", "error", 0);
    return { feed: "alienvault_otx", status: "error", count: 0, error };
  }
}

function mapOTXType(otxType: string): RawIndicator["type"] | null {
  const map: Record<string, RawIndicator["type"]> = {
    IPv4: "ip",
    IPv6: "ip",
    domain: "domain",
    hostname: "domain",
    URL: "url",
    FileHash_MD5: "hash",
    FileHash_SHA1: "hash",
    FileHash_SHA256: "hash",
    email: "email",
  };
  return map[otxType] ?? null;
}

async function ingestVirusTotal(): Promise<FeedResult> {
  const apiKey = process.env.VT_API_KEY;
  if (!apiKey) {
    return { feed: "virustotal", status: "skipped", count: 0, error: "VT_API_KEY not configured" };
  }

  try {
    const response = await fetch(
      "https://www.virustotal.com/api/v3/feeds/malware?cursor=&limit=20",
      { headers: { "x-apikey": apiKey } }
    );

    if (!response.ok) {
      throw new Error(`VirusTotal API error: ${response.status}`);
    }

    const data = (await response.json()) as {
      data?: Array<{
        attributes?: {
          sha256?: string;
          tags?: string[];
          meaningful_name?: string;
        };
      }>;
    };

    const rawIndicators: RawIndicator[] = (data.data ?? []).map((item) => ({
      value: item.attributes?.sha256 ?? "",
      type: "hash" as const,
      source: "virustotal",
      tags: item.attributes?.tags ?? ["malware"],
      description: item.attributes?.meaningful_name ?? "VirusTotal malware sample",
    })).filter((i) => i.value.length > 0);

    const { ingested, deduped } = await storeIndicators(rawIndicators);
    const total = ingested + deduped;
    await updateFeedStatus("virustotal", "active", total);
    return { feed: "virustotal", status: "success", count: total };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.error({ err }, "VirusTotal ingestion failed");
    await updateFeedStatus("virustotal", "error", 0);
    return { feed: "virustotal", status: "error", count: 0, error };
  }
}

async function ingestBlocklistDE(): Promise<FeedResult> {
  try {
    const response = await fetch("https://lists.blocklist.de/lists/all.txt");
    if (!response.ok) {
      throw new Error(`Blocklist.de error: ${response.status}`);
    }

    const text = await response.text();
    const lines = text.split("\n").filter((l) => l.trim() && !l.startsWith("#"));
    const rawIndicators: RawIndicator[] = lines.slice(0, 500).map((ip) => ({
      value: ip.trim(),
      type: "ip" as const,
      source: "blocklist_de",
      tags: ["scanner", "bruteforce"],
      description: "Blocklist.de: Reported attack host",
    }));

    const { ingested, deduped } = await storeIndicators(rawIndicators);
    const total = ingested + deduped;
    await updateFeedStatus("blocklist_de", "active", total);
    logger.info({ feed: "blocklist_de", ingested, deduped }, "Blocklist.de ingestion complete");
    return { feed: "blocklist_de", status: "success", count: total };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.error({ err }, "Blocklist.de ingestion failed");
    await updateFeedStatus("blocklist_de", "error", 0);
    return { feed: "blocklist_de", status: "error", count: 0, error };
  }
}

async function ingestFeodoTracker(): Promise<FeedResult> {
  try {
    const response = await fetch(
      "https://feodotracker.abuse.ch/downloads/ipblocklist.txt"
    );
    if (!response.ok) {
      throw new Error(`Feodo Tracker error: ${response.status}`);
    }

    const text = await response.text();
    const lines = text
      .split("\n")
      .filter((l) => l.trim() && !l.startsWith("#"));

    const rawIndicators: RawIndicator[] = lines.map((ip) => ({
      value: ip.trim(),
      type: "ip" as const,
      source: "feodo_tracker",
      tags: ["botnet", "c2", "malware", "banking"],
      description: "Feodo Tracker: Banking malware C2 server",
    }));

    const { ingested, deduped } = await storeIndicators(rawIndicators);
    const total = ingested + deduped;
    await updateFeedStatus("feodo_tracker", "active", total);
    logger.info({ feed: "feodo_tracker", ingested, deduped }, "Feodo Tracker ingestion complete");
    return { feed: "feodo_tracker", status: "success", count: total };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.error({ err }, "Feodo Tracker ingestion failed");
    await updateFeedStatus("feodo_tracker", "error", 0);
    return { feed: "feodo_tracker", status: "error", count: 0, error };
  }
}

async function ingestAbuseCH(): Promise<FeedResult> {
  try {
    const response = await fetch("https://urlhaus-api.abuse.ch/v1/urls/recent/limit/100/");
    if (!response.ok) {
      throw new Error(`Abuse.ch URLhaus error: ${response.status}`);
    }

    const data = (await response.json()) as {
      urls?: Array<{
        url?: string;
        tags?: string | string[];
        threat?: string;
      }>;
    };

    const rawIndicators: RawIndicator[] = (data.urls ?? [])
      .filter((u) => u.url)
      .map((u) => ({
        value: u.url!,
        type: "url" as const,
        source: "abuse_ch",
        tags: Array.isArray(u.tags) ? u.tags : typeof u.tags === "string" ? [u.tags] : ["malware"],
        description: u.threat ?? "URLhaus malware URL",
      }));

    const { ingested, deduped } = await storeIndicators(rawIndicators);
    const total = ingested + deduped;
    await updateFeedStatus("abuse_ch", "active", total);
    return { feed: "abuse_ch", status: "success", count: total };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.error({ err }, "Abuse.ch ingestion failed");
    await updateFeedStatus("abuse_ch", "error", 0);
    return { feed: "abuse_ch", status: "error", count: 0, error };
  }
}

export type FeedNameArg = FeedName;

const FEED_RUNNERS: Record<FeedName, () => Promise<FeedResult>> = {
  alienvault_otx: ingestAlienVaultOTX,
  virustotal: ingestVirusTotal,
  blocklist_de: ingestBlocklistDE,
  feodo_tracker: ingestFeodoTracker,
  abuse_ch: ingestAbuseCH,
};

export async function runIngestion(feeds?: FeedName[]): Promise<{
  feedResults: FeedResult[];
  ingested: number;
  deduplicated: number;
  newIndicators: number;
}> {
  const feedsToRun = feeds ?? (Object.keys(FEED_RUNNERS) as FeedName[]);
  const start = Date.now();

  logger.info({ feeds: feedsToRun }, "Starting OSINT ingestion run");

  const feedResults = await Promise.all(
    feedsToRun.map((f) => FEED_RUNNERS[f]?.() ?? Promise.resolve({ feed: f, status: "skipped" as const, count: 0 }))
  );

  const totalIngested = feedResults.reduce((s, r) => s + r.count, 0);
  const duration = Date.now() - start;

  logger.info(
    { feeds: feedResults.map((r) => ({ feed: r.feed, status: r.status, count: r.count })), durationMs: duration },
    "OSINT ingestion run complete"
  );

  return {
    feedResults,
    ingested: totalIngested,
    deduplicated: totalIngested,
    newIndicators: feedResults.filter((r) => r.status === "success").reduce((s, r) => s + r.count, 0),
  };
}

export const FEED_METADATA = [
  { name: "alienvault_otx", label: "AlienVault OTX", requiresApiKey: true, envKey: "OTX_API_KEY" },
  { name: "virustotal", label: "VirusTotal", requiresApiKey: true, envKey: "VT_API_KEY" },
  { name: "blocklist_de", label: "Blocklist.de", requiresApiKey: false, envKey: null },
  { name: "feodo_tracker", label: "Feodo Tracker (Abuse.ch)", requiresApiKey: false, envKey: null },
  { name: "abuse_ch", label: "Abuse.ch URLhaus", requiresApiKey: false, envKey: null },
] as const;
