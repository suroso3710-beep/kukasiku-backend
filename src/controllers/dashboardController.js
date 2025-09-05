// backend/src/controllers/dashboardController.js

export const getDashboardSummary = async (req, res) => {
    try {
      // Ambil total dari SEMUA transaksi (seperti di tab Laporan)
      const [trxAll] = await req.db.query(`
        SELECT 
          COALESCE(SUM(nominal), 0) AS penjualan,
          COALESCE(SUM(keuntungan), 0) AS keuntungan,
          COUNT(*) AS transaksi
        FROM transaksi
      `);
  
      // Ambil total saldo (semua aplikasi hari ini)
      const today = new Date().toISOString().split('T')[0];
      const [totalSaldoRows] = await req.db.query(`
        SELECT COALESCE(SUM(saldo), 0) AS total_saldo 
        FROM saldo 
        WHERE tanggal = ?
      `, [today]);
      const totalSaldo = totalSaldoRows[0].total_saldo;
  
      // Total Modal Barang
      const [modalRows] = await req.db.query(`
        SELECT COALESCE(SUM(harga_beli * stok), 0) AS modal 
        FROM barang
      `);
      const totalModalBarang = modalRows[0].modal;
  
      // Total Omset Seluruhnya (sama dengan penjualan, bisa disamakan)
      const totalOmsetSeluruhnya = trxAll[0].penjualan;
  
      res.json({
        success: true,
        penjualan: parseFloat(trxAll[0].penjualan),
        keuntungan: parseFloat(trxAll[0].keuntungan),
        transaksi: parseInt(trxAll[0].transaksi),
        totalSaldo,
        totalModalBarang,
        totalOmsetSeluruhnya
      });
    } catch (err) {
      console.error('❌ Gagal ambil ringkasan dashboard:', err);
      res.status(500).json({
        success: false,
        msg: 'Gagal ambil data dashboard'
      });
    }
  };