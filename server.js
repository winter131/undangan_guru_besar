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

const pool = mysql.createPool(dbConfig);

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
}

/* ---------- Health check ---------- */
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
  const token = String(req.params.token || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{4,32}$/.test(token)) {
    return res.status(404).json({ error: 'Token undangan tidak valid.' });
  }

  const { nama, instansi, status, ucapan } = req.body || {};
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
  const parsedJumlah = status === 'tidak' ? 0 : 1;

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

/* ---------- Admin / Panitia API ---------- */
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
