import { Router } from 'express';
import {
  recordIncident,
  getAttemptTimeline,
  getAttemptSummary,
  reviewIncident,
  getEvidenceFrame,
} from '../controllers/proctoring.controller';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import { UserRole } from '@talento/shared';

const router = Router();

// Candidate: Record an incident (must be authenticated to prevent unauthenticated session forgery)
router.post('/session/:sessionId/incident', authenticate, recordIncident);

// Protected: View Attempt Proctoring Timeline (Candidate sees own; Recruiter/Admin sees with tenant isolation)
router.get('/attempt/:attemptId/timeline', authenticate, getAttemptTimeline);

// Protected: View Attempt Proctoring Summary & Score (Recruiter/Admin or Candidate)
router.get('/attempt/:attemptId/summary', authenticate, getAttemptSummary);

// Protected: View Secure Evidence Snapshot Frame (Strict tenant isolation and path traversal defense)
router.get('/evidence/:incidentId/frame', authenticate, getEvidenceFrame);

// Recruiter / Admin: Acknowledge & Review Incident
router.post(
  '/incidents/:incidentId/review',
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.RECRUITER),
  reviewIncident
);

export const proctoringRoutes = router;
export default router;
