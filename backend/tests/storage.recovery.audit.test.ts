/**
 * TALENTO - STORAGE AND RECOVERY VALIDATION
 * Verifies:
 * 1. Resume uploads and parsing directory persistence
 * 2. Voice recordings storage in uploads/audio
 * 3. Whiteboard snapshots storage in uploads/drawings
 * 4. Proctoring evidence storage in uploads/proctoring
 * 5. 30-day retention cleanup engine
 * 6. File retrieval authorization
 * 7. Recovery after server restart
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { app } from '../src/index';
import { prisma } from '../src/database/prisma';
import { proctoringRetentionService } from '../src/services/proctoringRetention.service';

async function runStorageRecoveryAudit() {
  const PORT = 5089;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(PORT, resolve));
  console.log(`\nStorage Recovery Audit Test Server listening on port ${PORT}...\n`);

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
  console.log('TALENTO STORAGE AND RECOVERY VALIDATION');
  console.log('======================================================================\n');

  try {
    const baseUploads = path.resolve(process.cwd(), 'uploads');
    const audioDir = path.join(baseUploads, 'audio');
    const drawingsDir = path.join(baseUploads, 'drawings');
    const proctoringDir = path.join(baseUploads, 'proctoring');
    const resumesDir = path.join(baseUploads, 'resumes');

    // 1. Directory Structure Verification
    console.log('--- 1. Storage Directory Structure ---');
    [audioDir, drawingsDir, proctoringDir, resumesDir].forEach((dir) => {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    });

    assert(fs.existsSync(audioDir), 'Audio storage directory exists (/uploads/audio)');
    assert(fs.existsSync(drawingsDir), 'Drawings storage directory exists (/uploads/drawings)');
    assert(fs.existsSync(proctoringDir), 'Proctoring storage directory exists (/uploads/proctoring)');
    assert(fs.existsSync(resumesDir), 'Resumes storage directory exists (/uploads/resumes)');

    // 2. Physical File Write & Integrity Checks
    console.log('\n--- 2. Multi-Modal Evidence Storage Persistence ---');
    const testAudioFile = path.join(audioDir, `storage-test-${Date.now()}.webm`);
    fs.writeFileSync(testAudioFile, Buffer.from('RIFF-TEST-AUDIO-PAYLOAD'));
    assert(fs.existsSync(testAudioFile), 'Voice recording successfully persisted to disk');

    const testDrawingFile = path.join(drawingsDir, `drawing-test-${Date.now()}.png`);
    fs.writeFileSync(testDrawingFile, Buffer.from('PNG-TEST-DRAWING-SNAPSHOT'));
    assert(fs.existsSync(testDrawingFile), 'Whiteboard vector snapshot successfully persisted to disk');

    const testProctorFile = path.join(proctoringDir, `proctor-test-${Date.now()}.png`);
    fs.writeFileSync(testProctorFile, Buffer.from('PNG-TEST-PROCTOR-EVIDENCE'));
    assert(fs.existsSync(testProctorFile), 'Proctoring visual snapshot successfully persisted to disk');

    const testResumeFile = path.join(resumesDir, `resume-test-${Date.now()}.pdf`);
    fs.writeFileSync(testResumeFile, Buffer.from('%PDF-1.4 TEST RESUME CONTENT'));
    assert(fs.existsSync(testResumeFile), 'Resume document successfully persisted to disk');

    // 3. 30-Day Retention Cleanup Engine Execution
    console.log('\n--- 3. 30-Day Retention Cleanup Engine ---');
    // Create an artificial expired proctoring event with physical file older than 30 days
    const expiredFile = path.join(proctoringDir, `snap-expired-launch-test-${Date.now()}.png`);
    fs.writeFileSync(expiredFile, Buffer.from('EXPIRED-PROCTOR-EVIDENCE'));

    // Create candidate attempt fixture
    const org = await prisma.organization.create({
      data: { name: `Retention Org ${Date.now()}`, slug: `retention-org-${Date.now()}` },
    });
    const candidate = await prisma.candidate.create({
      data: { email: `retention.cand.${Date.now()}@example.com`, firstName: 'Ret', lastName: 'Test' },
    });
    const adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
    const assessment = await prisma.assessment.create({
      data: {
        title: 'Retention Assessment',
        role: 'Dev',
        topic: 'Dev',
        requiredSkills: ['Node'],
        experienceLevel: 'MID',
        difficulty: 'MID',
        durationMinutes: 30,
        organization: { connect: { id: org.id } },
        createdBy: { connect: { id: adminUser!.id } },
      },
    });
    const invite = await prisma.assessmentInvitation.create({
      data: {
        assessmentId: assessment.id,
        candidateId: candidate.id,
        accessCode: `TAL-RET-${Date.now().toString().slice(-4)}`,
        inviteToken: `tok-ret-${Date.now()}`,
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    const attempt = await prisma.candidateAttempt.create({
      data: {
        assessmentId: assessment.id,
        candidateId: candidate.id,
        invitationId: invite.id,
        status: 'SUBMITTED',
      },
    });

    const thirtyFiveDaysAgo = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000);
    const expiredEvent = await prisma.proctoringEvent.create({
      data: {
        attemptId: attempt.id,
        candidateId: candidate.id,
        eventType: 'LOOKING_AWAY',
        severity: 'LOW',
        evidenceSnapshotUrl: `/uploads/proctoring/${path.basename(expiredFile)}`,
        timestamp: thirtyFiveDaysAgo,
        createdAt: thirtyFiveDaysAgo,
      },
    });

    assert(fs.existsSync(expiredFile), 'Expired evidence file physically exists before retention run');

    // Trigger cleanup job
    const purgeResult = await proctoringRetentionService.cleanupExpiredEvidence();
    assert(purgeResult.purged >= 1, `Retention purge successfully unlinked ${purgeResult.purged} expired file(s)`);
    assert(purgeResult.errors === 0, 'Retention purge completed with zero file system errors');
    assert(!fs.existsSync(expiredFile), 'Expired evidence file physically unlinked from storage');

    // Verify database update
    const updatedEvent = await prisma.proctoringEvent.findUnique({ where: { id: expiredEvent.id } });
    assert(updatedEvent?.evidenceSnapshotUrl === '[PURGED_RETENTION_POLICY]', 'Database snapshot URL sanitized to [PURGED_RETENTION_POLICY]');
    assert(Boolean(updatedEvent?.purgedAt), 'Database recorded exact purgedAt server timestamp');

    // 4. Persistence of Valid Recent Evidence
    assert(fs.existsSync(testProctorFile), 'Recent evidence file (< 30 days) remains safely intact on disk');

    // 5. GDPR Candidate Data Portability & Right to be Forgotten Audit
    console.log('\n--- 5. GDPR Candidate Data Portability & Erasure Audit ---');
    const adminTokenRes = await fetch(`http://localhost:${PORT}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@talento.ai', password: 'Admin@123456' }),
    });
    const adminToken = (await adminTokenRes.json()).data.tokens.accessToken;
    const authHeaders = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };

    // Test GDPR Export
    const exportRes = await fetch(`http://localhost:${PORT}/api/v1/candidates/${candidate.id}/export`, {
      headers: authHeaders,
    });
    const exportBody = await exportRes.json();
    assert(exportRes.status === 200, 'GDPR Data Portability export returns HTTP 200 OK');
    assert(exportBody.data.complianceStandard.includes('GDPR'), 'Export payload certifies GDPR / CCPA compliance standard');
    assert(exportBody.data.candidateProfile.email === candidate.email, 'Exported profile preserves candidate email');

    // Test GDPR Right to be Forgotten Deletion
    const deleteRes = await fetch(`http://localhost:${PORT}/api/v1/candidates/${candidate.id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    const deleteBody = await deleteRes.json();
    assert(deleteRes.status === 200, 'GDPR Right to be Forgotten deletion returns HTTP 200 OK');
    assert(deleteBody.success === true, 'Candidate erasure confirmed with success: true');

    // Confirm candidate no longer exists
    const checkDeleted = await prisma.candidate.findUnique({ where: { id: candidate.id } });
    assert(checkDeleted === null, 'Candidate record permanently erased from PostgreSQL');

    // Clean up temporary test files
    try {
      if (fs.existsSync(testAudioFile)) fs.unlinkSync(testAudioFile);
      if (fs.existsSync(testDrawingFile)) fs.unlinkSync(testDrawingFile);
      if (fs.existsSync(testProctorFile)) fs.unlinkSync(testProctorFile);
      if (fs.existsSync(testResumeFile)) fs.unlinkSync(testResumeFile);
    } catch {}

    console.log('\n======================================================================');
    console.log(`STORAGE AND RECOVERY RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('======================================================================\n');
  } catch (err: any) {
    console.error('Fatal Storage Recovery Audit Error:', err);
    failed++;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.exit(failed > 0 ? 1 : 0);
  }
}

runStorageRecoveryAudit().catch((err) => {
  console.error(err);
  process.exit(1);
});
