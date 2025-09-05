import bcrypt from 'bcrypt';

// backend/src/controllers/userController.js

export const getUsers = async (req, res) => {
    try {
      const [rows] = await req.db.query('SELECT id, username, nama, role FROM users ORDER BY nama ASC');
      res.json(rows);
    } catch (err) {
      console.error('Gagal ambil daftar user:', err);
      res.status(500).json({ success: false, message: 'Gagal ambil data user' });
    }
  };
  export const addUser = async (req, res) => {
    const { username, password, nama } = req.body;
  
    if (!username || !password || !nama) {
      return res.status(400).json({ success: false, message: 'Lengkapi semua data!' });
    }
  
    try {
      const [check] = await req.db.query('SELECT id FROM users WHERE username = ?', [username]);
      if (check.length > 0) {
        return res.status(400).json({ success: false, message: 'Username sudah digunakan!' });
      }
  
      const hash = await bcrypt.hash(password, 10);
      await req.db.query('INSERT INTO users (username, password, nama, role) VALUES (?, ?, ?, "kasir")', [username, hash, nama]);
  
      // Log aktivitas
      await req.db.query(
        'INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id) VALUES (NOW(), "edit_barang", ?, ?, ?)',
        [`Tambah kasir baru: ${nama}`, `Username: ${username}`, req.session.user.id]
      );
  
      res.json({ success: true });
    } catch (err) {
      console.error('Gagal tambah user:', err);
      res.status(500).json({ success: false, message: 'Gagal menambahkan kasir.' });
    }
  };
  
  export const editKasir = async (req, res) => {
    const { username, nama, password } = req.body;
  
    if (!username || !nama) {
      return res.status(400).json({ success: false, message: 'Nama dan username wajib diisi!' });
    }
  
    try {
      if (password) {
        const hash = await bcrypt.hash(password, 10);
        await req.db.query('UPDATE users SET nama = ?, password = ? WHERE username = ?', [nama, hash, username]);
      } else {
        await req.db.query('UPDATE users SET nama = ? WHERE username = ?', [nama, username]);
      }
  
      // Log aktivitas
      await req.db.query(
        'INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id) VALUES (NOW(), "edit_barang", ?, ?, ?)',
        [`Edit kasir: ${nama}`, `Username: ${username}`, req.session.user.id]
      );
  
      res.json({ success: true });
    } catch (err) {
      console.error('Gagal edit kasir:', err);
      res.status(500).json({ success: false, message: 'Gagal mengupdate data kasir' });
    }
  };
  
  export const deleteKasir = async (req, res) => {
    const { username } = req.body;
  
    if (!username) {
      return res.status(400).json({ success: false, message: 'Username tidak boleh kosong' });
    }
  
    try {
      const [rows] = await req.db.query('SELECT id, nama FROM users WHERE username = ? AND role = "kasir"', [username]);
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Kasir tidak ditemukan' });
      }
  
      const kasir = rows[0];
      await req.db.query('DELETE FROM users WHERE username = ? AND role = "kasir"', [username]);
  
      // Log aktivitas
      await req.db.query(
        'INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id) VALUES (NOW(), "edit_barang", ?, ?, ?)',
        [`Hapus kasir: ${kasir.nama}`, `Username: ${username}`, req.session.user.id]
      );
  
      res.json({ success: true });
    } catch (err) {
      console.error('Gagal hapus kasir:', err);
      res.status(500).json({ success: false, message: 'Gagal menghapus kasir dari database' });
    }
  };