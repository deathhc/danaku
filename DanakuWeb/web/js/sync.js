/**
 * Sync Engine untuk DANAKU (CV. MURIH MAKMUR)
 * - Menggunakan AndroidBridge native HttpClient saat di dalam APK (bebas CORS, tahan redirect 302 Google Apps Script).
 * - Fallback otomatis ke fetch() standar saat dibuka di browser.
 * - Mendukung antrean offline otomatis & sinkronisasi tarik data multi-HP.
 */
(function (global) {
  'use strict';

  var _nativeCallbacks = {};
  var _reqSeq = 1;
  var _isSyncing = false;

  global.__onNativeHttpResult = function (reqId, payload) {
    var cb = _nativeCallbacks[reqId];
    if (!cb) return;
    delete _nativeCallbacks[reqId];
    cb(payload);
  };

  function hasNativeHttp() {
    return !!(global.AndroidBridge && typeof global.AndroidBridge.postJsonAsync === 'function');
  }

  function postJson(url, dataObj) {
    var bodyStr = JSON.stringify(dataObj);

    if (hasNativeHttp()) {
      return new Promise(function (resolve, reject) {
        var reqId = 'req_' + (_reqSeq++) + '_' + Date.now();
        var timer = setTimeout(function () {
          if (_nativeCallbacks[reqId]) {
            delete _nativeCallbacks[reqId];
            reject(new Error('Koneksi ke Google Drive timeout (60 detik).'));
          }
        }, 62000);

        _nativeCallbacks[reqId] = function (res) {
          clearTimeout(timer);
          if (!res || !res.ok) {
            reject(new Error((res && res.error) || 'Gagal menghubungi server Google Drive.'));
            return;
          }
          try {
            var parsed = JSON.parse(res.body || '{}');
            resolve(parsed);
          } catch (e) {
            var preview = String(res.body || '').slice(0, 140).replace(/\s+/g, ' ');
            reject(new Error('Respon Apps Script bukan JSON. Pastikan Deploy Web App akses = Anyone. (' + preview + ')'));
          }
        };

        try {
          global.AndroidBridge.postJsonAsync(reqId, url, bodyStr);
        } catch (err) {
          clearTimeout(timer);
          delete _nativeCallbacks[reqId];
          reject(err);
        }
      });
    }

    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: bodyStr,
      redirect: 'follow'
    }).then(function (resp) {
      return resp.text().then(function (text) {
        if (!resp.ok) {
          throw new Error('HTTP ' + resp.status + ': ' + text.slice(0, 120));
        }
        try {
          return JSON.parse(text);
        } catch (e) {
          throw new Error('Respon bukan JSON valid. Pastikan URL Web App berakhiran /exec dan akses = Anyone.');
        }
      });
    });
  }

  function isOnline() {
    if (global.AndroidBridge && typeof global.AndroidBridge.isNetworkAvailable === 'function') {
      try {
        return !!global.AndroidBridge.isNetworkAvailable();
      } catch (e) {}
    }
    return navigator.onLine !== false;
  }

  function testConnection(gasUrl, apiToken) {
    var cleanUrl = String(gasUrl || '').trim();
    if (!cleanUrl) return Promise.reject(new Error('URL Web App Apps Script belum diisi.'));
    if (!/^https:\/\/script\.google\.com\//i.test(cleanUrl)) {
      return Promise.reject(new Error('URL harus diawali https://script.google.com/macros/s/.../exec'));
    }

    return postJson(cleanUrl, {
      action: 'ping',
      token: String(apiToken || '').trim()
    }).then(function (res) {
      if (!res || !res.ok) {
        throw new Error((res && res.error) || 'Tes koneksi gagal.');
      }
      return res;
    });
  }

  function uploadSingleTransaction(tx, settings) {
    if (!settings.gasUrl) {
      return Promise.reject(new Error('URL Google Drive belum diatur.'));
    }

    var payload = {
      action: 'upsert',
      token: settings.apiToken || '',
      companyName: settings.companyName || 'CV. MURIH MAKMUR',
      transaction: {
        clientId: tx.clientId,
        tanggal: tx.tanggal,
        noAkun: tx.noAkun || '',
        namaPetani: tx.namaPetani || '',
        blok: tx.blok || '',
        luasanHa: tx.luasanHa || '',
        noBukti: tx.noBukti || '',
        uraian: tx.uraian || '',
        akun: tx.akun || '',
        pengeluaran: tx.pengeluaran || 0,
        pemasukan: tx.pemasukan || 0,
        petugas: tx.petugas || settings.petugas || '',
        photoUrl: tx.photoUrl || '',
        photoBase64: tx.photoDataUrl || '',
        previousSheetName: tx.previousSheetName || ''
      }
    };

    return postJson(settings.gasUrl, payload).then(function (res) {
      if (!res || !res.ok) {
        throw new Error((res && res.error) || 'Upload ditolak oleh Google Apps Script.');
      }
      return res;
    });
  }

  function deleteRemoteTransaction(tx, settings) {
    if (!settings.gasUrl || !isOnline()) {
      return Promise.resolve({ ok: false, skipped: true });
    }
    return postJson(settings.gasUrl, {
      action: 'delete',
      token: settings.apiToken || '',
      clientId: tx.clientId,
      sheetName: tx.sheetName || ''
    });
  }

  function syncQueue(onProgress) {
    if (_isSyncing) return Promise.resolve({ skipped: true, uploaded: 0, failed: 0 });
    if (!isOnline()) return Promise.resolve({ offline: true, uploaded: 0, failed: 0 });

    return global.KasDB.getSettings().then(function (settings) {
      if (!settings.gasUrl) {
        return { unconfigured: true, uploaded: 0, failed: 0 };
      }

      return global.KasDB.getPendingTransactions().then(function (pending) {
        if (!pending.length) {
          return { uploaded: 0, failed: 0, total: 0 };
        }

        _isSyncing = true;
        if (onProgress) onProgress({ state: 'start', total: pending.length, done: 0 });

        var uploaded = 0;
        var failed = 0;
        var lastError = '';

        var chain = Promise.resolve();
        pending.forEach(function (tx, idx) {
          chain = chain.then(function () {
            if (!isOnline()) return;
            tx.syncStatus = 'syncing';
            return global.KasDB.putTransaction(tx).then(function () {
              return uploadSingleTransaction(tx, settings);
            }).then(function (res) {
              tx.syncStatus = 'synced';
              tx.syncError = '';
              tx.syncedAt = new Date().toISOString();
              tx.sheetName = res.sheetName || tx.sheetName || '';
              tx.previousSheetName = '';
              tx.rowNumber = res.rowNumber || tx.rowNumber || 0;
              if (res.photoUrl) {
                tx.photoUrl = res.photoUrl;
                tx.photoDataUrl = '';
              }
              uploaded++;
              return global.KasDB.putTransaction(tx);
            }).catch(function (err) {
              failed++;
              lastError = err && err.message ? err.message : String(err);
              tx.syncStatus = 'error';
              tx.syncError = lastError;
              return global.KasDB.putTransaction(tx);
            }).then(function () {
              if (onProgress) onProgress({ state: 'item', total: pending.length, done: idx + 1, uploaded: uploaded, failed: failed });
            });
          });
        });

        return chain.then(function () {
          _isSyncing = false;
          var patch = {};
          if (uploaded > 0) patch.lastSyncAt = new Date().toISOString();
          return (uploaded > 0 ? global.KasDB.saveSettings(patch) : Promise.resolve()).then(function () {
            var summary = { uploaded: uploaded, failed: failed, total: pending.length, lastError: lastError };
            if (onProgress) onProgress({ state: 'done', summary: summary });
            return summary;
          });
        }, function (err) {
          _isSyncing = false;
          throw err;
        });
      });
    });
  }

  function pullMonthFromCloud(monthKey) {
    if (!isOnline()) {
      return Promise.reject(new Error('HP sedang offline. Tidak dapat menarik data dari Google Drive.'));
    }
    return global.KasDB.getSettings().then(function (settings) {
      if (!settings.gasUrl) {
        throw new Error('URL Google Apps Script belum diatur di Pengaturan.');
      }
      return postJson(settings.gasUrl, {
        action: 'list',
        token: settings.apiToken || '',
        month: monthKey
      }).then(function (res) {
        if (!res || !res.ok) {
          throw new Error((res && res.error) || 'Gagal mengambil data dari Google Sheets.');
        }

        var settingsPatch = { lastSyncAt: new Date().toISOString() };
        if (res.spreadsheetUrl) settingsPatch.spreadsheetUrl = res.spreadsheetUrl;
        if (res.xlsxExportUrl) settingsPatch.xlsxExportUrl = res.xlsxExportUrl;

        return global.KasDB.saveSettings(settingsPatch).then(function () {
          return global.KasDB.getTransactions();
        }).then(function (localAll) {
          var localMap = {};
          localAll.forEach(function (item) { localMap[item.clientId] = item; });

          var remoteIds = {};
          var ops = [];
          var remoteList = Array.isArray(res.transactions) ? res.transactions : [];

          remoteList.forEach(function (r) {
            remoteIds[r.clientId] = true;
            var existing = localMap[r.clientId];
            if (existing && (existing.syncStatus === 'pending' || existing.syncStatus === 'error' || existing.syncStatus === 'syncing')) {
              return;
            }
            var merged = {
              clientId: r.clientId,
              tanggal: r.tanggal,
              noAkun: r.noAkun || '',
              namaPetani: r.namaPetani || '',
              blok: r.blok || '',
              luasanHa: r.luasanHa || '',
              noBukti: r.noBukti || '',
              uraian: r.uraian || '',
              akun: r.akun || '',
              jenis: r.jenis || (r.pemasukan > 0 && !r.pengeluaran ? 'pemasukan' : 'pengeluaran'),
              pengeluaran: Number(r.pengeluaran) || 0,
              pemasukan: Number(r.pemasukan) || 0,
              photoUrl: r.photoUrl || '',
              photoDataUrl: existing && existing.photoDataUrl ? existing.photoDataUrl : '',
              petugas: r.petugas || '',
              sheetName: r.sheetName || res.sheetName || '',
              rowNumber: r.rowNumber || 0,
              syncStatus: 'synced',
              syncError: '',
              createdAt: (existing && existing.createdAt) || (r.tanggal + 'T00:00:00.000Z'),
              updatedAt: new Date().toISOString(),
              syncedAt: new Date().toISOString()
            };
            ops.push(global.KasDB.putTransaction(merged));
          });

          localAll.forEach(function (loc) {
            if (loc.syncStatus === 'synced' && String(loc.tanggal || '').slice(0, 7) === monthKey && !remoteIds[loc.clientId]) {
              ops.push(global.KasDB.deleteTransaction(loc.clientId));
            }
          });

          return Promise.all(ops).then(function () {
            return { count: remoteList.length, sheetName: res.sheetName };
          });
        });
      });
    });
  }

  global.KasSync = {
    isOnline: isOnline,
    isSyncing: function () { return _isSyncing; },
    testConnection: testConnection,
    syncQueue: syncQueue,
    deleteRemoteTransaction: deleteRemoteTransaction,
    pullMonthFromCloud: pullMonthFromCloud
  };
})(window);
