import bcrypt from 'bcryptjs';

export const login = async (req, res) => {
  const { username, password } = req.body;
  try {
    const [rows] = await req.db.query('SELECT * FROM users WHERE username=? LIMIT 1', [username]);
    if (rows.length === 0) return res.json({ success: false, message: 'User tidak ditemukan' });

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.json({ success: false, message: 'Password salah' });

    const safeUser = { id: user.id, username: user.username, role: user.role, nama: user.nama };
    req.session.user = safeUser;

    return res.json({ success: true, user: safeUser });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan server' });
  }
};

export const logout = (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
};