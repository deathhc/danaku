/**
 * Controller Aplikasi Mobile DANAKU (CV. MURIH MAKMUR)
 */
(function () {
  'use strict';

  var BULAN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var BULAN_LONG = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  var THEME_STORAGE_KEY = 'danaku_theme_pref';

  var state = {
    activeTab: 'input',
    jenis: 'pengeluaran',
    editingClientId: null,
    editingPrevSheet: '',
    photoDataUrl: '',
    photoUrl: '',
    currentMonthKey: getTodayYmd().slice(0, 7),
    filterType: 'all',
    searchQuery: '',
    viewMode: 'card',
    isLoadingHistory: true,
    historyError: '',
    settings: null,
    masterAkun: [],
    transactions: [],
    lastFocusedEl: null,
    theme: 'light',
    updateState: {
      checking: false,
      downloading: false,
      info: null,
      downloadedBytes: 0,
      totalBytes: 0,
      percent: 0,
      apkReady: false,
      needsPermission: false,
      error: '',
      checkedAt: ''
    }
  };

  var _toastTimer = null;

  function $(id) { return document.getElementById(id); }

  function getTodayYmd() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function formatNumberId(n) {
    var num = Math.round(Number(n) || 0);
    return num.toLocaleString('id-ID');
  }

  function formatRp(n) {
    var num = Math.round(Number(n) || 0);
    var sign = num < 0 ? '-' : '';
    return sign + 'Rp ' + Math.abs(num).toLocaleString('id-ID');
  }

  function formatMb(bytes) {
    var n = Number(bytes) || 0;
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function parseRupiahInput(str) {
    var digits = String(str || '').replace(/[^0-9]/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }

  function formatShortDate(ymd) {
    var m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return ymd || '-';
    var yy = m[1].slice(2);
    var mon = BULAN_SHORT[parseInt(m[2], 10) - 1] || m[2];
    return m[3] + '-' + mon + '-' + yy;
  }

  function formatMonthMeta(monthKey) {
    var m = String(monthKey || '').match(/^(\d{4})-(\d{2})/);
    if (!m) return { label: monthKey, sheetName: monthKey };
    var idx = parseInt(m[2], 10) - 1;
    return {
      label: (BULAN_LONG[idx] || m[2]) + ' ' + m[1],
      sheetName: (BULAN_SHORT[idx] || m[2]) + '-' + m[1]
    };
  }

  function shiftMonthKey(monthKey, delta) {
    var m = String(monthKey).match(/^(\d{4})-(\d{2})/);
    var y = parseInt(m[1], 10);
    var mo = parseInt(m[2], 10) - 1 + delta;
    var d = new Date(y, mo, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg, type) {
    var el = $('toastEl');
    el.textContent = msg;
    el.className = 'toast ' + (type || '');
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, 3400);
  }

  function openExternalUrl(url) {
    if (!url) {
      showToast('Tautan belum tersedia. Jalankan Tes Koneksi Drive di Pengaturan terlebih dahulu.', 'warn');
      return;
    }
    if (window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === 'function') {
      window.AndroidBridge.openExternalUrl(url);
    } else {
      window.open(url, '_blank', 'noopener');
    }
  }

  // ==================== TEMA TERANG / GELAP (R-21 & R-34) ====================
  function initTheme() {
    var saved = '';
    try {
      saved = localStorage.getItem(THEME_STORAGE_KEY) || '';
    } catch (e) {}

    var initial = saved === 'dark' || saved === 'light'
      ? saved
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

    applyTheme(initial, false);
  }

  function applyTheme(mode, persist) {
    var isDark = mode === 'dark';
    state.theme = isDark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);

    var meta = $('metaThemeColor');
    if (meta) meta.setAttribute('content', isDark ? '#0B1320' : '#0F2440');

    var btn = $('btnToggleTheme');
    if (btn) {
      btn.setAttribute('aria-pressed', String(isDark));
      btn.setAttribute('aria-label', isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap');
      var moon = btn.querySelector('.icon-moon');
      var sun = btn.querySelector('.icon-sun');
      if (moon) moon.classList.toggle('hidden', isDark);
      if (sun) sun.classList.toggle('hidden', !isDark);
    }

    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, state.theme);
      } catch (e) {}
    }

    if (window.AndroidBridge && typeof window.AndroidBridge.setThemeMode === 'function') {
      try {
        window.AndroidBridge.setThemeMode(isDark);
      } catch (e) {}
    }
  }

  // ==================== INISIALISASI ====================
  function init() {
    initTheme();
    $('inpTanggal').value = getTodayYmd();
    bindEvents();
    initAppVersionDisplay();
    setupUpdaterListeners();
    loadInitialData();
  }

  function loadInitialData() {
    state.isLoadingHistory = true;
    state.historyError = '';
    $('globalErrorBanner').classList.add('hidden');
    renderHistory();

    Promise.all([
      window.KasDB.getSettings(),
      window.KasDB.getMasterAkun(),
      window.KasDB.getTransactions()
    ]).then(function (results) {
      state.settings = results[0];
      state.masterAkun = results[1];
      state.transactions = results[2];
      state.isLoadingHistory = false;

      applySettingsToUi();
      renderMasterAkun();
      refreshSuggestions();
      renderAllViews();
      updateNetworkUi();

      if (state.settings.autoSync && state.settings.gasUrl && window.KasSync.isOnline()) {
        runAutoSync(true);
      }

      if (state.settings.gasUrl && !state.settings.spreadsheetUrl && window.KasSync.isOnline()) {
        window.KasSync.testConnection(state.settings.gasUrl, state.settings.apiToken).then(function (res) {
          return window.KasDB.saveSettings({
            spreadsheetUrl: res.spreadsheetUrl || '',
            xlsxExportUrl: res.xlsxExportUrl || '',
            spreadsheetName: res.spreadsheetName || '',
            photoFolderName: res.photoFolderName || ''
          });
        }).then(function (updated) {
          state.settings = updated;
          updateNetworkUi();
        }).catch(function () {});
      }

      // Cek pembaruan diam-diam di GitHub Releases saat online
      if (window.KasUpdater && window.KasSync.isOnline()) {
        triggerUpdateCheck(false);
      }
    }).catch(function (err) {
      state.isLoadingHistory = false;
      state.historyError = err && err.message ? err.message : String(err);
      $('globalErrorText').textContent = state.historyError;
      $('globalErrorBanner').classList.remove('hidden');
      renderHistory();
      showToast('Gagal memuat database lokal: ' + state.historyError, 'err');
    });
  }

  function reloadData() {
    return Promise.all([
      window.KasDB.getSettings(),
      window.KasDB.getTransactions()
    ]).then(function (res) {
      state.settings = res[0];
      state.transactions = res[1];
      applySettingsToUi();
      refreshSuggestions();
      renderAllViews();
      updateNetworkUi();
    });
  }

  function bindEvents() {
    document.querySelectorAll('.nav-btn, .dnav-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    $('btnGoSetup').addEventListener('click', function () { switchTab('pengaturan'); });
    $('btnStatusPill').addEventListener('click', function () { switchTab('antrean'); });
    $('btnRetryInit').addEventListener('click', loadInitialData);

    // Tema Terang / Gelap
    $('btnToggleTheme').addEventListener('click', function () {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark', true);
    });

    // Auto-Update Triggers
    $('btnCheckUpdateTop').addEventListener('click', function () {
      state.lastFocusedEl = $('btnCheckUpdateTop');
      triggerUpdateCheck(true);
    });
    $('btnCheckUpdateSettings').addEventListener('click', function () {
      state.lastFocusedEl = $('btnCheckUpdateSettings');
      triggerUpdateCheck(true);
    });
    $('btnOpenUpdateFromBanner').addEventListener('click', function () {
      state.lastFocusedEl = $('btnOpenUpdateFromBanner');
      openUpdateModal();
    });
    $('btnOpenGithubReleases').addEventListener('click', function () {
      openExternalUrl(window.KasUpdater ? window.KasUpdater.RELEASES_PAGE : 'https://github.com/deathhc/danaku/releases/latest');
    });

    // Jenis transaksi toggle
    $('btnJenisOut').addEventListener('click', function () { setJenis('pengeluaran'); });
    $('btnJenisIn').addEventListener('click', function () { setJenis('pemasukan'); });

    $('inpNominal').addEventListener('input', function (e) {
      clearFormError();
      var val = parseRupiahInput(e.target.value);
      e.target.value = val > 0 ? formatNumberId(val) : '';
    });

    $('inpUraian').addEventListener('input', clearFormError);
    $('inpTanggal').addEventListener('change', clearFormError);

    document.querySelectorAll('.q-chip[data-add]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        clearFormError();
        var add = parseInt(chip.getAttribute('data-add'), 10) || 0;
        var cur = parseRupiahInput($('inpNominal').value);
        $('inpNominal').value = formatNumberId(cur + add);
      });
    });

    $('btnClearNominal').addEventListener('click', function () {
      $('inpNominal').value = '';
      $('inpNominal').focus();
    });

    $('btnAutoBukti').addEventListener('click', function () {
      var tgl = $('inpTanggal').value || getTodayYmd();
      var mk = tgl.slice(0, 7);
      var maxNo = 0;
      state.transactions.forEach(function (t) {
        if (String(t.tanggal || '').slice(0, 7) === mk) {
          var n = parseInt(String(t.noBukti || '').replace(/[^0-9]/g, ''), 10);
          if (!isNaN(n) && n > maxNo) maxNo = n;
        }
      });
      $('inpNoBukti').value = String(maxNo + 1);
    });

    $('selPresetAkun').addEventListener('change', function (e) {
      var idx = e.target.value;
      if (idx === '') return;
      var item = state.masterAkun[parseInt(idx, 10)];
      if (item) {
        $('inpNoAkun').value = item.no;
        $('inpAkun').value = item.nama;
      }
    });

    $('btnTakePhoto').addEventListener('click', function () {
      $('fileCamera').value = '';
      $('fileCamera').click();
    });
    $('btnPickGallery').addEventListener('click', function () {
      $('fileGallery').value = '';
      $('fileGallery').click();
    });
    $('fileCamera').addEventListener('change', handlePhotoFileSelected);
    $('fileGallery').addEventListener('change', handlePhotoFileSelected);
    $('btnRemovePhoto').addEventListener('click', clearPhotoSelection);

    $('btnCancelEdit').addEventListener('click', resetForm);
    $('txForm').addEventListener('submit', handleFormSubmit);

    // Riwayat controls
    $('btnPrevMonth').addEventListener('click', function () {
      state.currentMonthKey = shiftMonthKey(state.currentMonthKey, -1);
      renderHistory();
    });
    $('btnNextMonth').addEventListener('click', function () {
      state.currentMonthKey = shiftMonthKey(state.currentMonthKey, 1);
      renderHistory();
    });
    $('inpSearch').addEventListener('input', function (e) {
      state.searchQuery = e.target.value.trim().toLowerCase();
      renderHistory();
    });
    $('filterChips').addEventListener('click', function (e) {
      var btn = e.target.closest('.f-chip');
      if (!btn) return;
      state.filterType = btn.getAttribute('data-filter');
      document.querySelectorAll('.f-chip').forEach(function (c) {
        var active = c === btn;
        c.classList.toggle('active', active);
        c.setAttribute('aria-pressed', String(active));
      });
      renderHistory();
    });
    $('btnToggleView').addEventListener('click', function () {
      state.viewMode = state.viewMode === 'card' ? 'table' : 'card';
      var isTable = state.viewMode === 'table';
      $('btnToggleView').textContent = isTable ? 'Kartu' : 'Tabel';
      $('btnToggleView').setAttribute('aria-pressed', String(isTable));
      renderHistory();
    });
    $('btnPullCloud').addEventListener('click', handlePullMonth);
    $('btnOpenSheetQuick').addEventListener('click', function () {
      openExternalUrl(state.settings && state.settings.spreadsheetUrl);
    });
    $('btnExportExcel').addEventListener('click', handleExportExcel);
    $('btnExportPng').addEventListener('click', handleExportPng);
    $('btnExportPdf').addEventListener('click', handleExportPdf);

    ['inpReportWilayah', 'inpReportPimpinan', 'inpReportPj'].forEach(function (fieldId) {
      var el = $(fieldId);
      if (!el) return;
      el.addEventListener('change', saveSignSettingsFromUi);
      el.addEventListener('blur', saveSignSettingsFromUi);
    });

    $('btnSyncAllNow').addEventListener('click', function () { runAutoSync(false); });
    $('btnQueueOpenSheet').addEventListener('click', function () {
      openExternalUrl(state.settings && state.settings.spreadsheetUrl);
    });
    $('btnQueueDownloadXlsx').addEventListener('click', function () {
      openExternalUrl(state.settings && state.settings.xlsxExportUrl);
    });

    $('btnSaveSettings').addEventListener('click', handleSaveSettings);
    $('btnTestConnection').addEventListener('click', handleTestConnection);
    $('btnAddAkun').addEventListener('click', handleAddMasterAkun);

    // Modals close & Escape key (R-26 & R-32)
    $('btnCloseDetail').addEventListener('click', closeDetailModal);
    $('detailModal').addEventListener('click', function (e) {
      if (e.target === $('detailModal')) closeDetailModal();
    });

    $('btnCloseUpdateModal').addEventListener('click', closeUpdateModal);
    $('updateModal').addEventListener('click', function (e) {
      if (e.target === $('updateModal') && !state.updateState.downloading) {
        closeUpdateModal();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('updateModal').classList.contains('hidden')) {
          if (!state.updateState.downloading) closeUpdateModal();
          return;
        }
        if (!$('detailModal').classList.contains('hidden')) {
          closeDetailModal();
        }
      }
    });

    window.addEventListener('online', function () {
      updateNetworkUi();
      if (state.settings && state.settings.autoSync && state.settings.gasUrl) {
        runAutoSync(true);
      }
    });
    window.addEventListener('offline', updateNetworkUi);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && state.settings && state.settings.autoSync && state.settings.gasUrl && window.KasSync.isOnline()) {
        runAutoSync(true);
      }
    });

    window.__onAndroidNetworkOnline = function () {
      updateNetworkUi();
      if (state.settings && state.settings.autoSync && state.settings.gasUrl) {
        runAutoSync(true);
      }
    };
    window.__onAndroidResume = function () {
      updateNetworkUi();
      if (state.settings && state.settings.autoSync && state.settings.gasUrl && window.KasSync.isOnline()) {
        runAutoSync(true);
      }
    };
    window.__handleAndroidBack = function () {
      if (!$('updateModal').classList.contains('hidden')) {
        if (!state.updateState.downloading) closeUpdateModal();
        return true;
      }
      if (!$('detailModal').classList.contains('hidden')) {
        closeDetailModal();
        return true;
      }
      if (state.activeTab !== 'input') {
        switchTab('input');
        return true;
      }
      return false;
    };
  }

  // ==================== AUTO-UPDATE GITHUB RELEASES ====================
  function initAppVersionDisplay() {
    if (!window.KasUpdater) return;
    var v = window.KasUpdater.getAppVersionInfo();
    if ($('headerAppVersion')) $('headerAppVersion').textContent = 'v' + v.versionName;
    if ($('settingsVersionChip')) $('settingsVersionChip').textContent = 'v' + v.versionName;
    if ($('lblInstalledVersion')) $('lblInstalledVersion').textContent = 'v' + v.versionName + ' (Build ' + v.versionCode + ')';
  }

  function setupUpdaterListeners() {
    if (!window.KasUpdater) return;
    window.KasUpdater.setListeners({
      onCheckResult: function (manual, res) {
        var u = state.updateState;
        u.checking = false;
        u.checkedAt = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        setUpdateCheckingButtons(false);

        if (!res || !res.ok) {
          u.error = (res && res.error) || 'Gagal menghubungi GitHub Releases.';
          if ($('lblUpdateStatus')) $('lblUpdateStatus').textContent = 'Gagal cek (' + u.checkedAt + ')';
          if (manual) {
            u.info = res || null;
            openUpdateModal();
          }
          return;
        }

        u.error = '';
        u.info = res;
        if (res.hasUpdate) {
          $('topUpdateDot').classList.remove('hidden');
          $('updateBannerTitle').textContent = 'DANAKU v' + res.latestVersion + ' tersedia';
          $('updateBannerSub').textContent = 'Versi terpasang v' + res.currentVersion + '. Ketuk untuk mengunduh pembaruan dari GitHub.';
          $('updateBanner').classList.remove('hidden');
          if ($('lblUpdateStatus')) $('lblUpdateStatus').textContent = 'Tersedia v' + res.latestVersion;
          openUpdateModal();
        } else {
          $('topUpdateDot').classList.add('hidden');
          $('updateBanner').classList.add('hidden');
          if ($('lblUpdateStatus')) $('lblUpdateStatus').textContent = 'Sudah terbaru (' + u.checkedAt + ')';
          if (manual) {
            openUpdateModal();
          }
        }
      },
      onProgress: function (p) {
        var u = state.updateState;
        u.downloading = true;
        u.downloadedBytes = Number(p.downloadedBytes) || 0;
        u.totalBytes = Number(p.totalBytes) || 0;
        u.percent = Number(p.percent) || 0;
        renderUpdateModal();
      },
      onDownloadDone: function (done) {
        var u = state.updateState;
        u.downloading = false;
        if (done && done.cancelled) {
          u.error = 'Unduhan pembaruan dibatalkan.';
          u.apkReady = false;
        } else if (!done || !done.ok) {
          u.error = (done && done.error) || 'Gagal mengunduh file APK pembaruan.';
          u.apkReady = false;
        } else {
          u.error = '';
          u.apkReady = true;
          u.needsPermission = !!done.needsPermission;
          if (!u.needsPermission) {
            showToast('Pemasang Android dibuka untuk DANAKU terbaru.', 'ok');
          }
        }
        renderUpdateModal();
      }
    });
  }

  function setUpdateCheckingButtons(busy) {
    var topBtn = $('btnCheckUpdateTop');
    var setBtn = $('btnCheckUpdateSettings');
    if (topBtn) topBtn.disabled = busy;
    if (setBtn) {
      setBtn.disabled = busy;
      setBtn.textContent = busy ? 'Memeriksa GitHub...' : 'Cek Pembaruan';
    }
  }

  function triggerUpdateCheck(manual) {
    if (!window.KasUpdater || state.updateState.checking) return;
    if (!window.KasSync.isOnline()) {
      if (manual) showToast('Perangkat sedang offline. Sambungkan internet untuk cek pembaruan.', 'warn');
      return;
    }

    state.updateState.checking = true;
    state.updateState.error = '';
    setUpdateCheckingButtons(true);

    if (manual) {
      openUpdateModal();
    }
    window.KasUpdater.checkForUpdate(manual);
  }

  function openUpdateModal() {
    renderUpdateModal();
    $('updateModal').classList.remove('hidden');
    $('btnCloseUpdateModal').focus();
  }

  function closeUpdateModal() {
    $('updateModal').classList.add('hidden');
    if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus();
      state.lastFocusedEl = null;
    }
  }

  function renderUpdateModal() {
    var u = state.updateState;
    var local = window.KasUpdater ? window.KasUpdater.getAppVersionInfo() : { versionName: '1.2.0', versionCode: 3, isAndroid: false, releasesUrl: 'https://github.com/deathhc/danaku/releases/latest' };
    var body = $('updateModalBody');
    var actions = $('updateModalActions');

    if (u.checking) {
      $('updateModalTitle').textContent = 'Memeriksa Pembaruan';
      $('updateModalSub').textContent = 'Menghubungi GitHub Releases (deathhc/danaku)';
      body.innerHTML = '<div class="loading-state" role="status">Sedang memeriksa versi terbaru DANAKU di GitHub...</div>';
      actions.innerHTML = '<button type="button" class="btn-secondary btn-block" id="btnUpdWaitClose" style="grid-column:1 / -1">Tutup</button>';
      $('btnUpdWaitClose').addEventListener('click', closeUpdateModal);
      return;
    }

    if (u.error && (!u.info || !u.info.ok)) {
      $('updateModalTitle').textContent = 'Gagal Memeriksa Pembaruan';
      $('updateModalSub').textContent = 'Versi terpasang: v' + local.versionName;
      body.innerHTML =
        '<div class="conn-result err" style="margin-top:0;">' +
          '<strong>Tidak dapat memuat info rilis.</strong><br>' + escapeHtml(u.error) +
        '</div>';
      actions.innerHTML =
        '<button type="button" class="btn-primary" id="btnUpdRetry">Coba Lagi</button>' +
        '<button type="button" class="btn-secondary" id="btnUpdOpenGh">Buka GitHub</button>';
      $('btnUpdRetry').addEventListener('click', function () { triggerUpdateCheck(true); });
      $('btnUpdOpenGh').addEventListener('click', function () { openExternalUrl(local.releasesUrl); });
      return;
    }

    var info = u.info;
    if (!info) return;

    var hasNew = !!info.hasUpdate;
    $('updateModalTitle').textContent = hasNew ? 'Pembaruan Tersedia' : 'Aplikasi Sudah Terbaru';
    $('updateModalSub').textContent = 'Repositori GitHub: deathhc/danaku';

    var sizeText = info.apkSizeBytes > 0 ? ('Ukuran APK: ' + formatMb(info.apkSizeBytes)) : '';
    var html =
      '<div class="update-version-compare">' +
        '<span>Terpasang: v' + escapeHtml(info.currentVersion || local.versionName) + '</span>' +
        '<span>ke</span>' +
        '<span>Rilis: v' + escapeHtml(info.latestVersion) + '</span>' +
      '</div>';

    if (sizeText) {
      html += '<div class="muted-small mt-8">' + escapeHtml(sizeText) + '</div>';
    }

    html +=
      '<div class="update-changelog">' +
        '<strong>Catatan Rilis:</strong>\n' + escapeHtml(info.changelog || 'Pembaruan terbaru DANAKU.') +
      '</div>';

    if (u.downloading) {
      var pct = Math.max(0, Math.min(100, u.percent || 0));
      var progressText = u.totalBytes > 0
        ? ('Mengunduh ' + pct + '% (' + formatMb(u.downloadedBytes) + ' / ' + formatMb(u.totalBytes) + ')')
        : ('Mengunduh ' + formatMb(u.downloadedBytes) + '...');
      html +=
        '<div class="progress-wrap">' +
          '<div class="progress-track" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100">' +
            '<div class="progress-fill" style="width:' + pct + '%"></div>' +
          '</div>' +
          '<div class="progress-label">' + escapeHtml(progressText) + '</div>' +
        '</div>';
    }

    if (u.needsPermission && u.apkReady) {
      html +=
        '<div class="conn-result ok mt-12">' +
          '<strong>APK selesai diunduh.</strong> Aktifkan izin "Izinkan dari sumber ini" untuk DANAKU di pengaturan Android, lalu tekan Instal Sekarang.' +
        '</div>';
    }

    if (u.error) {
      html += '<div class="conn-result err mt-12">' + escapeHtml(u.error) + '</div>';
    }

    body.innerHTML = html;

    if (u.downloading) {
      actions.innerHTML =
        '<button type="button" class="btn-primary" disabled>Mengunduh...</button>' +
        '<button type="button" class="btn-chip-danger" id="btnUpdCancel">Batalkan</button>';
      $('btnUpdCancel').addEventListener('click', function () {
        window.KasUpdater.cancelDownload();
      });
    } else if (u.needsPermission && u.apkReady) {
      actions.innerHTML =
        '<button type="button" class="btn-secondary" id="btnUpdPerm">Buka Izin</button>' +
        '<button type="button" class="btn-primary" id="btnUpdInstallNow">Instal Sekarang</button>';
      $('btnUpdPerm').addEventListener('click', function () {
        window.KasUpdater.openPermissionSettings();
      });
      $('btnUpdInstallNow').addEventListener('click', function () {
        window.KasUpdater.installDownloadedApk();
      });
    } else if (u.apkReady) {
      actions.innerHTML =
        '<button type="button" class="btn-primary" id="btnUpdInstallReady">Instal Sekarang</button>' +
        '<button type="button" class="btn-secondary" id="btnUpdClose">Tutup</button>';
      $('btnUpdInstallReady').addEventListener('click', function () {
        window.KasUpdater.installDownloadedApk();
      });
      $('btnUpdClose').addEventListener('click', closeUpdateModal);
    } else {
      var primaryLabel = hasNew
        ? (local.isAndroid ? 'Unduh & Instal' : 'Unduh APK')
        : (local.isAndroid ? 'Unduh Ulang APK' : 'Unduh APK');
      actions.innerHTML =
        '<button type="button" class="btn-primary" id="btnUpdStart">' + primaryLabel + '</button>' +
        '<button type="button" class="btn-secondary" id="btnUpdBrowser">Buka GitHub</button>';
      $('btnUpdStart').addEventListener('click', function () {
        u.error = '';
        u.apkReady = false;
        u.needsPermission = false;
        u.downloadedBytes = 0;
        u.totalBytes = info.apkSizeBytes || 0;
        u.percent = 0;
        var startedNative = window.KasUpdater.downloadAndInstall(info);
        if (startedNative) {
          u.downloading = true;
          renderUpdateModal();
        } else {
          showToast('Membuka tautan unduh APK di browser.', 'ok');
        }
      });
      $('btnUpdBrowser').addEventListener('click', function () {
        openExternalUrl(info.releasePageUrl || local.releasesUrl);
      });
    }
  }

  // ==================== NAVIGASI TAB ====================
  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'panel-' + tabName);
    });
    document.querySelectorAll('.nav-btn, .dnav-btn').forEach(function (b) {
      var active = b.getAttribute('data-tab') === tabName;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (tabName === 'riwayat') renderHistory();
    if (tabName === 'antrean') renderQueue();
  }

  function setJenis(jenis) {
    state.jenis = jenis;
    var isIn = jenis === 'pemasukan';
    var formEl = $('txForm');
    if (formEl) {
      formEl.classList.toggle('mode-in', isIn);
      formEl.classList.toggle('mode-out', !isIn);
    }
    $('btnJenisOut').className = 'seg-btn' + (isIn ? '' : ' active-out');
    $('btnJenisIn').className = 'seg-btn' + (isIn ? ' active-in' : '');
    $('btnJenisOut').setAttribute('aria-pressed', String(!isIn));
    $('btnJenisIn').setAttribute('aria-pressed', String(isIn));
    $('nominalBox').classList.toggle('is-in', isIn);
    if ($('modeTag')) {
      $('modeTag').textContent = isIn ? 'KREDIT' : 'DEBIT';
    }
    if ($('modeStripText')) {
      $('modeStripText').textContent = isIn ? 'Pencatatan kas masuk' : 'Pencatatan kas keluar';
    }
    $('inpUraian').placeholder = isIn ? 'Contoh: Down Payment' : 'Contoh: Pembelian obat atau tagihan listrik';
    if (!state.editingClientId) {
      $('btnSubmitLabel').textContent = isIn
        ? 'Simpan Pemasukan & Kirim ke Drive'
        : 'Simpan Pengeluaran & Kirim ke Drive';
    }
    refreshSuggestions();
  }

  function showFormError(msg) {
    var el = $('formValidationHint');
    if (el) {
      el.textContent = msg;
      el.classList.remove('hidden');
    }
    showToast(msg, 'warn');
  }

  function clearFormError() {
    var el = $('formValidationHint');
    if (el) {
      el.textContent = '';
      el.classList.add('hidden');
    }
  }

  // ==================== KOMPRESI FOTO NOTA ====================
  function handlePhotoFileSelected(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;

    showToast('Memproses foto nota...', '');
    compressImageFile(file, 1280, 0.78).then(function (res) {
      state.photoDataUrl = res.dataUrl;
      $('photoPreviewImg').src = res.dataUrl;
      $('photoMetaText').textContent = 'Siap diunggah (' + res.kb + ' KB, ' + res.width + 'x' + res.height + ')';
      $('photoPreviewWrap').classList.remove('hidden');
      showToast('Foto nota dilampirkan (' + res.kb + ' KB).', 'ok');
    }).catch(function (err) {
      showToast('Gagal membaca foto: ' + err.message, 'err');
    });
  }

  function compressImageFile(file, maxDim, quality) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('File foto tidak terbaca.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('Format gambar tidak didukung.')); };
        img.onload = function () {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var dataUrl = canvas.toDataURL('image/jpeg', quality);
          var kb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
          resolve({ dataUrl: dataUrl, width: w, height: h, kb: kb });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function clearPhotoSelection() {
    state.photoDataUrl = '';
    state.photoUrl = '';
    $('photoPreviewImg').src = '';
    $('photoPreviewWrap').classList.add('hidden');
  }

  // ==================== SIMPAN TRANSAKSI ====================
  function handleFormSubmit(e) {
    e.preventDefault();
    clearFormError();

    var nominal = parseRupiahInput($('inpNominal').value);
    var tanggal = $('inpTanggal').value;
    var uraian = $('inpUraian').value.trim();

    if (!tanggal) {
      showFormError('Tanggal transaksi wajib diisi.');
      $('inpTanggal').focus();
      return;
    }
    if (nominal <= 0) {
      showFormError('Masukkan nominal transaksi lebih dari 0.');
      $('inpNominal').focus();
      return;
    }
    if (!uraian) {
      showFormError('Uraian transaksi wajib diisi.');
      $('inpUraian').focus();
      return;
    }

    var nowIso = new Date().toISOString();
    var isEdit = !!state.editingClientId;
    var clientId = isEdit ? state.editingClientId : window.KasDB.generateUuid();
    var existing = isEdit ? state.transactions.find(function (t) { return t.clientId === clientId; }) : null;

    var tx = {
      clientId: clientId,
      tanggal: tanggal,
      noAkun: $('inpNoAkun').value.trim(),
      namaPetani: $('inpNamaPetani').value.trim(),
      blok: $('inpBlok').value.trim(),
      luasanHa: $('inpLuasan').value.trim().replace(',', '.'),
      noBukti: $('inpNoBukti').value.trim(),
      uraian: uraian,
      akun: $('inpAkun').value.trim(),
      jenis: state.jenis,
      pengeluaran: state.jenis === 'pengeluaran' ? nominal : 0,
      pemasukan: state.jenis === 'pemasukan' ? nominal : 0,
      photoDataUrl: state.photoDataUrl || '',
      photoUrl: state.photoDataUrl ? '' : (state.photoUrl || ''),
      petugas: (state.settings && state.settings.petugas) || '',
      sheetName: (existing && existing.sheetName) || '',
      previousSheetName: state.editingPrevSheet || '',
      rowNumber: (existing && existing.rowNumber) || 0,
      syncStatus: 'pending',
      syncError: '',
      createdAt: (existing && existing.createdAt) || nowIso,
      updatedAt: nowIso,
      syncedAt: ''
    };

    $('btnSubmitTx').disabled = true;
    window.KasDB.putTransaction(tx).then(function () {
      state.currentMonthKey = tanggal.slice(0, 7);
      resetForm();
      return reloadData();
    }).then(function () {
      $('btnSubmitTx').disabled = false;
      var canUploadNow = state.settings && state.settings.autoSync && state.settings.gasUrl && window.KasSync.isOnline();
      if (canUploadNow) {
        showToast('Transaksi disimpan. Mengirim ke Google Drive...', '');
        runAutoSync(false);
      } else if (!state.settings || !state.settings.gasUrl) {
        showToast('Tersimpan di perangkat. Atur Google Drive di tab Pengaturan untuk sinkronisasi.', 'warn');
      } else {
        showToast('Tersimpan di perangkat (offline). Akan terkirim otomatis saat online.', 'warn');
      }
    }).catch(function (err) {
      $('btnSubmitTx').disabled = false;
      showToast('Gagal menyimpan transaksi: ' + err.message, 'err');
    });
  }

  function resetForm() {
    clearFormError();
    state.editingClientId = null;
    state.editingPrevSheet = '';
    $('editBanner').classList.add('hidden');
    $('btnSubmitLabel').textContent = state.jenis === 'pemasukan'
      ? 'Simpan Pemasukan & Kirim ke Drive'
      : 'Simpan Pengeluaran & Kirim ke Drive';
    $('inpNominal').value = '';
    $('inpTanggal').value = getTodayYmd();
    $('inpNoBukti').value = '';
    $('inpUraian').value = '';
    $('selPresetAkun').value = '';
    $('inpNoAkun').value = '';
    $('inpAkun').value = '';
    $('inpNamaPetani').value = '';
    $('inpBlok').value = '';
    $('inpLuasan').value = '';
    clearPhotoSelection();
  }

  function startEditTransaction(tx) {
    closeDetailModal();
    clearFormError();
    state.editingClientId = tx.clientId;
    state.editingPrevSheet = tx.sheetName || '';

    setJenis(tx.jenis || (tx.pemasukan > 0 && !tx.pengeluaran ? 'pemasukan' : 'pengeluaran'));
    var nominal = tx.pemasukan > 0 ? tx.pemasukan : tx.pengeluaran;
    $('inpNominal').value = nominal > 0 ? formatNumberId(nominal) : '';
    $('inpTanggal').value = tx.tanggal || getTodayYmd();
    $('inpNoBukti').value = tx.noBukti || '';
    $('inpUraian').value = tx.uraian || '';
    $('inpNoAkun').value = tx.noAkun || '';
    $('inpAkun').value = tx.akun || '';
    $('inpNamaPetani').value = tx.namaPetani || '';
    $('inpBlok').value = tx.blok || '';
    $('inpLuasan').value = tx.luasanHa || '';
    $('selPresetAkun').value = '';

    state.photoDataUrl = tx.photoDataUrl || '';
    state.photoUrl = tx.photoUrl || '';
    if (tx.photoDataUrl) {
      $('photoPreviewImg').src = tx.photoDataUrl;
      $('photoMetaText').textContent = 'Foto nota tersimpan lokal';
      $('photoPreviewWrap').classList.remove('hidden');
    } else if (tx.photoUrl) {
      $('photoPreviewImg').src = '';
      $('photoMetaText').textContent = 'Foto sudah tersimpan di Google Drive (ambil foto baru jika ingin mengganti)';
      $('photoPreviewWrap').classList.remove('hidden');
    } else {
      clearPhotoSelection();
    }

    $('editBanner').classList.remove('hidden');
    $('btnSubmitLabel').textContent = 'Simpan Perubahan & Perbarui Drive';
    switchTab('input');
    $('inpNominal').focus();
  }

  // ==================== SINKRONISASI ====================
  function runAutoSync(silent) {
    if (window.KasSync.isSyncing()) return;
    updateNetworkUi(true);

    window.KasSync.syncQueue(function (ev) {
      if (ev.state === 'item') {
        reloadData();
      }
    }).then(function (res) {
      return reloadData().then(function () {
        if (!silent) {
          if (res.unconfigured) {
            showToast('Atur URL Google Apps Script di tab Pengaturan terlebih dahulu.', 'warn');
          } else if (res.offline) {
            showToast('Perangkat sedang offline. Antrean akan naik otomatis saat online.', 'warn');
          } else if (res.total === 0) {
            showToast('Semua data sudah tersinkron ke Google Drive.', 'ok');
          } else if (res.failed === 0) {
            showToast(res.uploaded + ' transaksi berhasil dikirim ke Google Drive.', 'ok');
          } else {
            showToast('Terkirim ' + res.uploaded + ', gagal ' + res.failed + ': ' + (res.lastError || ''), 'err');
          }
        }
      });
    }).catch(function (err) {
      updateNetworkUi(false);
      if (!silent) showToast('Gagal sinkronisasi: ' + err.message, 'err');
    });
  }

  function handlePullMonth() {
    var btn = $('btnPullCloud');
    var lbl = $('btnPullCloudLabel');
    var statusBox = $('historyStatusBox');
    btn.disabled = true;
    if (lbl) lbl.textContent = 'Menarik data...';
    statusBox.className = 'state-banner loading';
    statusBox.textContent = 'Mengambil data transaksi bulan ' + formatMonthMeta(state.currentMonthKey).label + ' dari Google Drive...';
    statusBox.classList.remove('hidden');

    window.KasSync.pullMonthFromCloud(state.currentMonthKey).then(function (res) {
      statusBox.classList.add('hidden');
      return reloadData().then(function () {
        showToast('Data ditarik dari Drive (' + res.sheetName + '): ' + res.count + ' transaksi.', 'ok');
      });
    }).catch(function (err) {
      statusBox.className = 'state-banner error';
      statusBox.innerHTML =
        '<span>Gagal menarik data Drive: ' + escapeHtml(err.message) + '</span>' +
        '<button type="button" class="btn-chip-danger" id="btnRetryPull">Coba Lagi</button>';
      statusBox.classList.remove('hidden');
      var retry = $('btnRetryPull');
      if (retry) retry.addEventListener('click', handlePullMonth);
      showToast(err.message, 'err');
    }).finally(function () {
      btn.disabled = false;
      if (lbl) lbl.textContent = 'Tarik Data Drive';
    });
  }

  // ==================== RENDER RIWAYAT & SALDO ====================
  function computeMonthLedger(monthKey) {
    var rows = state.transactions
      .filter(function (t) { return String(t.tanggal || '').slice(0, 7) === monthKey; })
      .sort(function (a, b) {
        var cmp = String(a.tanggal || '').localeCompare(String(b.tanggal || ''));
        if (cmp !== 0) return cmp;
        return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      });

    var running = 0;
    var totalOut = 0;
    var totalIn = 0;
    var enriched = rows.map(function (t) {
      var out = Number(t.pengeluaran) || 0;
      var inc = Number(t.pemasukan) || 0;
      totalOut += out;
      totalIn += inc;
      running += inc - out;
      return Object.assign({}, t, { runningSaldo: running });
    });

    return {
      rows: enriched,
      totalOut: totalOut,
      totalIn: totalIn,
      saldo: totalIn - totalOut
    };
  }

  function renderAllViews() {
    renderHistory();
    renderQueue();
    updateBadges();
  }

  function renderHistory() {
    var meta = formatMonthMeta(state.currentMonthKey);
    $('lblCurrentMonth').textContent = meta.label;
    $('lblMonthSheet').textContent = 'Tab Sheets: ' + meta.sheetName;

    if (state.isLoadingHistory) {
      $('txTableWrap').classList.add('hidden');
      $('txListContainer').classList.remove('hidden');
      $('txListContainer').innerHTML = '<div class="loading-state" role="status">Memuat daftar transaksi dari penyimpanan lokal...</div>';
      return;
    }

    if (state.historyError) {
      $('txTableWrap').classList.add('hidden');
      $('txListContainer').classList.remove('hidden');
      $('txListContainer').innerHTML =
        '<div class="empty-state" role="alert">' +
          '<strong>Gagal membaca data transaksi</strong>' +
          '<p>' + escapeHtml(state.historyError) + '</p>' +
          '<button type="button" class="btn-primary" id="btnErrReload">Muat Ulang Data</button>' +
        '</div>';
      var btnErr = $('btnErrReload');
      if (btnErr) btnErr.addEventListener('click', loadInitialData);
      return;
    }

    var ledger = computeMonthLedger(state.currentMonthKey);
    $('sumCount').textContent = ledger.rows.length + ' transaksi';
    $('sumSaldo').textContent = formatRp(ledger.saldo);
    $('sumOut').textContent = formatRp(ledger.totalOut);
    $('sumIn').textContent = formatRp(ledger.totalIn);

    var filtered = ledger.rows.filter(function (t) {
      if (state.filterType === 'pemasukan' && !(t.pemasukan > 0)) return false;
      if (state.filterType === 'pengeluaran' && !(t.pengeluaran > 0)) return false;
      if (state.filterType === 'unsynced' && t.syncStatus === 'synced') return false;
      if (state.searchQuery) {
        var hay = [t.uraian, t.namaPetani, t.blok, t.akun, t.noAkun, t.noBukti, t.petugas, t.tanggal].join(' ').toLowerCase();
        if (hay.indexOf(state.searchQuery) === -1) return false;
      }
      return true;
    });

    var hasActiveFilter = state.filterType !== 'all' || !!state.searchQuery;

    if (state.viewMode === 'table') {
      $('txListContainer').classList.add('hidden');
      $('txTableWrap').classList.remove('hidden');
      renderHistoryTable(filtered, hasActiveFilter);
    } else {
      $('txTableWrap').classList.add('hidden');
      $('txListContainer').classList.remove('hidden');
      renderHistoryCards(filtered, hasActiveFilter);
    }
  }

  function syncBadgeHtml(tx) {
    if (tx.syncStatus === 'synced') return '<span class="badge badge-synced">Tersimpan Drive</span>';
    if (tx.syncStatus === 'error') return '<span class="badge badge-error">Gagal Kirim</span>';
    if (tx.syncStatus === 'syncing') return '<span class="badge badge-pending">Mengirim</span>';
    return '<span class="badge badge-pending">Antre</span>';
  }

  function bindKeyboardOpen(el, onOpen) {
    el.addEventListener('click', onOpen);
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpen();
      }
    });
  }

  function renderHistoryCards(rows, hasActiveFilter) {
    var container = $('txListContainer');
    if (!rows.length) {
      if (hasActiveFilter) {
        container.innerHTML =
          '<div class="empty-state">' +
            '<strong>Tidak ada transaksi yang cocok</strong>' +
            '<p>Pencarian atau filter aktif tidak menemukan transaksi pada periode ini.</p>' +
            '<button type="button" class="btn-secondary" id="btnResetFilters">Reset Pencarian &amp; Filter</button>' +
          '</div>';
        $('btnResetFilters').addEventListener('click', function () {
          state.filterType = 'all';
          state.searchQuery = '';
          $('inpSearch').value = '';
          document.querySelectorAll('.f-chip').forEach(function (c) {
            var isAll = c.getAttribute('data-filter') === 'all';
            c.classList.toggle('active', isAll);
            c.setAttribute('aria-pressed', String(isAll));
          });
          renderHistory();
        });
      } else {
        container.innerHTML =
          '<div class="empty-state">' +
            '<strong>Belum ada transaksi di periode ini</strong>' +
            '<p>Catat transaksi pertama untuk bulan ini atau tarik riwayat tersimpan dari Google Drive.</p>' +
            '<button type="button" class="btn-primary" id="btnEmptyGoInput">Catat Transaksi</button>' +
          '</div>';
        $('btnEmptyGoInput').addEventListener('click', function () { switchTab('input'); });
      }
      return;
    }

    var displayRows = rows.slice().reverse();
    container.innerHTML = displayRows.map(function (t) {
      var isIn = t.pemasukan > 0 && !(t.pengeluaran > 0);
      var amt = isIn ? '+ ' + formatRp(t.pemasukan) : '- ' + formatRp(t.pengeluaran);
      var dirBadge = isIn
        ? '<span class="badge badge-dir-in">MASUK</span>'
        : '<span class="badge badge-dir-out">KELUAR</span>';

      var parts = [formatShortDate(t.tanggal)];
      if (t.noBukti) parts.push('Bukti #' + t.noBukti);
      if (t.noAkun || t.akun) parts.push([t.noAkun, t.akun].filter(Boolean).join(' - '));
      if (t.namaPetani) parts.push('Petani: ' + t.namaPetani);
      if (t.blok) parts.push('Blok ' + t.blok);
      if (t.luasanHa) parts.push(t.luasanHa + ' Ha');

      var hasPhoto = !!(t.photoUrl || t.photoDataUrl);
      return (
        '<article class="tx-card ' + (isIn ? 'is-in' : '') + '" data-id="' + escapeHtml(t.clientId) + '" role="button" tabindex="0" aria-label="Buka detail transaksi ' + escapeHtml(t.uraian) + '">' +
          '<div class="tx-top">' +
            '<div class="tx-head-left">' +
              '<div class="tx-uraian">' + escapeHtml(t.uraian) + '</div>' +
            '</div>' +
            '<div class="tx-amount">' + escapeHtml(amt) + '</div>' +
          '</div>' +
          '<div class="tx-meta">' + parts.map(function (p) { return '<span>' + escapeHtml(p) + '</span>'; }).join('') + '</div>' +
          '<div class="tx-bottom">' +
            '<div class="tx-badges">' +
              dirBadge +
              syncBadgeHtml(t) +
              (hasPhoto ? '<span class="badge badge-photo">Ada Nota</span>' : '') +
            '</div>' +
            '<div class="tx-saldo">Saldo: ' + escapeHtml(formatNumberId(t.runningSaldo)) + '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    container.querySelectorAll('.tx-card').forEach(function (card) {
      bindKeyboardOpen(card, function () {
        var id = card.getAttribute('data-id');
        var found = rows.find(function (r) { return r.clientId === id; });
        if (found) {
          state.lastFocusedEl = card;
          openDetailModal(found);
        }
      });
    });
  }

  function renderHistoryTable(rows, hasActiveFilter) {
    var tbody = $('txTableBody');
    if (!rows.length) {
      var msg = hasActiveFilter
        ? 'Tidak ada transaksi yang cocok dengan pencarian atau filter aktif.'
        : 'Belum ada data transaksi pada periode ini.';
      tbody.innerHTML = '<tr><td colspan="12" style="text-align:center;padding:24px;color:var(--ink-muted);">' + escapeHtml(msg) + '</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(function (t) {
      return (
        '<tr data-id="' + escapeHtml(t.clientId) + '" role="button" tabindex="0">' +
          '<td>' + escapeHtml(t.noAkun) + '</td>' +
          '<td>' + escapeHtml(formatShortDate(t.tanggal)) + '</td>' +
          '<td>' + escapeHtml(t.namaPetani) + '</td>' +
          '<td>' + escapeHtml(t.blok) + '</td>' +
          '<td class="num">' + escapeHtml(t.luasanHa) + '</td>' +
          '<td>' + escapeHtml(t.noBukti) + '</td>' +
          '<td>' + escapeHtml(t.uraian) + '</td>' +
          '<td>' + escapeHtml(t.akun) + '</td>' +
          '<td class="num cell-out">' + (t.pengeluaran > 0 ? formatNumberId(t.pengeluaran) : '') + '</td>' +
          '<td class="num cell-in">' + (t.pemasukan > 0 ? formatNumberId(t.pemasukan) : '') + '</td>' +
          '<td class="num">' + formatNumberId(t.runningSaldo) + '</td>' +
          '<td>' + syncBadgeHtml(t) + '</td>' +
        '</tr>'
      );
    }).join('');

    tbody.querySelectorAll('tr[data-id]').forEach(function (tr) {
      bindKeyboardOpen(tr, function () {
        var id = tr.getAttribute('data-id');
        var found = rows.find(function (r) { return r.clientId === id; });
        if (found) {
          state.lastFocusedEl = tr;
          openDetailModal(found);
        }
      });
    });
  }

  // ==================== DETAIL MODAL ====================
  function openDetailModal(tx) {
    var isIn = tx.pemasukan > 0 && !(tx.pengeluaran > 0);
    $('detailTitle').textContent = tx.uraian || 'Detail Transaksi';
    $('detailSub').textContent = (isIn ? 'Pemasukan (Kredit)' : 'Pengeluaran (Debit)') + ', ' + formatShortDate(tx.tanggal);

    var rows = [
      ['Nominal', isIn ? '+ ' + formatRp(tx.pemasukan) : '- ' + formatRp(tx.pengeluaran)],
      ['Saldo Berjalan', formatRp(tx.runningSaldo !== undefined ? tx.runningSaldo : 0)],
      ['No Akun', tx.noAkun || '-'],
      ['Akun', tx.akun || '-'],
      ['No. Bukti', tx.noBukti || '-'],
      ['Nama Petani', tx.namaPetani || '-'],
      ['Blok', tx.blok || '-'],
      ['Luasan (Ha)', tx.luasanHa || '-'],
      ['Petugas', tx.petugas || '-'],
      ['Status Drive', tx.syncStatus === 'synced' ? 'Tersimpan di Google Drive (' + (tx.sheetName || '-') + ')' : (tx.syncError ? 'Gagal: ' + tx.syncError : 'Menunggu pengiriman')]
    ];

    var html = rows.map(function (r) {
      return '<div class="detail-row"><span>' + escapeHtml(r[0]) + '</span><strong>' + escapeHtml(r[1]) + '</strong></div>';
    }).join('');

    if (tx.photoDataUrl) {
      html += '<div class="detail-photo"><img src="' + tx.photoDataUrl + '" alt="Foto nota transaksi" width="600" height="360" /></div>';
    } else if (tx.photoUrl) {
      html += '<div class="mt-12"><button type="button" class="btn-secondary btn-block" id="btnOpenDrivePhoto">Buka Foto Nota di Google Drive</button></div>';
    }

    $('detailBody').innerHTML = html;

    var btnPhoto = $('btnOpenDrivePhoto');
    if (btnPhoto) {
      btnPhoto.addEventListener('click', function () { openExternalUrl(tx.photoUrl); });
    }

    $('detailActions').innerHTML =
      '<button type="button" class="btn-secondary" id="btnDetailEdit">Edit</button>' +
      '<button type="button" class="btn-secondary" id="btnDetailRetry">' + (tx.syncStatus === 'synced' ? 'Kirim Ulang' : 'Kirim Drive') + '</button>' +
      '<button type="button" class="btn-chip-danger" id="btnDetailDelete">Hapus</button>';

    $('btnDetailEdit').addEventListener('click', function () { startEditTransaction(tx); });
    $('btnDetailRetry').addEventListener('click', function () {
      tx.syncStatus = 'pending';
      tx.syncError = '';
      window.KasDB.putTransaction(tx).then(function () {
        closeDetailModal();
        return reloadData();
      }).then(function () {
        runAutoSync(false);
      });
    });
    $('btnDetailDelete').addEventListener('click', function () {
      if (!confirm('Hapus transaksi "' + tx.uraian + '"? Data juga akan dihapus dari Google Sheets saat online.')) return;
      handleDeleteTransaction(tx);
    });

    $('detailModal').classList.remove('hidden');
    $('btnCloseDetail').focus();
  }

  function closeDetailModal() {
    $('detailModal').classList.add('hidden');
    if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus();
      state.lastFocusedEl = null;
    }
  }

  function handleDeleteTransaction(tx) {
    closeDetailModal();
    var deleteRemote = (tx.syncStatus === 'synced' && state.settings && state.settings.gasUrl && window.KasSync.isOnline())
      ? window.KasSync.deleteRemoteTransaction(tx, state.settings).catch(function () { return null; })
      : Promise.resolve();

    deleteRemote.then(function () {
      return window.KasDB.deleteTransaction(tx.clientId);
    }).then(function () {
      return reloadData();
    }).then(function () {
      showToast('Transaksi dihapus.', 'ok');
    }).catch(function (err) {
      showToast('Gagal menghapus: ' + err.message, 'err');
    });
  }

  // ==================== RENDER ANTREAN ====================
  function renderQueue() {
    var pending = state.transactions.filter(function (t) { return t.syncStatus !== 'synced'; });
    $('queueBigNum').textContent = String(pending.length);
    $('queueNetState').textContent = window.KasSync.isOnline() ? 'Online (Siap Kirim)' : 'Offline (Mode Antrean)';
    $('queueLastSync').textContent = (state.settings && state.settings.lastSyncAt)
      ? new Date(state.settings.lastSyncAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      : 'Belum pernah';

    if (pending.length === 0) {
      $('queueTitle').textContent = 'Semua Data Tersinkron';
      $('queueSubtitle').textContent = 'Seluruh transaksi di perangkat ini sudah tersimpan di Google Drive.';
      $('queueListContainer').innerHTML =
        '<div class="empty-state">' +
          '<strong>Antrean kosong</strong>' +
          '<p>Setiap transaksi baru yang Anda simpan akan dikirim otomatis ke Google Drive saat online.</p>' +
          '<button type="button" class="btn-secondary" id="btnQueueGoInput">Input Transaksi Baru</button>' +
        '</div>';
      $('btnQueueGoInput').addEventListener('click', function () { switchTab('input'); });
      return;
    }

    $('queueTitle').textContent = pending.length + ' Transaksi Menunggu Pengiriman';
    $('queueSubtitle').textContent = window.KasSync.isOnline()
      ? 'Tekan tombol di bawah untuk mengirim semuanya sekarang.'
      : 'Menunggu koneksi internet kembali agar antrean naik otomatis.';

    $('queueListContainer').innerHTML = pending.map(function (t) {
      var isIn = t.pemasukan > 0 && !(t.pengeluaran > 0);
      var amt = isIn ? '+ ' + formatRp(t.pemasukan) : '- ' + formatRp(t.pengeluaran);
      return (
        '<article class="tx-card ' + (isIn ? 'is-in' : '') + '" data-qid="' + escapeHtml(t.clientId) + '" role="button" tabindex="0">' +
          '<div class="tx-top">' +
            '<div class="tx-uraian">' + escapeHtml(t.uraian) + '</div>' +
            '<div class="tx-amount">' + escapeHtml(amt) + '</div>' +
          '</div>' +
          '<div class="tx-meta"><span>' + escapeHtml(formatShortDate(t.tanggal)) + '</span>' +
            (t.photoDataUrl ? '<span>Lampiran foto nota</span>' : '') +
          '</div>' +
          (t.syncError ? '<div style="margin-top:6px;font-size:12.5px;color:var(--out);">Kendala: ' + escapeHtml(t.syncError) + '</div>' : '') +
          '<div class="tx-bottom"><div class="tx-badges">' + syncBadgeHtml(t) + '</div><span class="muted-small">Ketuk untuk detail</span></div>' +
        '</article>'
      );
    }).join('');

    $('queueListContainer').querySelectorAll('.tx-card').forEach(function (card) {
      bindKeyboardOpen(card, function () {
        var id = card.getAttribute('data-qid');
        var found = state.transactions.find(function (t) { return t.clientId === id; });
        if (found) {
          state.lastFocusedEl = card;
          openDetailModal(found);
        }
      });
    });
  }

  function updateBadges() {
    var pendingCount = state.transactions.filter(function (t) { return t.syncStatus !== 'synced'; }).length;
    [$('navQueueBadge'), $('dnavQueueBadge')].forEach(function (badge) {
      if (!badge) return;
      if (pendingCount > 0) {
        badge.textContent = String(pendingCount);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    });
  }

  function updateNetworkUi(forceSyncing) {
    var online = window.KasSync.isOnline();
    var syncing = forceSyncing || window.KasSync.isSyncing();
    var pendingCount = state.transactions.filter(function (t) { return t.syncStatus !== 'synced'; }).length;
    var hasErr = state.transactions.some(function (t) { return t.syncStatus === 'error'; });

    var dot = $('statusDot');
    var text = $('statusText');
    dot.className = 'status-dot';

    if (syncing) {
      dot.classList.add('syncing');
      text.textContent = 'Mengirim';
    } else if (!online) {
      dot.classList.add('offline');
      text.textContent = pendingCount > 0 ? 'Offline (' + pendingCount + ')' : 'Offline';
    } else if (hasErr) {
      dot.classList.add('error');
      text.textContent = 'Antre (' + pendingCount + ')';
    } else if (pendingCount > 0) {
      dot.classList.add('offline');
      text.textContent = 'Antre (' + pendingCount + ')';
    } else if (state.settings && state.settings.gasUrl) {
      text.textContent = 'Siap';
    } else {
      dot.classList.add('offline');
      text.textContent = 'Setup';
    }
  }

  // ==================== PENGATURAN & MASTER DATA ====================
  function applySettingsToUi() {
    var s = state.settings;
    if (!s) return;
    var isLocked = !!(window.KasDB.LOCKED_DRIVE && window.KasDB.LOCKED_DRIVE.enabled);
    $('headerCompanyName').textContent = s.companyName || 'CV. MURIH MAKMUR';
    $('setGasUrl').value = s.gasUrl || '';
    $('setApiToken').value = s.apiToken || '';
    $('setPetugas').value = s.petugas || '';
    $('setCompanyName').value = s.companyName || 'CV. MURIH MAKMUR';
    $('setAutoSync').checked = s.autoSync !== false;
    if ($('inpReportWilayah')) $('inpReportWilayah').value = s.wilayah || '';
    if ($('inpReportPimpinan')) $('inpReportPimpinan').value = s.pimpinan || '';
    if ($('inpReportPj')) $('inpReportPj').value = s.penanggungJawab || s.petugas || '';
    $('setupBanner').classList.toggle('hidden', !!s.gasUrl);
    if ($('lockedDriveNotice')) $('lockedDriveNotice').classList.toggle('hidden', !isLocked);
    if ($('manualDriveFields')) $('manualDriveFields').classList.toggle('hidden', isLocked);
    if ($('setupGuideCard')) $('setupGuideCard').classList.toggle('hidden', isLocked);
  }

  function readSettingsForm() {
    var isLocked = !!(window.KasDB.LOCKED_DRIVE && window.KasDB.LOCKED_DRIVE.enabled);
    return {
      gasUrl: isLocked ? window.KasDB.LOCKED_DRIVE.gasUrl : $('setGasUrl').value.trim(),
      apiToken: isLocked ? window.KasDB.LOCKED_DRIVE.apiToken : $('setApiToken').value.trim(),
      petugas: $('setPetugas').value.trim(),
      companyName: $('setCompanyName').value.trim() || 'CV. MURIH MAKMUR',
      autoSync: $('setAutoSync').checked
    };
  }

  function handleSaveSettings() {
    var patch = readSettingsForm();
    window.KasDB.saveSettings(patch).then(function (saved) {
      state.settings = saved;
      applySettingsToUi();
      updateNetworkUi();
      showToast('Pengaturan disimpan.', 'ok');
    });
  }

  function handleTestConnection() {
    var patch = readSettingsForm();
    var box = $('connResultBox');
    box.className = 'conn-result';
    box.textContent = 'Menghubungkan ke Google Drive...';
    box.classList.remove('hidden');
    $('btnTestConnection').disabled = true;

    window.KasDB.saveSettings(patch).then(function (saved) {
      state.settings = saved;
      applySettingsToUi();
      return window.KasSync.testConnection(saved.gasUrl, saved.apiToken);
    }).then(function (res) {
      return window.KasDB.saveSettings({
        spreadsheetUrl: res.spreadsheetUrl || '',
        xlsxExportUrl: res.xlsxExportUrl || '',
        spreadsheetName: res.spreadsheetName || '',
        photoFolderName: res.photoFolderName || ''
      }).then(function (updated) {
        state.settings = updated;
        box.className = 'conn-result ok';
        box.innerHTML =
          '<strong>Terhubung ke Google Drive.</strong><br>' +
          'Spreadsheet: <strong>' + escapeHtml(res.spreadsheetName || '-') + '</strong><br>' +
          'Folder Nota: <strong>' + escapeHtml(res.photoFolderName || '-') + '</strong>';
        updateNetworkUi();
        showToast('Google Drive terhubung.', 'ok');
        if (state.settings.autoSync) runAutoSync(true);
      });
    }).catch(function (err) {
      box.className = 'conn-result err';
      box.innerHTML = '<strong>Koneksi gagal:</strong><br>' + escapeHtml(err.message);
      showToast('Tes koneksi gagal.', 'err');
    }).finally(function () {
      $('btnTestConnection').disabled = false;
    });
  }

  function renderMasterAkun() {
    var sel = $('selPresetAkun');
    sel.innerHTML = '<option value="">Pilih dari daftar akun atau ketik manual</option>' +
      state.masterAkun.map(function (a, i) {
        return '<option value="' + i + '">' + escapeHtml(a.no + ' - ' + a.nama) + '</option>';
      }).join('');

    var list = $('masterAkunList');
    list.innerHTML = state.masterAkun.map(function (a, i) {
      return (
        '<div class="master-item">' +
          '<div><span class="master-code">' + escapeHtml(a.no || '-') + '</span>' + escapeHtml(a.nama) + '</div>' +
          '<button type="button" class="btn-chip-danger" data-del-akun="' + i + '">Hapus</button>' +
        '</div>'
      );
    }).join('');

    list.querySelectorAll('[data-del-akun]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-del-akun'), 10);
        state.masterAkun.splice(idx, 1);
        window.KasDB.saveMasterAkun(state.masterAkun).then(renderMasterAkun);
      });
    });
  }

  function handleAddMasterAkun() {
    var no = $('newAkunNo').value.trim();
    var nama = $('newAkunNama').value.trim();
    if (!nama) {
      showToast('Isi nama akun terlebih dahulu.', 'warn');
      $('newAkunNama').focus();
      return;
    }
    state.masterAkun.push({ no: no, nama: nama });
    window.KasDB.saveMasterAkun(state.masterAkun).then(function () {
      $('newAkunNo').value = '';
      $('newAkunNama').value = '';
      renderMasterAkun();
      showToast('Akun ditambahkan.', 'ok');
    });
  }

  function refreshSuggestions() {
    var isIn = state.jenis === 'pemasukan';
    var petaniSet = {};
    var blokSet = {};
    var datalistUraian = {};

    var chipList = [];
    if (isIn) {
      chipList = (window.KasDB.DEFAULT_URAIAN_IN || ['Down Payment']).slice();
      chipList.forEach(function (u) { datalistUraian[u] = true; });
    } else {
      var outDefaults = window.KasDB.DEFAULT_URAIAN_OUT || ['Pembelian obat', 'Pembelian pulsa', 'Pembelian bbm', 'Tagihan listrik'];
      var outSet = {};
      outDefaults.forEach(function (u) { outSet[u] = true; datalistUraian[u] = true; });
      state.transactions.forEach(function (t) {
        var u = String(t.uraian || '').trim();
        if (u && t.pengeluaran > 0 && u.toLowerCase() !== 'down payment') {
          outSet[u] = true;
          datalistUraian[u] = true;
        }
      });
      chipList = Object.keys(outSet).slice(0, 6);
    }

    state.transactions.forEach(function (t) {
      if (t.namaPetani) petaniSet[t.namaPetani] = true;
      if (t.blok) blokSet[t.blok] = true;
    });

    $('listUraian').innerHTML = Object.keys(datalistUraian).map(function (v) { return '<option value="' + escapeHtml(v) + '"></option>'; }).join('');
    $('listPetani').innerHTML = Object.keys(petaniSet).map(function (v) { return '<option value="' + escapeHtml(v) + '"></option>'; }).join('');
    $('listBlok').innerHTML = Object.keys(blokSet).map(function (v) { return '<option value="' + escapeHtml(v) + '"></option>'; }).join('');

    $('uraianQuickChips').innerHTML = chipList.map(function (u) {
      return '<button type="button" class="q-chip" data-uraian="' + escapeHtml(u) + '">' + escapeHtml(u) + '</button>';
    }).join('');

    $('uraianQuickChips').querySelectorAll('[data-uraian]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        clearFormError();
        $('inpUraian').value = chip.getAttribute('data-uraian');
      });
    });
  }

  function saveSignSettingsFromUi() {
    var patch = {
      wilayah: $('inpReportWilayah') ? $('inpReportWilayah').value.trim() : '',
      pimpinan: $('inpReportPimpinan') ? $('inpReportPimpinan').value.trim() : '',
      penanggungJawab: $('inpReportPj') ? $('inpReportPj').value.trim() : ''
    };
    window.KasDB.saveSettings(patch).then(function (saved) {
      state.settings = saved;
    });
  }

  function getSignInfo() {
    var wilayah = $('inpReportWilayah') ? $('inpReportWilayah').value.trim() : ((state.settings && state.settings.wilayah) || '');
    var pimpinan = $('inpReportPimpinan') ? $('inpReportPimpinan').value.trim() : ((state.settings && state.settings.pimpinan) || '');
    var pj = $('inpReportPj') ? $('inpReportPj').value.trim() : ((state.settings && (state.settings.penanggungJawab || state.settings.petugas)) || '');
    return { wilayah: wilayah, pimpinan: pimpinan, penanggungJawab: pj };
  }

  function handleExportExcel() {
    var ledger = computeMonthLedger(state.currentMonthKey);
    if (!ledger.rows.length) {
      showToast('Tidak ada transaksi di bulan ini untuk diekspor ke Excel.', 'warn');
      return;
    }
    saveSignSettingsFromUi();
    var meta = formatMonthMeta(state.currentMonthKey);
    var companyName = (state.settings && state.settings.companyName) || 'CV. MURIH MAKMUR';
    window.KasExport.exportExcel(ledger, meta, companyName, getSignInfo()).then(function (fname) {
      showToast('Export Excel berlogo berhasil: ' + fname, 'ok');
    }).catch(function (err) {
      showToast('Gagal export Excel: ' + err.message, 'err');
    });
  }

  function handleExportPng() {
    var ledger = computeMonthLedger(state.currentMonthKey);
    if (!ledger.rows.length) {
      showToast('Tidak ada transaksi di bulan ini untuk diekspor ke PNG.', 'warn');
      return;
    }
    saveSignSettingsFromUi();
    var meta = formatMonthMeta(state.currentMonthKey);
    var companyName = (state.settings && state.settings.companyName) || 'CV. MURIH MAKMUR';
    window.KasExport.exportPng(ledger, meta, companyName, getSignInfo()).then(function (fname) {
      showToast('Export PNG berhasil: ' + fname, 'ok');
    }).catch(function (err) {
      showToast('Gagal export PNG: ' + err.message, 'err');
    });
  }

  function handleExportPdf() {
    var ledger = computeMonthLedger(state.currentMonthKey);
    if (!ledger.rows.length) {
      showToast('Tidak ada transaksi di bulan ini untuk diekspor ke PDF.', 'warn');
      return;
    }
    saveSignSettingsFromUi();
    var meta = formatMonthMeta(state.currentMonthKey);
    var companyName = (state.settings && state.settings.companyName) || 'CV. MURIH MAKMUR';
    window.KasExport.exportPdf(ledger, meta, companyName, getSignInfo()).then(function (fname) {
      showToast('Export PDF berhasil: ' + fname, 'ok');
    }).catch(function (err) {
      showToast('Gagal export PDF: ' + err.message, 'err');
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
