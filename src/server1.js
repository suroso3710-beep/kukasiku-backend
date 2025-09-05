import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import session from 'express-session';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const app = express();
const PORT = process.env.PORT || 5000;

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  enableKeepAlive: true,
  decimalNumbers: true,   // ← tambahkan ini
});



app.use(cors({
  origin: "http://localhost:5173",
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ✅ Session config
app.use(session({
  secret: process.env.SESSION_SECRET || "vsstore_secret",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false, // false di localhost
    sameSite: "lax",
    maxAge: 1000 * 60 * 60, // 1 jam
  }
}));

// --- Middleware auth
function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ success: false, msg: "Unauthorized" });
  next();
}

// --- Healthcheck
app.get("/api/health", (req, res) => res.json({ ok: true, at: new Date().toISOString() }));

// --- Check session (dipanggil AuthContext di React)
app.get("/api/me", (req, res) => {
  if (req.session.user) {
    return res.json({ success: true, user: req.session.user });
  }
  res.json({ success: false, user: null });
});

// --- Login
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;
  try {
    const [rows] = await pool.query("SELECT * FROM users WHERE username=? LIMIT 1", [username]);
    if (rows.length === 0) return res.json({ success: false, message: "User tidak ditemukan" });

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.json({ success: false, message: "Password salah" });

    const safeUser = { id: user.id, username: user.username, role: user.role, nama: user.nama };
    req.session.user = safeUser;

    return res.json({ success: true, user: safeUser });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ success: false, message: "Terjadi kesalahan server" });
  }
});

// --- Logout
app.post("/api/logout", (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});




// ================= API TRANSAKSI =================

/**
 * Helper: tambah/kurang saldo harian
 * selalu catat baik Tunai maupun Non-Tunai
 */
async function adjustSaldo(conn, aplikasi, deltaNominal) {
  if (!aplikasi || !Number.isFinite(Number(deltaNominal))) return;
  await conn.query(
    `INSERT INTO saldo (tanggal, aplikasi, saldo)
     VALUES (CURDATE(), ?, ?)
     ON DUPLICATE KEY UPDATE saldo = saldo + VALUES(saldo)`,
    [aplikasi, Number(deltaNominal)]
  );
}

// ================= GET TRANSAKSI HARI INI =================
app.get("/api/transaksi", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT t.id, t.tanggal, t.jenis, t.nama_item, t.nominal, t.keuntungan, 
              t.metode_pembayaran, t.aplikasi, t.jumlah, u.username 
       FROM transaksi t
       LEFT JOIN users u ON u.id = t.user_id
       WHERE DATE(t.tanggal) = CURDATE()
       ORDER BY t.tanggal DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("Gagal ambil transaksi:", err);
    res.status(500).json({ success: false, msg: "Gagal ambil transaksi" });
  }
});

// ================= SIMPAN TRANSAKSI =================
app.post("/api/transaksi", requireAuth, async (req, res) => {
  let { jenis, nama_item, nominal, keuntungan, metode_pembayaran, aplikasi, jumlah } = req.body;

  if (!jenis || !nama_item || !nominal) {
    return res.json({ success: false, msg: "Data transaksi kurang" });
  }

  nominal = Number(nominal);
  jumlah = Number(jumlah || 1);
  metode_pembayaran = metode_pembayaran || "Tunai";
  aplikasi = aplikasi || "Tunai";

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let laba = 0;

    if (jenis === "Aksesoris") {
      // 1) Validasi stok & hitung laba
      const [rows] = await conn.query("SELECT * FROM barang WHERE nama=? LIMIT 1", [nama_item]);
      if (rows.length === 0) throw new Error("Barang tidak ditemukan");

      const brg = rows[0];
      if ((brg.stok || 0) < jumlah) throw new Error("Stok tidak cukup");

      const totalHB = Number(brg.harga_beli || 0) * jumlah;
      const totalHJ = Number(brg.harga_jual || 0) * jumlah;
      laba = totalHJ - totalHB;

      // 2) Update stok
      await conn.query("UPDATE barang SET stok = stok - ? WHERE id=?", [jumlah, brg.id]);

      // 3) Tambahkan uang masuk ke metode pembayaran (Tunai / Non-Tunai)
      await adjustSaldo(conn, metode_pembayaran, nominal);
    } else {
      // Non-aksesoris
      laba = Number(keuntungan || 0);

      // Modal keluar dari aplikasi
      await adjustSaldo(conn, aplikasi, -nominal);

      // Uang diterima ke metode pembayaran
      await adjustSaldo(conn, metode_pembayaran, nominal);
    }

    // Insert transaksi
    await conn.query(
      `INSERT INTO transaksi 
        (tanggal, jenis, nama_item, nominal, keuntungan, metode_pembayaran, aplikasi, jumlah, user_id)
       VALUES (NOW(),?,?,?,?,?,?,?,?)`,
      [
        jenis,
        nama_item,
        nominal,
        laba,
        metode_pembayaran,
        aplikasi,
        jumlah,
        req.session.user.id,
      ]
    );

    // Log aktivitas
    await conn.query(
      `INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id) 
       VALUES (NOW(), ?, ?, ?, ?)`,
      [
        "Transaksi",
        `${jenis}: ${nama_item}`,
        `Nominal: ${nominal}, Keuntungan: ${laba}, Metode: ${metode_pembayaran}, App: ${aplikasi}`,
        req.session.user.id,
      ]
    );

    await conn.commit();
    res.json({ success: true, msg: "Transaksi berhasil disimpan" });
  } catch (err) {
    await conn.rollback();
    console.error("Gagal simpan transaksi:", err);
    res.status(500).json({ success: false, msg: err.message || "Gagal simpan transaksi" });
  } finally {
    conn.release();
  }
});

