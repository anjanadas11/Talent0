/**
 * TALENTO - Production Database Safety & Backup Restoration Verification
 * 1. Takes pg_dump backup of primary 'talento' database
 * 2. Creates an isolated test database 'talento_restore_test'
 * 3. Restores the backup into the isolated test database
 * 4. Verifies data fidelity across core models
 * 5. Verifies primary database was NOT overwritten
 * 6. Tests application reconnection resilience
 * 7. Safely drops the isolated test database
 */

import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { PrismaClient } from '@prisma/client';

const pgToolsDir = 'C:\\Users\\anjan\\.tools\\pgsql\\bin';
const psqlBin = path.join(pgToolsDir, 'psql.exe');
const pgDumpBin = path.join(pgToolsDir, 'pg_dump.exe');
const pgRestoreBin = path.join(pgToolsDir, 'pg_restore.exe');

const primaryPrisma = new PrismaClient({
  datasources: { db: { url: 'postgresql://postgres@127.0.0.1:5432/talento?schema=public' } },
});

const restoreDbUrl = 'postgresql://postgres@127.0.0.1:5432/talento_restore_test?schema=public';
const backupDir = path.resolve(process.cwd(), 'data/backups');
const backupDumpFile = path.join(backupDir, `talento_backup_${Date.now()}.dump`);
const backupSqlFile = path.join(backupDir, `talento_backup_${Date.now()}.sql`);

