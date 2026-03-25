import crypto from "crypto";
import { db } from "@workspace/db";
import { auditLogsTable } from "@workspace/db/schema";
import { logger } from "./logger";

export type AuditSeverity = "info" | "warning" | "critical";

export interface AuditEntry {
  action: string;
  actor?: string;
  targetType: string;
  targetValue?: string;
  details?: string;
  ipAddress?: string;
  severity?: AuditSeverity;
}

function computeChecksum(entry: Omit<AuditEntry, "severity"> & { timestamp: string }): string {
  const payload = JSON.stringify({
    action: entry.action,
    actor: entry.actor ?? "system",
    targetType: entry.targetType,
    targetValue: entry.targetValue ?? "",
    details: entry.details ?? "",
    timestamp: entry.timestamp,
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  const timestamp = new Date().toISOString();
  const checksum = computeChecksum({ ...entry, timestamp });

  try {
    await db.insert(auditLogsTable).values({
      action: entry.action,
      actor: entry.actor ?? "system",
      targetType: entry.targetType,
      targetValue: entry.targetValue ?? null,
      details: entry.details ?? null,
      ipAddress: entry.ipAddress ?? null,
      severity: entry.severity ?? "info",
      checksum,
    });
  } catch (err) {
    logger.error({ err, entry }, "Failed to write audit log — compliance violation risk");
  }
}
