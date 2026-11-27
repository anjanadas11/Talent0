import { Router } from 'express';
import {
  listCandidates,
  getCandidateById,
  exportCandidateData,
  deleteCandidateData,
} from '../controllers/candidate.controller';
import { authenticate } from '../middleware/auth.middleware';
import { authorize } from '../middleware/rbac.middleware';
import { UserRole } from '@talento/shared';

const router = Router();

router.use(authenticate);
router.use(authorize(UserRole.ADMIN, UserRole.RECRUITER));

router.get('/', listCandidates);
router.get('/:id', getCandidateById);
router.get('/:id/export', exportCandidateData);
router.delete('/:id', deleteCandidateData);

export default router;
