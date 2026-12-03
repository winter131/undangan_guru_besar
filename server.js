require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const mysql = require('mysql2/promise');

const app = express();
const PORT = Number(process.env.PORT || 3000);

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'db_undangan_guru_besar',
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
};

const rawTable = String(process.env.DB_TABLE || 'tamu').trim();
const TABLE_NAME = /^[a-zA-Z0-9_]+$/.test(rawTable) ? rawTable : 'tamu';
const rawAdminTable = String(process.env.DB_ADMIN_TABLE || `${TABLE_NAME}_admins`).trim();
const ADMIN_TABLE = /^[a-zA-Z0-9_]+$/.test(rawAdminTable) ? rawAdminTable : `${TABLE_NAME}_admins`;
const RSVP_DEADLINE_MS = new Date(process.env.RSVP_DEADLINE_ISO || '2026-12-07T23:59:59+07:00').getTime();
const SESSION_COOKIE = 'gb_admin_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto
  .createHash('sha256')
  .update(`gb-uib-secret:${dbConfig.database}:${dbConfig.user}:${dbConfig.password}`)
  .digest('hex');

const pool = mysql.createPool(dbConfig);

/* ---------- Password Hashing (scrypt + salt) & Signed Session Cookie ---------- */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

function createSessionToken(admin) {
  const payload = Buffer.from(
    JSON.stringify({ id: admin.id, u: admin.username, exp: Date.now() + SESSION_TTL_MS })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function readSession(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || !data.id || !data.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function setSessionCookie(res, admin) {
  const token = createSessionToken(admin);
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function requireAdmin(req, res, next) {
  const session = readSession(req);
  if (!session) return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
  req.admin = session;
  next();
}

const PUBLIC_DIR = path.join(__dirname, 'public');

app.use(express.json({ limit: '1mb' }));
app.use(express.static(PUBLIC_DIR));

function generateToken(length = 8) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function cleanPhone(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/[^\d+]/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('+')) return digits.slice(1);
  return digits;
}

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`${TABLE_NAME}\` (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      token VARCHAR(32) NOT NULL UNIQUE,
      nama VARCHAR(150) NOT NULL,
      instansi VARCHAR(200) DEFAULT NULL,
      no_wa VARCHAR(30) DEFAULT NULL,
      status ENUM('belum', 'hadir_luring', 'hadir_daring', 'tidak', 'hadir') NOT NULL DEFAULT 'belum',
      jumlah TINYINT UNSIGNED NOT NULL DEFAULT 1,
      alasan VARCHAR(300) DEFAULT NULL,
      ucapan TEXT DEFAULT NULL,
      confirmed_at DATETIME DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_status (status),
      INDEX idx_nama (nama)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  /* Safe migrations for existing tables */
  try {
    await pool.query(`ALTER TABLE \`${TABLE_NAME}\` ADD COLUMN alasan VARCHAR(300) DEFAULT NULL AFTER jumlah`);
  } catch (err) {
    if (err.code !== 'ER_DUP_FIELDNAME' && err.errno !== 1060) throw err;
  }
  try {
    await pool.query(
      `ALTER TABLE \`${TABLE_NAME}\` MODIFY COLUMN status ENUM('belum', 'hadir_luring', 'hadir_daring', 'tidak', 'hadir') NOT NULL DEFAULT 'belum'`
    );
  } catch (err) {
    console.warn('[DB] Peringatan migrasi ENUM status:', err.message);
  }

  /* Admin accounts table (default: admin / admin, hashed with scrypt) */
  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`${ADMIN_TABLE}\` (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(64) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [admins] = await pool.query(`SELECT id FROM \`${ADMIN_TABLE}\` LIMIT 1`);
  if (!admins.length) {
    await pool.query(
      `INSERT INTO \`${ADMIN_TABLE}\` (username, password_hash) VALUES (?, ?)`,
      ['admin', hashPassword('admin')]
    );
    console.log(`[DB] Akun default admin dibuat pada ${ADMIN_TABLE} (admin / admin).`);
  }
}

/* ---------- Health check ---------- */
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'undangan-guru-besar' });
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: dbConfig.database });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* ---------- Public Guest API (Strict Token) ---------- */
app.get('/api/guest/:token', async (req, res) => {
  const token = String(req.params.token || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{4,32}$/.test(token)) {
    return res.status(404).json({ error: 'Token undangan tidak valid.' });
  }
  try {
    const [rows] = await pool.query(
      `SELECT id, token, nama, instansi, status, jumlah, alasan, ucapan, confirmed_at FROM \`${TABLE_NAME}\` WHERE token = ? LIMIT 1`,
      [token]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Undangan tidak ditemukan.' });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat data undangan.', detail: err.message });
  }
});

