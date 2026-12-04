const JEDA = 5000; // cek data baru tiap 5 detik
const $ = (id) => document.getElementById(id);
const teks = typeof EVENT === 'object' ? EVENT : {};
const tampilNominal = teks.tampilkanNominal !== false;
const gerak = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const TEMA = ['hangat', 'safir', 'zamrud', 'ungu'];
let sebelumnya = null; // data terakhir yang tampil
let tampilanAktif = '';
let samarkan = false; // 3 angka terakhir nominal disamarkan

// Judul dari dashboard admin; config.js hanya dipakai jika Code.gs lama belum mengirimnya
function setJudul(judul, sub) {
  $('judul').textContent = judul;
  $('mall').textContent = sub;
  document.title = judul;
  paskanJudul();
}
// Judul panjang dikecilkan agar selalu muat satu baris
function paskanJudul() {
  const h = $('judul');
  h.style.fontSize = '';
  const maks = h.clientWidth;
  if (maks > 0 && h.scrollWidth > maks) h.style.fontSize = Math.max(14, 56 * maks / h.scrollWidth - 1) + 'px';
}
setJudul(teks.judul || 'TOP SPENDER', teks.mall !== undefined ? teks.mall : 'Magical Midnight Shopping');
if (!tampilNominal) $('stage').classList.add('tanpa-nominal');

const skala = () => Math.min(innerWidth / 1920, innerHeight / 1080);
function paskanLayar() { $('stage').style.transform = `translate(-50%, -50%) scale(${skala()})`; }
addEventListener('resize', paskanLayar);
paskanLayar();

function el(tag, cls, isi) {
  const node = document.createElement(tag);
  node.className = cls;
  if (isi !== undefined) node.textContent = isi;
  return node;
}
const kunci = (m) => m.noMember + '|' + m.nama;

function nominal(total) {
  if (!samarkan) return 'Rp ' + total.toLocaleString('id-ID');
  const ribuan = Math.floor(total / 1000);
  return ribuan ? 'Rp ' + ribuan.toLocaleString('id-ID') + '.\u2022\u2022\u2022' : 'Rp \u2022\u2022\u2022';
}

function baris(m, rank) {
  const box = el('div', 'baris' + (m ? '' : ' kosong'));
  if (m) box.dataset.key = kunci(m);
  box.append(el('span', 'angka', rank), el('span', 'nama', m ? m.nama : '-'), el('span', 'no', m ? m.noMember : ''),
    el('span', 'total', m ? nominal(m.total) : ''));
  return box;
}

// QR menuju halaman cek peringkat (cek.html di folder yang sama)
function gambarQr() {
  if (teks.tampilkanQr === false || typeof buatQR !== 'function') return;
  try {
    const alamat = teks.urlCek || new URL('cek.html', location.href).href;
    const m = buatQR(alamat);
    const kanvas = $('qr');
    const sel = Number(teks.ukuranQr) > 0 ? Number(teks.ukuranQr) : 5; // piksel per kotak
    kanvas.width = kanvas.height = (m.length + 8) * sel; // 4 kotak putih di tiap sisi
    const mulai = 4 * sel;
    const ctx = kanvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, kanvas.width, kanvas.height);
    ctx.fillStyle = '#000';
    m.forEach((baris, r) => baris.forEach((gelap, c) => { if (gelap) ctx.fillRect(mulai + c * sel, mulai + r * sel, sel, sel); }));
    $('panelQr').hidden = false;
  } catch (err) { console.error(err); }
}
gambarQr();

