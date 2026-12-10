/**
 * Modul Auto-Update GitHub Releases untuk DANAKU (CV. MURIH MAKMUR)
 * - Di dalam APK Android: memanggil AndroidBridge native untuk cek rilis,
 *   unduh APK dengan progres langsung, cek izin instalasi, dan buka Package Installer.
 * - Di browser / PWA: memanggil GitHub Releases API (fallback update.json) dan menyediakan
 *   tautan unduh APK langsung atau halaman rilis GitHub.
 */
(function (global) {
  'use strict';

  var REPO_OWNER = 'deathhc';
  var REPO_NAME = 'danaku';
  var FALLBACK_VERSION = '1.2.0';
  var FALLBACK_BUILD = 3;
  var LATEST_RELEASE_API = 'https://api.github.com/repos/' + REPO_OWNER + '/' + REPO_NAME + '/releases/latest';
  var FALLBACK_UPDATE_JSON = 'https://raw.githubusercontent.com/' + REPO_OWNER + '/' + REPO_NAME + '/main/update.json';
  var RELEASES_PAGE = 'https://github.com/' + REPO_OWNER + '/' + REPO_NAME + '/releases/latest';

  var _listeners = {
    onCheckResult: null,
    onProgress: null,
    onDownloadDone: null
  };

  function hasNativeUpdater() {
    return !!(global.AndroidBridge && typeof global.AndroidBridge.checkForUpdateAsync === 'function');
  }

  function getAppVersionInfo() {
    if (global.AndroidBridge && typeof global.AndroidBridge.getAppVersionJson === 'function') {
      try {
        var parsed = JSON.parse(global.AndroidBridge.getAppVersionJson() || '{}');
        if (parsed && parsed.versionName) {
          return {
            versionName: String(parsed.versionName),
            versionCode: Number(parsed.versionCode) || FALLBACK_BUILD,
            isAndroid: true,
            repo: REPO_OWNER + '/' + REPO_NAME,
            releasesUrl: RELEASES_PAGE
          };
        }
      } catch (e) {}
    }
    return {
      versionName: FALLBACK_VERSION,
      versionCode: FALLBACK_BUILD,
      isAndroid: false,
      repo: REPO_OWNER + '/' + REPO_NAME,
      releasesUrl: RELEASES_PAGE
    };
  }

  function isNewerVersion(remote, current) {
    var clean = function (v) {
      return String(v || '')
        .replace(/^[vV]/, '')
        .trim()
        .split('.')
        .map(function (p) {
          var m = p.match(/^(\d+)/);
          return m ? parseInt(m[1], 10) : 0;
        });
    };
    var r = clean(remote);
    var c = clean(current);
    var len = Math.max(r.length, c.length);
    for (var i = 0; i < len; i++) {
      var rv = r[i] || 0;
      var cv = c[i] || 0;
      if (rv !== cv) return rv > cv;
    }
    return false;
  }

  // Native callbacks invoked by MainActivity.cs
  global.__onAppUpdateChecked = function (manual, payload) {
    if (_listeners.onCheckResult) {
      _listeners.onCheckResult(!!manual, payload);
    }
  };

  global.__onAppUpdateProgress = function (payload) {
    if (_listeners.onProgress) {
      _listeners.onProgress(payload);
    }
  };

  global.__onAppUpdateDownloadDone = function (payload) {
    if (_listeners.onDownloadDone) {
      _listeners.onDownloadDone(payload);
    }
  };

  function fetchFromGitHubApiBrowser() {
    return fetch(LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' }
    }).then(function (resp) {
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return resp.json();
    }).then(function (json) {
      var tag = String(json.tag_name || '').replace(/^[vV]/, '').trim();
      if (!tag) throw new Error('Tag rilis kosong.');
      var assets = Array.isArray(json.assets) ? json.assets : [];
      var apk = assets.find(function (a) { return /\.apk$/i.test(String(a.name || '')); });
      if (!apk || !apk.browser_download_url) {
        throw new Error('File APK belum tersedia pada rilis terbaru.');
      }
      return {
        latestVersion: tag,
        changelog: String(json.body || '').trim() || 'Pembaruan performa dan perbaikan terbaru.',
        apkUrl: String(apk.browser_download_url),
        apkFileName: String(apk.name || ('DANAKU-v' + tag + '.apk')),
        apkSizeBytes: Number(apk.size) || 0,
        releasePageUrl: String(json.html_url || RELEASES_PAGE),
        source: 'github-api'
      };
    });
  }

  function fetchFromUpdateJsonBrowser() {
    return fetch(FALLBACK_UPDATE_JSON, { cache: 'no-store' }).then(function (resp) {
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return resp.json();
    }).then(function (json) {
      var ver = String(json.versionName || '').replace(/^[vV]/, '').trim();
      var apkUrl = String(json.apkUrl || '').trim();
      if (!ver || !apkUrl) throw new Error('Format update.json tidak lengkap.');
      var parts = apkUrl.split('/');
      return {
        latestVersion: ver,
        changelog: String(json.changelog || '').trim() || 'Pembaruan versi terbaru tersedia.',
        apkUrl: apkUrl,
        apkFileName: parts[parts.length - 1] || ('DANAKU-v' + ver + '.apk'),
        apkSizeBytes: Number(json.apkSizeBytes) || 0,
        releasePageUrl: RELEASES_PAGE,
        source: 'update-json'
      };
    });
  }

  function checkForUpdate(manual) {
    if (hasNativeUpdater()) {
      global.AndroidBridge.checkForUpdateAsync(!!manual);
      return;
    }

    var local = getAppVersionInfo();
    fetchFromGitHubApiBrowser()
      .catch(function () { return fetchFromUpdateJsonBrowser(); })
      .then(function (info) {
        var result = {
          ok: true,
          hasUpdate: isNewerVersion(info.latestVersion, local.versionName),
          currentVersion: local.versionName,
          currentVersionCode: local.versionCode,
          latestVersion: info.latestVersion,
          changelog: info.changelog,
          apkUrl: info.apkUrl,
          apkFileName: info.apkFileName,
          apkSizeBytes: info.apkSizeBytes,
          releasePageUrl: info.releasePageUrl,
          source: info.source,
          error: ''
        };
        if (_listeners.onCheckResult) _listeners.onCheckResult(!!manual, result);
      })
      .catch(function (err) {
        var fail = {
          ok: false,
          hasUpdate: false,
          currentVersion: local.versionName,
          currentVersionCode: local.versionCode,
          latestVersion: '',
          changelog: '',
          apkUrl: '',
          apkFileName: '',
          apkSizeBytes: 0,
          releasePageUrl: RELEASES_PAGE,
          source: '',
          error: 'Gagal memeriksa rilis GitHub: ' + (err && err.message ? err.message : String(err))
        };
        if (_listeners.onCheckResult) _listeners.onCheckResult(!!manual, fail);
      });
  }

  function downloadAndInstall(info) {
    if (hasNativeUpdater() && typeof global.AndroidBridge.downloadAndInstallUpdateAsync === 'function') {
      global.AndroidBridge.downloadAndInstallUpdateAsync(
        String(info.apkUrl || ''),
        String(info.apkFileName || 'DANAKU-update.apk'),
        Number(info.apkSizeBytes) || 0
      );
      return true;
    }
    if (info && info.apkUrl) {
      global.open(info.apkUrl, '_blank', 'noopener');
      return false;
    }
    return false;
  }

  function installDownloadedApk() {
    if (global.AndroidBridge && typeof global.AndroidBridge.installDownloadedUpdate === 'function') {
      global.AndroidBridge.installDownloadedUpdate();
    }
  }

  function openPermissionSettings() {
    if (global.AndroidBridge && typeof global.AndroidBridge.openInstallPermissionSettings === 'function') {
      global.AndroidBridge.openInstallPermissionSettings();
    }
  }

  function cancelDownload() {
    if (global.AndroidBridge && typeof global.AndroidBridge.cancelUpdateDownload === 'function') {
      global.AndroidBridge.cancelUpdateDownload();
    }
  }

  function setListeners(handlers) {
    _listeners.onCheckResult = handlers.onCheckResult || null;
    _listeners.onProgress = handlers.onProgress || null;
    _listeners.onDownloadDone = handlers.onDownloadDone || null;
  }

  global.KasUpdater = {
    REPO_OWNER: REPO_OWNER,
    REPO_NAME: REPO_NAME,
    RELEASES_PAGE: RELEASES_PAGE,
    hasNativeUpdater: hasNativeUpdater,
    getAppVersionInfo: getAppVersionInfo,
    isNewerVersion: isNewerVersion,
    checkForUpdate: checkForUpdate,
    downloadAndInstall: downloadAndInstall,
    installDownloadedApk: installDownloadedApk,
    openPermissionSettings: openPermissionSettings,
    cancelDownload: cancelDownload,
    setListeners: setListeners
  };
})(window);
