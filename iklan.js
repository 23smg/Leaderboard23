// Menu "Iklan layar": daftar gambar dan video yang diputar bergantian di layar monitor.
// Khusus admin IT. Gambar diunggah (dikecilkan dulu); video memakai file di folder iklan/ atau link https langsung.
let iklan = { aktif: false, jeda: 60, item: [] };
let iklanKotor = false;                 // ada perubahan yang belum disimpan
const gambarTertunda = {};              // id sementara -> { data (base64), pratinjau (data URL) }
const NAMA_JENIS = { gambar: 'Gambar', video: 'Video', youtube: 'YouTube' };

const PANDUAN = {
  gambar: '<b>Ukuran ideal 1920 × 1080 px</b> (landscape 16:9), JPG atau PNG. Gambar dikecilkan otomatis agar cepat tampil. Untuk gambar sendiri di GitHub, simpan di folder <b>docs/iklan/</b> lalu tulis <b>iklan/namafile.jpg</b>.',
  video: 'Video <b>mp4 (H.264), 1920 × 1080, disarankan di bawah 30 MB</b>. Unggah file ke folder <b>docs/iklan/</b> di GitHub lalu tulis <b>iklan/namafile.mp4</b>, atau tempel link https langsung ke file .mp4. Video diputar tanpa suara dan berpindah saat selesai. Video tidak bisa diunggah dari sini karena terlalu besar untuk Google Sheets.',
  youtube: 'Tempel link video YouTube. Diputar tanpa suara selama durasi yang Anda isi, jadi isi sesuai panjang videonya. Perlu internet di monitor.'
};

function idYoutube(teks) {
  const t = teks.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  const m = t.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{11})/);
  return m ? m[1] : '';
}
function sumberValid(jenis, teks) {
  const t = teks.trim();
  if (jenis === 'youtube') { const id = idYoutube(t); if (!id) throw new Error('Link YouTube tidak dikenali'); return id; }
  const ekstensi = jenis === 'video' ? 'mp4|webm' : 'jpe?g|png|webp|gif';
  if (/^https:\/\//i.test(t)) {
    if (jenis === 'video' && !/\.(mp4|webm)(\?|$)/i.test(t)) throw new Error('Link video harus langsung ke file .mp4 atau .webm');
    return t;
  }
  const nama = t.replace(/^iklan\//, '');
  if (!new RegExp('^[\\w.-]+\\.(' + ekstensi + ')$', 'i').test(nama)) throw new Error(jenis === 'video' ? 'Tulis nama file .mp4 di folder iklan, atau link https' : 'Tulis nama file gambar di folder iklan, atau link https');
  return 'iklan/' + nama;
}

function aturFormMedia() {
  const j = $('mJenis').value;
  $('mGambarBox').hidden = j !== 'gambar';
  $('mLinkLabel').textContent = j === 'gambar' ? 'Atau link / nama file gambar' : j === 'video' ? 'Nama file video atau link .mp4' : 'Link YouTube';
  $('mLink').placeholder = j === 'gambar' ? 'iklan/promo.jpg atau https://...' : j === 'video' ? 'iklan/promo.mp4 atau https://...' : 'https://youtu.be/...';
  $('mDurasiLabel').textContent = j === 'video' ? 'Lama tampil maksimal (detik)' : 'Lama tampil (detik)';
  if (j === 'video' && Number($('mDurasi').value) < 30) $('mDurasi').value = 60;
  $('mPanduan').innerHTML = PANDUAN[j];
}

function tandaiKotor(nilai = true) {
  iklanKotor = nilai;
  $('iklanSimpan').disabled = !nilai;
  $('iklanStatus').textContent = nilai ? 'Ada perubahan yang belum disimpan.' : '';
}

function urlMini(m) {
  if (m.sumber.startsWith('baru:')) return gambarTertunda[m.sumber.slice(5)].pratinjau;
  if (m.jenis === 'gambar' && !m.sumber.startsWith('upload:')) return m.sumber;
  if (m.jenis === 'youtube') return 'https://img.youtube.com/vi/' + m.sumber + '/mqdefault.jpg';
  return '';
}

function gambarIklan() {
  $('iklanAktif').checked = iklan.aktif;
  $('ketIklan').textContent = iklan.aktif ? 'Aktif' : 'Tidak aktif';
  $('iklanJeda').value = iklan.jeda;
  $('iklanKosong').hidden = iklan.item.length > 0;
  const n = iklan.item.length;
  $('iklanHitung').textContent = n ? `${n} dari 20 media` : '';
  const ul = $('iklanDaftar');
  ul.replaceChildren(...iklan.item.map((m, i) => {
    const li = document.createElement('li');
    li.className = m.aktif === false ? 'mati' : '';
    const mini = document.createElement('div');
    mini.className = 'mini';
    const u = urlMini(m);
    if (u) mini.style.backgroundImage = `url(${JSON.stringify(u)})`;
    else mini.textContent = m.jenis === 'video' ? 'VIDEO' : m.sumber.startsWith('upload:') ? 'GAMBAR' : '';
    const info = document.createElement('div');
    const nama = document.createElement('div');
    nama.className = 'nama';
    nama.textContent = m.nama || (m.jenis === 'youtube' ? 'Video YouTube' : m.sumber.replace(/^(upload:.*)$/, 'Gambar unggahan'));
    const meta = document.createElement('div');
    meta.className = 'meta';
    const jenis = document.createElement('span');
    jenis.textContent = NAMA_JENIS[m.jenis] + ' ·';
    const dur = document.createElement('input');
    dur.type = 'number'; dur.min = 3; dur.max = 600; dur.value = m.durasi; dur.setAttribute('aria-label', 'Lama tampil dalam detik');
    dur.addEventListener('change', () => { m.durasi = Math.min(600, Math.max(3, Math.round(Number(dur.value) || 10))); dur.value = m.durasi; tandaiKotor(); });
    const det = document.createElement('span');
    det.textContent = m.jenis === 'video' ? 'detik maks.' : 'detik';
    meta.append(jenis, dur, det);
    if (m.sumber.startsWith('baru:')) { const t = document.createElement('span'); t.className = 'tunda'; t.textContent = 'belum diunggah'; meta.append(t); }
    info.append(nama, meta);
    const ctrl = document.createElement('div');
    ctrl.className = 'ctrl';
    const tombol = (teks, fn, mati, cls = 'tombol garis', label) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = cls; b.textContent = teks; b.disabled = !!mati;
      if (label) b.setAttribute('aria-label', label);
      b.addEventListener('click', fn);
      return b;
    };
    const pindah = (arah) => { const t = iklan.item.splice(i, 1)[0]; iklan.item.splice(i + arah, 0, t); tandaiKotor(); gambarIklan(); };
    ctrl.append(
      tombol('↑', () => pindah(-1), i === 0, 'tombol garis', 'Naikkan'),
      tombol('↓', () => pindah(1), i === n - 1, 'tombol garis', 'Turunkan'),
      tombol(m.aktif === false ? 'Aktifkan' : 'Jeda', () => { m.aktif = m.aktif === false; tandaiKotor(); gambarIklan(); }),
      tombol('Hapus', () => { iklan.item.splice(i, 1); tandaiKotor(); gambarIklan(); }, false, 'tombol bahaya')
    );
    li.append(mini, info, ctrl);
    return li;
  }));
}

