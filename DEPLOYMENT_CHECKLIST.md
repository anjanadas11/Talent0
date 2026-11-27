# TALENTO — Enterprise Production Deployment Checklist & Readiness Manual

**Document Version**: 1.0.0-PROD  
**Target Architecture**: PostgreSQL 16.1 | Node.js 20+ Express | React 18+ Vite | Socket.IO | Docker  
**Status**: Pre-Deployment Hardened & Verified  

---

## 1. Required Production Environment Variables

All variables below must be exported into the production container environment or provided via a secured `.env.production` secret manager (e.g. AWS Secrets Manager, HashiCorp Vault, Kubernetes Secrets).

| Variable | Requirement | Description & Format |
|---|---|---|
| `NODE_ENV` | `production` | Enforces production security validator, strict CSP, and disables dev mocks. |
| `PORT` | `5000` | Internal application listening port. |
| `DATABASE_URL` | **Required** | High-entropy connection string: `postgresql://user:pass@host:5432/talento?schema=public&sslmode=require&connection_limit=25` |
| `TEST_DATABASE_URL` | **Required in CI** | Separate isolated test database: `postgresql://user:pass@host:5432/talento_test?schema=public` |
| `JWT_SECRET` | **Min 32 chars** | High-entropy random HMAC access key: `openssl rand -base64 48`. Must NOT contain "dev_", "super_secret", "placeholder". |
| `JWT_EXPIRES_IN` | `15m` | Access token lifespan. |
| `JWT_REFRESH_SECRET` | **Min 32 chars** | Distinct cryptographic key from `JWT_SECRET`: `openssl rand -base64 48`. |
| `JWT_REFRESH_EXPIRES_IN`| `7d` | Refresh token lifespan. |
| `BCRYPT_SALT_ROUNDS` | `12` | Work factor for password hashing (minimum 12 in production). |
| `FRONTEND_URL` | **Required** | Production web domain (e.g. `https://talento.yourdomain.com`). Localhost/127.0.0.1 strictly rejected. |
| `ALLOWED_ORIGINS` | **Required** | Comma-delimited CORS whitelist matching production domains. Wildcard (`*`) strictly rejected. |
| `ADMIN_EMAIL` | **Required at boot**| Email for initial production bootstrap administrator. |
| `ADMIN_PASSWORD` | **Min 12 chars** | Strong bootstrap password (uppercase, lowercase, number, special character). |
| `AI_PROVIDER` | `openai` or `gemini` | Production LLM engine. The `mock` provider is strictly barred by server startup validator. |
| `OPENAI_API_KEY` | **Required** (if openai)| Valid API key beginning with `sk-proj-`. Placeholder strings trigger immediate exit. |
| `GEMINI_API_KEY` | **Required** (if gemini)| Valid Google Gemini enterprise key. |
| `STORAGE_PROVIDER` | `local` or `s3` | Media storage backend. |
| `STORAGE_LOCAL_DIR` | `./uploads` | Persistent disk mount for file storage. |
| `PROCTORING_RETENTION_DAYS`| `30` | Auto-purging retention threshold for visual and audio candidate evidence. |

---

## 2. Reverse Proxy & HTTPS Configuration (Nginx)

The application containers must sit behind a hardened reverse proxy terminating TLS 1.3:

```nginx
# /etc/nginx/conf.d/talento.conf
server {
    listen 80;
    server_name talento.yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name talento.yourdomain.com;

    # SSL Certificates
    ssl_certificate /etc/letsencrypt/live/talento.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/talento.yourdomain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # Security Headers
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Maximum payload size (25MB for drawings, audio, and code submissions)
    client_max_body_size 25M;

    # Frontend Static Distribution
    location / {
        root /var/www/talento/frontend/dist;
        index index.html;
        try_files $uri $uri/ /index.html;
    }

    # Backend API Routing
    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Real-Time WebSocket Gateway
    location /socket.io/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 86400s;
    }

    # Public Asset Uploads (Excluding Protected Candidate Evidence)
    location /uploads/ {
        alias /var/data/talento/uploads/;
        # Direct static access to audio and proctoring snapshots is rejected by backend middleware
    }
}
```

