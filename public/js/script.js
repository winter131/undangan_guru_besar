(function () {
  var $ = function (id) { return document.getElementById(id); };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Konfigurasi Acara & Tautan ---------- */
  var EVENT_ISO = "2026-12-11T08:00:00+07:00";
  var RSVP_DEADLINE_ISO = "2026-12-07T23:59:59+07:00"; /* Setelah 7 Des 2026 tombol konfirmasi ditutup */
  var BUKU_ORASI_URL = "https://linktr.ee/UIB2026";   /* URL Buku Orasi */
  var TWIBBON_URL = "https://linktr.ee/UIB2026";      /* URL Twibbon */
  var ORASI_RINA_URL = "https://orasi-prof-rina.vercel.app/"; /* URL Naskah Orasi Prof. Rina */
  var ORASI_WISNU_URL = "https://orasi-prof-wisnu.vercel.app"; /* URL Naskah Orasi Prof. Wisnu */

  /* ---------- Opening Gate ("OPEN INVITATION") ---------- */
  var gate = $('openingGate'), openBtn = $('openInviteBtn'), cover = $('top');
  var opened = false;

  function openInvitation(scrollToTarget) {
    if (opened) return;
    opened = true;
    document.body.classList.remove('locked');
    if (gate) gate.classList.add('opened');
    sizeCv();
    onScroll();
    if (!reduce) setTimeout(function () { confetti(true); }, 250);
    setTimeout(function () {
      var targetEl = scrollToTarget ? document.querySelector(scrollToTarget) : cover;
      if (targetEl) targetEl.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    }, 80);
  }

  if (openBtn) {
    openBtn.addEventListener('click', function () { openInvitation('#top'); });
  }
  if (window.location.hash && ['#salam', '#orasi', '#acara', '#rsvp'].indexOf(window.location.hash) >= 0) {
    openInvitation(window.location.hash);
  }

  /* ---------- Buku Orasi & Twibbon links ---------- */
  function wireOptionalLink(id, url, label) {
    var el = $(id);
    if (!el) return;
    if (url) {
      el.href = url;
    } else {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        alert('Tautan ' + label + ' akan segera diperbarui oleh panitia.');
      });
    }
  }
  wireOptionalLink('btnBukuOrasi', BUKU_ORASI_URL, 'Buku Orasi');
  wireOptionalLink('btnTwibbon', TWIBBON_URL, 'Twibbon');
  wireOptionalLink('linkOrasiRina', ORASI_RINA_URL, 'Naskah Orasi Prof. Rina');
  wireOptionalLink('linkOrasiWisnu', ORASI_WISNU_URL, 'Naskah Orasi Prof. Wisnu');

  /* ---------- scroll: progress bar & nav ---------- */
  var bar = $('bar'), nav = $('nav');
  function onScroll() {
    var h = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, scrollY / h) : 0) + ')';
    if (opened && cover) {
      nav.classList.toggle('show', scrollY > (cover.offsetTop + cover.offsetHeight * 0.45));
    }
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  /* ---------- reveal on scroll ---------- */
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    [].slice.call(document.querySelectorAll('.rv')).forEach(function (el, i) {
      el.style.animationDelay = ((i % 3) * 0.07) + 's';
      io.observe(el);
    });
  }

  /* ---------- subtle stage bokeh on cover only ---------- */
  var cv = $('dust'), cx = cv.getContext('2d'), parts = [], W = 0, H = 0, visible = true;
  function sizeCv() {
    if (!cv || !cover) return;
    W = cv.width = cover.offsetWidth || window.innerWidth;
    H = cv.height = cover.offsetHeight || window.innerHeight;
  }
  sizeCv(); addEventListener('resize', sizeCv);

  for (var i = 0; i < 22; i++) {
    parts.push({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 2.2 + 0.8,
      vy: Math.random() * 0.00018 + 0.00006,
      a: Math.random() * 0.32 + 0.12,
      p: Math.random() * 6.28
    });
  }

  function drawGradCap(ctx, x, y, size, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.42);
    ctx.lineTo(size, 0);
    ctx.lineTo(0, size * 0.42);
    ctx.lineTo(-size, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-size * 0.52, size * 0.24);
    ctx.lineTo(-size * 0.52, size * 0.58);
    ctx.quadraticCurveTo(0, size * 0.84, size * 0.52, size * 0.58);
    ctx.lineTo(size * 0.52, size * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(size * 0.76, size * 0.08);
    ctx.lineTo(size * 0.84, size * 0.7);
    ctx.stroke();
    ctx.restore();
  }

  function dust(t) {
    if (W && H) {
      cx.clearRect(0, 0, W, H);
      parts.forEach(function (p) {
        p.y -= p.vy * 16; if (p.y < -0.03) { p.y = 1.03; p.x = Math.random(); }
        var x = (p.x + Math.sin(t / 2800 + p.p) * 0.01) * W, y = p.y * H;
        cx.globalAlpha = p.a * (0.55 + 0.45 * Math.sin(t / 1100 + p.p));
        cx.fillStyle = '#f3d883';
        cx.beginPath(); cx.arc(x, y, p.r, 0, 6.283); cx.fill();
      });
    }
    if (visible) requestAnimationFrame(dust);
  }
  if (!reduce) {
    requestAnimationFrame(dust);
    if ('IntersectionObserver' in window && cover) {
      new IntersectionObserver(function (es) { var v = es[0].isIntersecting; if (v && !visible) { visible = true; requestAnimationFrame(dust); } visible = v; }).observe(cover);
    }
  }

  /* ---------- countdown ---------- */
  if (EVENT_ISO) {
    var target = new Date(EVENT_ISO).getTime();
    if (!isNaN(target)) {
      $('count').classList.add('on');
      var tick = function () {
        var d = Math.max(0, target - Date.now());
        $('cd').textContent = Math.floor(d / 864e5);
        $('ch').textContent = Math.floor(d % 864e5 / 36e5);
        $('cm').textContent = Math.floor(d % 36e5 / 6e4);
        $('cs').textContent = Math.floor(d % 6e4 / 1e3);
      };
      tick(); setInterval(tick, 1000);
    }
  }

  /* ---------- subtle ceremonial graduation burst ---------- */
  function confetti(isOpening) {
    if (reduce) return;
    var c = $('confetti'), g = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    var cols = ['#f3d883', '#c9962c', '#ecd79a', '#ffffff'];
    var ps = [];
    var count = isOpening ? 42 : 85;
    for (var i = 0; i < count; i++) {
      var fromLeft = isOpening && i % 2 === 0;
      ps.push({
        x: isOpening ? (fromLeft ? innerWidth * 0.14 : innerWidth * 0.86) + (Math.random() - .5) * 90 : innerWidth / 2 + (Math.random() - .5) * 140,
        y: isOpening ? innerHeight * 0.72 : innerHeight * 0.64,
        vx: isOpening ? (fromLeft ? (Math.random() * 6.5 + 1.5) : -(Math.random() * 6.5 + 1.5)) : (Math.random() - .5) * 13,
        vy: -Math.random() * 13 - 5,
        s: Math.random() * 5.5 + 3.5,
        c: cols[i % cols.length],
        r: Math.random() * 6.28,
        vr: (Math.random() - .5) * .22,
        cap: i % 8 === 0
      });
    }
    var t0 = performance.now();
    var dur = isOpening ? 2400 : 2600;
    (function f(t) {
      g.clearRect(0, 0, c.width, c.height);
      var k = (t - t0) / dur;
      ps.forEach(function (p) {
        p.vy += 0.26; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.r += p.vr;
        g.save();
        g.globalAlpha = Math.max(0, 0.85 * (1 - Math.pow(k, 1.3)));
        g.fillStyle = p.c;
        if (p.cap) {
          drawGradCap(g, p.x, p.y, p.s * 1.35, p.r);
        } else {
          g.translate(p.x, p.y); g.rotate(p.r); g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        }
        g.restore();
      });
      if (k < 1) requestAnimationFrame(f); else g.clearRect(0, 0, c.width, c.height);
    })(t0);
  }

  /* ---------- RSVP (Strict Token + Luring/Daring/Tidak Hadir + Cutoff 7 Des 2026) ---------- */
  var form = $('rsvpForm'), statusEl = $('status'), done = $('done'), strictNotice = $('strictNotice');
  var guestToken = null, saving = false;

  function isRsvpClosed() {
    var deadline = new Date(RSVP_DEADLINE_ISO).getTime();
    return !isNaN(deadline) && Date.now() > deadline;
  }

  function enforceRsvpDeadline() {
    if (!isRsvpClosed()) return false;
    var btn = $('kirim');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'KONFIRMASI DITUTUP';
      btn.style.cursor = 'not-allowed';
    }
    var ubahBtn = $('ubah');
    if (ubahBtn) {
      ubahBtn.disabled = true;
      ubahBtn.style.display = 'none';
    }
    ['nama', 'instansi', 'stLuring', 'stDaring', 'stTidak', 'jml1', 'jml2', 'ucapan'].forEach(function (id) {
      if ($(id)) $(id).disabled = true;
    });
    setStatus('Batas waktu konfirmasi kehadiran (Senin, 7 Desember 2026) telah berakhir. Silakan hubungi panitia (Hanifah) via WhatsApp.', 'err');
    return true;
  }

  function getSelectedStatus() {
    if ($('stDaring') && $('stDaring').checked) return 'hadir_daring';
    if ($('stTidak') && $('stTidak').checked) return 'tidak';
    return 'hadir_luring';
  }

  function statusLabel(st) {
    if (st === 'hadir_luring' || st === 'hadir') return 'Hadir Luring';
    if (st === 'hadir_daring') return 'Hadir Daring';
    return 'Tidak Hadir';
  }

  function getJumlah() {
    return $('jml2') && $('jml2').checked ? 2 : 1;
  }

  function val() {
    var st = getSelectedStatus();
    return {
      nama: $('nama').value.trim(),
      instansi: $('instansi').value.trim(),
      status: st,
      jumlah: st === 'hadir_luring' ? getJumlah() : (st === 'hadir_daring' ? 1 : 0),
      ucapan: $('ucapan').value.trim()
    };
  }
  function setStatus(msg, cls) { statusEl.textContent = msg; statusEl.className = 'status ' + (cls || ''); }

  function syncJumlah() {
    var wrap = $('jumlahWrap');
    if (wrap) wrap.style.display = getSelectedStatus() === 'hadir_luring' ? 'block' : 'none';
    syncWa();
  }

  function syncWa() {
    var v = val();
    var stText = statusLabel(v.status) + (v.status === 'hadir_luring' ? ' (' + v.jumlah + ' orang)' : '');
    var t = 'Konfirmasi Kehadiran Sidang Terbuka Senat Pengukuhan Guru Besar UIB\n'
      + 'Nama: ' + (v.nama || '-') + '\n'
      + 'Jabatan/Instansi: ' + (v.instansi || '-') + '\n'
      + 'Status: ' + stText
      + '\nUcapan: ' + (v.ucapan || '(sesuaikan isi teks disini)');
    $('waLink').href = 'https://wa.me/6281365739973?text=' + encodeURIComponent(t);
  }

  ['stLuring', 'stDaring', 'stTidak'].forEach(function (i) { if ($(i)) $(i).addEventListener('change', syncJumlah); });
  ['jml1', 'jml2'].forEach(function (i) { if ($(i)) $(i).addEventListener('change', syncWa); });
  ['nama', 'instansi', 'ucapan'].forEach(function (i) { if ($(i)) $(i).addEventListener('input', syncWa); });
  syncJumlah();

  function showStrictBlock(title, text) {
    form.style.display = 'none';
    done.style.display = 'none';
    if (title) $('strictTitle').textContent = title;
    if (text) $('strictText').textContent = text;
    strictNotice.hidden = false;
  }

  function showDone(v, celebrate) {
    strictNotice.hidden = true;
    form.style.display = 'none';
    done.style.display = 'block';
    done.classList.remove('show'); void done.offsetWidth; done.classList.add('show');
    var isAttend = v.status === 'hadir_luring' || v.status === 'hadir_daring' || v.status === 'hadir';
    $('doneTitle').textContent = v.status === 'hadir_daring'
      ? 'Terima kasih, kehadiran daring Anda tercatat'
      : isAttend
        ? 'Terima kasih, kehadiran luring Anda tercatat'
        : 'Terima kasih, konfirmasi Anda tercatat';
    var jumlahNote = (v.status === 'hadir_luring' || v.status === 'hadir') ? (' (' + (v.jumlah || 1) + ' orang)') : '';
    $('doneText').textContent = isAttend
      ? (v.nama + ' · ' + statusLabel(v.status) + jumlahNote + '. Sampai jumpa di acara.')
      : (v.nama + '. Kami memahami dan menghargai kabar dari Anda.');
    if (celebrate && isAttend) confetti(false);
  }

  $('ubah').addEventListener('click', function () {
    done.style.display = 'none'; form.style.display = 'grid'; if ($('ucapan')) $('ucapan').focus();
  });

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (enforceRsvpDeadline()) return;
    if (!guestToken) {
      showStrictBlock('Tautan Undangan Khusus Diperlukan', 'Konfirmasi RSVP hanya dapat dilakukan melalui tautan undangan khusus dari panitia.');
      return;
    }
    var v = val();
    if (!v.nama) { setStatus('Isi nama lengkap dan gelar Anda terlebih dahulu.', 'err'); $('nama').focus(); return; }
    if (saving) return;
    saving = true; $('kirim').disabled = true; setStatus('Menyimpan konfirmasi...');
    try {
      var res = await fetch('/api/guest/' + encodeURIComponent(guestToken) + '/rsvp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(v)
      });
      var data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan konfirmasi.');
      setStatus('');
      showDone(data, true);
    } catch (err) {
      setStatus(err.message || 'Konfirmasi belum tersimpan. Coba kirim lagi, atau gunakan tautan WhatsApp.', 'err');
    }
    saving = false; $('kirim').disabled = false;
  });

  /* ---------- Load Guest by ?to=<token> ---------- */
  async function loadGuest() {
    var params = new URLSearchParams(window.location.search);
    var token = (params.get('to') || '').trim().toLowerCase();
    if (!token) {
      showStrictBlock(
        'Tautan Undangan Khusus Diperlukan',
        'Untuk validasi kehadiran, konfirmasi RSVP hanya dapat dilakukan melalui tautan undangan khusus yang dibagikan oleh panitia.'
      );
      return;
    }
    try {
      var res = await fetch('/api/guest/' + encodeURIComponent(token));
      if (!res.ok) {
        showStrictBlock(
          'Tautan Undangan Tidak Valid',
          'Kode undangan pada tautan ini tidak terdaftar. Mohon periksa kembali tautan yang dikirimkan oleh panitia.'
        );
        return;
      }
      var guest = await res.json();
      guestToken = guest.token;

      /* Personalisasi Opening Gate "Kepada Yth:" */
      if ($('gateGuestName')) $('gateGuestName').textContent = guest.nama;
      if ($('gateGuestOrg')) $('gateGuestOrg').textContent = guest.instansi || '';

      /* Personalisasi Salam */
      var greetEl = $('greetTo');
      greetEl.textContent = '';
      greetEl.appendChild(document.createTextNode('Kepada Yth. '));
      var strong = document.createElement('strong');
      strong.textContent = guest.nama;
      greetEl.appendChild(strong);
      if (guest.instansi) {
        greetEl.appendChild(document.createTextNode(' (' + guest.instansi + ')'));
      }
      greetEl.appendChild(document.createTextNode(','));

      /* Isi form RSVP sesuai data tamu */
      $('nama').value = guest.nama || '';
      $('instansi').value = guest.instansi || '';
      $('ucapan').value = guest.ucapan || '';
      if (guest.status === 'tidak') {
        $('stTidak').checked = true;
      } else if (guest.status === 'hadir_daring') {
        $('stDaring').checked = true;
      } else {
        $('stLuring').checked = true;
        if (Number(guest.jumlah) >= 2 && $('jml2')) { $('jml2').checked = true; }
        else if ($('jml1')) { $('jml1').checked = true; }
      }
      syncJumlah();

      if (guest.status === 'hadir_luring' || guest.status === 'hadir_daring' || guest.status === 'hadir' || guest.status === 'tidak') {
        showDone(guest, false);
      }
    } catch (err) {
      showStrictBlock(
        'Server Undangan Belum Terhubung',
        'Pastikan server lokal (npm run dev) sedang berjalan untuk memuat data undangan dan konfirmasi RSVP.'
      );
    }
  }

  enforceRsvpDeadline();
  loadGuest();
})();
