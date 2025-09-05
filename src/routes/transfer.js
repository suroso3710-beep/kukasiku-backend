// backend/src/routes/transfer.js
import express from 'express';
import { transferSaldo, getRiwayatTransfer } from '../controllers/transferController.js';
import { getLaporanTransfer, exportLaporanTransfer } from '../controllers/laporanTransferController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.post('/', requireAuth, transferSaldo);
router.get('/riwayat', requireAuth, getRiwayatTransfer);

router.get('/laporan', requireAuth, getLaporanTransfer);
router.post('/export', requireAuth, exportLaporanTransfer);

export default router;