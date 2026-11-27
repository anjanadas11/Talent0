# TALENTO - Directory & Folder Structure Specification

```
Talento/
├── .env.example                       # Canonical environment variable specification
├── DEVELOPMENT_STATUS.md              # Living development tracking & validation report
├── package.json                       # Root workspace package orchestrator
├── tsconfig.json                      # Base TypeScript configuration
│
├── docs/                              # Comprehensive Architectural & Technical Specs
│   ├── ARCHITECTURE.md                # System topology, data flow & security model
│   ├── FOLDER_STRUCTURE.md            # Directory breakdown and responsibilities
│   ├── DATABASE_SCHEMA.md             # Prisma models, relations, indices, constraints
│   ├── API_SPECIFICATION.md           # Endpoints, schemas, DTOs, headers & status codes
│   └── IMPLEMENTATION_PLAN.md         # Phased execution roadmap with verification gates
│
├── prisma/                            # Database Definition & Migration Layer
│   ├── schema.prisma                  # PostgreSQL schema with 21 normalized models
│   └── seed.ts                        # Seed script for default organization, admin & rubrics
│
├── shared/                            # Universal Contracts & Enums
│   ├── src/
│   │   ├── types/                     # Shared TypeScript interfaces (User, Assessment, etc.)
│   │   ├── enums/                     # UserRole, RoundType, AnswerMode, IncidentSeverity
│   │   └── constants/                 # Default timers, scoring limits, proctor thresholds
│   └── package.json
│
├── backend/                           # Node.js + Express + TypeScript Core Server
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── config/                    # Environment variables, logger, Redis client
│   │   ├── controllers/               # Route controllers (thin, delegating to services)
│   │   │   ├── auth.controller.ts
│   │   │   ├── assessment.controller.ts
│   │   │   ├── invitation.controller.ts
│   │   │   ├── candidate.controller.ts
│   │   │   ├── interview.controller.ts
│   │   │   ├── question.controller.ts
│   │   │   ├── evaluation.controller.ts
│   │   │   ├── proctor.controller.ts
│   │   │   └── analytics.controller.ts
│   │   ├── middleware/                # Security & validation gates
│   │   │   ├── auth.middleware.ts     # JWT validation & identity injection
│   │   │   ├── rbac.middleware.ts     # Role-based authorization (ADMIN, RECRUITER, etc.)
│   │   │   ├── rateLimiter.ts         # Brute-force & DDoS protection
│   │   │   └── errorHandler.ts       # Centralized sanitization of exceptions
│   │   ├── routes/                    # Express Router definitions
│   │   │   ├── auth.routes.ts
│   │   │   ├── assessment.routes.ts
│   │   │   ├── candidate.routes.ts
│   │   │   ├── interview.routes.ts
│   │   │   ├── question.routes.ts
│   │   │   ├── evaluation.routes.ts
│   │   │   ├── proctor.routes.ts
│   │   │   └── analytics.routes.ts
│   │   ├── services/                  # Core Business & AI Logic
│   │   │   ├── ai/                    # Multi-provider LLM abstraction
│   │   │   │   ├── llm.service.ts     # OpenAI / Gemini API connector + smart fallback
│   │   │   │   ├── prompt.templates.ts# Prompt engineering for interviews & evaluations
│   │   │   │   ├── resumeParser.ts    # PDF / DOCX skill extraction
│   │   │   │   ├── stt.service.ts     # Speech-to-Text adapter
│   │   │   │   └── tts.service.ts     # Text-to-Speech synthesis adapter
│   │   │   ├── questionEngine/        # Anti-Repetition & Adaptive Selection
│   │   │   │   ├── fingerprint.ts     # Semantic hashing & token embeddings
│   │   │   │   ├── historyTracker.ts  # Candidate prior attempts & question lookup
│   │   │   │   └── variantGenerator.ts# Adaptive difficulty & scenario transformer
│   │   │   ├── proctor/               # Incident Ingestion & Rules
│   │   │   │   ├── incidentLogger.ts  # Anomaly buffering & severity categorization
│   │   │   │   └── policyEngine.ts    # Configurable review thresholds
│   │   │   ├── evaluation/            # Scoring & Competency Engine
│   │   │   │   ├── rubricEvaluator.ts # Structured JSON scoring against criteria
│   │   │   │   └── reportGenerator.ts # Executive PDF & data aggregation
│   │   │   └── storage/               # Asset management (S3 / Local filesystem adapter)
│   │   ├── sockets/                   # Real-time WebSocket handlers
│   │   │   ├── interview.socket.ts    # Live Q&A synchronization & audio stream
│   │   │   └── proctor.socket.ts      # Live telemetry & admin presence monitor
│   │   ├── utils/                     # Encryption, hashing, token signers, response helpers
│   │   └── index.ts                   # Server entrypoint & graceful shutdown
│   └── tests/                         # Unit & integration test suites
│
└── frontend/                          # React + TypeScript + Vite + Tailwind Client
    ├── package.json
    ├── vite.config.ts
    ├── tailwind.config.js
    ├── index.html
    ├── src/
    │   ├── assets/                    # Static branding, sounds, icons
    │   ├── components/                # Reusable UI component library
    │   │   ├── ui/                    # shadcn/ui primitive components (Button, Modal, etc.)
    │   │   ├── layout/                # AdminLayout, CandidateLayout, Navbar, Sidebar
    │   │   ├── whiteboard/            # Canvas drawing workspace (pen, shapes, undo/redo)
    │   │   ├── audio/                 # Waveform visualizer & microphone capture
    │   │   ├── code/                  # Monospace syntax-highlighted code editor
    │   │   ├── proctor/               # MediaPipe Face Landmarker webcam overlay
    │   │   └── charts/                # Recharts Radar, Bar, Area & Donut components
    │   ├── hooks/                     # Custom React hooks (useTimer, useProctor, useSocket)
    │   ├── pages/                     # Full-page routes
    │   │   ├── auth/                  # Login, Register, Forgot Password
    │   │   ├── admin/                 # Admin Dashboard Pages
    │   │   │   ├── Overview.tsx       # Metrics, top candidates, trends
    │   │   │   ├── Assessments.tsx    # Assessment builder (Resume + Topic)
    │   │   │   ├── AssessmentDetail.tsx# Configure rounds, question bank, rubrics
    │   │   │   ├── Candidates.tsx     # Candidate roster & intelligence lookup
    │   │   │   ├── CandidateProfile.tsx# Radar chart, transcripts, incident review
    │   │   │   ├── QuestionBank.tsx   # Semantic variants & bank approvals
    │   │   │   ├── ProctorReports.tsx # Timestamped incidents & review audit
    │   │   │   └── Analytics.tsx      # Cohort performance, skill distribution
    │   │   └── candidate/             # Candidate Flow Pages
    │   │       ├── InvitationGate.tsx # Access code & identity verification
    │   │       ├── DeviceCheck.tsx    # Camera, mic, screen permissions & consent
    │   │       ├── Instructions.tsx   # Rules, privacy notice, round preview
    │   │       ├── InterviewRoom.tsx  # Distraction-free Q&A + Text/Voice/Whiteboard
    │   │       └── Completion.tsx     # Submission confirmation & status
    │   ├── services/                  # Axios API clients & WebSocket managers
    │   ├── stores/                    # Zustand state stores (auth, interview, proctor)
    │   └── utils/                     # Formatting, time math, export helpers
    └── public/
```
