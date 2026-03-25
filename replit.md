# Workspace

## Overview

Advanced Threat Intelligence Platform (TIP) & Dynamic Policy Enforcer for Finance & Banking.
Automates defense against zero-day exploits and APTs by aggregating OSINT data and dynamically updating firewall rules.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite + TailwindCSS + Recharts

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── tip-platform/          # React + Vite SOC Dashboard (frontend)
│   │   └── src/
│   │       ├── pages/         # dashboard, indicators, ingestion, enforcement, safelist, audit
│   │       └── components/
│   └── api-server/            # Express API server
│       └── src/
│           ├── routes/        # indicators, ingestion, enforcement, safelist, audit, dashboard
│           └── lib/
│               ├── osintIngestor.ts     # Week 1: AlienVault OTX, VirusTotal, Blocklist.de, Feodo, Abuse.ch
│               ├── riskScorer.ts        # Week 2: Risk scoring engine
│               ├── enforcementDaemon.ts # Week 3: iptables policy enforcement daemon
│               ├── auditLogger.ts       # Week 4: PCI-DSS/GDPR immutable compliance logging
│               └── safelistChecker.ts   # Safe list (protect bank infrastructure)
├── lib/
│   ├── api-spec/              # OpenAPI spec + Orval codegen config
│   ├── api-client-react/      # Generated React Query hooks
│   ├── api-zod/               # Generated Zod schemas from OpenAPI
│   └── db/
│       └── src/schema/
│           ├── threatIndicators.ts    # IOC storage with deduplication
│           ├── enforcementRules.ts    # Active iptables rules
│           ├── safelistEntries.ts     # Safe IPs/CIDRs/domains
│           ├── auditLogs.ts           # Immutable audit log with SHA-256 checksums
│           └── feedStatus.ts          # OSINT feed status tracking
└── scripts/
    └── src/seedTip.ts         # Database seed script
```

## Four-Week Implementation

### Week 1: OSINT Ingestion & Database Design
- `artifacts/api-server/src/lib/osintIngestor.ts` — Connects to 5 threat feeds
- `artifacts/api-server/src/routes/ingestion.ts` — REST endpoints
- Feeds: AlienVault OTX (API key), VirusTotal (API key), Blocklist.de (public), Feodo Tracker (public), Abuse.ch URLhaus (public)
- PostgreSQL schema for cleaned/deduplicated threat indicators

### Week 2: Normalization & SIEM Integration
- `artifacts/api-server/src/lib/riskScorer.ts` — Multi-factor risk scoring (0–100)
- Risk factors: source weight, tag analysis, pulse count, geolocation, finance sector keywords
- Data piped to Elasticsearch-compatible format via REST `/api/indicators`

### Week 3: Dynamic Policy Enforcement Engine
- `artifacts/api-server/src/lib/enforcementDaemon.ts` — Auto-blocking daemon
- Runs every 60s, blocks IPs with riskScore ≥ 75 via `iptables -A INPUT -s <IP> -j DROP`
- Safe list protection prevents blocking critical bank infrastructure
- Simulates iptables in development, executes for real in production

### Week 4: Compliance, Logging, and Final Integration
- `artifacts/api-server/src/lib/auditLogger.ts` — SHA-256 checksummed immutable logs
- PCI-DSS/GDPR compliant: every action logged with actor, target, severity, checksum
- REST endpoint `/api/audit/logs` — paginated, filterable

## Environment Variables

- `DATABASE_URL` — PostgreSQL connection (auto-provisioned by Replit)
- `OTX_API_KEY` — AlienVault OTX API key (optional — feed skipped if absent)
- `VT_API_KEY` — VirusTotal API key (optional — feed skipped if absent)

## Key Scripts

- `pnpm --filter @workspace/api-server run dev` — Run the API server
- `pnpm --filter @workspace/tip-platform run dev` — Run the dashboard
- `pnpm --filter @workspace/db run push` — Push DB schema changes
- `pnpm --filter @workspace/scripts run seed-tip` — Seed sample threat data
- `pnpm --filter @workspace/api-spec run codegen` — Regenerate API types

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/healthz | Health check |
| GET | /api/dashboard/stats | Dashboard KPIs + charts |
| GET | /api/indicators | List threat IOCs (with filters) |
| POST | /api/indicators | Manually add IOC |
| DELETE | /api/indicators/:id | Remove IOC |
| GET | /api/ingestion/feeds | List OSINT feed statuses |
| POST | /api/ingestion/run | Trigger OSINT ingestion |
| GET | /api/enforcement/rules | List active firewall blocks |
| POST | /api/enforcement/rules | Manually block IP |
| DELETE | /api/enforcement/rules/:id | Unblock IP |
| GET | /api/enforcement/daemon | Daemon status |
| GET | /api/safelist | List safe entries |
| POST | /api/safelist | Add to safe list |
| DELETE | /api/safelist/:id | Remove from safe list |
| GET | /api/audit/logs | Compliance audit logs |