async function muatIklan() {
  const json = await panggilApi();
  if (!json.iklan) { $('iklanStatus').textContent = 'Code.gs belum versi terbaru. Tempel versi terbaru lalu deploy versi baru.'; return; }
  iklan = JSON.parse(JSON.stringify(json.iklan));
  tandaiKotor(false);
  gambarIklan();
}

$('mJenis').addEventListener('change', aturFormMedia);
$('iklanAktif').addEventListener('change', () => { iklan.aktif = $('iklanAktif').checked; $('ketIklan').textContent = iklan.aktif ? 'Aktif' : 'Tidak aktif'; tandaiKotor(); });
$('iklanJeda').addEventListener('change', () => { iklan.jeda = Math.min(3600, Math.max(10, Math.round(Number($('iklanJeda').value) || 60))); $('iklanJeda').value = iklan.jeda; tandaiKotor(); });

$('mTambah').addEventListener('click', async () => {
  try {
    if (iklan.item.length >= 20) throw new Error('Maksimal 20 media. Hapus salah satu dulu.');
    const jenis = $('mJenis').value;
    const durasi = Math.round(Number($('mDurasi').value));
    if (!(durasi >= 3 && durasi <= 600)) throw new Error('Lama tampil harus 3 sampai 600 detik');
    const m = { id: Math.random().toString(36).slice(2, 10), jenis, nama: $('mNama').value.trim(), durasi, aktif: true };
    const berkas = jenis === 'gambar' ? $('mBerkas').files[0] : null;
    if (berkas) {
      $('mTambah').disabled = true;
      const data = await siapkanFoto(berkas); // dikecilkan: JPEG, sisi terpanjang maks 1920 px
      const lokal = m.id;
      gambarTertunda[lokal] = { data: data.split(',')[1], pratinjau: data };
      m.sumber = 'baru:' + lokal;
      if (!m.nama) m.nama = berkas.name.replace(/\.[^.]+$/, '').slice(0, 60);
    } else {
      if (!$('mLink').value.trim()) throw new Error(jenis === 'gambar' ? 'Pilih gambar atau isi link gambar' : 'Isi link atau nama file');
      m.sumber = sumberValid(jenis, $('mLink').value);
    }
    iklan.item.push(m);
    $('mBerkas').value = ''; $('mLink').value = ''; $('mNama').value = '';
    tandaiKotor(); gambarIklan();
  } catch (err) {
    popup({ tipe: 'galat', judul: 'Media belum bisa ditambahkan', isi: err.message });
  } finally {
    $('mTambah').disabled = false;
  }
});

$('iklanSimpan').addEventListener('click', async () => {
  const tombol = $('iklanSimpan');
  tombol.disabled = true;
  const teksAwal = tombol.textContent;
  try {
    for (const m of iklan.item) {
      if (!m.sumber.startsWith('baru:')) continue;
      tombol.textContent = 'Mengunggah gambar...';
      const lokal = m.sumber.slice(5);
      m.sumber = (await api({ action: 'uploadIklan', data: gambarTertunda[lokal].data })).sumber;
      delete gambarTertunda[lokal];
    }
    tombol.textContent = 'Menyimpan...';
    const h = await api({ action: 'setIklan', iklan: { aktif: iklan.aktif, jeda: iklan.jeda, item: iklan.item } });
    iklan = h;
    tandaiKotor(false);
    gambarIklan();
    popup({ tipe: 'sukses', judul: 'Iklan disimpan', isi: 'Layar monitor akan memakai daftar ini dalam beberapa detik.', otomatis: 3000 });
  } catch (err) {
    tombol.disabled = false;
    popup({ tipe: 'galat', judul: 'Iklan gagal disimpan', isi: err.message });
  } finally {
    tombol.textContent = teksAwal;
  }
});

window.addEventListener('beforeunload', (e) => { if (iklanKotor) { e.preventDefault(); e.returnValue = ''; } });
aturFormMedia();
$('panelIklan').addEventListener('submit', (e) => e.preventDefault()); // Enter di kolom isian tidak menyimpan apa pun
