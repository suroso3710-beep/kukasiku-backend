// backend/src/controllers/logController.js

// ✅ Ambil data log
export const getLogAktivitas = async (req, res) => {
  try {
    const query = `
      SELECT 
        l.id,
        l.tanggal,
        l.jenis,
        l.deskripsi,
        l.detail,
        u.nama AS user
      FROM log_aktivitas l
      LEFT JOIN users u ON l.user_id = u.id
      ORDER BY l.tanggal DESC
      LIMIT 500
    `;

    const [rows] = await req.db.query(query);

    const data = rows.map(row => ({
      id: row.id,
      tanggal: row.tanggal.toISOString(),
      jenis: row.jenis,
      deskripsi: row.deskripsi,
      detail: row.detail,
      user: row.user || 'System'
    }));

    res.json(data);
  } catch (err) {
    console.error('Gagal ambil log aktivitas:', err);
    res.status(500).json({ success: false, msg: 'Gagal ambil log' });
  }
};

// ✅ Simpan log baru
export const createLog = async (req, res) => {
  const { jenis, deskripsi, detail } = req.body;
  const userId = req.session.user?.id;

  if (!userId) {
    return res.status(401).json({ success: false, msg: 'Unauthorized' });
  }

  if (!jenis || !deskripsi) {
    return res.status(400).json({ success: false, msg: 'Jenis dan deskripsi wajib diisi' });
  }

  try {
    const query = `
      INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id)
      VALUES (NOW(), ?, ?, ?, ?)
    `;
    await req.db.query(query, [jenis, deskripsi, detail || null, userId]);

    res.json({ success: true });
  } catch (err) {
    console.error('Gagal simpan log:', err);
    res.status(500).json({ success: false, msg: 'Gagal simpan log aktivitas' });
  }
};