function terapkan(t) {
  t = t || {};
  const tema = TEMA.includes(t.tema) ? t.tema : 'hangat'; // tema lama otomatis memakai warna bawaan
  const gambar = String(t.gambar || '');
  const gelap = Number(t.gelap) >= 0 ? Number(t.gelap) : 45;
  const judul = typeof t.judul === 'string' && t.judul ? t.judul : (teks.judul || 'TOP SPENDER');
  const sub = typeof t.subjudul === 'string' ? t.subjudul : (teks.mall !== undefined ? teks.mall : 'Magical Midnight Shopping');
  const tanda = JSON.stringify([tema, gambar, gelap, t.samarkan === true, judul, sub]);
  if (tanda === tampilanAktif) return;
  tampilanAktif = tanda;
  setJudul(judul, sub);
  if (samarkan !== (t.samarkan === true)) { samarkan = t.samarkan === true; sebelumnya = null; } // gambar ulang tanpa animasi
  document.body.dataset.tema = tema;
  document.body.classList.toggle('berfoto', Boolean(gambar));
  document.body.style.setProperty('--gelap', gelap / 100);
  document.body.classList.remove('memuat');
  try { localStorage.setItem('tampilanTerakhir', JSON.stringify({ tema, gambar, gelap, judul, sub })); } catch (e) { /* penyimpanan penuh atau diblokir */ }
  pasangFoto(gambar, tanda);
}

