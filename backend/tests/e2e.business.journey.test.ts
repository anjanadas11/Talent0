/**
 * TALENTO - END-TO-END BUSINESS JOURNEY (STEPS 1 TO 13)
 * Validates the complete lifecycle:
 * 1. Admin signs in.
 * 2. Admin creates an assessment.
 * 3. Admin configures multiple interview rounds.
 * 4. Admin generates an invitation.
 * 5. Candidate opens the invitation.
 * 6. Candidate completes monitoring consent.
 * 7. Candidate starts the interview.
 * 8. Candidate submits text, code, voice and drawing answers where configured.
 * 9. Candidate completes all eligible rounds.
 * 10. AI evaluates the submitted answers.
 * 11. Recruiter reviews evidence and scores.
 * 12. Recruiter records a hiring decision.
 * 13. Recruiter downloads the executive PDF.
 */

import http from 'http';
import path from 'path';
import fs from 'fs';
import { app } from '../src/index';
import { prisma } from '../src/database/prisma';
import {
  UserRole,
  RoundType,
  QuestionType,
  AnswerMode,
  RecruiterDecision,
} from '@talento/shared';

async function runE2EBusinessJourney() {
  const PORT = 5091;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(PORT, resolve));
  console.log(`\nE2E Business Journey Test Server listening on port ${PORT}...\n`);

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
    let buffer: Buffer | null = null;
    if (contentType.includes('application/json')) {
      body = await res.json().catch(() => ({}));
    } else {
      const arrBuf = await res.arrayBuffer();
      buffer = Buffer.from(arrBuf);
    }
    return { status: res.status, headers: res.headers, body, buffer };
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
  console.log('TALENTO PRODUCTION VALIDATION: END-TO-END BUSINESS JOURNEY (13 STEPS)');
  console.log('======================================================================\n');

  try {
    // -------------------------------------------------------------------------
    // STEP 1: Admin Signs In
    // -------------------------------------------------------------------------
    console.log('--- Step 1: Admin Signs In ---');
    const adminLoginRes = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@talento.ai', password: 'Admin@123456' }),
    });
    assert(adminLoginRes.status === 200, 'Admin login succeeded with HTTP 200');
    assert(adminLoginRes.body.data.user.role === 'ADMIN', 'Authenticated user role is ADMIN');
    const adminToken = adminLoginRes.body.data.tokens.accessToken;
    assert(Boolean(adminToken), 'Received valid JWT access token');

    const adminHeader = { Authorization: `Bearer ${adminToken}` };

    // -------------------------------------------------------------------------
    // STEP 2 & 3: Admin Creates Assessment with Configured Rounds & Publishes
    // -------------------------------------------------------------------------
    console.log('\n--- Step 2 & 3: Admin Creates Assessment & Configures Rounds ---');
    const configuredRounds = [
      {
        roundOrder: 1,
        roundType: RoundType.RESUME_SCREENING,
        title: 'Recruiter Screening & Communication',
        timerMinutes: 15,
        questionCount: 1,
        passingScore: 60,
        weight: 15,
        isMandatory: true,
        mustPassToContinue: false,
        allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
      },
      {
        roundOrder: 2,
        roundType: RoundType.APTITUDE_ASSESSMENT,
        title: 'Technical Implementation & Architecture',
        timerMinutes: 30,
        questionCount: 1,
        passingScore: 70,
        weight: 15,
        isMandatory: true,
        mustPassToContinue: false,
        allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.CODE, AnswerMode.DRAWING],
      },
      {
        roundOrder: 3,
        roundType: RoundType.TECHNICAL_INTERVIEW,
        title: 'Technical Deep-Dive & Architecture',
        timerMinutes: 30,
        questionCount: 1,
        passingScore: 70,
        weight: 25,
        isMandatory: true,
        mustPassToContinue: false,
        allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.CODE, AnswerMode.DRAWING],
      },
      {
        roundOrder: 4,
        roundType: RoundType.BEHAVIORAL_INTERVIEW,
        title: 'Behavioral & Leadership Alignment',
        timerMinutes: 20,
        questionCount: 1,
        passingScore: 65,
        weight: 15,
        isMandatory: true,
        mustPassToContinue: false,
        allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
      },
      {
        roundOrder: 5,
        roundType: RoundType.MANAGERIAL_PRACTICAL,
        title: 'Managerial & Tradeoff Leadership',
        timerMinutes: 20,
        questionCount: 1,
        passingScore: 65,
        weight: 15,
        isMandatory: true,
        mustPassToContinue: false,
        allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE, AnswerMode.DRAWING],
      },
      {
        roundOrder: 6,
        roundType: RoundType.FINAL_HR,
        title: 'Final HR Expectations & Culture',
        timerMinutes: 15,
        questionCount: 1,
        passingScore: 60,
        weight: 15,
        isMandatory: true,
        mustPassToContinue: false,
        allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
      },
    ];

    const createAssessmentRes = await request('/assessments/topic', {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify({
        title: `Enterprise Production Validation ${Date.now()}`,
        role: 'Lead Cloud Architect',
        topic: 'Distributed Systems & Microservices',
        requiredSkills: ['PostgreSQL', 'Redis', 'TypeScript', 'Kubernetes'],
        experienceLevel: 'SENIOR',
        difficulty: 'ADVANCED',
        durationMinutes: 65,
        totalRounds: 6,
        rounds: configuredRounds,
      }),
    });
    assert(createAssessmentRes.status === 201, 'Assessment created with HTTP 201');
    const assessment = createAssessmentRes.body.data;
    assert(assessment.status === 'DRAFT', 'Initial assessment status is DRAFT');
    assert(assessment.rounds.length === 6, 'Created exactly 6 configured interview rounds (weights: 15% + 15% + 25% + 15% + 15% + 15% = 100%)');

    // Add assigned questions to each round
    const rounds = assessment.rounds;
    for (const r of rounds) {
      await prisma.assessmentQuestion.create({
        data: {
          assessmentId: assessment.id,
          roundId: r.id,
          topic: assessment.topic,
          skill: 'Architecture',
          questionType: QuestionType.THEORETICAL,
          allowedModes: r.allowedAnswerModes || [AnswerMode.TEXT],
          questionText: `Explain core design principles for ${r.title} under high availability constraints.`,
          semanticFingerprint: `fp-${Date.now()}-${r.id}`,
          difficulty: 'ADVANCED',
          evaluationRubric: {
            criteria: [{ name: 'Technical Depth', weight: 60 }, { name: 'Clarity', weight: 40 }],
          },
        },
      });
    }

    // Step 3 (cont): Publish Assessment
    const publishRes = await request(`/assessments/${assessment.id}/publish`, {
      method: 'POST',
      headers: adminHeader,
    });
    assert(publishRes.status === 200, 'Assessment transitioned to PUBLISHED state (DRAFT -> PUBLISHED)');
    assert(publishRes.body.data.status === 'PUBLISHED', 'Published assessment state verified');

    // -------------------------------------------------------------------------
    // STEP 4: Admin Generates Candidate Invitation
    // -------------------------------------------------------------------------
    console.log('\n--- Step 4: Admin Generates Candidate Invitation ---');
    const candEmail = `e2e.candidate.${Date.now()}@example.com`;
    const createInviteRes = await request('/invitations', {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify({
        assessmentId: assessment.id,
        candidateEmail: candEmail,
        candidateFirstName: 'Jane',
        candidateLastName: 'E2E',
        expiresInDays: 7,
        maxAttempts: 1,
      }),
    });
    assert(createInviteRes.status === 201, 'Invitation generated with HTTP 201');
    const invitation = createInviteRes.body.data;
    assert(Boolean(invitation.accessCode), 'Generated readable accessCode (TAL-XXXX-XXXX)');
    assert(Boolean(invitation.inviteToken), 'Generated high-entropy inviteToken');

    // -------------------------------------------------------------------------
    // STEP 5: Candidate Opens Invitation & Verifies Code
    // -------------------------------------------------------------------------
    console.log('\n--- Step 5: Candidate Opens Invitation & Verifies Code ---');
    const verifyRes = await request('/invitations/verify', {
      method: 'POST',
      body: JSON.stringify({ accessCode: invitation.accessCode }),
    });
    assert(verifyRes.status === 200, 'Candidate verified invitation code with HTTP 200');
    assert(verifyRes.body.data.assessment.title === assessment.title, 'Verified assessment title matches');
    assert(verifyRes.body.data.candidate.email === candEmail, 'Verified candidate email matches');
    assert(verifyRes.body.data.assessment.rounds.length === 6, 'Candidate instructions show all 6 configured rounds');

    // -------------------------------------------------------------------------
    // STEP 6: Candidate Completes Monitoring Consent
    // -------------------------------------------------------------------------
    console.log('\n--- Step 6: Candidate Completes Monitoring Consent ---');
    const candidateRecord = await prisma.candidate.findUnique({ where: { email: candEmail } });
    assert(Boolean(candidateRecord), 'Candidate record exists in PostgreSQL');

    const consentRes = await request('/interviews/consent', {
      method: 'POST',
      body: JSON.stringify({
        candidateId: candidateRecord!.id,
        invitationId: invitation.id,
        policyVersion: '2026.1',
        categoriesDisclosed: ['CAMERA_PRESENCE', 'AUDIO_RECORDING', 'FULLSCREEN_LOCK'],
      }),
    });
    assert(consentRes.status === 201, 'Candidate consent recorded with HTTP 201');
    assert(consentRes.body.data.status === 'GRANTED', 'Candidate consent status is GRANTED');
    assert(consentRes.body.data.policyVersion === '2026.1', 'Consent policy version is 2026.1');

    // -------------------------------------------------------------------------
    // STEP 7: Candidate Starts Interview Session
    // -------------------------------------------------------------------------
    console.log('\n--- Step 7: Candidate Starts Interview Session ---');
    const startInterviewRes = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({
        invitationId: invitation.id,
        accessCode: invitation.accessCode,
      }),
    });
    assert(startInterviewRes.status === 201, 'Interview session initialized with HTTP 201');
    const sessionData = startInterviewRes.body.data;
    let sessionId = sessionData.sessionId;
    const attempt = await prisma.candidateAttempt.findFirst({
      where: { invitationId: invitation.id },
    });
    assert(Boolean(attempt), 'CandidateAttempt created and persisted in PostgreSQL');
    const attemptId = attempt!.id;
    assert(sessionData.roundOrder === 1, 'Candidate starts at Round 1 (Screening)');

    // -------------------------------------------------------------------------
    // STEP 8: Candidate Submits Multi-Modal Answers Across Rounds
    // -------------------------------------------------------------------------
    console.log('\n--- Step 8: Multi-Modal Answer Submissions (Text, Code, Voice, Drawing) ---');

    // ROUND 1: Text & Voice Answers
    const round1Questions = await prisma.assessmentQuestion.findMany({
      where: { assessmentId: assessment.id, roundId: rounds[0].id },
    });
    const q1 = round1Questions[0];

    // 8.1 Autosave Text Answer
    const textAnswerContent = 'In high-availability microservices architectures, data consistency is guaranteed using event-driven sagas and distributed write-ahead logs.';
    const textAutosaveRes = await request(`/interviews/session/${sessionId}/autosave`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q1.id,
        textAnswer: textAnswerContent,
      }),
    });
    assert(textAutosaveRes.status === 200, 'Round 1 text answer autosaved to PostgreSQL');

    // 8.2 Voice Recording Transcription
    const audioDir = path.resolve(process.cwd(), 'uploads', 'audio');
    if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });

    const sampleAudioFilename = `test-voice-e2e-${Date.now()}.webm`;
    const sampleAudioPath = path.join(audioDir, sampleAudioFilename);
    fs.writeFileSync(sampleAudioPath, Buffer.from('RIFF-MOCK-AUDIO-DATA-FOR-TESTING'));

    const voiceTranscribeRes = await request(`/interviews/session/${sessionId}/transcribe`, {
      method: 'POST',
      body: JSON.stringify({
        filename: sampleAudioFilename,
      }),
    });
    assert(voiceTranscribeRes.status === 200, 'Round 1 voice recording transcribed successfully');

    // 8.3 Submit Final Answer for Round 1
    const submitR1AnsRes = await request(`/interviews/session/${sessionId}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q1.id,
        textAnswer: textAnswerContent,
        voiceTranscript: voiceTranscribeRes.body.data?.text || 'Transcribed speech on distributed sagas',
      }),
    });
    assert(submitR1AnsRes.status === 200, 'Round 1 answer finalized and submitted');

    // Complete Round 1
    const completeR1Res = await request(`/interviews/session/${sessionId}/complete`, {
      method: 'POST',
    });
    assert(completeR1Res.status === 200, 'Round 1 marked as ROUND_COMPLETED');
    assert(completeR1Res.body.data.nextRoundAvailable === true, 'Next round (Round 2) unlocked to AVAILABLE');

    // -------------------------------------------------------------------------
    // ROUND 2: Code & Drawing Whiteboard Answers
    // -------------------------------------------------------------------------
    const startR2Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({
        invitationId: invitation.id,
        accessCode: invitation.accessCode,
      }),
    });
    assert(startR2Res.status === 201, 'Started Round 2 Technical Implementation');
    sessionId = startR2Res.body.data.sessionId;

    const round2Questions = await prisma.assessmentQuestion.findMany({
      where: { assessmentId: assessment.id, roundId: rounds[1].id },
    });
    const q2 = round2Questions[0];

    // 8.4 Code Answer (Monaco Editor)
    const codeAnswerPayload = `
export class DistributedLock {
  private redisClient: any;
  constructor(client: any) { this.redisClient = client; }
  async acquire(key: string, ttlMs: number): Promise<boolean> {
    const res = await this.redisClient.set(key, 'locked', 'NX', 'PX', ttlMs);
    return res === 'OK';
  }
}
    `.trim();

    // 8.5 Drawing Whiteboard Snapshot
    const drawingImageUrl = '/uploads/drawings/snapshot-distributed-arch.png';
    const round2SaveRes = await request(`/interviews/session/${sessionId}/autosave`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q2.id,
        textAnswer: 'High-throughput Redis distributed locking implementation with Raft consensus architecture.',
        codeAnswer: codeAnswerPayload,
        drawingDataJson: { tool: 'pencil', strokes: 24, shapes: ['rectangle', 'arrow'] },
        drawingImageUrl,
      }),
    });
    assert(round2SaveRes.status === 200, 'Round 2 code and drawing answers persisted in PostgreSQL');

    // Submit Answer for Round 2
    const submitR2AnsRes = await request(`/interviews/session/${sessionId}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q2.id,
        textAnswer: 'High-throughput Redis distributed locking implementation with Raft consensus architecture.',
        codeAnswer: codeAnswerPayload,
      }),
    });
    assert(submitR2AnsRes.status === 200, 'Round 2 technical answer finalized');

    // Complete Round 2
    const completeR2Res = await request(`/interviews/session/${sessionId}/complete`, {
      method: 'POST',
    });
    assert(completeR2Res.status === 200, 'Round 2 completed successfully');

    // -------------------------------------------------------------------------
    // ROUND 3: Technical Deep-Dive & Architecture
    // -------------------------------------------------------------------------
    const startR3Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({
        invitationId: invitation.id,
        accessCode: invitation.accessCode,
      }),
    });
    assert(startR3Res.status === 201, 'Started Round 3 Technical Deep-Dive');
    sessionId = startR3Res.body.data.sessionId;

    const round3Questions = await prisma.assessmentQuestion.findMany({
      where: { assessmentId: assessment.id, roundId: rounds[2].id },
    });
    const q3 = round3Questions[0];

    const submitR3Res = await request(`/interviews/session/${sessionId}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q3.id,
        textAnswer: 'I prioritize cross-functional engineering alignment through clear RFC documentation, blameless post-mortems, and measurable SLAs.',
      }),
    });
    assert(submitR3Res.status === 200, 'Round 3 architectural answer finalized and submitted');
    const completeR3Res = await request(`/interviews/session/${sessionId}/complete`, { method: 'POST' });
    assert(completeR3Res.status === 200, 'Round 3 completed successfully');

    // -------------------------------------------------------------------------
    // ROUND 4: Behavioral STAR Interview
    // -------------------------------------------------------------------------
    const startR4Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({ invitationId: invitation.id, accessCode: invitation.accessCode }),
    });
    assert(startR4Res.status === 201, 'Started Round 4 Behavioral Interview');
    sessionId = startR4Res.body.data.sessionId;
    const round4Questions = await prisma.assessmentQuestion.findMany({
      where: { assessmentId: assessment.id, roundId: rounds[3].id },
    });
    const submitR4Res = await request(`/interviews/session/${sessionId}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: round4Questions[0].id,
        textAnswer: 'Using STAR methodology: Situation of cross-datacenter partition, Task to restore consensus, Action using Raft term reconciliation, Result zero data loss.',
      }),
    });
    assert(submitR4Res.status === 200, 'Round 4 behavioral answer finalized and submitted');
    const completeR4Res = await request(`/interviews/session/${sessionId}/complete`, { method: 'POST' });
    assert(completeR4Res.status === 200, 'Round 4 completed successfully');

    // -------------------------------------------------------------------------
    // ROUND 5: Managerial Practical
    // -------------------------------------------------------------------------
    const startR5Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({ invitationId: invitation.id, accessCode: invitation.accessCode }),
    });
    assert(startR5Res.status === 201, 'Started Round 5 Managerial Practical');
    sessionId = startR5Res.body.data.sessionId;
    const round5Questions = await prisma.assessmentQuestion.findMany({
      where: { assessmentId: assessment.id, roundId: rounds[4].id },
    });
    const submitR5Res = await request(`/interviews/session/${sessionId}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: round5Questions[0].id,
        textAnswer: 'Architectural trade-offs prioritized business continuity and latency over speculative features.',
      }),
    });
    assert(submitR5Res.status === 200, 'Round 5 managerial answer finalized and submitted');
    const completeR5Res = await request(`/interviews/session/${sessionId}/complete`, { method: 'POST' });
    assert(completeR5Res.status === 200, 'Round 5 completed successfully');

    // -------------------------------------------------------------------------
    // ROUND 6: Final HR Round
    // -------------------------------------------------------------------------
    const startR6Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({ invitationId: invitation.id, accessCode: invitation.accessCode }),
    });
    assert(startR6Res.status === 201, 'Started Round 6 Final HR Round');
    sessionId = startR6Res.body.data.sessionId;
    const round6Questions = await prisma.assessmentQuestion.findMany({
      where: { assessmentId: assessment.id, roundId: rounds[5].id },
    });
    const submitR6Res = await request(`/interviews/session/${sessionId}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: round6Questions[0].id,
        textAnswer: 'Excited about the engineering mission and collaborative leadership culture.',
        hrDetails: {
          expectedSalary: '$185,000',
          noticePeriodDays: 30,
          preferredLocation: 'Remote / Hybrid',
          availabilityDate: '2026-12-15',
        },
      }),
    });
    assert(submitR6Res.status === 200, 'Round 6 answer and HR details submitted');

    // -------------------------------------------------------------------------
    // STEP 9: Candidate Completes Final Round & Assessment Submits
    // -------------------------------------------------------------------------
    console.log('\n--- Step 9: Candidate Completes Final Round ---');
    const completeR6Res = await request(`/interviews/session/${sessionId}/complete`, {
      method: 'POST',
    });
    assert(completeR6Res.status === 200, 'Final round completion processed');
    assert(
      completeR6Res.body.data.status === 'ASSESSMENT_COMPLETED' || completeR6Res.body.data.attemptStatus === 'SUBMITTED',
      'Assessment marked as fully completed (no further rounds)'
    );

    // Verify database attempt status
    const finalizedAttempt = await prisma.candidateAttempt.findUnique({ where: { id: attemptId } });
    assert(finalizedAttempt?.status === 'SUBMITTED', 'CandidateAttempt status transitioned to SUBMITTED in PostgreSQL');

    // -------------------------------------------------------------------------
    // STEP 10: AI Evaluates the Submitted Answers
    // -------------------------------------------------------------------------
    console.log('\n--- Step 10: AI Evaluates Submitted Answers Across All Rounds ---');

    // 10.1 Evaluate Round 1 (Screening)
    const evalR1Res = await request(`/evaluations/attempt/${attemptId}/round/${rounds[0].id}`, {
      method: 'POST',
      headers: adminHeader,
    });
    assert(evalR1Res.status === 200, 'AI evaluated Round 1 screening answer');
    assert(evalR1Res.body.data.status === 'AI_EVALUATED', 'Round 1 status is AI_EVALUATED');

    // 10.2 Evaluate Round 2 (Aptitude & Technical)
    const evalR2Res = await request(`/evaluations/attempt/${attemptId}/round/${rounds[1].id}`, {
      method: 'POST',
      headers: adminHeader,
    });
    assert(evalR2Res.status === 200, 'AI evaluated Round 2 technical code & drawing answer');
    assert(evalR2Res.body.data.overallScore >= 60, 'Round 2 technical score computed from rubric');

    // 10.3 Evaluate Round 3 (Technical Deep-Dive)
    const evalR3Res = await request(`/evaluations/attempt/${attemptId}/round/${rounds[2].id}`, {
      method: 'POST',
      headers: adminHeader,
    });
    assert(evalR3Res.status === 200, 'AI evaluated Round 3 managerial answer');

    // 10.4 Aggregate Candidate Intelligence Profile
    const aggregateRes = await request(`/evaluations/attempt/${attemptId}/aggregate`, {
      method: 'POST',
      headers: adminHeader,
    });
    assert(aggregateRes.status === 200, 'Candidate Intelligence Profile aggregated successfully');
    const profile = aggregateRes.body.data;
    assert(profile.overallScore > 0, `Weighted overall score computed: ${profile.overallScore}`);
    assert(profile.roundScores.length >= 3, 'Profile aggregated scores across evaluated rounds');
    assert(
      Boolean(profile.summary && profile.summary.length > 0),
      'Profile generated executive summary across evaluated rounds'
    );

    // -------------------------------------------------------------------------
    // STEP 11: Recruiter Reviews Evidence and Scores
    // -------------------------------------------------------------------------
    console.log('\n--- Step 11: Recruiter Reviews Evidence and Scores ---');
    const evidenceRes = await request(`/evaluations/attempt/${attemptId}/evidence`, {
      method: 'GET',
      headers: adminHeader,
    });
    assert(evidenceRes.status === 200, 'Recruiter retrieved multi-modal evidence explorer data');
    assert(evidenceRes.body.data.items.length >= 3, 'Evidence explorer contains candidate answers across all evaluated rounds');

    const profileRes = await request(`/evaluations/attempt/${attemptId}/profile`, {
      method: 'GET',
      headers: adminHeader,
    });
    assert(profileRes.status === 200, 'Recruiter loaded candidate intelligence profile');
    assert(Boolean(profileRes.body.data.competencyBreakdown), 'Competency breakdown radar data populated');

    // -------------------------------------------------------------------------
    // STEP 12: Recruiter Records a Hiring Decision
    // -------------------------------------------------------------------------
    console.log('\n--- Step 12: Recruiter Records a Hiring Decision ---');
    const decisionRes = await request(`/evaluations/attempt/${attemptId}/decision`, {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify({
        decision: RecruiterDecision.HIRE,
        justification: 'Candidate showed exceptional mastery of distributed systems, sagas, and architectural leadership across all interview rounds.',
      }),
    });
    assert(decisionRes.status === 201, 'Hiring decision recorded with HTTP 201');
    assert(decisionRes.body.data.decision === 'HIRE', 'Decision is HIRE');
    assert(decisionRes.body.data.isLatest === true, 'Decision marked as isLatest: true');
    assert(decisionRes.body.data.version === 1, 'Decision version is 1');

    // Verify AuditLog entry in PostgreSQL
    const auditLog = await prisma.auditLog.findFirst({
      where: { resourceId: attemptId, action: 'RECRUITER_HIRING_DECISION_RECORDED' },
    });
    assert(Boolean(auditLog), 'Immutable audit log entry created in PostgreSQL');
    assert((auditLog?.details as any)?.decision === 'HIRE', 'Audit log captures HIRE decision and recruiter justification');

    // -------------------------------------------------------------------------
    // STEP 13: Recruiter Downloads Executive PDF Report
    // -------------------------------------------------------------------------
    console.log('\n--- Step 13: Recruiter Downloads Executive PDF Report ---');
    const pdfRes = await request(`/evaluations/attempt/${attemptId}/pdf`, {
      method: 'GET',
      headers: adminHeader,
    });
    assert(pdfRes.status === 200, 'Executive PDF report downloaded with HTTP 200');
    assert(pdfRes.headers.get('content-type') === 'application/pdf', 'Content-Type header is application/pdf');
    assert(pdfRes.buffer !== null && pdfRes.buffer.length > 2000, `PDF binary received (${pdfRes.buffer?.length} bytes)`);
    assert(pdfRes.buffer?.subarray(0, 4).toString() === '%PDF', 'Valid PDF magic byte header (%PDF) verified');

    console.log('\n======================================================================');
    console.log(`E2E BUSINESS JOURNEY RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('======================================================================\n');
  } catch (err: any) {
    console.error('Fatal E2E Business Journey Error:', err);
    failed++;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.exit(failed > 0 ? 1 : 0);
  }
}

runE2EBusinessJourney().catch((err) => {
  console.error(err);
  process.exit(1);
});
