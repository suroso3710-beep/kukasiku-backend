// backend/src/controllers/transferController.js

/**
 * POST /api/transfer
 * Transfer saldo antar aplikasi
 */
export const transferSaldo = async (req, res) => {
    const { dari_aplikasi, ke_aplikasi, jumlah_transfer, biaya_admin = 0, keterangan = '' } = req.body;
    const jumlah_diterima = jumlah_transfer - biaya_admin;
    const totalPotong = jumlah_transfer + biaya_admin;
    const tanggal = new Date().toISOString().slice(0, 10);
  
    // Validasi input
    if (!dari_aplikasi || !ke_aplikasi || dari_aplikasi === ke_aplikasi) {
      return res.status(400).json({ success: false, msg: 'Aplikasi asal/tujuan tidak valid' });
    }
    if (jumlah_transfer <= 0 || biaya_admin < 0 || jumlah_diterima <= 0) {
      return res.status(400).json({ success: false, msg: 'Jumlah tidak valid' });
    }
  
    const conn = await req.db.getConnection();
    try {
      await conn.beginTransaction();
  
      // 1. Cek saldo asal
      const [rowsAsal] = await conn.query(
        'SELECT saldo FROM saldo WHERE tanggal = ? AND aplikasi = ?',
        [tanggal, dari_aplikasi]
      );
      const saldoAsal = rowsAsal.length > 0 ? parseFloat(rowsAsal[0].saldo) : 0;
  
      if (saldoAsal < totalPotong) {
        return res.status(400).json({
          success: false,
          msg: `Saldo ${dari_aplikasi} tidak mencukupi. Dibutuhkan: Rp ${totalPotong.toLocaleString('id-ID')}`
        });
      }
  
      // 2. Update saldo asal
      await conn.query('DELETE FROM saldo WHERE tanggal = ? AND aplikasi = ?', [tanggal, dari_aplikasi]);
      await conn.query('INSERT INTO saldo (tanggal, aplikasi, saldo) VALUES (?, ?, ?)', [tanggal, dari_aplikasi, saldoAsal - totalPotong]);
  
      // 3. Update saldo tujuan
      const [rowsTujuan] = await conn.query(
        'SELECT saldo FROM saldo WHERE tanggal = ? AND aplikasi = ?',
        [tanggal, ke_aplikasi]
      );
      const saldoTujuan = rowsTujuan.length > 0 ? parseFloat(rowsTujuan[0].saldo) : 0;
  
      await conn.query('DELETE FROM saldo WHERE tanggal = ? AND aplikasi = ?', [tanggal, ke_aplikasi]);
      await conn.query('INSERT INTO saldo (tanggal, aplikasi, saldo) VALUES (?, ?, ?)', [tanggal, ke_aplikasi, saldoTujuan + jumlah_diterima]);
  
      // 4. Simpan ke tabel transfer
      await conn.query(
        `INSERT INTO transfer 
          (tanggal, dari_aplikasi, ke_aplikasi, jumlah_transfer, biaya_admin, jumlah_diterima, keterangan, user_id)
         VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?)`,
        [dari_aplikasi, ke_aplikasi, jumlah_transfer, biaya_admin, jumlah_diterima, keterangan, req.session.user.id]
      );
  
      // 5. Log aktivitas
      await conn.query(
        `INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id)
         VALUES (NOW(), 'Transfer', 'Transfer saldo', ?, ?)`,
        [
          JSON.stringify({
            dari: dari_aplikasi,
            ke: ke_aplikasi,
            jumlah: jumlah_diterima,
            admin: biaya_admin,
            keterangan
          }),
          req.session.user.id
        ]
      );
  
      await conn.commit();
      res.json({ success: true, msg: 'Transfer berhasil' });
    } catch (err) {
      await conn.rollback();
      console.error('Gagal transfer saldo:', err);
      res.status(500).json({ success: false, msg: 'Gagal proses transfer' });
    } finally {
      conn.release();
    }
  };
  
  /**
   * GET /api/transfer/riwayat
   * Ambil riwayat transfer hari ini
   */
  export const getRiwayatTransfer = async (req, res) => {
    try {
      // ✅ Gunakan tanggal lokal (WIB)
      const now = new Date();
      const offset = now.getTimezoneOffset() * 60000; // dalam ms
      const localDate = new Date(now - offset);
      const today = localDate.toISOString().split('T')[0]; // YYYY-MM-DD
  
      console.log('🔍 [getRiwayatTransfer] Tanggal lokal:', today); // 🔥 Debug
  
      const [rows] = await req.db.query(
        `SELECT 
            t.dari_aplikasi, t.ke_aplikasi, t.jumlah_transfer, t.biaya_admin, t.jumlah_diterima, 
            t.keterangan, t.tanggal, u.nama AS user
         FROM transfer t
         LEFT JOIN users u ON t.user_id = u.id
         WHERE DATE(t.tanggal) = ?
         ORDER BY t.tanggal DESC`,
        [today]
      );
  
      console.log('✅ Data ditemukan:', rows.length); // 🔥 Debug
  
      res.json({ success: true,  rows });
    } catch (err) {
      console.error('Gagal ambil riwayat transfer:', err);
      res.status(500).json({ success: false, msg: 'Gagal ambil riwayat transfer' });
    }
  };