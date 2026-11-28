import http from 'http';
import { app } from '../src/index';
import { prisma } from '../src/database/prisma';
import { ENV } from '../src/config/env';

async function runTests() {
  // --- Fail-Fast Database Isolation Guard ---
  // Verify that the resolved Prisma database is 'talento_test' before any test requests or database operations run.
  let activeDb: string | undefined;
  try {
    const dbInfo = await prisma.$queryRawUnsafe<{ db_name: string }[]>(
      'SELECT current_database() as db_name'
    );
    activeDb = dbInfo[0]?.db_name;
  } catch (err: any) {
    console.error(`\n❌ CRITICAL: Unable to verify active database via Prisma: ${err.message}`);
    process.exit(1);
  }

  if (activeDb !== 'talento_test' || !ENV.DATABASE_URL.includes('talento_test')) {
    console.error(`\n======================================================================`);
    console.error(`❌ CRITICAL DATABASE SAFETY ERROR: Test database isolation check failed!`);
    console.error(`   Prisma resolved to database: '${activeDb}'`);
    console.error(`   Configured database URL does not point to the isolated test database.`);
    console.error(`   Tests MUST strictly execute against 'talento_test'.`);
    console.error(`   Aborting execution immediately to protect database integrity.`);
    console.error(`======================================================================\n`);
    await prisma.$disconnect();
    process.exit(1);
  }

  console.log(`🔒 Test Database Isolation Guard: Connected to '${activeDb}'. Safe to proceed.`);

  let server: http.Server | undefined;
  let passed = 0;
  let failed = 0;

  try {
    server = http.createServer(app);
    await new Promise<void>((resolve) => server!.listen(5099, resolve));
    console.log('Test Server listening on port 5099...');

    const baseUrl = 'http://localhost:5099/api/v1';

    async function request(path: string, options: RequestInit = {}) {
      const res = await fetch(`${baseUrl}${path}`, {
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
        ...options,
      });
      const body = await res.json();
      return { status: res.status, body };
    }

    function assert(condition: boolean, desc: string) {
      if (condition) {
        console.log(`  ✅ PASS: ${desc}`);
        passed++;
      } else {
        console.error(`  ❌ FAIL: ${desc}`);
        failed++;
      }
    }

  console.log('\n--- 1. Testing Health Endpoint ---');
  const health = await request('/health');
  assert(health.status === 200, 'Health check returns status 200');
  assert(health.body.data.platform === 'TALENTO', 'Health payload returns platform TALENTO');

  console.log('\n--- 2. Testing Login with Seeded Admin ---');
  const loginRes = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@talento.ai', password: 'Admin@123456' }),
  });
  assert(loginRes.status === 200, 'Admin login returns status 200');
  assert(loginRes.body.data.user.role === 'ADMIN', 'Admin user role is ADMIN');
  assert(Boolean(loginRes.body.data.tokens.accessToken), 'Access token received');

  const adminToken = loginRes.body.data.tokens.accessToken;

  console.log('\n--- 3. Testing Protected /auth/me with Token ---');
  const meRes = await request('/auth/me', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(meRes.status === 200, '/auth/me returns status 200');
  assert(meRes.body.data.user.email === 'admin@talento.ai', 'Profile email matches admin');

  console.log('\n--- 4. Testing Protected /auth/me without Token (Auth Check) ---');
  const unauthRes = await request('/auth/me');
  assert(unauthRes.status === 401, 'Unauthorized request returns status 401');
  assert(unauthRes.body.success === false, 'Unauthorized request success is false');

  console.log('\n--- 5. Testing Registration of New User ---');
  const regEmail = `test.recruiter.${Date.now()}@company.com`;
  const regRes = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: regEmail,
      password: 'SecurePassword123!',
      firstName: 'Emily',
      lastName: 'Candidate',
      organizationName: 'Acme Technologies',
    }),
  });
  assert(regRes.status === 201, 'Registration returns status 201');
  assert(regRes.body.data.user.email === regEmail, 'Registered email matches');
  assert(Boolean(regRes.body.data.tokens.accessToken), 'New user access token received');

  console.log('\n--- 6. Testing Invalid Password ---');
  const badLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@talento.ai', password: 'WrongPassword!' }),
  });
  assert(badLogin.status === 401, 'Invalid password returns status 401');

  console.log('\n--- 7. Testing Account Lockout After 5 Failed Attempts ---');
  const targetEmail = `lockout.test.${Date.now()}@company.com`;
  await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: targetEmail,
      password: 'CorrectPassword123!',
      firstName: 'Lockout',
      lastName: 'Target',
      organizationName: 'Lockout Org',
    }),
  });

  // Attempt 1 to 4 should return 401
  for (let i = 1; i <= 4; i++) {
    const res = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: targetEmail, password: `WrongAttempt${i}!` }),
    });
    assert(res.status === 401, `Failed attempt ${i} returns 401 with remaining warning`);
  }

  // Attempt 5 should trigger account lockout (423)
  const fifthAttempt = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: targetEmail, password: 'WrongAttempt5!' }),
  });
  assert(fifthAttempt.status === 423, '5th consecutive failed attempt triggers account lockout with status 423');
  assert(fifthAttempt.body.error.includes('Account locked'), 'Lockout error message returned');

  // During lockout, even correct password must be rejected with 423
  const lockedAttemptCorrectPassword = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: targetEmail, password: 'CorrectPassword123!' }),
  });
  assert(lockedAttemptCorrectPassword.status === 423, 'Correct password during active lockout returns HTTP 423 Locked');

  console.log(`\n========================================`);
  console.log(`Test Summary: ${passed} Passed, ${failed} Failed`);
  console.log(`========================================\n`);
  } finally {
    if (server && server.listening) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    await prisma.$disconnect();
  }

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Test run failed:', err);
  process.exit(1);
});
