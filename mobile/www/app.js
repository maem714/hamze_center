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
/* Hamzeh Center - app.js
   بخش ۲ از ۳: مراجعان، کارکنان و نوبت‌ها */

(function (global) {
  'use strict';

  var App = global.HC;

  if (!App) {
    throw new Error('بخش اول app.js بارگذاری نشده است.');
  }

  /* =========================================================
     مراجعان
     ========================================================= */

  App.pages.clients = function () {
    App.requirePermission('clients_view');

    return App.getVisible(DB.STORES.clients).then(function (clients) {
      clients.sort(function (a, b) {
        return App.fullName(a).localeCompare(App.fullName(b), 'fa');
      });

      var list = clients.length
        ? clients.map(function (client) {
            return (
              '<article class="list-item clickable client-row" ' +
                'data-id="' + App.escape(client.id) + '">' +
                '<div class="avatar">' +
                  App.initial(App.fullName(client)) +
                '</div>' +
                '<div class="item-main">' +
                  '<div class="item-title">' +
                    App.escape(App.fullName(client)) +
                  '</div>' +
                  '<div class="item-sub">' +
                    (client.phone
                      ? '<span class="ltr">' + App.escape(client.phone) + '</span>'
                      : 'شماره تماس ثبت نشده') +
                    (client.birthYear
                      ? ' • متولد ' + App.escape(client.birthYear)
                      : '') +
                  '</div>' +
                '</div>' +
                '<div class="item-meta">' +
                  '<span>' + App.formatDate(client.createdAt, false) + '</span>' +
                '</div>' +
              '</article>'
            );
          }).join('')
        : App.empty('هنوز مراجعه‌کننده‌ای ثبت نشده است.', '👥');

      return (
        '<section class="page">' +
          '<div class="toolbar">' +
            '<div class="grow">' +
              '<input class="search-input" id="client-search" type="search" ' +
                'placeholder="جست‌وجوی نام یا شماره تلفن">' +
            '</div>' +
          '</div>' +
          '<div class="list" id="client-list">' + list + '</div>' +
          (Auth.can('clients_add')
            ? '<button class="fab" id="add-client" type="button" ' +
                'aria-label="افزودن مراجع">+</button>'
            : '') +
        '</section>'
      );
    });
  };

  App.actions.clients = function () {
    var search = App.$('#client-search');

    if (search) {
      search.addEventListener('input', function () {
        var query = App.normalizeDigits(search.value)
          .trim()
          .toLowerCase();

        App.$$('.client-row').forEach(function (row) {
          var text = App.normalizeDigits(row.textContent).toLowerCase();
          row.hidden = query && text.indexOf(query) === -1;
        });
      });
    }

    App.$$('.client-row').forEach(function (row) {
      row.addEventListener('click', function () {
        App.go('clientDetails', {
          id: row.getAttribute('data-id')
        });
      });
    });

    var addButton = App.$('#add-client');

    if (addButton) {
      addButton.addEventListener('click', function () {
        App.openClientForm();
      });
    }
  };

  App.openClientForm = function (client) {
    App.requirePermission(client ? 'clients_edit' : 'clients_add', client);

    var editing = !!client;

    App.modal({
      title: editing ? 'ویرایش مراجع' : 'افزودن مراجع',
      fixed: true,
      body:
        '<form id="client-form" class="form" autocomplete="off">' +
          '<div class="field">' +
            '<label>نام و نام خانوادگی <span class="req">*</span></label>' +
            '<input class="input" name="fullName" required maxlength="120" ' +
              'value="' + App.escape(client ? App.fullName(client) : '') + '">' +
          '</div>' +

          '<div class="field-row">' +
            '<div class="field">' +
              '<label>شماره تلفن <span class="req">*</span></label>' +
              '<input class="input input-ltr" name="phone" type="tel" required ' +
                'inputmode="tel" maxlength="20" value="' +
                App.escape(client ? client.phone || '' : '') + '">' +
            '</div>' +
            '<div class="field">' +
              '<label>سال تولد</label>' +
              '<input class="input input-ltr" name="birthYear" inputmode="numeric" ' +
                'maxlength="4" value="' +
                App.escape(client ? client.birthYear || '' : '') + '">' +
            '</div>' +
          '</div>' +

          '<div class="field">' +
            '<label>توضیحات اولیه</label>' +
            '<textarea class="input" name="initialNotes" maxlength="2000">' +
              App.escape(client ? client.initialNotes || '' : '') +
            '</textarea>' +
          '</div>' +

          '<div id="client-form-error" class="form-error" hidden></div>' +
        '</form>',
      footer:
        '<button class="btn btn-ghost" type="button" data-close-modal>انصراف</button>' +
        '<button class="btn btn-primary" type="button" id="save-client">ذخیره</button>'
    });

    var form = App.$('#client-form');
    var save = App.$('#save-client');

    save.addEventListener('click', function () {
      if (!App.validateRequired(form)) return;

      var data = App.formData(form);
      var phone = App.normalizeDigits(data.phone).replace(/\s+/g, '');
      var birthYear = App.normalizeDigits(data.birthYear);

      if (!/^[+0-9][0-9-]{6,19}$/.test(phone)) {
        App.toast('شماره تلفن معتبر نیست.', 'error');
        return;
      }

      if (birthYear && !/^(13|14|19|20)\d{2}$/.test(birthYear)) {
        App.toast('سال تولد معتبر نیست.', 'error');
        return;
      }

      save.disabled = true;

      var duplicateCheck = DB.getAll(DB.STORES.clients).then(function (rows) {
        var duplicate = rows.find(function (row) {
          return (
            row.deleted !== true &&
            row.id !== (client && client.id) &&
            App.normalizeDigits(row.phone).replace(/\s+/g, '') === phone
          );
        });

        if (duplicate) {
          throw new Error('مراجعی با این شماره تلفن قبلاً ثبت شده است.');
        }
      });

      duplicateCheck
        .then(function () {
          var payload = {
            fullName: data.fullName,
            phone: phone,
            birthYear: birthYear,
            initialNotes: data.initialNotes
          };

          if (editing) {
            return DB.update(
              DB.STORES.clients,
              client.id,
              payload,
              Auth.currentUser().id
            );
          }

          return DB.add(
            DB.STORES.clients,
            payload,
            Auth.currentUser().id
          );
        })
        .then(function () {
          App.closeModal();
          App.toast(
            editing ? 'اطلاعات مراجع ویرایش شد.' : 'مراجع جدید ثبت شد.',
            'success'
          );
          App.refresh();
        })
        .catch(function (error) {
          save.disabled = false;
          App.toast(error.message || 'ذخیره اطلاعات ممکن نشد.', 'error');
        });
    });
  };

  App.pages.clientDetails = function (params) {
    App.requirePermission('clients_view');

    return DB.get(DB.STORES.clients, params.id).then(function (client) {
      if (!client || client.deleted === true) {
        throw new Error('مراجع موردنظر پیدا نشد.');
      }

      return Promise.resolve(
        App.visibleRecords(DB.STORES.clients, [client])
      ).then(function (visible) {
        if (!visible.length) {
          throw new Error('دسترسی به این پرونده برای شما مجاز نیست.');
        }

        return Promise.all([
          App.getVisible(DB.STORES.appointments),
          App.getVisible(DB.STORES.payments),
          App.getVisible(DB.STORES.notes),
          App.getVisible(DB.STORES.reports),
          DB.get(DB.STORES.users, client.createdBy)
        ]).then(function (parts) {
          var appointments = parts[0].filter(function (row) {
            return row.clientId === client.id;
          });

          var payments = parts[1].filter(function (row) {
            return row.clientId === client.id;
          });

          var notes = parts[2].filter(function (row) {
            return row.clientId === client.id;
          });

          var reports = parts[3].filter(function (row) {
            return row.clientId === client.id;
          });

          var creator = parts[4];

          var appointmentList = appointments.length
            ? appointments
                .sort(function (a, b) {
                  return String(b.startAt || b.date)
                    .localeCompare(String(a.startAt || a.date));
                })
                .slice(0, 5)
                .map(function (row) {
                  return (
                    '<div class="list-item">' +
                      '<div class="item-main">' +
                        '<div class="item-title">' +
                          App.formatDate(
                            row.startAt ||
                            (row.date + 'T' + (row.time || '00:00')),
                            true
                          ) +
                        '</div>' +
                        '<div class="item-sub">' +
                          App.escape(
                            App.labels.sessionTypes[row.sessionType] ||
                            row.sessionType ||
                            'جلسه'
                          ) +
                        '</div>' +
                      '</div>' +
                      App.statusBadge(row.status) +
                    '</div>'
                  );
                }).join('')
            : App.empty('نوبتی برای این مراجع ثبت نشده است.', '📅');

          return (
            '<section class="page">' +
              '<div class="card">' +
                '<div class="card-head">' +
                  '<h2 class="card-title">' +
                    App.escape(App.fullName(client)) +
                  '</h2>' +
                  '<span class="badge badge-active">فعال</span>' +
                '</div>' +

                '<dl class="detail-list">' +
                  '<div class="detail-row">' +
                    '<dt>شماره تلفن</dt>' +
                    '<dd class="ltr">' + App.escape(client.phone || 'ثبت نشده') + '</dd>' +
                  '</div>' +
                  '<div class="detail-row">' +
                    '<dt>سال تولد</dt>' +
                    '<dd>' + App.escape(client.birthYear || 'ثبت نشده') + '</dd>' +
                  '</div>' +
                  '<div class="detail-row">' +
                    '<dt>تاریخ ثبت</dt>' +
                    '<dd>' + App.formatDate(client.createdAt, true) + '</dd>' +
                  '</div>' +
                  '<div class="detail-row">' +
                    '<dt>ثبت‌کننده</dt>' +
                    '<dd>' + App.escape(App.fullName(creator)) + '</dd>' +
                  '</div>' +
                '</dl>' +

                (client.initialNotes
                  ? '<div class="divider"></div>' +
                    '<div class="detail-block">' +
                      '<h4>توضیحات اولیه</h4>' +
                      '<p>' + App.escape(client.initialNotes) + '</p>' +
                    '</div>'
                  : '') +

                '<div class="item-actions">' +
                  (Auth.can('clients_edit', client)
                    ? '<button class="btn btn-outline btn-sm" id="edit-client" ' +
                        'type="button">ویرایش</button>'
                    : '') +
                  (Auth.can('appointments_add')
                    ? '<button class="btn btn-primary btn-sm" id="client-new-appointment" ' +
                        'type="button">ثبت نوبت</button>'
                    : '') +
                  (Auth.can('clients_delete', client)
                    ? '<button class="btn btn-danger-outline btn-sm" id="delete-client" ' +
                        'type="button">حذف</button>'
                    : '') +
                '</div>' +
              '</div>' +

              '<div class="stat-grid">' +
                '<div class="stat-card">' +
                  '<div class="stat-label">نوبت‌ها</div>' +
                  '<div class="stat-value">' + App.formatNumber(appointments.length) + '</div>' +
                '</div>' +
                '<div class="stat-card stat-green">' +
                  '<div class="stat-label">پرداخت‌ها</div>' +
                  '<div class="stat-value">' + App.formatNumber(payments.length) + '</div>' +
                '</div>' +
                '<div class="stat-card stat-navy">' +
                  '<div class="stat-label">یادداشت‌ها</div>' +
                  '<div class="stat-value">' + App.formatNumber(notes.length) + '</div>' +
                '</div>' +
                '<div class="stat-card stat-amber">' +
                  '<div class="stat-label">گزارش جلسات</div>' +
                  '<div class="stat-value">' + App.formatNumber(reports.length) + '</div>' +
                '</div>' +
              '</div>' +

              '<h3 class="section-title">آخرین نوبت‌ها</h3>' +
              '<div class="list">' + appointmentList + '</div>' +
            '</section>'
          );
        });
      });
    });
  };

  App.actions.clientDetails = function (params) {
    DB.get(DB.STORES.clients, params.id).then(function (client) {
      var edit = App.$('#edit-client');
      var addAppointment = App.$('#client-new-appointment');
      var remove = App.$('#delete-client');

      if (edit) {
        edit.addEventListener('click', function () {
          App.openClientForm(client);
        });
      }

      if (addAppointment) {
        addAppointment.addEventListener('click', function () {
          App.openAppointmentForm(null, client.id);
        });
      }

      if (remove) {
        remove.addEventListener('click', function () {
          App.confirm(
            'مراجع حذف شود؟ سوابق نوبت، مالی و پرونده او حذف نخواهند شد.',
            function () {
              App.requirePermission('clients_delete', client);

              return DB.update(
                DB.STORES.clients,
                client.id,
                { deleted: true },
                Auth.currentUser().id
              ).then(function () {
                App.toast('مراجع از فهرست فعال حذف شد.', 'success');
                App.go('clients');
              });
            },
            true
          );
        });
      }
    });
  };

  /* =========================================================
     کارکنان و مشاوران
     ========================================================= */

  App.pages.staff = function () {
    App.requirePermission('users_view');

    return DB.getAll(DB.STORES.users).then(function (users) {
      users = users
        .filter(App.isActiveRecord)
        .sort(function (a, b) {
          return App.fullName(a).localeCompare(App.fullName(b), 'fa');
        });

      var list = users.length
        ? users.map(function (user) {
            return (
              '<article class="list-item staff-row" data-id="' +
                App.escape(user.id) + '">' +
                '<div class="avatar avatar-navy">' +
                  App.initial(App.fullName(user)) +
                '</div>' +
                '<div class="item-main">' +
                  '<div class="item-title">' +
                    App.escape(App.fullName(user)) +
                  '</div>' +
                  '<div class="item-sub">' +
                    App.escape(user.username) +
                    (user.specialty
                      ? ' • ' + App.escape(user.specialty)
                      : '') +
                  '</div>' +
                  '<div class="item-actions">' +
                    '<button class="btn btn-outline btn-sm edit-staff" ' +
                      'type="button">ویرایش</button>' +
                    '<button class="btn btn-ghost btn-sm toggle-staff" ' +
                      'type="button">' +
                      (user.active === false ? 'فعال‌کردن' : 'غیرفعال‌کردن') +
                    '</button>' +
                  '</div>' +
                '</div>' +
                '<div class="item-meta">' +
                  '<span class="badge badge-role">' +
                    App.escape(Auth.roleLabel(user.role)) +
                  '</span>' +
                  '<span class="badge ' +
                    (user.active === false ? 'badge-inactive' : 'badge-active') +
                  '">' +
                    (user.active === false ? 'غیرفعال' : 'فعال') +
                  '</span>' +
                '</div>' +
              '</article>'
            );
          }).join('')
        : App.empty('کاربری ثبت نشده است.', '🧑‍⚕️');

      return (
        '<section class="page">' +
          '<div class="notice notice-info">' +
            'مدیر و منشی دسترسی یکسان دارند. مشاور اجازه افزودن، ویرایش یا حذف مراجع را ندارد.' +
          '</div>' +
          '<div class="toolbar">' +
            '<div class="grow">' +
              '<input class="search-input" id="staff-search" type="search" ' +
                'placeholder="جست‌وجوی نام، نام کاربری یا تخصص">' +
            '</div>' +
          '</div>' +
          '<div class="list">' + list + '</div>' +
          (Auth.can('users_add')
            ? '<button class="fab" id="add-staff" type="button" ' +
                'aria-label="افزودن کاربر">+</button>'
            : '') +
        '</section>'
      );
    });
  };

  App.actions.staff = function () {
    var search = App.$('#staff-search');

    if (search) {
      search.addEventListener('input', function () {
        var query = search.value.trim().toLowerCase();

        App.$$('.staff-row').forEach(function (row) {
          row.hidden = query &&
            row.textContent.toLowerCase().indexOf(query) === -1;
        });
      });
    }

    var add = App.$('#add-staff');

    if (add) {
      add.addEventListener('click', function () {
        App.openStaffForm();
      });
    }

    App.$$('.staff-row').forEach(function (row) {
      var id = row.getAttribute('data-id');
      var edit = App.$('.edit-staff', row);
      var toggle = App.$('.toggle-staff', row);

      if (edit) {
        edit.addEventListener('click', function () {
          DB.get(DB.STORES.users, id).then(App.openStaffForm);
        });
      }

      if (toggle) {
        toggle.addEventListener('click', function () {
          DB.get(DB.STORES.users, id).then(function (user) {
            if (user.id === Auth.currentUser().id && user.active !== false) {
              throw new Error('نمی‌توانید حساب فعال خودتان را غیرفعال کنید.');
            }

            return DB.update(
              DB.STORES.users,
              user.id,
              { active: user.active === false },
              Auth.currentUser().id
            );
          }).then(function () {
            App.toast('وضعیت حساب تغییر کرد.', 'success');
            App.refresh();
          }).catch(function (error) {
            App.toast(error.message, 'error');
          });
        });
      }
    });
  };

  App.openStaffForm = function (user) {
    App.requirePermission(user ? 'users_edit' : 'users_add', user);

    var editing = !!user;

    App.modal({
      title: editing ? 'ویرایش کاربر' : 'افزودن کاربر',
      fixed: true,
      body:
        '<form id="staff-form" class="form" autocomplete="off">' +
          '<div class="field">' +
            '<label>نام و نام خانوادگی <span class="req">*</span></label>' +
            '<input class="input" name="fullName" required maxlength="120" value="' +
              App.escape(user ? App.fullName(user) : '') + '">' +
          '</div>' +

          '<div class="field-row">' +
            '<div class="field">' +
              '<label>نام کاربری <span class="req">*</span></label>' +
              '<input class="input input-ltr" name="username" required ' +
                'maxlength="50" autocomplete="off" value="' +
                App.escape(user ? user.username || '' : '') + '">' +
            '</div>' +
            '<div class="field">' +
              '<label>نقش <span class="req">*</span></label>' +
              '<select class="input" name="role" required>' +
                ['admin', 'secretary', 'counselor', 'client']
                  .map(function (role) {
                    return '<option value="' + role + '" ' +
                      (user && user.role === role ? 'selected' : '') + '>' +
                      App.escape(Auth.roleLabel(role)) +
                    '</option>';
                  }).join('') +
              '</select>' +
            '</div>' +
          '</div>' +

          '<div class="field-row">' +
            '<div class="field">' +
              '<label>شماره تماس</label>' +
              '<input class="input input-ltr" name="phone" type="tel" value="' +
                App.escape(user ? user.phone || '' : '') + '">' +
            '</div>' +
            '<div class="field">' +
              '<label>تخصص</label>' +
              '<input class="input" name="specialty" maxlength="120" value="' +
                App.escape(user ? user.specialty || '' : '') + '">' +
            '</div>' +
          '</div>' +

          '<div class="field">' +
            '<label>' + (editing ? 'رمز عبور جدید' : 'رمز عبور') +
              (editing ? '' : ' <span class="req">*</span>') +
            '</label>' +
            '<input class="input input-ltr" name="password" type="password" ' +
              (editing ? '' : 'required') +
              ' minlength="8" autocomplete="new-password">' +
            '<span class="field-hint">' +
              (editing
                ? 'اگر نمی‌خواهید رمز تغییر کند، این کادر را خالی بگذارید.'
                : 'حداقل ۸ کاراکتر') +
            '</span>' +
          '</div>' +

          '<label class="check-row">' +
            '<input type="checkbox" name="active" ' +
              (!user || user.active !== false ? 'checked' : '') + '>' +
            '<span>حساب فعال باشد</span>' +
          '</label>' +
        '</form>',
      footer:
        '<button class="btn btn-ghost" type="button" data-close-modal>انصراف</button>' +
        '<button class="btn btn-primary" type="button" id="save-staff">ذخیره</button>'
    });

    var form = App.$('#staff-form');
    var save = App.$('#save-staff');

    save.addEventListener('click', function () {
      if (!App.validateRequired(form)) return;

      var data = App.formData(form);
      var username = App.normalizeDigits(data.username)
        .trim()
        .toLowerCase();

      if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
        App.toast(
          'نام کاربری باید حداقل ۳ کاراکتر و شامل حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط باشد.',
          'error'
        );
        return;
      }

      if (data.password && data.password.length < 8) {
        App.toast('رمز عبور باید حداقل ۸ کاراکتر باشد.', 'error');
        return;
      }

      save.disabled = true;

      DB.findOne(DB.STORES.users, 'username', username)
        .then(function (existing) {
          if (existing && (!user || existing.id !== user.id)) {
            throw new Error('این نام کاربری قبلاً استفاده شده است.');
          }

          var payload = {
            fullName: data.fullName,
            username: username,
            role: data.role,
            phone: App.normalizeDigits(data.phone),
            specialty: data.specialty,
            active: !!data.active
          };

          if (editing) {
            return DB.update(
              DB.STORES.users,
              user.id,
              payload,
              Auth.currentUser().id
            ).then(function (updated) {
              if (data.password) {
                return Auth.setPassword(updated.id, data.password);
              }
              return updated;
            });
          }

          var salt = Auth.randomSalt();

          return Auth.hashPassword(data.password, salt).then(function (hash) {
            payload.salt = salt;
            payload.passwordHash = hash;
            payload.clientId = null;

            return DB.add(
              DB.STORES.users,
              payload,
              Auth.currentUser().id
            );
          });
        })
        .then(function () {
          App.closeModal();
          App.toast('اطلاعات کاربر ذخیره شد.', 'success');
          App.refresh();
        })
        .catch(function (error) {
          save.disabled = false;
          App.toast(error.message || 'ذخیره کاربر ممکن نشد.', 'error');
        });
    });
  };

  /* =========================================================
     نوبت‌ها
     ========================================================= */

  App.pages.appointments = function () {
    App.requirePermission('appointments_view');

    return Promise.all([
      App.getVisible(DB.STORES.appointments),
      DB.getAll(DB.STORES.clients),
      DB.getAll(DB.STORES.users)
    ]).then(function (parts) {
      var appointments = parts[0];
      var clients = parts[1];
      var users = parts[2];
      var clientMap = {};
      var userMap = {};

      clients.forEach(function (row) {
        clientMap[row.id] = row;
      });

      users.forEach(function (row) {
        userMap[row.id] = row;
      });

      appointments.sort(function (a, b) {
        var av = a.startAt || (a.date + 'T' + (a.time || '00:00'));
        var bv = b.startAt || (b.date + 'T' + (b.time || '00:00'));
        return String(bv).localeCompare(String(av));
      });

      var list = appointments.length
        ? appointments.map(function (appointment) {
            var client = clientMap[appointment.clientId];
            var counselor = userMap[appointment.counselorId];
            var dateValue = appointment.startAt ||
              (appointment.date + 'T' + (appointment.time || '00:00'));

            return (
              '<article class="list-item appointment-row" data-id="' +
                App.escape(appointment.id) + '" data-status="' +
                App.escape(appointment.status) + '">' +
                '<div class="avatar">' +
                  App.initial(App.fullName(client)) +
                '</div>' +
                '<div class="item-main">' +
                  '<div class="item-title">' +
                    App.escape(App.fullName(client)) +
                  '</div>' +
                  '<div class="item-sub">' +
                    App.formatDate(dateValue, true) +
                    ' • ' +
                    App.escape(App.fullName(counselor)) +
                  '</div>' +
                  '<div class="item-sub">' +
                    App.escape(
                      App.labels.sessionTypes[appointment.sessionType] ||
                      appointment.sessionType ||
                      'جلسه'
                    ) +
                    ' • ' +
                    App.escape(
                      App.labels.methods[appointment.method] ||
                      appointment.method ||
                      'حضوری'
                    ) +
                    ' • ' +
                    App.formatNumber(appointment.duration || 60) +
                    ' دقیقه' +
                  '</div>' +
                  '<div class="item-actions">' +
                    (Auth.can('appointments_edit', appointment)
                      ? '<button class="btn btn-outline btn-sm edit-appointment" ' +
                          'type="button">ویرایش</button>'
                      : '') +
                    (Auth.can('appointments_approve', appointment) &&
                      appointment.status === 'pending'
                      ? '<button class="btn btn-success btn-sm approve-appointment" ' +
                          'type="button">تأیید</button>' +
                        '<button class="btn btn-danger-outline btn-sm reject-appointment" ' +
                          'type="button">رد</button>'
                      : '') +
                    (Auth.can('appointments_edit', appointment) &&
                      ['pending', 'approved'].indexOf(appointment.status) !== -1
                      ? '<button class="btn btn-ghost btn-sm cancel-appointment" ' +
                          'type="button">لغو</button>'
                      : '') +
                  '</div>' +
                '</div>' +
                '<div class="item-meta">' +
                  App.statusBadge(appointment.status) +
                '</div>' +
              '</article>'
            );
          }).join('')
        : App.empty('نوبتی ثبت نشده است.', '📅');

      return (
        '<section class="page">' +
          '<div class="toolbar">' +
            '<div class="grow">' +
              '<input class="search-input" id="appointment-search" type="search" ' +
                'placeholder="جست‌وجوی مراجع یا مشاور">' +
            '</div>' +
          '</div>' +

          '<div class="chips" id="appointment-filters">' +
            '<button class="chip active" type="button" data-status="">همه</button>' +
            '<button class="chip" type="button" data-status="pending">در انتظار</button>' +
            '<button class="chip" type="button" data-status="approved">تأییدشده</button>' +
            '<button class="chip" type="button" data-status="done">انجام‌شده</button>' +
            '<button class="chip" type="button" data-status="cancelled">لغوشده</button>' +
            '<button class="chip" type="button" data-status="rejected">ردشده</button>' +
          '</div>' +

          '<div class="list">' + list + '</div>' +

          (Auth.can('appointments_add')
            ? '<button class="fab" id="add-appointment" type="button" ' +
                'aria-label="ثبت نوبت">+</button>'
            : '') +
        '</section>'
      );
    });
  };

  App.actions.appointments = function () {
    var currentStatus = '';
    var search = App.$('#appointment-search');

    function applyFilters() {
      var query = search
        ? App.normalizeDigits(search.value).trim().toLowerCase()
        : '';

      App.$$('.appointment-row').forEach(function (row) {
        var matchesText = !query ||
          App.normalizeDigits(row.textContent)
            .toLowerCase()
            .indexOf(query) !== -1;

        var matchesStatus = !currentStatus ||
          row.getAttribute('data-status') === currentStatus;

        row.hidden = !(matchesText && matchesStatus);
      });
    }

    if (search) {
      search.addEventListener('input', applyFilters);
    }

    App.$$('#appointment-filters .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        App.$$('#appointment-filters .chip').forEach(function (row) {
          row.classList.remove('active');
        });

        chip.classList.add('active');
        currentStatus = chip.getAttribute('data-status') || '';
        applyFilters();
      });
    });

    var add = App.$('#add-appointment');

    if (add) {
      add.addEventListener('click', function () {
        App.openAppointmentForm();
      });
    }

    App.$$('.appointment-row').forEach(function (row) {
      var id = row.getAttribute('data-id');

      function changeStatus(status, decisionText) {
        DB.get(DB.STORES.appointments, id)
          .then(function (appointment) {
            App.requirePermission('appointments_approve', appointment);

            return DB.update(
              DB.STORES.appointments,
              id,
              {
                status: status,
                decisionNotes: decisionText || ''
              },
              Auth.currentUser().id
            );
          })
          .then(function () {
            App.toast('وضعیت نوبت تغییر کرد.', 'success');
            App.refresh();
          })
          .catch(function (error) {
            App.toast(error.message, 'error');
          });
      }

      var edit = App.$('.edit-appointment', row);
      var approve = App.$('.approve-appointment', row);
      var reject = App.$('.reject-appointment', row);
      var cancel = App.$('.cancel-appointment', row);

      if (edit) {
        edit.addEventListener('click', function () {
          DB.get(DB.STORES.appointments, id)
            .then(App.openAppointmentForm);
        });
      }

      if (approve) {
        approve.addEventListener('click', function () {
          changeStatus('approved', 'تأیید نوبت');
        });
      }

      if (reject) {
        reject.addEventListener('click', function () {
          App.openDecisionModal(id, 'rejected');
        });
      }

      if (cancel) {
        cancel.addEventListener('click', function () {
          App.openDecisionModal(id, 'cancelled');
        });
      }
    });
  };

  App.openDecisionModal = function (appointmentId, status) {
    App.modal({
      title: status === 'rejected' ? 'رد درخواست نوبت' : 'لغو نوبت',
      body:
        '<div class="field">' +
          '<label>توضیحات تصمیم‌گیری</label>' +
          '<textarea class="input" id="decision-notes" maxlength="1000"></textarea>' +
        '</div>',
      footer:
        '<button class="btn btn-ghost" type="button" data-close-modal>انصراف</button>' +
        '<button class="btn btn-danger" type="button" id="save-decision">ثبت</button>'
    });

    App.$('#save-decision').addEventListener('click', function () {
      var button = this;
      var notes = App.$('#decision-notes').value.trim();

      button.disabled = true;

      DB.get(DB.STORES.appointments, appointmentId)
        .then(function (appointment) {
          App.requirePermission('appointments_edit', appointment);

          return DB.update(
            DB.STORES.appointments,
            appointmentId,
            {
              status: status,
              decisionNotes: notes
            },
            Auth.currentUser().id
          );
        })
        .then(function () {
          App.closeModal();
          App.toast('وضعیت نوبت ثبت شد.', 'success');
          App.refresh();
        })
        .catch(function (error) {
          button.disabled = false;
          App.toast(error.message, 'error');
        });
    });
  };

  App.openAppointmentForm = function (appointment, defaultClientId) {
    var user = Auth.currentUser();

    App.requirePermission(
      appointment ? 'appointments_edit' : 'appointments_add',
      appointment
    );

    Promise.all([
      App.getVisible(DB.STORES.clients),
      DB.getAll(DB.STORES.users)
    ]).then(function (parts) {
      var clients = parts[0].filter(App.isActiveRecord);
      var counselors = parts[1].filter(function (row) {
        return (
          App.isActiveRecord(row) &&
          row.active !== false &&
          row.role === 'counselor'
        );
      });

      if (!clients.length) {
        throw new Error('ابتدا یک مراجع ثبت کنید.');
      }

      if (!counselors.length) {
        throw new Error('ابتدا یک مشاور فعال ثبت کنید.');
      }

      var selectedClient = appointment
        ? appointment.clientId
        : defaultClientId || '';

      var currentDate = appointment
        ? appointment.date ||
          String(appointment.startAt || '').slice(0, 10)
        : App.today();

      var currentTime = appointment
        ? appointment.time ||
          String(appointment.startAt || '').slice(11, 16)
        : '';

      App.modal({
        title: appointment ? 'ویرایش نوبت' : 'ثبت نوبت',
        fixed: true,
        body:
          '<form id="appointment-form" class="form">' +
            '<div class="field">' +
              '<label>مراجع <span class="req">*</span></label>' +
              '<select class="input" name="clientId" required>' +
                '<option value="">انتخاب کنید</option>' +
                clients.map(function (client) {
                  return '<option value="' + App.escape(client.id) + '" ' +
                    (selectedClient === client.id ? 'selected' : '') + '>' +
                    App.escape(App.fullName(client)) +
                  '</option>';
                }).join('') +
              '</select>' +
            '</div>' +

            '<div class="field">' +
              '<label>مشاور <span class="req">*</span></label>' +
              '<select class="input" name="counselorId" required>' +
                '<option value="">انتخاب کنید</option>' +
                counselors.map(function (counselor) {
                  return '<option value="' + App.escape(counselor.id) + '" ' +
                    (appointment &&
                      appointment.counselorId === counselor.id
                      ? 'selected'
                      : '') + '>' +
                    App.escape(App.fullName(counselor)) +
                    (counselor.specialty
                      ? ' - ' + App.escape(counselor.specialty)
                      : '') +
                  '</option>';
                }).join('') +
              '</select>' +
            '</div>' +

            '<div class="field-row">' +
              '<div class="field">' +
                '<label>تاریخ <span class="req">*</span></label>' +
                '<input class="input input-ltr" name="date" type="date" required ' +
                  'value="' + App.escape(currentDate) + '">' +
              '</div>' +
              '<div class="field">' +
                '<label>ساعت <span class="req">*</span></label>' +
                '<input class="input input-ltr" name="time" type="time" required ' +
                  'value="' + App.escape(currentTime) + '">' +
              '</div>' +
            '</div>' +

            '<div class="field-row">' +
              '<div class="field">' +
                '<label>مدت جلسه</label>' +
                '<select class="input" name="duration">' +
                  [30, 45, 60, 75, 90, 120].map(function (minute) {
                    var selected = Number(
                      appointment ? appointment.duration || 60 : 60
                    ) === minute;

                    return '<option value="' + minute + '" ' +
                      (selected ? 'selected' : '') + '>' +
                      App.formatNumber(minute) + ' دقیقه</option>';
                  }).join('') +
                '</select>' +
              '</div>' +

              '<div class="field">' +
                '<label>نوع جلسه</label>' +
                '<select class="input" name="sessionType">' +
                  Object.keys(App.labels.sessionTypes).map(function (key) {
                    return '<option value="' + key + '" ' +
                      (appointment && appointment.sessionType === key
                        ? 'selected'
                        : '') + '>' +
                      App.escape(App.labels.sessionTypes[key]) +
                    '</option>';
                  }).join('') +
                '</select>' +
              '</div>' +
            '</div>' +

            '<div class="field-row">' +
              '<div class="field">' +
                '<label>شیوه برگزاری</label>' +
                '<select class="input" name="method">' +
                  '<option value="in_person" ' +
                    (!appointment || appointment.method === 'in_person'
                      ? 'selected'
                      : '') + '>حضوری</option>' +
                  '<option value="online" ' +
                    (appointment && appointment.method === 'online'
                      ? 'selected'
                      : '') + '>آنلاین</option>' +
                '</select>' +
              '</div>' +

              '<div class="field">' +
                '<label>وضعیت</label>' +
                '<select class="input" name="status">' +
                  Object.keys(App.labels.appointmentStatus).map(function (key) {
                    return '<option value="' + key + '" ' +
                      ((appointment && appointment.status === key) ||
                      (!appointment && key === 'pending')
                        ? 'selected'
                        : '') + '>' +
                      App.escape(App.labels.appointmentStatus[key]) +
                    '</option>';
                  }).join('') +
                '</select>' +
              '</div>' +
            '</div>' +

            '<div class="field">' +
              '<label>توضیحات درخواست</label>' +
              '<textarea class="input" name="requestNotes" maxlength="1500">' +
                App.escape(appointment ? appointment.requestNotes || '' : '') +
              '</textarea>' +
            '</div>' +

            '<div class="field">' +
              '<label>توضیحات تصمیم‌گیری</label>' +
              '<textarea class="input" name="decisionNotes" maxlength="1500">' +
                App.escape(appointment ? appointment.decisionNotes || '' : '') +
              '</textarea>' +
            '</div>' +
          '</form>',
        footer:
          '<button class="btn btn-ghost" type="button" data-close-modal>انصراف</button>' +
          '<button class="btn btn-primary" type="button" id="save-appointment">ذخیره</button>'
      });

      var form = App.$('#appointment-form');
      var save = App.$('#save-appointment');

      save.addEventListener('click', function () {
        if (!App.validateRequired(form)) return;

        var data = App.formData(form);
        var startAt = data.date + 'T' + data.time + ':00';

        if (isNaN(new Date(startAt).getTime())) {
          App.toast('تاریخ یا ساعت نوبت معتبر نیست.', 'error');
          return;
        }

        save.disabled = true;

        DB.getAll(DB.STORES.appointments)
          .then(function (rows) {
            var newStart = new Date(startAt).getTime();
            var newEnd = newStart + Number(data.duration) * 60000;

            var conflict = rows.find(function (row) {
              if (
                row.deleted === true ||
                row.id === (appointment && appointment.id) ||
                row.counselorId !== data.counselorId ||
                ['cancelled', 'rejected'].indexOf(row.status) !== -1
              ) {
                return false;
              }

              var rowStartValue = row.startAt ||
                (row.date + 'T' + (row.time || '00:00'));

              var rowStart = new Date(rowStartValue).getTime();
              var rowEnd = rowStart + Number(row.duration || 60) * 60000;

              return newStart < rowEnd && newEnd > rowStart;
            });

            if (conflict) {
              throw new Error(
                'این مشاور در زمان انتخاب‌شده نوبت دیگری دارد.'
              );
            }

            var payload = {
              clientId: data.clientId,
              counselorId: data.counselorId,
              date: data.date,
              time: data.time,
              startAt: startAt,
              duration: Number(data.duration),
              sessionType: data.sessionType,
              method: data.method,
              status: data.status,
              requestNotes: data.requestNotes,
              decisionNotes: data.decisionNotes
            };

            if (appointment) {
              return DB.update(
                DB.STORES.appointments,
                appointment.id,
                payload,
                user.id
              );
            }

            return DB.add(
              DB.STORES.appointments,
              payload,
              user.id
            );
          })
          .then(function () {
            App.closeModal();
            App.toast('نوبت با موفقیت ذخیره شد.', 'success');
            App.refresh();
          })
          .catch(function (error) {
            save.disabled = false;
            App.toast(error.message || 'ثبت نوبت ممکن نشد.', 'error');
          });
      });
    }).catch(function (error) {
      App.toast(error.message, 'error');
    });
  };

})(window);

