# TALENTO - REST & WebSocket API Specification

All REST endpoints conform to standard JSON envelope formatting:
```json
{
  "success": true,
  "data": { ... },
  "error": null,
  "meta": { "timestamp": "2026-11-23T12:00:00Z" }
}
```

Protected routes require `Authorization: Bearer <jwt_access_token>`.

---

## 1. Authentication & Identity (`/api/v1/auth`)

### `POST /api/v1/auth/register`
- **Access**: Public
- **Body**: `{ "email": "admin@example.com", "password": "...", "firstName": "Alice", "lastName": "Smith", "organizationName": "Acme Corp" }`
- **Returns**: User object, Organization object, access & refresh tokens.

### `POST /api/v1/auth/login`
- **Access**: Public
- **Body**: `{ "email": "...", "password": "..." }`
- **Returns**: User identity, role, permissions, access token (15m expiry), refresh token (7d expiry).

### `POST /api/v1/auth/refresh`
- **Access**: Public
- **Body**: `{ "refreshToken": "..." }`
- **Returns**: Fresh access token.

### `GET /api/v1/auth/me`
- **Access**: Authenticated (`ADMIN`, `RECRUITER`, `CANDIDATE`)
- **Returns**: Current authenticated profile, organization, active sessions.

---

## 2. Assessment Management (`/api/v1/assessments`)

### `POST /api/v1/assessments/topic`
- **Access**: `ADMIN`, `RECRUITER`
- **Body**:
  ```json
  {
    "title": "Senior Frontend Engineer Interview",
    "role": "Frontend Architect",
    "topic": "React.js, TypeScript, Web Performance",
    "jobDescription": "Full-stack frontend role...",
    "requiredSkills": ["React", "TypeScript", "State Management", "Canvas API"],
    "experienceLevel": "Senior",
    "difficulty": "Advanced",
    "durationMinutes": 60,
    "totalRounds": 4,
    "rounds": [
      {
        "roundOrder": 1,
        "roundType": "RECRUITER_SCREEN",
        "title": "Recruiter Screen",
        "timerMinutes": 15,
        "questionCount": 4,
        "allowedAnswerModes": ["VOICE", "TEXT"]
      },
      {
        "roundOrder": 2,
        "roundType": "TECHNICAL_SKILLS",
        "title": "Technical Deep Dive",
        "timerMinutes": 30,
        "questionCount": 5,
        "allowedAnswerModes": ["TEXT", "CODE", "DRAWING"]
      }
    ]
  }
  ```
- **Returns**: Created Assessment object with generated rounds and initial question pool.

### `POST /api/v1/assessments/resume`
- **Access**: `ADMIN`, `RECRUITER`
- **Type**: `multipart/form-data`
- **Fields**: `resumeFile` (PDF/DOCX), `role`, `jobDescription`, `experienceLevel`, `difficulty`
- **Action**: Extracts candidate skills, education, past projects, generates customized Q&A targeting claimed vs verified competencies.

### `GET /api/v1/assessments`
- **Access**: `ADMIN`, `RECRUITER`
- **Query**: `?page=1&limit=20&status=PUBLISHED&search=React`
- **Returns**: Paginated assessment list with completion metrics.

### `GET /api/v1/assessments/:id`
- **Access**: `ADMIN`, `RECRUITER`
- **Returns**: Full assessment structure, rounds, rubric rules, questions.

### `PUT /api/v1/assessments/:id`
- **Access**: `ADMIN`, `RECRUITER`
- **Body**: Updated titles, durations, pass thresholds, active rounds.

### `POST /api/v1/assessments/:id/publish`
- **Access**: `ADMIN`, `RECRUITER`
- **Returns**: Status changed to `PUBLISHED`, ready for invitation dispatch.

---

## 3. Question Bank & Intelligence (`/api/v1/questions`)

### `POST /api/v1/questions/generate-variant`
- **Access**: `ADMIN`, `RECRUITER`
- **Body**: `{ "questionId": "...", "candidateId": "...", "targetDifficulty": "Intermediate" }`
- **Action**: Uses LLM + Semantic Fingerprint to generate an isomorphic variation testing the same skill without repeating the question prompt.

### `GET /api/v1/questions/bank`
- **Access**: `ADMIN`, `RECRUITER`
- **Returns**: Approved reusable question bank grouped by topic, skill, and variant family.

