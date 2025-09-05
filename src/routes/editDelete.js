// backend/src/routes/editDelete.js
import express from 'express';
import { editTransaksi, deleteTransaksi } from '../controllers/editDeleteTransaksiController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.post('/edit', requireAuth, (req, res) => {
  editTransaksi(req, res); // ✅ Wrapper: req.db & req.session tersedia
});

router.post('/delete', requireAuth, (req, res) => {
  deleteTransaksi(req, res); // ✅ Fixed: sebelumnya tanpa wrapper
});

export default router;