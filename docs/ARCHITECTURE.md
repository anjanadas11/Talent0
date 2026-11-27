# TALENTO - Architecture Design Document
**AI-Powered Interview, Assessment & Candidate Intelligence Platform**
*Version: 1.0.0-PROD | Security Level: Enterprise Tier 1*

---

## 1. Executive System Overview

Talento is an enterprise-grade recruitment and candidate evaluation engine designed to conduct autonomous, adaptive, multi-modal interviews (Text, Code, Voice, Interactive Whiteboard) paired with consent-driven proctoring and auditable AI evaluations.

```
                      +---------------------------------------+
                      |       Clients (Web Browser)           |
                      |  - Admin / Recruiter Dashboard (SaaS) |
                      |  - Candidate Workspace (Focus-Mode)   |
                      +-------------------+-------------------+
                                          |
                                          | HTTPS / WSS
                                          v
                      +---------------------------------------+
                      |       API Gateway / Reverse Proxy     |
                      |  - Rate Limiting (Redis / Memory)     |
                      |  - CORS & Security Headers (Helmet)   |
                      |  - SSL Termination                    |
                      +-------------------+-------------------+
                                          |
                      +-------------------+-------------------+
                      |         Node.js / Express Backend     |
                      |  - Auth Middleware (JWT + RBAC)       |
                      |  - Session Authority & Anti-Tamper    |
                      |  - Socket.IO Real-time Handler        |
                      |  - Question Intelligence Engine       |
                      |  - AI Engine (LLM / STT / TTS)        |
                      |  - Proctoring Event Ingestion         |
                      |  - Scoring & Evaluation Pipeline      |
                      +-------+-----------------------+-------+
                              |                       |
            +-----------------+-----+           +-----+-----------------+
            |   Data & Cache Layer  |           | External Services     |
            | - PostgreSQL (Prisma) |           | - OpenAI / Gemini API |
            | - Redis Store         |           | - AWS S3 / Local Disk |
            | - Vector / Semantic   |           | - Speech-to-Text      |
            |   Fingerprints        |           | - Text-to-Speech      |
            +-----------------------+           +-----------------------+
```

---

## 2. Core Architectural Pillars

### 2.1 Multi-Modal Candidate Workspace
- **Answer Input Modes**:
  1. **Text & Rich Code Editor**: Monospace coding sandbox with syntax highlight and keystroke buffer.
  2. **Voice Mode**: Native Web Audio API recording, real-time waveform visualization, chunked audio upload, automated server-side STT, and contextual audio playback.
  3. **Interactive Whiteboard / Drawing Mode**: Canvas-based SVG/Bitmap vector drawing tools (pen, lines, rectangles, circles, arrows, eraser, text annotations, undo/redo stack) with serialized JSON and PNG snapshot export.
- **Server-Authoritative Session Authority**:
  - Timers run on the server with deterministic deadlines (`expiresAt`).
  - Client sends periodic heartbeats; browser timer is purely visual.
  - Automatic submission occurs when `now() >= expiresAt`, even if candidate disconnects.
  - State recovery allows candidate to reconnect within deadline without losing answers.

### 2.2 Question Intelligence Engine (Anti-Repetition & Adaptive Selection)
- Maintains persistent candidate attempt and question history across the organization.
- Computes **Semantic Fingerprints** using lightweight token/embedding hashes to detect duplicate or near-duplicate questions.
- Groups questions into **Variant Groups** (same skill/concept, different real-world scenarios).
- Enforces configurable **cooldown periods**, **attempt limits**, and **topic coverage balancing**.
- Dynamically adapts subsequent questions based on candidate's demonstrated performance.

### 2.3 Transparent, Consent-Based Proctoring Architecture
- **In-Browser Sensors**:
  - MediaPipe Face Landmarker for 468 3D facial landmarks: calculates eye gaze direction, head pose (pitch, yaw, roll), multiple faces, and face absence.
  - Browser Page Visibility API (`visibilitychange`), Window Focus API (`blur`), and Fullscreen API (`fullscreenchange`).
  - Device media tracking (webcam and microphone connect/disconnect events).
- **Incident Engine**:
  - Logs timestamped events with severity tiers: `LOW` (temporary glance away), `MEDIUM` (fullscreen exit / tab switch), `HIGH` (multiple faces detected / persistent absence).
  - All automated flags are treated as **review items**, not automatic disqualifications, supporting reasonable human review and accommodations.

### 2.4 AI Evaluation & Scoring Pipeline
- **Evaluation Criteria**: Technical Knowledge, Logical Reasoning, Practical Implementation, Communication Quality, Problem-Solving, and Role-Specific Competencies.
- **Rubric-Driven**: Evaluates against administrator-defined competency rubrics.
- **Evidence-Backed**: Every sub-score (0-100) must cite direct excerpts from candidate answers; vague praise is rejected by schema validation.
- **Private by Default**: Evaluations remain hidden until authorized recruiters/admins release them.

### 2.5 Security, Privacy & Role-Based Access Control (RBAC)
- 3 Roles: `ADMIN`, `RECRUITER`, `CANDIDATE`.
- Password security via Argon2 / Bcrypt with salt.
- JWT Access Tokens (short-lived) + Refresh Token rotation.
- Candidate Access via single-use signed tokens or cryptographically secure access codes.
- Strict authorization middleware on every backend endpoint.
- Zero plaintext API keys or credentials; all secrets stored in environment variables.

---

## 3. High-Level Data Flow

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin/Recruiter
    actor Cand as Candidate
    participant API as Talento API
    participant DB as PostgreSQL (Prisma)
    participant AI as AI Engine (LLM/STT)
    participant WS as Socket.IO (Proctor/Live)

    Admin->>API: Create Assessment (Resume or Topic)
    API->>AI: Generate Questions with Variant Groups & Rubrics
    AI-->>API: Structured Questions JSON
    API->>DB: Save Assessment, Rounds, Questions
    Admin->>API: Publish Assessment & Generate Invite Link
    API->>DB: Create Invitation Token & Access Code
    
    Cand->>API: Open Invite URL & Verify Identity
    API->>DB: Validate Token, Check Expiry & Attempt Limits
    Cand->>API: Consent to Proctoring & Run Device Check
    Cand->>API: Start Round 1
    API->>DB: Create Attempt & Session (Server Deadline set)
    
    loop Each Question in Round
        API->>WS: Deliver Question
        WS->>Cand: Display Question + Start Visual Timer
        Cand->>WS: Submit Answer (Text / Code / Voice / Drawing)
        Cand->>WS: Stream Proctoring Heartbeat & Landmarker Flags
        WS->>DB: Save Answer Draft & Log Review Flags
        Cand->>API: Confirm Question Submission
    end
    
    Cand->>API: Submit Round / Final Assessment
    API->>DB: Mark Attempt Submitted
    API->>AI: Evaluate Answers against Competency Rubrics
    AI-->>API: Evidence-Based Competency Scores & Insights
    API->>DB: Store Evaluation Results & Audit Log
    Admin->>API: Review Candidate Intelligence Profile & Export PDF
```
