// backend/src/routes/dashboard.js
import express from 'express';
import { getDashboardSummary } from '../controllers/dashboardController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.get('/summary', requireAuth, getDashboardSummary);

export default router;