app.post('/api/guest/:token/rsvp', async (req, res) => {
  if (!isNaN(RSVP_DEADLINE_MS) && Date.now() > RSVP_DEADLINE_MS) {
    return res.status(403).json({
      error: 'Batas waktu konfirmasi kehadiran (Senin, 7 Desember 2026) telah berakhir. Silakan hubungi panitia via WhatsApp.',
    });
  }
  const token = String(req.params.token || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{4,32}$/.test(token)) {
    return res.status(404).json({ error: 'Token undangan tidak valid.' });
  }

  const { nama, instansi, status, jumlah, ucapan } = req.body || {};
  const allowedStatuses = ['hadir_luring', 'hadir_daring', 'tidak'];
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ error: 'Pilih status kehadiran: Hadir Luring, Hadir Daring, atau Tidak Hadir.' });
  }

  const cleanNama = typeof nama === 'string' ? nama.trim().slice(0, 150) : '';
  if (!cleanNama) {
    return res.status(400).json({ error: 'Nama lengkap dan gelar tidak boleh kosong.' });
  }

  const cleanInstansi = typeof instansi === 'string' && instansi.trim() ? instansi.trim().slice(0, 200) : null;
  const cleanUcapan = typeof ucapan === 'string' && ucapan.trim() ? ucapan.trim().slice(0, 1000) : null;
  const parsedJumlah = status === 'hadir_luring'
    ? Math.min(5, Math.max(1, parseInt(jumlah, 10) || 1))
    : (status === 'hadir_daring' ? 1 : 0);

  try {
    const [existing] = await pool.query(`SELECT id FROM \`${TABLE_NAME}\` WHERE token = ? LIMIT 1`, [token]);
    if (!existing.length) {
      return res.status(404).json({ error: 'Tautan undangan tidak terdaftar.' });
    }

    await pool.query(
      `UPDATE \`${TABLE_NAME}\`
       SET nama = ?, instansi = ?, status = ?, jumlah = ?, ucapan = ?, confirmed_at = NOW()
       WHERE token = ?`,
      [cleanNama, cleanInstansi, status, parsedJumlah, cleanUcapan, token]
    );

    const [updated] = await pool.query(
      `SELECT id, token, nama, instansi, status, jumlah, ucapan, confirmed_at FROM \`${TABLE_NAME}\` WHERE token = ? LIMIT 1`,
      [token]
    );
    res.json(updated[0]);
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan konfirmasi.', detail: err.message });
  }
});

/* ---------- Admin Auth API ---------- */
app.get('/api/auth/me', (req, res) => {
  const session = readSession(req);
  if (!session) return res.status(401).json({ authenticated: false });
  res.json({ authenticated: true, id: session.id, username: session.u });
});

app.post('/api/auth/login', async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!username || !password) {
    return res.status(400).json({ error: 'Username dan password wajib diisi.' });
  }
  try {
    const [rows] = await pool.query(
      `SELECT id, username, password_hash FROM \`${ADMIN_TABLE}\` WHERE username = ? LIMIT 1`,
      [username]
    );
    if (!rows.length || !verifyPassword(password, rows[0].password_hash)) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }
    setSessionCookie(res, rows[0]);
    res.json({ ok: true, username: rows[0].username });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memproses login.', detail: err.message });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/change-credentials', requireAdmin, async (req, res) => {
  const currentPassword = String(req.body?.current_password || '');
  const newUsername = String(req.body?.new_username || '').trim().slice(0, 64);
  const newPassword = String(req.body?.new_password || '');

  if (!currentPassword) {
    return res.status(400).json({ error: 'Masukkan password saat ini untuk verifikasi.' });
  }
  if (!newUsername) {
    return res.status(400).json({ error: 'Username baru tidak boleh kosong.' });
  }
  if (newPassword && newPassword.length < 4) {
    return res.status(400).json({ error: 'Password baru minimal 4 karakter.' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT id, username, password_hash FROM \`${ADMIN_TABLE}\` WHERE id = ? LIMIT 1`,
      [req.admin.id]
    );
    if (!rows.length || !verifyPassword(currentPassword, rows[0].password_hash)) {
      return res.status(401).json({ error: 'Password saat ini salah.' });
    }

    const nextHash = newPassword ? hashPassword(newPassword) : rows[0].password_hash;
    await pool.query(
      `UPDATE \`${ADMIN_TABLE}\` SET username = ?, password_hash = ? WHERE id = ?`,
      [newUsername, nextHash, rows[0].id]
    );

    const updated = { id: rows[0].id, username: newUsername };
    setSessionCookie(res, updated);
    res.json({ ok: true, username: newUsername });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Username tersebut sudah digunakan.' });
    }
    res.status(500).json({ error: 'Gagal memperbarui akun admin.', detail: err.message });
  }
});

/* ---------- Admin / Panitia API (Protected) ---------- */
app.use('/api/admin', requireAdmin);

