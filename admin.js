const $ = (id) => document.getElementById(id);
const rupiah = (n) => 'Rp ' + n.toLocaleString('id-ID');
let pendingId = null; // dipakai ulang jika pengiriman gagal, agar tidak dobel
let pin = ''; // PIN dari layar masuk, hanya disimpan selama tab ini terbuka

async function api(body) {
  if (!pin) throw new Error('Masuk dulu dengan PIN admin');
  return (await panggilApi({ ...body, pin })).data;
}

function pesan(text, gagal) {
  $('msg').textContent = text;
  $('msg').style.color = gagal ? '#b42338' : '#067647';
}

$('nominal').addEventListener('input', (e) => {
  const digit = e.target.value.replace(/\D/g, '');
  e.target.value = digit ? Number(digit).toLocaleString('id-ID') : '';
});
// Jika isian diubah, anggap sebagai transaksi baru
['nama', 'nominal', 'noMember'].forEach((f) => $(f).addEventListener('input', () => { pendingId = null; }));

// Cek No Member: isi nama otomatis dan tunjukkan total yang akan bertambah
let infoMember = null;
let tokenCek = 0;
let timerCek;
function tampilInfoMember() {
  const el = $('infoMember');
  const nom = Number($('nominal').value.replace(/\D/g, '')) || 0;
  el.classList.toggle('baru', Boolean(infoMember && !infoMember.found));
  if (!infoMember) { el.textContent = ''; return; }
  if (infoMember.found) {
    el.textContent = `Member terdaftar atas nama ${infoMember.nama}. Total saat ini ${rupiah(infoMember.total)}` +
      (nom ? `, menjadi ${rupiah(infoMember.total + nom)} setelah transaksi ini.` : '. Nominal baru akan ditambahkan ke total ini.');
  } else {
    el.textContent = 'Member baru, belum ada belanja tercatat.';
  }
}
function resetMember() {
  infoMember = null;
  $('nama').readOnly = false;
  tampilInfoMember();
}
$('noMember').addEventListener('input', () => {
  clearTimeout(timerCek);
  resetMember();
  const no = $('noMember').value.trim();
  if (!no || !pin) return;
  const token = ++tokenCek;
  timerCek = setTimeout(async () => {
    try {
      const hasil = await api({ action: 'member', noMember: no });
      if (token !== tokenCek || $('noMember').value.trim() !== no) return; // jawaban usang
      infoMember = hasil;
      if (hasil.found) { $('nama').value = hasil.nama; $('nama').readOnly = true; }
      tampilInfoMember();
    } catch (err) { /* pemeriksaan gagal: simpan tetap bisa, server yang menolak jika nama tidak cocok */ }
  }, 450);
});
$('nominal').addEventListener('input', tampilInfoMember);

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = {
    nama: $('nama').value,
    noMember: $('noMember').value,
    nominal: Number($('nominal').value.replace(/\D/g, ''))
  };
  const akhir = infoMember && infoMember.found ? `\nTotal menjadi ${rupiah(infoMember.total + data.nominal)}` : '';
  if (!confirm(`Simpan?\n${data.nama} (${data.noMember})\n${rupiah(data.nominal)}${akhir}`)) return;
  pendingId = pendingId || crypto.randomUUID();
  $('simpan').disabled = true;
  pesan('Menyimpan...');
  try {
    const hasil = await api({ action: 'add', id: pendingId, ...data });
    pesan(hasil.duplicate ? 'Transaksi ini sudah tersimpan sebelumnya' : `Tersimpan. Total ${hasil.nama}: ${rupiah(hasil.total)}`);
    pendingId = null;
    ['nama', 'nominal', 'noMember'].forEach((f) => { $(f).value = ''; });
    resetMember();
    $('noMember').focus();
    muat().catch(() => {});
  } catch (err) {
    pesan('Gagal: ' + err.message, true);
  } finally {
    $('simpan').disabled = false;
  }
});