async function pasangFoto(gambar, tanda) {
  const set = (url) => { $('foto').style.backgroundImage = url ? `url(${JSON.stringify(url)})` : ''; };
  if (!gambar.startsWith('upload:')) { set(gambar); return; }
  // Id foto unggahan tidak pernah berubah isinya, jadi salinan di perangkat ini aman dipakai langsung
  try {
    const f = JSON.parse(localStorage.getItem('fotoTerakhir') || 'null');
    if (f && f.id === gambar) { set(f.url); return; }
  } catch (e) { /* abaikan */ }
  try {
    const json = await panggilApi(null, '?gambar=' + encodeURIComponent(gambar.slice(7)));
    const url = 'data:image/jpeg;base64,' + json.data;
    if (tanda === tampilanAktif) set(url);
    try { localStorage.setItem('fotoTerakhir', JSON.stringify({ id: gambar, url })); } catch (e) { /* abaikan */ }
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
  if (sebelumnya && JSON.stringify(sebelumnya) === JSON.stringify(data)) return; // tidak berubah
  const lama = {};
  document.querySelectorAll('[data-key]').forEach((n) => { lama[n.dataset.key] = n.getBoundingClientRect(); });
  const rows = Array.from({ length: 10 }, (_, i) => baris(data[i], i + 1));
  $('daftar').replaceChildren(...rows);
  if (sebelumnya && gerak && !document.hidden) {
    const urutanLama = sebelumnya.map(kunci);
    data.forEach((m, i) => {
      const dulu = urutanLama.indexOf(kunci(m));
      if (lama[kunci(m)]) {
        const baru = rows[i].getBoundingClientRect();
        rows[i].animate([{ transform: `translateY(${(lama[kunci(m)].top - baru.top) / skala()}px)` }, { transform: 'none' }],
          { duration: 800, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
      if (dulu === -1 || dulu > i) rows[i].classList.add('naik');
    });
  }
  sebelumnya = data;
}

// ---------- Iklan (gambar dan video bergantian dengan papan peringkat) ----------
let iklanCfg = { aktif: false, jeda: 60, item: [] };
let sedangIklan = false;
let mulaiPapan = location.search.includes('iklan=sekarang') ? 0 : Date.now(); // ?iklan=sekarang: pratinjau langsung
const urlIklan = new Map(); // sumber -> Promise url (gambar unggahan hanya diunduh sekali)

function ambilUrl(m) {
  if (!m.sumber.startsWith('upload:')) return Promise.resolve(m.sumber);
  if (!urlIklan.has(m.sumber)) {
    urlIklan.set(m.sumber, panggilApi(null, '?iklan=' + encodeURIComponent(m.sumber.slice(7)))
      .then((j) => 'data:image/jpeg;base64,' + j.data)
      .catch((err) => { urlIklan.delete(m.sumber); throw err; }));
  }
  return urlIklan.get(m.sumber);
}
function terapkanIklan(c) {
  if (!c || !Array.isArray(c.item)) return;
  iklanCfg = c;
  if (c.aktif) c.item.forEach((m) => { if (m.aktif !== false && m.jenis === 'gambar') ambilUrl(m).catch(() => {}); }); // siapkan lebih awal
}
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

// Menampilkan satu media; selesai saat durasinya habis atau video selesai
async function tampilkanMedia(m, layer) {
  let node;
  let selesai = tunggu(m.durasi * 1000);
  if (m.jenis === 'gambar') {
    const url = await ambilUrl(m);
    node = new Image();
    await new Promise((ok, gagal) => { node.onload = ok; node.onerror = () => gagal(new Error('Gambar gagal dimuat')); node.src = url; });
    selesai = tunggu(m.durasi * 1000);
  } else if (m.jenis === 'video') {
    node = document.createElement('video');
    node.muted = true; node.autoplay = true; node.playsInline = true; node.preload = 'auto';
    selesai = new Promise((ok) => { node.onended = ok; node.onerror = ok; setTimeout(ok, 300000); });
    node.src = m.sumber;
    try { await node.play(); } catch (e) { return; }
  } else {
    node = document.createElement('iframe');
    node.allow = 'autoplay; encrypted-media';
    node.src = 'https://www.youtube-nocookie.com/embed/' + m.sumber + '?autoplay=1&mute=1&controls=0&rel=0&playsinline=1&modestbranding=1';
  }
  const lama = Array.from(layer.children);
  layer.append(node);
  node.getBoundingClientRect();
  node.classList.add('tampil');
  lama.forEach((n) => { n.classList.remove('tampil'); setTimeout(() => n.remove(), 800); });
  await selesai;
}

async function putarIklan() {
  sedangIklan = true;
  const layer = $('iklan');
  const daftar = iklanCfg.item.filter((m) => m.aktif !== false);
  try {
    layer.classList.add('tampil');
    for (const m of daftar) {
      if (!iklanCfg.aktif && !location.search.includes('iklan=sekarang')) break; // dimatikan dari admin
      try { await tampilkanMedia(m, layer); } catch (err) { console.error(err); }
    }
  } finally {
    layer.classList.remove('tampil');
    await tunggu(800);
    layer.replaceChildren();
    mulaiPapan = Date.now();
    sedangIklan = false;
  }
}
setInterval(() => {
  if (sedangIklan || !iklanCfg.item.some((m) => m.aktif !== false)) return;
  const pratinjau = location.search.includes('iklan=sekarang');
  if (!iklanCfg.aktif && !pratinjau) return;
  if (Date.now() - mulaiPapan >= iklanCfg.jeda * 1000) putarIklan();
}, 1000);

async function refresh() {
  try {
    const json = await panggilApi();
    terapkan(json.tampilan);
    terapkanIklan(json.iklan);
    render(json.data);
    statusLive(true);
    $('status').textContent = '';
  } catch (err) {
    console.error(err);
    statusLive(false);
    $('status').textContent = masalahConfig(); // hanya muncul jika config.js bermasalah; data terakhir tetap tampil
  } finally {
    setTimeout(refresh, JEDA);
  }
}
if (document.fonts) document.fonts.ready.then(paskanJudul);
render([]);
// Judul tersimpan terakhir langsung dipakai; latar sudah dipasang oleh skrip di display.html
try {
  const c = JSON.parse(localStorage.getItem('tampilanTerakhir') || 'null');
  if (c && c.judul) setJudul(c.judul, typeof c.sub === 'string' ? c.sub : '');
  else setJudul(teks.judul || 'TOP SPENDER', teks.mall !== undefined ? teks.mall : '');
} catch (e) { setJudul(teks.judul || 'TOP SPENDER', teks.mall !== undefined ? teks.mall : ''); }
refresh();
document.body.ondblclick = () => document.documentElement.requestFullscreen();