app.get('/api/admin/guests', async (_req, res) => {
  try {
    const [guests] = await pool.query(
      `SELECT id, token, nama, instansi, no_wa, status, jumlah, alasan, ucapan, confirmed_at, created_at, updated_at
       FROM \`${TABLE_NAME}\`
       ORDER BY id DESC`
    );

    const summary = { total: guests.length, hadir_luring: 0, hadir_daring: 0, tidak: 0, belum: 0 };
    for (const g of guests) {
      if (g.status === 'hadir_luring' || g.status === 'hadir') {
        summary.hadir_luring++;
      } else if (g.status === 'hadir_daring') {
        summary.hadir_daring++;
      } else if (g.status === 'tidak') {
        summary.tidak++;
      } else {
        summary.belum++;
      }
    }

    res.json({ summary, guests });
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil daftar tamu.', detail: err.message });
  }
});

app.post('/api/admin/guests', async (req, res) => {
  const body = req.body || {};
  const rawList = Array.isArray(body.items) ? body.items : [body];

  const items = rawList
    .map((item) => ({
      nama: typeof item?.nama === 'string' ? item.nama.trim().slice(0, 150) : '',
      instansi: typeof item?.instansi === 'string' && item.instansi.trim() ? item.instansi.trim().slice(0, 200) : null,
      no_wa: cleanPhone(item?.no_wa),
    }))
    .filter((item) => item.nama.length > 0);

  if (!items.length) {
    return res.status(400).json({ error: 'Masukkan minimal 1 nama tamu undangan.' });
  }

  const created = [];
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const item of items) {
      let inserted = false;
      for (let attempt = 0; attempt < 5 && !inserted; attempt++) {
        const token = generateToken(8);
        try {
          const [result] = await conn.query(
            `INSERT INTO \`${TABLE_NAME}\` (token, nama, instansi, no_wa) VALUES (?, ?, ?, ?)`,
            [token, item.nama, item.instansi, item.no_wa]
          );
          created.push({
            id: result.insertId,
            token,
            nama: item.nama,
            instansi: item.instansi,
            no_wa: item.no_wa,
            status: 'belum',
            jumlah: 1,
            ucapan: null,
          });
          inserted = true;
        } catch (err) {
          if (err.code !== 'ER_DUP_ENTRY') throw err;
        }
      }
      if (!inserted) throw new Error('Gagal membuat token unik.');
    }
    await conn.commit();
    res.status(201).json({ count: created.length, guests: created });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: 'Gagal menambah tamu undangan.', detail: err.message });
  } finally {
    conn.release();
  }
});

app.put('/api/admin/guests/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ error: 'ID tidak valid.' });

  const { nama, instansi, no_wa, status, ucapan } = req.body || {};
  const cleanNama = typeof nama === 'string' ? nama.trim().slice(0, 150) : '';
  if (!cleanNama) return res.status(400).json({ error: 'Nama tamu tidak boleh kosong.' });

  const cleanInstansi = typeof instansi === 'string' && instansi.trim() ? instansi.trim().slice(0, 200) : null;
  const cleanWa = cleanPhone(no_wa);
  const validStatus = ['belum', 'hadir_luring', 'hadir_daring', 'tidak'].includes(status) ? status : 'belum';
  const parsedJumlah = validStatus === 'tidak' ? 0 : 1;
  const cleanUcapan = typeof ucapan === 'string' && ucapan.trim() ? ucapan.trim().slice(0, 1000) : null;

  try {
    const [result] = await pool.query(
      `UPDATE \`${TABLE_NAME}\`
       SET nama = ?, instansi = ?, no_wa = ?, status = ?, jumlah = ?, ucapan = ?,
           confirmed_at = CASE WHEN ? = 'belum' THEN NULL ELSE COALESCE(confirmed_at, NOW()) END
       WHERE id = ?`,
      [cleanNama, cleanInstansi, cleanWa, validStatus, parsedJumlah, cleanUcapan, validStatus, id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Tamu tidak ditemukan.' });

    const [rows] = await pool.query(`SELECT * FROM \`${TABLE_NAME}\` WHERE id = ? LIMIT 1`, [id]);
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Gagal memperbarui data tamu.', detail: err.message });
  }
});

app.delete('/api/admin/guests/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ error: 'ID tidak valid.' });

  try {
    const [result] = await pool.query(`DELETE FROM \`${TABLE_NAME}\` WHERE id = ?`, [id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Tamu tidak ditemukan.' });
    res.json({ ok: true, id });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus tamu.', detail: err.message });
  }
});

/* ---------- Convenience Route for /admin ---------- */
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

async function start() {
  try {
    await ensureSchema();
    console.log(`[DB] Terhubung ke MySQL (${dbConfig.database}.${TABLE_NAME}) & tabel siap.`);
  } catch (err) {
    console.error(`[DB] Peringatan: belum bisa konek ke MySQL (${err.message}). Cek .env dan pastikan MySQL menyala.`);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Undangan berjalan di http://localhost:${PORT}`);
    console.log(`[Server] Dashboard Panitia di http://localhost:${PORT}/admin`);
  });
}

start();
