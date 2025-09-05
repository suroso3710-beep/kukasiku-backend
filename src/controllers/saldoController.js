// backend/src/controllers/saldoController.js

export const getSaldo = async (req, res) => {
  try {
    // Gunakan CURDATE() agar sesuai server time
    const [rows] = await req.db.query(`
      SELECT aplikasi, saldo FROM saldo WHERE tanggal = CURDATE()
    `);

    console.log('🔍 [getSaldo] Data dari DB:', rows); // 🔥 Cek di terminal

    if (rows.length === 0) {
      console.log('⚠️ Tidak ada data saldo untuk hari ini');
    }

    const saldoMap = {};
    rows.forEach(r => {
      saldoMap[r.aplikasi] = Number(r.saldo);
    });

    res.json({ success: true, saldo: saldoMap });
  } catch (err) {
    console.error('❌ Gagal ambil saldo:', err);
    res.status(500).json({ success: false, msg: 'Gagal ambil saldo' });
  }
};

export const simpanSaldo = async (req, res) => {
  if (req.session.user.role !== 'admin') {
    return res.status(403).json({ success: false, msg: 'Hanya admin yang bisa input saldo' });
  }

  const { tanggal, saldo } = req.body;
  if (!tanggal || !saldo) {
    return res.json({ success: false, msg: 'Data saldo tidak lengkap' });
  }

  const conn = await req.db.getConnection();
  try {
    await conn.beginTransaction();
    const apps = Object.keys(saldo);
    for (const app of apps) {
      const value = saldo[app] || 0;
      await conn.query(
        `INSERT INTO saldo (tanggal, aplikasi, saldo) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE saldo=?`,
        [tanggal, app, value, value]
      );
    }

    await conn.query(
      `INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id) VALUES (NOW(), 'Saldo', 'Input saldo harian', ?, ?)`,
      [JSON.stringify(saldo), req.session.user.id]
    );

    await conn.commit();
    res.json({ success: true, msg: 'Saldo berhasil disimpan' });
  } catch (err) {
    await conn.rollback();
    console.error('Gagal simpan saldo:', err);
    res.status(500).json({ success: false, msg: 'Gagal simpan saldo' });
  } finally {
    conn.release();
  }
};

export const rekapSaldo = async (req, res) => {
  const { tgl_awal, tgl_akhir } = req.query;
  if (!tgl_awal || !tgl_akhir) {
    return res.json({ success: false, msg: 'Range tanggal diperlukan' });
  }

  try {
    const [rows] = await req.db.query(
      `SELECT tanggal, aplikasi, saldo FROM saldo WHERE tanggal BETWEEN ? AND ? ORDER BY tanggal DESC`,
      [tgl_awal, tgl_akhir]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Gagal ambil rekap saldo:', err);
    res.status(500).json({ success: false, msg: 'Gagal ambil rekap saldo' });
  }
};