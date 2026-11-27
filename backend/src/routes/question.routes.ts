import { Router } from 'express';
import {
  generateTopicQuestions,
  generateResumeQuestions,
  getQuestions,
  getQuestionById,
  createQuestion,
  updateQuestion,
  approveQuestion,
  rejectQuestion,
  archiveQuestion,
  generateQuestionVariants,
  detectDuplicates,
  reserveQuestionsForAttempt,
  checkAndRouteQuestion,
  getPendingReviewQuestions,
  approveFlaggedQuestion,
  rejectFlaggedQuestion,
} from '../controllers/question.controller';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import { UserRole } from '@talento/shared';
import { aiRateLimiter } from '../middleware/rateLimiter';

const router = Router();

// Protect all routes with authentication
router.use(authenticate);

// Candidate / Internal attempt question reservation (Requires auth)
router.post('/reserve-for-attempt', reserveQuestionsForAttempt);

// All question bank management routes restricted to ADMIN and RECRUITER
router.use(authorizeRoles(UserRole.ADMIN, UserRole.RECRUITER));

router.post('/generate/topic', aiRateLimiter, generateTopicQuestions);
router.post('/generate/resume', aiRateLimiter, generateResumeQuestions);
router.post('/detect-duplicates', detectDuplicates);
router.post('/check-and-route', checkAndRouteQuestion);
router.get('/pending-review', getPendingReviewQuestions);

router.get('/', getQuestions);
router.get('/:id', getQuestionById);
router.post('/', createQuestion);
router.put('/:id', updateQuestion);

router.post('/:id/approve', approveQuestion);
router.post('/:id/reject', rejectQuestion);
router.post('/:id/archive', archiveQuestion);
router.post('/:id/variants', generateQuestionVariants);
router.post('/:id/flagged-approve', approveFlaggedQuestion);
router.post('/:id/flagged-reject', rejectFlaggedQuestion);

export const questionRoutes = router;