// ================= GET SALDO HARI INI =================
app.get("/api/saldo", requireAuth, async (req, res) => {
  try {
    const tanggal = req.query.tanggal || new Date().toISOString().slice(0, 10);
    const [rows] = await pool.query(
      `SELECT aplikasi, saldo FROM saldo WHERE tanggal = ?`,
      [tanggal]
    );
    const saldoObj = {};
    rows.forEach((r) => {
      saldoObj[r.aplikasi] = Number(r.saldo);
    });
    res.json({ success: true, saldo: saldoObj });
  } catch (err) {
    console.error("Gagal ambil saldo:", err);
    res.status(500).json({ success: false, msg: "Gagal ambil saldo" });
  }
});



//
// =============== API BARANG ===============
//

// ✅ Ambil semua barang
app.get("/api/barang", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, nama, harga_beli, harga_jual, stok FROM barang ORDER BY nama ASC"
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, msg: "Gagal ambil barang" });
  }
});

// ✅ Tambah barang baru
app.post("/api/barang", requireAuth, async (req, res) => {
  const { nama, harga_beli, harga_jual, stok } = req.body;

  if (!nama || !harga_beli || !harga_jual) {
    return res.json({ success: false, msg: "Data barang kurang lengkap" });
  }

  try {
    const [result] = await pool.query(
      "INSERT INTO barang (nama, harga_beli, harga_jual, stok) VALUES (?,?,?,?)",
      [nama, harga_beli, harga_jual, stok || 0]
    );

    res.json({
      success: true,
      data: { id: result.insertId, nama, harga_beli, harga_jual, stok: stok || 0 },
    });
  } catch (err) {
    console.error("Gagal tambah barang:", err);
    res.status(500).json({ success: false, msg: "Gagal tambah barang" });
  }
});

// ✅ Update barang
app.put("/api/barang/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  const { nama, harga_beli, harga_jual, stok } = req.body;

  try {
    await pool.query(
      "UPDATE barang SET nama=?, harga_beli=?, harga_jual=?, stok=? WHERE id=?",
      [nama, harga_beli, harga_jual, stok, id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error("Gagal update barang:", err);
    res.status(500).json({ success: false, msg: "Gagal update barang" });
  }
});

// ✅ Hapus barang
app.delete("/api/barang/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query("DELETE FROM barang WHERE id=?", [id]);
    res.json({ success: true });
  } catch (err) {
    console.error("Gagal hapus barang:", err);
    res.status(500).json({ success: false, msg: "Gagal hapus barang" });
  }
});

//
// ===========================================
//
//
// =============== API SALDO =================
//

// 🔹 Ambil saldo per tanggal
app.get("/api/saldo", requireAuth, async (req, res) => {
  const tanggal = req.query.tanggal || new Date().toISOString().slice(0, 10);

  try {
    const [rows] = await pool.query(
      "SELECT aplikasi, saldo FROM saldo WHERE tanggal=?",
      [tanggal]
    );

    // bentuk data jadi object { Brimo: 0, Dana: 0, ... }
    const saldoMap = {};
    rows.forEach((r) => {
      saldoMap[r.aplikasi] = Number(r.saldo);
    });

    res.json({ success: true, saldo: saldoMap });
  } catch (err) {
    console.error("Gagal ambil saldo:", err);
    res.status(500).json({ success: false, msg: "Gagal ambil saldo" });
  }
});

