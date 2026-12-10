/**
 * ============================================================================
 * DANAKU — CV. MURIH MAKMUR — LAPORAN TRANSAKSI HARIAN (Google Apps Script)
 * ============================================================================
 * Cara pasang:
 * 1. Buat Google Sheets baru di Google Drive (misal: "Laporan Transaksi CV Murih Makmur").
 * 2. Klik menu: Ekstensi (Extensions) -> Apps Script.
 * 3. Hapus isi default, lalu tempel (paste) seluruh kode ini.
 * 4. Ubah API_TOKEN di bawah jika ingin mengganti PIN (default: MURIHMAKMUR).
 * 5. Klik Deploy -> New deployment -> pilih jenis: Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. Klik Deploy, izinkan akses Google Drive & Sheets, lalu salin Web App URL (/exec).
 * 7. Tempel URL dan PIN di menu Pengaturan DANAKU (atau kirim URL-nya untuk dikunci paten di APK).
 * ============================================================================
 */

var CONFIG = {
  COMPANY_NAME: 'CV. MURIH MAKMUR',
  REPORT_TITLE: 'LAPORAN TRANSAKSI HARIAN',
  API_TOKEN: 'MURIHMAKMUR', // <-- Samakan dengan PIN/Token pada aplikasi DANAKU
  PHOTO_ROOT_FOLDER: 'CV MURIH MAKMUR - Nota Transaksi',
  MAKE_PHOTO_LINK_VIEWABLE: true // true agar link foto di Sheets bisa langsung dibuka
};

var BULAN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
var BULAN_LONG  = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

// Kolom tabel (1-indexed, baris 4 = header, mulai data baris 5)
var COL = {
  NO_AKUN: 1,      // A
  TANGGAL: 2,      // B
  NAMA_PETANI: 3,  // C
  BLOK: 4,         // D
  LUASAN: 5,       // E
  NO_BUKTI: 6,     // F
  URAIAN: 7,       // G
  AKUN: 8,         // H
  PENGELUARAN: 9,  // I (D)
  PEMASUKAN: 10,   // J (K)
  SALDO: 11,       // K
  FOTO_NOTA: 12,   // L
  PETUGAS: 13,     // M
  SYNC_ID: 14      // N (metadata anti-duplikat)
};

var HEADER_ROW = 4;
var DATA_START_ROW = 5;
var TOTAL_COLS = 14;

/**
 * Endpoint GET: cek status di browser atau tarik data (`?action=ping&token=...` atau `?action=list&month=2026-12&token=...`)
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = (params.action || 'ping').toLowerCase();

    if (action === 'ping' && !params.token) {
      return jsonResponse({
        ok: true,
        message: 'Server DANAKU — CV. MURIH MAKMUR aktif. Kirim token untuk akses penuh.',
        version: '1.0.0'
      });
    }

    verifyToken_(params.token);

    if (action === 'ping') {
      return jsonResponse(handlePing_());
    }
    if (action === 'list') {
      return jsonResponse(handleList_(params.month || ''));
    }

    return jsonResponse({ ok: false, error: 'Action GET tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

/**
 * Endpoint POST: menerima JSON (Content-Type: text/plain atau application/json) dari aplikasi DANAKU
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);

    verifyToken_(payload.token);

    var action = String(payload.action || 'upsert').toLowerCase();

    if (action === 'ping') {
      return jsonResponse(handlePing_());
    }
    if (action === 'list') {
      return jsonResponse(handleList_(payload.month || ''));
    }

    // Operasi tulis menggunakan ScriptLock agar aman dipakai banyak HP bersamaan
    lock.waitLock(25000);
    locked = true;

    if (action === 'upsert') {
      return jsonResponse(handleUpsert_(payload));
    }
    if (action === 'batch_upsert') {
      return jsonResponse(handleBatchUpsert_(payload));
    }
    if (action === 'delete') {
      return jsonResponse(handleDelete_(payload));
    }

    return jsonResponse({ ok: false, error: 'Action POST tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (ignore) {}
    }
  }
}

function verifyToken_(token) {
  var expected = String(CONFIG.API_TOKEN || '').trim();
  if (!expected) return;
  if (String(token || '').trim() !== expected) {
    throw new Error('PIN/Token keamanan tidak cocok. Periksa pengaturan aplikasi.');
  }
}

function handlePing_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var folder = getOrCreateRootPhotoFolder_();
  var sheets = ss.getSheets().map(function(s) { return s.getName(); });

  return {
    ok: true,
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    spreadsheetUrl: ss.getUrl(),
    xlsxExportUrl: 'https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=xlsx',
    photoFolderName: folder.getName(),
    photoFolderUrl: folder.getUrl(),
    sheets: sheets,
    serverTime: new Date().toISOString()
  };
}

/**
 * Insert atau update 1 transaksi (idempoten berdasarkan clientId)
 */
