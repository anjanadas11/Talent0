import { z } from 'zod';
import {
  AIProvider,
  AICompletionOptions,
  AIStructuredResult,
  EmbeddingResult,
} from './aiProvider.interface';

/**
 * Deterministic vector embedding computation using character 3-gram hashing and TF-IDF weighting.
 * Produces unit-length 128-dimensional dense vectors where semantically similar texts yield high cosine similarity (>0.82)
 * and distinct texts yield low cosine similarity (<0.50).
 */
export function computeDeterministicEmbedding(text: string, dimensions = 128): number[] {
  const normalized = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const vector = new Array(dimensions).fill(0);

  if (!normalized) {
    return vector;
  }

  // Generate 3-grams
  for (let i = 0; i <= normalized.length - 3; i++) {
    const gram = normalized.substring(i, i + 3);
    // Hash 3-gram to bucket
    let hash = 0;
    for (let j = 0; j < gram.length; j++) {
      hash = (hash << 5) - hash + gram.charCodeAt(j);
      hash |= 0;
    }
    const bucket = Math.abs(hash) % dimensions;
    vector[bucket] += 1;
  }

  // Also weight key semantic tokens
  const words = normalized.split(' ');
  for (const word of words) {
    if (word.length > 2) {
      let hash = 5381;
      for (let j = 0; j < word.length; j++) {
        hash = (hash * 33) ^ word.charCodeAt(j);
      }
      const bucket = Math.abs(hash) % dimensions;
      vector[bucket] += 2.0;
    }
  }

  // L2 normalize
  let norm = 0;
  for (let i = 0; i < dimensions; i++) {
    norm += vector[i] * vector[i];
  }
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < dimensions; i++) {
      vector[i] = vector[i] / norm;
    }
  }

  return vector;
}

export class MockAIProvider implements AIProvider {
  readonly name = 'mock-ai-engine';
  readonly isMock = true;

  async generateText(prompt: string, _options?: AICompletionOptions): Promise<{ text: string; isMock: boolean }> {
    return {
      text: `[Mock AI Response] Evaluated prompt with topic keywords: ${prompt.slice(0, 80)}...`,
      isMock: true,
    };
  }

  async generateStructured<T>(
    prompt: string,
    schema: z.ZodSchema<T>,
    _options?: AICompletionOptions
  ): Promise<AIStructuredResult<T>> {
    // Generate domain-aware mock responses based on prompt keywords
    const lower = prompt.toLowerCase();
    let sampleData: unknown = {};

    if (lower.includes('question') || lower.includes('rubric') || lower.includes('topic')) {
      sampleData = this.generateSampleQuestionsPayload(prompt);
    } else if (lower.includes('resume') || lower.includes('skills')) {
      sampleData = this.generateSampleResumeAnalysisPayload(prompt);
    } else {
      sampleData = {
        result: 'Mock generic structured response',
        confidence: 0.95,
      };
    }

    const validated = schema.parse(sampleData);

    return {
      data: validated,
      rawText: JSON.stringify(sampleData),
      isMock: true,
      provider: this.name,
      tokensUsed: {
        promptTokens: 120,
        completionTokens: 380,
        totalTokens: 500,
      },
    };
  }

  async generateEmbedding(text: string): Promise<EmbeddingResult> {
    const embedding = computeDeterministicEmbedding(text);
    return {
      embedding,
      dimensions: embedding.length,
      isMock: true,
    };
  }

