import express from 'express';
import { getSaldo, simpanSaldo, rekapSaldo } from '../controllers/saldoController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.get('/', requireAuth, getSaldo);
router.post('/', requireAuth, simpanSaldo);
router.get('/rekap', requireAuth, rekapSaldo);

export default router;