function handleUpsert_(payload) {
  var tx = payload.transaction || payload;
  if (!tx || !tx.tanggal) {
    throw new Error('Data transaksi tidak lengkap (tanggal wajib diisi).');
  }

  var clientId = String(tx.clientId || Utilities.getUuid()).trim();
  var companyName = String(payload.companyName || CONFIG.COMPANY_NAME).trim() || CONFIG.COMPANY_NAME;
  var dateInfo = parseDateYmd_(tx.tanggal);
  var sheetName = dateInfo.sheetName;
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // Jika transaksi diedit dan bulannya berpindah, hapus dari tab lama terlebih dahulu
  var previousSheetName = String(tx.previousSheetName || '').trim();
  if (previousSheetName && previousSheetName !== sheetName) {
    var oldSheet = ss.getSheetByName(previousSheetName);
    if (oldSheet) {
      deleteRowByClientId_(oldSheet, clientId);
    }
  }

  var sheet = getOrCreateMonthSheet_(ss, sheetName, dateInfo.periodLabel, companyName);

  // Upload foto nota ke Google Drive jika dikirim sebagai base64
  var photoUrl = String(tx.photoUrl || '').trim();
  if (tx.photoBase64 && String(tx.photoBase64).length > 50) {
    var uploaded = savePhotoToDrive_(tx.photoBase64, dateInfo, tx);
    photoUrl = uploaded.url;
  }

  var existingRow = findRowByClientId_(sheet, clientId);
  var targetRow = existingRow > 0 ? existingRow : Math.max(DATA_START_ROW, sheet.getLastRow() + 1);

  var pengeluaranVal = toPositiveNumberOrBlank_(tx.pengeluaran);
  var pemasukanVal = toPositiveNumberOrBlank_(tx.pemasukan);
  var luasanVal = toOptionalFloatOrBlank_(tx.luasanHa);

  var rowValues = [
    String(tx.noAkun || '').trim(),
    dateInfo.dateObj,
    String(tx.namaPetani || '').trim(),
    String(tx.blok || '').trim(),
    luasanVal,
    String(tx.noBukti || '').trim(),
    String(tx.uraian || '').trim(),
    String(tx.akun || '').trim(),
    pengeluaranVal,
    pemasukanVal,
    '', // Saldo dihitung ulang dengan formula
    '', // Foto Nota diisi di bawah (RichText hyperlink)
    String(tx.petugas || '').trim(),
    clientId
  ];

  sheet.getRange(targetRow, 1, 1, TOTAL_COLS).setValues([rowValues]);

  var fotoCell = sheet.getRange(targetRow, COL.FOTO_NOTA);
  if (photoUrl) {
    setFotoNotaLink_(fotoCell, photoUrl);
  } else {
    fotoCell.clearContent();
  }

  normalizeMonthSheet_(sheet);

  var finalRow = findRowByClientId_(sheet, clientId);
  var summary = readSheetSummary_(sheet);

  return {
    ok: true,
    clientId: clientId,
    sheetName: sheetName,
    rowNumber: finalRow,
    photoUrl: photoUrl,
    spreadsheetUrl: ss.getUrl(),
    summary: summary
  };
}

function handleBatchUpsert_(payload) {
  var items = payload.transactions || [];
  var results = [];
  for (var i = 0; i < items.length; i++) {
    try {
      var res = handleUpsert_({
        transaction: items[i],
        companyName: payload.companyName
      });
      results.push(res);
    } catch (err) {
      results.push({
        ok: false,
        clientId: items[i] && items[i].clientId ? items[i].clientId : '',
        error: err && err.message ? err.message : String(err)
      });
    }
  }
  return { ok: true, results: results };
}

