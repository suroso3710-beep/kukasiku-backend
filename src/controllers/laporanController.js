// backend/src/controllers/laporanController.js

export const getLaporanTransaksi = async (req, res) => {
    try {
      let query = `
        SELECT 
          t.id, t.tanggal, t.jenis, t.nama_item, t.nominal, t.harga_modal, t.keuntungan,
          t.metode_pembayaran, t.aplikasi, t.user_id, u.username AS user
        FROM transaksi t
        LEFT JOIN users u ON t.user_id = u.id
      `;
      const params = [];
      const conditions = [];
  
      const { user, start, end, aplikasi } = req.query;
  
      if (user) {
        conditions.push('u.username = ?');
        params.push(user);
      }
      if (start && end) {
        conditions.push('DATE(t.tanggal) BETWEEN ? AND ?');
        params.push(start, end);
      } else if (start) {
        conditions.push('DATE(t.tanggal) = ?');
        params.push(start);
      }
      if (aplikasi) {
        conditions.push('t.aplikasi = ?');
        params.push(aplikasi);
      }
  
      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
      query += ' ORDER BY t.tanggal DESC';
  
      const [rows] = await req.db.query(query, params);
      res.json({ success: true,  rows });
    } catch (err) {
      console.error('Gagal ambil laporan:', err);
      res.status(500).json({ success: false, msg: 'Gagal ambil laporan' });
    }
  };
  
  /**
   * POST /api/laporan/export
   * Export laporan transaksi ke CSV
   */
  export const exportLaporanTransaksi = async (req, res) => {
    try {
      const { data, filteredData } = req.body;
      const exportData = data || filteredData; // ✅ Terima dua kemungkinan
  
      if (!Array.isArray(exportData) || exportData.length === 0) {
        return res.status(400).json({ success: false, msg: 'Tidak ada data untuk diekspor' });
      }
  
      let csv = 'No,Tanggal,Jam,Jenis Transaksi,Item/Layanan,Nominal,Modal,Keuntungan,Metode Pembayaran,Aplikasi Digunakan,User,Margin (%)\n';
  
      exportData.forEach((t, i) => {
        const tanggalObj = t.tanggal ? new Date(t.tanggal) : new Date();
        const tanggal = isNaN(tanggalObj.getTime()) 
          ? 'Invalid Date' 
          : tanggalObj.toLocaleDateString('id-ID');
        const jam = isNaN(tanggalObj.getTime()) 
          ? '--:--' 
          : tanggalObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  
        const nominal = t.nominal || 0;
        const harga_modal = t.harga_modal || 0;
        const keuntungan = t.keuntungan || 0;
        const margin = harga_modal > 0 ? ((keuntungan / harga_modal) * 100).toFixed(1) : '0';
  
        csv += `${i + 1},"${tanggal}","${jam}","${t.jenis}","${t.nama_item}",${nominal},${harga_modal},${keuntungan},"${t.metode_pembayaran}","${t.aplikasi || 'Tunai'}","${t.user || 'System'}",${margin}%\n`;
      });
  
      // === RINGKASAN ===
      const totalPenjualan = exportData.reduce((sum, t) => sum + (t.nominal || 0), 0);
      const totalKeuntungan = exportData.reduce((sum, t) => sum + (t.keuntungan || 0), 0);
      const totalTransaksi = exportData.length;
      const totalModal = totalPenjualan - totalKeuntungan;
      const rataRata = totalTransaksi > 0 ? Math.round(totalPenjualan / totalTransaksi) : 0;
      const rataRataMargin = totalModal > 0 ? ((totalKeuntungan / totalModal) * 100).toFixed(1) : '0';
  
      csv += `\nRINGKASAN LAPORAN TRANSAKSI\n`;
      csv += `Total Transaksi,${totalTransaksi}\n`;
      csv += `Total Penjualan,${totalPenjualan}\n`;
      csv += `Total Keuntungan,${totalKeuntungan}\n`;
      csv += `Total Modal,${totalModal}\n`;
      csv += `Rata-rata per Transaksi,${rataRata}\n`;
      csv += `Rata-rata Margin,${rataRataMargin}%\n`;
  
      // Ringkasan per jenis
      const jenisGroup = {};
      exportData.forEach(t => {
        if (!jenisGroup[t.jenis]) jenisGroup[t.jenis] = { count: 0, nominal: 0, keuntungan: 0 };
        jenisGroup[t.jenis].count++;
        jenisGroup[t.jenis].nominal += t.nominal || 0;
        jenisGroup[t.jenis].keuntungan += t.keuntungan || 0;
      });
  
      csv += `\nRINGKASAN PER JENIS TRANSAKSI\n`;
      Object.keys(jenisGroup).forEach(jenis => {
        const g = jenisGroup[jenis];
        csv += `${jenis},${g.count} transaksi,Rp ${g.nominal.toLocaleString()},Rp ${g.keuntungan.toLocaleString()}\n`;
      });
  
      // Metadata
      csv += `\nDiekspor pada,${new Date().toLocaleString('id-ID')}\n`;
      csv += `Diekspor oleh,${req.session.user?.username || 'System'}\n`;
  
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename=Laporan_Transaksi_${new Date().toISOString().split('T')[0]}.csv`);
      res.status(200).send(csv);
    } catch (err) {
      console.error('❌ Gagal export laporan:', err);
      res.status(500).json({ success: false, msg: 'Gagal ekspor laporan' });
    }
  };