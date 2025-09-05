// backend/src/controllers/laporanBelanjaController.js

/**
 * GET /api/belanja/laporan
 * Ambil semua data belanja (bisa difilter)
 */
export const getLaporanBelanja = async (req, res) => {
  try {
    let query = `
      SELECT 
        id, jenis_belanja, nama_barang, jumlah, harga_per_item, 
        total_belanja, metode_pembayaran, supplier, tanggal 
      FROM belanja
    `;

    const params = [];
    const conditions = [];

    const { tanggal_mulai, tanggal_akhir, jenis, metode, supplier } = req.query;

    if (tanggal_mulai) {
      conditions.push('tanggal >= ?');
      params.push(tanggal_mulai + ' 00:00:00');
    }
    if (tanggal_akhir) {
      conditions.push('tanggal <= ?');
      params.push(tanggal_akhir + ' 23:59:59');
    }
    if (jenis) {
      conditions.push('jenis_belanja = ?');
      params.push(jenis);
    }
    if (metode) {
      conditions.push('metode_pembayaran = ?');
      params.push(metode);
    }
    if (supplier) {
      conditions.push('supplier LIKE ?');
      params.push(`%${supplier}%`);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY tanggal DESC';

    const [rows] = await req.db.query(query, params);

    // ✅ Kembalikan sebagai { success: true, data: [...] }
    res.json({ success: true,  rows });
  } catch (err) {
    console.error('Gagal ambil laporan belanja:', err);
    res.status(500).json({ success: false, msg: 'Gagal ambil laporan belanja' });
  }
};

/**
 * POST /api/belanja/export
 * Export data belanja ke CSV
 */
// backend/src/controllers/laporanBelanjaController.js

/**
 * POST /api/belanja/export
 * Export semua data belanja ke CSV + ringkasan
 */
export const exportLaporanBelanja = async (req, res) => {
  try {
    // Ambil semua data belanja dari database
    const [belanjaData] = await req.db.query(`
      SELECT 
        id, jenis_belanja, nama_barang, jumlah, harga_per_item, 
        total_belanja, metode_pembayaran, supplier, catatan, tanggal, user_id
      FROM belanja 
      ORDER BY tanggal DESC
    `);

    if (belanjaData.length === 0) {
      return res.status(400).json({ 
        success: false, 
        msg: 'Tidak ada data belanja untuk diekspor' 
      });
    }

    // Ambil nama user dari session
    const user = req.session.user?.nama || 'System';

    let csv = "No,Tanggal,Jam,Jenis Belanja,Nama Item,Jumlah,Harga per Item,Total Belanja,Metode Pembayaran,Supplier,Catatan,User\n";

    belanjaData.forEach((b, i) => {
      const tgl = new Date(b.tanggal);
      const tanggal = tgl.toLocaleDateString('id-ID');
      const jam = tgl.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      const jenis = b.jenis_belanja === 'pengeluaran' ? 'Pengeluaran Konter' : 'Belanja Barang';

      csv += `${i + 1},"${tanggal}","${jam}","${jenis}","${b.nama_barang}",${b.jumlah},${b.harga_per_item},${b.total_belanja},"${b.metode_pembayaran}","${b.supplier || ''}","${b.catatan || ''}","${user}"\n`;
    });

    // === RINGKASAN ===
    csv += "\nRINGKASAN LAPORAN BELANJA\n";

    const totalBelanja = belanjaData.reduce((sum, b) => sum + Number(b.total_belanja), 0);
    const belanjaBarang = belanjaData.filter(b => b.jenis_belanja !== 'pengeluaran');
    const pengeluaranKonter = belanjaData.filter(b => b.jenis_belanja === 'pengeluaran');
    const totalBelanjaBarang = belanjaBarang.reduce((sum, b) => sum + Number(b.total_belanja), 0);
    const totalPengeluaranKonter = pengeluaranKonter.reduce((sum, b) => sum + Number(b.total_belanja), 0);
    const totalItem = belanjaData.reduce((sum, b) => sum + Number(b.jumlah), 0);

    csv += `Total Belanja,${totalBelanja}\n`;
    csv += `Total Belanja Barang,${totalBelanjaBarang}\n`;
    csv += `Total Pengeluaran Konter,${totalPengeluaranKonter}\n`;
    csv += `Total Item Dibeli,${totalItem}\n`;
    csv += `Total Transaksi,${belanjaData.length}\n`;

    const rataRata = belanjaData.length > 0 ? Math.round(totalBelanja / belanjaData.length) : 0;
    csv += `Rata-rata per Transaksi,${rataRata}\n`;

    // Ringkasan per metode pembayaran
    csv += "\nRINGKASAN PER METODE PEMBAYARAN\n";
    const metodeMap = {};
    belanjaData.forEach(b => {
      const metode = b.metode_pembayaran || 'Tunai';
      if (!metodeMap[metode]) metodeMap[metode] = { count: 0, total: 0 };
      metodeMap[metode].count++;
      metodeMap[metode].total += Number(b.total_belanja);
    });
    Object.entries(metodeMap).forEach(([metode, data]) => {
      csv += `${metode},${data.count} transaksi,Rp ${data.total.toLocaleString()}\n`;
    });

    // Ringkasan per supplier
    csv += "\nRINGKASAN PER SUPPLIER\n";
    const supplierMap = {};
    belanjaData.forEach(b => {
      const supplier = b.supplier || 'Tidak diketahui';
      if (!supplierMap[supplier]) supplierMap[supplier] = { count: 0, total: 0 };
      supplierMap[supplier].count++;
      supplierMap[supplier].total += Number(b.total_belanja);
    });
    Object.entries(supplierMap).forEach(([supp, data]) => {
      csv += `${supp},${data.count} transaksi,Rp ${data.total.toLocaleString()}\n`;
    });

    // Metadata
    csv += `\nDiekspor pada,${new Date().toLocaleString('id-ID')}\n`;
    csv += `Diekspor oleh,${user}\n`;

    // Kirim sebagai file
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=Laporan_Belanja_${new Date().toISOString().split('T')[0]}.csv`);
    res.status(200).send(csv);
  } catch (err) {
    console.error('Gagal export laporan belanja:', err);
    res.status(500).json({ success: false, msg: 'Gagal ekspor laporan' });
  }
};