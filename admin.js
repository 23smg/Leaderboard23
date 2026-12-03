const $ = (id) => document.getElementById(id);
const rupiah = (n) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
const VERSI_MINIMAL = 5; // versi Code.gs yang dibutuhkan halaman ini
let pendingId = null; // dipakai ulang jika pengiriman gagal, agar tidak dobel
let pin = ''; // PIN dari layar masuk, hanya disimpan selama tab ini terbuka

async function api(body) {
  if (!pin) throw new Error('Masuk dulu dengan PIN admin');
  try {
    return (await panggilApi({ ...body, pin })).data;
  } catch (err) {
    // Code.gs versi lama tidak mengenal aksi baru
    if (err.message === 'Aksi tidak dikenal') throw new Error('Code.gs di Google belum versi terbaru. Tempel Code.gs terbaru, lalu Deploy > Manage deployments > Edit > New version > Deploy.');
    throw err;
  }
}

// ---------- Pop up ----------
const IKON = {
  sukses: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  galat: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  tanya: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 9.2a3 3 0 1 1 4.6 2.5c-1 .6-1.6 1.2-1.6 2.3"/><path d="M12 17.6v.1"/></svg>',
  info: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 11v6M12 7.2v.1"/></svg>'
};
let antreanPopup = Promise.resolve();

/**
 * Menampilkan pop up. Mengembalikan Promise<boolean>: true jika tombol utama ditekan atau tertutup otomatis,
 * false jika dibatalkan (tombol kedua, Esc, atau klik di luar). Pop up ditampilkan satu per satu.
 */
function popup(opsi) {
  const hasil = antreanPopup.then(() => tampilPopup(opsi));
  antreanPopup = hasil.then(() => {}, () => {});
  return hasil;
}

function tampilPopup({ tipe = 'info', judul, isi = '', rincian = [], lencana = null, ya = 'OK', tidak = '', bahaya = false, otomatis = 0 }) {
  return new Promise((selesai) => {
    const d = $('popup');
    d.dataset.tipe = tipe;
    d.setAttribute('role', tipe === 'galat' || tipe === 'tanya' ? 'alertdialog' : 'dialog');
    $('popupIkon').innerHTML = IKON[tipe] || IKON.info;
    $('popupJudul').textContent = judul;
    $('popupIsi').textContent = isi;
    $('popupIsi').hidden = !isi;
    $('popupLencana').hidden = !lencana;
    if (lencana) { $('popupLencana').textContent = lencana.teks; $('popupLencana').className = 'lencana ' + lencana.jenis; }
    $('popupRincian').replaceChildren(...rincian.map(([k, v]) => {
      const baris = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = k;
      dd.textContent = v;
      baris.append(dt, dd);
      return baris;
    }));
    $('popupRincian').hidden = rincian.length === 0;
    $('popupTidak').hidden = !tidak;
    $('popupTidak').textContent = tidak;
    $('popupYa').textContent = ya;
    $('popupYa').classList.toggle('bahaya', bahaya);
    const bar = $('popupWaktu');
    bar.hidden = !otomatis;
    bar.style.animation = 'none';
    if (otomatis) { void bar.offsetWidth; bar.style.animation = `habis ${otomatis}ms linear forwards`; }

    let nilai = false;
    let timer = 0;
    const ac = new AbortController();
    const tutup = (v) => { nilai = v; if (d.open) d.close(); };
    $('popupYa').addEventListener('click', () => tutup(true), { signal: ac.signal });
    $('popupTidak').addEventListener('click', () => tutup(false), { signal: ac.signal });
    d.addEventListener('click', (e) => { if (e.target === d) tutup(false); }, { signal: ac.signal }); // klik di luar kotak
    d.addEventListener('close', () => { clearTimeout(timer); ac.abort(); selesai(nilai); }, { once: true });
    d.showModal();
    (bahaya && tidak ? $('popupTidak') : $('popupYa')).focus();
    if (otomatis) timer = setTimeout(() => tutup(true), otomatis);
  });
}

