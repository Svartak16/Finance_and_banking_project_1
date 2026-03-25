/**
 * WEEK 3: Dynamic Policy Enforcement Engine
 * Monitors high-risk indicators in the database.
 * Executes iptables rules via child_process.
 * Respects the Safe List to protect critical bank infrastructure.
 */
import { exec } from "child_process";
import { promisify } from "util";
import { db } from "@workspace/db";
import {
  threatIndicatorsTable,
  enforcementRulesTable,
} from "@workspace/db/schema";
import { eq, gte, and } from "drizzle-orm";
import { logger } from "./logger";
import { writeAuditLog } from "./auditLogger";
import { isSafelisted } from "./safelistChecker";

const execAsync = promisify(exec);

export const DAEMON_STATE = {
  running: false,
  lastScan: null as Date | null,
  blockedThisSession: 0,
  riskThreshold: 75,
  scanIntervalSeconds: 60,
  intervalHandle: null as ReturnType<typeof setInterval> | null,
};

async function executeIptablesBlock(ip: string): Promise<boolean> {
  if (process.env.NODE_ENV !== "production") {
    logger.info({ ip, mode: "simulation" }, "[SIM] iptables -A INPUT -s <ip> -j DROP");
    return true;
  }

  try {
    await execAsync(`iptables -A INPUT -s ${ip} -j DROP`);
    logger.warn({ ip }, "iptables: blocked malicious IP");
    return true;
  } catch (err) {
    logger.error({ err, ip }, "iptables command failed");
    return false;
  }
}

async function executeIptablesUnblock(ip: string): Promise<boolean> {
  if (process.env.NODE_ENV !== "production") {
    logger.info({ ip, mode: "simulation" }, "[SIM] iptables -D INPUT -s <ip> -j DROP");
    return true;
  }

  try {
    await execAsync(`iptables -D INPUT -s ${ip} -j DROP`);
    logger.warn({ ip }, "iptables: unblocked IP");
    return true;
  } catch (err) {
    logger.error({ err, ip }, "iptables unblock command failed");
    return false;
  }
}

async function scanAndEnforce(): Promise<void> {
  DAEMON_STATE.lastScan = new Date();

  try {
    const highRiskIndicators = await db
      .select()
      .from(threatIndicatorsTable)
      .where(
        and(
          gte(threatIndicatorsTable.riskScore, DAEMON_STATE.riskThreshold),
          eq(threatIndicatorsTable.type, "ip"),
          eq(threatIndicatorsTable.enforced, false)
        )
      )
      .limit(100);

    for (const indicator of highRiskIndicators) {
      if (await isSafelisted(indicator.value)) {
        logger.info({ ip: indicator.value }, "Skipping enforcement — IP is safelisted");
        continue;
      }

      const alreadyBlocked = await db
        .select()
        .from(enforcementRulesTable)
        .where(
          and(
            eq(enforcementRulesTable.ipAddress, indicator.value),
            eq(enforcementRulesTable.active, true)
          )
        )
        .limit(1);

      if (alreadyBlocked.length > 0) continue;

      const success = await executeIptablesBlock(indicator.value);
      if (!success) continue;

      await db.insert(enforcementRulesTable).values({
        ipAddress: indicator.value,
        indicatorId: indicator.id,
        reason: `Auto-blocked: risk score ${indicator.riskScore} >= threshold ${DAEMON_STATE.riskThreshold}`,
        riskScore: indicator.riskScore,
        autoBlocked: true,
        active: true,
      });

      await db
        .update(threatIndicatorsTable)
        .set({ enforced: true })
        .where(eq(threatIndicatorsTable.id, indicator.id));

      DAEMON_STATE.blockedThisSession++;

      await writeAuditLog({
        action: "POLICY_ENFORCE_BLOCK",
        actor: "enforcement_daemon",
        targetType: "ip_address",
        targetValue: indicator.value,
        details: `Risk score: ${indicator.riskScore}. Source: ${indicator.source}. Tags: ${indicator.tags}`,
        severity: "critical",
      });

      logger.warn(
        { ip: indicator.value, riskScore: indicator.riskScore, source: indicator.source },
        "Auto-blocked high-risk IP"
      );
    }
  } catch (err) {
    logger.error({ err }, "Enforcement scan failed");
  }
}

export function startDaemon(): void {
  if (DAEMON_STATE.running) {
    logger.warn("Enforcement daemon is already running");
    return;
  }

  DAEMON_STATE.running = true;
  DAEMON_STATE.blockedThisSession = 0;

  DAEMON_STATE.intervalHandle = setInterval(
    () => void scanAndEnforce(),
    DAEMON_STATE.scanIntervalSeconds * 1000
  );

  void scanAndEnforce();

  logger.info(
    {
      riskThreshold: DAEMON_STATE.riskThreshold,
      scanIntervalSeconds: DAEMON_STATE.scanIntervalSeconds,
    },
    "Enforcement daemon started"
  );

  void writeAuditLog({
    action: "DAEMON_START",
    actor: "system",
    targetType: "enforcement_daemon",
    details: `Risk threshold: ${DAEMON_STATE.riskThreshold}. Scan interval: ${DAEMON_STATE.scanIntervalSeconds}s`,
    severity: "info",
  });
}

export function stopDaemon(): void {
  if (!DAEMON_STATE.running) return;

  if (DAEMON_STATE.intervalHandle) {
    clearInterval(DAEMON_STATE.intervalHandle);
    DAEMON_STATE.intervalHandle = null;
  }

  DAEMON_STATE.running = false;
  logger.info({ blockedThisSession: DAEMON_STATE.blockedThisSession }, "Enforcement daemon stopped");

  void writeAuditLog({
    action: "DAEMON_STOP",
    actor: "system",
    targetType: "enforcement_daemon",
    details: `Blocked this session: ${DAEMON_STATE.blockedThisSession}`,
    severity: "info",
  });
}

export async function manualBlock(ipAddress: string, reason: string, riskScore: number, actor = "operator"): Promise<boolean> {
  if (await isSafelisted(ipAddress)) {
    logger.warn({ ipAddress }, "Manual block rejected — IP is safelisted");
    return false;
  }

  const success = await executeIptablesBlock(ipAddress);
  if (!success) return false;

  await db.insert(enforcementRulesTable).values({
    ipAddress,
    reason,
    riskScore,
    autoBlocked: false,
    active: true,
  });

  await writeAuditLog({
    action: "MANUAL_BLOCK",
    actor,
    targetType: "ip_address",
    targetValue: ipAddress,
    details: reason,
    severity: "warning",
  });

  return true;
}

export async function manualUnblock(ruleId: number, actor = "operator"): Promise<boolean> {
  const rules = await db
    .select()
    .from(enforcementRulesTable)
    .where(eq(enforcementRulesTable.id, ruleId))
    .limit(1);

  if (rules.length === 0) return false;

  const rule = rules[0];
  const success = await executeIptablesUnblock(rule.ipAddress);
  if (!success) return false;

  await db
    .update(enforcementRulesTable)
    .set({ active: false, removedAt: new Date() })
    .where(eq(enforcementRulesTable.id, ruleId));

  if (rule.indicatorId) {
    await db
      .update(threatIndicatorsTable)
      .set({ enforced: false })
      .where(eq(threatIndicatorsTable.id, rule.indicatorId));
  }

  await writeAuditLog({
    action: "MANUAL_UNBLOCK",
    actor,
    targetType: "ip_address",
    targetValue: rule.ipAddress,
    details: `Removed enforcement rule #${ruleId}`,
    severity: "warning",
  });

  return true;
}
