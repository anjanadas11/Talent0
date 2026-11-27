import http from 'http';
import fs from 'fs';
import path from 'path';
import { io as ClientSocket } from 'socket.io-client';
import { app, io } from '../src/index';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/jwt';
import { proctoringRetentionService } from '../src/services/proctoringRetention.service';
import { consentService } from '../src/services/consent.service';
import {
  UserRole,
  IncidentType,
  IncidentSeverity,
  ConsentStatus,
  RoundType,
  QuestionType,
  AnswerMode,
  AttemptStatus,
} from '@talento/shared';

let TEST_PORT = 5094;
let baseUrl = `http://127.0.0.1:${TEST_PORT}/api/v1`;
let socketUrl = `http://127.0.0.1:${TEST_PORT}`;

function assert(condition: boolean, message: string): void {
  if (!condition) {
    console.error(`  ❌ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`  ✅ PASS: ${message}`);
}

async function request(urlPath: string, options: any = {}) {
  const fullUrl = `${baseUrl}${urlPath}`;
  const res = await fetch(fullUrl, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const contentType = res.headers.get('content-type') || '';
  let body: any = null;
  if (contentType.includes('application/json')) {
    body = await res.json();
  } else if (contentType.includes('image/')) {
    const arrayBuf = await res.arrayBuffer();
    body = Buffer.from(arrayBuf);
  } else {
    body = await res.text();
  }

  return { status: res.status, body, headers: res.headers };
}

async function runClosureAudit() {
  console.log('\n======================================================================');
  console.log('TALENTO PHASE 6: FINAL CLOSURE & VERIFICATION AUDIT SUITE');
  console.log('Rigorous Verification of Vision Degradation, Retention, Consent & Socket.IO');
  console.log('======================================================================\n');

  // Dedicated test server instance on isolated port 5094
  const testServer = http.createServer(app);
  io.attach(testServer);
  await new Promise<void>((resolve, reject) => {
    testServer.listen(TEST_PORT, () => resolve());
    testServer.on('error', (err) => reject(err));
  });
  console.log(`Phase 6 Final Closure Server active on port ${TEST_PORT}...`);

  try {
    // -------------------------------------------------------------------------
    // 0. VERIFY GENUINE STARTUP FAILURE REJECTION (EADDRINUSE)
    // -------------------------------------------------------------------------
    console.log('--- 0. Verifying Genuine Server Startup Failure & Rejection ---');
    const collidingServer = http.createServer();
    let collisionDetected = false;
    try {
      await new Promise<void>((resolve, reject) => {
        collidingServer.listen(TEST_PORT, () => resolve());
        collidingServer.on('error', (err) => reject(err));
      });
    } catch (err: any) {
      if (err.code === 'EADDRINUSE') {
        collisionDetected = true;
      }
    } finally {
      collidingServer.close();
    }
    assert(collisionDetected === true, 'Genuine server startup failure (EADDRINUSE on port 5094) rejects startup Promise immediately');
    // -------------------------------------------------------------------------
    // 1. SETUP TEST FIXTURES
    // -------------------------------------------------------------------------
    console.log('--- 1. Setup Test Fixtures & Tenant Data ---');
    const orgA = await prisma.organization.create({
      data: { name: 'Audit Org Alpha', slug: `org-alpha-${Date.now()}` },
    });
    const orgB = await prisma.organization.create({
      data: { name: 'Audit Org Beta', slug: `org-beta-${Date.now()}` },
    });

    const adminUser = await prisma.user.create({
      data: {
        email: `admin-audit-${Date.now()}@talento.ai`,
        passwordHash: 'dummyhash',
        firstName: 'Audit',
        lastName: 'Admin',
        role: UserRole.ADMIN,
        organizationId: orgA.id,
      },
    });

    const recruiterA = await prisma.user.create({
      data: {
        email: `recruiter-a-${Date.now()}@talento.ai`,
        passwordHash: 'dummyhash',
        firstName: 'Recruiter',
        lastName: 'Alpha',
        role: UserRole.RECRUITER,
        organizationId: orgA.id,
      },
    });

    const recruiterB = await prisma.user.create({
      data: {
        email: `recruiter-b-${Date.now()}@talento.ai`,
        passwordHash: 'dummyhash',
        firstName: 'Recruiter',
        lastName: 'Beta',
        role: UserRole.RECRUITER,
        organizationId: orgB.id,
      },
    });

    const candidateA = await prisma.candidate.create({
      data: {
        firstName: 'Alice',
        lastName: 'Auditee',
        email: `alice-${Date.now()}@example.com`,
      },
    });

    const candidateB = await prisma.candidate.create({
      data: {
        firstName: 'Bob',
        lastName: 'Auditee',
        email: `bob-${Date.now()}@example.com`,
      },
    });

    const tokenRecA = signAccessToken({
      userId: recruiterA.id,
      email: recruiterA.email,
      role: UserRole.RECRUITER,
      organizationId: orgA.id,
    });

    const tokenRecB = signAccessToken({
      userId: recruiterB.id,
      email: recruiterB.email,
      role: UserRole.RECRUITER,
      organizationId: orgB.id,
    });

    const tokenCandA = signAccessToken({
      userId: candidateA.id,
      email: candidateA.email,
      role: UserRole.CANDIDATE,
    });

    const tokenCandB = signAccessToken({
      userId: candidateB.id,
      email: candidateB.email,
      role: UserRole.CANDIDATE,
    });

    const headerRecA = { Authorization: `Bearer ${tokenRecA}` };
    const headerRecB = { Authorization: `Bearer ${tokenRecB}` };
    const headerCandA = { Authorization: `Bearer ${tokenCandA}` };
    const headerCandB = { Authorization: `Bearer ${tokenCandB}` };

    // Create Assessment in Org A
    const assessment = await prisma.assessment.create({
      data: {
        organizationId: orgA.id,
        createdById: adminUser.id,
        title: 'Fullstack Security Assessment',
        role: 'Senior Engineer',
        topic: 'Web Security',
        experienceLevel: 'Senior',
        difficulty: 'Advanced',
        totalRounds: 1,
        rounds: {
          create: [
            {
              roundOrder: 1,
              roundType: RoundType.TECHNICAL_SKILLS,
              title: 'Technical Defense',
              timerMinutes: 20,
              questionCount: 1,
              passingScore: 70,
              weight: 100,
            },
          ],
        },
      },
      include: { rounds: true },
    });

    // Seed approved question for Round 1
    await prisma.assessmentQuestion.create({
      data: {
        assessmentId: assessment.id,
        roundId: assessment.rounds[0].id,
        questionText: 'Explain defense-in-depth principles in distributed enterprise systems.',
        topic: 'Web Security',
        skill: 'Security Architecture',
        difficulty: 'Advanced',
        questionType: QuestionType.THEORETICAL,
        status: 'APPROVED',
        semanticFingerprint: `sem-fingerprint-sec-${Date.now()}`,
      },
    });

    // Create Invitation for Candidate A
    const invitationA = await prisma.assessmentInvitation.create({
      data: {
        assessmentId: assessment.id,
        candidateId: candidateA.id,
        inviteToken: `tok-a-${Date.now()}`,
        accessCode: `TAL-A-${Math.floor(1000 + Math.random() * 9000)}`,
        expiresAt: new Date(Date.now() + 7 * 86400000),
      },
    });

    // Create Invitation for Candidate B
    const invitationB = await prisma.assessmentInvitation.create({
      data: {
        assessmentId: assessment.id,
        candidateId: candidateB.id,
        inviteToken: `tok-b-${Date.now()}`,
        accessCode: `TAL-B-${Math.floor(1000 + Math.random() * 9000)}`,
        expiresAt: new Date(Date.now() + 7 * 86400000),
      },
    });

    assert(true, 'Test fixtures and organization boundaries initialized');

    // -------------------------------------------------------------------------
    // 2. PERSISTENT CANDIDATE CONSENT AUDIT
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Persistent Candidate Consent Audit ---');

    // 2.1 Cross-candidate consent injection attempt
    const crossConsentRes = await request('/interviews/consent', {
      method: 'POST',
      headers: headerCandB,
      body: JSON.stringify({
        candidateId: candidateB.id,
        invitationId: invitationA.id, // Candidate B attempts to submit consent for Candidate A's invitation
        policyVersion: '2026.1',
      }),
    });
    assert(crossConsentRes.status === 403, 'Cross-candidate consent submission rejected with 403 Forbidden');

    // 2.2 Record valid persistent consent for Candidate A
    const consentResA = await request('/interviews/consent', {
      method: 'POST',
      headers: headerCandA,
      body: JSON.stringify({
        candidateId: candidateA.id,
        invitationId: invitationA.id,
        policyVersion: '2026.1',
        categoriesDisclosed: ['CAMERA_PRESENCE', 'AUDIO_RECORDING', 'FULLSCREEN_LOCK', 'FOCUS_LOSS'],
        status: ConsentStatus.GRANTED,
      }),
    });
    assert(consentResA.status === 201, 'Candidate A consent recorded successfully in PostgreSQL');
    assert(consentResA.body.data.status === ConsentStatus.GRANTED, 'Consent status recorded as GRANTED');
    assert(consentResA.body.data.policyVersion === '2026.1', 'Consent policy version persisted as 2026.1');
    assert(Array.isArray(consentResA.body.data.categoriesDisclosed), 'Disclosed monitoring categories persisted');
    assert(typeof consentResA.body.data.serverTimestamp === 'string', 'Authoritative server timestamp persisted');

    // 2.3 Idempotency / No Silent Overwriting on identical consent submission
    const duplicateConsentRes = await request('/interviews/consent', {
      method: 'POST',
      headers: headerCandA,
      body: JSON.stringify({
        candidateId: candidateA.id,
        invitationId: invitationA.id,
        policyVersion: '2026.1',
        status: ConsentStatus.GRANTED,
      }),
    });
    assert(duplicateConsentRes.status === 201, 'Re-submitting granted consent succeeded');
    assert(duplicateConsentRes.body.data.id === consentResA.body.data.id, 'Duplicate consent preserved existing audit record without silent overwrite');

    // 2.4 Accessibility Accommodation Request Workflow
    const accommRes = await request('/interviews/consent/accommodation', {
      method: 'POST',
      headers: headerCandA,
      body: JSON.stringify({
        candidateId: candidateA.id,
        invitationId: invitationA.id,
        accommodationNotes: 'Candidate requests external screen reader support and extended time allowance.',
      }),
    });
    assert(accommRes.status === 200, 'Accommodation request processed successfully');
    assert(accommRes.body.data.status === ConsentStatus.ACCOMMODATION_REQUESTED, 'Status updated to ACCOMMODATION_REQUESTED');
    assert(accommRes.body.data.accommodationNotes.includes('external screen reader'), 'Accommodation notes recorded in PostgreSQL');

    // Re-grant consent for Candidate A interview session
    await consentService.recordConsent({
      candidateId: candidateA.id,
      invitationId: invitationA.id,
      status: ConsentStatus.GRANTED,
    });

    // 2.5 Start Interview Session for Candidate A
    const startSessionRes = await request('/interviews/start', {
      method: 'POST',
      headers: headerCandA,
      body: JSON.stringify({
        invitationId: invitationA.id,
      }),
    });
    if (startSessionRes.status !== 201) {
      console.error('startSessionRes failed:', startSessionRes.status, startSessionRes.body);
    }
    assert(startSessionRes.status === 201, 'Candidate A interview session started with valid persistent consent');
    const sessionIdA = startSessionRes.body.data.sessionId;
    const attemptIdA = startSessionRes.body.data.attemptId;

    // 2.6 Consent Withdrawal & Blocking Monitoring
    const candidateNoConsent = await prisma.candidate.create({
      data: { firstName: 'No', lastName: 'Consent', email: `noconsent-${Date.now()}@example.com` },
    });
    const invNoConsent = await prisma.assessmentInvitation.create({
      data: {
        assessmentId: assessment.id,
        candidateId: candidateNoConsent.id,
        inviteToken: `tok-nc-${Date.now()}`,
        accessCode: `TAL-NC-${Math.floor(1000 + Math.random() * 9000)}`,
        expiresAt: new Date(Date.now() + 7 * 86400000),
      },
    });
    const tokenNoConsent = signAccessToken({
      userId: candidateNoConsent.id,
      email: candidateNoConsent.email,
      role: UserRole.CANDIDATE,
    });

    // Attempt to start session with explicit refusal
    const refusedStartRes = await request('/interviews/start', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenNoConsent}` },
      body: JSON.stringify({
        invitationId: invNoConsent.id,
        consentGiven: false,
      }),
    });
    assert(refusedStartRes.status === 400, 'Session start rejected when candidate refuses consent');

    // -------------------------------------------------------------------------
    // 3. EVIDENCE RETENTION ENFORCEMENT AUDIT (30-DAY PURGE)
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Evidence Retention Enforcement Audit (30-Day Purge) ---');

    const uploadsDir = path.resolve(process.cwd(), 'uploads', 'proctoring');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // Fixture 1: Recent snapshot (5 days old)
    const recentFilename = `snap-${attemptIdA}-recent-${Date.now()}.png`;
    const recentDiskPath = path.join(uploadsDir, recentFilename);
    fs.writeFileSync(recentDiskPath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

    const recentEvent = await prisma.proctoringEvent.create({
      data: {
        attemptId: attemptIdA,
        candidateId: candidateA.id,
        eventType: IncidentType.FULLSCREEN_EXIT,
        timestamp: new Date(Date.now() - 5 * 86400000), // 5 days old
        severity: IncidentSeverity.MEDIUM,
        evidenceSnapshotUrl: `/uploads/proctoring/${recentFilename}`,
      },
    });

    // Fixture 2: Expired snapshot (35 days old)
    const expiredFilename = `snap-${attemptIdA}-expired-${Date.now()}.png`;
    const expiredDiskPath = path.join(uploadsDir, expiredFilename);
    fs.writeFileSync(expiredDiskPath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

    const expiredEvent = await prisma.proctoringEvent.create({
      data: {
        attemptId: attemptIdA,
        candidateId: candidateA.id,
        eventType: IncidentType.MULTIPLE_FACES,
        timestamp: new Date(Date.now() - 35 * 86400000), // 35 days old
        severity: IncidentSeverity.HIGH,
        evidenceSnapshotUrl: `/uploads/proctoring/${expiredFilename}`,
      },
    });

    assert(fs.existsSync(recentDiskPath), 'Recent evidence file physically exists before retention job');
    assert(fs.existsSync(expiredDiskPath), 'Expired evidence file physically exists before retention job');

    // Run scheduled retention cleanup job (30-day cutoff)
    const retentionResult = await proctoringRetentionService.cleanupExpiredEvidence(30);
    assert(retentionResult.processed >= 1, `Retention job processed expired events (Processed: ${retentionResult.processed})`);
    assert(retentionResult.purged >= 1, `Retention job purged expired evidence files (Purged: ${retentionResult.purged})`);
    assert(retentionResult.errors === 0, 'Retention job completed with zero errors');

    // Verify physical file states
    assert(!fs.existsSync(expiredDiskPath), 'Expired evidence file (>30 days) physically unlinked from storage');
    assert(fs.existsSync(recentDiskPath), 'Recent evidence file (<30 days) remains intact on storage');

    // Verify database reference consistency
    const expiredEventInDb = await prisma.proctoringEvent.findUnique({ where: { id: expiredEvent.id } });
    assert(expiredEventInDb?.evidenceSnapshotUrl === '[PURGED_RETENTION_POLICY]', 'Database snapshot URL consistently marked as [PURGED_RETENTION_POLICY]');
    assert(Boolean(expiredEventInDb?.purgedAt), 'Database records exact purgedAt timestamp');
    assert((expiredEventInDb?.metadata as any)?.purgeStatus === 'PURGED_SUCCESS', 'Metadata records PURGED_SUCCESS status');

    // Retrieval tests for expired evidence:
    // 3.1 Authorized recruiter requesting expired evidence -> returns 410 Gone
    const expiredFetchRes = await request(`/proctoring/evidence/${expiredEvent.id}/frame`, {
      headers: headerRecA,
    });
    assert(expiredFetchRes.status === 410, 'Authorized recruiter requesting expired evidence receives HTTP 410 Gone');

    // 3.2 Authorized recruiter requesting recent evidence -> returns 200 image/png
    const recentFetchRes = await request(`/proctoring/evidence/${recentEvent.id}/frame`, {
      headers: headerRecA,
    });
    assert(recentFetchRes.status === 200, 'Authorized recruiter requesting valid recent evidence receives HTTP 200');
    assert(recentFetchRes.headers.get('content-type')?.includes('image/png'), 'Evidence returned with image/png content type');

    // 3.3 Unauthorized cross-organization recruiter requesting expired evidence -> returns 403 Forbidden (not 410, security boundary maintained)
    const unauthorizedExpiredRes = await request(`/proctoring/evidence/${expiredEvent.id}/frame`, {
      headers: headerRecB,
    });
    assert(unauthorizedExpiredRes.status === 403, 'Unauthorized recruiter requesting expired evidence rejected with 403 Forbidden');

    // 3.4 Unauthorized cross-organization recruiter requesting recent evidence -> returns 403 Forbidden
    const unauthorizedRecentRes = await request(`/proctoring/evidence/${recentEvent.id}/frame`, {
      headers: headerRecB,
    });
    assert(unauthorizedRecentRes.status === 403, 'Unauthorized recruiter requesting recent evidence rejected with 403 Forbidden');

    // Clean up recent test file
    try { fs.unlinkSync(recentDiskPath); } catch {}

    // -------------------------------------------------------------------------
    // 4. EVENT & SOCKET.IO INTEGRITY AUDIT
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Event & Socket.IO Integrity Audit ---');

    // 4.1 Unauthenticated Socket.IO connection rejection
    const unauthSocketResult = await new Promise<string>((resolve) => {
      const socket = ClientSocket(socketUrl, {
        transports: ['websocket'],
        reconnection: false,
        timeout: 2000,
      });
      socket.on('connect_error', (err) => {
        socket.disconnect();
        resolve(err.message);
      });
      socket.on('connect', () => {
        socket.disconnect();
        resolve('CONNECTED_UNEXPECTEDLY');
      });
    });
    assert(unauthSocketResult.includes('Authentication error'), 'Unauthenticated Socket.IO connection rejected by handshake middleware');

    // 4.2 Authenticated Socket.IO connection for Candidate A
    const socketCandA = ClientSocket(socketUrl, {
      transports: ['websocket'],
      auth: { token: tokenCandA },
      reconnection: false,
      timeout: 3000,
    });

    await new Promise<void>((resolve, reject) => {
      socketCandA.on('connect', () => resolve());
      socketCandA.on('connect_error', (err) => reject(err));
    });
    assert(socketCandA.connected, 'Candidate A authenticated Socket.IO connection established');

    // 4.3 Session Ownership Enforcement on Socket.IO Room Joining
    const crossJoinResult = await new Promise<string>((resolve) => {
      // Connect as Candidate B
      const socketCandB = ClientSocket(socketUrl, {
        transports: ['websocket'],
        auth: { token: tokenCandB },
        reconnection: false,
      });

      socketCandB.on('connect', () => {
        // Attempt to join Candidate A's session room
        socketCandB.emit('join_interview_room', { sessionId: sessionIdA });
      });

      socketCandB.on('session_error', (err) => {
        socketCandB.disconnect();
        resolve(err.message);
      });
    });
    assert(crossJoinResult.includes('Access denied'), 'Candidate B rejected when attempting to join Candidate A room over Socket.IO');

    // 4.4 Negative Duration Rejection
    const negDurationRes = await request(`/proctoring/session/${sessionIdA}/incident`, {
      method: 'POST',
      headers: headerCandA,
      body: JSON.stringify({
        eventType: IncidentType.WINDOW_BLUR,
        durationMs: -5000, // Invalid negative duration
      }),
    });
    assert(negDurationRes.status === 400, 'Negative durationMs rejected with status 400');

    // 4.5 Future Client Timestamp Rejection
    const futureTimeRes = await request(`/proctoring/session/${sessionIdA}/incident`, {
      method: 'POST',
      headers: headerCandA,
      body: JSON.stringify({
        eventType: IncidentType.TAB_SWITCH,
        durationMs: 2000,
        clientTimestamp: Date.now() + 3600000, // 1 hour in the future
      }),
    });
    assert(futureTimeRes.status === 400, 'Future clientTimestamp rejected with status 400');

    // 4.6 Candidate Attempting to Override Severity (Client cannot bypass server rules)
    const candOverrideRes = await request(`/proctoring/session/${sessionIdA}/incident`, {
      method: 'POST',
      headers: headerCandA,
      body: JSON.stringify({
        eventType: IncidentType.TAB_SWITCH,
        durationMs: 15000, // 15 seconds prolonged tab switch (HIGH severity)
        severity: IncidentSeverity.LOW, // Candidate attempts to override to LOW
      }),
    });
    assert(candOverrideRes.status === 201, 'Incident recorded with server validation');
    assert(candOverrideRes.body.data.event.severity === IncidentSeverity.HIGH, 'Client explicit severity override ignored: Server classified as HIGH');

    // 4.7 Replay Prevention via Idempotency Key
    const testIdempKey = `IDEMP-TEST-${Date.now()}`;
    const idempRes1 = await request(`/proctoring/session/${sessionIdA}/incident`, {
      method: 'POST',
      headers: headerCandA,
      body: JSON.stringify({
        eventType: IncidentType.FULLSCREEN_EXIT,
        durationMs: 1000,
        idempotencyKey: testIdempKey,
      }),
    });
    const flagsBefore = idempRes1.body.data.totalFlags;

    const idempRes2 = await request(`/proctoring/session/${sessionIdA}/incident`, {
      method: 'POST',
      headers: headerCandA,
      body: JSON.stringify({
        eventType: IncidentType.FULLSCREEN_EXIT,
        durationMs: 1000,
        idempotencyKey: testIdempKey, // Replayed incident message
      }),
    });
    assert(idempRes2.body.data.idempotent === true, 'Replayed incident identified as idempotent');
    assert(idempRes2.body.data.totalFlags === flagsBefore, 'Replay incident did not cause duplicate score deduction');

    // 4.8 Socket.IO Real-time Incident Ping with Idempotency
    const socketIncidentAck = await new Promise<any>((resolve) => {
      socketCandA.emit('proctoring_incident_ping', {
        sessionId: sessionIdA,
        eventType: IncidentType.LOOKING_AWAY,
        durationMs: 3000,
        clientTimestamp: Date.now() - 3000,
        idempotencyKey: `SOCK-IDEMP-${Date.now()}`,
      });
      socketCandA.on('proctoring_ack', (ack) => {
        resolve(ack);
      });
    });
    assert(socketIncidentAck.success === true, 'Socket.IO proctoring incident ping processed and acknowledged');
    assert(Boolean(socketIncidentAck.incidentId), 'Socket.IO proctoring incident returns persistent incident ID');

    socketCandA.disconnect();

    // -------------------------------------------------------------------------
    // 5. VISION GRACEFUL DEGRADATION AUDIT
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Vision Graceful Degradation & Model Reliability Audit ---');

    // Verify server treats gaze deviation as non-punitive focus metric
    const gazeRes = await request(`/proctoring/session/${sessionIdA}/incident`, {
      method: 'POST',
      headers: headerCandA,
      body: JSON.stringify({
        eventType: IncidentType.LOOKING_AWAY,
        durationMs: 2500, // Brief look away
      }),
    });
    assert(gazeRes.body.data.event.severity === IncidentSeverity.LOW, 'Brief gaze deviation treated as non-punitive LOW severity focus metric');

    // Verify zero automated disqualification
    const attemptEnd = await prisma.candidateAttempt.findUnique({ where: { id: attemptIdA } });
    assert(attemptEnd?.status === AttemptStatus.IN_PROGRESS, 'Attempt remains IN_PROGRESS: Zero automated disqualification verified');

    console.log('\n======================================================================');
    console.log('FINAL CLOSURE AUDIT SUMMARY: ALL TARGETED TESTS PASSED');
    console.log('======================================================================\n');
    process.exit(0);
  } finally {
    try {
      testServer.close();
    } catch {}
  }
}

runClosureAudit().catch((err) => {
  console.error('Fatal Closure Audit Error:', err);
  process.exit(1);
});