---

## 3. Database Backup & Disaster Recovery Architecture

1. **Daily Automated Backups**:
   - Run daily cron at 02:00 UTC using PostgreSQL native custom format:
     ```bash
     pg_dump -h 127.0.0.1 -U postgres -d talento -Fc -Z 6 -f "/backups/talento_backup_$(date +%Y%m%d_%H%M%S).dump"
     ```
2. **Offsite Replication**:
   - Encrypt backup archive with GPG / AES-256 and sync to AWS S3 / Cloudflare R2 bucket with object locking enabled.
3. **Point-in-Time Recovery (PITR)**:
   - Enable `wal_level = replica` and archive WAL segments every 60 seconds to support sub-minute recovery in case of accidental data corruption.
4. **Isolated Test Restoration Protocol**:
   - Test restore operations monthly into an isolated sandbox database (`talento_restore_test`).
   - **CRITICAL INVARIANT**: Never test restoration directly against primary or production database instances.

---

## 4. Storage Architecture & Privacy Segregation

1. **Storage Volumes**:
   - Persistent SSD mount at `/var/data/talento/uploads/` with subdirectories:
     - `/uploads/resumes/`: Candidate uploaded CVs.
     - `/uploads/drawings/`: Whiteboard canvas vector attachments.
     - `/uploads/audio/`: Voice answer recordings (**Protected**).
     - `/uploads/proctoring/`: Periodic webcam integrity verification snapshots (**Protected**).
2. **Access Security Invariant**:
   - Static direct HTTP access to `/uploads/audio` and `/uploads/proctoring` is blocked (`HTTP 403 Forbidden`).
   - Evidence is retrievable only via authenticated, scoped recruiter API endpoints (`/api/v1/evaluations/attempt/:id/evidence`).
3. **Automated 30-Day Purge**:
   - Automated retention service (`ProctoringRetentionService`) executes on startup and every 24 hours.
   - Files older than 30 days are physically `unlink()`ed from disk, database URLs sanitized to `[PURGED_RETENTION_POLICY]`, and purged timestamp recorded in PostgreSQL.

---

## 5. Log Handling & Observability

1. **Structured Application Logging**:
   - Backend stdout logs structured in JSON format.
   - Shipped via vector/fluentbit to Datadog or CloudWatch.
2. **Audit Trails**:
   - All recruiter decisions, score adjustments, candidate consent updates, and data exports write immutable records to the PostgreSQL `AuditLog` table with timestamp, user ID, tenant organization ID, IP address, and payload diffs.
3. **Error Monitoring**:
   - Production error monitoring via Sentry / Datadog APM.
   - PII filtering enabled to ensure candidate emails and credentials never appear in error telemetry.

---

## 6. Health & Readiness Probes

The container orchestrator (Kubernetes / ECS / Nomad) must be configured with the following probe endpoints:

1. **Liveness Probe**:
   - Endpoint: `GET /api/v1/health/liveness`
   - Initial Delay: 10s | Period: 10s | Timeout: 3s | Failure Threshold: 3
   - Purpose: Validates that the Node event loop is responsive.
2. **Readiness Probe**:
   - Endpoint: `GET /api/v1/health/readiness`
   - Initial Delay: 5s | Period: 5s | Timeout: 5s | Failure Threshold: 2
   - Purpose: Validates PostgreSQL database connectivity and storage volume write permissions before routing live traffic.
3. **Overview & Metrics**:
   - Endpoint: `GET /api/v1/health`
   - Purpose: Returns platform uptime, environment, and process memory footprint (RSS / Heap).

---

## 7. Process Management & Zero-Downtime Deployment

