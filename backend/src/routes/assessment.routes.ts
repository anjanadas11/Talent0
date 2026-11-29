import { Router } from 'express';
import {
  listAssessments,
  createTopicAssessment,
  createResumeAssessment,
  parseResumePreview,
  analyzeResumeQuestions,
  getAssessmentById,
  updateAssessment,
  publishAssessment,
  updateAssessmentStatus,
  updateRounds,
  deleteAssessment,
} from '../controllers/assessment.controller';
import { authenticate } from '../middleware/auth.middleware';
import { authorize } from '../middleware/rbac.middleware';
import { uploadResume } from '../middleware/upload.middleware';
import { UserRole } from '@talento/shared';

const router = Router();

// Apply auth to all assessment routes
router.use(authenticate);
router.use(authorize(UserRole.ADMIN, UserRole.RECRUITER));

router.get('/', listAssessments);
router.post('/topic', createTopicAssessment);
router.post('/parse-resume', uploadResume.single('resume'), parseResumePreview);
router.post('/analyze-resume-questions', uploadResume.single('resume'), analyzeResumeQuestions);
router.post('/resume', uploadResume.single('resume'), createResumeAssessment);
router.get('/:id', getAssessmentById);
router.put('/:id', updateAssessment);
router.post('/:id/publish', publishAssessment);
router.post('/:id/status', updateAssessmentStatus);
router.put('/:id/rounds', updateRounds);
router.delete('/:id', deleteAssessment);

export default router;
