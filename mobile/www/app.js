/* Hamzeh Center - app.js
   بخش ۱ از ۳: هسته برنامه، ورود، منو، نقش‌ها و داشبورد */

(function (global) {
  'use strict';

  var App = global.HC = global.HC || {};

  /* منشی باید دقیقاً همان دسترسی مدیر را داشته باشد. */
  if (global.Auth && Auth.PERMISSIONS) {
    Auth.PERMISSIONS.secretary = Object.assign(
      {},
      Auth.PERMISSIONS.admin
    );
  }

  App.state = {
    page: 'dashboard',
    params: {},
    user: null,
    locked: false
  };

  App.pages = App.pages || {};
  App.actions = App.actions || {};

  App.labels = {
    roles: {
      admin: 'مدیر',
      secretary: 'منشی',
      counselor: 'مشاور',
      client: 'مراجع'
    },
    appointmentStatus: {
      pending: 'در انتظار تأیید',
      approved: 'تأییدشده',
      rejected: 'ردشده',
      cancelled: 'لغوشده',
      done: 'انجام‌شده'
    },
    sessionTypes: {
      individual: 'فردی',
      couple: 'زوج‌درمانی',
      family: 'خانواده',
      child: 'کودک',
      other: 'سایر'
    },
    methods: {
      in_person: 'حضوری',
      online: 'آنلاین'
    },
    paymentMethods: {
      cash: 'نقدی',
      card: 'کارت‌خوان',
      transfer: 'انتقال بانکی',
      online: 'پرداخت آنلاین',
      other: 'سایر'
    }
  };

  App.navItems = [
    { id: 'dashboard', label: 'داشبورد', icon: '⌂', permission: 'dashboard' },
    { id: 'clientPanel', label: 'پنل مراجع', icon: '◉', role: 'client' },
    { id: 'clients', label: 'مراجعان', icon: '👥', permission: 'clients_view' },
    { id: 'appointments', label: 'نوبت‌ها و تقویم', icon: '📅', permission: 'appointments_view' },
    { id: 'staff', label: 'کارکنان و مشاوران', icon: '🧑‍⚕️', permission: 'users_view' },
    { id: 'payments', label: 'پرداخت‌ها', icon: '💳', permission: 'payments_view' },
    { id: 'notes', label: 'پرونده‌های محرمانه', icon: '🔒', permission: 'notes_view' },
    { id: 'reports', label: 'گزارش جلسات', icon: '📝', permission: 'reports_view' },
    { id: 'analytics', label: 'گزارش‌های مدیریتی', icon: '📊', permission: 'analytics' },
    { id: 'backup', label: 'پشتیبان‌گیری', icon: '💾', permission: 'backup' },
    { id: 'settings', label: 'تنظیمات', icon: '⚙️', permission: 'settings' }
  ];

  App.pageTitles = {
    dashboard: 'داشبورد',
    clientPanel: 'پنل مراجع',
    clients: 'مدیریت مراجعان',
    clientDetails: 'جزئیات مراجع',
    appointments: 'نوبت‌ها و تقویم',
    staff: 'کارکنان و مشاوران',
    payments: 'پرداخت‌ها',
    notes: 'پرونده‌های محرمانه',
    reports: 'گزارش جلسات',
    analytics: 'گزارش‌های مدیریتی',
    backup: 'پشتیبان‌گیری و بازیابی',
    settings: 'تنظیمات'
  };

  /* ---------- ابزارهای عمومی ---------- */

  App.$ = function (selector, root) {
    return (root || document).querySelector(selector);
  };

  App.$$ = function (selector, root) {
    return Array.prototype.slice.call(
      (root || document).querySelectorAll(selector)
    );
  };

  App.escape = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  };

  App.normalizeDigits = function (value) {
    var fa = '۰۱۲۳۴۵۶۷۸۹';
    var ar = '٠١٢٣٤٥٦٧٨٩';

    return String(value == null ? '' : value)
      .replace(/[۰-۹]/g, function (d) {
        return fa.indexOf(d);
      })
      .replace(/[٠-٩]/g, function (d) {
        return ar.indexOf(d);
      });
  };

  App.formatNumber = function (value) {
    var n = Number(value || 0);
    return new Intl.NumberFormat('fa-IR').format(n);
  };

  App.formatMoney = function (value) {
    return App.formatNumber(value) + ' ریال';
  };

  App.formatDate = function (value, withTime) {
    if (!value) return 'ثبت نشده';

    try {
      var d = new Date(value);

      if (isNaN(d.getTime())) {
        return App.escape(value);
      }

      return new Intl.DateTimeFormat('fa-IR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: withTime ? '2-digit' : undefined,
        minute: withTime ? '2-digit' : undefined
      }).format(d);
    } catch (e) {
      return App.escape(value);
    }
  };

  App.today = function () {
    var d = new Date();
    var offset = d.getTimezoneOffset();
    return new Date(d.getTime() - offset * 60000)
      .toISOString()
      .slice(0, 10);
  };

  App.dateTimeLocal = function (value) {
    if (!value) return '';

    try {
      var d = new Date(value);
      var offset = d.getTimezoneOffset();

      return new Date(d.getTime() - offset * 60000)
        .toISOString()
        .slice(0, 16);
    } catch (e) {
      return '';
    }
  };

  App.fullName = function (row) {
    if (!row) return 'نامشخص';

    return (
      row.fullName ||
      [row.firstName, row.lastName].filter(Boolean).join(' ') ||
      row.username ||
      'نامشخص'
    );
  };

  App.initial = function (name) {
    var text = String(name || 'ح').trim();
    return App.escape(text.charAt(0) || 'ح');
  };

  App.statusBadge = function (status) {
    var css = {
      pending: 'badge-pending',
      approved: 'badge-approved',
      rejected: 'badge-rejected',
      cancelled: 'badge-cancelled',
      done: 'badge-done'
    };

    return '<span class="badge ' +
      (css[status] || '') +
      '">' +
      App.escape(App.labels.appointmentStatus[status] || status || 'نامشخص') +
      '</span>';
  };

  App.isActiveRecord = function (row) {
    return row && row.deleted !== true;
  };

  App.formData = function (form) {
    var data = {};
    var fd = new FormData(form);

    fd.forEach(function (value, key) {
      data[key] = typeof value === 'string' ? value.trim() : value;
    });

    App.$$('input[type="checkbox"]', form).forEach(function (input) {
      data[input.name] = input.checked;
    });

    return data;
  };

  App.validateRequired = function (form) {
    var valid = true;

    App.$$('[required]', form).forEach(function (input) {
      var value = String(input.value || '').trim();
      input.classList.toggle('invalid', !value);

      if (!value) valid = false;
    });

    if (!valid) {
      App.toast('لطفاً همه فیلدهای الزامی را تکمیل کنید.', 'error');
    }

    return valid;
  };

  /* ---------- پیام و پنجره ---------- */

  App.toast = function (message, type) {
    var root = App.$('#toast-root');
    if (!root) return;

    var toast = document.createElement('div');
    toast.className = 'toast toast-' + (type || 'info');
    toast.textContent = message;
    root.appendChild(toast);

    setTimeout(function () {
      toast.classList.add('hide');

      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, 3200);
  };

  App.closeModal = function () {
    var root = App.$('#modal-root');
    if (root) root.innerHTML = '';
  };

  App.modal = function (options) {
    var opts = options || {};
    var root = App.$('#modal-root');

    if (!root) return;

    root.innerHTML =
      '<div class="modal-backdrop" id="active-modal">' +
        '<section class="modal" role="dialog" aria-modal="true">' +
          '<header class="modal-head">' +
            '<h2 class="modal-title">' + App.escape(opts.title || '') + '</h2>' +
            '<button class="modal-close" type="button" data-close-modal aria-label="بستن">×</button>' +
          '</header>' +
          '<div class="modal-body">' + (opts.body || '') + '</div>' +
          (opts.footer
            ? '<footer class="modal-foot">' + opts.footer + '</footer>'
            : '') +
        '</section>' +
      '</div>';

    App.$$('[data-close-modal]', root).forEach(function (button) {
      button.addEventListener('click', App.closeModal);
    });

    var backdrop = App.$('#active-modal', root);

    if (backdrop) {
      backdrop.addEventListener('click', function (event) {
        if (event.target === backdrop && opts.fixed !== true) {
          App.closeModal();
        }
      });
    }
  };

  App.confirm = function (message, onConfirm, danger) {
    App.modal({
      title: 'تأیید عملیات',
      body:
        '<p class="confirm-text">' +
        App.escape(message) +
        '</p>',
      footer:
        '<button class="btn btn-ghost" type="button" data-close-modal>انصراف</button>' +
        '<button class="btn ' +
        (danger ? 'btn-danger' : 'btn-primary') +
        '" type="button" id="confirm-action">تأیید</button>'
    });

    var button = App.$('#confirm-action');

    if (button) {
      button.addEventListener('click', function () {
        button.disabled = true;

        Promise.resolve()
          .then(onConfirm)
          .then(function () {
            App.closeModal();
          })
          .catch(function (error) {
            button.disabled = false;
            App.toast(error.message || 'انجام عملیات ممکن نشد.', 'error');
          });
      });
    }
  };

  App.loading = function () {
    return (
      '<div class="text-center">' +
        '<div class="spinner spinner-dark"></div>' +
        '<p class="muted small">در حال دریافت اطلاعات...</p>' +
      '</div>'
    );
  };

  App.empty = function (text, icon) {
    return (
      '<div class="empty">' +
        '<div class="empty-icon">' + App.escape(icon || '◌') + '</div>' +
        '<p class="empty-text">' + App.escape(text || 'اطلاعاتی ثبت نشده است.') + '</p>' +
      '</div>'
    );
  };

  /* ---------- محدودکردن واقعی داده‌های قابل مشاهده ---------- */

  App.visibleRecords = function (store, rows) {
    var user = Auth.currentUser();
    var list = (rows || []).filter(App.isActiveRecord);

    if (!user) return [];

    if (user.role === 'admin' || user.role === 'secretary') {
      return list;
    }

    if (user.role === 'counselor') {
      if (store === DB.STORES.users) return [];

      if (store === DB.STORES.clients) {
        return Promise.all([
          DB.getAll(DB.STORES.appointments),
          DB.getAll(DB.STORES.notes),
          DB.getAll(DB.STORES.reports)
        ]).then(function (parts) {
          var ids = {};

          parts.forEach(function (records) {
            records.forEach(function (row) {
              if (
                row.counselorId === user.id &&
                row.clientId &&
                row.deleted !== true
              ) {
                ids[row.clientId] = true;
              }
            });
          });

          return list.filter(function (client) {
            return !!ids[client.id];
          });
        });
      }

      if (
        store === DB.STORES.appointments ||
        store === DB.STORES.notes ||
        store === DB.STORES.reports
      ) {
        return list.filter(function (row) {
          return row.counselorId === user.id;
        });
      }

      return [];
    }

    if (user.role === 'client') {
      if (store === DB.STORES.clients) {
        return list.filter(function (row) {
          return row.id === user.clientId;
        });
      }

      if (
        store === DB.STORES.appointments ||
        store === DB.STORES.payments
      ) {
        return list.filter(function (row) {
          return row.clientId === user.clientId;
        });
      }

      return [];
    }

    return [];
  };

  App.getVisible = function (store) {
    return DB.getAll(store).then(function (rows) {
      return Promise.resolve(App.visibleRecords(store, rows));
    });
  };

  App.requirePermission = function (permission, record) {
    if (!Auth.can(permission, record)) {
      throw new Error('شما اجازه انجام این عملیات را ندارید.');
    }
  };

  /* ---------- منوی کشویی ---------- */

  App.canShowNav = function (item) {
    var user = Auth.currentUser();

    if (!user) return false;
    if (item.role) return user.role === item.role;
    if (!item.permission) return true;

    return Auth.can(item.permission);
  };

  App.renderNav = function () {
    var list = App.$('#nav-list');
    var user = Auth.currentUser();

    if (!list || !user) return;

    list.innerHTML = App.navItems
      .filter(App.canShowNav)
      .map(function (item) {
        return (
          '<li>' +
            '<button class="nav-item ' +
            (App.state.page === item.id ? 'active' : '') +
            '" type="button" data-page="' + App.escape(item.id) + '">' +
              '<span class="nav-icon">' + item.icon + '</span>' +
              '<span class="nav-label">' + App.escape(item.label) + '</span>' +
            '</button>' +
          '</li>'
        );
      })
      .join('');

    var userName = App.$('#user-name');
    var userRole = App.$('#user-role');

    if (userName) userName.textContent = user.fullName || user.username;
    if (userRole) userRole.textContent = Auth.roleLabel(user.role);

    App.$$('[data-page]', list).forEach(function (button) {
      button.addEventListener('click', function () {
        App.go(button.getAttribute('data-page'));
        App.closeDrawer();
      });
    });
  };

  App.openDrawer = function () {
    var drawer = App.$('#drawer');
    var backdrop = App.$('#drawer-backdrop');
    var menu = App.$('#menu-btn');

    if (drawer) {
      drawer.classList.add('open');
      drawer.setAttribute('aria-hidden', 'false');
    }

    if (backdrop) backdrop.hidden = false;
    if (menu) menu.setAttribute('aria-expanded', 'true');
  };

  App.closeDrawer = function () {
    var drawer = App.$('#drawer');
    var backdrop = App.$('#drawer-backdrop');
    var menu = App.$('#menu-btn');

    if (drawer) {
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
    }

    if (backdrop) backdrop.hidden = true;
    if (menu) menu.setAttribute('aria-expanded', 'false');
  };

  /* ---------- مسیریابی داخلی ---------- */

  App.go = function (page, params) {
    var requested = page || 'dashboard';
    var item = App.navItems.find(function (row) {
      return row.id === requested;
    });

    if (item && !App.canShowNav(item)) {
      App.toast('دسترسی به این بخش برای شما مجاز نیست.', 'error');
      requested = Auth.currentUser().role === 'client'
        ? 'clientPanel'
        : 'dashboard';
    }

    App.state.page = requested;
    App.state.params = params || {};

    var title = App.$('#page-title');
    var view = App.$('#view');

    if (title) {
      title.textContent = App.pageTitles[requested] || 'Hamzeh Center';
    }

    if (view) {
      view.innerHTML = App.loading();
      view.focus();
    }

    App.renderNav();

    var renderer = App.pages[requested];

    if (typeof renderer !== 'function') {
      if (view) {
        view.innerHTML = App.empty(
          'این بخش در حال بارگذاری است.',
          '⌛'
        );
      }
      return;
    }

    Promise.resolve()
      .then(function () {
        return renderer(App.state.params);
      })
      .then(function (html) {
        if (
          App.state.page === requested &&
          view &&
          typeof html === 'string'
        ) {
          view.innerHTML = html;
        }

        if (
          App.state.page === requested &&
          typeof App.actions[requested] === 'function'
        ) {
          App.actions[requested](App.state.params);
        }
      })
      .catch(function (error) {
        if (view) {
          view.innerHTML =
            '<div class="notice notice-danger">' +
            App.escape(error.message || 'نمایش این بخش ممکن نشد.') +
            '</div>';
        }
      });
  };

  App.refresh = function () {
    App.go(App.state.page, App.state.params);
  };

  /* ---------- صفحه ورود ---------- */

  App.showLogin = function () {
    var splash = App.$('#splash');
    var authScreen = App.$('#auth-screen');
    var appShell = App.$('#app-shell');
    var lockScreen = App.$('#lock-screen');
    var authView = App.$('#auth-view');

    if (splash) splash.hidden = true;
    if (appShell) appShell.hidden = true;
    if (lockScreen) lockScreen.hidden = true;
    if (authScreen) authScreen.hidden = false;

    if (!authView) return;

    authView.innerHTML =
      '<form id="login-form" class="form" autocomplete="off">' +
        '<div class="notice notice-warning">' +
          'ورود اولیه: نام کاربری admin و رمز Admin@1234 است. پس از ورود رمز را تغییر دهید.' +
        '</div>' +
        '<div class="field">' +
          '<label for="login-username">نام کاربری</label>' +
          '<input class="input input-ltr" id="login-username" name="username" type="text" required autocomplete="username">' +
        '</div>' +
        '<div class="field">' +
          '<label for="login-password">رمز عبور</label>' +
          '<input class="input input-ltr" id="login-password" name="password" type="password" required autocomplete="current-password">' +
        '</div>' +
        '<div id="login-error" class="form-error" hidden></div>' +
        '<button class="btn btn-primary btn-block" type="submit">ورود به برنامه</button>' +
      '</form>';

    var form = App.$('#login-form');

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      if (!App.validateRequired(form)) return;

      var data = App.formData(form);
      var submit = App.$('button[type="submit"]', form);
      var errorBox = App.$('#login-error');

      submit.disabled = true;
      errorBox.hidden = true;

      Auth.login(data.username, data.password)
        .then(function () {
          App.showApplication();
        })
        .catch(function (error) {
          errorBox.textContent = error.message || 'ورود انجام نشد.';
          errorBox.hidden = false;
          submit.disabled = false;
        });
    });
  };

  /* ---------- نمایش و بازکردن قفل ---------- */

  App.showApplication = function () {
    var user = Auth.currentUser();

    if (!user) {
      App.showLogin();
      return;
    }

    App.state.user = user;
    App.state.locked = false;

    var splash = App.$('#splash');
    var authScreen = App.$('#auth-screen');
    var appShell = App.$('#app-shell');
    var lockScreen = App.$('#lock-screen');

    if (splash) splash.hidden = true;
    if (authScreen) authScreen.hidden = true;
    if (lockScreen) lockScreen.hidden = true;
    if (appShell) appShell.hidden = false;

    App.renderNav();

    App.go(
      user.role === 'client' ? 'clientPanel' : 'dashboard'
    );

    Sync.updateBadge();
  };

  App.showLock = function () {
    if (!Auth.isLoggedIn()) return;

    App.state.locked = true;

    var lockScreen = App.$('#lock-screen');
    var lockView = App.$('#lock-view');

    if (lockScreen) lockScreen.hidden = false;
    if (!lockView) return;

    lockView.innerHTML =
      '<form id="unlock-form" class="form" autocomplete="off">' +
        '<div class="field">' +
          '<label for="unlock-password">رمز عبور</label>' +
          '<input class="input input-ltr" id="unlock-password" name="password" type="password" required autocomplete="current-password">' +
        '</div>' +
        '<div id="unlock-error" class="form-error" hidden></div>' +
        '<button class="btn btn-primary btn-block" type="submit">بازکردن برنامه</button>' +
        '<button class="btn btn-danger-outline btn-block" id="lock-logout" type="button">خروج از حساب</button>' +
      '</form>';

    var form = App.$('#unlock-form');

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      var password = App.$('#unlock-password').value;
      var button = App.$('button[type="submit"]', form);
      var errorBox = App.$('#unlock-error');

      button.disabled = true;
      errorBox.hidden = true;

      Auth.unlockWithPassword(password)
        .then(function () {
          App.state.locked = false;
          lockScreen.hidden = true;
          button.disabled = false;
          App.toast('قفل برنامه باز شد.', 'success');
        })
        .catch(function (error) {
          errorBox.textContent = error.message || 'رمز عبور اشتباه است.';
          errorBox.hidden = false;
          button.disabled = false;
        });
    });

    App.$('#lock-logout').addEventListener('click', function () {
      Auth.logout();
      App.showLogin();
    });

    setTimeout(function () {
      var input = App.$('#unlock-password');
      if (input) input.focus();
    }, 100);
  };

  /* ---------- داشبورد ---------- */

  App.pages.dashboard = function () {
    App.requirePermission('dashboard');

    var user = Auth.currentUser();

    return Promise.all([
      App.getVisible(DB.STORES.clients),
      App.getVisible(DB.STORES.appointments),
      App.getVisible(DB.STORES.payments),
      DB.getAll(DB.STORES.users)
    ]).then(function (parts) {
      var clients = parts[0];
      var appointments = parts[1];
      var payments = parts[2];
      var users = parts[3].filter(function (row) {
        return (
          App.isActiveRecord(row) &&
          row.active !== false &&
          row.role === 'counselor'
        );
      });

      var today = App.today();

      var todayAppointments = appointments.filter(function (row) {
        return String(row.date || row.startAt || '').slice(0, 10) === today;
      });

      var pending = appointments.filter(function (row) {
        return row.status === 'pending';
      });

      var completed = appointments.filter(function (row) {
        return row.status === 'done';
      });

      var totalIncome = payments.reduce(function (sum, row) {
        return sum + Number(row.amount || 0);
      }, 0);

      var upcoming = appointments
        .filter(function (row) {
          var value = row.startAt || (
            row.date
              ? row.date + 'T' + (row.time || '00:00')
              : ''
          );

          return (
            value &&
            new Date(value).getTime() >= Date.now() &&
            ['pending', 'approved'].indexOf(row.status) !== -1
          );
        })
        .sort(function (a, b) {
          var ad = a.startAt || (a.date + 'T' + (a.time || '00:00'));
          var bd = b.startAt || (b.date + 'T' + (b.time || '00:00'));
          return new Date(ad).getTime() - new Date(bd).getTime();
        })
        .slice(0, 5);

      return Promise.all(
        upcoming.map(function (appointment) {
          return Promise.all([
            DB.get(DB.STORES.clients, appointment.clientId),
            DB.get(DB.STORES.users, appointment.counselorId)
          ]).then(function (relations) {
            return {
              appointment: appointment,
              client: relations[0],
              counselor: relations[1]
            };
          });
        })
      ).then(function (upcomingRows) {
        var quick = [
          Auth.can('clients_view')
            ? '<button class="quick-btn" data-go="clients"><span class="quick-icon">👥</span>مراجعان</button>'
            : '',
          Auth.can('appointments_view')
            ? '<button class="quick-btn" data-go="appointments"><span class="quick-icon">📅</span>نوبت‌ها</button>'
            : '',
          Auth.can('payments_view')
            ? '<button class="quick-btn" data-go="payments"><span class="quick-icon">💳</span>پرداخت‌ها</button>'
            : '',
          Auth.can('notes_view')
            ? '<button class="quick-btn" data-go="notes"><span class="quick-icon">🔒</span>پرونده‌ها</button>'
            : '',
          Auth.can('reports_view')
            ? '<button class="quick-btn" data-go="reports"><span class="quick-icon">📝</span>گزارش جلسات</button>'
            : '',
          Auth.can('analytics')
            ? '<button class="quick-btn" data-go="analytics"><span class="quick-icon">📊</span>گزارش‌ها</button>'
            : ''
        ].join('');

        var upcomingHtml = upcomingRows.length
          ? upcomingRows.map(function (row) {
              var appointment = row.appointment;
              var dateValue = appointment.startAt ||
                (appointment.date + 'T' + (appointment.time || '00:00'));

              return (
                '<div class="list-item">' +
                  '<div class="avatar">' +
                    App.initial(App.fullName(row.client)) +
                  '</div>' +
                  '<div class="item-main">' +
                    '<div class="item-title">' +
                      App.escape(App.fullName(row.client)) +
                    '</div>' +
                    '<div class="item-sub">' +
                      App.escape(App.fullName(row.counselor)) +
                      ' • ' +
                      App.formatDate(dateValue, true) +
                    '</div>' +
                  '</div>' +
                  '<div class="item-meta">' +
                    App.statusBadge(appointment.status) +
                  '</div>' +
                '</div>'
              );
            }).join('')
          : App.empty('نوبت نزدیکی وجود ندارد.', '📅');

        return (
          '<section class="page">' +
            '<div class="welcome">' +
              '<h2 class="welcome-title">خوش آمدید، ' +
                App.escape(user.fullName || user.username) +
              '</h2>' +
              '<p class="welcome-sub">' +
                App.escape(Auth.roleLabel(user.role)) +
                ' • اطلاعات روی همین دستگاه ذخیره می‌شود' +
              '</p>' +
            '</div>' +

            (user.username === 'admin'
              ? '<div class="notice notice-warning">' +
                  'برای امنیت، رمز پیش‌فرض مدیر را از بخش تنظیمات تغییر دهید.' +
                '</div>'
              : '') +

            '<div class="stat-grid">' +
              '<div class="stat-card">' +
                '<div class="stat-icon">👥</div>' +
                '<div class="stat-label">تعداد مراجعان</div>' +
                '<div class="stat-value">' + App.formatNumber(clients.length) + '</div>' +
              '</div>' +

              '<div class="stat-card stat-navy">' +
                '<div class="stat-icon">🧑‍⚕️</div>' +
                '<div class="stat-label">مشاوران فعال</div>' +
                '<div class="stat-value">' + App.formatNumber(users.length) + '</div>' +
              '</div>' +

              '<div class="stat-card stat-green">' +
                '<div class="stat-icon">📅</div>' +
                '<div class="stat-label">نوبت‌های امروز</div>' +
                '<div class="stat-value">' + App.formatNumber(todayAppointments.length) + '</div>' +
              '</div>' +

              '<div class="stat-card stat-amber">' +
                '<div class="stat-icon">⌛</div>' +
                '<div class="stat-label">در انتظار تأیید</div>' +
                '<div class="stat-value">' + App.formatNumber(pending.length) + '</div>' +
              '</div>' +

              '<div class="stat-card stat-green stat-wide">' +
                '<div class="stat-icon">💰</div>' +
                '<div class="stat-label">مجموع درآمد ثبت‌شده</div>' +
                '<div class="stat-value">' +
                  App.formatNumber(totalIncome) +
                  ' <small>ریال</small>' +
                '</div>' +
              '</div>' +

              '<div class="stat-card stat-navy">' +
                '<div class="stat-icon">✓</div>' +
                '<div class="stat-label">جلسات انجام‌شده</div>' +
                '<div class="stat-value">' + App.formatNumber(completed.length) + '</div>' +
              '</div>' +
            '</div>' +

            '<h3 class="section-title">دسترسی سریع</h3>' +
            '<div class="quick-grid">' + quick + '</div>' +

            '<h3 class="section-title">نوبت‌های نزدیک</h3>' +
            '<div class="list">' + upcomingHtml + '</div>' +
          '</section>'
        );
      });
    });
  };

  App.actions.dashboard = function () {
    App.$$('[data-go]').forEach(function (button) {
      button.addEventListener('click', function () {
        App.go(button.getAttribute('data-go'));
      });
    });
  };

  /* بخش‌های دیگر در قسمت دوم و سوم به App.pages افزوده می‌شوند. */

})(window);

/* پایان بخش ۱ از ۳ فایل app.js */