async function muat() {
  const list = await api({ action: 'recent' });
  $('kosong').textContent = 'Belum ada transaksi.';
  $('kosong').hidden = list.length > 0;
  $('recent').replaceChildren(...list.map((t) => {
    const tr = document.createElement('tr');
    if (t.status === 'BATAL') tr.className = 'batal';
    [t.noMember, t.nama, rupiah(t.nominal)].forEach((v) => { tr.insertCell().textContent = v; });
    const aksi = tr.insertCell();
    if (t.status === 'AKTIF') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kecil';
      btn.textContent = 'Batalkan';
      btn.onclick = async () => {
        if (!confirm(`Batalkan ${t.nama} ${rupiah(t.nominal)}?`)) return;
        try { await api({ action: 'cancel', id: t.id }); await muat(); }
        catch (err) { pesan('Gagal: ' + err.message, true); }
      };
      aksi.appendChild(btn);
    }
    return tr;
  }));
}
$('muat').onclick = () => muat().catch((err) => pesan('Gagal: ' + err.message, true));

// ---- Tampilan layar monitor ----
let fotoUnggahan = ''; // foto unggahan yang sedang dipakai ("upload:...")
let fotoBaru = '';     // foto yang dipilih tetapi belum diunggah (base64)

// Kecilkan di browser agar cepat diunggah dan dimuat monitor
async function siapkanFoto(file) {
  const bitmap = await createImageBitmap(file);
  for (const [lebar, mutu] of [[1920, .85], [1920, .72], [1600, .72], [1280, .7], [960, .65]]) {
    const skala = Math.min(1, lebar / Math.max(bitmap.width, bitmap.height));
    const kanvas = document.createElement('canvas');
    kanvas.width = Math.round(bitmap.width * skala);
    kanvas.height = Math.round(bitmap.height * skala);
    const ctx = kanvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, kanvas.width, kanvas.height);
    ctx.drawImage(bitmap, 0, 0, kanvas.width, kanvas.height);
    const url = kanvas.toDataURL('image/jpeg', mutu);
    if (url.length <= 850000) return url;
  }
  throw new Error('Foto terlalu besar, pilih foto lain');
}
function resetFoto(keterangan) {
  fotoBaru = '';
  $('berkas').value = '';
  $('pratinjau').hidden = true;
  $('statusFoto').textContent = keterangan;
}
$('berkas').addEventListener('change', async () => {
  const file = $('berkas').files[0];
  if (!file) { resetFoto(''); return; }
  $('terapkan').dataset.sibuk = '1';
  try {
    const url = await siapkanFoto(file);
    fotoBaru = url.split(',')[1];
    $('pratinjau').src = url;
    $('pratinjau').hidden = false;
    $('gambar').value = '';
    $('statusFoto').textContent = 'Foto siap. Klik Terapkan ke layar.';
  } catch (err) {
    resetFoto('Gagal membaca foto: ' + err.message);
  } finally {
    delete $('terapkan').dataset.sibuk;
  }
});
$('gambar').addEventListener('input', () => { fotoUnggahan = ''; resetFoto(''); });
$('hapusFoto').addEventListener('click', () => {
  fotoUnggahan = '';
  $('gambar').value = '';
  resetFoto('Foto akan dihapus setelah klik Terapkan ke layar.');
});
function ketSamarkan() { $('ketSamarkan').textContent = $('samarkan').checked ? 'Aktif' : 'Tidak aktif'; }
$('samarkan').addEventListener('change', ketSamarkan);
function info(text, gagal) {
  $('msgTampilan').textContent = text;
  $('msgTampilan').style.color = gagal ? '#b42318' : '#067647';
}
function pilih(nama, nilai) {
  const radio = document.querySelector(`input[name="${nama}"][value="${nilai}"]`);
  if (radio) radio.checked = true;
}
const terpilih = (nama) => document.querySelector(`input[name="${nama}"]:checked`).value;
$('gelap').addEventListener('input', () => { $('nilaiGelap').textContent = $('gelap').value; });

