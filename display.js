const JEDA = 5000; // cek data baru tiap 5 detik
const $ = (id) => document.getElementById(id);
const teks = typeof EVENT === 'object' ? EVENT : {};
const tampilNominal = teks.tampilkanNominal !== false;
const gerak = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAHKOTA = '<svg class="mahkota" viewBox="0 0 100 66" aria-hidden="true"><path d="M8 54 2 12l26 20L50 2l22 30 26-20-6 42zM8 58h84v8H8z"/></svg>';
let sebelumnya = null; // data terakhir yang tampil
let teratas = 1;

$('mall').textContent = teks.mall || '';
$('judul').textContent = teks.judul || 'Top 10 Member Belanja';
if (!tampilNominal) $('kepalaTotal').textContent = '';
$('ajakan').textContent = teks.ajakan || '';
$('ucapan').textContent = teks.ucapanNatal || 'Selamat Natal & Tahun Baru';
if (!tampilNominal) $('stage').classList.add('tanpa-nominal');

function skala() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  $('stage').style.transform = `translate(-50%, -50%) scale(${s})`;
}
addEventListener('resize', skala);
skala();

function jam() {
  const now = new Date();
  $('jam').textContent = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  $('tanggal').textContent = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
jam();
setInterval(jam, 1000);

function el(tag, cls, isi) {
  const node = document.createElement(tag);
  node.className = cls;
  if (isi !== undefined) node.textContent = isi;
  return node;
}
const inisial = (nama) => nama.split(' ').filter(Boolean).slice(0, 2).map((k) => k[0]).join('').toUpperCase();
const kunci = (m) => m.noMember + '|' + m.nama;

function kartu(m, rank) {
  const juara = rank <= 3;
  const box = el('div', (juara ? 'juara p' + rank : 'baris') + (m ? '' : ' kosong'));
  const nama = m ? m.nama : (juara ? 'Posisi tersedia' : 'Belum terisi');
  const total = el('p', 'total', m && tampilNominal ? 'Rp ' + m.total.toLocaleString('id-ID') : '');
  if (m) box.dataset.key = kunci(m);
  if (juara) {
    if (rank === 1) box.insertAdjacentHTML('beforeend', MAHKOTA);
    const wadah = el('div', 'nama');
    wadah.appendChild(el('span', '', nama));
    const alas = el('div', 'alas');
    alas.append(el('p', 'angka', rank), total);
    box.append(el('div', 'medali', m ? inisial(m.nama) : '?'), wadah, el('p', 'no', m ? m.noMember : ' '), alas);
  } else {
    const identitas = el('div', '');
    identitas.style.minWidth = 0;
    identitas.append(el('p', 'nama', nama), el('p', 'no', m ? m.noMember : ''));
    box.append(el('p', 'angka', rank), identitas, total);
    if (m && tampilNominal) {
      const bar = el('i', 'bar');
      bar.style.width = Math.max(4, (m.total / teratas) * 100) + '%';
      box.appendChild(bar);
    }
  }
  return box;
}

// Kecilkan angka yang terlalu lebar untuk podium
function paskan() {
  document.querySelectorAll('.alas .total').forEach((t) => {
    t.style.fontSize = '';
    const maks = (t.parentElement.clientWidth || t.closest('.juara').clientWidth) - 32;
    if (maks > 0 && t.offsetWidth > maks) t.style.fontSize = parseFloat(getComputedStyle(t).fontSize) * maks / t.offsetWidth + 'px';
  });
}

function konfeti() {
  const warna = ['#ffd36b', '#fff8ec', '#ff6fb5', '#6fe3ff'];
  for (let i = 0; i < 90; i++) {
    const k = el('i', 'konfeti');
    k.style.left = Math.random() * 1100 + 'px';
    k.style.background = warna[i % warna.length];
    $('stage').appendChild(k);
    k.animate([{ transform: 'translateY(0) rotate(0)' }, { transform: `translate(${Math.random() * 200 - 100}px, 1150px) rotate(${Math.random() * 900}deg)` }],
      { duration: 2500 + Math.random() * 2000, delay: Math.random() * 700, fill: 'backwards' }).onfinish = () => k.remove();
  }
}

// Dekorasi Natal: dibuat sekali, hanya terlihat saat tema Natal dipilih
for (let i = 0; i < 24; i++) {
  const lampu = el('i', 'lampu');
  const x = (i + 0.5) / 24;
  lampu.style.left = x * 1920 - 9 + 'px';
  lampu.style.top = 8 + Math.abs(Math.sin(x * Math.PI * 6)) * 20 + 'px'; // mengikuti lengkung kabel
  lampu.style.setProperty('--w', ['#ff4d5e', '#ffd36b', '#57e08a', '#6fc8ff'][i % 4]);
  lampu.style.animationDelay = (i % 4) * -0.6 + 's';
  $('lampuHias').appendChild(lampu);
}
for (let i = 0; i < 70; i++) {
  const salju = el('i', 'salju');
  const ukuran = 4 + Math.random() * 8;
  const durasi = 10 + Math.random() * 14;
  salju.style.cssText = `left:${Math.random() * 1920}px;width:${ukuran}px;height:${ukuran}px;opacity:${0.3 + Math.random() * 0.5};animation-duration:${durasi}s;animation-delay:${-Math.random() * durasi}s`;
  $('hujanSalju').appendChild(salju);
}

let tampilanAktif = '';
function terapkan(t) {
  t = t || { gaya: 'live', tema: 'natal', gambar: '', gelap: 45 };
  const tanda = JSON.stringify(t);
  if (tanda === tampilanAktif) return;
  tampilanAktif = tanda;
  const stage = $('stage');
  stage.dataset.gaya = t.gaya;
  // Di atas foto selalu pakai teks terang
  stage.dataset.tema = t.gambar && t.tema === 'putih' ? 'aurora' : t.tema;
  stage.classList.toggle('berfoto', Boolean(t.gambar));
  stage.style.setProperty('--gelap', t.gelap / 100);
  pasangFoto(t.gambar, tanda);
  paskan();
}

async function pasangFoto(gambar, tanda) {
  const set = (url) => { $('foto').style.backgroundImage = url ? `url(${JSON.stringify(url)})` : ''; };
  if (!gambar.startsWith('upload:')) { set(gambar); return; }
  try {
    const res = await fetch(API_URL + '?gambar=' + encodeURIComponent(gambar.slice(7)));
    const json = await res.json();
    if (!json.ok) throw new Error(json.error);
    if (tanda === tampilanAktif) set('data:image/jpeg;base64,' + json.data);
  } catch (err) {
    console.error(err);
    if (tanda === tampilanAktif) tampilanAktif = ''; // dicoba lagi pada pengecekan berikutnya
  }
}

// Tulisan LIVE hanya menyala saat data benar-benar tersambung
function statusLive(tersambung) {
  $('tandaLive').classList.toggle('putus', !tersambung);
  $('tandaLive').lastChild.textContent = tersambung ? 'LIVE' : 'OFFLINE';
}

function render(data) {
  const tanda = JSON.stringify(data);
  if (sebelumnya && JSON.stringify(sebelumnya) === tanda) return; // tidak berubah, jangan gambar ulang
  const posisiLama = {};
  document.querySelectorAll('[data-key]').forEach((n) => { posisiLama[n.dataset.key] = n.getBoundingClientRect(); });
  teratas = data[0] ? data[0].total : 1;
  const cards = Array.from({ length: 10 }, (_, i) => kartu(data[i], i + 1));
  $('podium').replaceChildren(...cards.slice(0, 3));
  $('daftar').replaceChildren(...cards.slice(3));
  paskan();

  if (sebelumnya && gerak && !document.hidden) {
    const urutanLama = sebelumnya.map(kunci);
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    data.forEach((m, i) => {
      const node = cards[i];
      const lama = posisiLama[kunci(m)];
      const dulu = urutanLama.indexOf(kunci(m));
      if (lama) {
        const baru = node.getBoundingClientRect();
        node.animate([{ transform: `translate(${(lama.left - baru.left) / s}px, ${(lama.top - baru.top) / s}px)` }, { transform: 'none' }],
          { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
      if (dulu === -1 || dulu > i) node.classList.add('naik');
    });
    if (!['minimal', 'live'].includes($('stage').dataset.gaya) && data[0] && urutanLama[0] !== kunci(data[0])) konfeti();
  }
  sebelumnya = data;
}

async function refresh() {
  const batas = new AbortController();
  const timer = setTimeout(() => batas.abort(), 15000);
  try {
    const res = await fetch(API_URL, { cache: 'no-store', signal: batas.signal });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error);
    terapkan(json.tampilan);
    render(json.data);
    statusLive(true);
    $('status').textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID');
  } catch (err) {
    console.error(err);
    statusLive(false);
    $('status').textContent = 'Menyambungkan ulang...'; // data terakhir tetap tampil
  } finally {
    clearTimeout(timer);
    setTimeout(refresh, JEDA);
  }
}
if (document.fonts) document.fonts.ready.then(paskan);
terapkan();
refresh();
document.body.ondblclick = () => document.documentElement.requestFullscreen();
