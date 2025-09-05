import express from 'express';
import { getBarang, tambahBarang, updateBarang, hapusBarang } from '../controllers/barangController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.get('/', requireAuth, getBarang);
router.post('/', requireAuth, tambahBarang);
router.put('/:id', requireAuth, updateBarang);
router.delete('/:id', requireAuth, hapusBarang);

export default router;