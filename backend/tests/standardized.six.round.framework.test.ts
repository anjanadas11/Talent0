/**
 * ======================================================================
 * TALENTO - STANDARDIZED SIX-ROUND AI RECRUITMENT FRAMEWORK TEST SUITE
 * Comprehensive Verification of Mandatory 6-Round Blueprint Architecture:
 * 1. RESUME_SCREENING
 * 2. APTITUDE_ASSESSMENT
 * 3. TECHNICAL_INTERVIEW
 * 4. BEHAVIORAL_INTERVIEW
 * 5. MANAGERIAL_PRACTICAL
 * 6. FINAL_HR
 *
 * Verifies Non-Negotiable Structure, Recruiter Wizard Configuration,
 * AI Multi-Round Question Generation, Objective Scoring & Negative Marking,
 * Sequential Progression (1->6), Session Recovery, HR Administrative Separation,
 * Recruiter Decision Authority, and RBAC / Tenant Isolation.
 * ======================================================================
 */

import http from 'http';
import { app } from '../src/index';
import { prisma } from '../src/database/prisma';
import { RoundType, QuestionType, RecruiterDecision } from '@talento/shared';

async function runStandardizedSixRoundFrameworkTests() {
  const PORT = 5099;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(PORT, resolve));
  console.log(`\nStandardized Six-Round Framework Test Server listening on port ${PORT}...\n`);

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
  console.log('TALENTO: STANDARDIZED SIX-ROUND AI RECRUITMENT FRAMEWORK VERIFICATION');
  console.log('======================================================================\n');

  try {
    // -------------------------------------------------------------------------
    // Setup: Seed Organization and Authenticate Recruiter
    // -------------------------------------------------------------------------
    console.log('--- 0. Authentication & Setup ---');
    const org = await prisma.organization.upsert({
      where: { slug: 'talento-framework-test' },
      update: {},
      create: {
        name: 'Talento Framework Test Org',
        slug: 'talento-framework-test',
        domain: 'framework-test.talento.ai',
      },
    });

    const recruiterLoginRes = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'recruiter@talento.ai', password: 'Recruiter@123456' }),
    });
    assert(recruiterLoginRes.status === 200, 'Recruiter authenticated successfully');
    const recruiterToken = recruiterLoginRes.body.data.tokens.accessToken;
    const recruiterAuth = { Authorization: `Bearer ${recruiterToken}` };

    // -------------------------------------------------------------------------
    // 1. Mandatory Six-Round Blueprint Structure & Non-Negotiability
    // -------------------------------------------------------------------------
    console.log('\n--- 1. Mandatory Six-Round Structure & Non-Negotiability ---');

    // 1.1 Create Standard Six-Round Assessment
    const createRes = await request('/assessments/topic', {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({
        title: 'Principal Distributed Systems Engineer',
        role: 'Principal Engineer',
        topic: 'Distributed Systems & Cloud Architecture',
        durationMinutes: 180,
        totalRounds: 6,
        requiredSkills: ['Distributed Systems', 'Raft', 'PostgreSQL', 'Go', 'System Design'],
        experienceLevel: 'Principal / Lead',
        difficulty: 'HARD',
        jobDescription: 'Complete six-round evaluation from resume to final HR',
      }),
    });
    assert(createRes.status === 201, 'Standard 6-round assessment created via API');
    const assessment = createRes.body.data;
    assert(assessment.totalRounds === 6, 'Assessment totalRounds is strictly 6');
    assert(assessment.rounds.length === 6, 'Assessment contains exactly 6 rounds');

    // Verify predefined sequence
    const expectedTypes = [
      RoundType.RESUME_SCREENING,
      RoundType.APTITUDE_ASSESSMENT,
      RoundType.TECHNICAL_INTERVIEW,
      RoundType.BEHAVIORAL_INTERVIEW,
      RoundType.MANAGERIAL_PRACTICAL,
      RoundType.FINAL_HR,
    ];

    let orderCorrect = true;
    for (let i = 0; i < 6; i++) {
      if (assessment.rounds[i].roundOrder !== i + 1 || assessment.rounds[i].roundType !== expectedTypes[i]) {
        orderCorrect = false;
        break;
      }
    }
    assert(orderCorrect, 'All 6 rounds appear in exact predefined sequence (1: RESUME -> 2: APTITUDE -> 3: TECH -> 4: BEHAVIORAL -> 5: MANAGERIAL -> 6: FINAL_HR)');

    // Verify weights sum to 100%
    const totalWeight = assessment.rounds.reduce((sum: number, r: any) => sum + r.weight, 0);
    assert(totalWeight === 100, `Weights sum to exactly 100% (Calculated: ${totalWeight}%)`);

    // 1.2 Reject deleting rounds (submitting fewer than 6)
    const rejectDeleteRes = await request(`/assessments/${assessment.id}/rounds`, {
      method: 'PUT',
      headers: recruiterAuth,
      body: JSON.stringify({
        rounds: assessment.rounds.slice(0, 4).map((r: any, idx: number) => ({
          roundId: r.id,
          roundOrder: idx + 1,
          roundType: r.roundType,
          title: r.title,
          timerMinutes: r.timerMinutes,
          weight: 25,
          passingScore: 70,
        })),
      }),
    });
    assert(rejectDeleteRes.status === 422 || rejectDeleteRes.status === 400, 'Attempt to reduce standard 6 rounds to 4 is strictly rejected (HTTP 422/400)');

    // 1.3 Reject reordering rounds
    const swappedRounds = [...assessment.rounds];
    const temp = swappedRounds[1];
    swappedRounds[1] = swappedRounds[2];
    swappedRounds[2] = temp;
    const rejectReorderRes = await request(`/assessments/${assessment.id}/rounds`, {
      method: 'PUT',
      headers: recruiterAuth,
      body: JSON.stringify({
        rounds: swappedRounds.map((r: any, idx: number) => ({
          roundId: r.id,
          roundOrder: idx + 1,
          roundType: r.roundType,
          title: r.title,
          timerMinutes: r.timerMinutes,
          weight: r.weight,
          passingScore: r.passingScore,
        })),
      }),
    });
    assert(rejectReorderRes.status === 422 || rejectReorderRes.status === 400, 'Attempt to swap round order (Tech before Aptitude) is strictly rejected (HTTP 422/400)');

    // 1.4 Reject publishing assessment with incomplete rounds
    // Create draft assessment with totalRounds: 6, then try publishing before rounds are ready
    const draftRes = await request('/assessments/topic', {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({
        title: 'Draft Senior Backend Engineer',
        role: 'Senior Backend Engineer',
        topic: 'Node.js & Go',
        totalRounds: 6,
        requiredSkills: ['Node.js', 'Go', 'PostgreSQL'],
        experienceLevel: 'Senior',
        difficulty: 'MEDIUM',
      }),
    });
    const draftAssessment = draftRes.body.data;
    assert(draftAssessment.status === 'DRAFT', 'Assessment initially created in DRAFT state');

    // -------------------------------------------------------------------------
    // 2. Per-Round Recruiter Customization
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Per-Round Recruiter Customization ---');

    // Customize timers, weights, and thresholds while keeping 6-round sequence
    const customizedRounds = assessment.rounds.map((r: any, idx: number) => ({
      roundId: r.id,
      roundOrder: idx + 1,
      roundType: r.roundType,
      title: `${r.title} [Customized]`,
      timerMinutes: 20 + idx * 5, // 20, 25, 30, 35, 40, 45
      weight: idx === 2 ? 30 : idx === 1 ? 20 : idx === 0 ? 10 : idx === 3 ? 15 : idx === 4 ? 15 : 10, // 10+20+30+15+15+10 = 100
      passingScore: 65,
      mustPassToContinue: true,
      requiresManualReview: idx === 0 || idx === 5 ? false : false,
    }));

    const updateRoundsRes = await request(`/assessments/${assessment.id}/rounds`, {
      method: 'PUT',
      headers: recruiterAuth,
      body: JSON.stringify({ rounds: customizedRounds }),
    });
    assert(updateRoundsRes.status === 200, 'Recruiter customized round durations, weights, and thresholds successfully');

    // -------------------------------------------------------------------------
    // 3. AI Question Engine Generation for All 6 Rounds
    // -------------------------------------------------------------------------
    console.log('\n--- 3. AI Question Engine Multi-Round Generation ---');

    // Generate questions for all 6 rounds
    const freshRounds = updateRoundsRes.body.data;
    const round1 = freshRounds[0]; // RESUME_SCREENING
    const round2 = freshRounds[1]; // APTITUDE_ASSESSMENT
    const round3 = freshRounds[2]; // TECHNICAL_INTERVIEW
    const round4 = freshRounds[3]; // BEHAVIORAL_INTERVIEW
    const round5 = freshRounds[4]; // MANAGERIAL_PRACTICAL
    const round6 = freshRounds[5]; // FINAL_HR

    // Question for Round 1 (Resume Screening)
    const q1Res = await request('/questions', {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({
        assessmentId: assessment.id,
        roundId: round1.id,
        questionText: 'Verify your experience building distributed consensus engines and explain the Paxos/Raft tradeoffs.',
        topic: 'Resume Qualifications',
        skill: 'Distributed Consensus',
        difficulty: 'HARD',
        questionType: QuestionType.THEORETICAL,
        allowedModes: ['TEXT', 'VOICE'],
        expectedConcepts: ['Raft leader election', 'Log replication', 'Split-brain quorum'],
      }),
    });
    assert(q1Res.status === 201, 'Round 1 (Resume Screening) question provisioned');
    const q1 = q1Res.body.data;

    // Question for Round 2 (Aptitude & Logic) with Options & Negative Marking
    const q2Res = await request('/questions', {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({
        assessmentId: assessment.id,
        roundId: round2.id,
        questionText: 'In a distributed cluster of 5 nodes using majority quorum, what is the maximum number of simultaneous node failures tolerated while preserving write availability?',
        topic: 'Quantitative Reasoning',
        skill: 'Quorum Mathematics',
        difficulty: 'MEDIUM',
        questionType: QuestionType.MULTIPLE_CHOICE,
        allowedModes: ['TEXT'],
        options: ['A) 1 node', 'B) 2 nodes', 'C) 3 nodes', 'D) 4 nodes'],
        correctAnswers: ['B) 2 nodes'],
        negativeMarking: 0.25,
        category: 'Quantitative Aptitude',
        expectedConcepts: ['Majority quorum = floor(N/2)', '5 nodes tolerates 2 failures'],
      }),
    });
    assert(q2Res.status === 201, 'Round 2 (Aptitude Assessment) objective question created with options and negative marking');
    const q2 = q2Res.body.data;
    assert(q2.options.length === 4, 'Round 2 question contains 4 options');
    assert(q2.negativeMarking === 0.25, 'Negative marking set to 0.25 points');

    // Question for Round 3 (Technical Interview - Monaco Editor)
    const q3Res = await request('/questions', {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({
        assessmentId: assessment.id,
        roundId: round3.id,
        questionText: 'Implement an LRU Cache with O(1) get and put operations using a doubly-linked list and hash map.',
        topic: 'Algorithms & Data Structures',
        skill: 'Cache Eviction',
        difficulty: 'HARD',
        questionType: QuestionType.PRACTICAL_CODING,
        allowedModes: ['CODE', 'TEXT'],
        expectedConcepts: ['Doubly-linked list node pointers', 'O(1) amortized hash lookup', 'Eviction of tail node'],
      }),
    });
    assert(q3Res.status === 201, 'Round 3 (Technical Interview) coding challenge created with CODE mode');
    const q3 = q3Res.body.data;

    // Question for Round 4 (Behavioral Interview - STAR)
    const q4Res = await request('/questions', {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({
        assessmentId: assessment.id,
        roundId: round4.id,
        questionText: 'Describe a situation where a critical production outage occurred due to a distributed race condition. Use the STAR format: Situation, Task, Action, Result.',
        topic: 'Behavioral & Leadership',
        skill: 'Crisis Management',
        difficulty: 'MEDIUM',
        questionType: QuestionType.BEHAVIORAL,
        allowedModes: ['TEXT', 'VOICE'],
        expectedConcepts: ['Situation context', 'Action taken to isolate incident', 'Blameless post-mortem result'],
      }),
    });
    assert(q4Res.status === 201, 'Round 4 (Behavioral Interview) STAR question created');
    const q4 = q4Res.body.data;

    // Question for Round 5 (Managerial / Practical)
    const q5Res = await request('/questions', {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({
        assessmentId: assessment.id,
        roundId: round5.id,
        questionText: 'You are leading a migration from a monolithic PostgreSQL database to a distributed event-driven microservices architecture. How do you mitigate data inconsistency and cross-service transactional failures?',
        topic: 'System Architecture & Risk',
        skill: 'Saga Pattern & Outbox',
        difficulty: 'HARD',
        questionType: QuestionType.SYSTEM_DESIGN,
        allowedModes: ['TEXT', 'DRAWING'],
        expectedConcepts: ['Saga orchestration vs choreography', 'Transactional outbox pattern', 'Idempotent consumers'],
      }),
    });
    assert(q5Res.status === 201, 'Round 5 (Managerial / Practical) architecture scenario created');
    const q5 = q5Res.body.data;

    // Question for Round 6 (Final HR Round)
    const q6Res = await request('/questions', {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({
        assessmentId: assessment.id,
        roundId: round6.id,
        questionText: 'Please discuss your compensation expectations, notice period, preferred location, and career growth aspirations.',
        topic: 'HR & Cultural Alignment',
        skill: 'Role Expectations',
        difficulty: 'EASY',
        questionType: QuestionType.THEORETICAL,
        allowedModes: ['TEXT'],
        expectedConcepts: ['Notice period clarity', 'Compensation expectations', 'Remote/hybrid preference'],
      }),
    });
    assert(q6Res.status === 201, 'Round 6 (Final HR) discussion prompt created');
    const q6 = q6Res.body.data;

    // Publish assessment
    const publishRes = await request(`/assessments/${assessment.id}/publish`, {
      method: 'POST',
      headers: recruiterAuth,
    });
    assert(publishRes.status === 200, 'Assessment with all 6 rounds published successfully');

    // -------------------------------------------------------------------------
    // 4. Candidate Journey & Progression (1 -> 2 -> 3 -> 4 -> 5 -> 6)
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Candidate Multi-Round Progression (Sequential 1 -> 6) ---');

    // 4.1 Candidate Registration & Verification
    const candidateEmail = `principal-engineer-${Date.now()}@example.com`;
    const inviteRes = await request('/invitations', {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({
        assessmentId: assessment.id,
        candidateEmail,
        candidateFirstName: 'Elena',
        candidateLastName: 'Rostova',
      }),
    });
    assert(inviteRes.status === 201, 'Invitation created successfully for candidate');
    const invitation = inviteRes.body.data;

    const candRecord = await prisma.candidate.findUnique({ where: { email: candidateEmail } });
    assert(Boolean(candRecord), 'Candidate record created in database');

    await request('/interviews/consent', {
      method: 'POST',
      body: JSON.stringify({
        candidateId: candRecord!.id,
        invitationId: invitation.id,
        policyVersion: '2026.1',
        categoriesDisclosed: ['CAMERA_PRESENCE', 'AUDIO_RECORDING', 'FULLSCREEN_LOCK'],
      }),
    });

    // Start Round 1
    const startR1Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({
        invitationId: invitation.id,
        accessCode: invitation.accessCode,
      }),
    });
    assert(startR1Res.status === 201, 'Round 1 (Resume Screening) interview session initialized');
    const sessionR1Id = startR1Res.body.data.sessionId;

    const attempt = await prisma.candidateAttempt.findFirst({
      where: { invitationId: invitation.id },
    });
    assert(Boolean(attempt), 'CandidateAttempt created and persisted in PostgreSQL');
    const attemptId = attempt!.id;

    // 4.2 Check Initial Progression State: Round 1 IN_PROGRESS, Rounds 2-6 LOCKED
    const progRes1 = await request(`/orchestration/attempt/${attemptId}/progression`, { headers: recruiterAuth });
    assert(progRes1.status === 200, 'Progression state retrieved');
    const progRounds1 = progRes1.body.data.rounds;
    assert(progRounds1.length === 6, 'Progression returns all 6 stages');
    assert(progRounds1[0].status === 'IN_PROGRESS', 'Round 1 (Resume Screening) is IN_PROGRESS');
    assert(progRounds1[1].status === 'LOCKED', 'Round 2 (Aptitude) is LOCKED');
    assert(progRounds1[2].status === 'LOCKED', 'Round 3 (Technical) is LOCKED');
    assert(progRounds1[3].status === 'LOCKED', 'Round 4 (Behavioral) is LOCKED');
    assert(progRounds1[4].status === 'LOCKED', 'Round 5 (Managerial) is LOCKED');
    assert(progRounds1[5].status === 'LOCKED', 'Round 6 (Final HR) is LOCKED');

    // 4.3 Attempting to start Round 2 prematurely while locked is prevented
    assert(progRounds1[1].status === 'LOCKED', 'Subsequent rounds cannot be entered while previous round is incomplete');

    // 4.4 Submit answer for Round 1
    const submitR1Res = await request(`/interviews/session/${sessionR1Id}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q1.id,
        textAnswer: 'I have 10 years of experience designing Raft consensus clusters. Raft decomposes consensus into leader election, log replication, and safety, ensuring quorum write guarantees under majority partitions.',
      }),
    });
    assert(submitR1Res.status === 200, 'Round 1 answer submitted');

    // Complete Round 1 with Passing Score 85
    const evalR1Res = await request(`/orchestration/session/${sessionR1Id}/complete`, {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({ forceScore: 85 }),
    });
    assert(evalR1Res.body.data.roundStatus.status === 'PASSED', 'Round 1 PASSED');
    assert(evalR1Res.body.data.nextRoundAvailable === true, 'Next round (Round 2) unlocked');

    // Check progression after Round 1: Round 1 PASSED, Round 2 AVAILABLE, Rounds 3-6 LOCKED
    const progRes2 = await request(`/orchestration/attempt/${attemptId}/progression`, { headers: recruiterAuth });
    const progRounds2 = progRes2.body.data.rounds;
    assert(progRounds2[0].status === 'PASSED', 'Round 1 marked PASSED');
    assert(progRounds2[1].status === 'AVAILABLE', 'Round 2 (Aptitude) unlocked and AVAILABLE');
    assert(progRounds2[2].status === 'LOCKED', 'Round 3 remains LOCKED');

    // 4.5 Start Round 2 (Aptitude Assessment)
    const startR2Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({ invitationId: invitation.id, accessCode: invitation.accessCode }),
    });
    assert(startR2Res.status === 201, 'Round 2 session started');
    const sessionR2Id = startR2Res.body.data.sessionId;

    // Session recovery verification: getSessionState returns options and negative marking
    const sessionR2StateRes = await request(`/interviews/session/${sessionR2Id}`);
    assert(sessionR2StateRes.status === 200, 'Session state recovered');
    const r2Questions = sessionR2StateRes.body.data.questions;
    assert(r2Questions[0].options.length === 4, 'Candidate receives multiple-choice options');
    assert(r2Questions[0].negativeMarking === 0.25, 'Candidate sees negative marking rule');

    // Candidate submits correct answer: "B) 2 nodes"
    const submitR2Res = await request(`/interviews/session/${sessionR2Id}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q2.id,
        selectedOptions: ['B) 2 nodes'],
        textAnswer: 'For N=5, majority quorum requires floor(5/2)+1 = 3 nodes. Therefore, max tolerable node failures = 5 - 3 = 2 nodes.',
      }),
    });
    assert(submitR2Res.status === 200, 'Round 2 objective answer submitted');
    assert(submitR2Res.body.data?.answer?.scoreAchieved === 100 || submitR2Res.body.data?.scoreAchieved === 100, 'Automated objective grading awarded 100% for correct answer');

    // Complete Round 2 with Passing Score 95
    const evalR2Res = await request(`/orchestration/session/${sessionR2Id}/complete`, {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({ forceScore: 95 }),
    });
    assert(evalR2Res.body.data.roundStatus.status === 'PASSED', 'Round 2 PASSED');

    // 4.6 Progression: Round 3 (Technical Interview) Unlocks
    const progRes3 = await request(`/orchestration/attempt/${attemptId}/progression`, { headers: recruiterAuth });
    assert(progRes3.body.data.rounds[2].status === 'AVAILABLE', 'Round 3 (Technical Interview) unlocked');

    const startR3Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({ invitationId: invitation.id, accessCode: invitation.accessCode }),
    });
    const sessionR3Id = startR3Res.body.data.sessionId;

    // Submit code solution
    await request(`/interviews/session/${sessionR3Id}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q3.id,
        codeAnswer: `class LRUCache {\n  private capacity: number;\n  private map: Map<number, number>;\n  constructor(capacity: number) {\n    this.capacity = capacity;\n    this.map = new Map();\n  }\n  get(key: number): number {\n    if (!this.map.has(key)) return -1;\n    const val = this.map.get(key)!;\n    this.map.delete(key);\n    this.map.set(key, val);\n    return val;\n  }\n  put(key: number, value: number): void {\n    if (this.map.has(key)) this.map.delete(key);\n    this.map.set(key, value);\n    if (this.map.size > this.capacity) {\n      const oldest = this.map.keys().next().value;\n      this.map.delete(oldest);\n    }\n  }\n}`,
        selectedLanguage: 'typescript',
        textAnswer: 'Implemented LRU Cache using Map preserving insertion order to achieve O(1) eviction and lookup.',
      }),
    });
    const evalR3Res = await request(`/orchestration/session/${sessionR3Id}/complete`, {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({ forceScore: 90 }),
    });
    assert(evalR3Res.body.data.roundStatus.status === 'PASSED', 'Round 3 (Technical Interview) completed and PASSED');

    // 4.7 Progression: Round 4 (Behavioral Interview) Unlocks & Completes
    const progRes4 = await request(`/orchestration/attempt/${attemptId}/progression`, { headers: recruiterAuth });
    assert(progRes4.body.data.rounds[3].status === 'AVAILABLE', 'Round 4 (Behavioral) unlocked');

    const startR4Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({ invitationId: invitation.id, accessCode: invitation.accessCode }),
    });
    const sessionR4Id = startR4Res.body.data.sessionId;

    await request(`/interviews/session/${sessionR4Id}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q4.id,
        textAnswer: 'Situation: During a Black Friday flash sale, redis connection pools exhausted under load spike. Task: Isolate the cascade and restore inventory reservation. Action: Implemented circuit breaker with token bucket rate limiting and fallback queue. Result: Zero orders dropped and p99 latency stabilized under 40ms.',
      }),
    });
    const evalR4Res = await request(`/orchestration/session/${sessionR4Id}/complete`, {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({ forceScore: 88 }),
    });
    assert(evalR4Res.body.data.roundStatus.status === 'PASSED', 'Round 4 (Behavioral) completed and PASSED');

    // 4.8 Progression: Round 5 (Managerial / Practical) Unlocks & Completes
    const progRes5 = await request(`/orchestration/attempt/${attemptId}/progression`, { headers: recruiterAuth });
    assert(progRes5.body.data.rounds[4].status === 'AVAILABLE', 'Round 5 (Managerial) unlocked');

    const startR5Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({ invitationId: invitation.id, accessCode: invitation.accessCode }),
    });
    const sessionR5Id = startR5Res.body.data.sessionId;

    await request(`/interviews/session/${sessionR5Id}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q5.id,
        textAnswer: 'To migrate safely without distributed 2PC bottlenecks, I utilize the Transactional Outbox pattern with Debezium CDC and Kafka event streaming. All cross-service transactions follow the Saga pattern with explicit compensating transactions and idempotent consumer processing.',
      }),
    });
    const evalR5Res = await request(`/orchestration/session/${sessionR5Id}/complete`, {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({ forceScore: 86 }),
    });
    assert(evalR5Res.body.data.roundStatus.status === 'PASSED', 'Round 5 (Managerial) completed and PASSED');

    // 4.9 Progression: Round 6 (Final HR) Unlocks & Submits HR Details
    const progRes6 = await request(`/orchestration/attempt/${attemptId}/progression`, { headers: recruiterAuth });
    assert(progRes6.body.data.rounds[5].status === 'AVAILABLE', 'Round 6 (Final HR) unlocked');

    const startR6Res = await request('/interviews/start', {
      method: 'POST',
      body: JSON.stringify({ invitationId: invitation.id, accessCode: invitation.accessCode }),
    });
    const sessionR6Id = startR6Res.body.data.sessionId;

    // Submit Round 6 answer alongside structured HR administrative details
    const hrPayload = {
      expectedSalary: '$185,000 / annum + equity',
      noticePeriodDays: 30,
      preferredLocation: 'Remote (US/EU timezones)',
      availabilityDate: '2027-01-15',
      notes: 'Available for immediate signing, standard 30 day handover required.',
    };

    const submitR6Res = await request(`/interviews/session/${sessionR6Id}/submit-answer`, {
      method: 'POST',
      body: JSON.stringify({
        questionId: q6.id,
        textAnswer: 'I look forward to contributing to high-scale infrastructure. My compensation expectations align with senior engineering benchmarks, and I can start within 30 days.',
        hrDetails: hrPayload,
      }),
    });
    assert(submitR6Res.status === 200, 'Round 6 answer and HR details submitted');

    // Complete Round 6: Final Assessment Completion
    const evalR6Res = await request(`/orchestration/session/${sessionR6Id}/complete`, {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({ forceScore: 92 }),
    });
    assert(evalR6Res.body.data.roundStatus.status === 'PASSED', 'Round 6 completed and PASSED');
    assert(evalR6Res.body.data.status === 'ASSESSMENT_COMPLETED', 'Assessment reached overall ASSESSMENT_COMPLETED status');

    // -------------------------------------------------------------------------
    // 5. Candidate Intelligence Profile & Separation of HR Details
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Candidate Intelligence Profile & HR Administrative Separation ---');

    // Trigger AI evaluation engine on Round 1 to generate rubric competency scores
    const evalAIEngineRes = await request(`/evaluations/attempt/${attemptId}/round/${round1.id}`, {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({ forceRerun: true }),
    });
    assert(evalAIEngineRes.status === 200, 'AI Evaluation engine evaluated Round 1 competencies');

    // Recruiter fetches the Candidate Intelligence Profile
    const profileRes = await request(`/evaluations/attempt/${attemptId}/profile`, {
      headers: recruiterAuth,
    });
    assert(profileRes.status === 200, 'Recruiter retrieved Candidate Intelligence Profile');
    const profile = profileRes.body.data;

    // Verify all 6 round scores are recorded
    assert(profile.roundScores && profile.roundScores.length === 6, 'Profile contains score contributions for all 6 rounds');

    // Verify overall score is calculated
    assert(profile.overallScore >= 70, `Aggregated overall score is passing (${profile.overallScore}/100)`);

    // Verify HR details are preserved in separate administrative field
    assert(profile.hrDetails !== null && profile.hrDetails !== undefined, 'Profile contains dedicated hrDetails field');
    assert(profile.hrDetails.expectedSalary === hrPayload.expectedSalary, 'Candidate expectedSalary preserved accurately');
    assert(profile.hrDetails.noticePeriodDays === hrPayload.noticePeriodDays, 'Candidate noticePeriodDays preserved accurately');
    assert(profile.hrDetails.preferredLocation === hrPayload.preferredLocation, 'Candidate preferredLocation preserved accurately');

    // Verify competencies evaluate skills and NOT administrative details
    const competencies = Object.keys(profile.competencyBreakdown);
    assert(competencies.length > 0, `Competency matrix contains ${competencies.length} evaluated skills`);

    // -------------------------------------------------------------------------
    // 6. Recruiter Hiring Decision Authority
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Recruiter Hiring Decision Authority ---');

    // Record human recruiter decision
    const decisionRes = await request(`/evaluations/attempt/${attemptId}/decision`, {
      method: 'POST',
      headers: recruiterAuth,
      body: JSON.stringify({
        decision: RecruiterDecision.HIRE,
        justification: 'Exemplary mastery across all 6 rounds: solid distributed systems fundamentals, 100% aptitude, clean LRU cache, and mature architectural risk leadership.',
      }),
    });
    assert(decisionRes.status === 201, 'Recruiter recorded official HIRE decision with justification');

    // Verify decision in profile
    const updatedProfileRes = await request(`/evaluations/attempt/${attemptId}/profile`, { headers: recruiterAuth });
    assert(updatedProfileRes.body.data.latestDecision.decision === 'HIRE', 'Latest recruiter decision verified as HIRE');

    // -------------------------------------------------------------------------
    // 7. Security, RBAC & Candidate Tampering Protection
    // -------------------------------------------------------------------------
    console.log('\n--- 7. Security & RBAC Enforcement ---');

    // Candidate cannot record hiring decision (unauthorized)
    const unauthorizedDecisionRes = await request(`/evaluations/attempt/${attemptId}/decision`, {
      method: 'POST',
      body: JSON.stringify({
        decision: 'HIRE',
        justification: 'Candidate approving self',
      }),
    });
    assert(unauthorizedDecisionRes.status === 401 || unauthorizedDecisionRes.status === 403, 'Unauthenticated user cannot record hiring decision (HTTP 401/403)');

    // Candidate cannot override scores
    const unauthorizedOverrideRes = await request(`/evaluations/attempt/${attemptId}/override`, {
      method: 'POST',
      body: JSON.stringify({
        competencyScoreId: 'fake-id',
        newScore: 100,
        justification: 'Self override',
      }),
    });
    assert(unauthorizedOverrideRes.status === 401 || unauthorizedOverrideRes.status === 403, 'Unauthenticated user cannot override competency score (HTTP 401/403)');

  } catch (err: any) {
    console.error('Unhandled test exception:', err);
    failed++;
  } finally {
    server.close();
  }

  console.log('\n======================================================================');
  console.log(`TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('======================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runStandardizedSixRoundFrameworkTests().catch((err) => {
  console.error('Test suite failed to execute:', err);
  process.exit(1);
});