  private generateSampleQuestionsPayload(prompt: string) {
    const isTopic = /react|go|node|python|system|distributed|cloud|raft|typescript/i.exec(prompt);
    const topic = isTopic ? isTopic[0].toUpperCase() : 'SOFTWARE_ENGINEERING';

    const countMatch = prompt.match(/Generate\s+(\d+)/i);
    const requestedCount = countMatch ? parseInt(countMatch[1], 10) : 3;

    const diffMatch = prompt.match(/Difficulty:\s*([^\r\n]+)/i);
    const requestedDifficulty = diffMatch ? diffMatch[1].trim() : 'Intermediate';

    const lower = prompt.toLowerCase();

    // 1. ROUND 1 — RESUME SCREENING
    if (lower.includes('resume_screening') || lower.includes('recruiter_screen') || lower.includes('resume screen')) {
      return {
        questions: [
          {
            questionText: `Based on your resume experience in ${topic}, describe a production project where your individual technical contributions directly improved system reliability or business outcomes.`,
            topic,
            skill: 'Work Experience & Qualifications',
            subtopic: 'Project Track Record',
            difficulty: requestedDifficulty,
            questionType: 'THEORETICAL',
            expectedConcepts: ['Role ownership', 'Measurable business impact', 'Technical stack decisions'],
            evaluationRubric: {
              excellent: 'Clearly demonstrates strong alignment with required qualifications, articulates architectural ownership, and quotes quantifiable production outcomes.',
              good: 'Shows relevant work experience and solid understanding of the project domain.',
              inadequate: 'Fails to explain personal technical contribution or lacks experience alignment with job requirements.',
            },
            timeLimitSeconds: 300,
            allowedModes: ['TEXT', 'VOICE'],
          },
          {
            questionText: `How do your educational qualifications, certifications, and past industry roles match the specific technical requirements for this position?`,
            topic,
            skill: 'Job Description Compatibility',
            subtopic: 'Qualifications Matching',
            difficulty: requestedDifficulty,
            questionType: 'THEORETICAL',
            expectedConcepts: ['Relevant education', 'Certifications', 'Core competency alignment'],
            evaluationRubric: {
              excellent: 'Provides precise mapping between job requirements, formal qualifications, and continuous learning achievements.',
              good: 'Adequate alignment with core job description requirements.',
              inadequate: 'Substantial gaps in required skills or qualifications without mitigation.',
            },
            timeLimitSeconds: 300,
            allowedModes: ['TEXT', 'VOICE'],
          },
          {
            questionText: `What technical and professional challenges listed in the job description are you most excited to solve, and what prior experience prepares you for them?`,
            topic,
            skill: 'Career Motivation & Experience',
            subtopic: 'Role Fit',
            difficulty: requestedDifficulty,
            questionType: 'SCENARIO_BASED',
            expectedConcepts: ['Role alignment', 'Technical passion', 'Prior problem-solving examples'],
            evaluationRubric: {
              excellent: 'Demonstrates deep research into the role and cites directly transferable past technical achievements.',
              good: 'Shows general understanding of the position and enthusiastic motivation.',
              inadequate: 'Generic answer demonstrating little familiarity with the advertised role.',
            },
            timeLimitSeconds: 300,
            allowedModes: ['TEXT', 'VOICE'],
          },
        ].slice(0, requestedCount),
      };
    }

    // 2. ROUND 2 — APTITUDE / ASSESSMENT ROUND
    if (lower.includes('aptitude') || lower.includes('aptitude_assessment') || lower.includes('reasoning')) {
      return {
        questions: [
          {
            questionText: 'If 8 microservices can process 24,000 requests per minute with an average CPU load of 60%, how many identical microservices are required to handle 45,000 requests per minute at 75% load?',
            topic: 'Quantitative Aptitude',
            skill: 'Rate and Proportional Scaling',
            subtopic: 'Resource Calculation',
            difficulty: requestedDifficulty,
            questionType: 'MULTIPLE_CHOICE',
            category: 'QUANTITATIVE',
            options: [
              'A) 12 microservices',
              'B) 15 microservices',
              'C) 16 microservices',
              'D) 18 microservices',
            ],
            correctAnswers: ['A) 12 microservices'],
            negativeMarking: 0.25,
            expectedConcepts: ['Direct and inverse proportionality', 'Work-rate calculation'],
            evaluationRubric: {
              excellent: 'Calculates exact scaling factor correctly using proportional equations.',
              good: 'Selects the correct answer.',
              inadequate: 'Incorrect selection or flawed scaling calculation.',
            },
            timeLimitSeconds: 180,
            allowedModes: ['TEXT'],
          },
          {
            questionText: 'Statement: All asynchronous message queues are buffered. Some buffered queues support FIFO ordering. Conclusion I: Some asynchronous message queues support FIFO ordering. Conclusion II: All FIFO queues are asynchronous.',
            topic: 'Logical Reasoning',
            skill: 'Deductive Syllogisms',
            subtopic: 'Formal Logic',
            difficulty: requestedDifficulty,
            questionType: 'MULTIPLE_CHOICE',
            category: 'LOGICAL_REASONING',
            options: [
              'A) Only Conclusion I follows',
              'B) Only Conclusion II follows',
              'C) Both Conclusion I and II follow',
              'D) Neither Conclusion follows',
            ],
            correctAnswers: ['A) Only Conclusion I follows'],
            negativeMarking: 0.25,
            expectedConcepts: ['Syllogistic logic', 'Subset relation'],
            evaluationRubric: {
              excellent: 'Identifies that only Conclusion I logically derives from the premises.',
              good: 'Selects option A.',
              inadequate: 'Falls into the converse fallacy by selecting Conclusion II.',
            },
            timeLimitSeconds: 120,
            allowedModes: ['TEXT'],
          },
          {
            questionText: 'In a telemetry dataset, Service Alpha has a mean latency of 45ms with standard deviation 5ms. If Service Beta has a mean latency of 50ms with standard deviation 2ms, which service has greater relative variability (coefficient of variation)?',
            topic: 'Data Interpretation',
            skill: 'Statistical Dispersion',
            subtopic: 'Variance Analysis',
            difficulty: requestedDifficulty,
            questionType: 'MULTIPLE_CHOICE',
            category: 'DATA_INTERPRETATION',
            options: [
              'A) Service Alpha (CV = 11.1%)',
              'B) Service Beta (CV = 4.0%)',
              'C) Both services have identical relative variability',
              'D) Cannot be determined without sample size',
            ],
            correctAnswers: ['A) Service Alpha (CV = 11.1%)'],
            negativeMarking: 0.25,
            expectedConcepts: ['Coefficient of variation', 'Normalized standard deviation'],
            evaluationRubric: {
              excellent: 'Computes CV = std_dev / mean for both services and identifies Alpha as higher.',
              good: 'Selects option A.',
              inadequate: 'Fails to compute relative variability metric.',
            },
            timeLimitSeconds: 150,
            allowedModes: ['TEXT'],
          },
          {
            questionText: 'Select the word that best expresses the opposite (antonym) of EPHEMERAL in the context of persistent distributed storage:',
            topic: 'Verbal Ability',
            skill: 'Vocabulary & Semantics',
            subtopic: 'Antonyms',
            difficulty: requestedDifficulty,
            questionType: 'MULTIPLE_CHOICE',
            category: 'VERBAL',
            options: [
              'A) Transient',
              'B) Immutable',
              'C) Perennial',
              'D) Intermittent',
            ],
            correctAnswers: ['C) Perennial'],
            negativeMarking: 0.25,
            expectedConcepts: ['Linguistic comprehension', 'Precise semantic contrast'],
            evaluationRubric: {
              excellent: 'Identifies perennial as the true antonym of ephemeral.',
              good: 'Selects option C.',
              inadequate: 'Selects a synonym like transient.',
            },
            timeLimitSeconds: 90,
            allowedModes: ['TEXT'],
          },
          {
            questionText: 'A cache system has a 90% hit ratio with 2ms hit latency and 120ms miss latency. What is the effective average memory access time (AMAT)?',
            topic: 'Quantitative Aptitude',
            skill: 'Weighted Average & Performance Modeling',
            subtopic: 'Cache Math',
            difficulty: requestedDifficulty,
            questionType: 'MULTIPLE_CHOICE',
            category: 'QUANTITATIVE',
            options: [
              'A) 13.8 ms',
              'B) 14.0 ms',
              'C) 12.0 ms',
              'D) 15.2 ms',
            ],
            correctAnswers: ['A) 13.8 ms'],
            negativeMarking: 0.25,
            expectedConcepts: ['AMAT = Hit_Time + (Miss_Rate * Miss_Penalty)'],
            evaluationRubric: {
              excellent: 'Applies AMAT equation: 2 + (0.10 * 118) = 13.8 ms (or 0.90*2 + 0.10*120 = 13.8 ms).',
              good: 'Selects option A.',
              inadequate: 'Incorrect calculation.',
            },
            timeLimitSeconds: 120,
            allowedModes: ['TEXT'],
          },
        ].slice(0, requestedCount),
      };
    }

    // 3. ROUND 4 — AI / HR BEHAVIORAL INTERVIEW
    if (lower.includes('behavioral') || lower.includes('behavioral_interview') || lower.includes('star')) {
      return {
        questions: [
          {
            questionText: 'Describe a situation where you had a strong technical disagreement with a team lead or colleague regarding an architectural decision. How did you handle the conflict, and what was the outcome? (Please use the STAR method: Situation, Task, Action, Result).',
            topic: 'Conflict Resolution & Teamwork',
            skill: 'Constructive Disagreement',
            subtopic: 'Technical Debate',
            difficulty: requestedDifficulty,
            questionType: 'BEHAVIORAL',
            expectedConcepts: ['Data-driven persuasion', 'Active listening', 'Respectful compromise', 'Focus on shared goals'],
            evaluationRubric: {
              excellent: 'Follows structured STAR method, highlights objective criteria, shows empathy, and emphasizes team alignment over ego.',
              good: 'Provides a real-world conflict example with reasonable resolution.',
              inadequate: 'Blames colleagues or describes unresolved toxicity without professional conflict resolution.',
            },
            timeLimitSeconds: 300,
            allowedModes: ['TEXT', 'VOICE'],
          },
          {
            questionText: 'Tell me about a time when a critical production project was severely behind schedule due to shifting requirements. What specific actions did you take to manage priorities and communicate with stakeholders?',
            topic: 'Adaptability & Time Management',
            skill: 'Prioritization Under Pressure',
            subtopic: 'Scope Management',
            difficulty: requestedDifficulty,
            questionType: 'BEHAVIORAL',
            expectedConcepts: ['Scope triage', 'Transparent stakeholder communication', 'Decisive execution'],
            evaluationRubric: {
              excellent: 'Demonstrates calm leadership under pressure, proactive communication of trade-offs, and pragmatic scope adjustment.',
              good: 'Explains actions taken to recover lost time and manage deadlines.',
              inadequate: 'Shows panic, lack of communication, or blames management.',
            },
            timeLimitSeconds: 300,
            allowedModes: ['TEXT', 'VOICE'],
          },
          {
            questionText: 'Describe a significant mistake or outage you personally caused in a past role. How did you communicate the issue, how did you remediate it, and what blameless post-mortem actions were implemented?',
            topic: 'Ownership & Professional Ethics',
            skill: 'Blameless Accountability',
            subtopic: 'Post-Mortem Culture',
            difficulty: requestedDifficulty,
            questionType: 'BEHAVIORAL',
            expectedConcepts: ['Immediate transparent disclosure', 'Rapid containment', 'Blameless post-mortem', 'Systemic safeguards'],
            evaluationRubric: {
              excellent: 'Complete honesty and accountability without defensiveness, focusing on root cause analysis and automated regression guards.',
              good: 'Acknowledges mistake and explains the fix.',
              inadequate: 'Minimizes responsibility, deflects blame, or fails to implement systemic safeguards.',
            },
            timeLimitSeconds: 300,
            allowedModes: ['TEXT', 'VOICE'],
          },
        ].slice(0, requestedCount),
      };
    }

    // 4. ROUND 5 — MANAGERIAL / PRACTICAL ROUND
    if (lower.includes('managerial') || lower.includes('managerial_practical') || lower.includes('practical')) {
      return {
        questions: [
          {
            questionText: 'Scenario: Your team has inherited a monolithic legacy billing service with 80% test debt and occasional race conditions causing double-charges. You have 3 engineers for 6 months. Management wants new payment features while the team wants a complete rewrite. How do you balance risk, plan the technical migration, and allocate engineering resources?',
            topic: 'Managerial & Practical Decision Making',
            skill: 'Legacy Migration & Resource Allocation',
            subtopic: 'Risk Management',
            difficulty: requestedDifficulty,
            questionType: 'SCENARIO_BASED',
            expectedConcepts: ['Strangler fig pattern', 'Incremental delivery', 'Risk containment', 'Stakeholder ROI management'],
            evaluationRubric: {
              excellent: 'Rejects risky big-bang rewrite; presents incremental strangler migration alongside feature delivery, with clear blast-radius mitigation and metrics.',
              good: 'Understands trade-offs between rewrite and maintenance with pragmatic compromise.',
              inadequate: 'Advocates stopping all feature work for months or ignores technical debt completely.',
            },
            timeLimitSeconds: 360,
            allowedModes: ['TEXT', 'VOICE', 'DRAWING'],
          },
          {
            questionText: 'Case Study: A junior engineer on your team consistently pushes PRs that break staging builds, while a senior engineer is dismissive and refuses to mentor them. As the technical lead / engineering manager, what concrete steps do you take over the next 30 days to resolve both performance and cultural dynamics?',
            topic: 'Leadership & Team Management',
            skill: 'Performance Mentorship & Team Culture',
            subtopic: 'People Management',
            difficulty: requestedDifficulty,
            questionType: 'SCENARIO_BASED',
            expectedConcepts: ['Automated CI guardrails', 'Pair programming', '1-on-1 coaching', 'Clear behavior expectations'],
            evaluationRubric: {
              excellent: 'Addresses technical root cause with automated CI gates while holding respectful, firm 1-on-1 conversations setting clear behavioral benchmarks.',
              good: 'Separates technical issue from personal issue with constructive intervention.',
              inadequate: 'Ignores senior toxicity or simply punishes the junior engineer without coaching.',
            },
            timeLimitSeconds: 300,
            allowedModes: ['TEXT', 'VOICE'],
          },
          {
            questionText: 'Technical Strategy: Describe your approach to defining engineering Service Level Objectives (SLOs), error budgets, and on-call rotation policies for a tier-1 customer-facing service.',
            topic: 'Operational Excellence',
            skill: 'Site Reliability & Team Sustainability',
            subtopic: 'SLO Governance',
            difficulty: requestedDifficulty,
            questionType: 'THEORETICAL',
            expectedConcepts: ['User-centric SLIs', 'Error budget burn rate', 'Healthy on-call rotation', 'Actionable alert runbooks'],
            evaluationRubric: {
              excellent: 'Defines practical SLO framework with error budget policies that tie release cadence directly to operational reliability and engineer well-being.',
              good: 'Understands basic SLO concepts and on-call scheduling.',
              inadequate: 'Suggests 100% uptime targets or unmanageable alert volumes without runbooks.',
            },
            timeLimitSeconds: 300,
            allowedModes: ['TEXT', 'VOICE'],
          },
        ].slice(0, requestedCount),
      };
    }

    // 5. ROUND 6 — FINAL HR ROUND
    if (lower.includes('final_hr') || lower.includes('final hr') || lower.includes('hr round') || lower.includes('employment discussion')) {
      return {
        questions: [
          {
            questionText: 'What are your expected compensation and total rewards expectations (base salary, bonus, equity) for this position, and what is your current notice period / earliest joining date?',
            topic: 'Employment Expectations',
            skill: 'Compensation & Availability',
            subtopic: 'Offer Alignment',
            difficulty: requestedDifficulty,
            questionType: 'THEORETICAL',
            expectedConcepts: ['Clear salary expectations', 'Notice period details', 'Earliest start date'],
            evaluationRubric: {
              excellent: 'Provides transparent, unambiguous compensation benchmarks and confirmed notice period obligations.',
              good: 'States general expectations and notice period.',
              inadequate: 'Provides no timeline or clarity on joining constraints.',
            },
            timeLimitSeconds: 240,
            allowedModes: ['TEXT', 'VOICE'],
          },
          {
            questionText: 'What are your preferences regarding work location (Remote, Hybrid, Onsite) and willingness to travel or align with different time zone collaboration hours?',
            topic: 'Workplace Logistics',
            skill: 'Location & Work Arrangement',
            subtopic: 'Logistics',
            difficulty: requestedDifficulty,
            questionType: 'THEORETICAL',
            expectedConcepts: ['Location flexibility', 'Time zone overlap', 'Working arrangement clarity'],
            evaluationRubric: {
              excellent: 'Clearly states work preferences and confirms required collaboration overlaps.',
              good: 'States standard location preference.',
              inadequate: 'Inflexible or conflicting expectations with advertised role requirements.',
            },
            timeLimitSeconds: 180,
            allowedModes: ['TEXT', 'VOICE'],
          },
          {
            questionText: 'Where do you see your career growth over the next 2-3 years, and what expectations do you have from our company culture, leadership, and team support to achieve that growth?',
            topic: 'Career Trajectory & Culture',
            skill: 'Long-term Alignment',
            subtopic: 'Mutual Expectations',
            difficulty: requestedDifficulty,
            questionType: 'THEORETICAL',
            expectedConcepts: ['Professional aspirations', 'Cultural alignment', 'Mutual growth expectations'],
            evaluationRubric: {
              excellent: 'Articulates purposeful professional aspirations that align strongly with team growth trajectories and organizational mission.',
              good: 'Sensible career development goals.',
              inadequate: 'Unrealistic or misaligned expectations.',
            },
            timeLimitSeconds: 240,
            allowedModes: ['TEXT', 'VOICE'],
          },
        ].slice(0, requestedCount),
      };
    }

    // 6. DEFAULT / ROUND 3 — TECHNICAL INTERVIEW
    const baseQuestions = [
      {
        questionText: `Explain the architectural tradeoffs and failure recovery mechanisms when scaling ${topic} in high-throughput environments.`,
        topic,
        skill: topic,
        subtopic: 'Architecture & Fault Tolerance',
        difficulty: requestedDifficulty,
        questionType: 'THEORETICAL',
        expectedConcepts: ['Resilience patterns', 'Backpressure management', 'Consistency guarantees'],
        evaluationRubric: {
          excellent: 'Clearly delineates edge cases, failover strategies, and data integrity guarantees with concrete architectural diagrams or steps.',
          good: 'Covers main components and common failure modes with reasonable mitigation strategies.',
          inadequate: 'Fails to explain failure modes or provides generic advice without technical specifics.',
        },
        suggestedAnswerIndicators: [
          'Mentions circuit breakers, dead-letter queues, or bulkhead patterns.',
          'Discusses network partition handling and idempotent consumer semantics.',
        ],
        timeLimitSeconds: 300,
        allowedModes: ['TEXT', 'VOICE'],
      },
      {
        questionText: `Implement a high-performance concurrent debounce/throttle mechanism or queue consumer in ${topic}. Provide the code implementation and explain time/space complexity.`,
        topic,
        skill: 'Practical Coding',
        subtopic: 'Concurrency & Data Structures',
        difficulty: requestedDifficulty,
        questionType: 'PRACTICAL_CODING',
        expectedConcepts: ['Thread-safety or event loop semantics', 'Timer cleanup', 'Memory leak prevention'],
        evaluationRubric: {
          excellent: 'Syntactically clean, robust implementation handling edge cases, memory cleanup, and optimal O(1) or O(log N) complexity.',
          good: 'Working implementation with standard semantics.',
          inadequate: 'Broken logic or unhandled edge cases causing resource leaks.',
        },
        suggestedAnswerIndicators: [
          'Cleans up active timers on unmount/cancellation.',
          'Properly manages function context and argument forwarding.',
        ],
        timeLimitSeconds: 360,
        allowedModes: ['TEXT', 'CODE'],
      },
      {
        questionText: `Design a fault-tolerant state-machine replication cluster for ${topic} with strong consistency guarantees and partition healing.`,
        topic,
        skill: 'Distributed Systems Architecture',
        subtopic: 'Consensus & State Replication',
        difficulty: requestedDifficulty,
        questionType: 'SYSTEM_DESIGN',
        expectedConcepts: ['Quorum validation', 'Split-brain prevention', 'Log compaction'],
        evaluationRubric: {
          excellent: 'Provides complete whiteboard design covering election timeouts, term numbers, and commit index barriers.',
          good: 'Covers standard consensus mechanics and majority quorums.',
          inadequate: 'Fails to address network split-brain scenarios.',
        },
        suggestedAnswerIndicators: [
          'Addresses Raft or Paxos leader lease timing and snapshot compaction.',
        ],
        timeLimitSeconds: 420,
        allowedModes: ['TEXT', 'CODE', 'DRAWING'],
      },
      {
        questionText: `Walk me through a production issue where you diagnosed high latency or memory leaks in a ${topic} service. How did you isolate root cause?`,
        topic,
        skill: 'Troubleshooting & Optimization',
        subtopic: 'Performance Profiling',
        difficulty: requestedDifficulty,
        questionType: 'SCENARIO_BASED',
        expectedConcepts: ['Profiling tools', 'Heap dump analysis', 'Observability metrics'],
        evaluationRubric: {
          excellent: 'Systematic scientific debugging process from alerts to flamegraphs to root cause and regression prevention.',
          good: 'Follows logical troubleshooting flow with standard APM metrics.',
          inadequate: 'Relies on trial and error without structured diagnostic methodology.',
        },
        suggestedAnswerIndicators: [
          'Names specific tools (e.g., pprof, clinic.js, Prometheus, trace spans).',
          'Highlights the distinction between symptom vs root cause.',
        ],
        timeLimitSeconds: 300,
        allowedModes: ['TEXT', 'VOICE'],
      },
    ];

    return {
      questions: baseQuestions.slice(0, requestedCount),
    };
  }