// ---------- Penanda member ----------
// Warna tetap untuk satu No Member, sehingga transaksi member yang sama mudah dikenali
function warnaMember(no) {
  let h = 2166136261;
  for (const c of String(no)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); // FNV-1a: nomor mirip tetap beda warna
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return `hsl(${(h >>> 0) % 360} 72% 44%)`;
}
function buatLencana(jenis, teks) {
  const s = document.createElement('span');
  s.className = 'lencana ' + jenis;
  s.textContent = teks;
  return s;
}
const teksUrutan = (ke) => (ke <= 1 ? 'MEMBER BARU' : `MEMBER TERDAFTAR · transaksi ke-${ke}`);

// ---------- Form input ----------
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
  el.replaceChildren();
  if (!infoMember) { el.className = 'infoMember'; return; }
  const nom = Number($('nominal').value.replace(/\D/g, '')) || 0;
  const lama = infoMember.found;
  el.className = 'infoMember ' + (lama ? 'lama' : 'baru');
  const atas = document.createElement('div');
  atas.className = 'atas2';
  const ke = typeof infoMember.transaksi === 'number' ? infoMember.transaksi + 1 : 0;
  atas.append(buatLencana(lama ? 'lama' : 'baru', lama ? (ke ? teksUrutan(ke) : 'MEMBER TERDAFTAR') : 'MEMBER BARU'));
  const baris = document.createElement('p');
  if (lama) {
    baris.textContent = `${infoMember.nama} · total saat ini ${rupiah(infoMember.total)}` + (nom ? `, menjadi ${rupiah(infoMember.total + nom)} setelah transaksi ini.` : '. Nominal baru ditambahkan ke total ini.');
  } else {
    baris.textContent = 'Belum ada belanja tercatat. Isi nama member.';
  }
  el.append(atas, baris);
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
  if ($('simpan').disabled) return;
  const data = {
    nama: $('nama').value.trim(),
    noMember: $('noMember').value.trim(),
    nominal: Number($('nominal').value.replace(/\D/g, ''))
  };
  const lama = Boolean(infoMember && infoMember.found);
  const ke = lama && typeof infoMember.transaksi === 'number' ? infoMember.transaksi + 1 : 0;
  const rincian = [['No Member', data.noMember.toUpperCase()], ['Nama', data.nama], ['Nominal', rupiah(data.nominal)]];
  if (lama) rincian.push(['Total saat ini', rupiah(infoMember.total)], ['Total menjadi', rupiah(infoMember.total + data.nominal)]);
  const setuju = await popup({
    tipe: 'tanya', judul: 'Simpan transaksi ini?', ya: 'Simpan', tidak: 'Periksa lagi', rincian,
    lencana: infoMember ? { jenis: lama ? 'lama' : 'baru', teks: lama ? (ke ? teksUrutan(ke) : 'MEMBER TERDAFTAR') : 'MEMBER BARU' } : null
  });
  if (!setuju) return;
  pendingId = pendingId || crypto.randomUUID();
  $('simpan').disabled = true;
  try {
    const hasil = await api({ action: 'add', id: pendingId, ...data });
    pendingId = null;
    ['nama', 'nominal', 'noMember'].forEach((f) => { $(f).value = ''; });
    resetMember();
    muat().catch(() => {});
    if (hasil.duplicate) {
      popup({ tipe: 'info', judul: 'Sudah tersimpan', isi: 'Transaksi ini sudah tersimpan sebelumnya, tidak dicatat dua kali.', otomatis: 3500 }).then(() => $('noMember').focus());
    } else {
      // Code.gs versi lama tidak mengirim total member, jadi bagian ini dibuat tahan data kosong
      const ada = typeof hasil.total === 'number';
      const baru = hasil.baru === true;
      const urut = typeof hasil.ke === 'number' ? hasil.ke : 0;
      const detail = [['No Member', data.noMember.toUpperCase()], ['Nama', hasil.nama || data.nama], ['Nominal ditambahkan', rupiah(data.nominal)]];
      if (ada) detail.push(['Total member', rupiah(hasil.total)]);
      popup({
        tipe: 'sukses', judul: 'Transaksi tersimpan', rincian: detail, otomatis: 3500,
        lencana: typeof hasil.baru === 'boolean' ? { jenis: baru ? 'baru' : 'lama', teks: baru ? 'MEMBER BARU' : (urut ? teksUrutan(urut) : 'MEMBER TERDAFTAR') } : null
      }).then(() => $('noMember').focus());
    }
  } catch (err) {
    popup({ tipe: 'galat', judul: 'Transaksi gagal disimpan', isi: err.message });
  } finally {
    $('simpan').disabled = false;
  }
});

