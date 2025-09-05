export const getBarang = async (req, res) => {
  try {
    const [rows] = await req.db.query(
      'SELECT id, nama, harga_beli, harga_jual, stok FROM barang ORDER BY nama ASC'
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, msg: 'Gagal ambil barang' });
  }
};

export const tambahBarang = async (req, res) => {
  const { nama, harga_beli, harga_jual, stok } = req.body;
  if (!nama || !harga_beli || !harga_jual) {
    return res.json({ success: false, msg: 'Data barang kurang lengkap' });
  }

  try {
    const [result] = await req.db.query(
      'INSERT INTO barang (nama, harga_beli, harga_jual, stok) VALUES (?,?,?,?)',
      [nama, harga_beli, harga_jual, stok || 0]
    );
    res.json({
      success: true,
      data: { id: result.insertId, nama, harga_beli, harga_jual, stok: stok || 0 },
    });
  } catch (err) {
    console.error('Gagal tambah barang:', err);
    res.status(500).json({ success: false, msg: 'Gagal tambah barang' });
  }
};

export const updateBarang = async (req, res) => {
  const { id } = req.params;
  const { nama, harga_beli, harga_jual, stok } = req.body;
  try {
    await req.db.query(
      'UPDATE barang SET nama=?, harga_beli=?, harga_jual=?, stok=? WHERE id=?',
      [nama, harga_beli, harga_jual, stok, id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Gagal update barang:', err);
    res.status(500).json({ success: false, msg: 'Gagal update barang' });
  }
};

export const hapusBarang = async (req, res) => {
  const { id } = req.params;
  try {
    await req.db.query('DELETE FROM barang WHERE id=?', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Gagal hapus barang:', err);
    res.status(500).json({ success: false, msg: 'Gagal hapus barang' });
  }
};