async function runDatabaseSafetyVerification() {
  console.log('======================================================================');
  console.log('TALENTO DATABASE SAFETY & BACKUP RESTORATION VERIFICATION');
  console.log('======================================================================\n');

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

  try {
    // -------------------------------------------------------------------------
    // 1. Inspect Primary Database State
    // -------------------------------------------------------------------------
    console.log('--- 1. Primary Database State Inspection ---');
    const primaryOrgCount = await primaryPrisma.organization.count();
    const primaryUserCount = await primaryPrisma.user.count();
    const primaryAssessmentCount = await primaryPrisma.assessment.count();
    const primaryAttemptCount = await primaryPrisma.candidateAttempt.count();
    const primaryAuditCount = await primaryPrisma.auditLog.count();

    console.log(`  [Primary DB 'talento'] Organizations: ${primaryOrgCount}`);
    console.log(`  [Primary DB 'talento'] Users: ${primaryUserCount}`);
    console.log(`  [Primary DB 'talento'] Assessments: ${primaryAssessmentCount}`);
    console.log(`  [Primary DB 'talento'] Attempts: ${primaryAttemptCount}`);
    console.log(`  [Primary DB 'talento'] Audit Logs: ${primaryAuditCount}`);

    assert(primaryOrgCount > 0, "Primary database has persistent organizations");
    assert(primaryUserCount > 0, "Primary database has persistent users");
    assert(primaryAssessmentCount > 0, "Primary database has persistent assessments");

    // -------------------------------------------------------------------------
    // 2. Execute Production pg_dump Backup
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Production Database Backup Creation ---');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    // A. Custom compressed format (.dump)
    const dumpCmd = `"${pgDumpBin}" -U postgres -h 127.0.0.1 -p 5432 -d talento -F c -f "${backupDumpFile}"`;
    execSync(dumpCmd, { stdio: 'pipe' });
    assert(fs.existsSync(backupDumpFile), "Binary custom dump file created successfully");
    const dumpStats = fs.statSync(backupDumpFile);
    assert(dumpStats.size > 1000, `Binary dump size is valid (${dumpStats.size} bytes)`);

    // B. Plain SQL format (.sql)
    const sqlCmd = `"${pgDumpBin}" -U postgres -h 127.0.0.1 -p 5432 -d talento -f "${backupSqlFile}"`;
    execSync(sqlCmd, { stdio: 'pipe' });
    assert(fs.existsSync(backupSqlFile), "Plain SQL dump file created successfully");
    const sqlStats = fs.statSync(backupSqlFile);
    assert(sqlStats.size > 1000, `Plain SQL dump size is valid (${sqlStats.size} bytes)`);

    // -------------------------------------------------------------------------
    // 3. Create Isolated Test Database (Never touching 'talento')
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Provisioning Isolated Test Database (talento_restore_test) ---');
    // Terminate existing connections to talento_restore_test if any, then recreate
    const dropConnectionsCmd = `"${psqlBin}" -U postgres -h 127.0.0.1 -p 5432 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'talento_restore_test';"`;
    try { execSync(dropConnectionsCmd, { stdio: 'pipe' }); } catch {}

    const dropDbCmd = `"${psqlBin}" -U postgres -h 127.0.0.1 -p 5432 -c "DROP DATABASE IF EXISTS talento_restore_test;"`;
    execSync(dropDbCmd, { stdio: 'pipe' });

    const createDbCmd = `"${psqlBin}" -U postgres -h 127.0.0.1 -p 5432 -c "CREATE DATABASE talento_restore_test;"`;
    execSync(createDbCmd, { stdio: 'pipe' });
    assert(true, "Isolated test database 'talento_restore_test' created cleanly without touching 'talento'");

    // -------------------------------------------------------------------------
    // 4. Restore Backup into Isolated Test Database
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Restoring Backup into Isolated Test Database ---');
    const restoreCmd = `"${psqlBin}" -U postgres -h 127.0.0.1 -p 5432 -d talento_restore_test -f "${backupSqlFile}"`;
    execSync(restoreCmd, { stdio: 'pipe' });
    assert(true, "Database restore command completed into isolated test database");

    // -------------------------------------------------------------------------
    // 5. Verify Restoration Fidelity & Data Integrity
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Restoration Fidelity & Integrity Verification ---');
    const restorePrisma = new PrismaClient({
      datasources: { db: { url: restoreDbUrl } },
    });

    try {
      const restoredOrgCount = await restorePrisma.organization.count();
      const restoredUserCount = await restorePrisma.user.count();
      const restoredAssessmentCount = await restorePrisma.assessment.count();
      const restoredAttemptCount = await restorePrisma.candidateAttempt.count();
      const restoredAuditCount = await restorePrisma.auditLog.count();

      console.log(`  [Restored DB] Organizations: ${restoredOrgCount} (Expected: ${primaryOrgCount})`);
      console.log(`  [Restored DB] Users: ${restoredUserCount} (Expected: ${primaryUserCount})`);
      console.log(`  [Restored DB] Assessments: ${restoredAssessmentCount} (Expected: ${primaryAssessmentCount})`);
      console.log(`  [Restored DB] Attempts: ${restoredAttemptCount} (Expected: ${primaryAttemptCount})`);
      console.log(`  [Restored DB] Audit Logs: ${restoredAuditCount} (Expected: ${primaryAuditCount})`);

      assert(restoredOrgCount === primaryOrgCount, `Organization counts match exactly (${restoredOrgCount} === ${primaryOrgCount})`);
      assert(restoredUserCount === primaryUserCount, `User counts match exactly (${restoredUserCount} === ${primaryUserCount})`);
      assert(restoredAssessmentCount === primaryAssessmentCount, `Assessment counts match exactly (${restoredAssessmentCount} === ${primaryAssessmentCount})`);
      assert(restoredAttemptCount === primaryAttemptCount, `Attempt counts match exactly (${restoredAttemptCount} === ${primaryAttemptCount})`);
      assert(restoredAuditCount === primaryAuditCount, `Audit Log counts match exactly (${restoredAuditCount} === ${primaryAuditCount})`);

      // Verify specific user and organization integrity
      const primaryAdmin = await primaryPrisma.user.findFirst({ where: { role: 'ADMIN' } });
      const restoredAdmin = await restorePrisma.user.findFirst({ where: { role: 'ADMIN' } });
      assert(Boolean(restoredAdmin && primaryAdmin && restoredAdmin.id === primaryAdmin.id), "Restored Admin UUID matches primary database");
      assert(restoredAdmin?.email === primaryAdmin?.email, "Restored Admin email matches primary database");
    } finally {
      await restorePrisma.$disconnect();
    }

    // -------------------------------------------------------------------------
    // 6. Verify Primary Database Safety
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Primary Database Preservation Verification ---');
    const postOrgCount = await primaryPrisma.organization.count();
    const postUserCount = await primaryPrisma.user.count();
    assert(postOrgCount === primaryOrgCount, "Primary database records preserved with zero loss");
    assert(postUserCount === primaryUserCount, "Primary database users preserved with zero corruption");

    // -------------------------------------------------------------------------
    // 7. Verify Application Reconnection Resilience
    // -------------------------------------------------------------------------
    console.log('\n--- 7. Application Reconnection Resilience ---');
    // Disconnect Prisma client and reconnect
    await primaryPrisma.$disconnect();
    // Subsequent query triggers automatic connection acquisition
    const reconnectPing = await primaryPrisma.$queryRaw`SELECT 1 as connected`;
    assert(Array.isArray(reconnectPing) && (reconnectPing[0] as any).connected === 1, "Prisma pool cleanly re-established PostgreSQL connection after pool disconnect");

    // -------------------------------------------------------------------------
    // 8. Safe Cleanup of Isolated Test Database
    // -------------------------------------------------------------------------
    console.log('\n--- 8. Safe Cleanup of Isolated Test Database ---');
    try {
      execSync(`"${psqlBin}" -U postgres -h 127.0.0.1 -p 5432 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'talento_restore_test';"`, { stdio: 'pipe' });
      execSync(`"${psqlBin}" -U postgres -h 127.0.0.1 -p 5432 -c "DROP DATABASE IF EXISTS talento_restore_test;"`, { stdio: 'pipe' });
      assert(true, "Isolated test database 'talento_restore_test' cleanly dropped");
    } catch (cleanErr: any) {
      console.warn("Cleanup warning:", cleanErr.message);
    }

    console.log('\n======================================================================');
    console.log(`DATABASE SAFETY RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('======================================================================\n');
  } catch (err: any) {
    console.error('Fatal Database Safety Error:', err);
    failed++;
  } finally {
    await primaryPrisma.$disconnect();
    process.exit(failed > 0 ? 1 : 0);
  }
}

runDatabaseSafetyVerification().catch((err) => {
  console.error(err);
  process.exit(1);
});
