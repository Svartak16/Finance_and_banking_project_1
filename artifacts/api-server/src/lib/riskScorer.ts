export interface RawIndicator {
  value: string;
  type: "ip" | "domain" | "url" | "hash" | "email";
  source: string;
  tags?: string[];
  country?: string;
  description?: string;
  pulseCount?: number;
  rawData?: Record<string, unknown>;
}

const SOURCE_WEIGHT: Record<string, number> = {
  alienvault_otx: 1.2,
  virustotal: 1.4,
  blocklist_de: 1.1,
  feodo_tracker: 1.5,
  abuse_ch: 1.3,
  manual: 1.0,
};

const HIGH_RISK_TAGS = new Set([
  "malware",
  "ransomware",
  "botnet",
  "c2",
  "c&c",
  "apt",
  "exploit",
  "ddos",
  "scanner",
  "phishing",
  "trojan",
  "banking",
  "finance",
  "keylogger",
  "stealer",
]);

const MEDIUM_RISK_TAGS = new Set([
  "suspicious",
  "tor",
  "proxy",
  "vpn",
  "spam",
  "miner",
]);

export function computeRiskScore(indicator: RawIndicator): number {
  let score = 10;

  const tagList = (indicator.tags ?? []).map((t) => t.toLowerCase());
  for (const tag of tagList) {
    if (HIGH_RISK_TAGS.has(tag)) score += 25;
    else if (MEDIUM_RISK_TAGS.has(tag)) score += 10;
  }

  const pulseCount = indicator.pulseCount ?? 1;
  score += Math.min(pulseCount * 5, 30);

  const sourceMultiplier = SOURCE_WEIGHT[indicator.source] ?? 1.0;
  score = score * sourceMultiplier;

  if (indicator.type === "ip") score += 5;
  if (indicator.type === "hash") score += 15;

  if (indicator.country === "CN" || indicator.country === "RU" || indicator.country === "KP") {
    score += 10;
  }

  const desc = (indicator.description ?? "").toLowerCase();
  if (desc.includes("bank") || desc.includes("finance") || desc.includes("swift")) {
    score += 20;
  }

  return Math.min(Math.round(score), 100);
}