function handleDelete_(payload) {
  var clientId = String(payload.clientId || '').trim();
  if (!clientId) throw new Error('clientId wajib diisi untuk menghapus.');

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var deleted = false;
  var affectedSheet = '';

  if (payload.sheetName) {
    var target = ss.getSheetByName(String(payload.sheetName));
    if (target && deleteRowByClientId_(target, clientId)) {
      deleted = true;
      affectedSheet = target.getName();
    }
  }

  if (!deleted) {
    var allSheets = ss.getSheets();
    for (var i = 0; i < allSheets.length; i++) {
      if (deleteRowByClientId_(allSheets[i], clientId)) {
        deleted = true;
        affectedSheet = allSheets[i].getName();
        break;
      }
    }
  }

  return { ok: true, deleted: deleted, sheetName: affectedSheet, clientId: clientId };
}

/**
 * Ambil seluruh transaksi dari tab bulan tertentu (format monthKey: "2026-12")
 */
function handleList_(monthKey) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var info = monthKey ? parseMonthKey_(monthKey) : parseDateYmd_(formatDateYmd_(new Date()));
  var sheet = ss.getSheetByName(info.sheetName);

  if (!sheet) {
    return {
      ok: true,
      month: info.monthKey,
      sheetName: info.sheetName,
      spreadsheetUrl: ss.getUrl(),
      xlsxExportUrl: 'https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=xlsx',
      summary: { totalPengeluaran: 0, totalPemasukan: 0, saldo: 0, count: 0 },
      transactions: []
    };
  }

  var lastRow = sheet.getLastRow();
  var items = [];
  if (lastRow >= DATA_START_ROW) {
    var numRows = lastRow - DATA_START_ROW + 1;
    var values = sheet.getRange(DATA_START_ROW, 1, numRows, TOTAL_COLS).getValues();
    var fotoRange = sheet.getRange(DATA_START_ROW, COL.FOTO_NOTA, numRows, 1);
    var formulas = fotoRange.getFormulas();
    var richTexts = fotoRange.getRichTextValues();

    for (var i = 0; i < values.length; i++) {
      var r = values[i];
      var hasContent = r[COL.URAIAN - 1] || r[COL.PENGELUARAN - 1] || r[COL.PEMASUKAN - 1] || r[COL.SYNC_ID - 1];
      if (!hasContent) continue;

      var tgl = r[COL.TANGGAL - 1];
      var tglStr = (tgl instanceof Date) ? formatDateYmd_(tgl) : String(tgl || '');
      var pengeluaran = Number(r[COL.PENGELUARAN - 1]) || 0;
      var pemasukan = Number(r[COL.PEMASUKAN - 1]) || 0;
      var saldo = Number(r[COL.SALDO - 1]) || 0;
      var rtUrl = (richTexts[i] && richTexts[i][0]) ? (richTexts[i][0].getLinkUrl() || '') : '';
      var photoUrl = rtUrl || extractHyperlinkUrl_(formulas[i][0], r[COL.FOTO_NOTA - 1]);
      var syncId = String(r[COL.SYNC_ID - 1] || '').trim() || ('sheet-' + info.sheetName + '-' + (DATA_START_ROW + i));

      items.push({
        clientId: syncId,
        noAkun: String(r[COL.NO_AKUN - 1] || ''),
        tanggal: tglStr,
        namaPetani: String(r[COL.NAMA_PETANI - 1] || ''),
        blok: String(r[COL.BLOK - 1] || ''),
        luasanHa: r[COL.LUASAN - 1] === '' ? '' : String(r[COL.LUASAN - 1]),
        noBukti: String(r[COL.NO_BUKTI - 1] || ''),
        uraian: String(r[COL.URAIAN - 1] || ''),
        akun: String(r[COL.AKUN - 1] || ''),
        jenis: pemasukan > 0 && pengeluaran === 0 ? 'pemasukan' : 'pengeluaran',
        pengeluaran: pengeluaran,
        pemasukan: pemasukan,
        saldo: saldo,
        photoUrl: photoUrl,
        petugas: String(r[COL.PETUGAS - 1] || ''),
        sheetName: info.sheetName,
        rowNumber: DATA_START_ROW + i
      });
    }
  }

  return {
    ok: true,
    month: info.monthKey,
    sheetName: info.sheetName,
    spreadsheetUrl: ss.getUrl(),
    xlsxExportUrl: 'https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=xlsx',
    summary: readSheetSummary_(sheet),
    transactions: items
  };
}

// ============================================================================
// SHEET TEMPLATE & FORMATTING (NAVY EKSEKUTIF + EMAS — CV. MURIH MAKMUR)
// ============================================================================

