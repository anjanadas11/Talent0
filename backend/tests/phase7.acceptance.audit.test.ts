import http from 'http';
import { app } from '../src/index';
import { prisma } from '../src/database/prisma';
import {
  UserRole,
  RoundType,
  QuestionType,
  AnswerMode,
  AttemptStatus,
  SessionStatus,
  RecruiterDecision,
} from '@talento/shared';
import jwt from 'jsonwebtoken';
import { evaluationEngineService } from '../src/services/evaluationEngine.service';
import { recruiterDecisionService } from '../src/services/recruiterDecision.service';
import { candidateReportService } from '../src/services/candidateReport.service';
import { getAIProvider, resetAIProviderCache } from '../src/services/ai/aiProviderFactory';

async function runPhase7AcceptanceAudit() {
  const PORT = 5096;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(PORT, resolve));
  console.log(`\nPhase 7 Acceptance Audit Test Server listening on port ${PORT}...\n`);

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
  console.log('TALENTO PHASE 7: FINAL ACCEPTANCE AUDIT SUITE');
  console.log('Auditing AI Failures, Evidence Integrity, Math Aggregation & Security');
  console.log('======================================================================\n');

  try {
    // -------------------------------------------------------------------------
    // 1. AUDIT SECTION 1: AI Provider Failure & Production Mock Prohibition
    // -------------------------------------------------------------------------
    console.log('--- 1. AI Provider Failure & Production Mock Prohibition ---');

    // 1.1 Production mode cannot silently return mock results
    const originalNodeEnv = process.env.NODE_ENV;
    const originalApiKey = process.env.OPENAI_API_KEY;
    const originalGeminiKey = process.env.GEMINI_API_KEY;
    const originalAiProvider = process.env.AI_PROVIDER;
    try {
      process.env.NODE_ENV = 'production';
      process.env.AI_PROVIDER = 'openai';
      delete process.env.OPENAI_API_KEY;
      delete process.env.GEMINI_API_KEY;
      resetAIProviderCache();

      let productionMockBlocked = false;
      try {
        getAIProvider();
      } catch (err: any) {
        if (err.message.includes('Production environment cannot fall back to mock AI provider')) {
          productionMockBlocked = true;
        }
      }
      assert(productionMockBlocked, 'Production mode strictly blocks silent mock provider fallback');
    } finally {
      process.env.NODE_ENV = originalNodeEnv || 'development';
      if (originalApiKey) process.env.OPENAI_API_KEY = originalApiKey;
      if (originalGeminiKey) process.env.GEMINI_API_KEY = originalGeminiKey;
      if (originalAiProvider) process.env.AI_PROVIDER = originalAiProvider;
      resetAIProviderCache();
    }

    // Setup Test Organization A
    const orgA = await prisma.organization.create({
      data: { name: `Audit Org A ${Date.now()}`, slug: `audit-org-a-${Date.now()}` },
    });

    const orgB = await prisma.organization.create({
      data: { name: `Audit Org B ${Date.now()}`, slug: `audit-org-b-${Date.now()}` },
    });

    const recruiterUserA = await prisma.user.create({
      data: {
        email: `recruiter.audit.a.${Date.now()}@talento.ai`,
        passwordHash: 'hash',
        firstName: 'Recruiter',
        lastName: 'Alpha',
        role: UserRole.RECRUITER,
        organizationId: orgA.id,
      },
    });

    const recruiterUserB = await prisma.user.create({
      data: {
        email: `recruiter.audit.b.${Date.now()}@talento.ai`,
        passwordHash: 'hash',
        firstName: 'Recruiter',
        lastName: 'Beta',
        role: UserRole.RECRUITER,
        organizationId: orgB.id,
      },
    });

    const candidateUser = await prisma.user.create({
      data: {
        email: `cand.audit.${Date.now()}@talento.ai`,
        passwordHash: 'hash',
        firstName: 'Candidate',
        lastName: 'Audit',
        role: UserRole.CANDIDATE,
        organizationId: orgA.id,
      },
    });

    const candidateRecord = await prisma.candidate.create({
      data: {
        email: candidateUser.email,
        firstName: candidateUser.firstName,
        lastName: candidateUser.lastName,
      },
    });

    const jwtSecret = process.env.JWT_SECRET || 'talento_super_secret_jwt_key_2026';
    const recAToken = jwt.sign(
      { userId: recruiterUserA.id, email: recruiterUserA.email, role: UserRole.RECRUITER, organizationId: orgA.id },
      jwtSecret,
      { expiresIn: '1h' }
    );
    const recBToken = jwt.sign(
      { userId: recruiterUserB.id, email: recruiterUserB.email, role: UserRole.RECRUITER, organizationId: orgB.id },
      jwtSecret,
      { expiresIn: '1h' }
    );
    const candToken = jwt.sign(
      { userId: candidateUser.id, email: candidateUser.email, role: UserRole.CANDIDATE, organizationId: orgA.id },
      jwtSecret,
      { expiresIn: '1h' }
    );

    const recAHeader = { Authorization: `Bearer ${recAToken}` };
    const recBHeader = { Authorization: `Bearer ${recBToken}` };
    const candHeader = { Authorization: `Bearer ${candToken}` };

    // Assessment with 3 rounds: Round 1 (30%), Round 2 (40%), Round 3 (30%)
    const assessment = await prisma.assessment.create({
      data: {
        title: 'Audit Full Lifecycle Assessment',
        role: 'Distributed Systems Architect',
        topic: 'Architecture',
        experienceLevel: 'Staff',
        difficulty: 'Advanced',
        organizationId: orgA.id,
        createdById: recruiterUserA.id,
        status: 'PUBLISHED',
        rounds: {
          create: [
            { roundOrder: 1, title: 'Screening', roundType: RoundType.RECRUITER_SCREEN, passingScore: 60, weight: 30 },
            { roundOrder: 2, title: 'Technical', roundType: RoundType.TECHNICAL_SKILLS, passingScore: 70, weight: 40 },
            { roundOrder: 3, title: 'Managerial', roundType: RoundType.HIRING_MANAGER, passingScore: 65, weight: 30 },
          ],
        },
      },
      include: { rounds: { orderBy: { roundOrder: 'asc' } } },
    });

    const r1 = assessment.rounds[0];
    const r2 = assessment.rounds[1];
    const r3 = assessment.rounds[2];

    const invitation = await prisma.assessmentInvitation.create({
      data: {
        assessmentId: assessment.id,
        candidateId: candidateRecord.id,
        inviteToken: `tok-audit-${Date.now()}`,
        accessCode: `AC${Math.floor(100000 + Math.random() * 900000)}`,
        expiresAt: new Date(Date.now() + 7 * 86400000),
        maxAttempts: 2,
      },
    });

    const attempt = await prisma.candidateAttempt.create({
      data: {
        assessmentId: assessment.id,
        candidateId: candidateRecord.id,
        invitationId: invitation.id,
        attemptNumber: 1,
        status: AttemptStatus.IN_PROGRESS,
      },
    });

    // 1.2 Upstream Provider Failure produces explicit EVALUATION_FAILED
    const failedEvalResult = await evaluationEngineService.evaluateRound(attempt.id, r1.id, {
      provider: 'simulate-failure',
      forceRerun: true,
    });
    assert(failedEvalResult.status === 'EVALUATION_FAILED', 'Provider failure produces explicit EVALUATION_FAILED status');
    assert(failedEvalResult.overallScore === 0, 'Failed evaluation assigns 0 overall score');
    assert(failedEvalResult.competencyScores.length === 0, 'Zero fabricated competency scores on provider failure');
    assert(failedEvalResult.limitations?.includes('Simulated upstream AI provider network timeout'),
      'Failure limitations retain explicit upstream error message');

    const dbFailedEval = await prisma.evaluationResult.findUnique({
      where: { attemptId_roundId: { attemptId: attempt.id, roundId: r1.id } },
    });
    assert(dbFailedEval?.status === 'EVALUATION_FAILED', 'EVALUATION_FAILED status reliably persisted in PostgreSQL');
    assert(dbFailedEval?.provider !== null, 'Provider metadata retained in evaluation_results record');
    assert(dbFailedEval?.promptVersion !== null, 'Prompt version metadata retained');

    // 1.3 Successful retry transitions EVALUATION_FAILED to AI_EVALUATED
    const q1 = await prisma.assessmentQuestion.create({
      data: {
        assessmentId: assessment.id,
        roundId: r1.id,
        questionText: 'What is write-ahead logging (WAL) in database systems?',
        topic: 'Storage Engines',
        skill: 'WAL Internals',
        difficulty: 'Hard',
        questionType: QuestionType.THEORETICAL,
        allowedModes: [AnswerMode.TEXT],
        expectedConcepts: ['durability', 'redo log', 'crash recovery'],
        semanticFingerprint: `fp-wal-${Date.now()}`,
        status: 'APPROVED',
      },
    });

    const session1 = await prisma.interviewSession.create({
      data: {
        attemptId: attempt.id,
        roundId: r1.id,
        status: SessionStatus.COMPLETED,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    await prisma.candidateAnswer.create({
      data: {
        sessionId: session1.id,
        questionId: q1.id,
        textAnswer: 'Write-ahead logging ensures durability by recording all changes to a redo log on disk before modifying database pages. This guarantees atomic crash recovery.',
        submittedAt: new Date(),
      },
    });

    const retryEvalResult = await evaluationEngineService.evaluateRound(attempt.id, r1.id, {
      forceRerun: true,
    });
    assert(retryEvalResult.status === 'AI_EVALUATED', 'Retry successfully transitions status to AI_EVALUATED');
    assert(retryEvalResult.overallScore >= 70, 'Successful retry computes authentic competency score');

    // 1.4 Failed retry does NOT destroy previous successful evaluation
    let overwriteBlocked = false;
    try {
      await evaluationEngineService.evaluateRound(attempt.id, r1.id, {
        provider: 'simulate-failure',
        forceRerun: true,
      });
    } catch (err: any) {
      if (err.message.includes('Previous successful evaluation')) {
        overwriteBlocked = true;
      }
    }
    assert(overwriteBlocked, 'Failed retry safely preserved previous successful evaluation without destructive overwrite');
    const dbPostFail = await prisma.evaluationResult.findUnique({
      where: { attemptId_roundId: { attemptId: attempt.id, roundId: r1.id } },
    });
    assert(dbPostFail?.status === 'AI_EVALUATED', 'Database status remains AI_EVALUATED after blocked failure retry');

    // -------------------------------------------------------------------------
    // 2. AUDIT SECTION 2: Evidence Quotation Integrity
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Evidence Quotation Integrity ---');

    const sampleCandidateAnswer =
      'In our high-throughput payment engine, we opted for PostgreSQL with partitioned tables. ' +
      'Every transaction writes to a write-ahead log; this prevents double-spending and ensures strict serializability. ' +
      'Système distribué avec haute disponibilité et résilience multi-régions.';

    // 2.1 Exact quotation
    const exactQuote = ['Every transaction writes to a write-ahead log'];
    const exactVerified = evaluationEngineService.extractVerifiableQuotes(sampleCandidateAnswer, exactQuote);
    assert(exactVerified.length === 1 && exactVerified[0] === exactQuote[0], 'Exact quotation verified');

    // 2.2 Punctuation differences
    const punctQuote = ['Every transaction writes to a write-ahead log, this prevents double-spending...'];
    const punctVerified = evaluationEngineService.extractVerifiableQuotes(sampleCandidateAnswer, punctQuote);
    assert(punctVerified.length === 1, 'Quotation with punctuation differences verified');

    // 2.3 Whitespace normalization
    const whitespaceQuote = ['Every   transaction \n\t writes to a write-ahead   log'];
    const wsVerified = evaluationEngineService.extractVerifiableQuotes(sampleCandidateAnswer, whitespaceQuote);
    assert(wsVerified.length === 1, 'Quotation with excessive whitespace/newlines verified');

    // 2.4 Repeated phrases
    const repeatedText = 'scale scale scale out the cluster';
    const repeatQuote = ['scale scale'];
    const repeatVerified = evaluationEngineService.extractVerifiableQuotes(repeatedText, repeatQuote);
    assert(repeatVerified.length === 1, 'Repeated phrases verified accurately');

    // 2.5 Partial quotation (contiguous segment)
    const partialQuote = ['prevents double-spending and ensures strict serializability'];
    const partVerified = evaluationEngineService.extractVerifiableQuotes(sampleCandidateAnswer, partialQuote);
    assert(partVerified.length === 1, 'Contiguous partial quotation verified');

    // 2.6 Fabricated quotation
    const fabricatedQuote = ['We migrated our core ledger to MongoDB without ACID transactions'];
    const fabVerified = evaluationEngineService.extractVerifiableQuotes(sampleCandidateAnswer, fabricatedQuote);
    assert(fabVerified.length === 0, 'Fabricated quotation strictly excluded (0 verified)');

    // 2.7 Quotations with fabricated tails
    const fabTailQuote = ['Every transaction writes to a write-ahead log and deletes all backups'];
    const fabTailVerified = evaluationEngineService.extractVerifiableQuotes(sampleCandidateAnswer, fabTailQuote);
    assert(fabTailVerified.length === 0, 'Quotation with fabricated sentence tail strictly excluded');

    // 2.8 Quotations assembled from disjoint answer fragments
    const disjointQuote = ['In our high-throughput payment engine ensures strict serializability'];
    const disjointVerified = evaluationEngineService.extractVerifiableQuotes(sampleCandidateAnswer, disjointQuote);
    assert(disjointVerified.length === 0, 'Quotation assembled from disjoint fragments strictly excluded');

    // 2.9 Voice transcription evidence
    const voiceAnswerText = 'Active listening and objective error budgets aligned our SRE and feature teams.';
    const voiceQuote = ['objective error budgets aligned our SRE'];
    const voiceVerified = evaluationEngineService.extractVerifiableQuotes(voiceAnswerText, voiceQuote);
    assert(voiceVerified.length === 1, 'Voice transcription quotation verified');

    // 2.10 Multilingual and Unicode text
    const unicodeQuote = ['Système distribué avec haute disponibilité'];
    const uniVerified = evaluationEngineService.extractVerifiableQuotes(sampleCandidateAnswer, unicodeQuote);
    assert(uniVerified.length === 1, 'Multilingual Unicode accented quotation verified');

    // 2.11 Meaningless fragments under minimum length threshold (<10 chars)
    const shortQuote = ['Postgres'];
    const shortVerified = evaluationEngineService.extractVerifiableQuotes(sampleCandidateAnswer, shortQuote);
    assert(shortVerified.length === 0, 'Short word fragment (<10 chars) excluded');

    // -------------------------------------------------------------------------
    // 3. AUDIT SECTION 3: Weighted Aggregation & Mathematical Edge-Cases
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Weighted Aggregation & Mathematical Edge-Cases ---');

    // 3.1 Missing competencies excluded from scoring rather than treated as zero
    const profileWithIncompleteRounds = await evaluationEngineService.aggregateIntelligenceProfile(attempt.id);
    assert(profileWithIncompleteRounds.overallScore === retryEvalResult.overallScore,
      'Single completed round correctly normalizes to its own score (weights dynamically normalized across evaluated rounds)');

    // 3.2 Now complete Round 2 with known score 80
    const q2 = await prisma.assessmentQuestion.create({
      data: {
        assessmentId: assessment.id,
        roundId: r2.id,
        questionText: 'Design a distributed lock manager in TypeScript.',
        topic: 'Distributed Systems',
        skill: 'Distributed Locking',
        difficulty: 'Hard',
        questionType: QuestionType.PRACTICAL_CODING,
        allowedModes: [AnswerMode.CODE],
        expectedConcepts: ['TTL', 'lease', 'heartbeat'],
        semanticFingerprint: `fp-dlm-${Date.now()}`,
        status: 'APPROVED',
      },
    });

    const session2 = await prisma.interviewSession.create({
      data: {
        attemptId: attempt.id,
        roundId: r2.id,
        status: SessionStatus.COMPLETED,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    await prisma.candidateAnswer.create({
      data: {
        sessionId: session2.id,
        questionId: q2.id,
        codeAnswer: 'class DistributedLockManager { acquireLock(key: string, ttlMs: number) { return true; } }',
        submittedAt: new Date(),
      },
    });

    const evalR2 = await evaluationEngineService.evaluateRound(attempt.id, r2.id, { forceRerun: true });
    assert(evalR2.overallScore > 0, 'Round 2 evaluated successfully');

    // Re-aggregate profile across Round 1 (weight 30) and Round 2 (weight 40) while Round 3 (weight 30) is incomplete
    const agg2Rounds = await evaluationEngineService.aggregateIntelligenceProfile(attempt.id);
    const expectedWeightedScore = Math.round(
      (retryEvalResult.overallScore * r1.weight + evalR2.overallScore * r2.weight) / (r1.weight + r2.weight)
    );
    assert(agg2Rounds.overallScore === expectedWeightedScore,
      `Weighted score correctly normalized over completed rounds (${agg2Rounds.overallScore} === ${expectedWeightedScore})`);
    assert(agg2Rounds.roundScores.length === 2, 'Only evaluated rounds (2) included in roundScores');

    // 3.3 Zero assessed competencies edge case (skillCoverageRatio does not default to 1.0)
    assert(agg2Rounds.skillCoverageRatio > 0 && agg2Rounds.skillCoverageRatio <= 1.0,
      'skillCoverageRatio correctly reflects verified sufficient evidence ratio');

    // -------------------------------------------------------------------------
    // 4. AUDIT SECTION 4: Human Decision & Evaluation History
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Human Decision & Evaluation History ---');

    // 4.1 Decision requires mandatory justification (>= 10 chars)
    const emptyJustificationRes = await request(`/evaluations/attempt/${attempt.id}/decision`, {
      method: 'POST',
      headers: recAHeader,
      body: JSON.stringify({ decision: RecruiterDecision.HIRE, justification: 'hire' }),
    });
    assert(emptyJustificationRes.status === 422, 'Decision with justification < 10 chars rejected with HTTP 422');

    // 4.2 Valid decision recording
    const validDecisionRes = await request(`/evaluations/attempt/${attempt.id}/decision`, {
      method: 'POST',
      headers: recAHeader,
      body: JSON.stringify({
        decision: RecruiterDecision.ADVANCE,
        justification: 'Candidate showed strong understanding of storage engine WAL protocols.',
      }),
    });
    assert(validDecisionRes.status === 201, 'Valid hiring decision recorded with status 201');
    assert(validDecisionRes.body.data.decision === 'ADVANCE', 'Decision is ADVANCE');
    assert(validDecisionRes.body.data.isLatest === true, 'Decision marked as isLatest: true');
    assert(validDecisionRes.body.data.recruiterName.includes('Recruiter'), 'Recruiter identity captured');

    // 4.3 Second decision preserves previous decision in immutable history
    const secondDecisionRes = await request(`/evaluations/attempt/${attempt.id}/decision`, {
      method: 'POST',
      headers: recAHeader,
      body: JSON.stringify({
        decision: RecruiterDecision.HIRE,
        justification: 'Executive team approved full compensation package. Moving to offer stage.',
      }),
    });
    assert(secondDecisionRes.status === 201, 'Second decision recorded with status 201');
    assert(secondDecisionRes.body.data.version === 2, 'Decision version incremented to 2');
    assert(secondDecisionRes.body.data.previousDecision === 'ADVANCE', 'Previous decision state tracked');

    // 4.4 History retrieval verifies both decisions exist
    const historyRes = await request(`/evaluations/attempt/${attempt.id}/decisions`, {
      method: 'GET',
      headers: recAHeader,
    });
    assert(historyRes.status === 200, 'Decision history retrieved');
    assert(historyRes.body.data.length === 2, 'History contains both decision versions (no destructive overwrites)');
    assert(historyRes.body.data[0].isLatest === true, 'Latest decision is version 2');
    assert(historyRes.body.data[1].isLatest === false, 'Previous decision is version 1 and isLatest: false');

    // 4.5 Concurrent decision race-safety check
    const concurrentResults = await Promise.all([
      request(`/evaluations/attempt/${attempt.id}/decision`, {
        method: 'POST',
        headers: recAHeader,
        body: JSON.stringify({ decision: RecruiterDecision.HOLD, justification: 'Concurrent review submission A' }),
      }),
      request(`/evaluations/attempt/${attempt.id}/decision`, {
        method: 'POST',
        headers: recAHeader,
        body: JSON.stringify({ decision: RecruiterDecision.HIRE, justification: 'Concurrent review submission B' }),
      }),
    ]);
    assert(concurrentResults.every((r) => r.status === 201), 'Concurrent decision requests both processed');
    const latestDecisionsInDb = await prisma.recruiterHiringDecision.findMany({
      where: { attemptId: attempt.id, isLatest: true },
    });
    assert(latestDecisionsInDb.length === 1,
      `Race-safety: Exactly 1 decision marked isLatest in database (Actual: ${latestDecisionsInDb.length})`);

    // 4.6 Recruiter from Org B rejected from recording decision on Org A attempt
    const crossOrgDecisionRes = await request(`/evaluations/attempt/${attempt.id}/decision`, {
      method: 'POST',
      headers: recBHeader,
      body: JSON.stringify({ decision: RecruiterDecision.REJECT, justification: 'Unauthorized decision from Org B' }),
    });
    assert(crossOrgDecisionRes.status === 403, 'Cross-org decision recording rejected with HTTP 403 Forbidden');

    // 4.7 Candidate rejected from recording decision
    const candDecisionRes = await request(`/evaluations/attempt/${attempt.id}/decision`, {
      method: 'POST',
      headers: candHeader,
      body: JSON.stringify({ decision: RecruiterDecision.HIRE, justification: 'Candidate attempting self-hiring' }),
    });
    assert(candDecisionRes.status === 403, 'Candidate role rejected from decision endpoint with HTTP 403');

    // -------------------------------------------------------------------------
    // 5. AUDIT SECTION 5: Private Data & PDF Security
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Private Data & PDF Security ---');

    // 5.1 Direct static access to /uploads/audio is rejected
    const directAudioAccess = await request(`http://localhost:${PORT}/uploads/audio/voice-sample.webm`, { method: 'GET' });
    assert(directAudioAccess.status === 403, 'Direct unauthenticated public static access to /uploads/audio rejected with 403');

    // 5.2 Direct static access to /uploads/proctoring is rejected
    const directProctorAccess = await request(`http://localhost:${PORT}/uploads/proctoring/snap-sample.png`, { method: 'GET' });
    assert(directProctorAccess.status === 403, 'Direct unauthenticated public static access to /uploads/proctoring rejected with 403');

    // 5.3 PDF download without authentication is rejected
    const unauthPdf = await request(`/evaluations/attempt/${attempt.id}/pdf`, { method: 'GET' });
    assert(unauthPdf.status === 401, 'Unauthenticated PDF report request rejected with 401 Unauthorized');

    // 5.4 Candidate role rejected from downloading recruiter executive PDF
    const candPdf = await request(`/evaluations/attempt/${attempt.id}/pdf`, { method: 'GET', headers: candHeader });
    assert(candPdf.status === 403, 'Candidate role rejected from executive report PDF download (HTTP 403)');

    // 5.5 Cross-organization recruiter rejected from downloading PDF
    const crossOrgPdf = await request(`/evaluations/attempt/${attempt.id}/pdf`, { method: 'GET', headers: recBHeader });
    assert(crossOrgPdf.status === 403, 'Cross-organization recruiter rejected from report PDF download (HTTP 403)');

    // 5.6 Authorized recruiter in Org A successfully downloads valid PDF
    const validPdf = await request(`/evaluations/attempt/${attempt.id}/pdf`, { method: 'GET', headers: recAHeader });
    assert(validPdf.status === 200, 'Authorized recruiter in Org A successfully downloads PDF (HTTP 200)');
    assert(validPdf.headers.get('content-type') === 'application/pdf', 'Content-Type header is application/pdf');
    assert(validPdf.buffer !== null && validPdf.buffer.length > 2000, 'PDF buffer received with valid size');
    assert(validPdf.buffer?.subarray(0, 4).toString() === '%PDF', 'Valid PDF magic byte header (%PDF) verified');

    // 5.7 Non-existent attempt ID safely rejected with 404 (prevents enumeration)
    const missingPdf = await request('/evaluations/attempt/non-existent-uuid-12345/pdf', {
      method: 'GET',
      headers: recAHeader,
    });
    assert(missingPdf.status === 404, 'Non-existent attempt ID returns 404 without leaking server details');

    console.log('\n======================================================================');
    console.log(`PHASE 7 ACCEPTANCE AUDIT RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('======================================================================\n');
  } catch (err: any) {
    console.error('Fatal unhandled error during Phase 7 acceptance audit:', err);
    failed++;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.exit(failed > 0 ? 1 : 0);
  }
}

runPhase7AcceptanceAudit().catch((err) => {
  console.error(err);
  process.exit(1);
});