// Tombol aktif hanya setelah pengaturan saat ini terbaca, agar tidak tertimpa
async function muatTampilan() {
  try {
    const json = await panggilApi();
    if (!json.tampilan) throw new Error('Code.gs masih versi lama. Tempel versi terbaru, lalu deploy versi baru.');
    const t = json.tampilan;
    pilih('tema', ['hangat', 'safir', 'zamrud', 'ungu'].includes(t.tema) ? t.tema : 'hangat');
    fotoUnggahan = t.gambar.startsWith('upload:') ? t.gambar : '';
    $('gambar').value = fotoUnggahan ? '' : t.gambar;
    $('statusFoto').textContent = fotoUnggahan ? 'Saat ini memakai foto unggahan.' : '';
    $('gelap').value = $('nilaiGelap').textContent = t.gelap;
    $('samarkan').checked = t.samarkan === true;
    ketSamarkan();
    $('terapkan').disabled = false;
    info('');
    statusKoneksi('');
  } catch (err) {
    $('terapkan').disabled = true;
    statusKoneksi(err.message);
  }
}

$('formTampilan').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ($('terapkan').dataset.sibuk) { info('Foto masih diproses, coba lagi sebentar', true); return; }
  $('terapkan').disabled = true;
  info(fotoBaru ? 'Mengunggah foto...' : 'Menerapkan...');
  try {
    if (fotoBaru) {
      fotoUnggahan = (await api({ action: 'uploadFoto', data: fotoBaru })).gambar;
      fotoBaru = '';
      $('berkas').value = '';
      $('statusFoto').textContent = 'Foto terunggah.';
    }
    await api({ action: 'setTampilan', tampilan: {
      gaya: 'live', tema: terpilih('tema'), samarkan: $('samarkan').checked,
      gambar: fotoUnggahan || $('gambar').value.trim(), gelap: Number($('gelap').value)
    } });
    info('Diterapkan. Layar berubah dalam beberapa detik.');
  } catch (err) {
    info('Gagal: ' + err.message, true);
  } finally {
    $('terapkan').disabled = false;
  }
});

// ---- Status koneksi dan tab ----
function statusKoneksi(masalah) {
  $('koneksi').textContent = masalah ? 'Belum tersambung' : 'Tersambung';
  $('koneksi').className = 'status ' + (masalah ? 'buruk' : 'baik');
  $('alasan').textContent = masalah;
  $('peringatan').hidden = !masalah;
}
$('cekUlang').addEventListener('click', () => {
  $('koneksi').textContent = 'Memeriksa koneksi...';
  $('koneksi').className = 'status';
  muatTampilan();
});
document.querySelectorAll('[data-tab]').forEach((tombol) => {
  tombol.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((t) => {
      t.setAttribute('aria-pressed', String(t === tombol));
      $(t.dataset.tab).hidden = t !== tombol;
    });
  });
});
if (typeof EVENT === 'object' && EVENT.mall) $('namaMall').textContent = EVENT.mall;
// ---- Masuk dan keluar ----
function tampilkanApp(masuk) {
  $('login').hidden = masuk;
  $('app').hidden = !masuk;
  $('keluar').hidden = !masuk;
}
async function cobaMasuk(kode, diam) {
  $('masuk').disabled = true;
  $('msgLogin').textContent = diam ? '' : 'Memeriksa PIN...';
  $('msgLogin').style.color = '#667089';
  try {
    pin = kode;
    await api({ action: 'recent' }); // sekalian memeriksa PIN
    try { sessionStorage.setItem('pinAdmin', kode); } catch (e) { /* abaikan */ }
    tampilkanApp(true);
    $('msgLogin').textContent = '';
    muat().catch(() => {});
  } catch (err) {
    pin = '';
    try { sessionStorage.removeItem('pinAdmin'); } catch (e) { /* abaikan */ }
    if (!diam) { $('msgLogin').textContent = err.message; $('msgLogin').style.color = '#b42338'; }
  } finally {
    $('masuk').disabled = false;
  }
}
$('login').addEventListener('submit', (e) => { e.preventDefault(); cobaMasuk($('pin').value, false); });
$('keluar').addEventListener('click', () => {
  pin = '';
  $('pin').value = '';
  try { sessionStorage.removeItem('pinAdmin'); } catch (e) { /* abaikan */ }
  tampilkanApp(false);
  $('pin').focus();
});
let pinTersimpan = '';
try { pinTersimpan = sessionStorage.getItem('pinAdmin') || ''; } catch (e) { /* abaikan */ }
if (pinTersimpan && !masalahConfig()) cobaMasuk(pinTersimpan, true);
muatTampilan();
