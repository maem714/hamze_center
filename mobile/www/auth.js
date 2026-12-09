/* Hamzeh Center - auth.js
   ورود، هش رمز عبور، نشست کاربر، قفل برنامه و کنترل دسترسی نقش‌ها */

(function (global) {
  'use strict';

  /* ---------- ثابت‌ها ---------- */
  var SALT_BYTES   = 16;
  var HASH_ITERS   = 150000;
  var HASH_LEN     = 32;
  var HASH_ALG     = 'SHA-256';
  var SESSION_KEY  = 'hc_session';
  var LOCK_AFTER   = 15 * 60 * 1000;   /* ۱۵ دقیقه بی‌تحرکی -> قفل */
  var MAX_ATTEMPTS = 5;
  var LOCKOUT_MS   = 10 * 60 * 1000;   /* ۱۰ دقیقه قفل پس از تلاش‌های ناموفق */

  /* ---------- نقش‌ها ---------- */
  var ROLES = {
    admin:     'admin',
    secretary: 'secretary',
    counselor: 'counselor',
    client:    'client'
  };

  var ROLE_LABELS = {
    admin:     'مدیر',
    secretary: 'منشی',
    counselor: 'مشاور',
    client:    'مراجع'
  };

  /* مجوزهای هر نقش
     true  = دسترسی کامل
     false = بدون دسترسی
     'own' = فقط دسترسی به داده‌های مرتبط با خودش */
  var PERMISSIONS = {
    admin: {
      dashboard:         true,
      clients_view:      true,
      clients_add:       true,
      clients_edit:      true,
      clients_delete:    true,
      appointments_view: true,
      appointments_add:  true,
      appointments_edit: true,
      appointments_delete: true,
      appointments_approve: true,
      payments_view:     true,
      payments_add:      true,
      payments_edit:     true,
      payments_delete:   true,
      notes_view:        true,
      notes_add:         true,
      notes_edit:        true,
      notes_delete:      true,
      reports_view:      true,
      reports_add:       true,
      reports_edit:      true,
      reports_delete:    true,
      users_view:        true,
      users_add:         true,
      users_edit:        true,
      users_delete:      true,
      analytics:         true,
      backup:            true,
      settings:          true
    },
    secretary: {
      dashboard:         true,
      clients_view:      true,
      clients_add:       true,
      clients_edit:      true,
      clients_delete:    true,
      appointments_view: true,
      appointments_add:  true,
      appointments_edit: true,
      appointments_delete: true,
      appointments_approve: true,
      payments_view:     true,
      payments_add:      true,
      payments_edit:     true,
      payments_delete:   true,
      notes_view:        false,
      notes_add:         false,
      notes_edit:        false,
      notes_delete:      false,
      reports_view:      true,
      reports_add:       false,
      reports_edit:      false,
      reports_delete:    false,
      users_view:        true,
      users_add:         false,
      users_edit:        false,
      users_delete:      false,
      analytics:         true,
      backup:            true,
      settings:          false
    },
    counselor: {
      dashboard:         true,
      clients_view:      true,
      clients_add:       false,
      clients_edit:      false,
      clients_delete:    false,
      appointments_view: 'own',
      appointments_add:  false,
      appointments_edit: 'own',
      appointments_delete: false,
      appointments_approve: 'own',
      payments_view:     false,
      payments_add:      false,
      payments_edit:     false,
      payments_delete:   false,
      notes_view:        'own',
      notes_add:         'own',
      notes_edit:        'own',
      notes_delete:      'own',
      reports_view:      'own',
      reports_add:       'own',
      reports_edit:      'own',
      reports_delete:    false,
      users_view:        false,
      users_add:         false,
      users_edit:        false,
      users_delete:      false,
      analytics:         false,
      backup:            false,
      settings:          false
    },
    client: {
      dashboard:         false,
      clients_view:      false,
      clients_add:       false,
      clients_edit:      false,
      clients_delete:    false,
      appointments_view: 'own',
      appointments_add:  'own',
      appointments_edit: false,
      appointments_delete: false,
      appointments_approve: false,
      payments_view:     'own',
      payments_add:      false,
      payments_edit:     false,
      payments_delete:   false,
      notes_view:        false,
      notes_add:         false,
      notes_edit:        false,
      notes_delete:      false,
      reports_view:      false,
      reports_add:       false,
      reports_edit:      false,
      reports_delete:    false,
      users_view:        false,
      users_add:         false,
      users_edit:        false,
      users_delete:      false,
      analytics:         false,
      backup:            false,
      settings:          false
    }
  };

  /* ---------- وضعیت داخلی ---------- */
  var _session  = null;   /* کاربر وارد شده */
  var _lockTimer = null;  /* تایمر قفل خودکار */
  var _onLock   = null;   /* callback قفل شدن */
  var _failKey  = 'hc_fail_';

  /* ---------- ابزارهای رمزنگاری ---------- */

  function bufToHex(buf) {
    return Array.from(new Uint8Array(buf))
      .map(function (b) { return ('00' + b.toString(16)).slice(-2); })
      .join('');
  }

  function hexToBuf(hex) {
    var bytes = new Uint8Array(hex.length / 2);
    for (var i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes.buffer;
  }

  function randomSalt() {
    var arr = new Uint8Array(SALT_BYTES);
    global.crypto.getRandomValues(arr);
    return bufToHex(arr.buffer);
  }

  function hashPassword(password, saltHex) {
    var enc = new TextEncoder();
    return global.crypto.subtle.importKey(
      'raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']
    ).then(function (key) {
      return global.crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: hexToBuf(saltHex),
          iterations: HASH_ITERS,
          hash: HASH_ALG
        },
        key,
        HASH_LEN * 8
      );
    }).then(function (bits) {
      return bufToHex(bits);
    });
  }

  function verifyPassword(password, saltHex, storedHash) {
    return hashPassword(password, saltHex).then(function (h) {
      /* مقایسه ثابت‌زمان برای جلوگیری از timing attack */
      if (h.length !== storedHash.length) return false;
      var diff = 0;
      for (var i = 0; i < h.length; i++) {
        diff |= h.charCodeAt(i) ^ storedHash.charCodeAt(i);
      }
      return diff === 0;
    });
  }

  /* ---------- قفل تلاش‌های ناموفق ---------- */

  function failKey(username) { return _failKey + (username || '').toLowerCase(); }

  function getFailInfo(username) {
    try {
      var raw = localStorage.getItem(failKey(username));
      return raw ? JSON.parse(raw) : { count: 0, until: 0 };
    } catch (e) { return { count: 0, until: 0 }; }
  }

  function recordFail(username) {
    var info = getFailInfo(username);
    info.count = (info.count || 0) + 1;
    if (info.count >= MAX_ATTEMPTS) {
      info.until = Date.now() + LOCKOUT_MS;
    }
    try { localStorage.setItem(failKey(username), JSON.stringify(info)); } catch (e) {}
    return info;
  }

  function clearFail(username) {
    try { localStorage.removeItem(failKey(username)); } catch (e) {}
  }

  function isLockedOut(username) {
    var info = getFailInfo(username);
    if (info.until && Date.now() < info.until) {
      var mins = Math.ceil((info.until - Date.now()) / 60000);
      return { locked: true, minutes: mins };
    }
    if (info.until && Date.now() >= info.until) {
      clearFail(username);
    }
    return { locked: false };
  }

  /* ---------- نشست ---------- */

  function saveSession(user) {
    var sess = {
      id:        user.id,
      username:  user.username,
      fullName:  user.fullName,
      role:      user.role,
      clientId:  user.clientId || null,
      loginAt:   DB.nowISO()
    };
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(sess)); } catch (e) {}
    _session = sess;
    return sess;
  }

  function loadSession() {
    if (_session) return _session;
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (raw) { _session = JSON.parse(raw); }
    } catch (e) { _session = null; }
    return _session;
  }

  function clearSession() {
    _session = null;
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  /* ---------- قفل خودکار ---------- */

  function resetLockTimer() {
    if (_lockTimer) clearTimeout(_lockTimer);
    if (!_session) return;
    _lockTimer = setTimeout(function () {
      lockApp();
    }, LOCK_AFTER);
  }

  function lockApp() {
    if (_lockTimer) { clearTimeout(_lockTimer); _lockTimer = null; }
    if (typeof _onLock === 'function') _onLock();
  }

  function setLockCallback(fn) { _onLock = fn; }

  /* ثبت تحرک کاربر برای ری‌ست تایمر قفل */
  function attachActivityListeners() {
    var events = ['touchstart', 'touchend', 'mousedown', 'keydown', 'scroll'];
    events.forEach(function (ev) {
      document.addEventListener(ev, resetLockTimer, { passive: true });
    });
  }

  /* ---------- مقداردهی اولیه ---------- */

  /* اگر هیچ کاربری در پایگاه داده نبود یک مدیر پیش‌فرض می‌سازد */
  function ensureDefaultAdmin() {
    return DB.getAll(DB.STORES.users).then(function (users) {
      if (users && users.length > 0) return null;
      var salt = randomSalt();
      return hashPassword('Admin@1234', salt).then(function (hash) {
        return DB.add(DB.STORES.users, {
          username:     'admin',
          fullName:     'مدیر سیستم',
          role:         ROLES.admin,
          phone:        '',
          specialty:    '',
          active:       true,
          passwordHash: hash,
          salt:         salt,
          clientId:     null
        });
      });
    });
  }

  /* ---------- ورود ---------- */

  function login(username, password) {
    if (!username || !password) {
      return Promise.reject(new Error('نام کاربری و رمز عبور الزامی است.'));
    }

    var uname = (username || '').trim().toLowerCase();

    var lockStatus = isLockedOut(uname);
    if (lockStatus.locked) {
      return Promise.reject(new Error(
        'حساب به مدت ' + lockStatus.minutes + ' دقیقه قفل شده است.'
      ));
    }

    return DB.findOne(DB.STORES.users, 'username', uname).then(function (user) {
      if (!user) {
        recordFail(uname);
        throw new Error('نام کاربری یا رمز عبور اشتباه است.');
      }
      if (!user.active) {
        throw new Error('حساب کاربری غیرفعال است. با مدیر تماس بگیرید.');
      }
      return verifyPassword(password, user.salt, user.passwordHash).then(function (ok) {
        if (!ok) {
          var info = recordFail(uname);
          var left = MAX_ATTEMPTS - (info.count || 0);
          if (left > 0) {
            throw new Error('رمز عبور اشتباه است. ' + left + ' تلاش باقی است.');
          }
          throw new Error('رمز عبور اشتباه است. حساب قفل شد.');
        }
        clearFail(uname);
        var sess = saveSession(user);
        resetLockTimer();
        attachActivityListeners();
        return sess;
      });
    });
  }

  /* ---------- ورود با تأیید قفل ---------- */

  function unlockWithPassword(password) {
    var sess = loadSession();
    if (!sess) return Promise.reject(new Error('نشست فعالی پیدا نشد.'));
    return DB.get(DB.STORES.users, sess.id).then(function (user) {
      if (!user || !user.active) throw new Error('حساب کاربری معتبر نیست.');
      return verifyPassword(password, user.salt, user.passwordHash).then(function (ok) {
        if (!ok) {
          recordFail(sess.username);
          throw new Error('رمز عبور اشتباه است.');
        }
        clearFail(sess.username);
        resetLockTimer();
        return sess;
      });
    });
  }

  /* ---------- خروج ---------- */

  function logout() {
    if (_lockTimer) { clearTimeout(_lockTimer); _lockTimer = null; }
    clearSession();
  }

  /* ---------- تغییر رمز عبور ---------- */

  function changePassword(userId, oldPassword, newPassword) {
    if (!newPassword || newPassword.length < 8) {
      return Promise.reject(new Error('رمز عبور جدید باید حداقل ۸ کاراکتر باشد.'));
    }
    return DB.get(DB.STORES.users, userId).then(function (user) {
      if (!user) throw new Error('کاربر پیدا نشد.');
      return verifyPassword(oldPassword, user.salt, user.passwordHash).then(function (ok) {
        if (!ok) throw new Error('رمز عبور فعلی اشتباه است.');
        var salt = randomSalt();
        return hashPassword(newPassword, salt).then(function (hash) {
          return DB.update(DB.STORES.users, userId, {
            passwordHash: hash,
            salt: salt
          });
        });
      });
    });
  }

  /* تنظیم رمز عبور بدون نیاز به رمز قبلی (فقط مدیر) */
  function setPassword(userId, newPassword) {
    if (!newPassword || newPassword.length < 8) {
      return Promise.reject(new Error('رمز عبور باید حداقل ۸ کاراکتر باشد.'));
    }
    var salt = randomSalt();
    return hashPassword(newPassword, salt).then(function (hash) {
      return DB.update(DB.STORES.users, userId, {
        passwordHash: hash,
        salt: salt
      });
    });
  }

  /* ---------- کنترل دسترسی ---------- */

  function can(permission, record) {
    var sess = _session || loadSession();
    if (!sess) return false;
    var role = sess.role;
    var perms = PERMISSIONS[role];
    if (!perms) return false;
    var val = perms[permission];
    if (val === true) return true;
    if (!val) return false;
    /* val === 'own' */
    if (!record) return true;   /* برای نمایش دکمه‌ها قبل از لود داده */
    if (role === ROLES.counselor) {
      return record.counselorId === sess.id || record.createdBy === sess.id;
    }
    if (role === ROLES.client) {
      return record.clientId === sess.clientId ||
             record.id === sess.clientId ||
             record.createdBy === sess.id;
    }
    return false;
  }

  function require(permission, record) {
    if (!can(permission, record)) {
      throw new Error('شما مجاز به انجام این عملیات نیستید.');
    }
  }

  function currentUser() { return _session || loadSession(); }

  function isLoggedIn() {
    var sess = loadSession();
    return !!(sess && sess.id && sess.role);
  }

  function roleLabel(role) { return ROLE_LABELS[role] || role || ''; }

  /* ---------- خروجی ماژول ---------- */

  global.Auth = {
    ROLES:              ROLES,
    ROLE_LABELS:        ROLE_LABELS,
    PERMISSIONS:        PERMISSIONS,
    hashPassword:       hashPassword,
    verifyPassword:     verifyPassword,
    randomSalt:         randomSalt,
    ensureDefaultAdmin: ensureDefaultAdmin,
    login:              login,
    unlockWithPassword: unlockWithPassword,
    logout:             logout,
    lockApp:            lockApp,
    setLockCallback:    setLockCallback,
    resetLockTimer:     resetLockTimer,
    changePassword:     changePassword,
    setPassword:        setPassword,
    can:                can,
    require:            require,
    currentUser:        currentUser,
    isLoggedIn:         isLoggedIn,
    roleLabel:          roleLabel,
    loadSession:        loadSession,
    clearSession:       clearSession
  };

})(window);

/* پایان فایل auth.js */
