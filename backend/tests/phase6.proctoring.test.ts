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

async function runPhase6ProctoringTests() {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(5093, resolve));
  console.log('Phase 6 Proctoring Test Server listening on port 5093...\n');

  const baseUrl = 'http://localhost:5093/api/v1';

  async function request(reqPath: string, options: RequestInit = {}) {
    const { headers, ...restOptions } = options;
    const res = await fetch(`${baseUrl}${reqPath}`, {
      ...restOptions,
      headers: {
        'Content-Type': 'application/json',
        ...((headers as Record<string, string>) || {}),
      },
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, body };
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
  console.log('TALENTO PHASE 6: TRANSPARENT AI PROCTORING SYSTEM TEST SUITE');
  console.log('======================================================================\n');

  // =========================================================================
  // 1. SETUP: Organizations, Users, Assessment & Interview Session
  // =========================================================================
  console.log('--- 1. Setup Test Fixtures & Assessment Session ---');

  // Admin & Org A
  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@talento.ai', password: 'Admin@123456' }),
  });
  assert(adminLogin.status === 200, 'Admin login succeeded');
  const adminToken = adminLogin.body.data.tokens.accessToken;
  const adminHeader = { Authorization: `Bearer ${adminToken}` };
  const orgAId = adminLogin.body.data.user.organizationId;

  // Recruiter A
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

  // Org B & Recruiter B (for multi-tenant isolation testing)
  const orgB = await prisma.organization.create({
    data: { name: 'Proctor Corp Tech', slug: `proctor-corp-${Date.now()}` },
  });
  const recruiterBUser = await prisma.user.create({
    data: {
      email: `recruiter.b.${Date.now()}@proctorcorp.com`,
      passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890ABCDEF',
      firstName: 'RecruiterB',
      lastName: 'OrgB',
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
      email: `cand.proctor.a.${Date.now()}@example.com`,
      passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890ABCDEF',
      firstName: 'ProctorCandidate',
      lastName: 'A',
      role: UserRole.CANDIDATE,
    },
  });
  const candidateAToken = jwt.sign(
    { userId: candAUser.id, email: candAUser.email, role: UserRole.CANDIDATE },
    jwtSecret,
    { expiresIn: '1h' }
  );
  const candAHeader = { Authorization: `Bearer ${candidateAToken}` };

  const candBUser = await prisma.user.create({
    data: {
      email: `cand.proctor.b.${Date.now()}@example.com`,
      passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890ABCDEF',
      firstName: 'ProctorCandidate',
      lastName: 'B',
      role: UserRole.CANDIDATE,
    },
  });
  const candidateBToken = jwt.sign(
    { userId: candBUser.id, email: candBUser.email, role: UserRole.CANDIDATE },
    jwtSecret,
    { expiresIn: '1h' }
  );
  const candBHeader = { Authorization: `Bearer ${candidateBToken}` };

  // Create Assessment in Org A
  const assessRes = await request('/assessments/topic', {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({
      title: 'Senior Systems Architect - Proctoring Verification',
      role: 'Staff Architect',
      topic: 'High Scale Microservices',
      jobDescription: 'Architecting resilient microservices platforms.',
      requiredSkills: ['Node.js', 'PostgreSQL', 'Architecture'],
      experienceLevel: 'Senior',
      difficulty: 'Advanced',
      durationMinutes: 60,
      totalRounds: 6,
    }),
  });
  assert(assessRes.status === 201, 'Created assessment in Organization A');
  const assessment = assessRes.body.data;
  const assessmentId = assessment.id;
  const rounds = assessment.rounds;

  // Publish assessment
  await request(`/assessments/${assessmentId}/publish`, { method: 'POST', headers: adminHeader });

  // Seed question for round
  await prisma.assessmentQuestion.create({
    data: {
      assessmentId,
      roundId: rounds[0].id,
      questionText: 'Explain proctoring resilience in microservices.',
      topic: 'Architecture',
      skill: 'Distributed Systems',
      difficulty: 'Advanced',
      semanticFingerprint: `fp-proctor-${Date.now()}`,
      status: 'APPROVED',
      allowedModes: ['TEXT', 'CODE'],
    },
  });

  // Generate candidate invitation for Candidate A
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
  assert(inviteRes.status === 201, 'Generated candidate invitation');
  const inviteData = inviteRes.body.data;

  // Candidate A starts interview session
  const startSessionRes = await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: inviteData.id, accessCode: inviteData.accessCode }),
  });
  assert(startSessionRes.status === 200 || startSessionRes.status === 201, 'Candidate started interview session');
  const sessionId = startSessionRes.body.data.sessionId;
  const attemptId = startSessionRes.body.data.attemptId;
  assert(Boolean(sessionId && attemptId), 'Session ID and Attempt ID verified');

  // =========================================================================
  // 2. INCIDENT RECORDING & AUTO-SEVERITY CLASSIFICATION
  // =========================================================================
  console.log('\n--- 2. Incident Recording & Auto-Severity Classification ---');

  // 2.1 Tab Switch (Short duration: 1500ms -> LOW)
  const tabShortRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.TAB_SWITCH,
      durationMs: 1500,
      metadata: { target: 'background_tab' },
    }),
  });
  assert(tabShortRes.status === 201, 'Short TAB_SWITCH recorded successfully');
  assert(tabShortRes.body.data.event.severity === IncidentSeverity.LOW, 'Short TAB_SWITCH classified as LOW severity');
  assert(typeof tabShortRes.body.data.warningMessage === 'string', 'Received candidate non-punitive warning message');

  // 2.2 Tab Switch (Medium duration: 4500ms -> MEDIUM)
  const tabMedRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.TAB_SWITCH,
      durationMs: 4500,
    }),
  });
  assert(tabMedRes.body.data.event.severity === IncidentSeverity.MEDIUM, 'Medium TAB_SWITCH classified as MEDIUM severity');

  // 2.3 Tab Switch (Prolonged duration: 12000ms -> HIGH)
  const tabLongRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.TAB_SWITCH,
      durationMs: 12000,
    }),
  });
  assert(tabLongRes.body.data.event.severity === IncidentSeverity.HIGH, 'Prolonged TAB_SWITCH classified as HIGH severity');

  // 2.4 Fullscreen Exit -> MEDIUM
  const fsExitRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.FULLSCREEN_EXIT,
      durationMs: 0,
    }),
  });
  assert(fsExitRes.body.data.event.severity === IncidentSeverity.MEDIUM, 'FULLSCREEN_EXIT classified as MEDIUM severity');

  // 2.5 Window Blur (Brief duration: 1000ms -> LOW)
  const blurRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.WINDOW_BLUR,
      durationMs: 1000,
    }),
  });
  assert(blurRes.body.data.event.severity === IncidentSeverity.LOW, 'Brief WINDOW_BLUR classified as LOW severity');

  // 2.6 Face Not Detected (Short duration: 4000ms -> MEDIUM)
  const faceShortRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.FACE_NOT_DETECTED,
      durationMs: 4000,
    }),
  });
  assert(faceShortRes.body.data.event.severity === IncidentSeverity.MEDIUM, 'Short FACE_NOT_DETECTED classified as MEDIUM severity');

  // 2.7 Face Not Detected (Prolonged: 10000ms -> HIGH)
  const faceLongRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.FACE_NOT_DETECTED,
      durationMs: 10000,
    }),
  });
  assert(faceLongRes.body.data.event.severity === IncidentSeverity.HIGH, 'Prolonged FACE_NOT_DETECTED classified as HIGH severity');

  // 2.8 Multiple Faces -> HIGH
  const multiFaceRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.MULTIPLE_FACES,
      durationMs: 2000,
      metadata: { detectedCount: 2 },
    }),
  });
  assert(multiFaceRes.body.data.event.severity === IncidentSeverity.HIGH, 'MULTIPLE_FACES classified as HIGH severity');

  // 2.9 Looking Away (Short: 2000ms -> LOW; Long: 11000ms -> HIGH)
  const lookAwayLow = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.LOOKING_AWAY,
      durationMs: 2000,
    }),
  });
  assert(lookAwayLow.body.data.event.severity === IncidentSeverity.LOW, 'Brief LOOKING_AWAY classified as LOW severity');

  const lookAwayHigh = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.LOOKING_AWAY,
      durationMs: 11000,
    }),
  });
  assert(lookAwayHigh.body.data.event.severity === IncidentSeverity.HIGH, 'Prolonged LOOKING_AWAY classified as HIGH severity');

  // 2.10 Webcam Disconnected -> HIGH
  const camDiscRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.WEBCAM_DISCONNECTED,
      durationMs: 0,
    }),
  });
  assert(camDiscRes.body.data.event.severity === IncidentSeverity.HIGH, 'WEBCAM_DISCONNECTED classified as HIGH severity');

  // 2.11 Microphone Disconnected -> MEDIUM
  const micDiscRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.MIC_DISCONNECTED,
      durationMs: 12000,
    }),
  });
  assert(micDiscRes.body.data.event.severity === IncidentSeverity.MEDIUM, 'MIC_DISCONNECTED classified as MEDIUM severity');

  // 2.12 Device Unavailable -> HIGH
  const devUnavailRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.DEVICE_UNAVAILABLE,
      durationMs: 0,
    }),
  });
  assert(devUnavailRes.body.data.event.severity === IncidentSeverity.HIGH, 'DEVICE_UNAVAILABLE classified as HIGH severity');

  // =========================================================================
  // 3. VISUAL EVIDENCE SNAPSHOT STORAGE
  // =========================================================================
  console.log('\n--- 3. Visual Evidence Snapshot Storage ---');

  // 1x1 transparent PNG base64
  const sampleBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const snapIncidentRes = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({
      eventType: IncidentType.MULTIPLE_FACES,
      durationMs: 1500,
      evidenceSnapshotBase64: sampleBase64,
      metadata: { clusterDetection: 'two_faces_detected' },
    }),
  });

  assert(snapIncidentRes.status === 201, 'Incident with evidence snapshot recorded');
  const snapshotUrl = snapIncidentRes.body.data.event.evidenceSnapshotUrl;
  assert(Boolean(snapshotUrl && snapshotUrl.startsWith('/uploads/proctoring/')), 'Snapshot URL generated with valid uploads URI');

  // Verify file actually exists on server filesystem
  const fullDiskPath = path.resolve(process.cwd(), snapshotUrl.replace(/^\//, ''));
  assert(fs.existsSync(fullDiskPath), 'Snapshot image file physically persisted on disk');

  // =========================================================================
  // 4. DATABASE INTEGRITY & ZERO AUTOMATED DISQUALIFICATION
  // =========================================================================
  console.log('\n--- 4. Database Integrity & Zero Automated Disqualification ---');

  const attemptInDb = await prisma.candidateAttempt.findUnique({
    where: { id: attemptId },
  });

  assert(Boolean(attemptInDb), 'CandidateAttempt queried in PostgreSQL');
  assert(attemptInDb!.proctoringFlagsCount >= 14, `proctoringFlagsCount updated in PostgreSQL: ${attemptInDb!.proctoringFlagsCount}`);
  assert(typeof attemptInDb!.integrityScore === 'number', `integrityScore persisted in PostgreSQL: ${attemptInDb!.integrityScore}`);

  // Zero automated disqualification check
  assert(attemptInDb!.status === AttemptStatus.IN_PROGRESS, 'Attempt remains IN_PROGRESS: Zero automated disqualification');

  // =========================================================================
  // 5. CHRONOLOGICAL TIMELINE RETRIEVAL
  // =========================================================================
  console.log('\n--- 5. Chronological Timeline Retrieval ---');

  const timelineRes = await request(`/proctoring/attempt/${attemptId}/timeline`, {
    headers: recAHeader,
  });
  assert(timelineRes.status === 200, 'Recruiter retrieved attempt proctoring timeline');
  const timelineEvents = timelineRes.body.data;
  assert(Array.isArray(timelineEvents) && timelineEvents.length >= 14, 'Timeline contains all recorded incidents');

  // Verify chronological ordering
  let isSorted = true;
  for (let i = 1; i < timelineEvents.length; i++) {
    if (new Date(timelineEvents[i].timestamp).getTime() < new Date(timelineEvents[i - 1].timestamp).getTime()) {
      isSorted = false;
      break;
    }
  }
  assert(isSorted, 'Timeline events are strictly sorted in chronological ascending order');

  // Candidate A can view their own timeline
  const candTimelineRes = await request(`/proctoring/attempt/${attemptId}/timeline`, {
    headers: candAHeader,
  });
  assert(candTimelineRes.status === 200, 'Candidate A successfully retrieved own proctoring timeline');

  // =========================================================================
  // 6. PROCTORING SUMMARY & TRUST STATUS BREAKDOWN
  // =========================================================================
  console.log('\n--- 6. Proctoring Summary & Trust Status Breakdown ---');

  const summaryRes = await request(`/proctoring/attempt/${attemptId}/summary`, {
    headers: recAHeader,
  });
  assert(summaryRes.status === 200, 'Recruiter retrieved proctoring summary');
  const summary = summaryRes.body.data;

  assert(summary.totalIncidents >= 14, 'Summary records correct total incidents count');
  assert(summary.severityCounts.HIGH > 0, `HIGH severity count recorded: ${summary.severityCounts.HIGH}`);
  assert(summary.severityCounts.MEDIUM > 0, `MEDIUM severity count recorded: ${summary.severityCounts.MEDIUM}`);
  assert(summary.severityCounts.LOW > 0, `LOW severity count recorded: ${summary.severityCounts.LOW}`);
  assert(summary.trustStatus === 'FLAGGED_FOR_REVIEW', 'Multiple HIGH severity flags classified trustStatus as FLAGGED_FOR_REVIEW');
  assert(summary.needsReview === true, 'needsReview marked as true for recruiter action');
  assert(typeof summary.firstIncidentAt === 'string', 'firstIncidentAt timestamp recorded');
  assert(typeof summary.lastIncidentAt === 'string', 'lastIncidentAt timestamp recorded');

  // =========================================================================
  // 7. RECRUITER INCIDENT REVIEW & AUDIT LOGGING
  // =========================================================================
  console.log('\n--- 7. Recruiter Incident Review & Audit Logging ---');

  const incidentToReview = timelineEvents[0];
  const reviewRes = await request(`/proctoring/incidents/${incidentToReview.id}/review`, {
    method: 'POST',
    headers: recAHeader,
    body: JSON.stringify({
      reviewed: true,
      reviewNotes: 'Candidate experienced external notification pop-up. Review approved as benign.',
    }),
  });

  assert(reviewRes.status === 200, 'Recruiter incident review succeeded');
  assert(reviewRes.body.data.reviewed === true, 'Incident marked as reviewed');
  assert(reviewRes.body.data.reviewedById === recruiterA!.id, 'Incident records reviewer ID');
  assert(reviewRes.body.data.reviewNotes.includes('external notification pop-up'), 'Review notes persisted');

  // Verify AuditLog in PostgreSQL
  const auditLogs = await prisma.auditLog.findMany({
    where: {
      action: 'PROCTORING_INCIDENT_REVIEWED',
      resourceId: incidentToReview.id,
    },
  });
  assert(auditLogs.length > 0, 'AuditLog entry created for proctoring incident review');
  assert(auditLogs[0].organizationId === orgAId, 'AuditLog records correct organization ID');
  assert(auditLogs[0].userId === recruiterA!.id, 'AuditLog records correct recruiter user ID');

  // =========================================================================
  // 8. SECURITY, CANDIDATE OWNERSHIP & MULTI-TENANT ISOLATION
  // =========================================================================
  console.log('\n--- 8. Security, Candidate Ownership & Multi-Tenant Isolation ---');

  // 8.1 Candidate B cannot record proctoring incident for Candidate A's session
  const candBCrossIncident = await request(`/proctoring/session/${sessionId}/incident`, {
    method: 'POST',
    headers: candBHeader,
    body: JSON.stringify({
      eventType: IncidentType.TAB_SWITCH,
      durationMs: 2000,
    }),
  });
  assert(
    candBCrossIncident.status === 400 || candBCrossIncident.status === 403,
    'Candidate B rejected when recording incident for Candidate A session'
  );

  // 8.2 Candidate B cannot view Candidate A's proctoring timeline
  const candBCrossTimeline = await request(`/proctoring/attempt/${attemptId}/timeline`, {
    headers: candBHeader,
  });
  assert(
    candBCrossTimeline.status === 400 || candBCrossTimeline.status === 403,
    'Candidate B rejected when attempting to view Candidate A timeline'
  );

  // 8.3 Recruiter B (Org B) cannot view Candidate A's (Org A) proctoring timeline
  const recBCrossTimeline = await request(`/proctoring/attempt/${attemptId}/timeline`, {
    headers: recBHeader,
  });
  assert(
    recBCrossTimeline.status === 400 || recBCrossTimeline.status === 403,
    'Recruiter from Org B rejected when viewing Org A timeline (Tenant Isolation)'
  );

  // 8.4 Recruiter B (Org B) cannot view Candidate A's (Org A) proctoring summary
  const recBCrossSummary = await request(`/proctoring/attempt/${attemptId}/summary`, {
    headers: recBHeader,
  });
  assert(
    recBCrossSummary.status === 400 || recBCrossSummary.status === 403,
    'Recruiter from Org B rejected when viewing Org A summary (Tenant Isolation)'
  );

  // 8.5 Recruiter B (Org B) cannot review Candidate A's (Org A) proctoring incident
  const recBCrossReview = await request(`/proctoring/incidents/${incidentToReview.id}/review`, {
    method: 'POST',
    headers: recBHeader,
    body: JSON.stringify({ reviewed: true }),
  });
  assert(
    recBCrossReview.status === 400 || recBCrossReview.status === 403,
    'Recruiter from Org B rejected when reviewing Org A incident (Tenant Isolation)'
  );

  // 8.6 Candidate cannot review own proctoring incident (RBAC check)
  const candReviewAttempt = await request(`/proctoring/incidents/${incidentToReview.id}/review`, {
    method: 'POST',
    headers: candAHeader,
    body: JSON.stringify({ reviewed: true }),
  });
  assert(candReviewAttempt.status === 403, 'Candidate rejected with 403 when attempting incident review');

  console.log('\n======================================================================');
  console.log(`PHASE 6 PROCTORING TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('======================================================================\n');

  await server.close();

  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runPhase6ProctoringTests().catch((err) => {
  console.error('Phase 6 Proctoring Test Fatal Error:', err);
  process.exit(1);
});
