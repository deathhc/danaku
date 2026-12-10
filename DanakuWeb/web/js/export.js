/**
 * Modul Export Excel (.xlsx), PNG, dan PDF untuk DANAKU (CV. MURIH MAKMUR) (100% Offline, tanpa CDN)
 * - Logo Resmi Tipografi CV. MURIH MAKMUR (Navy Eksekutif + Emas) tertanam pada Excel, PNG, dan PDF.
 * - Header banner Biru Navy Eksekutif #0F2440 + Logo + Total/Saldo Emas #F2D16B
 * - Bar ringkasan KPI 4 kolom + Tabel Biru Royal #1D4E89 + Baris TOTAL Ice #EBF2FA
 * - Blok Tanda Tangan Resmi (Mengetahui Pimpinan & Dibuat Oleh / Penanggung Jawab)
 */
(function (global) {
  'use strict';

  var BULAN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var BULAN_LONG = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  // 11 kolom format tabel transaksi (total lebar konten = 1520 px)
  var COLUMNS = [
    { key: 'noAkun',      label: 'NO AKUN',         w: 84,  align: 'center' },
    { key: 'tanggal',     label: 'TANGGAL',         w: 108, align: 'center' },
    { key: 'namaPetani',  label: 'NAMA PETANI',     w: 156, align: 'left'   },
    { key: 'blok',        label: 'BLOK',            w: 76,  align: 'center' },
    { key: 'luasanHa',    label: 'LUASAN (Ha)',     w: 94,  align: 'right'  },
    { key: 'noBukti',     label: 'NO. BUKTI',       w: 82,  align: 'center' },
    { key: 'uraian',      label: 'URAIAN',          w: 274, align: 'left'   },
    { key: 'akun',        label: 'AKUN',            w: 162, align: 'left'   },
    { key: 'pengeluaran', label: 'PENGELUARAN (D)', w: 158, align: 'right'  },
    { key: 'pemasukan',   label: 'PEMASUKAN (K)',   w: 158, align: 'right'  },
    { key: 'saldo',       label: 'SALDO',           w: 168, align: 'right'  }
  ];

  var PAGE_W = 1600;
  var PAD_X = 40;
  var PAD_TOP = 30;
  var BANNER_H = 114;
  var SUMMARY_H = 56;
  var TH_H = 42;
  var ROW_H = 35;
  var TOTAL_ROW_H = 42;
  var SIG_BLOCK_H = 175;
  var FOOTER_H = 36;

  var _logoPromise = null;

  function ensureReportLogoLoaded() {
    if (_logoPromise) return _logoPromise;
    _logoPromise = new Promise(function (resolve) {
      var b64 = global.REPORT_LOGO_PNG_B64 || '';
      if (!b64) {
        resolve(null);
        return;
      }
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = 'data:image/png;base64,' + b64;
    });
    return _logoPromise;
  }

  if (typeof Image !== 'undefined') {
    ensureReportLogoLoaded();
  }

  function fmtNum(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString('id-ID');
  }

  function fmtRp(n) {
    var v = Math.round(Number(n) || 0);
    return (v < 0 ? '-Rp ' : 'Rp ') + Math.abs(v).toLocaleString('id-ID');
  }

  function fmtDateShort(ymd) {
    var m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return ymd || '-';
    var mon = BULAN_SHORT[parseInt(m[2], 10) - 1] || m[2];
    return m[3] + '-' + mon + '-' + m[1].slice(2);
  }

  function fmtTodayLongId() {
    var d = new Date();
    return d.getDate() + ' ' + BULAN_LONG[d.getMonth()] + ' ' + d.getFullYear();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fitText(ctx, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text);
    if (!s) return '';
    if (ctx.measureText(s).width <= maxW) return s;
    var ell = '…';
    while (s.length > 1 && ctx.measureText(s + ell).width > maxW) {
      s = s.slice(0, -1);
    }
    return s + ell;
  }

  function drawOfficialLogo(ctx, logoImg, x, y, size) {
    if (logoImg) {
      ctx.save();
      ctx.drawImage(logoImg, x, y, size, size);
      ctx.restore();
      return;
    }
    ctx.save();
    roundRectPath(ctx, x, y, size, size, 16);
    ctx.fillStyle = '#0F2440';
    ctx.fill();
    ctx.strokeStyle = '#F2D16B';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#F2D16B';
    ctx.font = 'bold ' + Math.round(size * 0.16) + 'px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CV.', x + size / 2, y + size * 0.30);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 ' + Math.round(size * 0.21) + 'px "Segoe UI", Arial, sans-serif';
    ctx.fillText('MURIH', x + size / 2, y + size * 0.52);
    ctx.fillStyle = '#F2D16B';
    ctx.font = '900 ' + Math.round(size * 0.15) + 'px "Segoe UI", Arial, sans-serif';
    ctx.fillText('MAKMUR', x + size / 2, y + size * 0.72);
    ctx.restore();
  }

  function drawSignatureBlock(ctx, x0, tableW, yStart, signInfo) {
    var todayLabel = fmtTodayLongId();
    var locPrefix = signInfo.wilayah ? (signInfo.wilayah + ', ') : '';
    var pjName = signInfo.penanggungJawab || '';
    var pimpinanName = signInfo.pimpinan || '';

    var leftCenterX = x0 + 230;
    var rightCenterX = x0 + tableW - 230;

    ctx.strokeStyle = '#DCE2EC';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, yStart + 6);
    ctx.lineTo(x0 + tableW, yStart + 6);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // KIRI: Mengetahui (Pimpinan)
    ctx.fillStyle = '#4B5565';
    ctx.font = '14.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('Mengetahui,', leftCenterX, yStart + 36);
    ctx.fillStyle = '#0F2440';
    ctx.font = 'bold 14.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('Pimpinan ' + (signInfo.companyName || 'CV. MURIH MAKMUR'), leftCenterX, yStart + 58);

    ctx.strokeStyle = '#9AA8BC';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(leftCenterX - 135, yStart + 132);
    ctx.lineTo(leftCenterX + 135, yStart + 132);
    ctx.stroke();

    ctx.fillStyle = '#0F2440';
    ctx.font = 'bold 15.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText(pimpinanName ? pimpinanName : '( ________________________ )', leftCenterX, yStart + 148);

    // KANAN: Wilayah, Tanggal & Penanggung Jawab
    ctx.fillStyle = '#4B5565';
    ctx.font = '14.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText(locPrefix + todayLabel, rightCenterX, yStart + 36);
    ctx.fillStyle = '#0F2440';
    ctx.font = 'bold 14.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('Dibuat Oleh / Penanggung Jawab,', rightCenterX, yStart + 58);

    ctx.strokeStyle = '#9AA8BC';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rightCenterX - 135, yStart + 132);
    ctx.lineTo(rightCenterX + 135, yStart + 132);
    ctx.stroke();

    ctx.fillStyle = '#0F2440';
    ctx.font = 'bold 15.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText(pjName ? pjName : '( ________________________ )', rightCenterX, yStart + 148);
  }

  function drawLedgerCanvas(options) {
    var rows = options.rows || [];
    var companyName = options.companyName || 'CV. MURIH MAKMUR';
    var periodLabel = options.periodLabel || '-';
    var totalOut = Number(options.totalOut) || 0;
    var totalIn = Number(options.totalIn) || 0;
    var saldo = Number(options.saldo) || 0;
    var totalCount = options.totalCount !== undefined ? options.totalCount : rows.length;
    var pageIndex = options.pageIndex || 1;
    var totalPages = options.totalPages || 1;
    var showTotalRow = options.showTotalRow !== false;
    var showSignature = options.showSignature !== false;
    var signInfo = options.signInfo || {};
    var logoImg = options.logoImg || null;
    var fixedHeight = options.fixedHeight || 0;
    var signatureOnlyPage = !!options.signatureOnlyPage;

    var tableW = COLUMNS.reduce(function (acc, c) { return acc + c.w; }, 0);
    var bodyRowsH = signatureOnlyPage ? 0 : (TH_H + Math.max(1, rows.length) * ROW_H + (showTotalRow ? TOTAL_ROW_H : 0));
    var sigH = showSignature ? (SIG_BLOCK_H + 16) : 0;
    var computedH = PAD_TOP + BANNER_H + 14 + (signatureOnlyPage ? 0 : (SUMMARY_H + 14)) + bodyRowsH + sigH + FOOTER_H + 22;
    var canvasH = fixedHeight > computedH ? fixedHeight : computedH;

    var canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = canvasH;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, canvasH);

    var x0 = PAD_X;
    var y = PAD_TOP;

    // ===== 1. HEADER BANNER NAVY EKSEKUTIF (#0F2440) + AKSEN EMAS + LOGO =====
    roundRectPath(ctx, x0, y, tableW, BANNER_H, 16);
    ctx.fillStyle = '#0F2440';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 209, 107, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Logo Tipografi CV. MURIH MAKMUR di kiri
    drawOfficialLogo(ctx, logoImg, x0 + 20, y + 15, 84);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText(companyName.toUpperCase() + ' | LAPORAN TRANSAKSI HARIAN', x0 + 122, y + 37);

    var subParts = [
      'Aplikasi DANAKU',
      'Periode: ' + periodLabel,
      'Dicetak: ' + fmtTodayLongId()
    ];
    if (signInfo.wilayah) subParts.push('Wilayah: ' + signInfo.wilayah);
    if (signInfo.penanggungJawab) subParts.push('PJ: ' + signInfo.penanggungJawab);

    ctx.fillStyle = '#C8DCF2';
    ctx.font = '15px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText(fitText(ctx, subParts.join('   •   '), tableW - 445), x0 + 122, y + 74);

    // Kanan banner: Kotak TOTAL / SALDO Navy-Emas
    var saldoCardW = 286;
    var saldoCardX = x0 + tableW - saldoCardW - 22;
    roundRectPath(ctx, saldoCardX, y + 19, saldoCardW, 76, 12);
    ctx.fillStyle = '#1A355B';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 209, 107, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#C8DCF2';
    ctx.font = 'bold 13px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('TOTAL / SALDO AKHIR', saldoCardX + saldoCardW - 16, y + 39);

    ctx.fillStyle = '#F2D16B';
    ctx.font = 'bold 26px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText(fmtRp(saldo), saldoCardX + saldoCardW - 16, y + 71);

    y += BANNER_H + 14;

    if (!signatureOnlyPage) {
      // ===== 2. SUMMARY METRICS BAR =====
      var gap = 12;
      var cardW = (tableW - gap * 3) / 4;
      var metrics = [
        { label: 'Jumlah Transaksi',      val: totalCount + ' Data', bg: '#F4F5F8', bd: '#DCE2EC', color: '#0F2440' },
        { label: 'Total Pengeluaran (D)', val: fmtRp(totalOut),      bg: '#FEF3F2', bd: '#F5C2BE', color: '#B42318' },
        { label: 'Total Pemasukan (K)',   val: fmtRp(totalIn),       bg: '#EAF7F1', bd: '#B2DFCA', color: '#0F6A4A' },
        { label: 'Periode Laporan',       val: periodLabel,          bg: '#FEF6E7', bd: '#F3D49C', color: '#9A5612' }
      ];

      metrics.forEach(function (m, i) {
        var mx = x0 + i * (cardW + gap);
        roundRectPath(ctx, mx, y, cardW, SUMMARY_H, 10);
        ctx.fillStyle = m.bg;
        ctx.fill();
        ctx.strokeStyle = m.bd;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#4B5565';
        ctx.font = '600 12.5px "Segoe UI", Roboto, Arial, sans-serif';
        ctx.fillText(m.label, mx + 14, y + 19);

        ctx.fillStyle = m.color;
        ctx.font = 'bold 17px "Segoe UI", Roboto, Arial, sans-serif';
        ctx.fillText(fitText(ctx, m.val, cardW - 28), mx + 14, y + 40);
      });

      y += SUMMARY_H + 14;

      // ===== 3. HEADER TABEL BIRU ROYAL (#1D4E89) =====
      ctx.fillStyle = '#1D4E89';
      ctx.fillRect(x0, y, tableW, TH_H);

      ctx.strokeStyle = '#153C6B';
      ctx.lineWidth = 1;
      var cx = x0;
      ctx.font = 'bold 13.5px "Segoe UI", Roboto, Arial, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      COLUMNS.forEach(function (col) {
        ctx.fillText(col.label, cx + col.w / 2, y + TH_H / 2);
        ctx.strokeRect(cx + 0.5, y + 0.5, col.w, TH_H);
        cx += col.w;
      });

      // ===== 4. BARIS DATA =====
      y += TH_H;
      if (!rows.length) {
        ctx.fillStyle = '#F9FAFC';
        ctx.fillRect(x0, y, tableW, ROW_H);
        ctx.strokeStyle = '#DCE2EC';
        ctx.strokeRect(x0 + 0.5, y + 0.5, tableW, ROW_H);
        ctx.fillStyle = '#4B5565';
        ctx.font = 'italic 14.5px "Segoe UI", Roboto, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Belum ada transaksi pada periode ini.', x0 + tableW / 2, y + ROW_H / 2);
        y += ROW_H;
      } else {
        rows.forEach(function (r, idx) {
          ctx.fillStyle = (idx % 2 === 1) ? '#F4F7FC' : '#FFFFFF';
          ctx.fillRect(x0, y, tableW, ROW_H);

          var cellX = x0;
          COLUMNS.forEach(function (col) {
            ctx.strokeStyle = '#DCE2EC';
            ctx.lineWidth = 1;
            ctx.strokeRect(cellX + 0.5, y + 0.5, col.w, ROW_H);

            var val = '';
            var color = '#111827';
            var isBold = false;

            if (col.key === 'tanggal') {
              val = fmtDateShort(r.tanggal);
            } else if (col.key === 'pengeluaran') {
              val = r.pengeluaran > 0 ? fmtNum(r.pengeluaran) : '';
              color = '#B42318';
              isBold = r.pengeluaran > 0;
            } else if (col.key === 'pemasukan') {
              val = r.pemasukan > 0 ? fmtNum(r.pemasukan) : '';
              color = '#0F6A4A';
              isBold = r.pemasukan > 0;
            } else if (col.key === 'saldo') {
              val = fmtNum(r.runningSaldo);
              color = '#0F2440';
              isBold = true;
            } else {
              val = r[col.key] !== undefined && r[col.key] !== null ? String(r[col.key]) : '';
            }

            ctx.fillStyle = color;
            ctx.font = (isBold ? 'bold ' : '') + '14px "Segoe UI", Roboto, Arial, sans-serif';
            var pad = 10;
            var txt = fitText(ctx, val, col.w - pad * 2);

            if (col.align === 'center') {
              ctx.textAlign = 'center';
              ctx.fillText(txt, cellX + col.w / 2, y + ROW_H / 2);
            } else if (col.align === 'right') {
              ctx.textAlign = 'right';
              ctx.fillText(txt, cellX + col.w - pad, y + ROW_H / 2);
            } else {
              ctx.textAlign = 'left';
              ctx.fillText(txt, cellX + pad, y + ROW_H / 2);
            }

            cellX += col.w;
          });

          y += ROW_H;
        });
      }

      // ===== 5. BARIS TOTAL ICE NAVY =====
      if (showTotalRow) {
        ctx.fillStyle = '#EBF2FA';
        ctx.fillRect(x0, y, tableW, TOTAL_ROW_H);
        ctx.strokeStyle = '#C2D6EC';
        ctx.lineWidth = 1.2;

        var leftSpanW = tableW - (158 + 158 + 168);
        ctx.strokeRect(x0 + 0.5, y + 0.5, leftSpanW, TOTAL_ROW_H);
        ctx.fillStyle = '#0F2440';
        ctx.font = 'bold 14.5px "Segoe UI", Roboto, Arial, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('TOTAL (' + totalCount + ' Transaksi)', x0 + leftSpanW - 14, y + TOTAL_ROW_H / 2);

        var colIX = x0 + leftSpanW;
        ctx.strokeRect(colIX + 0.5, y + 0.5, 158, TOTAL_ROW_H);
        ctx.fillStyle = '#B42318';
        ctx.fillText(fmtNum(totalOut), colIX + 158 - 10, y + TOTAL_ROW_H / 2);

        var colJX = colIX + 158;
        ctx.strokeRect(colJX + 0.5, y + 0.5, 158, TOTAL_ROW_H);
        ctx.fillStyle = '#0F6A4A';
        ctx.fillText(fmtNum(totalIn), colJX + 158 - 10, y + TOTAL_ROW_H / 2);

        var colKX = colJX + 158;
        ctx.strokeRect(colKX + 0.5, y + 0.5, 168, TOTAL_ROW_H);
        ctx.fillStyle = '#0F2440';
        ctx.fillText(fmtNum(saldo), colKX + 168 - 10, y + TOTAL_ROW_H / 2);

        y += TOTAL_ROW_H;
      }
    }

    // ===== 6. BLOK TANDA TANGAN =====
    if (showSignature) {
      drawSignatureBlock(ctx, x0, tableW, y + 14, Object.assign({ companyName: companyName }, signInfo));
    }

    // ===== 7. FOOTER =====
    var footerY = canvasH - 18;
    var printedAt = new Date().toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    ctx.font = '12.5px "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillStyle = '#6B7688';
    ctx.textAlign = 'left';
    ctx.fillText('DANAKU • ' + companyName + ' • ' + printedAt, x0, footerY);

    ctx.textAlign = 'right';
    var pageTxt = totalPages > 1
      ? ('Halaman ' + pageIndex + ' dari ' + totalPages)
      : ('Total ' + totalCount + ' transaksi');
    ctx.fillText(pageTxt, x0 + tableW, footerY);

    return canvas;
  }

  // ==================== UTILITAS BINARY / ZIP / XLSX / PDF ====================
  function base64ToUint8Array(b64) {
    var bin = atob(b64);
    var len = bin.length;
    var out = new Uint8Array(len);
    for (var i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function uint8ArrayToBase64(bytes) {
    var chunkSize = 0x8000;
    var parts = [];
    for (var i = 0; i < bytes.length; i += chunkSize) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize)));
    }
    return btoa(parts.join(''));
  }

  function strBytes(str) {
    var out = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    var s = unescape(encodeURIComponent(str));
    return strBytes(s);
  }

  // Tabel CRC-32 standar IEEE 802.3 untuk ZIP / XLSX
  var CRC_TABLE = (function () {
    var tbl = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[n] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function buildZipStore(entries) {
    var localParts = [];
    var centralParts = [];
    var offset = 0;

    entries.forEach(function (entry) {
      var nameBytes = utf8Bytes(entry.name);
      var data = entry.data;
      var crc = crc32(data);
      var size = data.length;

      var lfh = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(lfh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lfh.set(nameBytes, 30);

      localParts.push(lfh, data);

      var cdh = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(cdh.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cdh.set(nameBytes, 46);
      centralParts.push(cdh);

      offset += lfh.length + size;
    });

    var cdOffset = offset;
    var cdSize = 0;
    centralParts.forEach(function (p) { cdSize += p.length; });

    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdOffset, true);
    ev.setUint16(20, 0, true);

    var totalLen = cdOffset + cdSize + eocd.length;
    var out = new Uint8Array(totalLen);
    var pos = 0;
    localParts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    centralParts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    out.set(eocd, pos);
    return out;
  }

  function xmlEsc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colLetter(idx1) {
    var n = idx1;
    var s = '';
    while (n > 0) {
      var r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function cellStr(colIdx, rowNum, val, styleId) {
    var ref = colLetter(colIdx) + rowNum;
    return '<c r="' + ref + '" s="' + styleId + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(val) + '</t></is></c>';
  }

  function cellNum(colIdx, rowNum, numVal, styleId) {
    var ref = colLetter(colIdx) + rowNum;
    if (numVal === '' || numVal === null || numVal === undefined || isNaN(Number(numVal))) {
      return '<c r="' + ref + '" s="' + styleId + '"/>';
    }
    return '<c r="' + ref + '" s="' + styleId + '"><v>' + Number(numVal) + '</v></c>';
  }

  function cellFormula(colIdx, rowNum, formula, styleId) {
    var ref = colLetter(colIdx) + rowNum;
    return '<c r="' + ref + '" s="' + styleId + '"><f>' + xmlEsc(formula) + '</f></c>';
  }

  function cellBlank(colIdx, rowNum, styleId) {
    return '<c r="' + colLetter(colIdx) + rowNum + '" s="' + styleId + '"/>';
  }

  /**
   * Builder Excel (.xlsx) Asli dengan Logo Resmi CV. MURIH MAKMUR + Tema Navy Eksekutif + Rumus + Tanda Tangan
   */
  function buildXlsxWithLogo(ledger, meta, companyName, signInfo, logoBytes) {
    var rows = ledger.rows || [];
    var hasLogo = !!(logoBytes && logoBytes.length > 0);
    var safeSheetName = String((meta && meta.sheetName) || 'Laporan')
      .replace(/[\\/?*\[\]:]/g, '-')
      .slice(0, 31) || 'Laporan';

    var todayLabel = fmtTodayLongId();
    var locPrefix = signInfo.wilayah ? (signInfo.wilayah + ', ') : '';
    var pjName = signInfo.penanggungJawab || '';
    var pimpinanName = signInfo.pimpinan || '';

    var subParts = [
      'DANAKU',
      'Periode: ' + (meta.label || '-'),
      'Dicetak: ' + todayLabel
    ];
    if (signInfo.wilayah) subParts.push('Wilayah: ' + signInfo.wilayah);
    if (pjName) subParts.push('PJ: ' + pjName);

    var dataStartRow = 6;
    var dataEndRow = rows.length > 0 ? (dataStartRow + rows.length - 1) : dataStartRow;
    var totalRow = dataEndRow + 1;
    var sigStartRow = totalRow + 2;

    var sheetRowsXml = [];
    var merges = [];

    // Baris 1..3: Banner Kop Navy Eksekutif (#0F2440) + ruang logo di A1:A3
    var r1 = [cellBlank(1, 1, 3), cellStr(2, 1, companyName.toUpperCase() + ' | LAPORAN TRANSAKSI HARIAN', 1)];
    for (var c = 3; c <= 8; c++) r1.push(cellBlank(c, 1, 1));
    r1.push(cellStr(9, 1, 'TOTAL / SALDO AKHIR', 4), cellBlank(10, 1, 4), cellBlank(11, 1, 4));
    sheetRowsXml.push('<row r="1" ht="28" customHeight="1">' + r1.join('') + '</row>');

    var r2 = [cellBlank(1, 2, 3), cellStr(2, 2, subParts.join('  •  '), 2)];
    for (var c2 = 3; c2 <= 8; c2++) r2.push(cellBlank(c2, 2, 2));
    r2.push(cellFormula(9, 2, 'J' + totalRow + '-I' + totalRow, 5), cellBlank(10, 2, 5), cellBlank(11, 2, 5));
    sheetRowsXml.push('<row r="2" ht="28" customHeight="1">' + r2.join('') + '</row>');

    var r3 = [cellBlank(1, 3, 3), cellStr(2, 3, 'PERIODE: ' + String(meta.label || '-').toUpperCase(), 2)];
    for (var c3 = 3; c3 <= 8; c3++) r3.push(cellBlank(c3, 3, 2));
    r3.push(
      cellFormula(9, 3, 'SUM(I' + dataStartRow + ':I' + dataEndRow + ')', 6),
      cellFormula(10, 3, 'SUM(J' + dataStartRow + ':J' + dataEndRow + ')', 6),
      cellBlank(11, 3, 3)
    );
    sheetRowsXml.push('<row r="3" ht="24" customHeight="1">' + r3.join('') + '</row>');

    merges.push('A1:A3', 'B1:H1', 'B2:H2', 'B3:H3', 'I1:K1', 'I2:K2');

    // Baris 4: Spasi tipis
    sheetRowsXml.push('<row r="4" ht="8" customHeight="1"></row>');

    // Baris 5: Header Kolom Biru Royal (#1D4E89, style 7)
    var headerCells = COLUMNS.map(function (col, idx) {
      return cellStr(idx + 1, 5, col.label, 7);
    });
    sheetRowsXml.push('<row r="5" ht="28" customHeight="1">' + headerCells.join('') + '</row>');

    // Baris 6..N: Data Transaksi
    if (!rows.length) {
      var emptyRow = [cellStr(1, dataStartRow, 'Belum ada transaksi pada periode ini.', 8)];
      for (var ec = 2; ec <= 11; ec++) emptyRow.push(cellBlank(ec, dataStartRow, 8));
      sheetRowsXml.push('<row r="' + dataStartRow + '" ht="24" customHeight="1">' + emptyRow.join('') + '</row>');
      merges.push('A' + dataStartRow + ':K' + dataStartRow);
    } else {
      rows.forEach(function (r, idx) {
        var rn = dataStartRow + idx;
        var base = (idx % 2 === 1) ? 14 : 8;
        var luasanNum = (r.luasanHa !== '' && r.luasanHa !== null && r.luasanHa !== undefined && !isNaN(Number(String(r.luasanHa).replace(',', '.'))))
          ? Number(String(r.luasanHa).replace(',', '.'))
          : '';
        var saldoFormula = (idx === 0)
          ? ('N(J' + rn + ')-N(I' + rn + ')')
          : ('N(K' + (rn - 1) + ')+N(J' + rn + ')-N(I' + rn + ')');

        var cells = [
          cellStr(1, rn, r.noAkun || '', base),
          cellStr(2, rn, fmtDateShort(r.tanggal), base),
          cellStr(3, rn, r.namaPetani || '', base + 1),
          cellStr(4, rn, r.blok || '', base),
          luasanNum === '' ? cellStr(5, rn, r.luasanHa || '', base + 2) : cellNum(5, rn, luasanNum, base + 2),
          cellStr(6, rn, r.noBukti || '', base),
          cellStr(7, rn, r.uraian || '', base + 1),
          cellStr(8, rn, r.akun || '', base + 1),
          r.pengeluaran > 0 ? cellNum(9, rn, r.pengeluaran, base + 3) : cellBlank(9, rn, base + 3),
          r.pemasukan > 0 ? cellNum(10, rn, r.pemasukan, base + 4) : cellBlank(10, rn, base + 4),
          cellFormula(11, rn, saldoFormula, base + 5)
        ];
        sheetRowsXml.push('<row r="' + rn + '" ht="22" customHeight="1">' + cells.join('') + '</row>');
      });
    }

    // Baris TOTAL (Ice #EBF2FA): 20=labelRight, 21=totalOut, 22=totalIn, 26=totalSaldoNavy
    var totCells = [cellStr(1, totalRow, 'TOTAL (' + rows.length + ' Transaksi)', 20)];
    for (var tc = 2; tc <= 8; tc++) totCells.push(cellBlank(tc, totalRow, 20));
    totCells.push(
      cellFormula(9, totalRow, 'SUM(I' + dataStartRow + ':I' + dataEndRow + ')', 21),
      cellFormula(10, totalRow, 'SUM(J' + dataStartRow + ':J' + dataEndRow + ')', 22),
      cellFormula(11, totalRow, 'J' + totalRow + '-I' + totalRow, 26)
    );
    sheetRowsXml.push('<row r="' + totalRow + '" ht="26" customHeight="1">' + totCells.join('') + '</row>');
    merges.push('A' + totalRow + ':H' + totalRow);

    // Blok Tanda Tangan Resmi (kiri B:D, kanan I:K)
    var sr1 = sigStartRow;
    var sr2 = sigStartRow + 1;
    var srName = sigStartRow + 5;

    sheetRowsXml.push(
      '<row r="' + sr1 + '" ht="20" customHeight="1">' +
        cellStr(2, sr1, 'Mengetahui,', 23) +
        cellStr(9, sr1, locPrefix + todayLabel, 23) +
      '</row>'
    );
    sheetRowsXml.push(
      '<row r="' + sr2 + '" ht="20" customHeight="1">' +
        cellStr(2, sr2, 'Pimpinan ' + companyName, 24) +
        cellStr(9, sr2, 'Dibuat Oleh / Penanggung Jawab,', 24) +
      '</row>'
    );
    sheetRowsXml.push('<row r="' + (sr2 + 1) + '" ht="18" customHeight="1"></row>');
    sheetRowsXml.push('<row r="' + (sr2 + 2) + '" ht="18" customHeight="1"></row>');
    sheetRowsXml.push('<row r="' + (sr2 + 3) + '" ht="18" customHeight="1"></row>');
    sheetRowsXml.push(
      '<row r="' + srName + '" ht="22" customHeight="1">' +
        cellStr(2, srName, pimpinanName ? pimpinanName : '( ________________________ )', 25) +
        cellStr(9, srName, pjName ? pjName : '( ________________________ )', 25) +
      '</row>'
    );
    merges.push(
      'B' + sr1 + ':D' + sr1, 'I' + sr1 + ':K' + sr1,
      'B' + sr2 + ':D' + sr2, 'I' + sr2 + ':K' + sr2,
      'B' + srName + ':D' + srName, 'I' + srName + ':K' + srName
    );

    var colWidths = [13.5, 13, 21, 10, 12.5, 11, 32, 21, 18, 18, 19];
    var colsXml = colWidths.map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }).join('');

    var sheetXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
        '<sheetFormatPr defaultRowHeight="20"/>' +
        '<cols>' + colsXml + '</cols>' +
        '<sheetData>' + sheetRowsXml.join('') + '</sheetData>' +
        '<mergeCells count="' + merges.length + '">' +
          merges.map(function (ref) { return '<mergeCell ref="' + ref + '"/>'; }).join('') +
        '</mergeCells>' +
        '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
        '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
        (hasLogo ? '<drawing r:id="rId1"/>' : '') +
      '</worksheet>';

    var stylesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<numFmts count="2">' +
          '<numFmt numFmtId="164" formatCode="#,##0"/>' +
          '<numFmt numFmtId="165" formatCode="#,##0.##"/>' +
        '</numFmts>' +
        '<fonts count="10">' +
          '<font><sz val="10"/><color rgb="FF111827"/><name val="Calibri"/></font>' +                      // 0 normal
          '<font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +                 // 1 banner title
          '<font><sz val="10"/><color rgb="FFC8DCF2"/><name val="Calibri"/></font>' +                     // 2 banner sub
          '<font><b/><sz val="10"/><color rgb="FFC8DCF2"/><name val="Calibri"/></font>' +                 // 3 saldo lbl
          '<font><b/><sz val="13"/><color rgb="FF0F2440"/><name val="Calibri"/></font>' +                 // 4 saldo val gold
          '<font><b/><sz val="10"/><color rgb="FFF2D16B"/><name val="Calibri"/></font>' +                 // 5 banner gold num
          '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +                 // 6 table header
          '<font><b/><sz val="10"/><color rgb="FFB42318"/><name val="Calibri"/></font>' +                 // 7 crimson bold
          '<font><b/><sz val="10"/><color rgb="FF0F6A4A"/><name val="Calibri"/></font>' +                 // 8 emerald bold
          '<font><b/><sz val="10"/><color rgb="FF0F2440"/><name val="Calibri"/></font>' +                 // 9 navy bold
        '</fonts>' +
        '<fills count="9">' +
          '<fill><patternFill patternType="none"/></fill>' +                                              // 0
          '<fill><patternFill patternType="gray125"/></fill>' +                                           // 1
          '<fill><patternFill patternType="solid"><fgColor rgb="FF0F2440"/></patternFill></fill>' +       // 2 navy
          '<fill><patternFill patternType="solid"><fgColor rgb="FF1A355B"/></patternFill></fill>' +       // 3 navy pill
          '<fill><patternFill patternType="solid"><fgColor rgb="FFF2D16B"/></patternFill></fill>' +       // 4 gold
          '<fill><patternFill patternType="solid"><fgColor rgb="FF1D4E89"/></patternFill></fill>' +       // 5 royal header
          '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill>' +       // 6 white
          '<fill><patternFill patternType="solid"><fgColor rgb="FFF4F7FC"/></patternFill></fill>' +       // 7 ice zebra
          '<fill><patternFill patternType="solid"><fgColor rgb="FFEBF2FA"/></patternFill></fill>' +       // 8 ice total
        '</fills>' +
        '<borders count="4">' +
          '<border><left/><right/><top/><bottom/><diagonal/></border>' +                                  // 0 none
          '<border>' +                                                                                    // 1 header border
            '<left style="thin"><color rgb="FF153C6B"/></left><right style="thin"><color rgb="FF153C6B"/></right>' +
            '<top style="thin"><color rgb="FF153C6B"/></top><bottom style="thin"><color rgb="FF153C6B"/></bottom><diagonal/>' +
          '</border>' +
          '<border>' +                                                                                    // 2 data border
            '<left style="thin"><color rgb="FFDCE2EC"/></left><right style="thin"><color rgb="FFDCE2EC"/></right>' +
            '<top style="thin"><color rgb="FFDCE2EC"/></top><bottom style="thin"><color rgb="FFDCE2EC"/></bottom><diagonal/>' +
          '</border>' +
          '<border>' +                                                                                    // 3 total border
            '<left style="thin"><color rgb="FFC2D6EC"/></left><right style="thin"><color rgb="FFC2D6EC"/></right>' +
            '<top style="medium"><color rgb="FF1D4E89"/></top><bottom style="medium"><color rgb="FF1D4E89"/></bottom><diagonal/>' +
          '</border>' +
        '</borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="27">' +
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +                                                                                             // 0 default
          '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +     // 1 banner title
          '<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +     // 2 banner sub
          '<xf numFmtId="0" fontId="0" fillId="2" borderId="0" xfId="0" applyFill="1"/>' +                                                                               // 3 banner bg
          '<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +   // 4 saldo lbl
          '<xf numFmtId="164" fontId="4" fillId="4" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 5 saldo gold
          '<xf numFmtId="164" fontId="5" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 6 banner gold num
          '<xf numFmtId="0" fontId="6" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' + // 7 table header
          // Even rows (white fill 6, border 2)
          '<xf numFmtId="0" fontId="0" fillId="6" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +                     // 8 center
          '<xf numFmtId="0" fontId="0" fillId="6" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +                       // 9 left
          '<xf numFmtId="165" fontId="0" fillId="6" borderId="2" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 10 luasan
          '<xf numFmtId="164" fontId="7" fillId="6" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 11 out
          '<xf numFmtId="164" fontId="8" fillId="6" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 12 in
          '<xf numFmtId="164" fontId="9" fillId="6" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 13 saldo
          // Odd rows (ice zebra fill 7, border 2)
          '<xf numFmtId="0" fontId="0" fillId="7" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +                     // 14 center
          '<xf numFmtId="0" fontId="0" fillId="7" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +                       // 15 left
          '<xf numFmtId="165" fontId="0" fillId="7" borderId="2" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 16 luasan
          '<xf numFmtId="164" fontId="7" fillId="7" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 17 out
          '<xf numFmtId="164" fontId="8" fillId="7" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 18 in
          '<xf numFmtId="164" fontId="9" fillId="7" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 19 saldo
          // Total row (ice fill 8, border 3)
          '<xf numFmtId="0" fontId="9" fillId="8" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +        // 20 total lbl
          '<xf numFmtId="164" fontId="7" fillId="8" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 21 total out
          '<xf numFmtId="164" fontId="8" fillId="8" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 22 total in
          // Signature styles
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +                                                   // 23 sig muted
          '<xf numFmtId="0" fontId="9" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +                                     // 24 sig bold
          '<xf numFmtId="0" fontId="9" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +                                     // 25 sig name
          // Total saldo (navy bold on ice)
          '<xf numFmtId="164" fontId="9" fillId="8" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' + // 26 total saldo
        '</cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>';

    var contentTypesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        (hasLogo ? '<Default Extension="png" ContentType="image/png"/>' : '') +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        (hasLogo ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : '') +
      '</Types>';

    var rootRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    var workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="' + xmlEsc(safeSheetName) + '" sheetId="1" r:id="rId1"/></sheets>' +
      '</workbook>';

    var workbookRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    var zipEntries = [
      { name: '[Content_Types].xml', data: utf8Bytes(contentTypesXml) },
      { name: '_rels/.rels', data: utf8Bytes(rootRelsXml) },
      { name: 'xl/workbook.xml', data: utf8Bytes(workbookXml) },
      { name: 'xl/_rels/workbook.xml.rels', data: utf8Bytes(workbookRelsXml) },
      { name: 'xl/styles.xml', data: utf8Bytes(stylesXml) },
      { name: 'xl/worksheets/sheet1.xml', data: utf8Bytes(sheetXml) }
    ];

    if (hasLogo) {
      var sheetRelsXml =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>' +
        '</Relationships>';

      var drawingXml =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          '<xdr:oneCellAnchor>' +
            '<xdr:from><xdr:col>0</xdr:col><xdr:colOff>114300</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>66675</xdr:rowOff></xdr:from>' +
            '<xdr:ext cx="762000" cy="762000"/>' +
            '<xdr:pic>' +
              '<xdr:nvPicPr>' +
                '<xdr:cNvPr id="2" name="Logo CV Murih Makmur"/>' +
                '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr>' +
              '</xdr:nvPicPr>' +
              '<xdr:blipFill>' +
                '<a:blip r:embed="rId1"/>' +
                '<a:stretch><a:fillRect/></a:stretch>' +
              '</xdr:blipFill>' +
              '<xdr:spPr>' +
                '<a:xfrm><a:off x="0" y="0"/><a:ext cx="762000" cy="762000"/></a:xfrm>' +
                '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
              '</xdr:spPr>' +
            '</xdr:pic>' +
            '<xdr:clientData/>' +
          '</xdr:oneCellAnchor>' +
        '</xdr:wsDr>';

      var drawingRelsXml =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.png"/>' +
        '</Relationships>';

      zipEntries.push(
        { name: 'xl/worksheets/_rels/sheet1.xml.rels', data: utf8Bytes(sheetRelsXml) },
        { name: 'xl/drawings/drawing1.xml', data: utf8Bytes(drawingXml) },
        { name: 'xl/drawings/_rels/drawing1.xml.rels', data: utf8Bytes(drawingRelsXml) },
        { name: 'xl/media/logo.png', data: logoBytes }
      );
    }

    return buildZipStore(zipEntries);
  }

  // ==================== BUILDER PDF 1.4 MURNI ====================
  function buildPdfFromJpegPages(jpegPages) {
    var PT_W = 841.89;
    var PT_H = 595.28;

    var pageCount = jpegPages.length;
    var totalObjects = 2 + pageCount * 3;
    var pageObjIds = [];
    for (var p = 0; p < pageCount; p++) pageObjIds.push(5 + p * 3);

    var chunks = [];
    var offset = 0;
    var offsets = new Array(totalObjects + 1);

    function pushBytes(arr) {
      chunks.push(arr);
      offset += arr.length;
    }

    function pushStr(s) {
      pushBytes(strBytes(s));
    }

    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    offsets[1] = offset;
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    offsets[2] = offset;
    pushStr('2 0 obj\n<< /Type /Pages /Kids [' + pageObjIds.map(function (id) { return id + ' 0 R'; }).join(' ') + '] /Count ' + pageCount + ' >>\nendobj\n');

    for (var i = 0; i < pageCount; i++) {
      var pg = jpegPages[i];
      var imgId = 3 + i * 3;
      var cntId = 4 + i * 3;
      var pageId = 5 + i * 3;

      offsets[imgId] = offset;
      pushStr(
        imgId + ' 0 obj\n' +
        '<< /Type /XObject /Subtype /Image /Width ' + pg.width + ' /Height ' + pg.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + pg.bytes.length + ' >>\nstream\n'
      );
      pushBytes(pg.bytes);
      pushStr('\nendstream\nendobj\n');

      var drawCmd = 'q\n' + PT_W.toFixed(2) + ' 0 0 ' + PT_H.toFixed(2) + ' 0 0 cm\n/Im0 Do\nQ\n';
      var drawBytes = strBytes(drawCmd);
      offsets[cntId] = offset;
      pushStr(cntId + ' 0 obj\n<< /Length ' + drawBytes.length + ' >>\nstream\n');
      pushBytes(drawBytes);
      pushStr('endstream\nendobj\n');

      offsets[pageId] = offset;
      pushStr(
        pageId + ' 0 obj\n' +
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PT_W.toFixed(2) + ' ' + PT_H.toFixed(2) + ']' +
        ' /Resources << /XObject << /Im0 ' + imgId + ' 0 R >> >> /Contents ' + cntId + ' 0 R >>\nendobj\n'
      );
    }

    var xrefOffset = offset;
    pushStr('xref\n0 ' + (totalObjects + 1) + '\n');
    pushStr('0000000000 65535 f \n');
    for (var o = 1; o <= totalObjects; o++) {
      var offStr = String(offsets[o]).padStart(10, '0');
      pushStr(offStr + ' 00000 n \n');
    }

    pushStr(
      'trailer\n<< /Size ' + (totalObjects + 1) + ' /Root 1 0 R >>\n' +
      'startxref\n' + xrefOffset + '\n%%EOF\n'
    );

    var merged = new Uint8Array(offset);
    var pos = 0;
    for (var c = 0; c < chunks.length; c++) {
      merged.set(chunks[c], pos);
      pos += chunks[c].length;
    }
    return merged;
  }

  function deliverBinaryFile(filename, mimeType, bytes) {
    if (global.AndroidBridge && typeof global.AndroidBridge.shareBase64File === 'function') {
      var b64 = uint8ArrayToBase64(bytes);
      global.AndroidBridge.shareBase64File(filename, mimeType, b64);
      return;
    }

    var blob = new Blob([bytes], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function exportExcel(ledger, meta, companyName, signInfo) {
    var logoBytes = global.REPORT_LOGO_PNG_B64 ? base64ToUint8Array(global.REPORT_LOGO_PNG_B64) : null;
    var xlsxBytes = buildXlsxWithLogo(ledger, meta, companyName, signInfo || {}, logoBytes);
    var filename = 'DANAKU_Laporan_' + meta.sheetName + '.xlsx';
    deliverBinaryFile(filename, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsxBytes);
    return Promise.resolve(filename);
  }

  function exportPng(ledger, meta, companyName, signInfo) {
    return ensureReportLogoLoaded().then(function (logoImg) {
      var canvas = drawLedgerCanvas({
        rows: ledger.rows,
        companyName: companyName,
        periodLabel: meta.label,
        totalOut: ledger.totalOut,
        totalIn: ledger.totalIn,
        saldo: ledger.saldo,
        totalCount: ledger.rows.length,
        pageIndex: 1,
        totalPages: 1,
        showTotalRow: true,
        showSignature: true,
        signInfo: signInfo || {},
        logoImg: logoImg
      });

      var dataUrl = canvas.toDataURL('image/png');
      var b64 = dataUrl.split(',')[1];
      var bytes = base64ToUint8Array(b64);
      var filename = 'DANAKU_Laporan_' + meta.sheetName + '.png';
      deliverBinaryFile(filename, 'image/png', bytes);
      return filename;
    });
  }

  function exportPdf(ledger, meta, companyName, signInfo) {
    return ensureReportLogoLoaded().then(function (logoImg) {
      var A4_H = 1131;
      var ROWS_FULL_PAGE = 21;
      var ROWS_WITH_SIG = 15;
      var allRows = ledger.rows || [];
      var pageSpecs = [];

      if (!allRows.length) {
        pageSpecs.push({ rows: [], showTotalRow: true, showSignature: true, signatureOnlyPage: false });
      } else {
        var pos = 0;
        while (pos < allRows.length) {
          var remaining = allRows.length - pos;
          if (remaining <= ROWS_WITH_SIG) {
            pageSpecs.push({
              rows: allRows.slice(pos),
              showTotalRow: true,
              showSignature: true,
              signatureOnlyPage: false
            });
            pos = allRows.length;
          } else if (remaining <= ROWS_FULL_PAGE) {
            pageSpecs.push({
              rows: allRows.slice(pos),
              showTotalRow: true,
              showSignature: false,
              signatureOnlyPage: false
            });
            pageSpecs.push({
              rows: [],
              showTotalRow: false,
              showSignature: true,
              signatureOnlyPage: true
            });
            pos = allRows.length;
          } else {
            pageSpecs.push({
              rows: allRows.slice(pos, pos + ROWS_FULL_PAGE),
              showTotalRow: false,
              showSignature: false,
              signatureOnlyPage: false
            });
            pos += ROWS_FULL_PAGE;
          }
        }
      }

      var jpegPages = pageSpecs.map(function (spec, idx) {
        var canvas = drawLedgerCanvas({
          rows: spec.rows,
          companyName: companyName,
          periodLabel: meta.label,
          totalOut: ledger.totalOut,
          totalIn: ledger.totalIn,
          saldo: ledger.saldo,
          totalCount: allRows.length,
          pageIndex: idx + 1,
          totalPages: pageSpecs.length,
          showTotalRow: spec.showTotalRow,
          showSignature: spec.showSignature,
          signatureOnlyPage: spec.signatureOnlyPage,
          signInfo: signInfo || {},
          logoImg: logoImg,
          fixedHeight: A4_H
        });
        var jpgDataUrl = canvas.toDataURL('image/jpeg', 0.92);
        var b64 = jpgDataUrl.split(',')[1];
        return {
          width: canvas.width,
          height: canvas.height,
          bytes: base64ToUint8Array(b64)
        };
      });

      var pdfBytes = buildPdfFromJpegPages(jpegPages);
      var filename = 'DANAKU_Laporan_' + meta.sheetName + '.pdf';
      deliverBinaryFile(filename, 'application/pdf', pdfBytes);
      return filename;
    });
  }

  global.KasExport = {
    exportExcel: exportExcel,
    exportPng: exportPng,
    exportPdf: exportPdf,
    _buildXlsxWithLogo: buildXlsxWithLogo,
    _buildPdfFromJpegPages: buildPdfFromJpegPages
  };
})(window);