// 🔹 Simpan saldo (admin only)
app.post("/api/saldo", requireAuth, async (req, res) => {
  if (req.session.user.role !== "admin") {
    return res.status(403).json({ success: false, msg: "Hanya admin yang bisa input saldo" });
  }

  const { tanggal, saldo } = req.body;
  if (!tanggal || !saldo) {
    return res.json({ success: false, msg: "Data saldo tidak lengkap" });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const apps = Object.keys(saldo);

    for (const app of apps) {
      const value = saldo[app] || 0;

      await conn.query(
        `INSERT INTO saldo (tanggal, aplikasi, saldo) 
         VALUES (?, ?, ?) 
         ON DUPLICATE KEY UPDATE saldo=?`,
        [tanggal, app, value, value]
      );
    }

    // Log aktivitas
    await conn.query(
      `INSERT INTO log_aktivitas (tanggal, jenis, deskripsi, detail, user_id) 
       VALUES (NOW(), 'Saldo', 'Input saldo harian', ?, ?)`,
      [JSON.stringify(saldo), req.session.user.id]
    );

    await conn.commit();
    res.json({ success: true, msg: "Saldo berhasil disimpan" });
  } catch (err) {
    await conn.rollback();
    console.error("Gagal simpan saldo:", err);
    res.status(500).json({ success: false, msg: "Gagal simpan saldo" });
  } finally {
    conn.release();
  }
});

// 🔹 Rekap saldo (range tanggal)
app.get("/api/saldo/rekap", requireAuth, async (req, res) => {
  const { tgl_awal, tgl_akhir } = req.query;
  if (!tgl_awal || !tgl_akhir) {
    return res.json({ success: false, msg: "Range tanggal diperlukan" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT tanggal, aplikasi, saldo 
       FROM saldo 
       WHERE tanggal BETWEEN ? AND ? 
       ORDER BY tanggal DESC, aplikasi ASC`,
      [tgl_awal, tgl_akhir]
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("Gagal ambil rekap saldo:", err);
    res.status(500).json({ success: false, msg: "Gagal ambil rekap saldo" });
  }
});

// ================= API BELANJA =================

// Helper: adjustSaldo (sudah ada, pastikan tersedia)
async function adjustSaldo(conn, aplikasi, deltaNominal) {
  if (!aplikasi || !Number.isFinite(Number(deltaNominal))) return;
  await conn.query(
    `INSERT INTO saldo (tanggal, aplikasi, saldo)
     VALUES (CURDATE(), ?, ?)
     ON DUPLICATE KEY UPDATE saldo = saldo + VALUES(saldo)`,
    [aplikasi, Number(deltaNominal)]
  );
}

// 🔹 GET: Riwayat belanja hari ini
app.get("/api/belanja/riwayat-hari-ini", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT 
          id, jenis_belanja, nama_barang, jumlah, harga_per_item, 
          harga_jual, total_belanja, metode_pembayaran, supplier, catatan, tanggal 
       FROM belanja 
       WHERE DATE(tanggal) = CURDATE()
       ORDER BY tanggal DESC`
    );
    res.json({ success: true,  rows });
  } catch (err) {
    console.error("Gagal ambil riwayat belanja:", err);
    res.status(500).json({ success: false, msg: "Gagal ambil riwayat belanja" });
  }
});

// 🔹 POST: Simpan belanja
app.post("/api/belanja", requireAuth, async (req, res) => {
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
    return res.json({ success: false, msg: "Data belanja tidak lengkap." });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Simpan ke tabel belanja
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

    // Jika belanja barang → update stok & harga jual
    if (jenis_belanja === 'barang') {
      const [rows] = await conn.query("SELECT * FROM barang WHERE nama = ? LIMIT 1", [nama_barang]);
      if (rows.length > 0) {
        await conn.query(
          "UPDATE barang SET stok = stok + ?, harga_jual = ? WHERE nama = ?",
          [jumlah, harga_jual, nama_barang]
        );
      } else {
        await conn.query(
          "INSERT INTO barang (nama, harga_beli, harga_jual, stok) VALUES (?, ?, ?, ?)",
          [nama_barang, harga_per_item, harga_jual, jumlah]
        );
      }
    }

    // Kurangi saldo dari metode pembayaran
    await adjustSaldo(conn, metode_pembayaran, -total_belanja);

    // Log aktivitas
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
    console.error("Gagal simpan belanja:", err);
    res.status(500).json({ success: false, msg: err.message || "Gagal menyimpan belanja." });
  } finally {
    conn.release();
  }
});



app.listen(PORT, () => {
  console.log(`✅ Backend running at http://localhost:${PORT}`);
});
