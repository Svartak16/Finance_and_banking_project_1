import { db } from "@workspace/db";
import {
  threatIndicatorsTable,
  safelistEntriesTable,
  auditLogsTable,
  feedStatusTable,
} from "@workspace/db/schema";
import crypto from "crypto";

function checksum(data: object): string {
  return crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex");
}

async function seed() {
  console.log("Seeding TIP platform with sample data...");

  await db
    .insert(safelistEntriesTable)
    .values([
      { value: "10.0.0.0/8", type: "cidr", description: "Internal bank network", addedBy: "admin" },
      { value: "192.168.0.0/16", type: "cidr", description: "Internal LAN range", addedBy: "admin" },
      { value: "172.16.0.0/12", type: "cidr", description: "Private RFC1918", addedBy: "admin" },
      { value: "8.8.8.8", type: "ip", description: "Google DNS", addedBy: "admin" },
      { value: "1.1.1.1", type: "ip", description: "Cloudflare DNS", addedBy: "admin" },
      { value: "swift.com", type: "domain", description: "SWIFT banking network", addedBy: "admin" },
      { value: "federalreserve.gov", type: "domain", description: "Federal Reserve", addedBy: "admin" },
    ])
    .onConflictDoNothing();

  const now = new Date();
  const indicators = [
    { value: "185.220.101.32", type: "ip", source: "feodo_tracker", riskScore: 95, tags: JSON.stringify(["botnet", "c2", "banking"]), country: "DE", description: "Emotet C2 server", pulseCount: 12 },
    { value: "91.92.109.174", type: "ip", source: "blocklist_de", riskScore: 88, tags: JSON.stringify(["scanner", "bruteforce"]), country: "NL", description: "SSH bruteforce host", pulseCount: 7 },
    { value: "194.165.16.77", type: "ip", source: "feodo_tracker", riskScore: 97, tags: JSON.stringify(["trickbot", "banking", "malware"]), country: "RU", description: "TrickBot C2 infrastructure", pulseCount: 18 },
    { value: "45.142.212.100", type: "ip", source: "alienvault_otx", riskScore: 82, tags: JSON.stringify(["apt", "phishing"]), country: "CN", description: "APT41 related infrastructure", pulseCount: 5 },
    { value: "103.224.182.251", type: "ip", source: "abuse_ch", riskScore: 79, tags: JSON.stringify(["malware", "ransomware"]), country: "IN", description: "REvil ransomware distribution", pulseCount: 9 },
    { value: "185.234.218.23", type: "ip", source: "blocklist_de", riskScore: 61, tags: JSON.stringify(["spam", "scanner"]), country: "UA", description: "Known spam source", pulseCount: 3 },
    { value: "77.247.109.197", type: "ip", source: "blocklist_de", riskScore: 55, tags: JSON.stringify(["scanner"]), country: "RO", description: "Port scanner", pulseCount: 2 },
    { value: "malware-cdn.example.net", type: "domain", source: "alienvault_otx", riskScore: 91, tags: JSON.stringify(["malware", "c2", "finance"]), country: null, description: "Malware distribution domain targeting banks", pulseCount: 14 },
    { value: "phishing-bank.ru", type: "domain", source: "alienvault_otx", riskScore: 93, tags: JSON.stringify(["phishing", "banking"]), country: "RU", description: "Banking phishing site", pulseCount: 22 },
    { value: "swift-update.xyz", type: "domain", source: "abuse_ch", riskScore: 99, tags: JSON.stringify(["phishing", "finance", "swift"]), country: null, description: "SWIFT credential harvester — CRITICAL", pulseCount: 31 },
    { value: "http://malware.example.com/payload.exe", type: "url", source: "abuse_ch", riskScore: 87, tags: JSON.stringify(["malware", "dropper"]), country: null, description: "Malware payload dropper", pulseCount: 6 },
    { value: "http://phish.banking-alert.tk/login", type: "url", source: "alienvault_otx", riskScore: 76, tags: JSON.stringify(["phishing"]), country: null, description: "Banking phishing URL", pulseCount: 4 },
    { value: "d41d8cd98f00b204e9800998ecf8427e", type: "hash", source: "virustotal", riskScore: 92, tags: JSON.stringify(["malware", "trojan", "banking"]), country: null, description: "Dridex banking trojan sample", pulseCount: 28 },
    { value: "5d41402abc4b2a76b9719d911017c592", type: "hash", source: "virustotal", riskScore: 85, tags: JSON.stringify(["ransomware"]), country: null, description: "LockBit ransomware hash", pulseCount: 15 },
    { value: "phish@malicious-domain.com", type: "email", source: "alienvault_otx", riskScore: 68, tags: JSON.stringify(["phishing", "social-engineering"]), country: null, description: "Spear-phishing sender", pulseCount: 4 },
    { value: "221.194.47.95", type: "ip", source: "feodo_tracker", riskScore: 74, tags: JSON.stringify(["malware", "c2"]), country: "CN", description: "IcedID C2", pulseCount: 8 },
    { value: "5.188.206.14", type: "ip", source: "blocklist_de", riskScore: 45, tags: JSON.stringify(["scanner"]), country: "RU", description: "Vulnerability scanner", pulseCount: 2 },
    { value: "banking-trojan-cdn.pw", type: "domain", source: "abuse_ch", riskScore: 96, tags: JSON.stringify(["banking", "trojan", "finance"]), country: null, description: "Banking trojan CDN", pulseCount: 19 },
  ];

  await db.insert(threatIndicatorsTable).values(
    indicators.map((ind) => ({
      ...ind,
      firstSeen: new Date(now.getTime() - Math.random() * 30 * 24 * 60 * 60 * 1000),
      lastSeen: new Date(now.getTime() - Math.random() * 24 * 60 * 60 * 1000),
    }))
  ).onConflictDoNothing();

  await db.insert(feedStatusTable).values([
    { feedName: "feodo_tracker", status: "active", lastRun: new Date(now.getTime() - 3600000), lastCount: 183 },
    { feedName: "blocklist_de", status: "active", lastRun: new Date(now.getTime() - 7200000), lastCount: 500 },
    { feedName: "alienvault_otx", status: "unconfigured", lastRun: null, lastCount: null },
    { feedName: "virustotal", status: "unconfigured", lastRun: null, lastCount: null },
    { feedName: "abuse_ch", status: "active", lastRun: new Date(now.getTime() - 1800000), lastCount: 97 },
  ]).onConflictDoNothing();

  const auditEntries = [
    { action: "DAEMON_START", actor: "system", targetType: "enforcement_daemon", details: "Risk threshold: 75. Scan interval: 60s", severity: "info" },
    { action: "INGESTION_RUN", actor: "operator", targetType: "osint_feeds", details: "Feeds: feodo_tracker, blocklist_de, abuse_ch. Ingested: 780. Duration: 4321ms", severity: "info" },
    { action: "POLICY_ENFORCE_BLOCK", actor: "enforcement_daemon", targetType: "ip_address", targetValue: "194.165.16.77", details: "Risk score: 97. Source: feodo_tracker. Tags: trickbot,banking,malware", severity: "critical" },
    { action: "POLICY_ENFORCE_BLOCK", actor: "enforcement_daemon", targetType: "ip_address", targetValue: "185.220.101.32", details: "Risk score: 95. Source: feodo_tracker. Tags: botnet,c2,banking", severity: "critical" },
    { action: "SAFELIST_ADD", actor: "admin", targetType: "safelist_entry", targetValue: "10.0.0.0/8", details: "Type: cidr. Description: Internal bank network", severity: "warning" },
    { action: "INDICATOR_CREATE", actor: "operator", targetType: "threat_indicator", targetValue: "swift-update.xyz", details: "Type: domain. Source: abuse_ch. Risk score: 99", severity: "critical" },
    { action: "MANUAL_BLOCK", actor: "operator", targetType: "ip_address", targetValue: "45.142.212.100", details: "APT41 related infrastructure", severity: "warning" },
    { action: "INGESTION_RUN", actor: "scheduler", targetType: "osint_feeds", details: "Scheduled run. Feeds: all. Ingested: 312. Duration: 6789ms", severity: "info" },
  ];

  for (const entry of auditEntries) {
    const ts = new Date(now.getTime() - Math.random() * 48 * 3600 * 1000);
    const cs = checksum({ ...entry, timestamp: ts.toISOString() });
    await db.insert(auditLogsTable).values({
      ...entry,
      severity: entry.severity as "info" | "warning" | "critical",
      checksum: cs,
      createdAt: ts,
    });
  }

  console.log("Seeding complete!");
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
