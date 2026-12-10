# Panduan Setup Google Drive & Google Sheets — DANAKU (CV. MURIH MAKMUR)

Aplikasi **DANAKU — CV. MURIH MAKMUR** terhubung langsung ke Google Sheets & Google Drive milik Anda menggunakan **Google Apps Script** (100% gratis, tanpa server tambahan, aman dipakai beberapa HP petugas sekaligus).

## Langkah 1 — Buat File Google Sheets
1. Buka [Google Drive](https://drive.google.com) di komputer atau browser HP.
2. Klik **+ Baru (New)** → **Google Sheets (Spreadsheet kosong)**.
3. Beri nama file, misalnya: `Laporan Transaksi CV Murih Makmur`.

## Langkah 2 — Pasang Script Backend
1. Di dalam Google Sheets tersebut, klik menu **Ekstensi (Extensions)** → **Apps Script**.
2. Hapus kode bawaan `function myFunction() {}`.
3. Buka file `Code.gs` dari folder ini, **salin semua isinya**, lalu tempel (paste) ke editor Apps Script.
4. Di bagian atas `Code.gs`, PIN default adalah `API_TOKEN: 'MURIHMAKMUR'` (boleh diubah sesuai kebutuhan, pastikan sama dengan PIN di aplikasi DANAKU).
5. Tekan **Ctrl + S** untuk menyimpan proyek.

## Langkah 3 — Deploy sebagai Web App
1. Klik tombol biru **Deploy** (kanan atas) → pilih **New deployment (Deployment baru)**.
2. Klik ikon gir di sebelah *Select type* → pilih **Web app (Aplikasi web)**.
3. Atur dua opsi berikut:
   - **Execute as (Jalankan sebagai):** `Me (Saya)`
   - **Who has access (Yang memiliki akses):** `Anyone (Siapa saja)` *(tetap aman karena setiap pengiriman wajib mencocokkan PIN/Token Anda)*.
4. Klik **Deploy**.
5. Jika muncul jendela *Authorize access*:
   - Pilih akun Google Anda.
   - Jika muncul peringatan *"Google hasn't verified this app"*, klik **Advanced (Lanjutan)** → **Go to ... (unsafe)** → klik **Allow (Izinkan)**. *(Ini normal karena script dibuat sendiri di akun Anda).*
6. Salin **Web app URL** yang berakhiran `/exec`.

## Langkah 4 — Hubungkan di Aplikasi DANAKU
- **Mode Paten (Dikunci di APK):** Kirim URL `/exec` & PIN Anda untuk dikunci di `DanakuWeb/web/js/db.js` (`LOCKED_DRIVE.enabled = true`), lalu bangun ulang `DANAKU.apk` lewat `DanakuAndroid/Build-APK.cmd`.
- **Mode Fleksibel (Via Tab Pengaturan):** Buka aplikasi DANAKU → tab **Pengaturan** → tempel **Web app URL** & **PIN/Token** (`MURIHMAKMUR`) → isi **Nama Petugas** → tekan **Tes Koneksi Drive**.

## Hasil Otomatis di Google Drive Anda
- **Tab per Bulan Otomatis:** Setiap kali transaksi diinput, tab seperti `Des-2026`, `Jan-2027` otomatis dibuat dengan header Navy Eksekutif + Emas, ringkasan `TOTAL / SALDO`, kolom `No Akun` sampai `Saldo`, dan rumus saldo berjalan yang selalu urut sesuai tanggal.
- **Folder Foto Nota Otomatis:** Jika melampirkan foto struk/nota, file foto otomatis disimpan di folder Google Drive `CV MURIH MAKMUR - Nota Transaksi/<Bulan>/`, dan tautan **"Lihat Foto"** otomatis tertulis di kolom `Foto Nota`.
- **Export Laporan Lokal (Offline):** Kapan saja dapat mengekspor laporan **Excel (.xlsx) berlogo + rumus**, **PNG berlogo + tanda tangan**, dan **PDF A4 Landscape berlogo + tanda tangan** langsung dari tab Riwayat.
