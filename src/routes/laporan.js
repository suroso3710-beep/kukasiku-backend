// backend/src/routes/laporan.js
import express from 'express';
import { getLaporanTransaksi, exportLaporanTransaksi } from '../controllers/laporanController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.get('/transaksi', requireAuth, getLaporanTransaksi);
router.post('/export', requireAuth, exportLaporanTransaksi);

export default router;