function getOrCreateMonthSheet_(ss, sheetName, periodLabel, companyName) {
  var sheet = ss.getSheetByName(sheetName);
  if (sheet) return sheet;

  sheet = ss.insertSheet(sheetName);

  // Header blok baris 1-3 (Navy Eksekutif #0F2440 + Biru Royal #1D4E89 + Emas #F2D16B)
  sheet.getRange('A1:N3').setBackground('#0F2440').setFontColor('#FFFFFF').setFontFamily('Calibri');

  sheet.getRange('B1:H1').merge().setValue(companyName).setFontSize(13).setFontWeight('bold').setVerticalAlignment('middle');
  sheet.getRange('B2:H2').merge().setValue(CONFIG.REPORT_TITLE + ' — DANAKU').setFontSize(12).setFontWeight('bold').setVerticalAlignment('middle');
  sheet.getRange('B3:D3').merge().setValue('PERIODE').setFontSize(11).setFontWeight('bold').setVerticalAlignment('middle');
  sheet.getRange('E3:H3').merge().setValue(periodLabel).setFontSize(11).setFontWeight('bold').setFontColor('#F2D16B').setVerticalAlignment('middle');

  // Kotak TOTAL / SALDO di kanan atas (I2:K3)
  sheet.getRange('I2').setValue('TOTAL / SALDO')
    .setBackground('#1D4E89').setFontColor('#FFFFFF').setFontWeight('bold')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');

  sheet.getRange('J2:K2').merge()
    .setFormula('=J3-I3')
    .setBackground('#F2D16B').setFontColor('#0F2440').setFontWeight('bold').setFontSize(12)
    .setHorizontalAlignment('right').setVerticalAlignment('middle')
    .setNumberFormat('#,##0');

  sheet.getRange('I3')
    .setFormula('=SUM(I5:I)')
    .setFontColor('#F2D16B').setFontWeight('bold').setHorizontalAlignment('right').setVerticalAlignment('middle')
    .setNumberFormat('#,##0');

  sheet.getRange('J3')
    .setFormula('=SUM(J5:J)')
    .setFontColor('#F2D16B').setFontWeight('bold').setHorizontalAlignment('right').setVerticalAlignment('middle')
    .setNumberFormat('#,##0');

  // Baris 4: Header Kolom
  var headers = [
    'No Akun', 'Tanggal', 'Nama Petani', 'Blok', 'Luasan (Ha)',
    'No. Bukti', 'Uraian', 'Akun', 'Pengeluaran (D)', 'Pemasukan (K)',
    'Saldo', 'Foto Nota', 'Petugas', 'Sync ID'
  ];
  var headerRange = sheet.getRange(HEADER_ROW, 1, 1, TOTAL_COLS);
  headerRange.setValues([headers])
    .setBackground('#1D4E89')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontFamily('Calibri')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);

  sheet.setRowHeight(1, 26);
  sheet.setRowHeight(2, 26);
  sheet.setRowHeight(3, 24);
  sheet.setRowHeight(4, 28);
  sheet.setFrozenRows(4);

  // Lebar kolom rapi siap cetak / download Excel
  var widths = [78, 96, 145, 76, 86, 80, 230, 145, 128, 128, 134, 96, 110, 110];
  for (var c = 0; c < widths.length; c++) {
    sheet.setColumnWidth(c + 1, widths[c]);
  }

  // Sembunyikan kolom Sync ID agar tampilan cetak bersih
  sheet.hideColumns(COL.SYNC_ID);

  try {
    sheet.getRange('A4:M4').createFilter();
  } catch (ignore) {}

  return sheet;
}

