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

  /* ---------- قفل تلاش‌های 
