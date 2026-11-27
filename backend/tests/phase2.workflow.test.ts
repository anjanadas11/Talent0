import http from 'http';
import { app } from '../src/index';
import { AssessmentStatus, RoundType, AnswerMode } from '@talento/shared';

async function runPhase2WorkflowTest() {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(5098, resolve));
  console.log('Phase 2 Test Server listening on port 5098...\n');

  const baseUrl = 'http://localhost:5098/api/v1';

  async function request(path: string, options: RequestInit = {}) {
    const { headers, ...restOptions } = options;
    const res = await fetch(`${baseUrl}${path}`, {
      ...restOptions,
      headers: {
        'Content-Type': 'application/json',
        ...((headers as Record<string, string>) || {}),
      },
    });
    const body = await res.json();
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
  console.log('TALENTO PHASE 2 END-TO-END WORKFLOW VERIFICATION SUITE');
  console.log('===============================================================\n');

  // STEP 1: Authenticate as Admin
  console.log('--- Step 1: Admin Authentication ---');
  const loginRes = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@talento.ai', password: 'Admin@123456' }),
  });
  assert(loginRes.status === 200, 'Admin login succeeded with status 200');
  const adminToken = loginRes.body.data.tokens.accessToken;
  const authHeader = { Authorization: `Bearer ${adminToken}` };

  // STEP 2: Create Assessment via Topic
  console.log('\n--- Step 2: Create Topic-Based Assessment with 4 Configured Rounds ---');
  const createTopicRes = await request('/assessments/topic', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({
      title: 'Senior Distributed Systems Architect',
      role: 'Principal Backend Architect',
      topic: 'Distributed Consensus, Raft, High-Scale Microservices',
      jobDescription: 'Leading architecture for global distributed payment and ledger infrastructure.',
      requiredSkills: ['Go', 'Raft', 'PostgreSQL', 'Kafka', 'System Design'],
      experienceLevel: 'Lead / Principal',
      difficulty: 'Expert Architecture',
      durationMinutes: 75,
      totalRounds: 6,
      rounds: [
        {
          roundOrder: 1,
          roundType: RoundType.RESUME_SCREENING,
          title: 'Architect Leadership & Vision',
          description: 'Technical strategy, executive communication, and team mentorship.',
          timerMinutes: 15,
          questionCount: 3,
          passingScore: 70,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: false,
          allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
        },
        {
          roundOrder: 2,
          roundType: RoundType.APTITUDE_ASSESSMENT,
          title: 'Aptitude & Analytical Evaluation',
          description: 'Quantitative calculations, systems logic, and data analysis.',
          timerMinutes: 20,
          questionCount: 5,
          passingScore: 75,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: false,
          allowedAnswerModes: [AnswerMode.TEXT],
        },
        {
          roundOrder: 3,
          roundType: RoundType.TECHNICAL_INTERVIEW,
          title: 'Distributed Consensus & Whiteboard Architecture',
          description: 'Whiteboard design of Raft consensus cluster and partition recovery.',
          timerMinutes: 25,
          questionCount: 3,
          passingScore: 80,
          weight: 25,
          isMandatory: true,
          mustPassToContinue: true,
          allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.CODE, AnswerMode.DRAWING],
        },
        {
          roundOrder: 4,
          roundType: RoundType.BEHAVIORAL_INTERVIEW,
          title: 'Behavioral & Executive STAR Interview',
          description: 'Crisis leadership, high-severity outage management, and stakeholder diplomacy.',
          timerMinutes: 20,
          questionCount: 3,
          passingScore: 70,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: false,
          allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
        },
        {
          roundOrder: 5,
          roundType: RoundType.MANAGERIAL_PRACTICAL,
          title: 'Managerial & Architecture Governance',
          description: 'Multi-team roadmap governance, technical debt, and cloud economics.',
          timerMinutes: 25,
          questionCount: 3,
          passingScore: 70,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: false,
          allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE, AnswerMode.DRAWING],
        },
        {
          roundOrder: 6,
          roundType: RoundType.FINAL_HR,
          title: 'Final HR & Mutual Expectations',
          description: 'Employment expectations, organizational culture, and compensation.',
          timerMinutes: 15,
          questionCount: 3,
          passingScore: 60,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: false,
          allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
        },
      ],
    }),
  });

  if (createTopicRes.status !== 201) {
    console.error('  [DEBUG] createTopicRes status:', createTopicRes.status, 'body:', JSON.stringify(createTopicRes.body, null, 2));
  }
  assert(createTopicRes.status === 201, 'Assessment created with status 201');
  const assessment = createTopicRes.body?.data;
  assert(Boolean(assessment), 'Assessment data object exists');
  if (!assessment) {
    server.close();
    process.exit(1);
  }
  assert(assessment.status === AssessmentStatus.DRAFT, 'Initial status is DRAFT');
  assert(assessment.rounds.length === 6, 'Persisted 6 interview rounds in PostgreSQL');
  assert(assessment.rounds[2].allowedAnswerModes.includes('DRAWING'), 'Round 3 allows Whiteboard DRAWING mode');
  assert(assessment.rounds[2].mustPassToContinue === true, 'Round 3 has mustPassToContinue enabled');

  const assessmentId = assessment.id;

  // STEP 3: Configure / Reorder Rounds
  console.log('\n--- Step 3: Configure Rounds (Update timers, passing scores and weights) ---');
  const updatedRoundsRes = await request(`/assessments/${assessmentId}/rounds`, {
    method: 'PUT',
    headers: authHeader,
    body: JSON.stringify({
      rounds: [
        {
          roundOrder: 1,
          roundType: RoundType.RESUME_SCREENING,
          title: 'Leadership & Cultural Vision (Updated)',
          timerMinutes: 15,
          questionCount: 3,
          passingScore: 70,
          weight: 15,
          allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
        },
        {
          roundOrder: 2,
          roundType: RoundType.APTITUDE_ASSESSMENT,
          title: 'Aptitude & Analytical Evaluation',
          timerMinutes: 20,
          questionCount: 5,
          passingScore: 75,
          weight: 15,
          allowedAnswerModes: [AnswerMode.TEXT],
        },
        {
          roundOrder: 3,
          roundType: RoundType.TECHNICAL_INTERVIEW,
          title: 'Distributed Consensus & Whiteboard Design',
          timerMinutes: 30, // Increased to 30 mins
          questionCount: 4,
          passingScore: 80,
          weight: 25,
          mustPassToContinue: true,
          allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.CODE, AnswerMode.DRAWING],
        },
        {
          roundOrder: 4,
          roundType: RoundType.BEHAVIORAL_INTERVIEW,
          title: 'Behavioral & Leadership Alignment',
          timerMinutes: 20,
          questionCount: 3,
          passingScore: 70,
          weight: 15,
          allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
        },
        {
          roundOrder: 5,
          roundType: RoundType.MANAGERIAL_PRACTICAL,
          title: 'Managerial Scenarios & Tradeoffs',
          timerMinutes: 25,
          questionCount: 3,
          passingScore: 75,
          weight: 15,
          allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE, AnswerMode.DRAWING],
        },
        {
          roundOrder: 6,
          roundType: RoundType.FINAL_HR,
          title: 'HR Cultural Alignment & Expectations',
          timerMinutes: 15,
          questionCount: 3,
          passingScore: 65,
          weight: 15,
          allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
        },
      ],
    }),
  });
  assert(updatedRoundsRes.status === 200, 'Rounds updated in PostgreSQL transaction');
  assert(updatedRoundsRes.body.data[2].timerMinutes === 30, 'Technical round timer updated to 30 mins');

  // STEP 4: Publish Assessment
  console.log('\n--- Step 4: Publish Assessment (DRAFT -> PUBLISHED state machine) ---');
  const publishRes = await request(`/assessments/${assessmentId}/publish`, {
    method: 'POST',
    headers: authHeader,
  });
  assert(publishRes.status === 200, 'Assessment published with status 200');
  assert(publishRes.body.data.status === AssessmentStatus.PUBLISHED, 'Assessment status changed to PUBLISHED');

  // STEP 5: Generate Secure Candidate Invitation
  console.log('\n--- Step 5: Generate Secure Candidate Invitation with Access Code ---');
  const candidateEmail = `jordan.architect.${Date.now()}@example.com`;
  const inviteRes = await request('/invitations', {
    method: 'POST',
    headers: authHeader,
    body: JSON.stringify({
      assessmentId,
      candidateEmail,
      candidateFirstName: 'Jordan',
      candidateLastName: 'Blake',
      candidatePhone: '+1 555-842-1099',
      expiresInDays: 14,
      maxAttempts: 2,
    }),
  });

  assert(inviteRes.status === 201, 'Invitation generated with status 201');
  const invitation = inviteRes.body.data;
  assert(Boolean(invitation.inviteToken), 'Generated high-entropy inviteToken');
  assert(Boolean(invitation.accessCode), 'Generated readable accessCode');
  assert(invitation.accessCode.startsWith('TAL-'), 'Access code follows TAL-XXXX-XXXX format');
  assert(invitation.maxAttempts === 2, 'Max attempts set to 2');
  assert(invitation.attemptsUsed === 0, 'Initial attempts used is 0');

  const { inviteToken, accessCode } = invitation;
  console.log(`     Access Code: ${accessCode}`);
  console.log(`     Invite Token: ${inviteToken}`);

  // STEP 6: Public Verification via Candidate Invitation Gate
  console.log('\n--- Step 6: Verify Invitation as Candidate via Public Gate ---');
  // 6A: Verify using inviteToken
  const verifyTokenRes = await request('/invitations/verify', {
    method: 'POST',
    body: JSON.stringify({ inviteToken }),
  });
  assert(verifyTokenRes.status === 200, 'Candidate verified via invitation URL token');
  assert(verifyTokenRes.body.data.candidate.email === candidateEmail, 'Verified candidate email matches');
  assert(verifyTokenRes.body.data.assessment.title === 'Senior Distributed Systems Architect', 'Returned correct assessment title');
  assert(verifyTokenRes.body.data.assessment.rounds.length === 6, 'Returned round outlines for candidate instructions');

  // 6B: Verify using human-readable accessCode
  const verifyCodeRes = await request('/invitations/verify', {
    method: 'POST',
    body: JSON.stringify({ accessCode }),
  });
  assert(verifyCodeRes.status === 200, 'Candidate verified via access code');
  assert(verifyCodeRes.body.data.accessCode === accessCode, 'Returned verified access code');

  // 6C: Invalid Code Check
  const badCodeRes = await request('/invitations/verify', {
    method: 'POST',
    body: JSON.stringify({ accessCode: 'TAL-INVALID-CODE' }),
  });
  assert(badCodeRes.status === 404, 'Invalid access code returns status 404');

  // STEP 7: Candidate Roster & Status Tracking
  console.log('\n--- Step 7: Candidate Management Roster Tracking ---');
  const candidatesRes = await request('/candidates', {
    headers: authHeader,
  });
  assert(candidatesRes.status === 200, 'Candidate roster loaded from PostgreSQL');
  const foundCandidate = candidatesRes.body.data.find((c: any) => c.email === candidateEmail);
  assert(Boolean(foundCandidate), 'Newly invited candidate appears in candidate roster');
  assert(foundCandidate.totalInvitations >= 1, 'Candidate invitation count tracked');

  // STEP 8: Real Analytics Overview Aggregation
  console.log('\n--- Step 8: Live PostgreSQL Analytics Aggregation (No Hardcoding) ---');
  const analyticsRes = await request('/analytics/overview', {
    headers: authHeader,
  });
  assert(analyticsRes.status === 200, 'Analytics aggregation returns status 200');
  const stats = analyticsRes.body.data.stats;
  assert(stats.totalCandidates >= 1, 'Live candidate count aggregated from database');
  assert(stats.activeAssessments >= 1, 'Live active assessments count aggregated from database');
  assert(stats.pendingInterviews >= 1, 'Pending interview invitations tracked in database');
  assert(analyticsRes.body.data.roundPassRates.length > 0, 'Round completion statistics returned');
  assert(analyticsRes.body.data.recentActivities.length > 0, 'Audit log activities returned');

  console.log('\n===============================================================');
  console.log(`PHASE 2 WORKFLOW VERIFICATION SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('===============================================================\n');

  server.close();
  process.exit(failed > 0 ? 1 : 0);
}

runPhase2WorkflowTest().catch((err) => {
  console.error('Phase 2 workflow test encountered error:', err);
  process.exit(1);
});