function normalizeMonthSheet_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < DATA_START_ROW) return;

  var numRows = lastRow - DATA_START_ROW + 1;

  // Urutkan kronologis berdasarkan Tanggal (kolom B)
  if (numRows > 1) {
    sheet.getRange(DATA_START_ROW, 1, numRows, TOTAL_COLS).sort({ column: COL.TANGGAL, ascending: true });
  }

  // Formula Saldo berjalan (kolom K) aman di locale Indonesia & Inggris
  var saldoFormulas = [];
  var bgColors = [];
  for (var i = 0; i < numRows; i++) {
    var rowNum = DATA_START_ROW + i;
    if (i === 0) {
      saldoFormulas.push(['=N(J' + rowNum + ')-N(I' + rowNum + ')']);
    } else {
      var prev = rowNum - 1;
      saldoFormulas.push(['=N(K' + prev + ')+N(J' + rowNum + ')-N(I' + rowNum + ')']);
    }
    var rowBg = (i % 2 === 0) ? '#FFFFFF' : '#EEF4FB';
    var rowColorArr = [];
    for (var c = 0; c < TOTAL_COLS; c++) rowColorArr.push(rowBg);
    bgColors.push(rowColorArr);
  }

  sheet.getRange(DATA_START_ROW, COL.SALDO, numRows, 1).setFormulas(saldoFormulas);

  var dataRange = sheet.getRange(DATA_START_ROW, 1, numRows, TOTAL_COLS);
  dataRange
    .setBackgrounds(bgColors)
    .setFontFamily('Calibri')
    .setFontSize(10)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, '#C5D5E8', SpreadsheetApp.BorderStyle.SOLID);

  sheet.getRange(DATA_START_ROW, 1, numRows, COL.SALDO).setFontColor('#111827');
  sheet.getRange(DATA_START_ROW, COL.PETUGAS, numRows, 2).setFontColor('#111827');

  // Migrasikan link Foto Nota lama (=HYPERLINK) menjadi RichText link aman di semua locale
  var fotoRange = sheet.getRange(DATA_START_ROW, COL.FOTO_NOTA, numRows, 1);
  var fotoFormulas = fotoRange.getFormulas();
  var fotoValues = fotoRange.getValues();
  for (var j = 0; j < numRows; j++) {
    if (fotoFormulas[j][0]) {
      var migratedUrl = extractHyperlinkUrl_(fotoFormulas[j][0], fotoValues[j][0]);
      if (migratedUrl) {
        setFotoNotaLink_(sheet.getRange(DATA_START_ROW + j, COL.FOTO_NOTA), migratedUrl);
      }
    }
  }

  sheet.getRange(DATA_START_ROW, COL.NO_AKUN, numRows, 1).setHorizontalAlignment('center');
  sheet.getRange(DATA_START_ROW, COL.TANGGAL, numRows, 1).setHorizontalAlignment('center').setNumberFormat('dd-mmm-yy');
  sheet.getRange(DATA_START_ROW, COL.BLOK, numRows, 1).setHorizontalAlignment('center');
  sheet.getRange(DATA_START_ROW, COL.LUASAN, numRows, 1).setHorizontalAlignment('right').setNumberFormat('#,##0.##');
  sheet.getRange(DATA_START_ROW, COL.NO_BUKTI, numRows, 1).setHorizontalAlignment('center');
  sheet.getRange(DATA_START_ROW, COL.PENGELUARAN, numRows, 3).setHorizontalAlignment('right').setNumberFormat('#,##0');
  sheet.getRange(DATA_START_ROW, COL.FOTO_NOTA, numRows, 1).setHorizontalAlignment('center');
  sheet.getRange(DATA_START_ROW, COL.PETUGAS, numRows, 1).setHorizontalAlignment('left');

  sheet.setRowHeights(DATA_START_ROW, numRows, 23);
  SpreadsheetApp.flush();
}

function setFotoNotaLink_(cell, url) {
  var style = SpreadsheetApp.newTextStyle()
    .setForegroundColor('#1D4E89')
    .setUnderline(true)
    .setBold(true)
    .build();
  var rt = SpreadsheetApp.newRichTextValue()
    .setText('Lihat Foto')
    .setLinkUrl(url)
    .setTextStyle(style)
    .build();
  cell.setRichTextValue(rt);
}

/**
 * Jalankan fungsi ini 1x dari editor Apps Script (tombol Run) jika ingin
 * menormalkan ulang semua tab bulanan.
 */
function perbaikiSemuaSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var s = sheets[i];
    if (s.getLastRow() >= DATA_START_ROW && String(s.getRange(HEADER_ROW, COL.SALDO).getValue()) === 'Saldo') {
      normalizeMonthSheet_(s);
    }
  }
}

function findRowByClientId_(sheet, clientId) {
  var lastRow = sheet.getLastRow();
  if (lastRow < DATA_START_ROW) return -1;
  var ids = sheet.getRange(DATA_START_ROW, COL.SYNC_ID, lastRow - DATA_START_ROW + 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === clientId) {
      return DATA_START_ROW + i;
    }
  }
  return -1;
}

function deleteRowByClientId_(sheet, clientId) {
  var row = findRowByClientId_(sheet, clientId);
  if (row < DATA_START_ROW) return false;
  sheet.deleteRow(row);
  normalizeMonthSheet_(sheet);
  return true;
}