/* پایان بخش ۲ از ۳ فایل app.js */
/* Hamzeh Center - app.js
   بخش ۳ از ۳: پرداخت‌ها، پرونده، گزارش‌ها، پنل مراجع، پشتیبان‌گیری، تنظیمات و راه‌اندازی */

(function (global) {
  'use strict';

  var App = global.HC;

  if (!App) {
    throw new Error('بخش اول app.js بارگذاری نشده است.');
  }

  /* =========================================================
     پرداخت‌ها
     ========================================================= */

  App.pages.payments = function () {
    App.requirePermission('payments_view');

    return Promise.all([
      App.getVisible(DB.STORES.payments),
      DB.getAll(DB.STORES.clients),
      DB.getAll(DB.STORES.appointments)
    ]).then(function (parts) {
      var payments = parts[0];
      var clients = parts[1];
      var appointments = parts[2];
      var clientMap = {};
      var appointmentMap = {};
      var total = 0;

      clients.forEach(function (row) { clientMap[row.id] = row; });
      appointments.forEach(function (row) { appointmentMap[row.id] = row; });

      payments.sort(function (a, b) {
        return String(b.paidAt || b.createdAt).localeCompare(String(a.paidAt || a.createdAt));
      });

      total = payments.reduce(function (sum, row) {
        return sum + Number(row.amount || 0);
      }, 0);

      var list = payments.length
        ? payments.map(function (payment) {
            var client = clientMap[payment.clientId];
            var appointment = appointmentMap[payment.appointmentId];

            return (
              '<article class="list-item payment-row" data-id="' + App.escape(payment.id) + '">' +
                '<div class="avatar">﷼</div>' +
                '<div class="item-main">' +
                  '<div class="item-title">' + App.escape(App.fullName(client)) + '</div>' +
                  '<div class="item-sub">' +
                    App.escape(App.labels.paymentMethods[payment.method] || payment.method || 'روش ثبت نشده') +
                    ' • ' + App.formatDate(payment.paidAt || payment.createdAt, true) +
                  '</div>' +
                  '<div class="item-sub">' +
                    (payment.trackingCode ? 'پیگیری: ' + App.escape(payment.trackingCode) : 'بدون شماره پیگیری') +
                    (appointment ? ' • نوبت: ' + App.formatDate(appointment.startAt, true) : '') +
                  '</div>' +
                  '<div class="item-actions">' +
                    (Auth.can('payments_edit', payment)
                      ? '<button class="btn btn-outline btn-sm edit-payment" type="button">ویرایش</button>'
                      : '') +
                    (Auth.can('payments_delete', payment)
                      ? '<button class="btn btn-danger-outline btn-sm delete-payment" type="button">حذف</button>'
                      : '') +
                  '</div>' +
                '</div>' +
                '<div class="item-meta">' +
                  '<span class="amount">' + App.formatMoney(payment.amount) + '</span>' +
                '</div>' +
              '</article>'
            );
          }).join('')
        : App.empty('پرداختی ثبت نشده است.', '💳');

      return (
        '<section class="page">' +
          '<div class="stat-grid">' +
            '<div class="stat-card stat-green stat-wide">' +
              '<div class="stat-label">مجموع پرداخت‌های قابل مشاهده</div>' +
              '<div class="stat-value">' + App.formatNumber(total) + ' <small>ریال</small></div>' +
            '</div>' +
          '</div>' +

          '<div class="toolbar">' +
            '<div class="grow">' +
              '<input class="search-input" id="payment-search" type="search" placeholder="جست‌وجوی نام، مبلغ یا شماره پیگیری">' +
            '</div>' +
          '</div>' +

          '<div class="list">' + list + '</div>' +

          (Auth.can('payments_add')
            ? '<button class="fab" id="add-payment" type="button" aria-label="ثبت پرداخت">+</button>'
            : '') +
        '</section>'
      );
    });
  };

  App.actions.payments = function () {
    var search = App.$('#payment-search');

    if (search) {
      search.addEventListener('input', function () {
        var q = App.normalizeDigits(search.value).trim().toLowerCase();

        App.$$('.payment-row').forEach(function (row) {
          row.hidden = q && App.normalizeDigits(row.textContent).toLowerCase().indexOf(q) === -1;
        });
      });
    }

    var add = App.$('#add-payment');

    if (add) {
      add.addEventListener('click', function () {
        App.openPaymentForm();
      });
    }

    App.$$('.payment-row').forEach(function (row) {
      var id = row.getAttribute('data-id');
      var edit = App.$('.edit-payment', row);
      var remove = App.$('.delete-payment', row);

      if (edit) {
        edit.addEventListener('click', function () {
          DB.get(DB.STORES.payments, id).then(App.openPaymentForm);
        });
      }

      if (remove) {
        remove.addEventListener('click', function () {
          DB.get(DB.STORES.payments, id).then(function (payment) {
            App.confirm('این پرداخت حذف شود؟', function () {
              App.requirePermission('payments_delete', payment);
              return DB.update(DB.STORES.payments, id, { deleted: true }, Auth.currentUser().id).then(function () {
                App.toast('پرداخت حذف شد.', 'success');
                App.refresh();
              });
            }, true);
          });
        });
      }
    });
  };

  App.openPaymentForm = function (payment) {
    App.requirePermission(payment ? 'payments_edit' : 'payments_add', payment);

    Promise.all([
      App.getVisible(DB.STORES.clients),
      App.getVisible(DB.STORES.appointments)
    ]).then(function (parts) {
      var clients = parts[0].filter(App.isActiveRecord);
      var appointments = parts[1].filter(App.isActiveRecord);

      if (!clients.length) throw new Error('ابتدا یک مراجع ثبت کنید.');

      App.modal({
        title: payment ? 'ویرایش پرداخت' : 'ثبت پرداخت',
        fixed: true,
        body:
          '<form id="payment-form" class="form">' +
            '<div class="field">' +
              '<label>مراجع <span class="req">*</span></label>' +
              '<select class="input" name="clientId" required>' +
                '<option value="">انتخاب کنید</option>' +
                clients.map(function (client) {
                  return '<option value="' + App.escape(client.id) + '" ' +
                    (payment && payment.clientId === client.id ? 'selected' : '') + '>' +
                    App.escape(App.fullName(client)) +
                  '</option>';
                }).join('') +
              '</select>' +
            '</div>' +

            '<div class="field">' +
              '<label>نوبت مرتبط</label>' +
              '<select class="input" name="appointmentId">' +
                '<option value="">بدون نوبت مشخص</option>' +
                appointments.map(function (appointment) {
                  return '<option value="' + App.escape(appointment.id) + '" ' +
                    (payment && payment.appointmentId === appointment.id ? 'selected' : '') + '>' +
                    App.formatDate(appointment.startAt || appointment.date, true) +
                  '</option>';
                }).join('') +
              '</select>' +
            '</div>' +

            '<div class="field-row">' +
              '<div class="field">' +
                '<label>مبلغ به ریال <span class="req">*</span></label>' +
                '<input class="input input-ltr" name="amount" inputmode="numeric" required value="' +
                  App.escape(payment ? payment.amount || '' : '') + '">' +
              '</div>' +
              '<div class="field">' +
                '<label>روش پرداخت</label>' +
                '<select class="input" name="method">' +
                  Object.keys(App.labels.paymentMethods).map(function (key) {
                    return '<option value="' + key + '" ' +
                      (payment && payment.method === key ? 'selected' : '') + '>' +
                      App.escape(App.labels.paymentMethods[key]) +
                    '</option>';
                  }).join('') +
                '</select>' +
              '</div>' +
            '</div>' +

            '<div class="field-row">' +
              '<div class="field">' +
                '<label>تاریخ پرداخت</label>' +
                '<input class="input input-ltr" name="paidAt" type="datetime-local" value="' +
                  App.escape(App.dateTimeLocal(payment ? payment.paidAt || payment.createdAt : new Date().toISOString())) + '">' +
              '</div>' +
              '<div class="field">' +
                '<label>شماره پیگیری</label>' +
                '<input class="input input-ltr" name="trackingCode" value="' +
                  App.escape(payment ? payment.trackingCode || '' : '') + '">' +
              '</div>' +
            '</div>' +
          '</form>',
        footer:
          '<button class="btn btn-ghost" type="button" data-close-modal>انصراف</button>' +
          '<button class="btn btn-primary" type="button" id="save-payment">ذخیره</button>'
      });

      var form = App.$('#payment-form');
      var save = App.$('#save-payment');

      save.addEventListener('click', function () {
        if (!App.validateRequired(form)) return;

        var data = App.formData(form);
        var amount = Number(App.normalizeDigits(data.amount).replace(/[,\s]/g, ''));

        if (!amount || amount < 0) {
          App.toast('مبلغ پرداخت معتبر نیست.', 'error');
          return;
        }

        save.disabled = true;

        var payload = {
          clientId: data.clientId,
          appointmentId: data.appointmentId || '',
          amount: amount,
          method: data.method,
          paidAt: data.paidAt ? new Date(data.paidAt).toISOString() : new Date().toISOString(),
          trackingCode: data.trackingCode
        };

        Promise.resolve(payment
          ? DB.update(DB.STORES.payments, payment.id, payload, Auth.currentUser().id)
          : DB.add(DB.STORES.payments, payload, Auth.currentUser().id)
        ).then(function () {
          App.closeModal();
          App.toast('پرداخت ذخیره شد.', 'success');
          App.refresh();
        }).catch(function (error) {
          save.disabled = false;
          App.toast(error.message || 'ثبت پرداخت ممکن نشد.', 'error');
        });
      });
    }).catch(function (error) {
      App.toast(error.message, 'error');
    });
  };

  /* =========================================================
     پرونده محرمانه و گزارش جلسات
     ========================================================= */

  App.pages.notes = function () {
    App.requirePermission('notes_view');

    return App.renderClinicalList({
      store: DB.STORES.notes,
      title: 'یادداشت محرمانه',
      empty: 'یادداشت محرمانه‌ای ثبت نشده است.',
      icon: '🔒',
      addPermission: 'notes_add',
      editPermission: 'notes_edit',
      deletePermission: 'notes_delete',
      form: App.openNoteForm,
      body: function (row) {
        return App.escape(row.text || '');
      }
    });
  };

  App.pages.reports = function () {
    App.requirePermission('reports_view');

    return App.renderClinicalList({
      store: DB.STORES.reports,
      title: 'گزارش جلسه',
      empty: 'گزارش جلسه‌ای ثبت نشده است.',
      icon: '📝',
      addPermission: 'reports_add',
      editPermission: 'reports_edit',
      deletePermission: 'reports_delete',
      form: App.openReportForm,
      body: function (row) {
        return '<strong>خلاصه:</strong> ' + App.escape(row.summary || '') +
          '<br><strong>برنامه جلسه بعد:</strong> ' + App.escape(row.nextPlan || '');
      }
    });
  };

  App.renderClinicalList = function (cfg) {
    return Promise.all([
      App.getVisible(cfg.store),
      DB.getAll(DB.STORES.clients),
      DB.getAll(DB.STORES.users),
      DB.getAll(DB.STORES.appointments)
    ]).then(function (parts) {
      var rows = parts[0];
      var clients = parts[1];
      var users = parts[2];
      var appointments = parts[3];
      var clientMap = {};
      var userMap = {};
      var appointmentMap = {};

      clients.forEach(function (row) { clientMap[row.id] = row; });
      users.forEach(function (row) { userMap[row.id] = row; });
      appointments.forEach(function (row) { appointmentMap[row.id] = row; });

      rows.sort(function (a, b) {
        return String(b.createdAt).localeCompare(String(a.createdAt));
      });

      var list = rows.length
        ? rows.map(function (row) {
            var client = clientMap[row.clientId];
            var counselor = userMap[row.counselorId];
            var appointment = appointmentMap[row.appointmentId];

            return (
              '<article class="card note-card confidential clinical-row" data-id="' + App.escape(row.id) + '">' +
                '<div class="note-meta">' +
                  '<span>' + App.escape(App.fullName(client)) + '</span>' +
                  '<span>' + App.escape(App.fullName(counselor)) + '</span>' +
                  '<span>' + App.formatDate(row.createdAt, true) + '</span>' +
                  (appointment ? '<span>نوبت: ' + App.formatDate(appointment.startAt, true) + '</span>' : '') +
                '</div>' +
                '<div class="note-text">' + cfg.body(row) + '</div>' +
                '<div class="item-actions">' +
                  (Auth.can(cfg.editPermission, row)
                    ? '<button class="btn btn-outline btn-sm edit-clinical" type="button">ویرایش</button>'
                    : '') +
                  (Auth.can(cfg.deletePermission, row)
                    ? '<button class="btn btn-danger-outline btn-sm delete-clinical" type="button">حذف</button>'
                    : '') +
                '</div>' +
              '</article>'
            );
          }).join('')
        : App.empty(cfg.empty, cfg.icon);

      return (
        '<section class="page">' +
          '<div class="notice notice-danger">' +
            'این بخش محرمانه است. نسخه فعلی برای اطلاعات واقعی درمانی مناسب نیست مگر رمزنگاری محلی تکمیل شود.' +
          '</div>' +
          '<div class="list">' + list + '</div>' +
          (Auth.can(cfg.addPermission)
            ? '<button class="fab" id="add-clinical" type="button" aria-label="افزودن">+</button>'
            : '') +
        '</section>'
      );
    });
  };

  App.actions.notes = function () { App.bindClinicalActions(DB.STORES.notes, App.openNoteForm, 'notes_delete'); };
  App.actions.reports = function () { App.bindClinicalActions(DB.STORES.reports, App.openReportForm, 'reports_delete'); };

  App.bindClinicalActions = function (store, formFn, deletePermission) {
    var add = App.$('#add-clinical');

    if (add) add.addEventListener('click', function () { formFn(); });

    App.$$('.clinical-row').forEach(function (row) {
      var id = row.getAttribute('data-id');
      var edit = App.$('.edit-clinical', row);
      var del = App.$('.delete-clinical', row);

      if (edit) {
        edit.addEventListener('click', function () {
          DB.get(store, id).then(formFn);
        });
      }

      if (del) {
        del.addEventListener('click', function () {
          DB.get(store, id).then(function (record) {
            App.confirm('این مورد حذف شود؟', function () {
              App.requirePermission(deletePermission, record);
              return DB.update(store, id, { deleted: true }, Auth.currentUser().id).then(function () {
                App.toast('حذف شد.', 'success');
                App.refresh();
              });
            }, true);
          });
        });
      }
    });
  };

  App.clinicalSelects = function (record) {
    return Promise.all([
      App.getVisible(DB.STORES.clients),
      App.getVisible(DB.STORES.appointments),
      DB.getAll(DB.STORES.users)
    ]).then(function (parts) {
      var clients = parts[0].filter(App.isActiveRecord);
      var appointments = parts[1].filter(App.isActiveRecord);
      var counselors = parts[2].filter(function (u) {
        return u.role === 'counselor' && u.active !== false && u.deleted !== true;
      });

      if (Auth.currentUser().role === 'counselor') {
        counselors = counselors.filter(function (u) { return u.id === Auth.currentUser().id; });
      }

      return { clients: clients, appointments: appointments, counselors: counselors };
    });
  };

  App.openNoteForm = function (note) {
    App.requirePermission(note ? 'notes_edit' : 'notes_add', note);

    App.clinicalSelects(note).then(function (data) {
      App.modal({
        title: note ? 'ویرایش یادداشت محرمانه' : 'ثبت یادداشت محرمانه',
        fixed: true,
        body:
          '<form id="note-form" class="form">' +
            App.relationFields(data, note) +
            '<div class="field">' +
              '<label>یادداشت محرمانه <span class="req">*</span></label>' +
              '<textarea class="input" name="text" required maxlength="4000">' +
                App.escape(note ? note.text || '' : '') +
              '</textarea>' +
            '</div>' +
          '</form>',
        footer:
          '<button class="btn btn-ghost" type="button" data-close-modal>انصراف</button>' +
          '<button class="btn btn-primary" type="button" id="save-note">ذخیره</button>'
      });

      App.$('#save-note').addEventListener('click', function () {
        var form = App.$('#note-form');
        if (!App.validateRequired(form)) return;

        var d = App.formData(form);
        var payload = {
          clientId: d.clientId,
          counselorId: d.counselorId,
          appointmentId: d.appointmentId || '',
          text: d.text
        };

        var op = note
          ? DB.update(DB.STORES.notes, note.id, payload, Auth.currentUser().id)
          : DB.add(DB.STORES.notes, payload, Auth.currentUser().id);

        op.then(function () {
          App.closeModal();
          App.toast('یادداشت ذخیره شد.', 'success');
          App.refresh();
        }).catch(function (error) { App.toast(error.message, 'error'); });
      });
    });
  };

  App.openReportForm = function (report) {
    App.requirePermission(report ? 'reports_edit' : 'reports_add', report);

    App.clinicalSelects(report).then(function (data) {
      App.modal({
        title: report ? 'ویرایش گزارش جلسه' : 'ثبت گزارش جلسه',
        fixed: true,
        body:
          '<form id="report-form" class="form">' +
            App.relationFields(data, report) +
            App.textareaField('summary', 'خلاصه جلسه', report && report.summary, true) +
            App.textareaField('interventions', 'مداخلات انجام‌شده', report && report.interventions, false) +
            App.textareaField('clientReaction', 'واکنش مراجع', report && report.clientReaction, false) +
            App.textareaField('homework', 'تکالیف جلسه', report && report.homework, false) +
            App.textareaField('nextPlan', 'برنامه جلسه بعد', report && report.nextPlan, false) +
          '</form>',
        footer:
          '<button class="btn btn-ghost" type="button" data-close-modal>انصراف</button>' +
          '<button class="btn btn-primary" type="button" id="save-report">ذخیره</button>'
      });

      App.$('#save-report').addEventListener('click', function () {
        var form = App.$('#report-form');
        if (!App.validateRequired(form)) return;

        var d = App.formData(form);
        var payload = {
          clientId: d.clientId,
          counselorId: d.counselorId,
          appointmentId: d.appointmentId || '',
          summary: d.summary,
          interventions: d.interventions,
          clientReaction: d.clientReaction,
          homework: d.homework,
          nextPlan: d.nextPlan
        };

        var op = report
          ? DB.update(DB.STORES.reports, report.id, payload, Auth.currentUser().id)
          : DB.add(DB.STORES.reports, payload, Auth.currentUser().id);

        op.then(function () {
          App.closeModal();
          App.toast('گزارش جلسه ذخیره شد.', 'success');
          App.refresh();
        }).catch(function (error) { App.toast(error.message, 'error'); });
      });
    });
  };

  App.relationFields = function (data, record) {
    return (
      '<div class="field">' +
        '<label>مراجع <span class="req">*</span></label>' +
        '<select class="input" name="clientId" required>' +
          '<option value="">انتخاب کنید</option>' +
          data.clients.map(function (client) {
            return '<option value="' + App.escape(client.id) + '" ' +
              (record && record.clientId === client.id ? 'selected' : '') + '>' +
              App.escape(App.fullName(client)) +
            '</option>';
          }).join('') +
        '</select>' +
      '</div>' +

      '<div class="field">' +
        '<label>مشاور <span class="req">*</span></label>' +
        '<select class="input" name="counselorId" required>' +
          '<option value="">انتخاب کنید</option>' +
          data.counselors.map(function (c) {
            var selected = record ? record.counselorId === c.id : Auth.currentUser().id === c.id;
            return '<option value="' + App.escape(c.id) + '" ' + (selected ? 'selected' : '') + '>' +
              App.escape(App.fullName(c)) +
            '</option>';
          }).join('') +
        '</select>' +
      '</div>' +

      '<div class="field">' +
        '<label>نوبت مرتبط</label>' +
        '<select class="input" name="appointmentId">' +
          '<option value="">بدون نوبت مشخص</option>' +
          data.appointments.map(function (a) {
            return '<option value="' + App.escape(a.id) + '" ' +
              (record && record.appointmentId === a.id ? 'selected' : '') + '>' +
              App.formatDate(a.startAt || a.date, true) +
            '</option>';
          }).join('') +
        '</select>' +
      '</div>'
    );
  };

  App.textareaField = function (name, label, value, required) {
    return (
      '<div class="field">' +
        '<label>' + App.escape(label) + (required ? ' <span class="req">*</span>' : '') + '</label>' +
        '<textarea class="input" name="' + App.escape(name) + '" maxlength="4000" ' +
          (required ? 'required' : '') + '>' +
          App.escape(value || '') +
        '</textarea>' +
      '</div>'
    );
  };

  /* =========================================================
     پنل مراجع
     ========================================================= */

  App.pages.clientPanel = function () {
    var user = Auth.currentUser();

    if (!user || user.role !== 'client') {
      throw new Error('این بخش فقط برای مراجع فعال است.');
    }

    return Promise.all([
      DB.get(DB.STORES.clients, user.clientId),
      App.getVisible(DB.STORES.appointments),
      App.getVisible(DB.STORES.payments)
    ]).then(function (parts) {
      var client = parts[0];
      var appointments = parts[1];
      var payments = parts[2];
      var total = payments.reduce(function (sum, row) { return sum + Number(row.amount || 0); }, 0);

      var appointmentList = appointments.length
        ? appointments.map(function (a) {
            return (
              '<div class="list-item">' +
                '<div class="item-main">' +
                  '<div class="item-title">' + App.formatDate(a.startAt || a.date, true) + '</div>' +
                  '<div class="item-sub">' +
                    App.escape(App.labels.sessionTypes[a.sessionType] || a.sessionType || 'جلسه') +
                    ' • ' +
                    App.escape(App.labels.methods[a.method] || a.method || '') +
                  '</div>' +
                '</div>' +
                App.statusBadge(a.status) +
              '</div>'
            );
          }).join('')
        : App.empty('نوبتی برای شما ثبت نشده است.', '📅');

      return (
        '<section class="page">' +
          '<div class="welcome">' +
            '<h2 class="welcome-title">' + App.escape(App.fullName(client)) + '</h2>' +
            '<p class="welcome-sub">پنل اختصاصی مراجع</p>' +
          '</div>' +

          '<div class="stat-grid">' +
            '<div class="stat-card">' +
              '<div class="stat-label">نوبت‌های من</div>' +
              '<div class="stat-value">' + App.formatNumber(appointments.length) + '</div>' +
            '</div>' +
            '<div class="stat-card stat-green">' +
              '<div class="stat-label">پرداخت‌های من</div>' +
              '<div class="stat-value">' + App.formatNumber(total) + ' <small>ریال</small></div>' +
            '</div>' +
          '</div>' +

          '<h3 class="section-title">نوبت‌های من</h3>' +
          '<div class="list">' + appointmentList + '</div>' +
        '</section>'
      );
    });
  };

  /* =========================================================
     گزارش مدیریتی
     ========================================================= */

  App.pages.analytics = function () {
    App.requirePermission('analytics');

    return Promise.all([
      App.getVisible(DB.STORES.clients),
      App.getVisible(DB.STORES.appointments),
      App.getVisible(DB.STORES.payments),
      DB.getAll(DB.STORES.users)
    ]).then(function (parts) {
      var clients = parts[0];
      var appointments = parts[1];
      var payments = parts[2];
      var users = parts[3].filter(App.isActiveRecord);
      var totalIncome = payments.reduce(function (sum, p) { return sum + Number(p.amount || 0); }, 0);
      var counts = { pending: 0, approved: 0, rejected: 0, cancelled: 0, done: 0 };

      appointments.forEach(function (a) {
        counts[a.status] = (counts[a.status] || 0) + 1;
      });

      var counselorStats = users
        .filter(function (u) { return u.role === 'counselor'; })
        .map(function (u) {
          var n = appointments.filter(function (a) { return a.counselorId === u.id; }).length;
          return { name: App.fullName(u), count: n };
        })
        .sort(function (a, b) { return b.count - a.count; });

      var max = Math.max.apply(null, counselorStats.map(function (x) { return x.count; }).concat([1]));

      return (
        '<section class="page">' +
          '<div class="stat-grid">' +
            '<div class="stat-card"><div class="stat-label">مراجعان</div><div class="stat-value">' + App.formatNumber(clients.length) + '</div></div>' +
            '<div class="stat-card stat-navy"><div class="stat-label">کل نوبت‌ها</div><div class="stat-value">' + App.formatNumber(appointments.length) + '</div></div>' +
            '<div class="stat-card stat-green"><div class="stat-label">انجام‌شده</div><div class="stat-value">' + App.formatNumber(counts.done) + '</div></div>' +
            '<div class="stat-card stat-red"><div class="stat-label">لغوشده</div><div class="stat-value">' + App.formatNumber(counts.cancelled) + '</div></div>' +
            '<div class="stat-card stat-amber"><div class="stat-label">در انتظار</div><div class="stat-value">' + App.formatNumber(counts.pending) + '</div></div>' +
            '<div class="stat-card stat-green stat-wide"><div class="stat-label">درآمد کل</div><div class="stat-value">' + App.formatNumber(totalIncome) + ' <small>ریال</small></div></div>' +
          '</div>' +

          '<div class="card">' +
            '<h3 class="card-title">عملکرد مشاوران</h3>' +
            '<div class="bar-chart mt">' +
              (counselorStats.length ? counselorStats.map(function (row) {
                var w = Math.round((row.count / max) * 100);
                return '<div class="bar-row">' +
                  '<div class="bar-label">' + App.escape(row.name) + '</div>' +
                  '<div class="bar-track"><div class="bar-fill" style="width:' + w + '%"></div></div>' +
                  '<div class="bar-value">' + App.formatNumber(row.count) + '</div>' +
                '</div>';
              }).join('') : App.empty('مشاوری ثبت نشده است.', '📊')) +
            '</div>' +
          '</div>' +
        '</section>'
      );
    });
  };

  /* =========================================================
     پشتیبان‌گیری و تنظیمات
     ========================================================= */

  App.pages.backup = function () {
    App.requirePermission('backup');

    return Promise.resolve(
      '<section class="page">' +
        '<div class="notice notice-warning">' +
          'فایل پشتیبان JSON در این نسخه رمزنگاری نشده است. از ثبت اطلاعات واقعی مراجعان در نسخه آزمایشی خودداری کنید.' +
        '</div>' +

        '<div class="card">' +
          '<h2 class="card-title">خروجی گرفتن از اطلاعات</h2>' +
          '<p class="muted small mb">یک فایل JSON از داده‌های محلی ساخته می‌شود.</p>' +
          '<button class="btn btn-primary btn-block" id="export-backup" type="button">ساخت فایل پشتیبان</button>' +
        '</div>' +

        '<div class="card">' +
          '<h2 class="card-title">بازیابی اطلاعات</h2>' +
          '<p class="muted small mb">حالت امن، اطلاعات فایل را با اطلاعات فعلی ادغام می‌کند و چیزی را حذف نمی‌کند.</p>' +
          '<input class="input" id="import-file" type="file" accept="application/json,.json">' +
          '<button class="btn btn-outline btn-block mt" id="import-merge" type="button">بازیابی امن و ادغام</button>' +
        '</div>' +
      '</section>'
    );
  };

  App.actions.backup = function () {
    var exportButton = App.$('#export-backup');
    var importButton = App.$('#import-merge');
    var importFile = App.$('#import-file');

    if (exportButton) {
      exportButton.addEventListener('click', function () {
        DB.exportString().then(function (text) {
          var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'hamzeh-center-backup-' + App.today() + '.json';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          App.toast('فایل پشتیبان ساخته شد.', 'success');
        }).catch(function (error) {
          App.toast(error.message || 'خروجی گرفتن ممکن نشد.', 'error');
        });
      });
    }

    if (importButton) {
      importButton.addEventListener('click', function () {
        var file = importFile && importFile.files && importFile.files[0];

        if (!file) {
          App.toast('ابتدا فایل پشتیبان را انتخاب کنید.', 'error');
          return;
        }

        var reader = new FileReader();

        reader.onload = function () {
          App.confirm('اطلاعات فایل با اطلاعات فعلی ادغام شود؟ چیزی حذف نمی‌شود.', function () {
            return DB.importAll(reader.result, 'merge').then(function (res) {
              App.toast('بازیابی انجام شد. افزوده: ' + res.inserted + '، به‌روزرسانی: ' + res.updated, 'success');
              App.refresh();
            });
          });
        };

        reader.onerror = function () {
          App.toast('خواندن فایل ممکن نشد.', 'error');
        };

        reader.readAsText(file);
      });
    }
  };

  App.pages.settings = function () {
    App.requirePermission('settings');

    return Sync.getServerUrl().then(function (url) {
      return (
        '<section class="page">' +
          '<div class="card">' +
            '<h2 class="card-title">تغییر رمز عبور من</h2>' +
            '<form id="password-form" class="form mt">' +
              '<div class="field"><label>رمز فعلی</label><input class="input input-ltr" name="oldPassword" type="password" required></div>' +
              '<div class="field"><label>رمز جدید</label><input class="input input-ltr" name="newPassword" type="password" required minlength="8"></div>' +
              '<button class="btn btn-primary btn-block" type="submit">تغییر رمز</button>' +
            '</form>' +
          '</div>' +

          '<div class="card">' +
            '<h2 class="card-title">تنظیمات اتصال آنلاین آینده</h2>' +
            '<form id="server-form" class="form mt">' +
              '<div class="field"><label>آدرس سرور</label><input class="input input-ltr" name="serverUrl" placeholder="https://example.com" value="' + App.escape(url || '') + '"></div>' +
              '<div class="field"><label>توکن دسترسی</label><input class="input input-ltr" name="token" type="password"></div>' +
              '<button class="btn btn-outline btn-block" type="submit">ذخیره اتصال</button>' +
            '</form>' +
          '</div>' +
        '</section>'
      );
    });
  };

  App.actions.settings = function () {
    var passForm = App.$('#password-form');
    var serverForm = App.$('#server-form');

    if (passForm) {
      passForm.addEventListener('submit', function (event) {
        event.preventDefault();

        if (!App.validateRequired(passForm)) return;

        var data = App.formData(passForm);

        Auth.changePassword(Auth.currentUser().id, data.oldPassword, data.newPassword)
          .then(function () {
            passForm.reset();
            App.toast('رمز عبور تغییر کرد.', 'success');
          })
          .catch(function (error) {
            App.toast(error.message, 'error');
          });
      });
    }

    if (serverForm) {
      serverForm.addEventListener('submit', function (event) {
        event.preventDefault();

        var data = App.formData(serverForm);

        Sync.setServer(data.serverUrl, data.token)
          .then(function () {
            App.toast('تنظیمات اتصال ذخیره شد.', 'success');
          })
          .catch(function (error) {
            App.toast(error.message, 'error');
          });
      });
    }
  };

  /* =========================================================
     راه‌اندازی نهایی
     ========================================================= */

  App.bindShell = function () {
    var menu = App.$('#menu-btn');
    var close = App.$('#drawer-close');
    var backdrop = App.$('#drawer-backdrop');
    var logout = App.$('#logout-btn');
    var lock = App.$('#lock-btn');

    if (menu) menu.addEventListener('click', App.openDrawer);
    if (close) close.addEventListener('click', App.closeDrawer);
    if (backdrop) backdrop.addEventListener('click', App.closeDrawer);

    if (logout) {
      logout.addEventListener('click', function () {
        App.confirm('از حساب خارج شوید؟', function () {
          Auth.logout();
          App.showLogin();
        });
      });
    }

    if (lock) {
      lock.addEventListener('click', function () {
        Auth.lockApp();
      });
    }
  };

  App.init = function () {
    var splash = App.$('#splash');

    DB.open()
      .then(function () {
        return Auth.ensureDefaultAdmin();
      })
      .then(function () {
        App.bindShell();
        Auth.setLockCallback(App.showLock);
        Sync.init();

        if (Auth.isLoggedIn()) {
          App.showApplication();
        } else {
          App.showLogin();
        }

        if (splash) splash.hidden = true;
      })
      .catch(function (error) {
        if (splash) {
          splash.innerHTML =
            '<div class="auth-card">' +
              '<h1 class="auth-title">خطا در راه‌اندازی</h1>' +
              '<p class="form-error">' + App.escape(error.message || 'برنامه اجرا نشد.') + '</p>' +
            '</div>';
        }
      });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', App.init);
  } else {
    App.init();
  }

})(window);

/* پایان فایل app.js */
