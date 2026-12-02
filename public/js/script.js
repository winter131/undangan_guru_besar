(function(){
  var $ = function(id){return document.getElementById(id);};
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Tanggal acara: Jumat, 11 Desember 2026 pukul 08:00 WIB */
  var EVENT_ISO = "2026-12-11T08:00:00+07:00";

  /* ---------- scroll: progress bar, nav, rundown fill ---------- */
  var bar=$('bar'), nav=$('nav'), cover=$('top'), list=$('rundown'), fill=$('fill');
  var items=[].slice.call(list.querySelectorAll('li'));
  function onScroll(){
    var h=document.documentElement.scrollHeight-innerHeight;
    bar.style.transform='scaleX('+(h>0?Math.min(1,scrollY/h):0)+')';
    nav.classList.toggle('show', scrollY>cover.offsetHeight*0.55);
    var r=list.getBoundingClientRect(), mid=innerHeight*0.62;
    var f=Math.max(0,Math.min(r.height-12, mid-r.top));
    fill.style.height=f+'px';
    items.forEach(function(li){
      var t=li.getBoundingClientRect().top+14;
      li.classList.toggle('on', t<mid);
    });
  }
  addEventListener('scroll',onScroll,{passive:true});
  addEventListener('resize',onScroll);
  onScroll();

  /* ---------- reveal on scroll ---------- */
  if('IntersectionObserver' in window && !reduce){
    var io=new IntersectionObserver(function(es){
      es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target);} });
    },{threshold:0.12});
    [].slice.call(document.querySelectorAll('.rv')).forEach(function(el,i){
      el.style.animationDelay=((i%3)*0.07)+'s';
      io.observe(el);
    });
  }

  /* ---------- subtle stage bokeh on cover only (clean & formal) ---------- */
  var cv=$('dust'), cx=cv.getContext('2d'), parts=[], W=0, H=0, visible=true;
  function sizeCv(){W=cv.width=cover.offsetWidth;H=cv.height=cover.offsetHeight;}
  sizeCv(); addEventListener('resize',sizeCv);

  for(var i=0;i<22;i++){
    parts.push({
      x:Math.random(),
      y:Math.random(),
      r:Math.random()*2.2+0.8,
      vy:Math.random()*0.00018+0.00006,
      a:Math.random()*0.32+0.12,
      p:Math.random()*6.28
    });
  }

  function drawGradCap(ctx, x, y, size, angle){
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -size*0.42);
    ctx.lineTo(size, 0);
    ctx.lineTo(0, size*0.42);
    ctx.lineTo(-size, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-size*0.52, size*0.24);
    ctx.lineTo(-size*0.52, size*0.58);
    ctx.quadraticCurveTo(0, size*0.84, size*0.52, size*0.58);
    ctx.lineTo(size*0.52, size*0.24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle=ctx.fillStyle;
    ctx.lineWidth=1.4;
    ctx.beginPath();
    ctx.moveTo(size*0.76, size*0.08);
    ctx.lineTo(size*0.84, size*0.7);
    ctx.stroke();
    ctx.restore();
  }

  function dust(t){
    cx.clearRect(0,0,W,H);
    parts.forEach(function(p){
      p.y-=p.vy*16; if(p.y<-0.03){p.y=1.03;p.x=Math.random();}
      var x=(p.x+Math.sin(t/2800+p.p)*0.01)*W, y=p.y*H;
      cx.globalAlpha=p.a*(0.55+0.45*Math.sin(t/1100+p.p));
      cx.fillStyle='#f3d883';
      cx.beginPath();cx.arc(x,y,p.r,0,6.283);cx.fill();
    });
    if(visible) requestAnimationFrame(dust);
  }
  if(!reduce){
    requestAnimationFrame(dust);
    if('IntersectionObserver' in window){
      new IntersectionObserver(function(es){var v=es[0].isIntersecting;if(v&&!visible){visible=true;requestAnimationFrame(dust);}visible=v;}).observe(cover);
    }
  }

  /* ---------- countdown ---------- */
  if(EVENT_ISO){
    var target=new Date(EVENT_ISO).getTime();
    if(!isNaN(target)){
      $('count').classList.add('on');
      var tick=function(){
        var d=Math.max(0,target-Date.now());
        $('cd').textContent=Math.floor(d/864e5);
        $('ch').textContent=Math.floor(d%864e5/36e5);
        $('cm').textContent=Math.floor(d%36e5/6e4);
        $('cs').textContent=Math.floor(d%6e4/1e3);
      };
      tick(); setInterval(tick,1000);
    }
  }

  /* ---------- subtle ceremonial graduation burst ---------- */
  function confetti(isOpening){
    if(reduce) return;
    var c=$('confetti'), g=c.getContext('2d');
    c.width=innerWidth; c.height=innerHeight;
    var cols=['#f3d883','#c9962c','#ecd79a','#ffffff'];
    var ps=[];
    var count = isOpening ? 42 : 85;
    for(var i=0;i<count;i++){
      var fromLeft = isOpening && i % 2 === 0;
      ps.push({
        x: isOpening ? (fromLeft ? innerWidth*0.14 : innerWidth*0.86) + (Math.random()-.5)*90 : innerWidth/2+(Math.random()-.5)*140,
        y: isOpening ? innerHeight*0.72 : innerHeight*0.64,
        vx: isOpening ? (fromLeft ? (Math.random()*6.5+1.5) : -(Math.random()*6.5+1.5)) : (Math.random()-.5)*13,
        vy: -Math.random()*13-5,
        s: Math.random()*5.5+3.5,
        c: cols[i%cols.length],
        r: Math.random()*6.28,
        vr: (Math.random()-.5)*.22,
        cap: i % 8 === 0
      });
    }
    var t0=performance.now();
    var dur=isOpening ? 2400 : 2600;
    (function f(t){
      g.clearRect(0,0,c.width,c.height);
      var k=(t-t0)/dur;
      ps.forEach(function(p){
        p.vy+=0.26;p.x+=p.vx;p.y+=p.vy;p.vx*=0.99;p.r+=p.vr;
        g.save();
        g.globalAlpha=Math.max(0,0.85*(1-Math.pow(k,1.3)));
        g.fillStyle=p.c;
        if(p.cap){
          drawGradCap(g, p.x, p.y, p.s*1.35, p.r);
        } else {
          g.translate(p.x,p.y);g.rotate(p.r);g.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);
        }
        g.restore();
      });
      if(k<1) requestAnimationFrame(f); else g.clearRect(0,0,c.width,c.height);
    })(t0);
  }

  /* Brief ceremonial graduation toss once on open */
  if(!reduce){
    setTimeout(function(){ confetti(true); }, 350);
  }

  /* ---------- RSVP (Strict Token + MySQL API) ---------- */
  var form=$('rsvpForm'), statusEl=$('status'), done=$('done'), strictNotice=$('strictNotice');
  var guestToken=null, saving=false;

  function getJumlah(){
    return $('jml2') && $('jml2').checked ? 2 : 1;
  }

  function val(){
    var hadir = $('stHadir').checked;
    return {
      nama:$('nama').value.trim(),
      instansi:$('instansi').value.trim(),
      status:hadir?'hadir':'tidak',
      jumlah:hadir?getJumlah():0,
      alasan:$('alasan').value.trim(),
      ucapan:$('ucapan').value.trim()
    };
  }
  function setStatus(msg,cls){statusEl.textContent=msg;statusEl.className='status '+(cls||'');}

  function syncAttendanceFields(){
    var hadir = $('stHadir').checked;
    $('jumlahWrap').style.display = hadir ? 'block' : 'none';
    if(hadir){
      if(!$('alasan').value.trim()) $('alasan').value='-';
    } else {
      if($('alasan').value.trim()==='-') $('alasan').value='';
    }
    syncWa();
  }

  function syncWa(){
    var v=val();
    var t='Konfirmasi Kehadiran Pengukuhan Guru Besar UIB\n'
      +'Nama: '+(v.nama||'-')+'\n'
      +'Jabatan/Instansi: '+(v.instansi||'-')+'\n'
      +'Status: '+(v.status==='hadir'?'Hadir ('+v.jumlah+' orang)':'Berhalangan')
      +(v.status==='tidak'&&v.alasan?'\nAlasan: '+v.alasan:'')
      +(v.ucapan?'\nUcapan: '+v.ucapan:'');
    $('waLink').href='https://wa.me/6281200000000?text='+encodeURIComponent(t);
  }

  ['stHadir','stTidak'].forEach(function(i){$(i).addEventListener('change',syncAttendanceFields);});
  ['jml1','jml2'].forEach(function(i){$(i).addEventListener('change',syncWa);});
  ['nama','instansi','alasan','ucapan'].forEach(function(i){$(i).addEventListener('input',syncWa);});
  syncAttendanceFields();

  function showStrictBlock(title, text){
    form.style.display='none';
    done.style.display='none';
    if(title) $('strictTitle').textContent=title;
    if(text) $('strictText').textContent=text;
    strictNotice.hidden=false;
  }

  function showDone(v,celebrate){
    strictNotice.hidden=true;
    form.style.display='none';
    done.style.display='block';
    done.classList.remove('show'); void done.offsetWidth; done.classList.add('show');
    $('doneTitle').textContent=v.status==='hadir'?'Terima kasih, kehadiran Anda tercatat':'Terima kasih, konfirmasi Anda tercatat';
    $('doneText').textContent=v.status==='hadir'
      ? (v.nama+' · '+v.jumlah+' orang. Sampai jumpa di acara.')
      : (v.nama+'. Kami memahami dan menghargai kabar dari Anda.');
    if(celebrate && v.status==='hadir') confetti();
  }

  $('ubah').addEventListener('click',function(){
    done.style.display='none';form.style.display='grid';$('nama').focus();
  });

  form.addEventListener('submit',async function(e){
    e.preventDefault();
    if(!guestToken){
      showStrictBlock('Tautan Undangan Khusus Diperlukan','Konfirmasi RSVP hanya dapat dilakukan melalui tautan undangan khusus dari panitia.');
      return;
    }
    var v=val();
    if(!v.nama){setStatus('Isi nama lengkap dan gelar Anda terlebih dahulu.','err');$('nama').focus();return;}
    if(v.status==='tidak' && (!v.alasan || v.alasan==='-')){
      setStatus('Mohon tuliskan alasan singkat apabila berhalangan hadir.','err');
      $('alasan').focus();
      return;
    }
    if(saving)return;
    saving=true;$('kirim').disabled=true;setStatus('Menyimpan konfirmasi...');
    try{
      var res=await fetch('/api/guest/'+encodeURIComponent(guestToken)+'/rsvp',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(v)
      });
      var data=await res.json();
      if(!res.ok) throw new Error(data.error||'Gagal menyimpan konfirmasi.');
      setStatus('');
      showDone(data,true);
    }catch(err){
      setStatus(err.message||'Konfirmasi belum tersimpan. Coba kirim lagi, atau gunakan tautan WhatsApp.','err');
    }
    saving=false;$('kirim').disabled=false;
  });

  /* ---------- Load Guest by ?to=<token> ---------- */
  async function loadGuest(){
    var params=new URLSearchParams(window.location.search);
    var token=(params.get('to')||'').trim().toLowerCase();
    if(!token){
      showStrictBlock(
        'Tautan Undangan Khusus Diperlukan',
        'Untuk validasi kehadiran, konfirmasi RSVP hanya dapat dilakukan melalui tautan undangan khusus yang dibagikan oleh panitia.'
      );
      return;
    }
    try{
      var res=await fetch('/api/guest/'+encodeURIComponent(token));
      if(!res.ok){
        showStrictBlock(
          'Tautan Undangan Tidak Valid',
          'Kode undangan pada tautan ini tidak terdaftar. Mohon periksa kembali tautan yang dikirimkan oleh panitia.'
        );
        return;
      }
      var guest=await res.json();
      guestToken=guest.token;

      /* Personalisasi cover & salam */
      $('guestBannerName').textContent=guest.nama;
      $('guestBannerOrg').textContent=guest.instansi||'';
      $('guestBannerOrg').style.display=guest.instansi?'block':'none';
      $('guestBanner').hidden=false;

      var greetEl=$('greetTo');
      greetEl.textContent='';
      greetEl.appendChild(document.createTextNode('Kepada Yth. '));
      var strong=document.createElement('strong');
      strong.textContent=guest.nama;
      greetEl.appendChild(strong);
      if(guest.instansi){
        greetEl.appendChild(document.createTextNode(' ('+guest.instansi+')'));
      }
      greetEl.appendChild(document.createTextNode(','));

      /* Isi form RSVP sesuai data tamu */
      $('nama').value=guest.nama||'';
      $('instansi').value=guest.instansi||'';
      $('alasan').value=guest.alasan||(guest.status==='tidak'?'':'-');
      $('ucapan').value=guest.ucapan||'';
      if(guest.status==='tidak'){
        $('stTidak').checked=true;
      }else{
        $('stHadir').checked=true;
        if(Number(guest.jumlah)>=2){$('jml2').checked=true;}else{$('jml1').checked=true;}
      }
      syncAttendanceFields();

      if(guest.status==='hadir'||guest.status==='tidak'){
        showDone(guest,false);
      }
    }catch(err){
      showStrictBlock(
        'Server Undangan Belum Terhubung',
        'Pastikan server lokal (npm run dev) sedang berjalan untuk memuat data undangan dan konfirmasi RSVP.'
      );
    }
  }

  loadGuest();
})();
