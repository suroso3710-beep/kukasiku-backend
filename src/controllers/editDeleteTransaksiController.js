export const editTransaksi = async (req, res) => {
  try {
    const { id, nama_item, nominal, harga_modal, keuntungan } = req.body;

    if (!id || !nama_item || nominal == null || harga_modal == null || keuntungan == null) {
      return res.status(400).json({ success: false, msg: 'Data tidak lengkap' });
    }

    const conn = await req.db.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.query('SELECT * FROM transaksi WHERE id = ?', [id]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, msg: 'Transaksi tidak ditemukan' });
    }

    const t = rows[0];

    let tanggal;
    if (t.tanggal instanceof Date) {
      tanggal = t.tanggal.toISOString().split('T')[0];
    } else {
      tanggal = t.tanggal.split(' ')[0];
    }

    const selisihNominal = nominal - t.nominal;
    const selisihModal = harga_modal - t.harga_modal;

    await conn.query(
      'UPDATE transaksi SET nama_item = ?, nominal = ?, harga_modal = ?, keuntungan = ? WHERE id = ?',
      [nama_item, nominal, harga_modal, keuntungan, id]
    );

    if (selisihNominal !== 0) {
      await conn.query(
        'UPDATE saldo SET saldo = saldo + ? WHERE tanggal = ? AND aplikasi = ?',
        [selisihNominal, tanggal, t.metode_pembayaran]
      );
    }

    if (selisihModal !== 0 && t.aplikasi && t.aplikasi !== 'Tunai') {
      await conn.query(
        'UPDATE saldo SET saldo = saldo - ? WHERE tanggal = ? AND aplikasi = ?',
        [selisihModal, tanggal, t.aplikasi]
      );
    }

    await conn.query(
      'INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id) VALUES (NOW(), ?, ?, ?, ?)',
      ['edit_transaksi', `Edit ID ${id}`, `Item: ${nama_item}, Nominal: ${nominal}`, req.session.user.id]
    );

    await conn.commit();
    res.json({ success: true, msg: 'Transaksi berhasil diupdate' });
  } catch (err) {
    console.error('Gagal edit transaksi:', err);
    res.status(500).json({ success: false, msg: 'Gagal proses edit' });
  }
};

export const deleteTransaksi = async (req, res) => {
  const { id } = req.body;
  const conn = await req.db.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query('SELECT * FROM transaksi WHERE id = ?', [id]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, msg: 'Transaksi tidak ditemukan' });
    }

    const t = rows[0];

    let tanggal;
    if (t.tanggal instanceof Date) {
      tanggal = t.tanggal.toISOString().split('T')[0];
    } else {
      tanggal = t.tanggal.split(' ')[0];
    }

    const metode = t.metode_pembayaran || 'Tunai';
    const aplikasi = t.aplikasi || 'Tunai';

    await conn.query(
      'UPDATE saldo SET saldo = saldo - ? WHERE tanggal = ? AND aplikasi = ?',
      [t.nominal, tanggal, metode]
    );

    if (aplikasi && aplikasi !== 'Tunai') {
      await conn.query(
        'UPDATE saldo SET saldo = saldo + ? WHERE tanggal = ? AND aplikasi = ?',
        [t.harga_modal, tanggal, aplikasi]
      );
    }

    await conn.query('DELETE FROM transaksi WHERE id = ?', [id]);

    await conn.query(
      'INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id) VALUES (NOW(), ?, ?, ?, ?)',
      ['hapus_transaksi', `Hapus ID ${id}`, `Item: ${t.nama_item}, Nominal: ${t.nominal}`, req.session.user.id]
    );

    await conn.commit();
    res.json({ success: true, msg: 'Transaksi berhasil dihapus' });
  } catch (err) {
    await conn.rollback();
    console.error('Gagal hapus transaksi:', err);
    res.status(500).json({ success: false, msg: 'Gagal hapus transaksi' });
  } finally {
    conn.release();
  }
};