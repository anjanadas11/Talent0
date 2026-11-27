import { Router } from 'express';
import {
  evaluateRound,
  aggregateProfile,
  getProfile,
  getEvidenceExplorer,
  recordDecision,
  overrideScore,
  getDecisionHistory,
  downloadExecutiveReportPdf,
} from '../controllers/evaluation.controller';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import { UserRole } from '@talento/shared';
import { aiRateLimiter } from '../middleware/rateLimiter';

const router = Router();

// Protect all evaluation routes with authentication and recruiter/admin authorization
router.use(authenticate);
router.use(authorizeRoles(UserRole.ADMIN, UserRole.RECRUITER));

// 1. Trigger evaluation of a specific round
router.post('/attempt/:attemptId/round/:roundId', aiRateLimiter, evaluateRound);

// 2. Aggregate / recalculate candidate intelligence profile
router.post('/attempt/:attemptId/aggregate', aiRateLimiter, aggregateProfile);

// 3. Get candidate intelligence profile
router.get('/attempt/:attemptId/profile', getProfile);

// 4. Get multi-modal evidence explorer data
router.get('/attempt/:attemptId/evidence', getEvidenceExplorer);

// 5. Record human-controlled hiring decision
router.post('/attempt/:attemptId/decision', recordDecision);

// 6. Override competency score with audit trail
router.post('/attempt/:attemptId/override', overrideScore);

// 7. Get decision version history
router.get('/attempt/:attemptId/decisions', getDecisionHistory);

// 8. Download executive candidate report PDF
router.get('/attempt/:attemptId/pdf', downloadExecutiveReportPdf);

export const evaluationRoutes = router;
