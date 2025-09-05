import { adjustSaldo } from '../helpers/adjustSaldo.js';

export const getRiwayatBelanjaHariIni = async (req, res) => {
  try {
    const [rows] = await req.db.query(
      `SELECT 
          id, jenis_belanja, nama_barang, jumlah, harga_per_item, 
          harga_jual, total_belanja, metode_pembayaran, supplier, catatan, tanggal 
       FROM belanja 
       WHERE DATE(tanggal) = CURDATE()
       ORDER BY tanggal DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Gagal ambil riwayat belanja:', err);
    res.status(500).json({ success: false, msg: 'Gagal ambil riwayat belanja' });
  }
};

export const simpanBelanja = async (req, res) => {
  const {
    jenis_belanja,
    nama_barang,
    jumlah,
    harga_per_item,
    harga_jual,
    total_belanja,
    metode_pembayaran,
    supplier,
    catatan,
  } = req.body;

  if (!jenis_belanja || !nama_barang || jumlah <= 0 || harga_per_item <= 0 || !metode_pembayaran || !supplier) {
    return res.json({ success: false, msg: 'Data belanja tidak lengkap.' });
  }

  const conn = await req.db.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO belanja 
        (tanggal, jenis_belanja, nama_barang, jumlah, harga_per_item, 
         harga_jual, total_belanja, metode_pembayaran, supplier, catatan, user_id)
       VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        jenis_belanja,
        nama_barang,
        jumlah,
        harga_per_item,
        jenis_belanja === 'barang' ? harga_jual : null,
        total_belanja,
        metode_pembayaran,
        supplier,
        catatan,
        req.session.user.id,
      ]
    );

    if (jenis_belanja === 'barang') {
      const [rows] = await conn.query('SELECT * FROM barang WHERE nama = ? LIMIT 1', [nama_barang]);
      if (rows.length > 0) {
        await conn.query(
          'UPDATE barang SET stok = stok + ?, harga_jual = ? WHERE nama = ?',
          [jumlah, harga_jual, nama_barang]
        );
      } else {
        await conn.query(
          'INSERT INTO barang (nama, harga_beli, harga_jual, stok) VALUES (?, ?, ?, ?)',
          [nama_barang, harga_per_item, harga_jual, jumlah]
        );
      }
    }

    await adjustSaldo(conn, metode_pembayaran, -total_belanja);

    await conn.query(
      `INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id)
       VALUES (NOW(), 'Belanja', ?, ?, ?)`,
      [
        `${jenis_belanja === 'barang' ? 'Barang' : 'Pengeluaran'}: ${nama_barang}`,
        `Total: ${total_belanja}, Metode: ${metode_pembayaran}, Supplier: ${supplier}`,
        req.session.user.id,
      ]
    );

    await conn.commit();
    res.json({
      success: true,
      msg: jenis_belanja === 'barang'
        ? 'Belanja barang berhasil disimpan dan stok diperbarui.'
        : 'Pengeluaran berhasil dicatat.',
    });
  } catch (err) {
    await conn.rollback();
    console.error('Gagal simpan belanja:', err);
    res.status(500).json({ success: false, msg: 'Gagal menyimpan belanja.' });
  } finally {
    conn.release();
  }
};