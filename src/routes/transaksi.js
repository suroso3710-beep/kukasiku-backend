import express from 'express';
import { getTransaksiHariIni, simpanTransaksi } from '../controllers/transaksiController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.get('/', requireAuth, getTransaksiHariIni);
router.post('/', requireAuth, simpanTransaksi);

export default router;