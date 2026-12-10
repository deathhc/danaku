/**
 * IndexedDB Storage Layer untuk DANAKU (CV. MURIH MAKMUR)
 * Menyimpan transaksi, foto nota offline, pengaturan Google Drive, dan master pilihan cepat.
 */
(function (global) {
  'use strict';

  var DB_NAME = 'DanakuMurihMakmurDB';
  var DB_VERSION = 1;
  var STORE_TX = 'transactions';
  var STORE_KV = 'kv';

  var DEFAULT_AKUN = [
    { no: '4001', nama: 'Modal Disetor' },
    { no: '4002', nama: 'Down Payment / DP' },
    { no: '4003', nama: 'Hasil Penjualan / Panen' },
    { no: '5001', nama: 'Pembelian Obat & Pupuk' },
    { no: '5002', nama: 'Operasional BBM' },
    { no: '5003', nama: 'Listrik & Pulsa' },
    { no: '5004', nama: 'Upah & Biaya Kebun' }
  ];

  var DEFAULT_URAIAN_OUT = [
    'Pembelian obat',
    'Pembelian pulsa',
    'Pembelian bbm',
    'Tagihan listrik'
  ];

  var DEFAULT_URAIAN_IN = [
    'Down Payment'
  ];

  // Koneksi Google Drive terpasang paten untuk CV. MURIH MAKMUR
  var LOCKED_DRIVE = {
    enabled: true,
    gasUrl: 'https://script.google.com/macros/s/AKfycbwbo6xOWflrteircscC_sRxJ0R-UFahAXhlU7R9XAxXanZzbiXHeYVeDPWS1UH9KBwO/exec',
    apiToken: 'MURIHMAKMUR'
  };

  var DEFAULT_SETTINGS = {
    gasUrl: LOCKED_DRIVE.gasUrl,
    apiToken: LOCKED_DRIVE.apiToken,
    companyName: 'CV. MURIH MAKMUR',
    petugas: '',
    wilayah: '',
    penanggungJawab: '',
    pimpinan: '',
    autoSync: true,
    spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1r7zFujBhTX0Lxyx5ocJwrgpNWB6Fv2HtrFkuyt2K3Cc/edit',
    xlsxExportUrl: 'https://docs.google.com/spreadsheets/d/1r7zFujBhTX0Lxyx5ocJwrgpNWB6Fv2HtrFkuyt2K3Cc/export?format=xlsx',
    spreadsheetName: 'Data Administrasi dan Keuangan CV. MURIH MAKMUR',
    photoFolderName: 'CV MURIH MAKMUR - Nota Transaksi',
    lastSyncAt: ''
  };

  var _dbPromise = null;

  function openDb() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_TX)) {
          var store = db.createObjectStore(STORE_TX, { keyPath: 'clientId' });
          store.createIndex('tanggal', 'tanggal', { unique: false });
          store.createIndex('syncStatus', 'syncStatus', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV, { keyPath: 'key' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return _dbPromise;
  }

  function withStore(storeName, mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(storeName, mode);
        var store = tx.objectStore(storeName);
        var result;
        try {
          result = fn(store);
        } catch (err) {
          reject(err);
          return;
        }
        tx.oncomplete = function () { resolve(result && result.result !== undefined ? result.result : result); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error || new Error('Transaksi DB dibatalkan')); };
      });
    });
  }

  function getKv(key, fallback) {
    return withStore(STORE_KV, 'readonly', function (store) {
      return store.get(key);
    }).then(function (rec) {
      return rec && rec.value !== undefined ? rec.value : fallback;
    });
  }

  function setKv(key, value) {
    return withStore(STORE_KV, 'readwrite', function (store) {
      store.put({ key: key, value: value });
    });
  }

  function getSettings() {
    return getKv('settings', null).then(function (saved) {
      var merged = Object.assign({}, DEFAULT_SETTINGS, saved || {});
      if (LOCKED_DRIVE.enabled) {
        merged.gasUrl = LOCKED_DRIVE.gasUrl;
        merged.apiToken = LOCKED_DRIVE.apiToken;
      }
      return merged;
    });
  }

  function saveSettings(partial) {
    return getSettings().then(function (cur) {
      var next = Object.assign({}, cur, partial);
      if (LOCKED_DRIVE.enabled) {
        next.gasUrl = LOCKED_DRIVE.gasUrl;
        next.apiToken = LOCKED_DRIVE.apiToken;
      }
      return setKv('settings', next).then(function () { return next; });
    });
  }

  function getMasterAkun() {
    return getKv('masterAkun', null).then(function (saved) {
      return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_AKUN.slice();
    });
  }

  function saveMasterAkun(list) {
    return setKv('masterAkun', list);
  }

  function getTransactions() {
    return withStore(STORE_TX, 'readonly', function (store) {
      return store.getAll();
    }).then(function (list) {
      return Array.isArray(list) ? list : [];
    });
  }

  function getTransactionById(clientId) {
    return withStore(STORE_TX, 'readonly', function (store) {
      return store.get(clientId);
    });
  }

  function putTransaction(txObj) {
    return withStore(STORE_TX, 'readwrite', function (store) {
      store.put(txObj);
    }).then(function () { return txObj; });
  }

  function deleteTransaction(clientId) {
    return withStore(STORE_TX, 'readwrite', function (store) {
      store.delete(clientId);
    });
  }

  function getPendingTransactions() {
    return getTransactions().then(function (all) {
      return all
        .filter(function (t) { return t.syncStatus === 'pending' || t.syncStatus === 'error' || t.syncStatus === 'syncing'; })
        .sort(function (a, b) {
          return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
        });
    });
  }

  function generateUuid() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    return 'tx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  global.KasDB = {
    LOCKED_DRIVE: LOCKED_DRIVE,
    DEFAULT_URAIAN_OUT: DEFAULT_URAIAN_OUT,
    DEFAULT_URAIAN_IN: DEFAULT_URAIAN_IN,
    DEFAULT_AKUN: DEFAULT_AKUN,
    openDb: openDb,
    getSettings: getSettings,
    saveSettings: saveSettings,
    getMasterAkun: getMasterAkun,
    saveMasterAkun: saveMasterAkun,
    getTransactions: getTransactions,
    getTransactionById: getTransactionById,
    putTransaction: putTransaction,
    deleteTransaction: deleteTransaction,
    getPendingTransactions: getPendingTransactions,
    generateUuid: generateUuid
  };
})(window);
