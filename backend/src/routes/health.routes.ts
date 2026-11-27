import { Router } from 'express';
import { healthController } from '../controllers/health.controller';

const router = Router();

// /api/v1/health
router.get('/', (req, res) => healthController.getOverview(req, res));

// /api/v1/health/liveness
router.get('/liveness', (req, res) => healthController.getLiveness(req, res));

// /api/v1/health/readiness
router.get('/readiness', (req, res) => healthController.getReadiness(req, res));

export default router;
