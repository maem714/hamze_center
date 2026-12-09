/* Hamzeh Center - db.js
   پایگاه داده محلی برنامه روی دستگاه (IndexedDB)
   همه بخش‌های برنامه فقط از همین فایل به داده‌ها دسترسی دارند. */

(function (global) {
  'use strict';

  var DB_NAME = 'hamzeh_center';
  var DB_VERSION = 1;
  var APP_ID = 'hamzeh-center';

  /* نام جدول‌ها */
  var S = {
    users: 'users',               // کارکنان، مشاوران و حساب مراجعان
    clients: 'clients',           // مراجعان
    appointments: 'appointments', // نوبت‌ها
    payments: 'payments',         // پرداخت‌ها
    notes: 'notes',               // یادداشت‌های محرمانه پرونده
    reports: 'reports',           // گزارش جلسات
    settings: 'settings',         // تنظیمات برنامه
    outbox: 'outbox'              // صف تغییرات برای همگام‌سازی آینده
  };

  var DATA_STORES = [S.users, S.clients, S.appointments, S.payments, S.notes, S.reports];

  var _db = null;
  var _opening = null;

  /* ---------- ابزارهای عمومی ---------- */

  function uid() {
    try {
      if (global.crypto && typeof global.crypto.randomUUID === 'function') {
        return global.crypto.randomUUID();
      }
      if (global.crypto && global.crypto.getRandomValues) {
        var b = new Uint8Array(16);
        global.crypto.getRandomValues(b);
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        var h = [];
        for (var i = 0; i < b.length; i++) h.push((b[i] + 0x100).toString(16).slice(1));
        return h.slice(0, 4).join('') + '-' + h.slice(4, 6).join('') + '-' +
               h.slice(6, 8).join('') + '-' + h.slice(8, 10).join('') + '-' + h.slice(10).join('');
      }
    } catch (e) { /* ادامه با روش پشتیبان */ }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function nowISO() { return new Date().toISOString(); }

  function clone(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    return JSON.parse(JSON.stringify(obj));
  }

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  /* ---------- باز کردن پایگاه داده ---------- */

  function open() {
    if (_db) return Promise.resolve(_db);
    if (_opening) return _opening;

    _opening = new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(new Error('این دستگاه از پایگاه داده محلی پشتیبانی نمی‌کند.'));
        return;
      }

      var req = global.indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = function (ev) {
        var db = req.result;
        var tx = req.transaction;
        upgrade(db, tx, ev.oldVersion || 0);
      };

      req.onsuccess = function () {
        _db = req.result;
        _db.onversionchange = function () {
          try { _db.close(); } catch (e) {}
          _db = null;
        };
        resolve(_db);
      };

      req.onerror = function () {
        reject(req.error || new Error('باز کردن پایگاه داده ممکن نشد.'));
      };

      req.onblocked = function () {
        reject(new Error('نسخه دیگری از برنامه باز است. لطفاً آن را ببندید.'));
      };
    });

    _opening.catch(function () { _opening = null; });
    return _opening;
  }

  function ensureStore(db, name, options) {
    if (db.objectStoreNames.contains(name)) return null;
    return db.createObjectStore(name, options);
  }

  function ensureIndex(store, name, keyPath, options) {
    if (store && !store.indexNames.contains(name)) {
      store.createIndex(name, keyPath, options || {});
    }
  }

  function upgrade(db, tx, oldVersion) {
    /* نسخه ۱: ساخت جدول‌های اصلی */
    if (oldVersion < 1) {
      var users = ensureStore(db, S.users, { keyPath: 'id' });
      ensureIndex(users, 'username', 'username', { unique: true });
      ensureIndex(users, 'role', 'role');
      ensureIndex(users, 'clientId', 'clientId');

      var clients = ensureStore(db, S.clients, { keyPath: 'id' });
      ensureIndex(clients, 'phone', 'phone');
      ensureIndex(clients, 'createdAt', 'createdAt');
      ensureIndex(clients, 'fullName', 'fullName');

      var appts = ensureStore(db, S.appointments, { keyPath: 'id' });
      ensureIndex(appts, 'clientId', 'clientId');
      ensureIndex(appts, 'counselorId', 'counselorId');
      ensureIndex(appts, 'date', 'date');
      ensureIndex(appts, 'status', 'status');

      var pays = ensureStore(db, S.payments, { keyPath: 'id' });
      ensureIndex(pays, 'clientId', 'clientId');
      ensureIndex(pays, 'appointmentId', 'appointmentId');
      ensureIndex(pays, 'paidAt', 'paidAt');

      var notes = ensureStore(db, S.notes, { keyPath: 'id' });
      ensureIndex(notes, 'clientId', 'clientId');
      ensureIndex(notes, 'counselorId', 'counselorId');
      ensureIndex(notes, 'appointmentId', 'appointmentId');
      ensureIndex(notes, 'createdAt', 'createdAt');

      var reports = ensureStore(db, S.reports, { keyPath: 'id' });
      ensureIndex(reports, 'clientId', 'clientId');
      ensureIndex(reports, 'counselorId', 'counselorId');
      ensureIndex(reports, 'appointmentId', 'appointmentId');
      ensureIndex(reports, 'createdAt', 'createdAt');

      ensureStore(db, S.settings, { keyPath: 'key' });

      var outbox = ensureStore(db, S.outbox, { keyPath: 'seq', autoIncrement: true });
      ensureIndex(outbox, 'store', 'store');
      ensureIndex(outbox, 'syncedAt', 'syncedAt');
    }
    /* نسخه‌های بعدی اینجا اضافه می‌شوند و داده‌های قبلی حفظ می‌شوند. */
  }

  /* ---------- اجرای تراکنش ---------- */

  function run(storeNames, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var names = Array.isArray(storeNames) ? storeNames : [storeNames];
        var tx;
        try {
          tx = db.transaction(names, mode);
        } catch (e) {
          reject(e);
          return;
        }
        var out;
        var failed = false;

        tx.oncomplete = function () { if (!failed) resolve(out); };
        tx.onerror = function () { failed = true; reject(tx.error || new Error('خطا در ذخیره اطلاعات.')); };
        tx.onabort = function () { failed = true; reject(tx.error || new Error('عملیات ناتمام ماند.')); };

        try {
          var stores = {};
          names.forEach(function (n) { stores[n] = tx.objectStore(n); });
          var res = fn(names.length === 1 ? stores[names[0]] : stores, tx);
          if (res && typeof res.then === 'function') {
            res.then(function (v) { out = v; }, function (err) {
              failed = true;
              try { tx.abort(); } catch (e) {}
              reject(err);
            });
          } else {
            out = res;
          }
        } catch (err) {
          failed = true;
          try { tx.abort(); } catch (e) {}
          reject(err);
        }
      });
    });
  }

  function reqToPromise(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  /* ---------- صف همگام‌سازی آینده ---------- */

  function logChange(tx, store, op, id, record) {
    if (store === S.outbox || store === S.settings) return;
    try {
      var box = tx.objectStore(S.outbox);
      box.add({
        store: store,
        op: op,                 // create | update | delete
        recordId: id,
        payload: op === 'delete' ? null : clone(record),
        at: nowISO(),
        syncedAt: ''            // خالی یعنی هنوز با سرور هماهنگ نشده
      });
    } catch (e) { /* صف نباید جلوی ذخیره اصلی را بگیرد */ }
  }

  /* ---------- عملیات اصلی ---------- */

  function get(store, id) {
    if (!id) return Promise.resolve(null);
    return run(store, 'readonly', function (os) {
      return reqToPromise(os.get(id));
    }).then(function (r) { return r || null; });
  }

  function getAll(store) {
    return run(store, 'readonly', function (os) {
      return reqToPromise(os.getAll());
    }).then(function (r) { return r || []; });
  }

  function count(store) {
    return run(store, 'readonly', function (os) {
      return reqToPromise(os.count());
    });
  }

  function byIndex(store, indexName, value) {
    return run(store, 'readonly', function (os) {
      if (!os.indexNames.contains(indexName)) return [];
      return reqToPromise(os.index(indexName).getAll(value));
    }).then(function (r) { return r || []; });
  }

  function findOne(store, indexName, value) {
    return run(store, 'readonly', function (os) {
      if (!os.indexNames.contains(indexName)) return null;
      return reqToPromise(os.index(indexName).get(value));
    }).then(function (r) { return r || null; });
  }

  /* فیلتر دلخواه روی جدول */
  function filter(store, predicate) {
    return getAll(store).then(function (rows) {
      return rows.filter(function (row) {
        try { return !!predicate(row); } catch (e) { return false; }
      });
    });
  }

  /* افزودن رکورد تازه */
  function add(store, data, actorId) {
    var rec = clone(data) || {};
    if (!rec.id) rec.id = uid();
    rec.createdAt = rec.createdAt || nowISO();
    rec.updatedAt = rec.createdAt;
    if (actorId && !rec.createdBy) rec.createdBy = actorId;
    rec.deleted = false;

    return run([store, S.outbox], 'readwrite', function (stores, tx) {
      return reqToPromise(stores[store].add(rec)).then(function () {
        logChange(tx, store, 'create', rec.id, rec);
        return rec;
      });
    });
  }

  /* ویرایش رکورد موجود؛ فقط فیلدهای فرستاده‌شده تغییر می‌کنند */
  function update(store, id, changes, actorId) {
    return run([store, S.outbox], 'readwrite', function (stores, tx) {
      var os = stores[store];
      return reqToPromise(os.get(id)).then(function (old) {
        if (!old) throw new Error('رکورد موردنظر پیدا نشد.');
        var rec = clone(old);
        var patch = clone(changes) || {};
        Object.keys(patch).forEach(function (k) {
          if (k === 'id' || k === 'createdAt' || k === 'createdBy') return;
          rec[k] = patch[k];
        });
        rec.updatedAt = nowISO();
        if (actorId) rec.updatedBy = actorId;
        return reqToPromise(os.put(rec)).then(function () {
          logChange(tx, store, 'update', rec.id, rec);
          return rec;
        });
      });
    });
  }

  /* ثبت یا به‌روزرسانی (برای بازیابی و همگام‌سازی) */
  function put(store, data) {
    var rec = clone(data) || {};
    if (!rec.id && store !== S.settings) rec.id = uid();
    if (!rec.updatedAt) rec.updatedAt = nowISO();
    return run([store, S.outbox], 'readwrite', function (stores, tx) {
      return reqToPromise(stores[store].put(rec)).then(function () {
        logChange(tx, store, 'update', rec.id, rec);
        return rec;
      });
    });
  }

  /* ثبت بدون ساختن سابقه همگام‌سازی (مخصوص بازیابی پشتیبان) */
  function putRaw(store, data) {
    return run(store, 'readwrite', function (os) {
      return reqToPromise(os.put(data));
    });
  }

  function remove(store, id) {
    return run([store, S.outbox], 'readwrite', function (stores, tx) {
      return reqToPromise(stores[store].delete(id)).then(function () {
        logChange(tx, store, 'delete', id, null);
        return true;
      });
    });
  }

  function clear(store) {
    return run(store, 'readwrite', function (os) {
      return reqToPromise(os.clear());
    });
  }

  /* ---------- تنظیمات ---------- */

  function getSetting(key, fallback) {
    return get(S.settings, key).then(function (row) {
      return row && typeof row.value !== 'undefined' ? row.value : fallback;
    });
  }

  function setSetting(key, value) {
    return run(S.settings, 'readwrite', function (os) {
      return reqToPromise(os.put({ key: key, value: value, updatedAt: nowISO() }));
    }).then(function () { return value; });
  }

  /* ---------- صف تغییرات ---------- */

  function pendingChanges(limit) {
    return getAll(S.outbox).then(function (rows) {
      var list = rows.filter(function (r) { return !r.syncedAt; });
      list.sort(function (a, b) { return a.seq - b.seq; });
      return typeof limit === 'number' ? list.slice(0, limit) : list;
    });
  }

  function markSynced(seqList) {
    var seqs = Array.isArray(seqList) ? seqList : [seqList];
    return run(S.outbox, 'readwrite', function (os) {
      var stamp = nowISO();
      return Promise.all(seqs.map(function (seq) {
        return reqToPromise(os.get(seq)).then(function (row) {
          if (!row) return null;
          row.syncedAt = stamp;
          return reqToPromise(os.put(row));
        });
      }));
    });
  }

  /* پاک‌کردن سوابق هماهنگ‌شده قدیمی برای سبک ماندن برنامه */
  function trimOutbox(keepDays) {
    var days = typeof keepDays === 'number' ? keepDays : 30;
    var limit = Date.now() - days * 86400000;
    return run(S.outbox, 'readwrite', function (os) {
      return reqToPromise(os.getAll()).then(function (rows) {
        var old = (rows || []).filter(function (r) {
          return r.syncedAt && new Date(r.syncedAt).getTime() < limit;
        });
        return Promise.all(old.map(function (r) { return reqToPromise(os.delete(r.seq)); }));
      });
    });
  }

  /* ---------- پشتیبان‌گیری ---------- */

  function exportAll(options) {
    var opts = options || {};
    var tasks = DATA_STORES.map(function (name) {
      return getAll(name).then(function (rows) { return { name: name, rows: rows }; });
    });
    tasks.push(getAll(S.settings).then(function (rows) { return { name: S.settings, rows: rows }; }));

    return Promise.all(tasks).then(function (parts) {
      var data = {};
      var counts = {};
      parts.forEach(function (p) {
        var rows = p.rows || [];
        if (p.name === S.users && opts.withoutCredentials) {
          rows = rows.map(function (u) {
            var c = clone(u);
            delete c.passwordHash;
            delete c.salt;
            return c;
          });
        }
        data[p.name] = rows;
        counts[p.name] = rows.length;
      });
      return {
        app: APP_ID,
        appName: 'Hamzeh Center',
        schema: DB_VERSION,
        exportedAt: nowISO(),
        counts: counts,
        data: data
      };
    });
  }

  function exportString(options) {
    return exportAll(options).then(function (pkg) {
      return JSON.stringify(pkg, null, 2);
    });
  }

  /* بررسی فایل پشتیبان پیش از بازیابی */
  function inspectBackup(input) {
    var pkg;
    try {
      pkg = typeof input === 'string' ? JSON.parse(input) : input;
    } catch (e) {
      throw new Error('فایل پشتیبان خوانا نیست.');
    }
    if (!isPlainObject(pkg) || !isPlainObject(pkg.data)) {
      throw new Error('ساختار فایل پشتیبان معتبر نیست.');
    }
    if (pkg.app && pkg.app !== APP_ID) {
      throw new Error('این فایل پشتیبان مربوط به برنامه دیگری است.');
    }
    if (pkg.schema && Number(pkg.schema) > DB_VERSION) {
      throw new Error('این فایل پشتیبان مربوط به نسخه جدیدتر برنامه است. ابتدا برنامه را به‌روزرسانی کنید.');
    }
    var summary = { exportedAt: pkg.exportedAt || '', counts: {}, total: 0 };
    DATA_STORES.concat([S.settings]).forEach(function (name) {
      var rows = pkg.data[name];
      var n = Array.isArray(rows) ? rows.length : 0;
      summary.counts[name] = n;
      if (name !== S.settings) summary.total += n;
    });
    return { pkg: pkg, summary: summary };
  }

  /* بازیابی اطلاعات
     mode = 'merge'   : اطلاعات فایل به اطلاعات فعلی اضافه می‌شود (پیش‌فرض و امن)
     mode = 'replace' : اطلاعات فعلی حذف و جای آن اطلاعات فایل می‌نشیند
     در هر دو حالت ابتدا یک پشتیبان ایمنی از وضعیت فعلی ساخته و برگردانده می‌شود. */
  function importAll(input, mode, options) {
    var opts = options || {};
    var checked;
    try {
      checked = inspectBackup(input);
    } catch (e) {
      return Promise.reject(e);
    }
    var pkg = checked.pkg;
    var replace = mode === 'replace';

    if (replace && opts.confirmReplace !== true) {
      return Promise.reject(new Error('برای جایگزینی کامل اطلاعات باید تأیید صریح ثبت شود.'));
    }

    var safety = null;

    return exportString().then(function (snapshot) {
      safety = snapshot;
      return setSetting('lastSafetyBackup', {
        at: nowISO(),
        reason: replace ? 'restore-replace' : 'restore-merge',
        size: snapshot.length
      });
    }).then(function () {
      if (!replace) return null;
      /* فقط جدول‌هایی پاک می‌شوند که در فایل پشتیبان وجود دارند */
      var toClear = DATA_STORES.filter(function (n) { return Array.isArray(pkg.data[n]); });
      return Promise.all(toClear.map(function (n) { return clear(n); }));
    }).then(function () {
      var result = { inserted: 0, updated: 0, skipped: 0, perStore: {} };
      var chain = Promise.resolve();

      DATA_STORES.forEach(function (name) {
        var rows = pkg.data[name];
        if (!Array.isArray(rows)) return;
        result.perStore[name] = { inserted: 0, updated: 0, skipped: 0 };

        chain = chain.then(function () {
          return run(name, 'readwrite', function (os) {
            var seq = Promise.resolve();
            rows.forEach(function (row) {
              if (!isPlainObject(row)) return;
              var rec = clone(row);
              if (!rec.id) rec.id = uid();
              seq = seq.then(function () {
                return reqToPromise(os.get(rec.id)).then(function (existing) {
                  if (!existing) {
                    result.perStore[name].inserted++;
                    result.inserted++;
                    return reqToPromise(os.put(rec));
                  }
                  /* داده موجود فقط وقتی تغییر می‌کند که نسخه فایل تازه‌تر باشد */
                  var oldAt = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
                  var newAt = new Date(rec.updatedAt || rec.createdAt || 0).getTime();
                  if (newAt > oldAt) {
                    result.perStore[name].updated++;
                    result.updated++;
                    return reqToPromise(os.put(rec));
                  }
                  result.perStore[name].skipped++;
                  result.skipped++;
                  return null;
                });
              });
            });
            return seq;
          });
        });
      });

      return chain.then(function () {
        result.safetyBackup = safety;
        result.summary = checked.summary;
        return result;
      });
    });
  }

  /* ---------- حذف کامل اطلاعات (فقط با تأیید صریح) ---------- */

  function wipeAll(confirmText) {
    if (confirmText !== 'DELETE-ALL') {
      return Promise.reject(new Error('برای حذف کامل اطلاعات باید تأیید صریح ثبت شود.'));
    }
    return Promise.all(DATA_STORES.concat([S.outbox]).map(function (n) { return clear(n); }));
  }

  /* ---------- آمار کلی ---------- */

  function stats() {
    var tasks = DATA_STORES.map(function (n) {
      return count(n).then(function (c) { return { name: n, c: c }; });
    });
    return Promise.all(tasks).then(function (list) {
      var out = {};
      list.forEach(function (x) { out[x.name] = x.c; });
      return out;
    });
  }

  /* ---------- خروجی ماژول ---------- */

  global.DB = {
    STORES: S,
    DATA_STORES: DATA_STORES.slice(),
    APP_ID: APP_ID,
    VERSION: DB_VERSION,
    open: open,
    uid: uid,
    nowISO: nowISO,
    clone: clone,
    get: get,
    getAll: getAll,
    count: count,
    byIndex: byIndex,
    findOne: findOne,
    filter: filter,
    add: add,
    update: update,
    put: put,
    putRaw: putRaw,
    remove: remove,
    clear: clear,
    getSetting: getSetting,
    setSetting: setSetting,
    pendingChanges: pendingChanges,
    markSynced: markSynced,
    trimOutbox: trimOutbox,
    exportAll: exportAll,
    exportString: exportString,
    inspectBackup: inspectBackup,
    importAll: importAll,
    wipeAll: wipeAll,
    stats: stats
  };

})(window);

/* پایان فایل db.js */
