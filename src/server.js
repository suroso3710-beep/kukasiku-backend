import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import session from 'express-session';
import mysql from 'mysql2/promise';

const app = express();
const PORT = process.env.PORT || 5000;

// Koneksi Database
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  enableKeepAlive: true,
  decimalNumbers: true,
});

// Middleware
app.use(cors({
  origin: 'http://localhost:5173',
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Attach pool ke req.db
app.use((req, res, next) => {
  req.db = pool;
  next();
});

// Session
app.use(session({
  secret: process.env.SESSION_SECRET || 'vsstore_secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60,
  },
}));

// Import Routes
import authRoutes from './routes/auth.js';
import transaksiRoutes from './routes/transaksi.js';
import barangRoutes from './routes/barang.js';
import saldoRoutes from './routes/saldo.js';
import belanjaRoutes from './routes/belanja.js';
import transferRoutes from './routes/transfer.js';
import laporanRoutes from './routes/laporan.js';
import editDeleteRoutes from './routes/editDelete.js';
import logRoutes from './routes/log.js';
import userRoutes from './routes/users.js';
import mutasiRoutes from './routes/mutasi.js';
import dashboardRoutes from './routes/dashboard.js';

// Daftarkan Routes
app.use('/api/auth', authRoutes);
app.use('/api/transaksi', transaksiRoutes);
app.use('/api/barang', barangRoutes);
app.use('/api/saldo', saldoRoutes);
app.use('/api/belanja', belanjaRoutes);
app.use('/api/transfer', transferRoutes);
app.use('/api/laporan', laporanRoutes);
app.use('/api/transaksi', editDeleteRoutes);
app.use('/api/log', logRoutes);
app.use('/api/users', userRoutes);
app.use('/api/laporan/mutasi', mutasiRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({ ok: true, at: new Date().toISOString() });
});

// Cek session
app.get('/api/me', (req, res) => {
  if (req.session.user) {
    return res.json({ success: true, user: req.session.user });
  }
  res.json({ success: false, user: null });
});

// Jalankan Server
app.listen(PORT, () => {
  console.log(`✅ Backend running at http://localhost:${PORT}`);
});