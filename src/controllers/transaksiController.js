import { adjustSaldo } from '../helpers/adjustSaldo.js';

export const getTransaksiHariIni = async (req, res) => {
  try {
    const [rows] = await req.db.query(
      `SELECT 
          t.id, t.tanggal, t.jenis, t.nama_item, t.nominal, 
          t.harga_modal, t.keuntungan, 
          t.metode_pembayaran, t.aplikasi, t.jumlah, u.username 
       FROM transaksi t
       LEFT JOIN users u ON u.id = t.user_id
       WHERE DATE(t.tanggal) = CURDATE()
       ORDER BY t.tanggal DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Gagal ambil transaksi:', err);
    res.status(500).json({ success: false, msg: 'Gagal ambil transaksi' });
  }
};

// backend/src/controllers/transaksiController.js
export const simpanTransaksi = async (req, res) => {
  let { jenis, nama_item, nominal, harga_modal, keuntungan, metode_pembayaran, aplikasi, jumlah } = req.body;

  if (!jenis || !nama_item || !nominal) {
    return res.json({ success: false, msg: 'Data transaksi kurang' });
  }

  nominal = Number(nominal);
  harga_modal = Number(harga_modal) || 0;
  keuntungan = Number(keuntungan) || (nominal - harga_modal);
  jumlah = Number(jumlah || 1);
  metode_pembayaran = metode_pembayaran || 'Tunai';
  aplikasi = aplikasi || 'Tunai';

  const conn = await req.db.getConnection();
  try {
    await conn.beginTransaction();

    if (jenis === 'Aksesoris') {
      // Untuk Aksesoris: potong stok & tambah saldo metode pembayaran
      const [rows] = await conn.query('SELECT * FROM barang WHERE nama=? LIMIT 1', [nama_item]);
      if (rows.length === 0) throw new Error('Barang tidak ditemukan');
      const brg = rows[0];
      if ((brg.stok || 0) < jumlah) throw new Error('Stok tidak cukup');

      harga_modal = Number(brg.harga_beli || 0) * jumlah;
      const totalHJ = Number(brg.harga_jual || 0) * jumlah;
      keuntungan = totalHJ - harga_modal;

      await conn.query('UPDATE barang SET stok = stok - ? WHERE id=?', [jumlah, brg.id]);
      await adjustSaldo(conn, metode_pembayaran, nominal); // Uang diterima masuk ke metode pembayaran
    } else {
      // ✅ Untuk non-Aksesoris: potong saldo aplikasi sebesar HARGA MODAL
      await adjustSaldo(conn, aplikasi, -harga_modal);
      await adjustSaldo(conn, metode_pembayaran, nominal); // Uang diterima masuk ke metode pembayaran
    }

    await conn.query(
      `INSERT INTO transaksi 
        (tanggal, jenis, nama_item, nominal, harga_modal, keuntungan, metode_pembayaran, aplikasi, jumlah, user_id)
       VALUES (NOW(),?,?,?,?,?,?,?,?,?)`,
      [jenis, nama_item, nominal, harga_modal, keuntungan, metode_pembayaran, aplikasi, jumlah, req.session.user.id]
    );

    await conn.query(
      `INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id) 
       VALUES (NOW(), ?, ?, ?, ?)`,
      [
        'Transaksi',
        `${jenis}: ${nama_item}`,
        `Nominal: ${nominal}, Modal: ${harga_modal}, Keuntungan: ${keuntungan}, Metode: ${metode_pembayaran}, App: ${aplikasi}`,
        req.session.user.id,
      ]
    );

    await conn.commit();
    res.json({ success: true, msg: 'Transaksi berhasil disimpan' });
  } catch (err) {
    await conn.rollback();
    console.error('Gagal simpan transaksi:', err);
    res.status(500).json({ success: false, msg: err.message || 'Gagal simpan transaksi' });
  } finally {
    conn.release();
  }
};