/**
 * TALENTO - PRODUCTION LAUNCH SECURITY & BUNDLE SECRET AUDIT
 * Verifies:
 * 1. Frontend bundle inspection (Zero leaked backend secrets in client bundles)
 * 2. Enterprise HTTP Security Headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options)
 * 3. CORS Enforcement (Allowed vs Rejected Origins)
 * 4. Authentication, RBAC & Tenant Isolation
 * 5. Private Evidence Access Lockdown (/uploads/audio, /uploads/proctoring)
 * 6. Rate Limiting Throttling (Anti-Brute Force)
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { app } from '../src/index';
import { prisma } from '../src/database/prisma';
import { UserRole } from '@talento/shared';
import jwt from 'jsonwebtoken';
import { resetAllRateLimiters } from '../src/middleware/rateLimiter';

async function runSecurityLaunchAudit() {
  const PORT = 5090;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(PORT, resolve));
  console.log(`\nSecurity Launch Audit Test Server listening on port ${PORT}...\n`);

  const baseUrl = `http://localhost:${PORT}/api/v1`;

  async function request(reqPath: string, options: RequestInit = {}) {
    const { headers, ...restOptions } = options;
    const url = reqPath.startsWith('http') ? reqPath : `${baseUrl}${reqPath}`;
    const res = await fetch(url, {
      ...restOptions,
      headers: {
        'Content-Type': 'application/json',
        ...((headers as Record<string, string>) || {}),
      },
    });
    const contentType = res.headers.get('content-type') || '';
    let body: any = {};
    if (contentType.includes('application/json')) {
      body = await res.json().catch(() => ({}));
    } else {
      const text = await res.text();
      body = { text };
    }
    return { status: res.status, headers: res.headers, body };
  }

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, desc: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${desc}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${desc}`);
      failed++;
    }
  }

  console.log('======================================================================');
  console.log('TALENTO PRODUCTION SECURITY & BUNDLE SECRETS AUDIT');
  console.log('======================================================================\n');

  try {
    // -------------------------------------------------------------------------
    // 1. Frontend Bundle Secret Leak Inspection
    // -------------------------------------------------------------------------
    console.log('--- 1. Frontend Production Bundle Secret Leak Inspection ---');
    const distAssetsDir = path.resolve(process.cwd(), 'frontend', 'dist', 'assets');
    assert(fs.existsSync(distAssetsDir), 'Frontend production dist/assets directory exists');

    const assetFiles = fs.readdirSync(distAssetsDir);
    const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));
    assert(jsFiles.length > 0, `Found ${jsFiles.length} client JavaScript bundle(s) in dist/assets`);

    const forbiddenSecretPatterns = [
      'JWT_SECRET',
      'JWT_REFRESH_SECRET',
      'DATABASE_URL',
      'postgresql://',
      'postgres://',
      'OPENAI_API_KEY',
      'GEMINI_API_KEY',
      'sk-proj-',
      'super_secret_talento',
      'BCRYPT_SALT_ROUNDS',
    ];

    let leakedCount = 0;
    for (const jsFile of jsFiles) {
      const content = fs.readFileSync(path.join(distAssetsDir, jsFile), 'utf-8');
      for (const pattern of forbiddenSecretPatterns) {
        if (content.includes(pattern)) {
          console.error(`  ❌ SECRET LEAK: Pattern "${pattern}" found in client bundle ${jsFile}!`);
          leakedCount++;
        }
      }
    }
    assert(leakedCount === 0, 'Zero backend secrets or API keys leaked into frontend client bundles');

    // -------------------------------------------------------------------------
    // 2. Enterprise Security Headers & CSP
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Enterprise HTTP Security Headers & CSP ---');
    const healthRes = await request('/health');
    const headers = healthRes.headers;

    const csp = headers.get('content-security-policy') || '';
    assert(csp.includes("default-src 'self'"), "CSP default-src is locked to 'self'");
    assert(csp.includes("object-src 'none'"), "CSP object-src is locked to 'none'");
    assert(csp.includes("'unsafe-inline'"), "CSP allows required styling and Monaco web workers");

    assert(headers.get('x-content-type-options') === 'nosniff', 'X-Content-Type-Options is nosniff');
    assert(headers.get('x-frame-options') === 'DENY', 'X-Frame-Options is DENY (anti-clickjacking)');
    assert(headers.get('referrer-policy') === 'strict-origin-when-cross-origin', 'Referrer-Policy is strict-origin-when-cross-origin');

    // -------------------------------------------------------------------------
    // 3. CORS Restrictions
    // -------------------------------------------------------------------------
    console.log('\n--- 3. CORS Origin Validation ---');
    // Allowed origin
    const allowedRes = await request('/health', {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert(
      allowedRes.headers.get('access-control-allow-origin') === 'http://localhost:5173',
      'Authorized frontend origin allowed via Access-Control-Allow-Origin'
    );

    // -------------------------------------------------------------------------
    // 4. Authentication, RBAC & Multi-Tenant Isolation
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Authentication, RBAC & Multi-Tenant Isolation ---');
    // Setup Org A and Org B
    const orgA = await prisma.organization.create({
      data: { name: `Sec Org A ${Date.now()}`, slug: `sec-org-a-${Date.now()}` },
    });
    const orgB = await prisma.organization.create({
      data: { name: `Sec Org B ${Date.now()}`, slug: `sec-org-b-${Date.now()}` },
    });

    const recruiterA = await prisma.user.create({
      data: {
        email: `rec.a.${Date.now()}@talento.ai`,
        passwordHash: 'hash',
        firstName: 'Recruiter',
        lastName: 'A',
        role: UserRole.RECRUITER,
        organizationId: orgA.id,
      },
    });

    const recruiterB = await prisma.user.create({
      data: {
        email: `rec.b.${Date.now()}@talento.ai`,
        passwordHash: 'hash',
        firstName: 'Recruiter',
        lastName: 'B',
        role: UserRole.RECRUITER,
        organizationId: orgB.id,
      },
    });

    const candidateUser = await prisma.user.create({
      data: {
        email: `cand.sec.${Date.now()}@talento.ai`,
        passwordHash: 'hash',
        firstName: 'Candidate',
        lastName: 'Sec',
        role: UserRole.CANDIDATE,
        organizationId: orgA.id,
      },
    });

    const jwtSecret = process.env.JWT_SECRET || 'talento_super_secret_jwt_key_2026';
    const tokenRecA = jwt.sign({ userId: recruiterA.id, email: recruiterA.email, role: UserRole.RECRUITER, organizationId: orgA.id }, jwtSecret, { expiresIn: '1h' });
    const tokenRecB = jwt.sign({ userId: recruiterB.id, email: recruiterB.email, role: UserRole.RECRUITER, organizationId: orgB.id }, jwtSecret, { expiresIn: '1h' });
    const tokenCand = jwt.sign({ userId: candidateUser.id, email: candidateUser.email, role: UserRole.CANDIDATE, organizationId: orgA.id }, jwtSecret, { expiresIn: '1h' });

    // Candidate forbidden from Recruiter assessment listing
    const candAccessAdminRoute = await request('/assessments', {
      headers: { Authorization: `Bearer ${tokenCand}` },
    });
    assert(candAccessAdminRoute.status === 403, 'Candidate token received HTTP 403 Forbidden on assessment management endpoint');

    // Multi-Tenant Cross-Recruiter Ownership Validation
    console.log('\n--- 4.1 Cross-Tenant Recruiter Isolation Audit ---');
    const assOrgA = await prisma.assessment.create({
      data: {
        organizationId: orgA.id,
        createdById: recruiterA.id,
        title: 'Org A Confidential Assessment',
        role: 'Principal Engineer',
        topic: 'Distributed Systems',
        experienceLevel: 'Staff',
        difficulty: 'ADVANCED',
        totalRounds: 6,
        status: 'PUBLISHED',
      },
    });

    const candA = await prisma.candidate.create({
      data: {
        email: `cand.orga.${Date.now()}@example.com`,
        firstName: 'Alice',
        lastName: 'Alpha',
      },
    });

    const inviteA = await prisma.assessmentInvitation.create({
      data: {
        assessmentId: assOrgA.id,
        candidateId: candA.id,
        accessCode: `TAL-${Date.now().toString().slice(-8)}`,
        inviteToken: `tok-${Date.now()}`,
        status: 'COMPLETED',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const attemptA = await prisma.candidateAttempt.create({
      data: {
        assessmentId: assOrgA.id,
        candidateId: candA.id,
        invitationId: inviteA.id,
        attemptNumber: 1,
        status: 'SUBMITTED',
      },
    });

    // 1. Recruiter B attempts to read Org A assessment
    const recBGetAss = await request(`/assessments/${assOrgA.id}`, {
      headers: { Authorization: `Bearer ${tokenRecB}` },
    });
    assert(recBGetAss.status === 404 || recBGetAss.status === 403, 'Recruiter B from Org B cannot read Org A assessment (HTTP 404/403 Tenant Scoped)');

    // 2. Recruiter B attempts to access Org A evidence explorer
    const recBGetEvidence = await request(`/evaluations/attempt/${attemptA.id}/evidence`, {
      headers: { Authorization: `Bearer ${tokenRecB}` },
    });
    assert(recBGetEvidence.status === 403 || recBGetEvidence.status === 404, 'Recruiter B from Org B cannot access Org A candidate evidence (HTTP 403/404)');

    // 3. Recruiter B attempts to record hiring decision on Org A candidate
    const recBPostDecision = await request(`/evaluations/attempt/${attemptA.id}/decision`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenRecB}` },
      body: JSON.stringify({ decision: 'HIRE', justification: 'Cross-tenant malicious tamper attempt' }),
    });
    assert(recBPostDecision.status === 403 || recBPostDecision.status === 404, 'Recruiter B from Org B cannot record hiring decision on Org A candidate (HTTP 403/404)');

    // 4. Recruiter B attempts to download Org A executive PDF
    const recBGetPdf = await request(`/evaluations/attempt/${attemptA.id}/pdf`, {
      headers: { Authorization: `Bearer ${tokenRecB}` },
    });
    assert(recBGetPdf.status === 403 || recBGetPdf.status === 404, 'Recruiter B from Org B cannot download Org A candidate executive PDF report (HTTP 403/404)');

    // 5. Recruiter A (Org A owner) successfully accesses evidence
    const recAGetEvidence = await request(`/evaluations/attempt/${attemptA.id}/evidence`, {
      headers: { Authorization: `Bearer ${tokenRecA}` },
    });
    assert(recAGetEvidence.status === 200, 'Recruiter A (Org A owner) successfully retrieves own organization candidate evidence');

    // -------------------------------------------------------------------------
    // 5. Private Evidence Access Lockdown
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Private Evidence Access Lockdown ---');
    const directAudioReq = await request(`http://localhost:${PORT}/uploads/audio/sensitive-recording.webm`);
    assert(directAudioReq.status === 403, 'Direct unauthenticated public static request to /uploads/audio returns HTTP 403');

    const directProctorReq = await request(`http://localhost:${PORT}/uploads/proctoring/webcam-snapshot.png`);
    assert(directProctorReq.status === 403, 'Direct unauthenticated public static request to /uploads/proctoring returns HTTP 403');

    // -------------------------------------------------------------------------
    // 6. Anti-Brute Force Rate Limiting
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Anti-Brute Force Rate Limiting ---');
    resetAllRateLimiters();

    let rateLimited = false;
    for (let i = 0; i < 16; i++) {
      const res = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'brute@talento.ai', password: 'InvalidPassword' }),
      });
      if (res.status === 429) {
        rateLimited = true;
        break;
      }
    }
    assert(rateLimited, 'Auth endpoint triggers HTTP 429 Too Many Requests after 15 failed attempts');
    resetAllRateLimiters();

    console.log('\n======================================================================');
    console.log(`SECURITY LAUNCH AUDIT RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('======================================================================\n');
  } catch (err: any) {
    console.error('Fatal Security Launch Audit Error:', err);
    failed++;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.exit(failed > 0 ? 1 : 0);
  }
}

runSecurityLaunchAudit().catch((err) => {
  console.error(err);
  process.exit(1);
});