function readSheetSummary_(sheet) {
  var totalPengeluaran = Number(sheet.getRange('I3').getValue()) || 0;
  var totalPemasukan = Number(sheet.getRange('J3').getValue()) || 0;
  var saldo = Number(sheet.getRange('J2').getValue()) || (totalPemasukan - totalPengeluaran);
  var count = Math.max(0, sheet.getLastRow() - DATA_START_ROW + 1);
  return {
    totalPengeluaran: totalPengeluaran,
    totalPemasukan: totalPemasukan,
    saldo: saldo,
    count: count
  };
}

// ============================================================================
// GOOGLE DRIVE PHOTO UPLOAD
// ============================================================================

function getOrCreateRootPhotoFolder_() {
  var folders = DriveApp.getFoldersByName(CONFIG.PHOTO_ROOT_FOLDER);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(CONFIG.PHOTO_ROOT_FOLDER);
}

function getOrCreateSubFolder_(parent, name) {
  var folders = parent.getFoldersByName(name);
  if (folders.hasNext()) return folders.next();
  return parent.createFolder(name);
}

function savePhotoToDrive_(base64Input, dateInfo, tx) {
  var cleaned = String(base64Input);
  var mime = 'image/jpeg';
  var match = cleaned.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    mime = match[1];
    cleaned = match[2];
  }

  var ext = (mime.indexOf('png') >= 0) ? '.png' : '.jpg';
  var rootFolder = getOrCreateRootPhotoFolder_();
  var monthFolder = getOrCreateSubFolder_(rootFolder, dateInfo.monthKey + ' (' + dateInfo.sheetName + ')');

  var safeUraian = String(tx.uraian || 'nota')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .substring(0, 32) || 'nota';
  var safeBukti = String(tx.noBukti || '').replace(/[^a-zA-Z0-9_-]/g, '');
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HHmmss');
  var fileName = dateInfo.ymd.replace(/-/g, '') + (safeBukti ? '_B' + safeBukti : '') + '_' + safeUraian + '_' + stamp + ext;

  var bytes = Utilities.base64Decode(cleaned);
  var blob = Utilities.newBlob(bytes, mime, fileName);
  var file = monthFolder.createFile(blob);

  if (CONFIG.MAKE_PHOTO_LINK_VIEWABLE) {
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (ignore) {}
  }

  return {
    id: file.getId(),
    name: file.getName(),
    url: file.getUrl()
  };
}

// ============================================================================
// UTILITIES
// ============================================================================

function parseDateYmd_(ymd) {
  var s = String(ymd || '').trim();
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  var year, month, day;
  if (m) {
    year = parseInt(m[1], 10);
    month = parseInt(m[2], 10);
    day = parseInt(m[3], 10);
  } else {
    var now = new Date();
    year = now.getFullYear();
    month = now.getMonth() + 1;
    day = now.getDate();
  }
  var dateObj = new Date(year, month - 1, day, 12, 0, 0);
  var mm = (month < 10 ? '0' : '') + month;
  var dd = (day < 10 ? '0' : '') + day;
  return {
    year: year,
    month: month,
    day: day,
    ymd: year + '-' + mm + '-' + dd,
    monthKey: year + '-' + mm,
    sheetName: BULAN_SHORT[month - 1] + '-' + year,
    periodLabel: BULAN_LONG[month - 1] + ' ' + year,
    dateObj: dateObj
  };
}

function parseMonthKey_(monthKey) {
  var m = String(monthKey || '').match(/^(\d{4})-(\d{2})/);
  if (!m) return parseDateYmd_(formatDateYmd_(new Date()));
  return parseDateYmd_(m[1] + '-' + m[2] + '-01');
}

function formatDateYmd_(dateObj) {
  return Utilities.formatDate(dateObj, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function toPositiveNumberOrBlank_(val) {
  if (val === null || val === undefined || val === '') return '';
  var n = Number(val);
  return (!isNaN(n) && n > 0) ? n : '';
}

function toOptionalFloatOrBlank_(val) {
  if (val === null || val === undefined || String(val).trim() === '') return '';
  var n = Number(String(val).replace(/\s+/g, '').replace(',', '.'));
  return isNaN(n) ? String(val).trim() : n;
}

function extractHyperlinkUrl_(formula, displayValue) {
  if (formula) {
    var m = String(formula).match(/HYPERLINK\("([^"]+)"/i);
    if (m) return m[1];
  }
  var v = String(displayValue || '').trim();
  if (v.indexOf('http://') === 0 || v.indexOf('https://') === 0) return v;
  return '';
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
