import { Router } from 'express';
import { getOverviewAnalytics } from '../controllers/analytics.controller';
import { authenticate } from '../middleware/auth.middleware';
import { authorize } from '../middleware/rbac.middleware';
import { UserRole } from '@talento/shared';

const router = Router();

router.use(authenticate);
router.use(authorize(UserRole.ADMIN, UserRole.RECRUITER));

router.get('/overview', getOverviewAnalytics);

export default router;
