import { Router } from 'express';
import {
  getProgression,
  startRound,
  evaluateAndCompleteRound,
  recruiterOverride,
  resolveReview,
  getPendingReviews,
  getCandidateHistory,
} from '../controllers/roundOrchestration.controller';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import { UserRole } from '@talento/shared';

const router = Router();

// Protect all routes with authentication
router.use(authenticate);

// Candidate / Recruiter: View Progression Roadmap
router.get('/attempt/:attemptId/progression', getProgression);

// Candidate: Start a specific round (must be AVAILABLE)
router.post('/attempt/:attemptId/start-round', startRound);

// Evaluate and Complete a Round Session
router.post('/session/:sessionId/complete', evaluateAndCompleteRound);

// Recruiter / Admin: Progression Management, Overrides, Pending Reviews & History
router.post(
  '/attempt/:attemptId/rounds/:roundId/override',
  authorizeRoles(UserRole.ADMIN, UserRole.RECRUITER),
  recruiterOverride
);

router.post(
  '/attempt/:attemptId/rounds/:roundId/resolve-review',
  authorizeRoles(UserRole.ADMIN, UserRole.RECRUITER),
  resolveReview
);

router.get(
  '/admin/pending-reviews',
  authorizeRoles(UserRole.ADMIN, UserRole.RECRUITER),
  getPendingReviews
);

router.get(
  '/candidate/:candidateId/history',
  authorizeRoles(UserRole.ADMIN, UserRole.RECRUITER),
  getCandidateHistory
);

export const roundOrchestrationRoutes = router;
