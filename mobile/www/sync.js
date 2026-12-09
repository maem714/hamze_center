/* Hamzeh Center - sync.js
   وضعیت اتصال و همگام‌سازی آینده با سرور مرکزی (Django API)
   در نسخه آفلاین فعلی تا زمانی که آدرس سرور تنظیم نشده، هیچ داده‌ای ارسال نمی‌شود. */

(function (global) {
  'use strict';

  var SETTING_SERVER = 'sync.serverUrl';
  var SETTING_TOKEN  = 'sync.token';
  var SETTING_LAST   = 'sync.lastPullAt';
  var SETTING_AUTO   = 'sync.auto';
  var BATCH_SIZE     = 100;
  var TIMEOUT_MS     = 20000;

  var _online   = typeof navigator !== 'undefined' && 'onLine' in navigator ? navigator.onLine : true;
  var _busy     = false;
  var _listeners = [];
  var _lastResult = null;

  /* ---------- ابزار ---------- */

  function emit(event, data) {
    _listeners.forEach(function (fn) {
      try { fn(event, data); } catch (e) { /* شنونده نباید همگام‌سازی را خراب کند */ }
    });
  }

  function onChange(fn) {
    if (typeof fn === 'function') _listeners.push(fn);
  }

  function isOnline() { return _online; }

  function updateBadge() {
    var el = document.getElementById('sync-badge');
    if (!el) return;
    getServerUrl().then(function (url) {
      if (!url) {
        el.textContent = 'آفلاین';
        el.classList.remove('online');
        el.title = 'نسخه آفلاین؛ اطلاعات فقط روی همین دستگاه ذخیره می‌شود';
        return;
      }
      if (_busy) {
        el.textContent = 'در حال همگام‌سازی';
        el.classList.add('online');
      } else if (_online) {
        el.textContent = 'متصل';
        el.classList.add('online');
        el.title = 'متصل به سرور مرکزی';
      } else {
        el.textContent = 'بدون اینترنت';
        el.classList.remove('online');
        el.title = 'تغییرات ذخیره می‌شوند و پس از اتصال ارسال خواهند شد';
      }
    });
  }

  function fetchWithTimeout(url, options) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var opts = options || {};
    if (controller) opts.signal = controller.signal;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, TIMEOUT_MS);
    return fetch(url, opts).then(function (res) {
      clearTimeout(timer);
      return res;
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function normalizeUrl(url) {
    var u = (url || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    return u.replace(/\/+$/, '');
  }

  /* ---------- تنظیمات سرور ---------- */

  function getServerUrl() { return DB.getSetting(SETTING_SERVER, ''); }
  function getToken()     { return DB.getSetting(SETTING_TOKEN, ''); }
  function getAuto()      { return DB.getSetting(SETTING_AUTO, true); }

  function setServer(url, token) {
    var clean = normalizeUrl(url);
    if (clean && !/^https:\/\//i.test(clean) && !/^http:\/\/(localhost|127\.0\.0\.1|10\.|192\.168\.)/i.test(clean)) {
      return Promise.reject(new Error('آدرس سرور باید با https شروع شود.'));
    }
    return DB.setSetting(SETTING_SERVER, clean).then(function () {
      return DB.setSetting(SETTING_TOKEN, token || '');
    }).then(function () {
      updateBadge();
      emit('config', { serverUrl: clean });
      return clean;
    });
  }

  function clearServer() {
    return DB.setSetting(SETTING_SERVER, '').then(function () {
      return DB.setSetting(SETTING_TOKEN, '');
    }).then(function () {
      return DB.setSetting(SETTING_LAST, '');
    }).then(function () {
      updateBadge();
      emit('config', { serverUrl: '' });
    });
  }

  function setAuto(flag) {
    return DB.setSetting(SETTING_AUTO, !!flag);
  }

  function apiRequest(path, method, body) {
    return Promise.all([getServerUrl(), getToken()]).then(function (cfg) {
      var base = cfg[0];
      var token = cfg[1];
      if (!base) throw new Error('آدرس سرور تنظیم نشده است.');
      var headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
      if (token) headers['Authorization'] = 'Token ' + token;
      return fetchWithTimeout(base + path, {
        method: method || 'GET',
        headers: headers,
        body: body ? JSON.stringify(body) : undefined
      }).then(function (res) {
        if (res.status === 401 || res.status === 403) {
          throw new Error('دسترسی به سرور مجاز نیست. دوباره وارد شوید.');
        }
        if (!res.ok) {
          throw new Error('خطای سرور (' + res.status + ')');
        }
        return res.json();
      });
    });
  }

  /* ---------- ورود به سرور (برای نسخه آنلاین) ---------- */

  function loginRemote(username, password) {
    return getServerUrl().then(function (base) {
      if (!base) throw new Error('آدرس سرور تنظیم نشده است.');
      return fetchWithTimeout(base + '/api/auth/login/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ username: username, password: password })
      });
    }).then(function (res) {
      if (!res.ok) throw new Error('ورود به سرور ناموفق بود.');
      return res.json();
    }).then(function (data) {
      var token = data.token || data.access || '';
      if (!token) throw new Error('سرور توکن معتبر برنگرداند.');
      return DB.setSetting(SETTING_TOKEN, token).then(function () { return data; });
    });
  }

  /* ---------- ارسال تغییرات محلی ---------- */

  function pushChanges() {
    return DB.pendingChanges(BATCH_SIZE).then(function (changes) {
      if (!changes.length) return { pushed: 0 };
      var payload = {
        device: getDeviceId(),
        changes: changes.map(function (c) {
          return {
            seq: c.seq,
            store: c.store,
            op: c.op,
            recordId: c.recordId,
            payload: c.payload,
            at: c.at
          };
        })
      };
      return apiRequest('/api/sync/push/', 'POST', payload).then(function (resp) {
        var accepted = Array.isArray(resp.accepted) ? resp.accepted : changes.map(function (c) { return c.seq; });
        return DB.markSynced(accepted).then(function () {
          /* اگر سرور نسخه‌ای تازه‌تر داشت، همان‌جا برمی‌گرداند */
          var conflicts = Array.isArray(resp.conflicts) ? resp.conflicts : [];
          return applyRemote(conflicts).then(function () {
            return { pushed: accepted.length, conflicts: conflicts.length };
          });
        });
      });
    });
  }

  /* ---------- دریافت تغییرات سرور ---------- */

  function pullChanges() {
    return DB.getSetting(SETTING_LAST, '').then(function (since) {
      var q = since ? '?since=' + encodeURIComponent(since) : '';
      return apiRequest('/api/sync/pull/' + q, 'GET').then(function (resp) {
        var items = Array.isArray(resp.changes) ? resp.changes : [];
        return applyRemote(items).then(function (applied) {
          var stamp = resp.serverTime || DB.nowISO();
          return DB.setSetting(SETTING_LAST, stamp).then(function () {
            return { pulled: items.length, applied: applied };
          });
        });
      });
    });
  }

  /* اعمال رکوردهای سرور روی پایگاه محلی
     قانون حل تعارض: تازه‌ترین updatedAt برنده است؛ در تساوی، نسخه سرور. */
  function applyRemote(items) {
    var applied = 0;
    var chain = Promise.resolve();
    items.forEach(function (item) {
      if (!item || !item.store || DB.DATA_STORES.indexOf(item.store) === -1) return;
      chain = chain.then(function () {
        if (item.op === 'delete') {
          return DB.get(item.store, item.recordId).then(function (local) {
            if (!local) return null;
            applied++;
            return DB.putRaw(item.store, Object.assign({}, local, {
              deleted: true,
              updatedAt: item.at || DB.nowISO()
            }));
          });
        }
        var rec = item.payload;
        if (!rec || !rec.id) return null;
        return DB.get(item.store, rec.id).then(function (local) {
          if (!local) { applied++; return DB.putRaw(item.store, rec); }
          var localAt  = new Date(local.updatedAt || local.createdAt || 0).getTime();
          var remoteAt = new Date(rec.updatedAt || rec.createdAt || 0).getTime();
          if (remoteAt >= localAt) { applied++; return DB.putRaw(item.store, rec); }
          return null;
        });
      });
    });
    return chain.then(function () { return applied; });
  }

  /* ---------- همگام‌سازی کامل ---------- */

  function syncNow() {
    if (_busy) return Promise.resolve({ skipped: 'busy' });
    return getServerUrl().then(function (url) {
      if (!url) return { skipped: 'no-server' };
      if (!_online) return { skipped: 'offline' };
      _busy = true;
      updateBadge();
      emit('start');
      return pushChanges().then(function (p) {
        return pullChanges().then(function (q) {
          return DB.trimOutbox(30).then(function () {
            var result = { pushed: p.pushed || 0, conflicts: p.conflicts || 0, pulled: q.pulled || 0, applied: q.applied || 0, at: DB.nowISO() };
            _lastResult = result;
            emit('done', result);
            return result;
          });
        });
      }).catch(function (err) {
        _lastResult = { error: err.message, at: DB.nowISO() };
        emit('error', _lastResult);
        throw err;
      }).then(function (r) {
        _busy = false;
        updateBadge();
        return r;
      }, function (err) {
        _busy = false;
        updateBadge();
        throw err;
      });
    });
  }

  function pendingCount() {
    return DB.pendingChanges().then(function (list) { return list.length; });
  }

  function lastResult() { return _lastResult; }

  /* ---------- شناسه دستگاه ---------- */

  function getDeviceId() {
    var key = 'hc_device_id';
    try {
      var id = localStorage.getItem(key);
      if (!id) {
        id = DB.uid();
        localStorage.setItem(key, id);
      }
      return id;
    } catch (e) { return 'unknown-device'; }
  }

  /* ---------- راه‌اندازی ---------- */

  function init() {
    global.addEventListener('online', function () {
      _online = true;
      updateBadge();
      emit('online');
      getAuto().then(function (auto) {
        if (auto) syncNow().catch(function () {});
      });
    });
    global.addEventListener('offline', function () {
      _online = false;
      updateBadge();
      emit('offline');
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        updateBadge();
        getAuto().then(function (auto) {
          if (auto && _online) syncNow().catch(function () {});
        });
      }
    });
    updateBadge();
  }

  /* ---------- خروجی ماژول ---------- */

  global.Sync = {
    init:         init,
    isOnline:     isOnline,
    onChange:     onChange,
    updateBadge:  updateBadge,
    getServerUrl: getServerUrl,
    setServer:    setServer,
    clearServer:  clearServer,
    setAuto:      setAuto,
    getAuto:      getAuto,
    loginRemote:  loginRemote,
    syncNow:      syncNow,
    pendingCount: pendingCount,
    lastResult:   lastResult,
    getDeviceId:  getDeviceId
  };

})(window);

/* پایان فایل sync.js */
