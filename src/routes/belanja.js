// backend/src/routes/belanja.js
import express from 'express';
import { getRiwayatBelanjaHariIni, simpanBelanja } from '../controllers/belanjaController.js';
import { getLaporanBelanja, exportLaporanBelanja } from '../controllers/laporanBelanjaController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.get('/riwayat-hari-ini', requireAuth, getRiwayatBelanjaHariIni);
router.post('/', requireAuth, simpanBelanja);
router.get('/laporan', requireAuth, getLaporanBelanja);
router.post('/export', requireAuth, exportLaporanBelanja);

export default router;