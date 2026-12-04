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

async function refresh() {
  try {
    const json = await panggilApi();
    terapkan(json.tampilan);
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
