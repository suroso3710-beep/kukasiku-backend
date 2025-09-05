// backend/src/controllers/laporanTransferController.js

/**
 * GET /api/transfer/laporan
 * Ambil semua data transfer (bisa difilter)
 */
export const getLaporanTransfer = async (req, res) => {
  try {
    let query = `
      SELECT 
        dari_aplikasi, ke_aplikasi, jumlah_transfer, biaya_admin, jumlah_diterima, 
        keterangan, tanggal, user_id
      FROM transfer
    `;

    const params = [];
    const conditions = [];

    const { tanggal_mulai, tanggal_akhir } = req.query;

    if (tanggal_mulai) {
      conditions.push('tanggal >= ?');
      params.push(tanggal_mulai + ' 00:00:00');
    }
    if (tanggal_akhir) {
      conditions.push('tanggal <= ?');
      params.push(tanggal_akhir + ' 23:59:59');
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY tanggal DESC';

    const [rows] = await req.db.query(query, params);

    res.json({ success: true,  rows });
  } catch (err) {
    console.error('Gagal ambil laporan transfer:', err);
    res.status(500).json({ success: false, msg: 'Gagal ambil laporan transfer' });
  }
};

/**
 * POST /api/transfer/export
 * Export laporan transfer ke CSV
 */
export const exportLaporanTransfer = async (req, res) => {
  const { data } = req.body;

  if (!Array.isArray(data) || data.length === 0) {
    return res.status(400).json({ 
      success: false, 
      msg: 'Tidak ada data untuk diekspor' 
    });
  }

  let csv = 'No,Tanggal,Jam,Dari Aplikasi,Ke Aplikasi,Transfer,Diterima,Admin,Keterangan,User\n';

  data.forEach((t, i) => {
    const tgl = new Date(t.tanggal);
    const tanggal = tgl.toLocaleDateString('id-ID');
    const jam = tgl.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const user = req.session.user?.nama || 'System';

    csv += `${i + 1},"${tanggal}","${jam}","${t.dari_aplikasi}","${t.ke_aplikasi}",${t.jumlah_transfer},${t.jumlah_diterima},${t.biaya_admin},"${t.keterangan || ''}","${user}"\n`;
  });

  const totalTransfer = data.reduce((sum, t) => sum + t.jumlah_diterima, 0);
  const totalBiayaAdmin = data.reduce((sum, t) => sum + t.biaya_admin, 0);

  csv += `\nRINGKASAN LAPORAN TRANSFER\n`;
  csv += `Total Transfer,${totalTransfer}\n`;
  csv += `Total Biaya Admin,${totalBiayaAdmin}\n`;

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=Laporan_Transfer_${new Date().toISOString().split('T')[0]}.csv`);
  res.status(200).send(csv);
};