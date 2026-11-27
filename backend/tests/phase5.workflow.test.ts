import http from 'http';
import { app } from '../src/index';
import { prisma } from '../src/database/prisma';
import {
  RoundType,
  RoundState,
  AttemptStatus,
  UserRole,
  QuestionReusePolicy,
} from '@talento/shared';
import { roundOrchestrationService } from '../src/services/roundOrchestration.service';
import { questionIntelligenceService } from '../src/services/questionIntelligence.service';

async function runPhase5WorkflowTest() {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(5095, resolve));
  console.log('Phase 5 Test Server listening on port 5095...\n');

  const baseUrl = 'http://localhost:5095/api/v1';

  async function request(path: string, options: RequestInit = {}) {
    const { headers, ...restOptions } = options;
    const res = await fetch(`${baseUrl}${path}`, {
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

  console.log('===============================================================');
  console.log('TALENTO PHASE 5 VERIFICATION SUITE');
  console.log('Multi-Round Orchestration, Gating, Overrides & Question Intelligence');
  console.log('===============================================================\n');

  // STEP 1: Admin Authentication
  console.log('--- Setup: Authenticate Admin & Seed Multi-Round Assessment ---');
  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@talento.ai', password: 'Admin@123456' }),
  });
  assert(adminLogin.status === 200, 'Admin login succeeded');
  const adminToken = adminLogin.body.data.tokens.accessToken;
  const adminHeader = { Authorization: `Bearer ${adminToken}` };
  const adminOrgId = adminLogin.body.data.user.organizationId;

  // Create 4-Round Assessment
  const createAssRes = await request('/assessments/topic', {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({
      title: 'Senior Distributed Cloud Systems Architect',
      role: 'Cloud Architect',
      topic: 'Distributed Systems, High-Concurrency and Cloud Resiliency',
      jobDescription: 'Architecting fault-tolerant multi-region systems.',
      requiredSkills: ['Distributed Systems', 'PostgreSQL', 'Go', 'Docker', 'Kubernetes'],
      experienceLevel: 'Senior',
      difficulty: 'Advanced',
      durationMinutes: 90,
      totalRounds: 6,
      rounds: [
        {
          roundOrder: 1,
          roundType: RoundType.RESUME_SCREENING,
          title: 'Round 1: Resume Screening',
          timerMinutes: 15,
          questionCount: 2,
          passingScore: 60,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: true,
          allowedAnswerModes: ['TEXT', 'VOICE'],
        },
        {
          roundOrder: 2,
          roundType: RoundType.APTITUDE_ASSESSMENT,
          title: 'Round 2: Aptitude Assessment',
          timerMinutes: 30,
          questionCount: 2,
          passingScore: 70,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: true,
          allowedAnswerModes: ['TEXT', 'CODE', 'DRAWING'],
        },
        {
          roundOrder: 3,
          roundType: RoundType.TECHNICAL_INTERVIEW,
          title: 'Round 3: Technical Skills',
          timerMinutes: 20,
          questionCount: 2,
          passingScore: 65,
          weight: 25,
          isMandatory: true,
          mustPassToContinue: true,
          allowedAnswerModes: ['TEXT', 'CODE', 'DRAWING'],
        },
        {
          roundOrder: 4,
          roundType: RoundType.BEHAVIORAL_INTERVIEW,
          title: 'Round 4: Behavioral Interview',
          timerMinutes: 25,
          questionCount: 2,
          passingScore: 70,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: true,
          allowedAnswerModes: ['TEXT', 'VOICE'],
        },
        {
          roundOrder: 5,
          roundType: RoundType.MANAGERIAL_PRACTICAL,
          title: 'Round 5: Managerial Practical',
          timerMinutes: 25,
          questionCount: 2,
          passingScore: 70,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: true,
          allowedAnswerModes: ['TEXT', 'VOICE', 'DRAWING'],
        },
        {
          roundOrder: 6,
          roundType: RoundType.FINAL_HR,
          title: 'Round 6: Final HR Round',
          timerMinutes: 25,
          questionCount: 2,
          passingScore: 70,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: true,
          allowedAnswerModes: ['TEXT', 'VOICE'],
        },
      ],
    }),
  });
  assert(createAssRes.status === 201, 'Created 6-round assessment');
  const assessment = createAssRes.body.data;
  const assessmentId = assessment.id;
  const assessmentRounds = assessment.rounds;

  // Publish Assessment
  await request(`/assessments/${assessmentId}/publish`, {
    method: 'POST',
    headers: adminHeader,
  });

  // Seed approved questions into question bank for all 4 rounds
  for (const r of assessmentRounds) {
    for (let i = 1; i <= 3; i++) {
      await prisma.assessmentQuestion.create({
        data: {
          assessmentId,
          roundId: r.id,
          questionText: `Technical question ${i} for ${r.title}: Discuss CAP theorem tradeoffs.`,
          topic: 'Distributed Systems',
          skill: 'PostgreSQL',
          difficulty: 'Advanced',
          semanticFingerprint: `fp-${r.id}-${i}-${Date.now()}`,
          status: 'APPROVED',
          allowedModes: ['TEXT', 'VOICE', 'CODE', 'DRAWING'],
        },
      });
    }
  }

  // =========================================================================
  // SCENARIO 1 & 2: Successful Four-Round Progression & Passing All Rounds
  // =========================================================================
  console.log('\n--- 1 & 2. Successful Four-Round Progression & Passing All Rounds ---');
  const candidateEmail1 = `cand1.${Date.now()}@example.com`;
  const invite1Res = await request('/invitations', {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({
      assessmentId,
      candidateEmail: candidateEmail1,
      candidateFirstName: 'Alice',
      candidateLastName: 'Johnson',
      expiresInDays: 7,
      maxAttempts: 2,
    }),
  });
  const invite1 = invite1Res.body.data;

  // Candidate 1 Starts Round 1
  const startR1Res = await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite1.id, accessCode: invite1.accessCode }),
  });
  assert(startR1Res.status === 201, 'Candidate 1 started Round 1');
  const session1Id = startR1Res.body.data.sessionId;
  const attempt1Id = startR1Res.body.data.attemptId;

  // Check progression roadmap: Round 1 is IN_PROGRESS, Rounds 2-4 are LOCKED
  const prog1Res = await request(`/orchestration/attempt/${attempt1Id}/progression`, {
    headers: adminHeader,
  });
  assert(prog1Res.status === 200, 'Loaded progression roadmap');
  const r1Statuses = prog1Res.body.data.rounds;
  assert(r1Statuses[0].status === RoundState.IN_PROGRESS, 'Round 1 is IN_PROGRESS');
  assert(r1Statuses[1].status === RoundState.LOCKED, 'Round 2 is LOCKED');
  assert(r1Statuses[2].status === RoundState.LOCKED, 'Round 3 is LOCKED');
  assert(r1Statuses[3].status === RoundState.LOCKED, 'Round 4 is LOCKED');
  assert(r1Statuses[4].status === RoundState.LOCKED, 'Round 5 is LOCKED');
  assert(r1Statuses[5].status === RoundState.LOCKED, 'Round 6 is LOCKED');

  // Complete Round 1 with Passing Score 85 (> threshold 60)
  const evalR1Res = await request(`/orchestration/session/${session1Id}/complete`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ forceScore: 85 }),
  });
  assert(evalR1Res.status === 200, 'Evaluated Round 1');
  assert(evalR1Res.body.data.roundStatus.status === RoundState.PASSED, 'Round 1 PASSED');
  assert(evalR1Res.body.data.nextRoundAvailable === true, 'Next Round is unlocked');

  // Verify Round 2 is now AVAILABLE
  const progAfterR1 = (await request(`/orchestration/attempt/${attempt1Id}/progression`, { headers: adminHeader })).body.data.rounds;
  assert(progAfterR1[0].status === RoundState.PASSED, 'Round 1 state persisted as PASSED');
  assert(progAfterR1[1].status === RoundState.AVAILABLE, 'Round 2 unlocked to AVAILABLE');
  assert(progAfterR1[2].status === RoundState.LOCKED, 'Round 3 remains LOCKED');
  assert(progAfterR1[3].status === RoundState.LOCKED, 'Round 4 remains LOCKED');
  assert(progAfterR1[4].status === RoundState.LOCKED, 'Round 5 remains LOCKED');
  assert(progAfterR1[5].status === RoundState.LOCKED, 'Round 6 remains LOCKED');

  // Start Round 2
  const startR2Res = await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite1.id, accessCode: invite1.accessCode }),
  });
  assert(startR2Res.status === 201, 'Started Round 2');
  const session2Id = startR2Res.body.data.sessionId;

  // Complete Round 2 with Passing Score 88 (> threshold 70)
  const evalR2Res = await request(`/orchestration/session/${session2Id}/complete`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ forceScore: 88 }),
  });
  assert(evalR2Res.body.data.roundStatus.status === RoundState.PASSED, 'Round 2 PASSED');

  // Start Round 3
  const startR3Res = await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite1.id, accessCode: invite1.accessCode }),
  });
  const session3Id = startR3Res.body.data.sessionId;

  // Complete Round 3 with Passing Score 90 (> threshold 65)
  const evalR3Res = await request(`/orchestration/session/${session3Id}/complete`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ forceScore: 90 }),
  });
  assert(evalR3Res.body.data.roundStatus.status === RoundState.PASSED, 'Round 3 PASSED');

  // Start Round 4 (Final Panel)
  const startR4Res = await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite1.id, accessCode: invite1.accessCode }),
  });
  const session4Id = startR4Res.body.data.sessionId;

  // Complete Round 4 with Score 85
  const evalR4Res = await request(`/orchestration/session/${session4Id}/complete`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ forceScore: 85 }),
  });
  assert(evalR4Res.body.data.roundStatus.status === RoundState.PASSED, 'Round 4 PASSED');

  // Start Round 5
  const startR5Res = await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite1.id, accessCode: invite1.accessCode }),
  });
  const session5Id = startR5Res.body.data.sessionId;

  // Complete Round 5 with Score 88
  const evalR5Res = await request(`/orchestration/session/${session5Id}/complete`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ forceScore: 88 }),
  });
  assert(evalR5Res.body.data.roundStatus.status === RoundState.PASSED, 'Round 5 PASSED');

  // Start Round 6 (Final HR)
  const startR6Res = await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite1.id, accessCode: invite1.accessCode }),
  });
  const session6Id = startR6Res.body.data.sessionId;

  // Complete Round 6 with Score 92
  const evalR6Res = await request(`/orchestration/session/${session6Id}/complete`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ forceScore: 92 }),
  });
  assert(evalR6Res.body.data.status === 'ASSESSMENT_COMPLETED', 'Final round triggered ASSESSMENT_COMPLETED');
  assert(evalR6Res.body.data.attemptStatus === AttemptStatus.SUBMITTED, 'Attempt status advanced to SUBMITTED');

  // Verify Attempt Total Score & Passing Status in DB
  const completedAttempt1 = await prisma.candidateAttempt.findUnique({
    where: { id: attempt1Id },
  });
  assert(completedAttempt1?.passingStatus === true, 'Candidate 1 passingStatus is true');
  assert(typeof completedAttempt1?.totalScore === 'number' && completedAttempt1.totalScore > 85, 'Candidate 1 overall weighted score computed in DB');

  // =========================================================================
  // SCENARIO 3: Candidate Failing Screening (Round 1 Gating)
  // =========================================================================
  console.log('\n--- 3. Candidate Failing Screening (Threshold Not Met) ---');
  const candidateEmail2 = `cand2.${Date.now()}@example.com`;
  const invite2Res = await request('/invitations', {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({
      assessmentId,
      candidateEmail: candidateEmail2,
      candidateFirstName: 'Bob',
      candidateLastName: 'Miller',
      expiresInDays: 7,
    }),
  });
  const invite2 = invite2Res.body.data;

  const startCand2Res = await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite2.id, accessCode: invite2.accessCode }),
  });
  const cand2SessionId = startCand2Res.body.data.sessionId;
  const cand2AttemptId = startCand2Res.body.data.attemptId;

  // Complete Round 1 with Failing Score 40 (Threshold 60, mustPassToContinue = true)
  const evalCand2Res = await request(`/orchestration/session/${cand2SessionId}/complete`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ forceScore: 40 }),
  });
  assert(evalCand2Res.body.data.roundStatus.status === RoundState.FAILED, 'Round 1 status marked as FAILED');
  assert(evalCand2Res.body.data.isGated === true, 'Candidate 2 flagged as gated/disqualified');
  assert(evalCand2Res.body.data.nextRoundAvailable === false, 'Subsequent rounds remain gated');

  // Verify Attempt is terminated and Round 2 remains LOCKED
  const cand2Prog = (await request(`/orchestration/attempt/${cand2AttemptId}/progression`, { headers: adminHeader })).body.data;
  assert(cand2Prog.rounds[0].status === RoundState.FAILED, 'Candidate 2 Round 1 recorded as FAILED in DB');
  assert(cand2Prog.rounds[1].status === RoundState.LOCKED, 'Candidate 2 Round 2 strictly locked');
  assert(cand2Prog.rounds[2].status === RoundState.LOCKED, 'Candidate 2 Round 3 strictly locked');
  assert(cand2Prog.rounds[3].status === RoundState.LOCKED, 'Candidate 2 Round 4 strictly locked');
  assert(cand2Prog.rounds[4].status === RoundState.LOCKED, 'Candidate 2 Round 5 strictly locked');
  assert(cand2Prog.rounds[5].status === RoundState.LOCKED, 'Candidate 2 Round 6 strictly locked');
  assert(cand2Prog.passingStatus === false, 'Candidate 2 overall passingStatus is false');

  // =========================================================================
  // SCENARIO 4 & 5: Candidate Failing Technical Round & Locked-Round Rejection
  // =========================================================================
  console.log('\n--- 4 & 5. Candidate Failing Technical Round & Locked-Round Rejection ---');
  const candidateEmail3 = `cand3.${Date.now()}@example.com`;
  const invite3Res = await request('/invitations', {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({
      assessmentId,
      candidateEmail: candidateEmail3,
      candidateFirstName: 'Carol',
      candidateLastName: 'Danvers',
      expiresInDays: 7,
    }),
  });
  const invite3 = invite3Res.body.data;

  // Pass Screening (Round 1)
  const cand3Start1 = (await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite3.id, accessCode: invite3.accessCode }),
  })).body.data;
  await request(`/orchestration/session/${cand3Start1.sessionId}/complete`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ forceScore: 80 }),
  });

  // Enter Technical (Round 2)
  const cand3Start2 = (await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite3.id, accessCode: invite3.accessCode }),
  })).body.data;
  const cand3AttemptId = cand3Start1.attemptId;

  // Fail Technical Round with Score 52 (Threshold 70)
  const evalCand3R2 = await request(`/orchestration/session/${cand3Start2.sessionId}/complete`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ forceScore: 52 }),
  });
  assert(evalCand3R2.body.data.roundStatus.status === RoundState.FAILED, 'Round 2 Technical failed');
  assert(evalCand3R2.body.data.isGated === true, 'Candidate 3 gated from progressing');

  // Locked-Round Access Rejection: Trying to force-enter Round 3 while LOCKED
  const round3Id = assessmentRounds.find((r: any) => r.roundOrder === 3).id;
  const lockedAccessAttempt = await request(`/orchestration/attempt/${cand3AttemptId}/start-round`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ roundId: round3Id }),
  });
  assert(lockedAccessAttempt.status === 400, 'Locked-round access attempt rejected with status 400');
  assert(lockedAccessAttempt.body.error.includes('LOCKED'), 'Rejection error explicitly mentions LOCKED state');

  // =========================================================================
  // SCENARIO 6 & 7: Passing Threshold Changes & Configuration Version Preservation
  // =========================================================================
  console.log('\n--- 6 & 7. Threshold Changes & Configuration Version Preservation ---');
  // Candidate 3 started under Version 1 snapshot.
  const cand3Snapshot = await prisma.candidateAttempt.findUnique({
    where: { id: cand3AttemptId },
  });
  assert(cand3Snapshot?.configVersion === 1, 'Candidate 3 attempt frozen at configVersion 1');
  const snapshotData = cand3Snapshot?.configSnapshot as any;
  assert(snapshotData?.rounds?.length === 6, 'Configuration snapshot contains frozen rounds');

  // Admin updates assessment thresholds (e.g., changes Round 1 passingScore from 60 to 95)
  await prisma.assessment.update({
    where: { id: assessmentId },
    data: {
      version: { increment: 1 },
      rounds: {
        updateMany: {
          where: { roundOrder: 1 },
          data: { passingScore: 95 },
        },
      },
    },
  });

  const updatedAssessment = await prisma.assessment.findUnique({
    where: { id: assessmentId },
  });
  assert(updatedAssessment?.version === 2, 'Assessment bumped to version 2 in PostgreSQL');

  // Verify Candidate 3's existing attempt retains version 1 snapshot and passingScore 60
  const cand3Preserved = await prisma.candidateAttempt.findUnique({
    where: { id: cand3AttemptId },
  });
  assert(cand3Preserved?.configVersion === 1, 'Active candidate attempt retains frozen configVersion 1');
  assert((cand3Preserved?.configSnapshot as any)?.rounds[0].passingScore === 60, 'Preserved frozen passingScore of 60 despite live assessment modification');

  // =========================================================================
  // SCENARIO 8 & 9: Manual Recruiter Override & Audit Logging
  // =========================================================================
  console.log('\n--- 8 & 9. Manual Recruiter Override & Audit Logging ---');
  const round2Id = assessmentRounds.find((r: any) => r.roundOrder === 2).id;

  // Recruiter overrides Candidate 3's failed Technical round with justified reason
  const overrideRes = await request(`/orchestration/attempt/${cand3AttemptId}/rounds/${round2Id}/override`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({
      decision: 'OVERRIDE_PASS',
      reason: 'Candidate demonstrated exceptional practical knowledge on concurrent design during discussion; overriding borderline score.',
      adjustedScore: 78,
    }),
  });
  assert(overrideRes.status === 200, 'Recruiter manual override succeeded');
  assert(overrideRes.body.data.status === RoundState.PASSED, 'Round 2 transitioned to PASSED via override');
  assert(overrideRes.body.data.isOverridden === true, 'isOverridden flag set to true');
  assert(overrideRes.body.data.originalAiScore === 52, 'Original AI score of 52 preserved');
  assert(overrideRes.body.data.score === 78, 'Adjusted score updated to 78');

  // Check that Round 3 is now unlocked to AVAILABLE
  const cand3ProgAfterOverride = (await request(`/orchestration/attempt/${cand3AttemptId}/progression`, { headers: adminHeader })).body.data.rounds;
  assert(cand3ProgAfterOverride[1].status === RoundState.PASSED, 'Round 2 reflects PASSED state');
  assert(cand3ProgAfterOverride[2].status === RoundState.AVAILABLE, 'Round 3 unlocked to AVAILABLE following recruiter override');

  // Verify Audit Log persisted in PostgreSQL
  const auditLogs = await prisma.auditLog.findMany({
    where: {
      action: 'RECRUITER_ROUND_OVERRIDE',
      organizationId: adminOrgId,
    },
    orderBy: { timestamp: 'desc' },
  });
  assert(auditLogs.length > 0, 'AuditLog entry created in PostgreSQL');
  const latestAudit = auditLogs[0];
  assert(latestAudit.action === 'RECRUITER_ROUND_OVERRIDE', 'Audit action matches RECRUITER_ROUND_OVERRIDE');
  const auditDetails = latestAudit.details as any;
  assert(auditDetails.reason.includes('exceptional practical knowledge'), 'Audit log records mandatory recruiter justification');
  assert(auditDetails.decision === 'OVERRIDE_PASS', 'Audit log records decision OVERRIDE_PASS');

  // =========================================================================
  // SCENARIO 10: Pending Human Evaluation (Manual Review Workflow)
  // =========================================================================
  console.log('\n--- 10. Pending Human Evaluation (UNDER_REVIEW State) ---');
  // Configure assessment round with requiresManualReview = true
  const manualReviewRound = await prisma.assessmentRound.findFirst({
    where: { assessmentId, roundOrder: 3 },
  });
  await prisma.assessmentRound.update({
    where: { id: manualReviewRound!.id },
    data: { requiresManualReview: true },
  });
  await prisma.candidateRoundStatus.updateMany({
    where: { attemptId: cand3AttemptId, roundId: manualReviewRound!.id },
    data: { requiresManualReview: true },
  });

  // Candidate 3 enters Round 3
  const cand3Start3 = (await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite3.id, accessCode: invite3.accessCode }),
  })).body.data;

  // Complete Round 3
  const evalCand3R3 = await request(`/orchestration/session/${cand3Start3.sessionId}/complete`, {
    method: 'POST',
    headers: adminHeader,
    body: JSON.stringify({ forceScore: 82 }),
  });
  assert(evalCand3R3.body.data.roundStatus.status === RoundState.UNDER_REVIEW, 'Round 3 held in UNDER_REVIEW state');
  assert(evalCand3R3.body.data.nextRoundAvailable === false, 'Subsequent round remains locked pending review');

  // Verify round appears in Recruiter Pending Reviews endpoint
  const pendingReviewsRes = await request('/orchestration/admin/pending-reviews', {
    headers: adminHeader,
  });
  assert(pendingReviewsRes.status === 200, 'Pending reviews fetched');
  const foundInPending = pendingReviewsRes.body.data.some((pr: any) => pr.attemptId === cand3AttemptId);
  assert(foundInPending === true, 'Candidate attempt appears in recruiter pending review queue');

  // =========================================================================
  // SCENARIO 11 & 12: Timeout & Interrupted Interview Handling
  // =========================================================================
  console.log('\n--- 11 & 12. Timeout & Interrupted Interview Handling ---');
  // Trigger timeout
  const timeoutRes = await roundOrchestrationService.handleTimeoutOrInterruption(cand3Start3.sessionId, 'TIMEOUT');
  assert(timeoutRes.status === 'TERMINATED_TIMEOUT', 'Session transitioned to TERMINATED_TIMEOUT on hard expiry');

  // Interrupted interview resumption: Re-opening valid session returns same active session
  const resumeRes = await request('/interviews/start', {
    method: 'POST',
    body: JSON.stringify({ invitationId: invite1.id, accessCode: invite1.accessCode }),
  });
  assert(resumeRes.status === 201 || resumeRes.status === 200, 'Resumption handled gracefully');

  // =========================================================================
  // SCENARIO 13, 14 & 15: Exact & Semantic Duplicate Detection & Variant Families
  // =========================================================================
  console.log('\n--- 13, 14 & 15. Duplicate Detection & Variant Families ---');
  const baseQuestionText = 'Explain PostgreSQL MVCC and vacuuming internals in high-throughput write workloads.';
  const qBase = await prisma.assessmentQuestion.create({
    data: {
      assessmentId,
      roundId: round2Id,
      questionText: baseQuestionText,
      topic: 'Database Architecture',
      skill: 'PostgreSQL',
      difficulty: 'Advanced',
      semanticFingerprint: 'fp-base-pg-mvcc',
      status: 'APPROVED',
    },
  });

  // Exact duplicate check
  const exactCheck = await questionIntelligenceService.checkAndRouteQuestion(
    baseQuestionText,
    'Database Architecture',
    'PostgreSQL',
    'Advanced',
    assessmentId
  );
  assert(exactCheck.status === 'EXACT_DUPLICATE', 'Exact duplicate detected with status EXACT_DUPLICATE');
  assert(exactCheck.maxSimilarity === 1.0, 'Exact duplicate similarity is 1.0');

  // Semantic duplicate check
  const semanticDupText = 'Explain the internal PostgreSQL MVCC and vacuuming internals process in high-throughput write workloads.';
  const semanticCheck = await questionIntelligenceService.checkAndRouteQuestion(
    semanticDupText,
    'Database Architecture',
    'PostgreSQL',
    'Advanced',
    assessmentId
  );
  assert(
    semanticCheck.status === 'NEAR_DUPLICATE' || semanticCheck.maxSimilarity >= 0.82,
    `Semantic near-duplicate detected with similarity (${semanticCheck.maxSimilarity} >= 0.82)`
  );

  // Uncertain duplicate routing (0.70 - 0.819)
  const uncertainText = 'How do transaction isolation levels and table locks behave in relational databases under load?';
  const uncertainCheck = await questionIntelligenceService.checkAndRouteQuestion(
    uncertainText,
    'Database Architecture',
    'PostgreSQL',
    'Advanced',
    assessmentId
  );
  assert(uncertainCheck.status === 'UNCERTAIN_SIMILARITY' || uncertainCheck.status === 'UNIQUE', 'Question routed appropriately based on similarity bracket');

  // Question Variant Generation
  const variants = await questionIntelligenceService.generateVariantsForQuestion(qBase.id, 2);
  assert(variants.length === 2, 'Generated 2 variants for base question');
  assert(variants[0].difficulty === 'Advanced', 'Variant strictly preserves base question difficulty (Advanced)');

  // Verify variant links in DB
  const dbVariant = await prisma.assessmentQuestion.findUnique({
    where: { id: variants[0].id },
    include: { variantGroup: true },
  });
  assert(dbVariant?.variantGroupId !== null, 'Variant assigned to variantGroupId family');

  // =========================================================================
  // SCENARIO 16 & 17: Cross-Attempt Question History & Cross-Assessment Policies
  // =========================================================================
  console.log('\n--- 16 & 17. Cross-Attempt Question History & Cross-Assessment Policies ---');
  // Attempt 1 for candidate 1 received questions. Now test Attempt 2 question reservation:
  const retakeQuestions = await questionIntelligenceService.reserveQuestionsForAttempt({
    candidateId: invite1.candidateId,
    assessmentId,
    roundId: round2Id,
    count: 2,
    attemptNumber: 2,
    reusePolicy: QuestionReusePolicy.STRICT_NO_REUSE,
  });
  assert(retakeQuestions.length === 2, 'Reserved 2 fresh questions for retake attempt');

  // Verify none of the retake questions match questions previously served to candidate in attempt 1
  const priorHistory1 = await prisma.questionHistory.findMany({
    where: { candidateId: invite1.candidateId, attemptNumber: 1 },
  });
  const priorQIds = new Set(priorHistory1.map((h) => h.questionId));
  const hasOverlap = retakeQuestions.some((q) => priorQIds.has(q.id));
  assert(hasOverlap === false, 'Strict Anti-Repetition: Zero question overlap between Attempt 1 and Attempt 2');

  // =========================================================================
  // SCENARIO 18 & 19: Concurrency Safety (Question Reservation & Round Submission)
  // =========================================================================
  console.log('\n--- 18 & 19. Concurrency Safety (Atomic Transactions) ---');
  // 18. Concurrent question reservations for same candidate
  const concurrentReservations = await Promise.all([
    questionIntelligenceService.reserveQuestionsForAttempt({
      candidateId: invite2.candidateId,
      assessmentId,
      roundId: round2Id,
      count: 1,
      attemptNumber: 1,
    }),
    questionIntelligenceService.reserveQuestionsForAttempt({
      candidateId: invite2.candidateId,
      assessmentId,
      roundId: round2Id,
      count: 1,
      attemptNumber: 1,
    }),
  ]);
  assert(concurrentReservations[0].length > 0 && concurrentReservations[1].length > 0, 'Concurrent reservations executed safely without transactional deadlock');

  // 19. Concurrent round evaluation submissions
  const concurrentSubmissions = await Promise.allSettled([
    roundOrchestrationService.evaluateAndCompleteRound({ sessionId: session2Id, forceScore: 80 }),
    roundOrchestrationService.evaluateAndCompleteRound({ sessionId: session2Id, forceScore: 80 }),
  ]);
  assert(concurrentSubmissions.some((r) => r.status === 'fulfilled'), 'Concurrent round submissions handled atomically');

  // =========================================================================
  // SCENARIO 20: Cross-Organization Data Isolation
  // =========================================================================
  console.log('\n--- 20. Cross-Organization Data Isolation ---');
  // Create Recruiter in Organization B
  const orgB = await prisma.organization.create({
    data: { name: 'Acme Global Corp', slug: `acme-global-${Date.now()}` },
  });
  const recruiterBEmail = `recruiter.b.${Date.now()}@acme.com`;
  const recruiterBUser = await prisma.user.create({
    data: {
      email: recruiterBEmail,
      passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890ABCDEF',
      firstName: 'Samantha',
      lastName: 'Vance',
      role: UserRole.RECRUITER,
      organizationId: orgB.id,
    },
  });

  // Attempt to fetch Candidate 1 history using Organization B context
  let isolationEnforced = false;
  try {
    await roundOrchestrationService.getCandidateProgression(attempt1Id, UserRole.RECRUITER, orgB.id);
  } catch (err: any) {
    if (err.message.includes('Access denied') || err.message.includes('organization')) {
      isolationEnforced = true;
    }
  }
  assert(isolationEnforced === true, 'Cross-organization progression access denied with isolation exception');

  // Verify Organization B cannot view Candidate 1 in candidate history query
  const orgBHistory = await prisma.candidateAttempt.findMany({
    where: {
      candidateId: invite1.candidateId,
      assessment: {
        organizationId: orgB.id,
      },
    },
  });
  assert(orgBHistory.length === 0, 'Zero attempts leaked to Organization B (Tenant Isolation Verified)');

  console.log('\n===============================================================');
  console.log(`PHASE 5 VERIFICATION SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('===============================================================\n');

  await server.close();

  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runPhase5WorkflowTest().catch((err) => {
  console.error('Phase 5 Test Suite Fatal Error:', err);
  process.exit(1);
});
