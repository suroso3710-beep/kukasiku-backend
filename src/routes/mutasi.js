// backend/src/routes/mutasi.js
import express from 'express';
import { getMutasiSaldo } from '../controllers/mutasiController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.get('/', requireAuth, getMutasiSaldo);

export default router;