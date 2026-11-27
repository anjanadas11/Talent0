import { Router } from 'express';
import {
  createInvitation,
  listAssessmentInvitations,
  revokeInvitation,
  verifyInvitation,
} from '../controllers/invitation.controller';
import { authenticate } from '../middleware/auth.middleware';
import { authorize } from '../middleware/rbac.middleware';
import { UserRole } from '@talento/shared';
import { assessmentGateRateLimiter } from '../middleware/rateLimiter';

const router = Router();

// Public verification endpoint for candidates (guarded against code enumeration)
router.post('/verify', assessmentGateRateLimiter, verifyInvitation);

// Authenticated Recruiter / Admin endpoints
router.post('/', authenticate, authorize(UserRole.ADMIN, UserRole.RECRUITER), createInvitation);
router.get('/assessment/:assessmentId', authenticate, authorize(UserRole.ADMIN, UserRole.RECRUITER), listAssessmentInvitations);
router.post('/:id/revoke', authenticate, authorize(UserRole.ADMIN, UserRole.RECRUITER), revokeInvitation);

export default router;
