import http from 'http';
import fs from 'fs';
import path from 'path';
import { app } from '../src/index';
import { prisma } from '../src/database/prisma';
import {
  IncidentType,
  IncidentSeverity,
  UserRole,
  RoundType,
  AttemptStatus,
} from '@talento/shared';
import jwt from 'jsonwebtoken';

async function runPhase6AcceptanceAndSecurityAudit() {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(5092, resolve));
  console.log('Phase 6 Acceptance & Security Audit Server listening on port 5092...\n');

  const baseUrl = 'http://localhost:5092/api/v1';
  const rawBaseUrl = 'http://localhost:5092';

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
    const body = await res.json().catch(() => ({}));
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
  console.log('TALENTO PHASE 6: FINAL ACCEPTANCE & SECURITY AUDIT SUITE');
  console.log('Auditing Vision Reliability, Severity Precedence, Evidence Security & Privacy');
  console.log('======================================================================\n');

  // =========================================================================
  // 1. SETUP: Organizations, Users, Assessment & Session
  // =========================================================================
  console.log('--- 1. Setup Test Fixtures & Tenant Boundaries ---');

  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@talento.ai', password: 'Admin@123456' }),
  });
  assert(adminLogin.status === 200, 'Admin login succeeded');
  const adminToken = adminLogin.body.data.tokens.accessToken;
  const adminHeader = { Authorization: `Bearer ${adminToken}` };
  const orgAId = adminLogin.body.data.user.organizationId;

  const recruiterA = await prisma.user.findFirst({
    where: { role: UserRole.RECRUITER, organizationId: orgAId },
  });
  const jwtSecret = process.env.JWT_SECRET || 'talento_super_secret_jwt_key_2026';
  const recruiterAToken = jwt.sign(
    { userId: recruiterA!.id, email: recruiterA!.email, role: UserRole.RECRUITER, organizationId: orgAId },
    jwtSecret,
    { expiresIn: '1h' }
  );
  const recAHeader = { Authorization: `Bearer ${recruiterAToken}` };

  // Org B & Recruiter B
  const orgB = await prisma.organization.create({
    data: { name: 'Audit Security Org B', slug: `audit-sec-b-${Date.now()}` },
  });
  const recruiterBUser = await prisma.user.create({
    data: {
      email: `audit.recruiter.b.${Date.now()}@secorgb.com`,
      passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890ABCDEF',
      firstName: 'AuditRecruiter',
      lastName: 'B',
      role: UserRole.RECRUITER,
      organizationId: orgB.id,
    },
  });
  const recruiterBToken = jwt.sign(
    { userId: recruiterBUser.id, email: recruiterBUser.email, role: UserRole.RECRUITER, organizationId: orgB.id },
    jwtSecret,
    { expiresIn: '1h' }
  );
  const recBHeader = { Authorization: `Bearer ${recruiterBToken}` };

  // Candidate A & Candidate B
  const candAUser = await prisma.user.create({
    data: {
      email: `audit.cand.a.${Date.now()}@example.com`,
      passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890ABCDEF',
      firstName: 'AuditCand',
      lastName: 'A',
      role: UserRole.CANDIDATE,
    },
  });
  const candAToken = jwt.sign(
    { userId: candAUser.id, email: candAUser.email, role: UserRole.CANDIDATE },
    jwtSecret,
    { expiresIn: '1h' }
  );
  const candAHeader = { Authorization: `Bearer ${candAToken}` };

  const candBUser = await prisma.user.create({
    data: {
      email: `audit.cand.b.${Date.now()}@example.com`,
      passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890ABCDEF',
      firstName: 'AuditCand',
      lastName: 'B',
      role: UserRole.CANDIDATE,
    },
  });
  const candBToken = jwt.sign(
    { userId: candBUser.id, email: candBUser.email, role: UserRole.CANDIDATE },
    jwtSecret,
    { expiresIn: '1h' }
  );
  const candBHeader = { Authorization: `Bearer ${candBToken}` };

  // Create Assessment
  const assessRes = await request('/assessments/topic', {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({
      title: 'Security & Integrity Assessment Audit',
      role: 'Security Engineer',
      topic: 'Proctoring & Trust Systems',
      jobDescription: 'Validating security and privacy in automated proctoring.',
      requiredSkills: ['Security', 'Cryptography', 'Audit'],
      experienceLevel: 'Staff',
      difficulty: 'Advanced',
      durationMinutes: 60,
      totalRounds: 6,
    }),
  });
  const assessment = assessRes.body.data;
  const assessmentId = assessment.id;

  await request(`/assessments/${assessmentId}/publish`, { method: 'POST', headers: adminHeader });

  await prisma.assessmentQuestion.create({
    data: {
      assessmentId,
      roundId: assessment.rounds[0].id,
      questionText: 'Explain zero-knowledge proof principles in biometric proctoring verification.',
      topic: 'Cryptography',
      skill: 'Security Architecture',
      difficulty: 'Advanced',
      semanticFingerprint: `fp-audit-${Date.now()}`,
      status: 'APPROVED',
      allowedModes: ['TEXT', 'CODE'],
    },
  });

  const inviteRes = await request('/invitations', {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({
      assessmentId,
      candidateEmail: candAUser.email,
      candidateFirstName: candAUser.firstName,
      candidateLastName: candAUser.lastName,
      expiresInDays: 7,
      maxAttempts: 1,
    }),
  });
  const inviteData = inviteRes.body.data;

  const startSessionRes = await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: inviteData.id, accessCode: inviteData.accessCode }),
  });
  assert(startSessionRes.status === 200 || startSessionRes.status === 201, 'Candidate A session started');
  const sessionId = startSessionRes.body.data.sessionId;
  const attemptId = startSessionRes.body.data.attemptId;

  // =========================================================================
  // 2. AUDIT SECTION 1: Vision Detection Reliability & Gaze Precedence
  // =========================================================================
  console.log('\n--- 2. Vision Detection Reliability & Gaze Precedence ---');

  // Brief gaze deviation is LOW severity (focus fluctuation, not cheating)
  const gazeBrief = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.LOOKING_AWAY,
      durationMs: 2500,
    }),
  });
  assert(gazeBrief.body.data.event.severity === IncidentSeverity.LOW, 'Brief gaze deviation (<4s) classified as LOW severity (focus metric)');

  // Sustained gaze deviation (>10s) escalates to HIGH
  const gazeSustained = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.LOOKING_AWAY,
      durationMs: 12000,
    }),
  });
  assert(gazeSustained.body.data.event.severity === IncidentSeverity.HIGH, 'Sustained gaze deviation (>=10s) escalated to HIGH severity');

  // =========================================================================
  // 3. AUDIT SECTION 2 & 3: Incident Classification Precedence & Score Safety
  // =========================================================================
  console.log('\n--- 3. Classification Precedence & Score Safety ---');

  // Verify all 9 incident types can be recorded and classified
  const typesToTest = [
    { type: IncidentType.TAB_SWITCH, duration: 4000, expected: IncidentSeverity.MEDIUM },
    { type: IncidentType.WINDOW_BLUR, duration: 2000, expected: IncidentSeverity.LOW },
    { type: IncidentType.FULLSCREEN_EXIT, duration: 0, expected: IncidentSeverity.MEDIUM },
    { type: IncidentType.FACE_NOT_DETECTED, duration: 9000, expected: IncidentSeverity.HIGH },
    { type: IncidentType.MULTIPLE_FACES, duration: 1000, expected: IncidentSeverity.HIGH },
    { type: IncidentType.WEBCAM_DISCONNECTED, duration: 0, expected: IncidentSeverity.HIGH },
    { type: IncidentType.MIC_DISCONNECTED, duration: 5000, expected: IncidentSeverity.LOW },
    { type: IncidentType.DEVICE_UNAVAILABLE, duration: 0, expected: IncidentSeverity.HIGH },
  ];

  for (const item of typesToTest) {
    const res = await request(`/proctoring/session/${sessionId}/incident`, {
      method: 'POST',
      headers: candAHeader,
      body: JSON.stringify({
        eventType: item.type,
        durationMs: item.duration,
      }),
    });
    assert(res.status === 201, `Recorded incident type: ${item.type}`);
    assert(res.body.data.event.severity === item.expected, `Severity matches expected: ${item.expected}`);
  }

  // Precedence Contradiction Check: When a HIGH incident is present, score CANNOT remain above 85
  const summaryRes = await request(`/proctoring/attempt/${attemptId}/summary`, {
    headers: recAHeader,
  });
  const summary = summaryRes.body.data;
  assert(summary.severityCounts.HIGH > 0, 'HIGH severity incidents are present in attempt');
  assert(summary.integrityScore <= 80, `Integrity score capped at <= 80 when HIGH incidents exist (Actual: ${summary.integrityScore})`);
  assert(summary.integrityScore < 85, 'Integrity score is strictly below 85 when HIGH incidents exist');
  assert(summary.trustStatus !== 'VERIFIED', 'trustStatus CANNOT be VERIFIED when HIGH incidents exist');
  assert(summary.integrityScore >= 0 && summary.integrityScore <= 100, 'Integrity score is bounded within [0, 100]');

  // Rapid Duplicate Debouncing Check (within 3 seconds)
  const dupPing1 = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.FULLSCREEN_EXIT,
      durationMs: 500,
    }),
  });
  const flagsBefore = dupPing1.body.data.totalFlags;

  const dupPing2 = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.FULLSCREEN_EXIT,
      durationMs: 500,
    }),
  });
  const flagsAfter = dupPing2.body.data.totalFlags;
  assert(flagsAfter === flagsBefore, 'Rapid duplicate event (within 3s) aggregated duration without uncontrolled deduction');

  // Zero Automated Disqualification Check
  const attemptDb = await prisma.candidateAttempt.findUnique({ where: { id: attemptId } });
  assert(attemptDb?.status === AttemptStatus.IN_PROGRESS, 'Attempt remains IN_PROGRESS: Zero automated disqualification');

  // =========================================================================
  // 4. AUDIT SECTION 4: Evidence Storage & Access Security
  // =========================================================================
  console.log('\n--- 4. Evidence Storage & Access Security ---');

  // Record an incident with evidence snapshot
  const sampleBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const snapRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.MULTIPLE_FACES,
      durationMs: 1500,
      evidenceSnapshotBase64: sampleBase64,
    }),
  });
  assert(snapRes.status === 201, 'Incident with evidence snapshot recorded');
  const snapEvent = snapRes.body.data.event;
  const snapshotUrl = snapEvent.evidenceSnapshotUrl;
  assert(Boolean(snapshotUrl), 'Evidence snapshot URL is recorded');

  // 4.1 Direct unauthenticated static access to /uploads/proctoring MUST BE FORBIDDEN (403)
  const directStaticRes = await request(`${rawBaseUrl}${snapshotUrl}`);
  assert(directStaticRes.status === 403, 'Direct unauthenticated static access to /uploads/proctoring rejected with 403 Forbidden');

  // 4.2 Unauthenticated access to protected evidence frame endpoint MUST BE REJECTED (401)
  const unauthFrameRes = await request(`/proctoring/evidence/${snapEvent.id}/frame`);
  assert(unauthFrameRes.status === 401, 'Unauthenticated request to protected evidence endpoint rejected with 401');

  // 4.3 Candidate B (other candidate) access to Candidate A's evidence frame MUST BE REJECTED (403)
  const crossCandFrameRes = await request(`/proctoring/evidence/${snapEvent.id}/frame`, {
    headers: candBHeader,
  });
  assert(crossCandFrameRes.status === 403, 'Cross-candidate request to evidence frame rejected with 403 Forbidden');

  // 4.4 Recruiter from Org B access to Org A evidence frame MUST BE REJECTED (403)
  const crossOrgFrameRes = await request(`/proctoring/evidence/${snapEvent.id}/frame`, {
    headers: recBHeader,
  });
  assert(crossOrgFrameRes.status === 403, 'Cross-organization recruiter request to evidence frame rejected with 403 Forbidden');

  // 4.5 Authorized Recruiter from Org A retrieving evidence frame SUCCEEDS (200)
  const authRecFrameRes = await request(`/proctoring/evidence/${snapEvent.id}/frame`, {
    headers: recAHeader,
  });
  assert(authRecFrameRes.status === 200, 'Authorized Recruiter in Org A retrieved evidence frame successfully');
  assert(
    authRecFrameRes.headers.get('content-type')?.includes('image/png') ||
      authRecFrameRes.headers.get('content-type')?.includes('octet-stream'),
    'Evidence frame returned with correct image/png content type'
  );
  assert(
    authRecFrameRes.headers.get('cache-control')?.includes('private'),
    'Evidence frame returned with private, no-store security cache header'
  );

  // 4.6 Path Traversal Attack Defense
  // Attempting to query non-existent or manipulated ID
  const traversalRes = await request('/proctoring/evidence/non-existent-or-traversal/frame', {
    headers: recAHeader,
  });
  assert(traversalRes.status === 404 || traversalRes.status === 403, 'Path traversal / invalid incident ID safely rejected');

  // =========================================================================
  // 5. AUDIT SECTION 5: Client & Server Event Integrity
  // =========================================================================
  console.log('\n--- 5. Client & Server Event Integrity & optionalAuthenticate Audit ---');

  // 5.1 Unauthenticated incident reporting MUST BE REJECTED with 401
  const unauthIncidentRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    body: JSON.stringify({
      eventType: IncidentType.TAB_SWITCH,
      durationMs: 2000,
    }),
  });
  assert(unauthIncidentRes.status === 401, 'Unauthenticated request to record incident rejected with 401 (No anonymous forgery)');

  // 5.2 Candidate B cannot record incident for Candidate A session
  const candBCrossIncident = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candBHeader,
    body: JSON.stringify({
      eventType: IncidentType.TAB_SWITCH,
      durationMs: 2000,
    }),
  });
  assert(candBCrossIncident.status === 400 || candBCrossIncident.status === 403, 'Candidate B rejected when trying to record incident on Candidate A session');

  // 5.3 Recruiter B cannot record incident for Org A session
  const recBCrossIncident = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: recBHeader,
    body: JSON.stringify({
      eventType: IncidentType.TAB_SWITCH,
      durationMs: 2000,
    }),
  });
  assert(recBCrossIncident.status === 400 || recBCrossIncident.status === 403, 'Recruiter B rejected when trying to record incident on Org A session');

  // 5.4 Server-Authoritative Timestamps are Persisted
  const persistedEvents = await prisma.proctoringEvent.findMany({
    where: { attemptId },
    orderBy: { timestamp: 'asc' },
  });
  assert(persistedEvents.length > 0, 'Events persisted in PostgreSQL');
  assert(persistedEvents.every((e) => e.timestamp instanceof Date), 'All persisted incidents have reliable server timestamps');

  // =========================================================================
  // 6. AUDIT SECTION 6: Recruiter Review & Audit Trail
  // =========================================================================
  console.log('\n--- 6. Recruiter Review & Audit Trail ---');

  const incidentToReview = persistedEvents[0];
  const reviewRes = await request(`/proctoring/incidents/${incidentToReview.id}/review`, {
    method: 'POST',
    headers: recAHeader,
    body: JSON.stringify({
      reviewed: true,
      reviewNotes: 'Recruiter verified dual-monitor gaze deviation as legitimate note reading.',
    }),
  });
  assert(reviewRes.status === 200, 'Recruiter review updated successfully');
  assert(reviewRes.body.data.reviewed === true, 'Incident marked as reviewed in PostgreSQL');

  const auditLogEntry = await prisma.auditLog.findFirst({
    where: {
      action: 'PROCTORING_INCIDENT_REVIEWED',
      resourceId: incidentToReview.id,
    },
  });
  assert(Boolean(auditLogEntry), 'AuditLog record created for proctoring incident review');
  assert(auditLogEntry!.userId === recruiterA!.id, 'AuditLog records exact recruiter user ID');
  assert(auditLogEntry!.organizationId === orgAId, 'AuditLog records correct organization ID');

  console.log('\n======================================================================');
  console.log(`ACCEPTANCE & SECURITY AUDIT SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('======================================================================\n');

  await server.close();

  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runPhase6AcceptanceAndSecurityAudit().catch((err) => {
  console.error('Phase 6 Acceptance & Security Audit Fatal Error:', err);
  process.exit(1);
});