// ---------- Daftar transaksi ----------
function jamTransaksi(waktu) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/.exec(waktu || '');
  return m ? `${m[3]}/${m[2]} ${m[4]}` : '';
}

async function muat() {
  const list = await api({ action: 'recent' });
  $('kosong').textContent = 'Belum ada transaksi.';
  $('kosong').hidden = list.length > 0;
  $('recent').replaceChildren(...list.map((t) => {
    const tr = document.createElement('tr');
    const batal = t.status === 'BATAL';
    tr.dataset.no = t.noMember;
    tr.style.setProperty('--warna', warnaMember(t.noMember));
    if (batal) tr.className = 'batal';

    const cNo = tr.insertCell();
    cNo.className = 'tdNo';
    const no = document.createElement('span');
    no.textContent = t.noMember;
    cNo.append(no);
    const jam = jamTransaksi(t.waktu);
    if (jam) { const j = document.createElement('small'); j.textContent = jam; cNo.append(j); }

    const cNama = tr.insertCell();
    const nama = document.createElement('span');
    nama.textContent = t.nama;
    cNama.append(nama);
    if (batal) cNama.append(' ', buatLencana('batal', 'Batal'));
    else if (t.ke) cNama.append(' ', buatLencana(t.ke === 1 ? 'baru' : 'lama', t.ke === 1 ? 'Baru' : 'Ke-' + t.ke));

    tr.insertCell().textContent = rupiah(t.nominal);

    const cTotal = tr.insertCell();
    if (!batal && typeof t.totalMember === 'number') {
      cTotal.textContent = rupiah(t.totalMember);
      const n = document.createElement('small');
      n.textContent = `${t.jumlah} transaksi`;
      cTotal.append(n);
    }

    const aksi = tr.insertCell();
    if (!batal) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kecil';
      btn.textContent = 'Batalkan';
      btn.onclick = async () => {
        const ya = await popup({
          tipe: 'tanya', judul: 'Batalkan transaksi ini?', ya: 'Ya, batalkan', tidak: 'Jangan', bahaya: true,
          isi: 'Transaksi tidak dihapus, hanya ditandai Batal dan tidak dihitung di peringkat.',
          rincian: [['No Member', t.noMember], ['Nama', t.nama], ['Nominal', rupiah(t.nominal)]]
        });
        if (!ya) return;
        try {
          await api({ action: 'cancel', id: t.id });
          await muat();
          popup({ tipe: 'sukses', judul: 'Transaksi dibatalkan', isi: `${t.nama} · ${rupiah(t.nominal)}`, otomatis: 2500 });
        } catch (err) {
          popup({ tipe: 'galat', judul: 'Gagal membatalkan', isi: err.message });
        }
      };
      aksi.appendChild(btn);
    }
    return tr;
  }));
}
// Sorot semua baris milik member yang sama saat kursor atau fokus berada di salah satunya
function sorot(no) {
  document.querySelectorAll('#recent tr').forEach((tr) => tr.classList.toggle('sorot', no !== '' && tr.dataset.no === no));
}
$('recent').addEventListener('mouseover', (e) => { const tr = e.target.closest('tr'); sorot(tr ? tr.dataset.no : ''); });
$('recent').addEventListener('mouseleave', () => sorot(''));
$('recent').addEventListener('focusin', (e) => { const tr = e.target.closest('tr'); sorot(tr ? tr.dataset.no : ''); });
$('recent').addEventListener('focusout', () => sorot(''));

$('muat').onclick = () => muat().catch((err) => popup({ tipe: 'galat', judul: 'Gagal memuat transaksi', isi: err.message }));

