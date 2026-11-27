import { prisma } from './prisma';
import { hashPassword } from '../utils/hash';
import {
  UserRole,
  AssessmentStatus,
  RoundType,
  QuestionType,
  AttemptStatus,
} from '@talento/shared';

export async function seedDatabase() {
  if (process.env.NODE_ENV === 'production') {
    console.log('[Seed] Production mode active: Validating enterprise administrator accounts...');

    const adminEmail = process.env.ADMIN_EMAIL?.trim();
    const adminPassword = process.env.ADMIN_PASSWORD?.trim();

    if (adminPassword) {
      // Password strength validation
      const hasLength = adminPassword.length >= 12;
      const hasUpper = /[A-Z]/.test(adminPassword);
      const hasLower = /[a-z]/.test(adminPassword);
      const hasNumber = /[0-9]/.test(adminPassword);
      const hasSpecial = /[^A-Za-z0-9]/.test(adminPassword);

      if (!hasLength || !hasUpper || !hasLower || !hasNumber || !hasSpecial) {
        throw new Error('[Seed] FATAL: Production ADMIN_PASSWORD does not meet enterprise complexity requirements (Minimum 12 characters, uppercase, lowercase, numbers, and special characters).');
      }
    }

    const adminCount = await prisma.user.count({ where: { role: UserRole.ADMIN } });
    if (adminCount > 0) {
      console.log(`[Seed] Production: Existing administrator accounts verified (${adminCount} found).`);
      return;
    }

    if (!adminEmail || !adminPassword) {
      console.warn('⚠️ [Seed] Production initial setup: No administrator exists. Provide ADMIN_EMAIL and ADMIN_PASSWORD environment variables to bootstrap initial admin account.');
      return;
    }

    const org = await prisma.organization.upsert({
      where: { slug: 'talento-hq' },
      update: {},
      create: {
        name: 'Talento Enterprise HQ',
        slug: 'talento-hq',
        domain: 'talento.ai',
      },
    });

    const passwordHash = await hashPassword(adminPassword);
    const bootstrapAdmin = await prisma.user.create({
      data: {
        email: adminEmail.toLowerCase(),
        passwordHash,
        firstName: 'System',
        lastName: 'Administrator',
        role: UserRole.ADMIN,
        organizationId: org.id,
        isActive: true,
      },
    });

    console.log(`🚀 [Seed] Successfully bootstrapped initial production administrator: ${bootstrapAdmin.email}`);
    return;
  }
  console.log('Seeding PostgreSQL database via Prisma Client...');

  // 1. Organization
  const org = await prisma.organization.upsert({
    where: { slug: 'talento-hq' },
    update: {},
    create: {
      name: 'Talento Enterprise HQ',
      slug: 'talento-hq',
      domain: 'talento.ai',
      settings: {
        proctoringPolicy: {
          enforceFullscreen: true,
          gazeThresholdSec: 5,
          maxLookawayCount: 10,
        },
      },
    },
  });
  console.log(`[PostgreSQL] Organization: ${org.name} (${org.id})`);

  // 2. Admin User
  const adminPasswordHash = await hashPassword('Admin@123456');
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@talento.ai' },
    update: { passwordHash: adminPasswordHash },
    create: {
      email: 'admin@talento.ai',
      passwordHash: adminPasswordHash,
      firstName: 'System',
      lastName: 'Administrator',
      role: UserRole.ADMIN,
      organizationId: org.id,
      isActive: true,
    },
  });
  console.log(`[PostgreSQL] Admin User: ${adminUser.email}`);

  // 3. Recruiter User
  const recruiterPasswordHash = await hashPassword('Recruiter@123456');
  const recruiterUser = await prisma.user.upsert({
    where: { email: 'recruiter@talento.ai' },
    update: { passwordHash: recruiterPasswordHash },
    create: {
      email: 'recruiter@talento.ai',
      passwordHash: recruiterPasswordHash,
      firstName: 'Sarah',
      lastName: 'Recruiter',
      role: UserRole.RECRUITER,
      organizationId: org.id,
      isActive: true,
    },
  });

  await prisma.recruiter.upsert({
    where: { userId: recruiterUser.id },
    update: {},
    create: {
      userId: recruiterUser.id,
      organizationId: org.id,
      department: 'Engineering Talent Acquisition',
      title: 'Senior Technical Recruiter',
      permissions: { canInvite: true, canEvaluate: true },
    },
  });
  console.log(`[PostgreSQL] Recruiter User: ${recruiterUser.email}`);

  // 4. Sample Assessment
  const assessmentTitle = 'Senior Full-Stack React & Node.js Engineer';
  let assessment = await prisma.assessment.findFirst({
    where: { title: assessmentTitle, organizationId: org.id },
  });

  if (!assessment) {
    assessment = await prisma.assessment.create({
      data: {
        organizationId: org.id,
        createdById: adminUser.id,
        title: assessmentTitle,
        role: 'Full-Stack Software Engineer',
        topic: 'React.js, Node.js, System Architecture & State Management',
        jobDescription:
          'Seeking an experienced Full-Stack Engineer capable of architecting scalable web applications, designing APIs, and leading technical discussions.',
        requiredSkills: ['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'WebSockets', 'Canvas API'],
        experienceLevel: 'Senior',
        difficulty: 'Advanced',
        durationMinutes: 60,
        totalRounds: 6,
        status: AssessmentStatus.PUBLISHED,
      },
    });

    // 6 Configured Standard Rounds
    const roundConfigs = [
      {
        order: 1,
        type: RoundType.RESUME_SCREENING,
        title: 'Resume Screening',
        desc: 'Candidate educational qualifications, professional background, and JD alignment.',
        timer: 15,
        count: 3,
        weight: 15,
        pass: 65,
        modes: ['TEXT', 'VOICE'],
      },
      {
        order: 2,
        type: RoundType.APTITUDE_ASSESSMENT,
        title: 'Aptitude / Assessment Round',
        desc: 'Logical reasoning, quantitative calculations, and verbal comprehension.',
        timer: 20,
        count: 5,
        weight: 15,
        pass: 70,
        modes: ['TEXT'],
      },
      {
        order: 3,
        type: RoundType.TECHNICAL_INTERVIEW,
        title: 'Technical Implementation & System Architecture',
        desc: 'Deep technical coding, algorithms, async concurrency, and whiteboard system design.',
        timer: 30,
        count: 4,
        weight: 25,
        pass: 70,
        modes: ['TEXT', 'CODE', 'DRAWING'],
      },
      {
        order: 4,
        type: RoundType.BEHAVIORAL_INTERVIEW,
        title: 'AI / HR Behavioral Interview',
        desc: 'STAR-based conversational interview evaluating communication and teamwork.',
        timer: 20,
        count: 3,
        weight: 15,
        pass: 70,
        modes: ['TEXT', 'VOICE'],
      },
      {
        order: 5,
        type: RoundType.MANAGERIAL_PRACTICAL,
        title: 'Managerial / Practical Round',
        desc: 'Real-world scenarios, leadership, technical decision-making, and risk management.',
        timer: 25,
        count: 3,
        weight: 15,
        pass: 70,
        modes: ['TEXT', 'VOICE', 'DRAWING'],
      },
      {
        order: 6,
        type: RoundType.FINAL_HR,
        title: 'Final HR Round',
        desc: 'Employment expectations, compensation details, availability, and notice period.',
        timer: 15,
        count: 3,
        weight: 15,
        pass: 60,
        modes: ['TEXT', 'VOICE'],
      },
    ];

    for (const r of roundConfigs) {
      const round = await prisma.assessmentRound.create({
        data: {
          assessmentId: assessment.id,
          roundOrder: r.order,
          roundType: r.type,
          title: r.title,
          description: r.desc,
          timerMinutes: r.timer,
          questionCount: r.count,
          passingScore: r.pass,
          weight: r.weight,
          isMandatory: true,
          mustPassToContinue: false,
          allowedAnswerModes: r.modes,
        },
      });

      if (r.type === RoundType.TECHNICAL_SKILLS) {
        await prisma.assessmentQuestion.create({
          data: {
            assessmentId: assessment.id,
            roundId: round.id,
            questionText:
              'Explain how React 18 Concurrent Mode and Suspense work under the hood. How does React prioritize user interactions over expensive re-renders?',
            topic: 'React Internals',
            skill: 'React.js',
            subtopic: 'Concurrent Features & Fiber Architecture',
            difficulty: 'Advanced',
            questionType: QuestionType.THEORETICAL,
            expectedConcepts: ['Fiber Reconciler', 'Lanes priority model', 'startTransition', 'Interruptible rendering'],
            semanticFingerprint: 'react-concurrent-rendering-fiber-lanes-v1',
            allowedModes: ['TEXT', 'VOICE'],
            timeLimitSeconds: 360,
          },
        });

        await prisma.assessmentQuestion.create({
          data: {
            assessmentId: assessment.id,
            roundId: round.id,
            questionText:
              'Architect a real-time collaborative canvas application (similar to Figma or Excalidraw) with high-frequency pointer synchronization. Draw the architecture diagram and explain conflict resolution.',
            topic: 'System Design',
            skill: 'Architecture & WebSockets',
            subtopic: 'Real-time Canvas & CRDTs',
            difficulty: 'Advanced',
            questionType: QuestionType.SYSTEM_DESIGN,
            expectedConcepts: ['WebSockets / WebRTC', 'CRDTs or Operational Transformation', 'Client-side prediction', 'Binary serialization'],
            semanticFingerprint: 'collaborative-canvas-system-design-v1',
            allowedModes: ['DRAWING', 'TEXT'],
            timeLimitSeconds: 600,
          },
        });
      }
    }
    console.log(`[PostgreSQL] Assessment created: ${assessment.title} (${assessment.id})`);
  }

  // 5. Candidate & Invitation
  const candidate = await prisma.candidate.upsert({
    where: { email: 'candidate@example.com' },
    update: {},
    create: {
      email: 'candidate@example.com',
      firstName: 'Alex',
      lastName: 'Morgan',
      phone: '+1 555-0199',
      parsedSkills: ['React', 'TypeScript', 'Node.js', 'Redux', 'PostgreSQL'],
      experienceYears: 5.5,
    },
  });

  await prisma.assessmentInvitation.upsert({
    where: { inviteToken: 'demo-invite-token-alex-2026' },
    update: {},
    create: {
      assessmentId: assessment.id,
      candidateId: candidate.id,
      inviteToken: 'demo-invite-token-alex-2026',
      accessCode: 'TALENTO-2026',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      maxAttempts: 2,
      attemptsUsed: 0,
      status: AttemptStatus.INVITED,
    },
  });
  console.log(`[PostgreSQL] Invitation: code TALENTO-2026 for ${candidate.email}`);

  console.log('PostgreSQL database seeding completed successfully.');
}

if (require.main === module) {
  seedDatabase()
    .then(() => prisma.$disconnect())
    .catch(async (e) => {
      console.error(e);
      await prisma.$disconnect();
      process.exit(1);
    });
}
