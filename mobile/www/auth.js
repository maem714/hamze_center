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
  var LOCK_AFTER   = 15 * 60 * 1000;   /*
