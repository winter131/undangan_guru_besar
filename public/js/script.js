(function(){
  var $ = function(id){return document.getElementById(id);};
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Isi tanggal acara (format 2026-12-15T08:00:00+07:00) untuk menampilkan hitung mundur */
  var EVENT_ISO = "";

  /* ---------- scroll: progress bar, nav, rundown fill ---------- */
  var bar=$('bar'), nav=$('nav'), cover=$('top'), list=$('rundown'), fill=$('fill');
  var items=[].slice.call(list.querySelectorAll('li'));
  function onScroll(){
    var h=document.documentElement.scrollHeight-innerHeight;
    bar.style.transform='scaleX('+(h>0?Math.min(1,scrollY/h):0)+')';
    nav.classList.toggle('show', scrollY>cover.offsetHeight*0.6);
    var r=list.getBoundingClientRect(), mid=innerHeight*0.6;
    var f=Math.max(0,Math.min(r.height-12, mid-r.top));
    fill.style.height=f+'px';
    items.forEach(function(li){
      var t=li.getBoundingClientRect().top+21;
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
    },{threshold:0.15});
    [].slice.call(document.querySelectorAll('.rv')).forEach(function(el,i){
      el.style.animationDelay=((i%3)*0.08)+'s';
      io.observe(el);
    });
  }

  /* ---------- gold dust on cover ---------- */
  var cv=$('dust'), cx=cv.getContext('2d'), parts=[], W=0, H=0, visible=true;
  function sizeCv(){W=cv.width=cover.offsetWidth;H=cv.height=cover.offsetHeight;}
  sizeCv(); addEventListener('resize',sizeCv);
  for(var i=0;i<46;i++){parts.push({x:Math.random(),y:Math.random(),r:Math.random()*1.8+0.5,v:Math.random()*0.00035+0.00012,a:Math.random()*0.5+0.25,p:Math.random()*6.28});}
  function dust(t){
    cx.clearRect(0,0,W,H);
    parts.forEach(function(p){
      p.y-=p.v*16; if(p.y<-0.02){p.y=1.02;p.x=Math.random();}
      var x=(p.x+Math.sin(t/2200+p.p)*0.012)*W, y=p.y*H;
      cx.globalAlpha=p.a*(0.6+0.4*Math.sin(t/700+p.p));
      cx.fillStyle='#ead9ae';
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

  /* ---------- confetti ---------- */
  function confetti(){
    if(reduce) return;
    var c=$('confetti'), g=c.getContext('2d');
    c.width=innerWidth; c.height=innerHeight;
    var cols=['#e9c46a','#b38a3c','#ead9ae','#ffffff','#9fe0bb'];
    var ps=[];
    for(var i=0;i<110;i++){ps.push({x:innerWidth/2+(Math.random()-.5)*120,y:innerHeight*0.62,vx:(Math.random()-.5)*14,vy:-Math.random()*15-4,s:Math.random()*7+4,c:cols[i%cols.length],r:Math.random()*6.28,vr:(Math.random()-.5)*.4});}
    var t0=performance.now();
    (function f(t){
      g.clearRect(0,0,c.width,c.height);
      var k=(t-t0)/2800;
      ps.forEach(function(p){
        p.vy+=0.35;p.x+=p.vx;p.y+=p.vy;p.vx*=0.99;p.r+=p.vr;
        g.save();g.globalAlpha=Math.max(0,1-k);g.translate(p.x,p.y);g.rotate(p.r);g.fillStyle=p.c;g.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);g.restore();
      });
      if(k<1) requestAnimationFrame(f); else g.clearRect(0,0,c.width,c.height);
    })(t0);
  }

  /* ---------- RSVP (Strict Token + MySQL API) ---------- */
  var form=$('rsvpForm'), statusEl=$('status'), done=$('done'), strictNotice=$('strictNotice');
  var guestToken=null, saving=false;

  function val(){
    return {
      nama:$('nama').value.trim(),
      instansi:$('instansi').value.trim(),
      status:$('stHadir').checked?'hadir':'tidak',
      jumlah:$('stHadir').checked?parseInt($('jumlah').value,10):0,
      ucapan:$('ucapan').value.trim()
    };
  }
  function setStatus(msg,cls){statusEl.textContent=msg;statusEl.className='status '+(cls||'');}
  function syncJumlah(){ $('jumlahWrap').style.display=$('stHadir').checked?'block':'none'; syncWa(); }
  function syncWa(){
    var v=val();
    var t='Konfirmasi kehadiran Pengukuhan Guru Besar\nNama: '+(v.nama||'-')+'\nInstansi: '+(v.instansi||'-')+'\nStatus: '+(v.status==='hadir'?'Hadir ('+v.jumlah+' orang)':'Berhalangan')+(v.ucapan?'\nUcapan: '+v.ucapan:'');
    $('waLink').href='https://wa.me/6281200000000?text='+encodeURIComponent(t);
  }
  ['stHadir','stTidak'].forEach(function(i){$(i).addEventListener('change',syncJumlah);});
  ['nama','instansi','jumlah','ucapan'].forEach(function(i){$(i).addEventListener('input',syncWa);});
  syncJumlah();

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
    if(!v.nama){setStatus('Isi nama lengkap Anda terlebih dahulu.','err');$('nama').focus();return;}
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
      $('ucapan').value=guest.ucapan||'';
      if(guest.status==='tidak'){
        $('stTidak').checked=true;
      }else{
        $('stHadir').checked=true;
        $('jumlah').value=String(guest.jumlah||1);
      }
      syncJumlah();

      if(guest.status==='hadir'||guest.status==='tidak'){
        showDone(guest,false);
      }
    }catch(err){
      showStrictBlock(
        'Server Undangan Belum Terhubung',
        'Pastikan server lokal (node server.js) sedang berjalan untuk memuat data undangan dan konfirmasi RSVP.'
      );
    }
  }

  loadGuest();
})();