---

## 4. Candidate Invitation & Gateway (`/api/v1/invitations`)

### `POST /api/v1/invitations`
- **Access**: `ADMIN`, `RECRUITER`
- **Body**: `{ "assessmentId": "...", "candidateEmail": "...", "candidateName": "...", "expiresInDays": 7, "maxAttempts": 1 }`
- **Returns**: `inviteToken`, `accessCode`, `invitationUrl`.

### `POST /api/v1/invitations/verify`
- **Access**: Public
- **Body**: `{ "inviteToken": "...", "accessCode": "..." }`
- **Returns**: Candidate session token, assessment instructions, disclosures, round configuration.

---

## 5. Candidate Interview Session & Autosave (`/api/v1/candidate-sessions`)

### `POST /api/v1/candidate-sessions/start-round`
- **Access**: Candidate (Verified Token)
- **Body**: `{ "roundId": "..." }`
- **Action**: Sets server-authoritative `expiresAt = now() + round.timerMinutes`, initializes session and AI conversation state.
- **Returns**: `sessionId`, `expiresAt`, first question payload.

### `POST /api/v1/candidate-sessions/autosave`
- **Access**: Candidate (Verified Token)
- **Body**:
  ```json
  {
    "sessionId": "...",
    "questionId": "...",
    "textAnswer": "...",
    "codeAnswer": "...",
    "voiceTranscript": "...",
    "drawingSnapshot": "data:image/png;base64,..."
  }
  ```
- **Returns**: `{ "savedAt": "2026-11-23T12:05:00Z" }`

### `POST /api/v1/candidate-sessions/submit-answer`
- **Access**: Candidate (Verified Token)
- **Body**: `{ "sessionId": "...", "questionId": "...", "answer": { ... } }`
- **Action**: AI evaluates answer, generates adaptive follow-up or serves next question.

### `POST /api/v1/candidate-sessions/submit-round`
- **Access**: Candidate (Verified Token)
- **Body**: `{ "sessionId": "..." }`
- **Action**: Finalizes round, kicks off asynchronous AI evaluation against rubrics.

---

## 6. Proctoring & Incident Ingestion (`/api/v1/proctor`)

### `POST /api/v1/proctor/incident`
- **Access**: Candidate (Verified Token)
- **Body**:
  ```json
  {
    "attemptId": "...",
    "eventType": "LOOKING_AWAY | TAB_SWITCH | FULLSCREEN_EXIT | MULTIPLE_FACES",
    "durationMs": 4200,
    "severity": "LOW | MEDIUM | HIGH",
    "metadata": { "yaw": 34.2, "pitch": -12.1 }
  }
  ```
- **Returns**: Acknowledgment.

### `GET /api/v1/proctor/attempts/:attemptId/incidents`
- **Access**: `ADMIN`, `RECRUITER`
- **Returns**: Chronological proctoring incident log with severity flags and timeline.

---

## 7. AI Evaluation & Candidate Intelligence (`/api/v1/evaluations`)

### `GET /api/v1/evaluations/attempts/:attemptId`
- **Access**: `ADMIN`, `RECRUITER`
- **Returns**: Detailed evaluation: overall score, round scores, competency breakdown with evidence quotes, strengths, weaknesses, missing concepts, proctoring summary.

### `POST /api/v1/evaluations/attempts/:attemptId/release`
- **Access**: `ADMIN`
- **Action**: Marks `isReleased = true`, allowing candidate to view permissible results.

### `GET /api/v1/evaluations/attempts/:attemptId/export-pdf`
- **Access**: `ADMIN`, `RECRUITER`
- **Returns**: Generated PDF executive candidate evaluation report.

---

## 8. WebSocket Events (`Socket.IO: /interview & /proctor`)

### Client -> Server:
- `join_session`: `{ sessionId, token }`
- `speech_chunk`: Chunked WebRTC audio stream for real-time transcription
- `whiteboard_stroke`: Real-time vector stroke synchronization
- `heartbeat`: `{ timestamp, webcamActive, micActive }`

### Server -> Client:
- `interviewer_speaking`: `{ message, audioUrl, isFollowUp }`
- `timer_tick`: `{ remainingSeconds, serverTime }`
- `session_expired`: Auto-submission triggered by server authority