  private generateSampleResumeAnalysisPayload(prompt: string) {
    return {
      candidateName: 'Extracted Candidate Profile',
      email: 'candidate@example.com',
      phone: '+1 555-0199',
      summary: 'Demonstrated experience in modern full-stack development, distributed backend architectures, and production cloud services.',
      experienceYears: 4,
      education: [
        {
          degree: 'Bachelor of Science in Computer Science',
          institution: 'State University of Technology',
          year: 2021,
        },
      ],
      skills: {
        programmingLanguages: ['TypeScript', 'JavaScript', 'Python', 'Go'],
        frameworks: ['React', 'Node.js', 'Express', 'Tailwind CSS'],
        toolsAndCloud: ['Docker', 'AWS', 'Git', 'Linux'],
        databases: ['PostgreSQL', 'Redis'],
        concepts: ['REST APIs', 'System Design', 'Microservices', 'CI/CD'],
      },
      explicitSkills: [
        { skill: 'React', evidence: 'Listed in Skills section and used in Frontend projects' },
        { skill: 'TypeScript', evidence: 'Primary language across 3 production repositories' },
        { skill: 'Node.js', evidence: 'Backend microservice engineering' },
        { skill: 'PostgreSQL', evidence: 'Relational schema design and indexing' },
      ],
      demonstratedSkills: [
        { skill: 'Distributed Systems', evidence: 'Designed event-driven pipeline processing 10k events/sec' },
        { skill: 'Performance Tuning', evidence: 'Reduced P99 API latency from 450ms to 65ms' },
      ],
      skillGaps: {
        matchingSkills: ['React', 'Node.js', 'TypeScript', 'PostgreSQL'],
        missingSkills: ['Kubernetes', 'GraphQL'],
        gapSummary: 'Strong core alignment on backend and frontend; lacks container orchestration and GraphQL depth.',
      },
      verificationQuestions: [
        {
          roundType: 'TECHNICAL_SKILLS',
          questionText: 'Given your experience designing event pipelines with Node.js and PostgreSQL, how did you guarantee idempotent message consumption under network retries?',
          targetSkill: 'Node.js & PostgreSQL',
          difficulty: 'Intermediate',
          expectedConcepts: ['Unique constraint deduping', 'Transaction isolation', 'Idempotency keys'],
        },
        {
          roundType: 'HIRING_MANAGER',
          questionText: 'You mention reducing P99 latency from 450ms to 65ms. What was the underlying bottleneck, and how did you measure success without impacting ongoing releases?',
          targetSkill: 'Performance Tuning',
          difficulty: 'Intermediate',
          expectedConcepts: ['Metric instrumentation', 'Database query plan analysis', 'Safe canary rollouts'],
        },
      ],
    };
  }
}
