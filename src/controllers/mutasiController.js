// backend/src/controllers/mutasiController.js

export const getMutasiSaldo = async (req, res) => {
    try {
      const { aplikasi, start, end, jenis } = req.query;
  
      // Ambil semua data mutasi (sudah ada)
      let query = `
  SELECT 
    tanggal, 
    aplikasi, 
    jenis, 
    deskripsi, 
    jumlah, 
    user_id, 
    created_at
  FROM (
    -- 1. Pengurangan modal dari aplikasi (kecuali Tunai)
    SELECT 
      t.tanggal,
      t.aplikasi,
      'transaksi' as jenis,
      CONCAT('Transaksi: ', t.nama_item) as deskripsi,
      -t.harga_modal as jumlah,
      t.user_id,
      t.created_at
    FROM transaksi t
    WHERE t.aplikasi IS NOT NULL AND t.aplikasi != 'Tunai'

    UNION ALL

    -- 2. Penambahan ke metode pembayaran (kecuali Tunai)
    SELECT 
      t.tanggal,
      t.metode_pembayaran as aplikasi,
      'transaksi' as jenis,
      CONCAT('Transaksi: ', t.nama_item) as deskripsi,
      t.nominal as jumlah,
      t.user_id,
      t.created_at
    FROM transaksi t
    WHERE t.metode_pembayaran IS NOT NULL AND t.metode_pembayaran != 'Tunai'

    UNION ALL

    -- 3. Transaksi Tunai: hanya catat penambahan ke Tunai
    SELECT 
      t.tanggal,
      'Tunai' as aplikasi,
      'transaksi' as jenis,
      CONCAT('Transaksi: ', t.nama_item) as deskripsi,
      t.nominal as jumlah,
      t.user_id,
      t.created_at
    FROM transaksi t
    WHERE t.metode_pembayaran = 'Tunai'

    UNION ALL

    -- 4. Belanja Barang
    SELECT 
      b.tanggal,
      b.metode_pembayaran as aplikasi,
      'belanja' as jenis,
      CONCAT('Belanja: ', b.nama_barang, ' x', b.jumlah) as deskripsi,
      -b.total_belanja as jumlah,
      b.user_id,
      b.created_at
    FROM belanja b

    UNION ALL

    -- 5. Transfer Saldo (dari aplikasi)
    SELECT 
      tr.tanggal,
      tr.dari_aplikasi as aplikasi,
      'transfer' as jenis,
      CONCAT('Transfer ke ', tr.ke_aplikasi, ': ', tr.keterangan) as deskripsi,
      -tr.jumlah_transfer as jumlah,
      tr.user_id,
      tr.created_at
    FROM transfer tr

    UNION ALL

    -- 6. Transfer Saldo (ke aplikasi)
    SELECT 
      tr.tanggal,
      tr.ke_aplikasi as aplikasi,
      'transfer' as jenis,
      CONCAT('Transfer dari ', tr.dari_aplikasi, ': ', tr.keterangan) as deskripsi,
      tr.jumlah_transfer as jumlah,
      tr.user_id,
      tr.created_at
    FROM transfer tr

    UNION ALL

    -- 7. Update saldo manual (log)
    SELECT 
      l.tanggal,
      CASE 
        WHEN l.detail LIKE '%Tunai%' THEN 'Tunai'
        ELSE 
          TRIM(
            SUBSTRING_INDEX(
              SUBSTRING_INDEX(l.detail, ':', 1), 
              ' ', 
              -1
            )
          )
      END as aplikasi,
      'saldo' as jenis,
      l.deskripsi as deskripsi,
      CASE 
        WHEN l.deskripsi LIKE '%Tambah%' THEN 
          CAST(
            REPLACE(
              SUBSTRING_INDEX(
                SUBSTRING_INDEX(l.detail, ' ', -1), 
                ',', 
                1
              ), 
              'Rp', 
              ''
            ) AS DECIMAL(15,2)
          )
        WHEN l.deskripsi LIKE '%Kurangi%' THEN 
          -CAST(
            REPLACE(
              SUBSTRING_INDEX(
                SUBSTRING_INDEX(l.detail, ' ', -1), 
                ',', 
                1
              ), 
              'Rp', 
              ''
            ) AS DECIMAL(15,2)
          )
        ELSE 0
      END as jumlah,
      l.user_id,
      NOW() as created_at
    FROM log_aktivitas l
    WHERE l.jenis = 'saldo'
  ) mutasi
`;
  
      const params = [];
      const conditions = [];
  
      if (aplikasi) {
        conditions.push('aplikasi = ?');
        params.push(aplikasi);
      }
      if (start && end) {
        conditions.push('DATE(tanggal) BETWEEN ? AND ?');
        params.push(start, end);
      } else if (start) {
        conditions.push('DATE(tanggal) = ?');
        params.push(start);
      }
      if (jenis) {
        conditions.push('jenis = ?');
        params.push(jenis);
      }
  
      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
  
      query += ' ORDER BY tanggal DESC';
  
      const [rows] = await req.db.query(query, params);
  
      // Ambil data saldo harian dari tabel `saldo`
      const [saldoRows] = await req.db.query(`
        SELECT tanggal, aplikasi, saldo 
        FROM saldo 
        ORDER BY tanggal, aplikasi
      `);
  
      // Buat map: { '2025-08-24_Tunai': 1000000 }
      const saldoMap = {};
      saldoRows.forEach(s => {
        const key = `${s.tanggal.toISOString().split('T')[0]}_${s.aplikasi}`;
        saldoMap[key] = Number(s.saldo);
      });
  
      // Ambil nama user
      const userMap = {};
      const userPromises = rows.map(async (row) => {
        if (!userMap[row.user_id]) {
          try {
            const [userRows] = await req.db.query('SELECT nama FROM users WHERE id = ?', [row.user_id]);
            userMap[row.user_id] = userRows[0]?.nama || 'System';
          } catch (err) {
            userMap[row.user_id] = 'System';
          }
        }
        return { ...row, user: userMap[row.user_id] };
      });
  
      let data = await Promise.all(userPromises);
  
      // Hitung saldo sebelum & sesudah
      data = data.map(row => {
        const tanggalStr = row.tanggal.toISOString().split('T')[0];
        const key = `${tanggalStr}_${row.aplikasi}`;
        const saldoSesudah = saldoMap[key] || 0;
        const saldoSebelum = saldoSesudah - row.jumlah;
  
        return {
          ...row,
          saldo_sebelum: saldoSebelum,
          saldo_sesudah: saldoSesudah
        };
      });
  
      res.json({ success: true, rows: data });
    } catch (err) {
      console.error('❌ Gagal ambil mutasi saldo:', err.message || err);
      res.status(500).json({ success: false, msg: 'Gagal ambil data mutasi' });
    }
  };