// ---------- Unduh Excel ----------
function tanggalFile() {
  const n = new Date();
  const p = (x) => String(x).padStart(2, '0');
  return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`;
}
$('unduh').addEventListener('click', async () => {
  const tombol = $('unduh');
  tombol.disabled = true;
  tombol.textContent = 'Menyiapkan...';
  try {
    const data = await api({ action: 'export' });
    const berkas = buatXlsx([
      { nama: 'Peringkat', kolom: [
        { judul: 'Peringkat', lebar: 11, tipe: 'tengah' }, { judul: 'No Member', lebar: 18 }, { judul: 'Nama', lebar: 28 },
        { judul: 'Jumlah Transaksi', lebar: 19, tipe: 'tengah' }, { judul: 'Total Belanja', lebar: 20, tipe: 'uang' }],
        baris: data.peringkat.map((m) => [m.rank, m.noMember, m.nama, m.jumlah, m.total]) },
      { nama: 'Transaksi', kolom: [
        { judul: 'No', lebar: 7, tipe: 'tengah' }, { judul: 'Waktu', lebar: 21 }, { judul: 'No Member', lebar: 18 }, { judul: 'Nama', lebar: 28 },
        { judul: 'Nominal', lebar: 20, tipe: 'uang' }, { judul: 'Status', lebar: 11, tipe: 'tengah' }, { judul: 'Transaksi ke', lebar: 14, tipe: 'tengah' }],
        baris: data.transaksi.map((t, i) => [i + 1, t.waktu, t.noMember, t.nama, t.nominal, t.status, t.ke]) }
    ]);
    const nama = `leaderboard-belanja-${tanggalFile()}.xlsx`;
    const url = URL.createObjectURL(new Blob([berkas], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    const aktif = data.transaksi.filter((t) => t.status === 'AKTIF').length;
    popup({
      tipe: 'sukses', judul: 'File Excel siap', isi: 'Cek folder Unduhan di perangkat Anda.', otomatis: 4000,
      rincian: [['Nama file', nama], ['Jumlah member', String(data.peringkat.length)], ['Transaksi aktif', String(aktif)], ['Seluruh transaksi', String(data.transaksi.length)]]
    });
  } catch (err) {
    popup({ tipe: 'galat', judul: 'Gagal membuat file Excel', isi: err.message });
  } finally {
    tombol.disabled = false;
    tombol.textContent = 'Unduh Excel';
  }
});

// ---------- Tampilan layar monitor ----------
let fotoUnggahan = ''; // foto unggahan yang sedang dipakai ("upload:...")
let ketFoto = '';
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
    const bm = await createImageBitmap(file);
    const asli = bm.width + ' × ' + bm.height + ' px';
    const nilai = bm.width >= 1920 && bm.height >= 1080 ? 'Resolusi sangat baik untuk Full HD.'
      : bm.width >= 1280 && bm.height >= 720 ? 'Resolusi cukup, tapi 1920 × 1080 lebih tajam.'
      : 'Resolusi terlalu kecil, kemungkinan tampak buram. Disarankan 1920 × 1080.';
    const rasio = Math.abs(bm.width / bm.height - 16 / 9) > 0.08 ? ' Rasio bukan 16:9, sebagian foto akan terpotong.' : '';
    bm.close && bm.close();
    const url = await siapkanFoto(file);
    fotoBaru = url.split(',')[1];
    ketFoto = 'Ukuran foto: ' + asli + '. ' + nilai + rasio;
    $('pratinjau').src = url;
    $('pratinjau').hidden = false;
    $('gambar').value = '';
    $('statusFoto').textContent = ketFoto + ' Klik Terapkan ke layar.';
  } catch (err) {
    resetFoto('');
    popup({ tipe: 'galat', judul: 'Foto tidak bisa dipakai', isi: err.message });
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
const JUDUL_BAWAAN = 'TOP SPENDER';
const SUB_BAWAAN = 'Magical Midnight Shopping';
function pratinjauJudul() {
  $('pvJudul').textContent = $('judul').value.trim() || JUDUL_BAWAAN;
  $('pvSub').textContent = $('subjudul').value.trim();
}
$('judul').addEventListener('input', pratinjauJudul);
$('subjudul').addEventListener('input', pratinjauJudul);
function ketSamarkan() { $('ketSamarkan').textContent = $('samarkan').checked ? 'Aktif' : 'Tidak aktif'; }
$('samarkan').addEventListener('change', ketSamarkan);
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
    $('versiLama').hidden = (json.versi || 0) >= VERSI_MINIMAL; // Code.gs terbaru mengirim nomor versi
    pilih('tema', ['hangat', 'safir', 'zamrud', 'ungu'].includes(t.tema) ? t.tema : 'hangat');
    fotoUnggahan = t.gambar.startsWith('upload:') ? t.gambar : '';
    $('gambar').value = fotoUnggahan ? '' : t.gambar;
    $('statusFoto').textContent = fotoUnggahan ? 'Saat ini memakai foto unggahan.' : '';
    $('gelap').value = $('nilaiGelap').textContent = t.gelap;
    $('samarkan').checked = t.samarkan === true;
    ketSamarkan();
    // Code.gs lama tidak mengirim judul: pakai isi config.js atau nilai bawaan
    const cfg = typeof EVENT === 'object' ? EVENT : {};
    $('judul').value = typeof t.judul === 'string' ? t.judul : (cfg.judul || JUDUL_BAWAAN);
    $('subjudul').value = typeof t.subjudul === 'string' ? t.subjudul : (cfg.mall !== undefined ? cfg.mall : SUB_BAWAAN);
    pratinjauJudul();
    $('terapkan').disabled = false;
    statusKoneksi('');
  } catch (err) {
    $('terapkan').disabled = true;
    statusKoneksi(err.message);
  }
}

$('formTampilan').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ($('terapkan').dataset.sibuk) { popup({ tipe: 'info', judul: 'Foto masih diproses', isi: 'Tunggu sebentar, lalu klik Terapkan lagi.' }); return; }
  $('terapkan').disabled = true;
  $('terapkan').textContent = fotoBaru ? 'Mengunggah foto...' : 'Menerapkan...';
  try {
    if (fotoBaru) {
      fotoUnggahan = (await api({ action: 'uploadFoto', data: fotoBaru })).gambar;
      fotoBaru = '';
      $('berkas').value = '';
      $('statusFoto').textContent = 'Foto terunggah.';
    }
    await api({ action: 'setTampilan', tampilan: {
      gaya: 'live', tema: terpilih('tema'), samarkan: $('samarkan').checked,
      gambar: fotoUnggahan || $('gambar').value.trim(), gelap: Number($('gelap').value),
      judul: $('judul').value.trim(), subjudul: $('subjudul').value.trim()
    } });
    popup({ tipe: 'sukses', judul: 'Tampilan diterapkan', isi: 'Layar monitor akan berubah dalam beberapa detik.', otomatis: 3000 });
  } catch (err) {
    popup({ tipe: 'galat', judul: 'Tampilan gagal diterapkan', isi: err.message });
  } finally {
    $('terapkan').disabled = false;
    $('terapkan').textContent = 'Terapkan ke layar';
  }
});

// ---------- Status koneksi dan tab ----------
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

// ---------- Masuk dan keluar ----------
function tampilkanApp(masuk) {
  $('login').hidden = masuk;
  $('app').hidden = !masuk;
  $('keluar').hidden = !masuk;
}
async function cobaMasuk(kode, diam) {
  $('masuk').disabled = true;
  try {
    pin = kode;
    await api({ action: 'recent' }); // sekalian memeriksa PIN
    try { sessionStorage.setItem('pinAdmin', kode); } catch (e) { /* abaikan */ }
    tampilkanApp(true);
    muat().catch(() => {});
  } catch (err) {
    pin = '';
    try { sessionStorage.removeItem('pinAdmin'); } catch (e) { /* abaikan */ }
    if (!diam) {
      await popup({ tipe: 'galat', judul: 'Tidak bisa masuk', isi: err.message });
      $('pin').select();
    }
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
