# DANAKU | CV. MURIH MAKMUR (Android & Web PWA)

Aplikasi Android dan Web PWA pencatatan transaksi kas harian milik **CV. MURIH MAKMUR** berbasis **.NET Android (WebView + Native Bridge)** dengan penyimpanan lokal IndexedDB, sinkronisasi Google Sheets dan Google Drive, serta pembaruan APK otomatis via GitHub Releases.

## Fitur Utama

- **Input Transaksi Harian Cepat**
  - Pemisahan tegas antara Pengeluaran (Debit) dan Pemasukan (Kredit) lengkap dengan nominal cepat, nomor bukti otomatis, saran uraian, dan master pilihan cepat akun.
  - Bagian opsional Data Petani & Lahan (Nama Petani, Blok, Luasan Ha).
  - Lampiran foto bukti atau nota langsung dari kamera maupun galeri dengan kompresi otomatis.
- **Offline-First & Sinkronisasi Google Drive**
  - Data tetap tersimpan di IndexedDB perangkat saat tidak ada sinyal dan naik otomatis begitu koneksi kembali.
  - Tab bulanan Google Sheets terbentuk otomatis beserta rumus saldo berjalan dan tautan foto nota di folder Google Drive `CV MURIH MAKMUR - Nota Transaksi`.
- **Laporan Siap Cetak (100% Offline)**
  - Export **Excel (.xlsx)** dengan logo resmi CV. MURIH MAKMUR, rumus saldo berjalan, dan blok tanda tangan.
  - Export **PNG** dan **PDF A4 Landscape** berlogo dengan pengaturan kota/wilayah, pimpinan, dan penanggung jawab.
- **Tema Terang / Gelap & Auto-Update GitHub**
  - Tombol ganti tema Terang dan Gelap di header yang langsung menyesuaikan bilah navigasi Android.
  - Tombol **Cek Pembaruan** (di header dan tab Pengaturan) yang memeriksa GitHub Releases, mengunduh APK dengan bilah progres, lalu membuka pemasang Android secara langsung.

## Rilis & Unduhan (GitHub Releases)

Endpoint rilis terbaru:
`https://api.github.com/repos/deathhc/danaku/releases/latest`

Fallback metadata rilis:
`https://raw.githubusercontent.com/deathhc/danaku/main/update.json`

### Cara Build & Rilis Versi Baru
1. Naikkan `ApplicationVersion` dan `ApplicationDisplayVersion` di `DanakuAndroid/DanakuAndroid.csproj`, lalu samakan versi di `update.json`, `DanakuWeb/web/js/updater.js`, dan `DanakuWeb/web/index.html`.
2. Jalankan build APK rilis:
   ```cmd
   DanakuAndroid\Build-APK.cmd
   ```
   *(Output APK tersimpan di `DanakuAndroid\DANAKU.apk` dan `DanakuAndroid\DANAKU-v<versi>.apk`)*
3. Commit dan push perubahan ke branch `main` repositori `deathhc/danaku`.
4. Buat GitHub Release baru dengan tag `v<versi>`, tulis catatan pembaruan, lalu unggah file `DANAKU-v<versi>.apk` sebagai asset rilis.
