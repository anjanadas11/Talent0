# TALENTO - Database Schema & Entity Relational Specification

This document details the normalized relational database architecture for TALENTO, implemented in PostgreSQL via Prisma ORM.

## 1. Entity Relational Architecture Summary

The schema encompasses 21 normalized models designed for high-concurrency interview streaming, immutable audit logging, and intelligent question variation tracking:

| # | Entity | Table Name | Purpose |
|---|---|---|---|
| 1 | Organization | `organizations` | Multi-tenant tenant boundary, domain routing & policies |
| 2 | User | `users` | Identity management, credentials & RBAC (`ADMIN`, `RECRUITER`, `CANDIDATE`) |
| 3 | Recruiter | `recruiters` | Organizational profile & department scopes |
| 4 | Candidate | `candidates` | Candidate profile, parsed resume metadata, historical tracking |
| 5 | Assessment | `assessments` | Job assessment blueprint (topic/resume, experience, duration) |
| 6 | AssessmentInvitation | `assessment_invitations` | Unique signed invitation tokens, access codes, attempt limits |
| 7 | AssessmentRound | `assessment_rounds` | Ordered rounds (Recruiter Screen, Technical, Panel, etc.) with timers & weights |
| 8 | AssessmentQuestion | `assessment_questions` | Structured questions with expected concepts, rubrics & fingerprints |
| 9 | QuestionVariant | `question_variants` | Semantic family grouping questions that test identical core skills |
| 10 | QuestionHistory | `question_history` | Persistent memory of every question asked to a candidate |
| 11 | CandidateAttempt | `candidate_attempts` | Formal assessment sitting, overall scores, proctoring aggregates |
| 12 | InterviewSession | `interview_sessions` | Server-authoritative round session with cryptographic deadline |
| 13 | InterviewMessage | `interview_messages` | Full chronological transcript of AI interviewer and candidate dialog |
| 14 | CandidateAnswer | `candidate_answers` | Multi-modal answer storage (Text, Code, Audio URL, STT transcript) |
| 15 | CandidateDrawing | `candidate_drawings` | Whiteboard vector paths JSON & high-resolution PNG snapshots |
| 16 | CompetencyRubric | `competency_rubrics` | Objective grading criteria, scoring bands and weights |
| 17 | EvaluationResult | `evaluation_results` | Structured AI round appraisal (Scores, Strengths, Missing Concepts) |
| 18 | CompetencyScore | `competency_scores` | Granular competency breakdown with verbatim evidence quotes |
| 19 | ProctoringEvent | `proctoring_events` | Timestamped incident logs (Gaze, Tab Switch, Multi-face) |
| 20 | RecruiterNote | `recruiter_notes` | Human reviewer evaluations, interview ratings & hiring decisions |
| 21 | AuditLog | `audit_logs` | Immutable compliance trail of sensitive administrative actions |

---

## 2. Key Relational Subsystems

### 2.1 Question Intelligence & Anti-Repetition Subsystem
```
[Candidate] 1 ──── * [QuestionHistory] * ──── 1 [QuestionVariant]
                            │                          │
                            ▼                          ▼
                  [AssessmentQuestion] 1 ─────── * [CandidateAnswer]
```
- **Duplicate Prevention**: Before generating or assigning questions for a candidate attempt, the server queries `question_history` by `(candidateId, variantGroupId)` and `(candidateId, semanticFingerprint)`.
- If a candidate previously encountered a question in `variantGroupId`, the engine excludes that variant group or selects an alternate scenario testing the same skill at the required difficulty.

### 2.2 Server-Authoritative Session & Anti-Tampering Subsystem
```
[AssessmentInvitation] 1 ─── * [CandidateAttempt] 1 ─── * [InterviewSession]
                                                                │
                                    ┌───────────────────────────┴───────────────────────────┐
                                    ▼                                                       ▼
                          [InterviewMessage] (Transcript)                         [CandidateAnswer]
                                                                                            │
                                                                                            ▼
                                                                                   [CandidateDrawing]
```
- `expiresAt` is calculated and persisted at the moment a session transitions to `ACTIVE`.
- No client-side parameter can extend `expiresAt`. Any payload arriving at `now() > expiresAt` is automatically rejected or marked with a late-penalty flag.

### 2.3 Transparent Proctoring & Review Pipeline
```
[CandidateAttempt] 1 ──── * [ProctoringEvent]
```
- Categorizes incident types: `TAB_SWITCH`, `WINDOW_BLUR`, `FULLSCREEN_EXIT`, `FACE_NOT_DETECTED`, `MULTIPLE_FACES`, `LOOKING_AWAY`, `WEBCAM_DISCONNECTED`, `MIC_DISCONNECTED`.
- Incidents store `durationMs` and `severity`.
- In line with privacy regulations, recordings and snapshots adhere to configurable retention policies specified in `Organization.settings`.

---

## 3. Database Constraints and Indexing Strategy

- **Unique Constraints**:
  - `organizations.slug`
  - `users.email`
  - `candidates.email`
  - `assessment_invitations.inviteToken`
  - `assessment_invitations.accessCode`
  - `(assessmentId, roundOrder)` on `assessment_rounds`
  - `(sessionId, questionId)` on `candidate_answers`
  - `(attemptId, roundId)` on `evaluation_results`
- **Performance Indexes**:
  - `users(email)`, `users(organizationId)`
  - `assessment_questions(semanticFingerprint)`, `assessment_questions(roundId)`
  - `question_history(candidateId, questionId)`, `question_history(candidateId, variantGroupId)`
  - `proctoring_events(attemptId, severity)`
  - `audit_logs(organizationId, timestamp)`
