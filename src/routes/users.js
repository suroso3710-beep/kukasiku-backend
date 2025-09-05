import express from 'express';
import { getUsers, addUser, editKasir, deleteKasir } from '../controllers/userController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.get('/', requireAuth, getUsers);
router.post('/', requireAuth, addUser);
router.put('/edit', requireAuth, editKasir);
router.delete('/delete', requireAuth, deleteKasir);

export default router;