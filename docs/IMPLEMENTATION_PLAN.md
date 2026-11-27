# TALENTO - Phased Implementation Plan & Verification Matrix

This plan outlines the sequential phases to construct the TALENTO platform, matching the 8 phases specified in the project requirements.

---

## Phase 1: Architecture, Foundation & Authentication
- **Objectives**:
  - Project monorepo scaffolding (`frontend/`, `backend/`, `shared/`).
  - PostgreSQL schema and Prisma ORM configuration.
  - JWT Authentication, password hashing (Argon2/Bcrypt), role-based access control (`ADMIN`, `RECRUITER`, `CANDIDATE`).
  - Auth middleware, rate-limiting, error handling, input validation (Zod).
- **Verification Gate**:
  - `npm run build` succeeds on backend and frontend.
  - User registration, login, token refresh, and RBAC enforcement pass automated tests.
  - Unauthenticated or unauthorized requests to protected endpoints return `401`/`403`.

---

## Phase 2: Admin Dashboard & Assessment Management
- **Objectives**:
  - Admin dashboard UI with modern SaaS metrics (candidates, active assessments, average scores, charts).
  - Assessment creator wizard (Topic-based & Resume-based).
  - Assessment round configurator (order, timers, questions, weights, thresholds).
  - Candidate invitation management (unique URLs, cryptographically secure access codes, expiry, attempt limits).
- **Verification Gate**:
  - Admin can create, edit, reorder rounds, and publish assessments.
  - Candidate invitations can be created, viewed, and revoked.
  - Access codes validate correctly.

---

## Phase 3: Resume Parsing & AI Question Engine
- **Objectives**:
  - PDF/DOCX resume file parsing (extract skills, experience, education).
  - Topic-based assessment generator with structured JSON output.
  - LLM integration abstraction (OpenAI / Gemini / intelligent contextual adapter fallback).
  - Question bank with semantic fingerprinting and difficulty controls.
- **Verification Gate**:
  - Resume upload extracts structured skills.
  - Generating questions returns valid JSON conforming to rubric schemas.
  - Questions are stored with correct expected concepts and difficulty levels.

---

## Phase 4: Candidate Interview Workspace & Multi-Modal Inputs
- **Objectives**:
  - Candidate onboarding flow (Invite URL -> Access Code -> Consent -> Device check).
  - Distraction-free interview room UI.
  - Multi-modal answer inputs:
    - Text Mode with character counter.
    - Code Editor with syntax highlighting.
    - Voice Mode with Web Audio API recording, visual waveform, and STT.
    - Whiteboard Drawing Canvas with shapes, arrows, text, eraser, undo/redo, PNG snapshot.
  - Server-authoritative timer with auto-submit on expiration.
  - Autosave debouncing with visual confirmation.
- **Verification Gate**:
  - Candidate can answer via text, code, voice, and drawing.
  - Disconnecting and reconnecting preserves answer drafts.
  - Server auto-submits when time expires; client clock tampering has no effect.

---

## Phase 5: Multi-Round Flows & Question Anti-Repetition Engine
- **Objectives**:
  - Persistent candidate question history tracking.
  - Semantic duplicate detection using token hash fingerprints and variant groups.
  - Adaptive question generation (varying scenarios for identical skills across attempts).
  - Multi-round transition logic (must-pass gates, conditional continuation).
- **Verification Gate**:
  - Retaking an assessment guarantees no identical questions from prior attempts.
  - Difficulty and skill coverage remain balanced across attempts.
  - Round progression enforces pass thresholds where configured.

---

## Phase 6: Transparent AI Proctoring System
- **Objectives**:
  - MediaPipe Face Landmarker integration for gaze estimation, face absence, and multi-face detection.
  - Browser Page Visibility, Window Focus, and Fullscreen API monitoring.
  - Hardware status checks (webcam/microphone disconnect detection).
  - Timestamped incident logging with severity categorization (`LOW`, `MEDIUM`, `HIGH`).
  - Real-time proctoring status indicator and audit timeline for administrators.
- **Verification Gate**:
  - Tab switches, fullscreen exits, and face absence generate timestamped incidents.
  - Incidents are logged as review flags without automated disqualification.
  - Disclosures and consent are clearly presented to candidate.

---

## Phase 7: AI Evaluation Engine & Candidate Intelligence Profile
- **Objectives**:
  - Structured evaluation pipeline grading competencies out of 100 with verbatim evidence quotes.
  - Executive candidate profile displaying:
    - Radar chart of role-specific competencies.
    - Round-by-round score cards.
    - Strengths, weaknesses, missing concepts, training recommendations.
    - Full interview transcript with answer evidence.
    - Proctoring incident timeline.
    - Recruiter notes and final hiring decision (`HIRE`, `ADVANCE`, `HOLD`, `REJECT`).
  - Executive PDF report export.
- **Verification Gate**:
  - Evaluations validate strictly against JSON schema without vague praise.
  - Candidate profiles render radar and bar charts accurately.
  - PDF generation downloads comprehensive summary.

---

## Phase 8: Security, Optimization & Production Readiness
- **Objectives**:
  - End-to-end security audit (file upload validation, XSS prevention, rate limiting, SQL injection defense).
  - Production build optimization (Vite bundle splitting, gzip/brotli compression, lazy loading).
  - Comprehensive documentation, setup scripts, and test suite.
- **Verification Gate**:
  - All test suites pass.
  - TypeScript compilation checks pass with zero errors.
  - Production build succeeds cleanly.
