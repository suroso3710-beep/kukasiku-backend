// backend/src/routes/log.js

import express from 'express';
import { getLogAktivitas, createLog } from '../controllers/logController.js'; // ✅ Tambahkan createLog
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.get('/aktivitas', requireAuth, getLogAktivitas);
router.post('/', requireAuth, createLog); // ✅ Sudah benar

export default router;