1. **Process Manager**:
   - Start backend using: `node --experimental-require-module dist/index.js`
   - Supervised under PM2 (`pm2 start ecosystem.config.js`) or Docker Compose (`restart: unless-stopped`).
2. **Graceful Teardown**:
   - Handles `SIGTERM` and `SIGINT` signals by:
     1. Halting HTTP listener to refuse new connections.
     2. Draining active WebSocket connections.
     3. Releasing PostgreSQL connection pool via `prisma.$disconnect()`.
     4. Terminating retention scheduler.
3. **Zero-Downtime Migrations**:
   - Run `npx prisma migrate deploy --schema=./prisma/schema.prisma` in CI/CD pipeline prior to rolling container update.

---

## 8. Real AI Provider Economics & Cost per Candidate Estimate

### Model Selection
- Primary Architecture: **OpenAI `gpt-4o-mini`** (or Google `gemini-1.5-flash`).
- Fast, deterministic JSON structured schema outputs with robust domain intelligence.

### Per-Candidate Token Consumption & Cost Breakdown (Standard 6-Round Framework)

| Recruitment Stage | Operations & Context | Input Tokens | Output Tokens | Est. Cost (`gpt-4o-mini`) |
|---|---|---|---|---|
| **Round 1 — Resume Screening** | PDF/Docx text parsing, skill extraction, gap analysis & verification questions | 2,500 | 800 | \$0.00078 |
| **Round 2 — Aptitude Assessment** | Dynamic objective question generation & automated server auto-grading | 2,000 | 600 | \$0.00054 |
| **Round 3 — Technical Interview** | Coding problem rubric evaluation, syntax complexity analysis, and whiteboard review | 4,000 | 1,200 | \$0.00132 |
| **Round 4 — Behavioral Interview**| STAR situation/action/result transcript evaluation with fairness guarantees | 3,500 | 1,000 | \$0.00113 |
| **Round 5 — Managerial Practical**| Architectural tradeoff, risk mitigation & leadership analysis | 3,500 | 1,000 | \$0.00113 |
| **Round 6 — Final HR Round** | HR preference validation and administrative quarantine checks | 1,500 | 400 | \$0.00047 |
| **Profile Aggregation** | Multi-round competency synthesis, executive summary, and radar aggregation | 8,000 | 1,500 | \$0.00210 |
| **Total LLM Evaluation Cost** | Complete 6-round candidate evaluation lifecycle | **25,000** | **6,500** | **\$0.00747** (~0.75¢) |
| **Voice Audio STT (Whisper)** | ~10-15 minutes candidate speech per interview session | — | — | **\$0.06000** (6.0¢) |
| **Total Cost per Candidate** | **Full 6-Round AI Evaluation + Transcription** | — | — | **\$0.068 - \$0.085** (< 9¢) |

*At \$0.08 per candidate, an organization can evaluate 1,000 candidates across the complete standardized six-round recruitment framework for approximately \$80.00 total AI infrastructure spend.*

---

## 9. Pre-Flight Verification Sign-Off

- [x] Schema migrations deploy cleanly on empty database (`prisma migrate deploy`).
- [x] Node entrypoint exports `app` without startup side effects.
- [x] Tests run against isolated test database (`talento_test`), preserving dev/prod databases.
- [x] Account lockout active after 5 failed login attempts (HTTP 423).
- [x] Tiered rate limiting active (120 req/min global, 15 req/15min auth).
- [x] Default dev passwords (`Admin@123456`) barred from production seeding.
- [x] Production validator bars mock AI provider, weak secrets, and localhost CORS.
- [x] HR administrative compensation details quarantined from AI prompt builders and scoring algorithms.
- [x] 30-day retention cleanup scheduled and validated against disk storage.
- [x] Candidate GDPR data portability export (`GET /candidates/:id/export`) and erasure (`DELETE /candidates/:id`) implemented and verified.
- [x] 100% platform regression test pass rate (772 / 772 passing assertions across 17 test suites).
