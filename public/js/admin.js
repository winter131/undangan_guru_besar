(function () {
  const $ = (id) => document.getElementById(id);
  let allGuests = [];
  let activeFilter = 'all';
  let searchQuery = '';

  /* ---------- Toast ---------- */
  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  /* ---------- Helpers ---------- */
  function inviteUrl(token) {
    return `${window.location.origin}/?to=${encodeURIComponent(token)}`;
  }

  function waShareUrl(guest) {
    const link = inviteUrl(guest.token);
    const namaJabatan = guest.instansi ? `${guest.nama} (${guest.instansi})` : guest.nama;
    const pesan =
      `Yth. Bapak/Ibu ${namaJabatan},\n\n` +
      `Dengan hormat,\n\n` +
      `Kami mengundang Bapak/Ibu untuk berkenan hadir dalam *Sidang Terbuka Senat Pengukuhan Guru Besar Universitas Internasional Batam* atas pengukuhan:\n\n` +
      `1. *Prof. Rina Shahriyani Shahrullah, S.H., MCL, Ph.D.* \u2013 Guru Besar bidang Hukum Bisnis Internasional.\n` +
      `2. *Prof. Dr. Wisnu Yuwono, S.E., M.M., CRM., MCE.* \u2013 Guru Besar bidang Inovasi Bisnis dan Pemberdayaan UMKM.\n\n` +
      `Adapun kegiatan tersebut akan diselenggarakan pada:\n` +
      `\u{1F5D3}\uFE0F *Hari/Tanggal:* Jumat, 11 Desember 2026\n` +
      `\u23F0 *Waktu:* 08.00 s.d. 11.00 WIB\n` +
      `\u{1F4CD} *Tempat:* Aula Lantai 1, Gedung FK UIB, Batam\n\n` +
      `Untuk informasi lebih lanjut mengenai undangan lengkap dan susunan acara, serta konfirmasi kehadiran, Bapak/Ibu dapat mengakses tautan berikut:\n\n` +
      `\u{1F517} ${link}\n\n` +
      `Kami mohon kesediaan Bapak/Ibu untuk melakukan konfirmasi kehadiran paling lambat *Senin, 7 Desember 2026*. Besar harapan kami Bapak/Ibu dapat hadir dan turut memberikan dukungan serta kehormatan pada acara tersebut. Atas perhatian dan kesediaan Bapak/Ibu, kami ucapkan terima kasih.\n\n` +
      `Hormat kami,\n` +
      `*Panitia Pengukuhan Guru Besar*\n` +
      `Universitas Internasional Batam`;
    const phone = guest.no_wa ? guest.no_wa.replace(/[^\d]/g, '') : '';
    const params = new URLSearchParams();
    if (phone) params.set('phone', phone);
    params.set('text', pesan);
    return `https://api.whatsapp.com/send?${params.toString()}`;
  }

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseBulkLines(text) {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split('|').map((p) => p.trim());
        return {
          nama: parts[0] || '',
          instansi: parts[1] || '',
          no_wa: parts[2] || '',
        };
      })
      .filter((item) => item.nama.length > 0);
  }

  /* ---------- Health & Load ---------- */
  async function checkHealth() {
    const pill = $('dbStatus');
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      if (res.ok && data.ok) {
        pill.textContent = `MySQL Aktif · ${data.database}`;
        pill.className = 'db-pill ok';
      } else {
        throw new Error(data.error || 'DB error');
      }
    } catch (err) {
      pill.textContent = 'MySQL Belum Terhubung';
      pill.className = 'db-pill err';
    }
  }

  async function loadGuests() {
    try {
      const res = await fetch('/api/admin/guests');
      if (res.status === 401) {
        showLogin();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat tamu');

      allGuests = data.guests || [];
      const s = data.summary || { total: 0, hadir_luring: 0, hadir_daring: 0, tidak: 0, belum: 0 };
      $('stTotal').textContent = s.total;
      $('stLuring').textContent = s.hadir_luring;
      $('stDaring').textContent = s.hadir_daring;
      $('stTidak').textContent = s.tidak;
      $('stBelum').textContent = s.belum;

      renderTable();
    } catch (err) {
      $('guestRows').innerHTML = `<tr><td colspan="5" class="empty">Gagal memuat data: ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function renderTable() {
    const tbody = $('guestRows');
    const q = searchQuery.toLowerCase();
    const filtered = allGuests.filter((g) => {
      const normalized = g.status === 'hadir' ? 'hadir_luring' : g.status;
      if (activeFilter !== 'all' && normalized !== activeFilter) return false;
      if (!q) return true;
      return (
        (g.nama || '').toLowerCase().includes(q) ||
        (g.instansi || '').toLowerCase().includes(q) ||
        (g.token || '').toLowerCase().includes(q)
      );
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty">${allGuests.length ? 'Tidak ada tamu yang cocok dengan filter.' : 'Belum ada tamu undangan. Tambahkan nama di atas.'
        }</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((g, idx) => {
        const badgeLabel =
          g.status === 'hadir_luring' || g.status === 'hadir'
            ? `Hadir Luring · ${g.jumlah || 1} org`
            : g.status === 'hadir_daring'
              ? 'Hadir Daring'
              : g.status === 'tidak'
                ? 'Tidak Hadir'
                : 'Belum Konfirmasi';

        const confirmTime = g.confirmed_at ? `<span class="confirm-time">${escapeHtml(formatDate(g.confirmed_at))}</span>` : '';
        const url = inviteUrl(g.token);

        return `
        <tr data-id="${g.id}">
          <td>${idx + 1}</td>
          <td>
            <span class="guest-name">${escapeHtml(g.nama)}</span>
            ${g.instansi ? `<span class="guest-sub">${escapeHtml(g.instansi)}</span>` : ''}
            <span class="token-code">?to=${escapeHtml(g.token)}</span>
          </td>
          <td>
            <span class="badge ${g.status}">${badgeLabel}</span>
            ${confirmTime}
          </td>
          <td class="ucapan-cell">${g.ucapan ? escapeHtml(g.ucapan) : '<span style="opacity:.45">—</span>'}</td>
          <td style="text-align:right">
            <div class="actions">
              <button type="button" class="act-btn copy" data-action="copy" data-token="${escapeHtml(g.token)}" title="Salin Link Undangan">
                <svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              </button>
              <a class="act-btn wa" href="${escapeHtml(waShareUrl(g))}" target="_blank" rel="noopener" title="Share via WhatsApp">
                <svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
              </a>
              <a class="act-btn" href="${escapeHtml(url)}" target="_blank" rel="noopener" title="Buka Preview Undangan">
                <svg viewBox="0 0 24 24"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              </a>
              <button type="button" class="act-btn" data-action="edit" data-id="${g.id}" title="Edit Tamu">
                <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
              </button>
              <button type="button" class="act-btn del" data-action="delete" data-id="${g.id}" title="Hapus Tamu">
                <svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
              </button>
            </div>
          </td>
        </tr>`;
      })
      .join('');
  }

  /* ---------- Tabs ---------- */
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      const target = btn.dataset.tab;
      $('bulkForm').classList.toggle('active', target === 'bulk');
      $('singleForm').classList.toggle('active', target === 'single');
    });
  });

  /* ---------- Bulk Count ---------- */
  $('bulkInput').addEventListener('input', () => {
    const count = parseBulkLines($('bulkInput').value).length;
    $('bulkCount').textContent = `${count} nama`;
  });

  /* ---------- Submit Bulk ---------- */
  $('bulkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const items = parseBulkLines($('bulkInput').value);
    if (!items.length) {
      showToast('Masukkan minimal 1 nama tamu terlebih dahulu.');
      return;
    }
    const btn = $('bulkBtn');
    btn.disabled = true;
    try {
      const res = await fetch('/api/admin/guests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan');
      $('bulkInput').value = '';
      $('bulkCount').textContent = '0 nama';
      showToast(`${data.count} undangan berhasil ditambahkan!`);
      await loadGuests();
    } catch (err) {
      showToast('Error: ' + err.message);
    }
    btn.disabled = false;
  });

  /* ---------- Submit Single ---------- */
  $('singleForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nama = $('inNama').value.trim();
    if (!nama) return;
    const btn = $('singleBtn');
    btn.disabled = true;
    try {
      const res = await fetch('/api/admin/guests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama,
          instansi: $('inInstansi').value.trim(),
          no_wa: $('inWa').value.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan');
      $('singleForm').reset();
      showToast(`Undangan untuk "${nama}" berhasil ditambahkan!`);
      await loadGuests();
    } catch (err) {
      showToast('Error: ' + err.message);
    }
    btn.disabled = false;
  });

  /* ---------- Search & Filter ---------- */
  $('searchInput').addEventListener('input', (e) => {
    searchQuery = e.target.value.trim();
    renderTable();
  });

  document.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter;
      renderTable();
    });
  });

  $('refreshBtn').addEventListener('click', () => {
    checkHealth();
    loadGuests();
    showToast('Data diperbarui.');
  });

  /* ---------- Export CSV ---------- */
  $('exportCsv').addEventListener('click', () => {
    if (!allGuests.length) {
      showToast('Belum ada data untuk di-export.');
      return;
    }
    const header = ['Nama', 'Instansi', 'No WA', 'Status', 'Ucapan', 'Link Undangan', 'Waktu Konfirmasi'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const statusText = (s) =>
      s === 'hadir_luring' || s === 'hadir' ? 'Hadir Luring' : s === 'hadir_daring' ? 'Hadir Daring' : s === 'tidak' ? 'Tidak Hadir' : 'Belum Konfirmasi';
    const rows = allGuests.map((g) =>
      [g.nama, g.instansi, g.no_wa, statusText(g.status), g.ucapan, inviteUrl(g.token), g.confirmed_at || '']
        .map(esc)
        .join(',')
    );
    const csv = '\uFEFF' + [header.map(esc).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'rekap-undangan-guru-besar.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  /* ---------- Row Actions (Copy / Edit / Delete) ---------- */
  $('guestRows').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === 'copy') {
      const url = inviteUrl(btn.dataset.token);
      try {
        await navigator.clipboard.writeText(url);
        showToast(`Link disalin: ${url}`);
      } catch {
        prompt('Salin link undangan berikut:', url);
      }
      return;
    }

    const id = Number(btn.dataset.id);
    const guest = allGuests.find((g) => g.id === id);
    if (!guest) return;

    if (action === 'edit') {
      $('edId').value = guest.id;
      $('edNama').value = guest.nama || '';
      $('edInstansi').value = guest.instansi || '';
      $('edWa').value = guest.no_wa || '';
      $('edStatus').value = guest.status === 'hadir' ? 'hadir_luring' : (guest.status || 'belum');
      $('edUcapan').value = guest.ucapan || '';
      $('editModal').hidden = false;
      $('edNama').focus();
      return;
    }

    if (action === 'delete') {
      if (!confirm(`Hapus undangan atas nama "${guest.nama}"?`)) return;
      try {
        const res = await fetch(`/api/admin/guests/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Gagal menghapus');
        showToast(`Undangan "${guest.nama}" dihapus.`);
        await loadGuests();
      } catch (err) {
        showToast('Error: ' + err.message);
      }
    }
  });

  /* ---------- Edit Modal ---------- */
  function closeModal() {
    $('editModal').hidden = true;
  }
  $('closeModal').addEventListener('click', closeModal);
  $('cancelModal').addEventListener('click', closeModal);
  $('editModal').addEventListener('click', (e) => {
    if (e.target === $('editModal')) closeModal();
  });

  $('editForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('edId').value;
    try {
      const res = await fetch(`/api/admin/guests/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama: $('edNama').value.trim(),
          instansi: $('edInstansi').value.trim(),
          no_wa: $('edWa').value.trim(),
          status: $('edStatus').value,
          ucapan: $('edUcapan').value.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal update');
      closeModal();
      showToast('Data tamu diperbarui.');
      await loadGuests();
    } catch (err) {
      showToast('Error: ' + err.message);
    }
  });

  /* ---------- Auth: Login, Logout, Ganti Akun ---------- */
  let currentUsername = 'admin';

  function showLogin() {
    $('adminApp').hidden = true;
    $('loginScreen').hidden = false;
    $('loginErr').textContent = '';
    setTimeout(() => $('loginUser').focus(), 50);
  }

  function showDashboard(username) {
    currentUsername = username || 'admin';
    $('loginScreen').hidden = true;
    $('adminApp').hidden = false;
    $('accountBtn').textContent = `Akun (${currentUsername})`;
    checkHealth();
    loadGuests();
  }

  async function checkAuth() {
    try {
      const res = await fetch('/api/auth/me');
      if (!res.ok) {
        showLogin();
        return;
      }
      const data = await res.json();
      if (data.authenticated) {
        showDashboard(data.username);
      } else {
        showLogin();
      }
    } catch {
      showLogin();
    }
  }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('loginBtn');
    const errEl = $('loginErr');
    errEl.textContent = '';
    btn.disabled = true;
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: $('loginUser').value.trim(),
          password: $('loginPass').value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login gagal.');
      $('loginForm').reset();
      showDashboard(data.username);
      showToast(`Selamat datang, ${data.username}!`);
    } catch (err) {
      errEl.textContent = err.message;
    }
    btn.disabled = false;
  });

  $('logoutBtn').addEventListener('click', async () => {
    try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {}
    showLogin();
    showToast('Anda telah keluar.');
  });

  function closeAccountModal() {
    $('accountModal').hidden = true;
    $('accountForm').reset();
    $('accErr').textContent = '';
  }

  $('accountBtn').addEventListener('click', () => {
    $('accNewUser').value = currentUsername;
    $('accCurrentPass').value = '';
    $('accNewPass').value = '';
    $('accErr').textContent = '';
    $('accountModal').hidden = false;
    $('accCurrentPass').focus();
  });
  $('closeAccountModal').addEventListener('click', closeAccountModal);
  $('cancelAccountModal').addEventListener('click', closeAccountModal);
  $('accountModal').addEventListener('click', (e) => {
    if (e.target === $('accountModal')) closeAccountModal();
  });

  $('accountForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('saveAccountBtn');
    const errEl = $('accErr');
    errEl.textContent = '';
    btn.disabled = true;
    try {
      const res = await fetch('/api/auth/change-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_password: $('accCurrentPass').value,
          new_username: $('accNewUser').value.trim(),
          new_password: $('accNewPass').value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui akun.');
      currentUsername = data.username;
      $('accountBtn').textContent = `Akun (${currentUsername})`;
      closeAccountModal();
      showToast('Akun admin berhasil diperbarui!');
    } catch (err) {
      errEl.textContent = err.message;
    }
    btn.disabled = false;
  });

  /* ---------- Init ---------- */
  checkAuth();
})();
