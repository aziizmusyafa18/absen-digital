/**
 * ADINDA Teacher Workspace - guru-workspace.js
 * All data comes from real API endpoints. No dummy data.
 */
(function () {
  'use strict';

  const API_BASE = '/api/guru';

  const ATTENDANCE_STATUSES = [
    { value: 'hadir', label: 'Hadir', badge: 'badge-success', icon: 'bi-check-circle-fill' },
    { value: 'izin', label: 'Izin', badge: 'badge-warning', icon: 'bi-clock-fill' },
    { value: 'tanpa_ket', label: 'Alpha', badge: 'badge-danger', icon: 'bi-dash-circle-fill' },
  ];

  const VIEWS = {
    workspace: 'view-workspace',
    absen: 'view-absen',
    nilai: 'view-nilai',
    pola: 'view-pola',
  };

  const state = {
    guru: null,
    classes: [],
    selectedClassId: null,
    selectedAbsenClassId: null,
    selectedNilaiClassId: null,
    workspaceData: null,
    classesLoaded: false,
    classesRequest: null,
    students: [],
    studentsCache: {},
    studentsRequests: {},
    nilaiData: [],
    isSubmitting: false,
    unsavedChanges: false,
    attendanceMap: {},
    workspaceRequest: null,
    attendanceHistoryLoaded: false,
    attendanceHistoryData: [],
    gradeHistoryLoaded: false,
    gradeHistoryData: [],
    polaData: null,
    selectedPolaSiswa: null,
    currentJimJurnalId: null,
    wibClockBase: null,
    wibClockSyncedAt: 0,
    wibClockTimer: null,
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const getElement = (target) => {
    if (target && target.nodeType === 1) return target;
    if (typeof target !== 'string') return null;
    return target.startsWith('#') ? $(target) : document.getElementById(target);
  };

  async function apiFetch(path, options = {}, baseUrl = API_BASE) {
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    };

    const res = await fetch(baseUrl + path, {
      ...options,
      headers,
      credentials: 'same-origin',
    });

    if (res.status === 401) {
      if (window.AuthUtils && typeof window.AuthUtils.clearAuthStorage === 'function') {
        window.AuthUtils.clearAuthStorage({ notifyServer: false });
      } else {
        localStorage.removeItem('token');
        localStorage.removeItem('userData');
      }
      window.location.href = 'login.html';
      throw new Error('Session expired');
    }

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'HTTP ' + res.status);
    }

    return res.json();
  }

  function showToast(message, type) {
    type = type || 'success';
    const toastEl = $('#notification');
    const toastIcon = $('#notification-icon');
    const toastMsg = $('#notification-message');

    if (!toastEl || !toastMsg) return;

    toastMsg.textContent = message;
    const iconClass = type === 'success' ? 'check-circle-fill' : type === 'error' ? 'exclamation-circle-fill' : 'info-circle-fill';
    const textClass = type === 'success' ? 'success' : type === 'error' ? 'danger' : 'info';
    toastIcon.className = 'bi bi-' + iconClass + ' text-' + textClass + ' fs-5';

    if (typeof bootstrap !== 'undefined' && bootstrap.Toast) {
      const bsToast = new bootstrap.Toast(toastEl, { autohide: true, delay: 5000 });
      bsToast.show();
    }
  }

  function showModalEl(modalEl) {
    if (modalEl && typeof bootstrap !== 'undefined' && bootstrap.Modal) {
      bootstrap.Modal.getOrCreateInstance(modalEl).show();
    }
  }

  function hideModalEl(modalEl) {
    if (modalEl && typeof bootstrap !== 'undefined' && bootstrap.Modal) {
      bootstrap.Modal.getOrCreateInstance(modalEl).hide();
    }
  }

  // Bootstrap only catches Escape while focus sits inside the dialog.
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    var modalEl = $('#modalJournalAnalysis');
    if (modalEl && modalEl.classList.contains('show')) hideModalEl(modalEl);
  });

  function formatDateWIB(dateString) {
    if (!dateString) return '-';
    const d = new Date(dateString);
    return d.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatDatePartsWIB(dateString) {
    if (!dateString) return { date: '-', time: '' };
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return { date: '-', time: '' };
    return {
      date: d.toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      time: d.toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }) + ' WIB',
    };
  }

  function getWibGreeting(nowDate, guruName) {
    const wibHour = Number(new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Jakarta',
    }).format(nowDate || new Date()));
    const prefix = wibHour < 11 ? 'Selamat pagi' : wibHour < 15 ? 'Selamat siang' : wibHour < 18 ? 'Selamat sore' : 'Selamat malam';
    return guruName ? (prefix + ', ' + guruName) : (prefix + ', selamat bertugas');
  }

  function updateWibClock() {
    const now = state.wibClockBase
      ? new Date(state.wibClockBase + Date.now() - state.wibClockSyncedAt)
      : new Date();
    const dateEl = $('#current-date');
    const clockEl = $('#workspace-clock-pill');
    const greetEl = $('#workspace-greeting');

    if (dateEl) {
      dateEl.textContent = new Intl.DateTimeFormat('id-ID', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }).format(now);
    }

    if (clockEl) {
      clockEl.textContent = new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        timeZone: 'Asia/Jakarta',
      }).format(now) + ' WIB';
    }

    if (greetEl) {
      greetEl.textContent = getWibGreeting(now, state.guru && state.guru.nama);
    }
  }

  function syncWibClock(dateValue, timeValue) {
    const date = typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
      ? dateValue
      : null;
    const time = typeof timeValue === 'string' ? timeValue.slice(0, 5) : null;
    const parsed = date && time && /^\d{2}:\d{2}$/.test(time)
      ? new Date(date + 'T' + time + ':00+07:00')
      : null;

    if (parsed && !Number.isNaN(parsed.getTime())) {
      state.wibClockBase = parsed.getTime();
      state.wibClockSyncedAt = Date.now();
    }

    updateWibClock();
  }

  function initWibClock() {
    updateWibClock();
    if (!state.wibClockTimer) {
      state.wibClockTimer = window.setInterval(updateWibClock, 15000);
    }
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) updateWibClock();
    });
  }

  function isMobileLayout() {
    return window.matchMedia('(max-width: 992px)').matches;
  }

  function setMobileSidebar(isOpen, returnFocus) {
    const sidebar = $('#sidebar');
    const overlay = $('#sidebar-overlay');
    const toggle = $('#sidebar-toggle-btn');
    if (!sidebar || !overlay) return;

    sidebar.classList.toggle('open', isOpen);
    overlay.classList.toggle('show', isOpen);
    overlay.setAttribute('aria-hidden', String(!isOpen));
    sidebar.setAttribute('aria-hidden', String(!isOpen));
    sidebar.inert = !isOpen;

    if (toggle) {
      toggle.setAttribute('aria-expanded', String(isOpen));
      toggle.setAttribute('aria-label', isOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi');
      if (!isOpen && returnFocus) toggle.focus();
    }
  }

  function initSidebarControls() {
    const sidebar = $('#sidebar');
    const overlay = $('#sidebar-overlay');
    const toggle = $('#sidebar-toggle-btn');
    const main = $('.main-content');
    if (!sidebar || !overlay || !toggle) return;

    const syncViewport = function () {
      if (isMobileLayout()) {
        sidebar.classList.remove('collapsed');
        if (main) main.classList.remove('expanded');
        setMobileSidebar(false, false);
      } else {
        sidebar.classList.remove('open');
        overlay.classList.remove('show');
        overlay.setAttribute('aria-hidden', 'true');
        sidebar.setAttribute('aria-hidden', 'false');
        sidebar.inert = false;
        const collapsed = sidebar.classList.contains('collapsed');
        if (main) main.classList.toggle('expanded', collapsed);
        toggle.setAttribute('aria-expanded', String(!collapsed));
        toggle.setAttribute('aria-label', collapsed ? 'Perluas navigasi' : 'Ciutkan navigasi');
      }
    };

    toggle.addEventListener('click', function () {
      if (isMobileLayout()) {
        setMobileSidebar(!sidebar.classList.contains('open'), false);
        return;
      }

      const collapsed = sidebar.classList.toggle('collapsed');
      if (main) main.classList.toggle('expanded', collapsed);
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.setAttribute('aria-label', collapsed ? 'Perluas navigasi' : 'Ciutkan navigasi');
    });

    overlay.addEventListener('click', function () {
      setMobileSidebar(false, true);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && isMobileLayout() && sidebar.classList.contains('open')) {
        setMobileSidebar(false, true);
      }
    });

    window.addEventListener('resize', syncViewport);
    syncViewport();
  }

  function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
  }

  function setView(view) {
    const viewKey = Object.prototype.hasOwnProperty.call(VIEWS, view)
      ? view
      : Object.keys(VIEWS).find(function (key) { return VIEWS[key] === view; });
    if (!viewKey) return;
    const viewId = VIEWS[viewKey];

    $$('.guru-view').forEach(function (el) { el.classList.add('d-none'); });

    $$('#sidebar .nav-link[data-view], .guru-mobile-nav-btn[data-view]').forEach(function (el) {
      el.classList.remove('active');
      el.removeAttribute('aria-current');
    });

    const target = $('#' + viewId);
    if (target) {
      target.classList.remove('d-none');
    }

    const sidebarBtn = $('#sidebar .nav-link[data-view="' + viewKey + '"]');
    const mobileBtn = $('.guru-mobile-nav-btn[data-view="' + viewKey + '"]');
    if (sidebarBtn) {
      sidebarBtn.classList.add('active');
      sidebarBtn.setAttribute('aria-current', 'page');
    }
    if (mobileBtn) {
      mobileBtn.classList.add('active');
      mobileBtn.setAttribute('aria-current', 'page');
    }

    const titles = {
      workspace: 'Ringkasan Kerja',
      absen: 'Absensi & Jurnal',
      nilai: 'Input & Rekap Nilai',
      pola: 'Siswa Berisiko',
    };
    const titleEl = $('#workspace-page-title');
    if (titleEl && titles[viewKey]) {
      titleEl.textContent = titles[viewKey];
    }

    const sidebar = $('#sidebar');
    if (isMobileLayout() && sidebar?.classList.contains('open')) {
      setMobileSidebar(false, true);
    }

    const mainContent = $('.main-content');
    if (mainContent) mainContent.scrollTop = 0;

    state.selectedView = viewKey;
  }

  function showSection(containerId, show) {
    const el = getElement(containerId);
    if (el) {
      if (show) el.classList.remove('d-none');
      else el.classList.add('d-none');
      el.removeAttribute('aria-busy');
    }
  }

  function showLoading(containerId, message) {
    message = message || 'Memuat...';
    const el = getElement(containerId);
    if (!el) return;
    el.innerHTML = '<div class="workspace-state text-center py-4"><div class="spinner-border spinner-border-sm text-primary" role="status" aria-hidden="true"></div><span class="ms-2">' + escapeHtml(message) + '</span></div>';
    showSection(containerId, true);
    el.setAttribute('aria-busy', 'true');
  }

  function showEmpty(containerId, icon, title, subtitle, actionBtn) {
    const el = getElement(containerId);
    if (!el) return;
    var btnHtml = '';
    if (actionBtn) {
      btnHtml = '<button type="button" class="btn btn-primary mt-3" ' + (actionBtn.attrs || '') + '><i class="bi ' + actionBtn.icon + ' me-2" aria-hidden="true"></i>' + escapeHtml(actionBtn.label) + '</button>';
    }
    el.innerHTML = '<div class="empty-state py-5"><i class="bi ' + icon + ' opacity-25"></i><h3>' + escapeHtml(title) + '</h3><p class="guru-muted-strong">' + escapeHtml(subtitle) + '</p>' + btnHtml + '</div>';
    showSection(containerId, true);
  }

  function applyGuruProfile(guru) {
    if (!guru) return;
    state.guru = { ...(state.guru || {}), ...guru };

    const name = state.guru.nama || 'Guru';
    const role = state.guru.mapel || 'Pengajar';
    const initial = name.trim().charAt(0).toUpperCase() || 'G';
    const userName = $('#user-name');
    const userRole = $('#user-role');
    const teacherMeta = $('#workspace-teacher-meta');
    const greetEl = $('#workspace-greeting');
    const avatarInitial = $('#user-avatar-initial');
    const avatarImage = $('#user-avatar-img');
    const previewInitial = $('#profile-preview-initial');
    const previewImage = $('#profile-preview-img');
    const imageUrl = guru.foto ? getProfileImageUrl(guru.foto) : '';

    if (userName) userName.textContent = name;
    if (userRole) userRole.textContent = role;
    if (teacherMeta) teacherMeta.textContent = name + ' · ' + role;
    if (greetEl) {
      const now = state.wibClockBase ? new Date(state.wibClockBase + Date.now() - state.wibClockSyncedAt) : new Date();
      greetEl.textContent = getWibGreeting(now, state.guru.nama || name);
    }
    if (avatarInitial) avatarInitial.textContent = initial;
    if (previewInitial) previewInitial.textContent = initial;

    [[avatarImage, avatarInitial], [previewImage, previewInitial]].forEach(function (pair) {
      const image = pair[0];
      const fallback = pair[1];
      if (!image || !fallback) return;
      if (imageUrl) {
        image.src = imageUrl;
        image.classList.remove('d-none');
        fallback.classList.add('d-none');
      } else {
        image.removeAttribute('src');
        image.classList.add('d-none');
        fallback.classList.remove('d-none');
      }
    });

    const avatarButton = $('#user-avatar-container');
    if (avatarButton) avatarButton.setAttribute('aria-label', 'Buka menu akun ' + name);
    if (avatarImage) avatarImage.alt = 'Foto profil ' + name;

    const isAdmin = state.guru.role === 'admin';
    ['#sidebar-admin-link', '#account-admin-link'].forEach(function (selector) {
      const link = $(selector);
      if (link) link.classList.toggle('d-none', !isAdmin);
    });
  }

  function getProfileImageUrl(photoPath) {
    if (/^(https?:|data:|blob:)/i.test(photoPath)) return photoPath;
    return '/' + String(photoPath).replace(/^\/+/, '');
  }

  function initAuth() {
    try {
      if (!window.AuthUtils || typeof window.AuthUtils.requireAuth !== 'function') {
        // Fallback minimal jika auth-utils gagal dimuat
        let userData = {};
        try { userData = JSON.parse(localStorage.getItem('userData') || '{}'); } catch (e) { userData = {}; }
        const expired = typeof userData.sessionExpiresAt === 'number' && userData.sessionExpiresAt <= Date.now();
        if (!userData || !userData.role || expired || (userData.role !== 'guru' && userData.role !== 'admin')) {
          window.location.href = 'login.html';
          return false;
        }
        state.guru = userData;
        applyGuruProfile(state.guru);
        return true;
      }
      const auth = window.AuthUtils.requireAuth(['guru', 'admin'], 'login.html');
      if (!auth) return false;
      state.guru = auth.userData || null;
      applyGuruProfile(state.guru);
      return true;
    } catch (err) {
      console.error('[initAuth] Error:', err);
      return false;
    }
  }

  // ============================================================
  // Workspace View (View 1) - SWR Cache & Prefetch
  // ============================================================
  function getGuruCacheSuffix() {
    return (state.guru && state.guru.id) ? String(state.guru.id) : 'anon';
  }

  function readSessionCache(key, maxAgeMs) {
    try {
      var raw = sessionStorage.getItem(key);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.ts || (Date.now() - parsed.ts) > maxAgeMs) {
        sessionStorage.removeItem(key);
        return null;
      }
      return parsed.data;
    } catch (e) {
      return null;
    }
  }

  function writeSessionCache(key, data) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data: data }));
    } catch (e) {}
  }

  function applyWorkspaceData(data) {
    if (!data) return;
    state.workspaceData = data;
    if (data.guru) applyGuruProfile(data.guru);

    syncWibClock(data.server_date_wib, data.server_time_wib);

    const stats = data.stats || {};
    const teacherMeta = $('#workspace-teacher-meta');
    if (teacherMeta && state.guru) {
      const metaParts = [state.guru.nama || 'Guru', state.guru.mapel || 'Pengajar'];
      if (state.guru.nip) metaParts.push('NIP ' + state.guru.nip);
      if (typeof stats.total_kelas_diampu === 'number') {
        metaParts.push(stats.total_kelas_diampu + ' kelas diampu');
      }
      teacherMeta.textContent = metaParts.join(' · ');
    }
    $('#ws-stat-kelas').textContent = stats.total_kelas_diampu || 0;
    $('#ws-stat-kelas-note').textContent = 'Kelas yang diampu';
    $('#ws-stat-siswa').textContent = stats.total_siswa_diampu || 0;
    $('#ws-stat-selesai').textContent = (stats.absen_selesai_hari_ini || 0) + ' / ' + (stats.total_kelas_diampu || 0);
    $('#ws-stat-belum-note').textContent = (stats.absen_belum_selesai || 0) + ' kelas belum diabsen';
    $('#ws-stat-hadir').textContent = (stats.kehadiran_hari_ini && stats.kehadiran_hari_ini.hadir) || 0;
    $('#ws-stat-hadir-note').textContent = 'Kehadiran tercatat hari ini';

    renderSchedule(data.assigned_classes);
    renderProgress(data.assigned_classes);
    renderReminders(data.reminders);
    renderRecentActivity(data.recent_activity);
    renderHistory(data.recent_attendance);
  }

  async function fetchWorkspacePayload(forceRefresh) {
    if (!forceRefresh && window.__adindaPrefetch && window.__adindaPrefetch.workspace) {
      var prefetchPromise = window.__adindaPrefetch.workspace;
      window.__adindaPrefetch.workspace = null;
      var prefetched = await prefetchPromise;
      if (prefetched && prefetched.success) {
        return prefetched;
      }
    }
    return apiFetch('/workspace' + (forceRefresh ? '?refresh=true' : ''));
  }

  async function loadWorkspace(forceRefresh) {
    if (state.workspaceRequest && !forceRefresh) return state.workspaceRequest;

    var wsCacheKey = 'adinda_ws_v1_' + getGuruCacheSuffix();
    if (forceRefresh) {
      try { sessionStorage.removeItem(wsCacheKey); } catch (e) {}
    }
    var cachedWs = !forceRefresh ? readSessionCache(wsCacheKey, 3 * 60 * 1000) : null;

    if (cachedWs) {
      applyWorkspaceData(cachedWs);
    } else {
      showLoading('workspace-schedule-container', 'Memuat jadwal mengajar hari ini...');
      showLoading('workspace-progress-container', 'Menghitung progres kelas...');
      showLoading('workspace-reminders-container', 'Memeriksa tugas tertunda...');
      showLoading('workspace-activity-container', 'Memuat aktivitas terbaru...');
      showLoading('workspace-history-container', 'Memuat riwayat absensi...');
    }

    const request = (async function () {
      try {
        const data = await fetchWorkspacePayload(forceRefresh);
        writeSessionCache('adinda_ws_v1_' + ((data.guru && data.guru.id) ? data.guru.id : getGuruCacheSuffix()), data);
        applyWorkspaceData(data);
      } catch (err) {
        console.error('[loadWorkspace] Error:', err);
        if (!cachedWs) {
          showEmpty('workspace-schedule-container', 'bi-exclamation-circle', 'Gagal memuat jadwal', 'Periksa koneksi, lalu muat ulang ringkasan.', {
            icon: 'bi-arrow-clockwise', label: 'Muat Ulang', attrs: 'onclick="window.adindaWorkspace.refreshWorkspace()"'
          });
          showEmpty('workspace-progress-container', 'bi-exclamation-circle', 'Progres belum tersedia', 'Ringkasan progres gagal dimuat.');
          showEmpty('workspace-reminders-container', 'bi-exclamation-circle', 'Pengingat belum tersedia', 'Data pengingat gagal dimuat.');
          showEmpty('workspace-activity-container', 'bi-exclamation-circle', 'Aktivitas belum tersedia', 'Riwayat aktivitas gagal dimuat.');
          showEmpty('workspace-history-container', 'bi-exclamation-circle', 'Riwayat absensi belum tersedia', 'Data riwayat gagal dimuat. Periksa koneksi lalu muat ulang.');
          ['ws-stat-kelas', 'ws-stat-siswa', 'ws-stat-selesai', 'ws-stat-hadir'].forEach(function (id) {
            const value = $('#' + id);
            if (value) value.textContent = '-';
          });
          ['ws-stat-kelas-note', 'ws-stat-belum-note', 'ws-stat-hadir-note'].forEach(function (id) {
            const note = $('#' + id);
            if (note) note.textContent = 'Data belum tersedia';
          });
        }
      }
    })();

    state.workspaceRequest = request;
    try {
      await request;
    } finally {
      state.workspaceRequest = null;
    }
  }

  function renderSchedule(assignedClasses) {
    const container = $('#workspace-schedule-container');
    if (!container) return;

    if (!assignedClasses || assignedClasses.length === 0) {
      const isAdmin = state.guru && state.guru.role === 'admin';
      showEmpty(
        container,
        'bi-calendar2-week',
        'Belum ada jadwal mengajar',
        isAdmin
          ? 'Akun admin ini belum memiliki penugasan mengajar. Tambahkan penugasan kelas melalui Master Data untuk mulai mengisi absensi.'
          : 'Anda belum ditugaskan mengajar kelas mana pun. Hubungi admin sekolah untuk penugasan kelas.',
        isAdmin ? null : {
          icon: 'bi-person-gear', label: 'Edit Profil', attrs: 'data-bs-toggle="modal" data-bs-target="#profileModal"'
        }
      );
      return;
    }

    const html = assignedClasses.map(function (cls) {
      const jamMulai = cls.jam_mulai;
      const jamDisplay = jamMulai ? jamMulai.slice(0, 5) : '-';
      const studentInfo = cls.student_count > 0 ? cls.student_count + ' siswa' : 'Belum ada siswa';

      let statusClass, statusLabel, statusIcon, actionBtn;
      if (cls.status === 'selesai') {
        statusClass = 'bg-success-subtle text-success-emphasis border border-success-subtle';
        statusLabel = 'Selesai';
        statusIcon = 'bi-check2-circle';
        actionBtn = '<button type="button" class="btn btn-outline btn-sm" onclick="window.adindaWorkspace.openAbsen(\'' + cls.kelas_id + '\')"><i class="bi bi-clipboard2-check me-1"></i>Lihat Absensi</button>';
      } else if (cls.status === 'berlangsung') {
        statusClass = 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
        statusLabel = 'Sedang Berlangsung';
        statusIcon = 'bi-play-circle';
        actionBtn = '<button type="button" class="btn btn-outline btn-sm" onclick="window.adindaWorkspace.openAbsen(\'' + cls.kelas_id + '\')"><i class="bi bi-clipboard2-check me-1"></i>Mulai Absen</button>';
      } else if (cls.status === 'akan_berlangsung') {
        statusClass = 'bg-info-subtle text-info-emphasis border border-info-subtle';
        statusLabel = 'Akan Berlangsung';
        statusIcon = 'bi-clock';
        actionBtn = '<button type="button" class="btn btn-outline btn-sm" disabled title="Belum waktunya"><i class="bi bi-clock me-1"></i>Belum Waktu</button>';
      } else {
        statusClass = 'bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle';
        statusLabel = 'Jam Belum Diatur';
        statusIcon = 'bi-dash-circle';
        actionBtn = '<button type="button" class="btn btn-outline btn-sm" disabled title="Jam wajib belum diatur"><i class="bi bi-dash me-1"></i>Tidak Dapat Absen</button>';
      }

      const grade = cls.grade_progress || {};
      const gradeInfo = grade.total_students > 0 ? (grade.graded_students || 0) + '/' + grade.total_students + ' nilai' : 'Belum ada nilai';

      return '<div class="schedule-card d-flex align-items-center justify-content-between"><div class="flex-grow-1 min-w-0"><div class="d-flex align-items-center gap-2 mb-1"><span class="badge ' + statusClass + ' small px-2 py-1"><i class="bi ' + statusIcon + ' me-1"></i>' + escapeHtml(statusLabel) + '</span></div><div class="d-flex align-items-baseline gap-2 mb-1"><strong class="text-main fs-5">' + escapeHtml(cls.kelas_nama) + '</strong><span class="text-muted small">' + escapeHtml(cls.tingkat || '') + ' \u00b7 ' + escapeHtml(cls.tahun_ajaran || '') + '</span></div><div class="d-flex align-items-center gap-2 mb-1"><span class="text-muted small"><i class="bi bi-book me-1"></i> ' + escapeHtml(cls.mata_pelajaran || '-') + '</span><span class="text-muted small"><i class="bi bi-clock me-1"></i> ' + jamDisplay + ' WIB</span><span class="text-muted small"><i class="bi bi-building me-1"></i> ' + studentInfo + '</span></div>' + (grade.total_students > 0 ? '<div class="d-flex align-items-center gap-2"><span class="text-muted small"><i class="bi bi-journal-text me-1"></i> ' + gradeInfo + '</span></div>' : '') + '</div><div class="d-flex gap-2 flex-shrink-0">' + actionBtn + '</div></div>';
    }).join('');

    container.innerHTML = html;
    showSection('workspace-schedule-container', true);
  }

  function getMinutesSinceMidnight(timeStr) {
    if (!timeStr) return null;
    const parts = String(timeStr).split(':').map(Number);
    return parts[0] * 60 + parts[1];
  }

  function renderProgress(assignedClasses) {
    const container = $('#workspace-progress-container');
    if (!container) return;

    if (!assignedClasses || assignedClasses.length === 0) {
      showEmpty(container, 'bi-bar-chart', 'Belum ada data progres', 'Pilih kelas untuk melihat progres absensi, jurnal, dan nilai.', {
        icon: 'bi-arrow-clockwise', label: 'Muat Ulang', attrs: 'onclick="window.adindaWorkspace.refreshWorkspace()"'
      });
      return;
    }

    const html = assignedClasses.map(function (cls) {
      const grade = cls.grade_progress || {};
      const total = grade.total_students || 0;
      const graded = grade.graded_students || 0;
      const pct = total > 0 ? Math.round((graded / total) * 100) : 0;

      const absenBadge = cls.status === 'selesai' ? '<span class="badge bg-success">Absensi Selesai</span>' : '<span class="badge bg-warning">Absensi Belum Selesai</span>';
      const jurnalBadge = cls.today_jurnal ? '<span class="badge bg-success">Jurnal Selesai</span>' : '<span class="badge bg-warning">Jurnal Belum Selesai</span>';
      const nilaiBadge = pct >= 100 ? '<span class="badge bg-success">Nilai Lengkap</span>' : pct > 0 ? '<span class="badge bg-warning">Nilai Sebagian</span>' : '<span class="badge bg-secondary">Belum Ada Nilai</span>';

      return '<div class="progress-card"><div class="d-flex justify-content-between align-items-start mb-2"><div><h6 class="fw-bold mb-1 text-main">' + escapeHtml(cls.kelas_nama) + '</h6><span class="small text-muted">' + escapeHtml(cls.mata_pelajaran || '-') + '</span></div><span class="badge bg-primary">' + escapeHtml(cls.tingkat || '') + '</span></div><div class="d-flex flex-wrap gap-2 mb-2"><span class="small fw-semibold">' + absenBadge + '</span><span class="small fw-semibold">' + jurnalBadge + '</span><span class="small fw-semibold">' + nilaiBadge + '</span></div>' + (total > 0 ? '<div class="mb-2"><div class="d-flex justify-content-between mb-1"><span class="small text-muted">Nilai Terinput</span><span class="small fw-bold">' + graded + ' / ' + total + '</span></div><div class="progress workspace-progress-bar"><div class="progress-bar bg-primary" role="progressbar" style="width: ' + pct + '%" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"></div></div></div>' : '') + '<div class="d-flex gap-2"><button type="button" class="btn btn-outline btn-sm flex-grow-1" onclick="window.adindaWorkspace.openAbsen(\'' + cls.kelas_id + '\')"><i class="bi bi-clipboard2-check me-1"></i>Absensi</button><button type="button" class="btn btn-outline btn-sm flex-grow-1" onclick="window.adindaWorkspace.openNilai(\'' + cls.kelas_id + '\')"><i class="bi bi-journal-text me-1"></i>Nilai</button></div></div>';
    }).join('');

    container.innerHTML = html;
    showSection('workspace-progress-container', true);
  }

  function renderReminders(reminders) {
    const container = $('#workspace-reminders-container');
    if (!container) return;

    if (!reminders || reminders.length === 0) {
      showEmpty(container, 'bi-check2-circle', 'Tidak ada pengingat', 'Semua tugas kelas hari ini sudah tercatat.', null);
      return;
    }

    const html = reminders.map(function (rem) {
      const icon = rem.type === 'warning' ? 'bi-exclamation-triangle' : 'bi-info-circle';
      const actionHtml = rem.action ? '<button type="button" class="btn btn-outline btn-sm mt-2" onclick="window.adindaWorkspace.handleReminderAction(' + JSON.stringify(rem.action).replace(/"/g, '&quot;') + ')">' + (rem.action.type === 'open_absen' ? 'Buka Absensi' : 'Buka Analisis') + '</button>' : '';

      return '<div class="reminder-item ' + (rem.type === 'warning' ? 'reminder-warning' : 'reminder-info') + '"><div class="d-flex align-items-start gap-2"><i class="bi ' + icon + ' mt-1" aria-hidden="true"></i><div class="flex-grow-1 min-w-0"><h6 class="fw-bold mb-1 text-main">' + escapeHtml(rem.title) + '</h6><p class="small text-muted mb-0">' + escapeHtml(rem.detail) + '</p>' + actionHtml + '</div></div></div>';
    }).join('');

    container.innerHTML = html;
    showSection('workspace-reminders-container', true);
  }

  function renderRecentActivity(activity) {
    const container = $('#workspace-activity-container');
    if (!container) return;

    if (!activity || activity.length === 0) {
      showEmpty(container, 'bi-clock-history', 'Belum ada aktivitas', 'Aktivitas absensi, jurnal, dan nilai akan muncul di sini setelah Anda mengerjakan.', null);
      return;
    }

    const html = activity.map(function (act) {
      const icon = act.type === 'absen_jurnal' ? 'bi-clipboard2-check' : 'bi-journal-text';
      const color = act.type === 'absen_jurnal' ? 'text-primary' : 'text-success';
      const time = act.timestamp ? formatDateWIB(act.timestamp) : '-';

      return '<div class="activity-item d-flex align-items-start gap-3"><div class="activity-icon bg-light p-2"><i class="bi ' + icon + ' ' + color + '" aria-hidden="true"></i></div><div class="flex-grow-1 min-w-0"><div class="d-flex justify-content-between align-items-baseline mb-1"><h6 class="fw-bold text-main mb-0">' + escapeHtml(act.title) + '</h6><span class="small text-muted">' + time + '</span></div><p class="small text-muted mb-0">' + escapeHtml(act.detail || '') + '</p></div></div>';
    }).join('');

    container.innerHTML = html;
    showSection('workspace-activity-container', true);
  }

  function renderHistory(history) {
    const container = $('#workspace-history-container');
    if (!container) return;

    if (!Array.isArray(history) || history.length === 0) {
      container.innerHTML = '<div class="empty-state py-4"><i class="bi bi-clock-history opacity-25" aria-hidden="true"></i><h3>Belum ada riwayat absensi</h3><p class="guru-muted-strong">Riwayat kehadiran akan muncul di sini setelah Anda mengirim absensi pertama.</p><button type="button" class="btn btn-primary mt-3" id="ws-history-empty-cta"><i class="bi bi-clipboard2-check me-2" aria-hidden="true"></i>Isi Absen &amp; Jurnal</button></div>';
      const cta = $('#ws-history-empty-cta');
      if (cta) cta.addEventListener('click', function () { handleViewNavigation('absen'); });
      showSection('workspace-history-container', true);
      return;
    }

    const shown = history.slice(0, 5);
    const rows = shown.map(function (item) {
      const summary = item.absensi_summary || {};
      const hadir = summary.hadir || 0;
      const izin = summary.izin || 0;
      const alpha = summary.tanpa_ket || 0;
      const total = hadir + izin + alpha;
      const persen = total > 0 ? Math.round((hadir / total) * 100) : 0;
      const jam = item.jam_mulai
        ? escapeHtml(item.jam_mulai) + (item.jam_selesai ? ' - ' + escapeHtml(item.jam_selesai) : '') + ' WIB'
        : '-';
      const isLate = item.status_masuk === 'terlambat';

      return '<tr>' +
        '<td><div class="fw-semibold text-main">' + formatDateWIB(item.tanggal) + '</div><span class="small text-muted">' + jam + '</span></td>' +
        '<td><span class="fw-semibold">' + escapeHtml(item.kelas_nama || '-') + '</span><div class="small text-muted text-truncate" style="max-width: 220px;" title="' + escapeHtml(item.materi || '') + '">' + escapeHtml(item.mata_pelajaran || '-') + '</div></td>' +
        '<td class="text-center"><span class="badge bg-success">' + hadir + '</span></td>' +
        '<td class="text-center"><span class="badge bg-warning">' + izin + '</span></td>' +
        '<td class="text-center"><span class="badge bg-danger">' + alpha + '</span></td>' +
        '<td class="text-center"><span class="badge ' + (persen >= 75 ? 'bg-success-subtle text-success-emphasis' : 'bg-danger-subtle text-danger-emphasis') + '">' + persen + '%</span></td>' +
        '<td><span class="badge ' + (isLate ? 'bg-warning text-dark' : 'bg-success') + '">' + (isLate ? 'Terlambat' : 'Tepat Waktu') + '</span></td>' +
        '<td class="text-center"><button type="button" class="btn btn-outline btn-sm" title="Lihat analisis jurnal" aria-label="Lihat analisis jurnal" onclick="window.adindaWorkspace.openJIM(' + Number(item.id) + ')"><i class="bi bi-cpu" aria-hidden="true"></i></button></td>' +
        '</tr>';
    }).join('');

    container.innerHTML = '<div class="table-responsive"><table class="table-custom"><thead><tr><th>Tanggal &amp; Jam</th><th>Kelas &amp; Mapel</th><th class="text-center">H</th><th class="text-center">I</th><th class="text-center">A</th><th class="text-center">Hadir %</th><th>Status Masuk</th><th class="text-center">Analisis</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + (history.length > shown.length ? '<p class="small text-muted mb-0 mt-2">Menampilkan ' + shown.length + ' dari ' + history.length + ' riwayat terakhir.</p>' : '');
    showSection('workspace-history-container', true);
  }

  // ============================================================
  // Absensi & Jurnal View (View 2)
  // ============================================================
  async function ensureClassesLoaded() {
    if (state.classesLoaded) return state.classes;
    var cacheKey = 'adinda_kelas_v1_' + getGuruCacheSuffix();
    var cached = readSessionCache(cacheKey, 5 * 60 * 1000);
    if (Array.isArray(cached) && cached.length > 0) {
      state.classes = cached;
      state.classesLoaded = true;
      // Background refresh if prefetched
      if (window.__adindaPrefetch && window.__adindaPrefetch.kelas) {
        var bgPromise = window.__adindaPrefetch.kelas;
        window.__adindaPrefetch.kelas = null;
        bgPromise.then(function (fresh) {
          if (Array.isArray(fresh)) {
            state.classes = fresh;
            writeSessionCache(cacheKey, fresh);
          }
        }).catch(function () {});
      }
      return state.classes;
    }

    if (!state.classesRequest) {
      state.classesRequest = (async function () {
        if (window.__adindaPrefetch && window.__adindaPrefetch.kelas) {
          var p = window.__adindaPrefetch.kelas;
          window.__adindaPrefetch.kelas = null;
          var prefetched = await p;
          if (Array.isArray(prefetched)) return prefetched;
        }
        return apiFetch('/kelas');
      })();
    }

    state.classes = await state.classesRequest;
    state.classesLoaded = true;
    state.classesRequest = null;
    writeSessionCache(cacheKey, state.classes);
    return state.classes;
  }

  async function loadClassesForSelect(selectElementId, emptyLabel) {
    emptyLabel = emptyLabel || '-- Pilih Kelas --';
    const select = $(selectElementId);
    if (!select) return;
    const selectedValue = select.value;

    try {
      await ensureClassesLoaded();

      select.innerHTML = '<option value="">' + escapeHtml(emptyLabel) + '</option>';
      state.classes.forEach(function (cls) {
        const assignedBadge = cls.is_assigned ? ' (Diampu)' : '';
        const mapel = cls.mata_pelajaran || '-';
        var option = document.createElement('option');
        option.value = cls.id;
        option.textContent = cls.nama + ' \u00b7 ' + mapel + assignedBadge;
        select.appendChild(option);
      });
      if (state.classes.some(function (cls) { return String(cls.id) === selectedValue; })) {
        select.value = selectedValue;
      }
    } catch (err) {
      state.classesRequest = null;
      console.error('[loadClassesForSelect] Error:', err);
      showToast('Gagal memuat daftar kelas', 'error');
    }
  }

  async function fetchClassStudents(kelasId, forceRefresh) {
    const key = String(kelasId);
    const cached = !forceRefresh ? state.studentsCache[key] : null;
    if (cached && (Date.now() - cached.ts) < 2 * 60 * 1000) {
      return cached.data;
    }
    if (!forceRefresh && state.studentsRequests[key]) {
      return state.studentsRequests[key];
    }
    const req = apiFetch('/kelas/' + key + '/siswa').then(function (students) {
      const list = Array.isArray(students) ? students : [];
      state.studentsCache[key] = { ts: Date.now(), data: list };
      return list;
    }).finally(function () {
      delete state.studentsRequests[key];
    });
    state.studentsRequests[key] = req;
    return req;
  }

  async function onClassSelectAbsen(selectEl) {
    const kelasId = selectEl.value;
    if (!kelasId) {
      state.selectedAbsenClassId = null;
      showSection('absen-section', false);
      return;
    }

    const classChanged = String(state.selectedAbsenClassId || '') !== String(kelasId);
    state.selectedClassId = kelasId;
    state.selectedAbsenClassId = kelasId;
    const kelas = state.classes.find(function (c) { return c.id == kelasId; });

    if (!kelas) {
      showToast('Data kelas tidak ditemukan. Muat ulang halaman.', 'error');
      return;
    }

    showSection('absen-students-error', false);
    showSection('absen-section', true);
    showLoading('absen-students-loading', 'Memuat daftar siswa dan pengaturan kelas...');

    var searchInput = $('#absen-search-siswa');
    if (searchInput && classChanged) searchInput.value = '';

    var mapelInput = $('#mata-pelajaran');
    if (mapelInput && (classChanged || !mapelInput.value.trim()) && kelas.mata_pelajaran) {
      mapelInput.value = kelas.mata_pelajaran;
    }

    $('#jam-wajib-info').innerHTML = DOMPurify.sanitize('<strong>Jam Wajib Masuk:</strong> ' + (kelas.jam_mulai ? kelas.jam_mulai.slice(0, 5) + ' WIB' : 'Belum diatur') + ' \u00b7 <strong>Mata Pelajaran:</strong> ' + escapeHtml(kelas.mata_pelajaran || '-'), { ADD_ATTR: ['onclick'] });

    try {
      const students = await fetchClassStudents(kelasId);
      state.students = students;
      renderAbsenStudents(students, kelas);
      showSection('absen-students-loading', false);
    } catch (err) {
      console.error('[onClassSelectAbsen] Error:', err);
      $('#absen-students-loading').classList.add('d-none');

      var errorMsg = 'Gagal memuat daftar siswa' + (err.message ? ': ' + err.message : '');
      $('#absen-students-error').textContent = errorMsg;
      showSection('absen-students-error', true);
      showToast(errorMsg, 'error');
    }
  }

  function renderAbsenStudents(students, kelas) {
    const container = $('#siswa-list-absen');
    if (!container) return;

    if (!students || students.length === 0) {
      state.attendanceMap = {};
      $('#absen-live-summary').textContent = '0 siswa';
      showEmpty(container, 'bi-people', 'Belum ada siswa', 'Kelas ' + escapeHtml(kelas.nama || '-') + ' belum memiliki siswa terdaftar.', null);
      updateSubmitButton();
      return;
    }

    var html = students.map(function (s) {
      var statusBtns = ATTENDANCE_STATUSES.map(function (st) {
        var isActive = st.value === 'hadir';
        var statusColor = st.value === 'hadir' ? 'success' : st.value === 'izin' ? 'warning' : 'danger';
        return '<button type="button" class="btn btn-sm status-btn ' + (isActive ? 'btn-' : 'btn-outline-') + statusColor + '" data-siswa="' + s.id + '" data-status="' + st.value + '" aria-label="Tandai ' + st.label.toLowerCase() + '" title="' + st.label + '" aria-pressed="' + isActive + '" onclick="window.adindaWorkspace.setAttendanceStatus(' + s.id + ', \'' + st.value + '\', this)"><i class="bi ' + st.icon + '" aria-hidden="true"></i></button>';
      }).join('');

      return '<div class="siswa-card border rounded p-3 mb-2 d-flex align-items-center justify-content-between gap-2" style="background: #fff; border-color: var(--border-color);"><div class="flex-grow-1 min-w-0"><div class="d-flex align-items-center gap-2"><div class="risk-avatar" style="width:36px;height:36px;font-size:0.85rem;">' + escapeHtml((s.nama || 'S').charAt(0).toUpperCase()) + '</div><div class="flex-grow-1 min-w-0"><strong class="d-block text-main">' + escapeHtml(s.nama) + '</strong><span class="small text-muted">NIS: ' + escapeHtml(s.nis || '-') + '</span></div></div></div><div class="d-flex gap-1">' + statusBtns + '</div><input type="hidden" class="attendance-input" data-siswa="' + s.id + '" value="hadir"></div>';
    }).join('');

    container.innerHTML = DOMPurify.sanitize(html, { ADD_ATTR: ['onclick'] });

    state.attendanceMap = {};
    students.forEach(function (s) { state.attendanceMap[s.id] = 'hadir'; });

    updateLiveSummary();
    updateSubmitButton();
  }

  function setAttendanceStatus(siswaId, status, btnEl) {
    if (!siswaId || !status || !btnEl) {
      console.warn('[setAttendanceStatus] Missing required parameters');
      return;
    }

    state.attendanceMap[siswaId] = status;

    var card = btnEl.closest('.siswa-card');
    if (!card) {
      console.warn('[setAttendanceStatus] Could not find parent siswa-card');
      return;
    }

    var buttons = card.querySelectorAll('.status-btn');
    buttons.forEach(function (b) {
      var bStatus = b.getAttribute('data-status');
      var isActive = bStatus === status;
      var btnType = bStatus === 'hadir' ? 'success' : bStatus === 'izin' ? 'warning' : 'danger';
      b.setAttribute('aria-pressed', String(isActive));
      if (isActive) {
        b.classList.add('btn-' + btnType);
        b.classList.remove('btn-outline-' + btnType);
      } else {
        b.classList.remove('btn-' + btnType);
        b.classList.add('btn-outline-' + btnType);
      }
    });

    var input = card.querySelector('.attendance-input[data-siswa="' + siswaId + '"]');
    if (input) input.value = status;

    updateSubmitButton();
    updateLiveSummary();
  }

  function updateLiveSummary() {
    var summary = $('#absen-live-summary');
    if (!summary || !state.students) return;

    var hadir = Object.values(state.attendanceMap).filter(function (v) { return v === 'hadir'; }).length;
    var izin = Object.values(state.attendanceMap).filter(function (v) { return v === 'izin'; }).length;
    var alpha = Object.values(state.attendanceMap).filter(function (v) { return v === 'tanpa_ket'; }).length;

    summary.textContent = state.students.length + ' siswa \u00b7 H: ' + hadir + ', I: ' + izin + ', A: ' + alpha;
  }

  function updateSubmitButton() {
    var btn = $('#submit-absen-btn');
    if (!btn) return;

    var hasStudents = state.students && state.students.length > 0;
    var allFilled = hasStudents && Object.values(state.attendanceMap).every(function (v) { return v; });
    btn.disabled = !(hasStudents && allFilled);
  }

  $('#btn-mark-all-hadir')?.addEventListener('click', function () {
    if (!state.students) return;
    state.students.forEach(function (s) { state.attendanceMap[s.id] = 'hadir'; });

    $$('.status-btn').forEach(function (btn) {
      var bStatus = btn.getAttribute('data-status');
      var isActive = bStatus === 'hadir';
      var bType = bStatus === 'hadir' ? 'success' : bStatus === 'izin' ? 'warning' : 'danger';
      btn.setAttribute('aria-pressed', String(isActive));
      if (isActive) {
        btn.classList.add('btn-success');
        btn.classList.remove('btn-outline-success');
      } else {
        btn.classList.remove('btn-' + bType);
        btn.classList.add('btn-outline-' + bType);
      }
    });

    $$('.attendance-input').forEach(function (input) { input.value = 'hadir'; });

    updateSubmitButton();
    updateLiveSummary();
  });

  async function submitAbsen() {
    if (state.isSubmitting) return;
    var targetKelasId = $('#kelas-select-absen')?.value || state.selectedAbsenClassId;
    if (!targetKelasId || !state.students || state.students.length === 0) return;

    var kelas = state.classes.find(function (c) { return c.id == targetKelasId; });
    if (!kelas) {
      showToast('Data kelas tidak ditemukan', 'error');
      return;
    }

    var mataPelajaran = $('#mata-pelajaran').value.trim();
    var jamSelesai = $('#jam-selesai').value;
    var materi = $('#materi').value.trim();
    var catatan = $('#catatan-kelas').value.trim();
    var previewImg = $('#photo-preview');
    var fotoKegiatan = (previewImg && !previewImg.classList.contains('d-none') && previewImg.getAttribute('src')) ? previewImg.getAttribute('src') : null;

    if (!mataPelajaran) {
      showToast('Mata pelajaran wajib diisi', 'error');
      $('#mata-pelajaran').focus();
      return;
    }
    if (!jamSelesai) {
      showToast('Jam selesai wajib diisi', 'error');
      $('#jam-selesai').focus();
      return;
    }
    if (!materi) {
      showToast('Materi pembelajaran wajib diisi', 'error');
      $('#materi').focus();
      return;
    }

    var siswaList = state.students.map(function (s) {
      return { siswa_id: s.id, status: state.attendanceMap[s.id] || 'hadir', keterangan: null };
    });

    var jurnalData = {
      jam_selesai: jamSelesai,
      mata_pelajaran: mataPelajaran,
      materi: materi,
      catatan: catatan || null,
      foto_kegiatan: fotoKegiatan,
    };

    state.isSubmitting = true;
    var btn = $('#submit-absen-btn');
    var originalHtml = btn.innerHTML;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Mengirim...';
    btn.disabled = true;

    try {
      await apiFetch('/absen', {
        method: 'POST',
        body: JSON.stringify({
          kelas_id: targetKelasId,
          siswa_list: siswaList,
          jurnal_data: jurnalData,
        }),
      });

      showToast('Absensi & jurnal berhasil dikirim', 'success');

      $('#mata-pelajaran').value = kelas.mata_pelajaran || '';
      $('#jam-selesai').value = '';
      $('#materi').value = '';
      $('#catatan-kelas').value = '';
      var feedbackEl = $('#richness-feedback');
      if (feedbackEl) {
        feedbackEl.classList.add('d-none');
        feedbackEl.innerHTML = '';
      }

      if (previewImg) {
        previewImg.removeAttribute('src');
        previewImg.classList.add('d-none');
      }
      if (cameraStream && typeof cameraStream.getTracks === 'function') {
        cameraStream.getTracks().forEach(function (track) { track.stop(); });
        cameraStream = null;
      }
      var videoEl = $('#camera-feed');
      if (videoEl) {
        videoEl.srcObject = null;
        videoEl.classList.add('d-none');
      }
      $('#camera-placeholder')?.classList.remove('d-none');
      $('#btn-start-camera')?.classList.remove('d-none');
      $('#btn-take-photo')?.classList.add('d-none');
      $('#btn-retake')?.classList.add('d-none');

      state.students.forEach(function (s) { state.attendanceMap[s.id] = 'hadir'; });
      renderAbsenStudents(state.students, kelas);

      var refreshTasks = [loadWorkspace(true)];
      if (state.attendanceHistoryLoaded) {
        state.attendanceHistoryLoaded = false;
        refreshTasks.push(loadRiwayatAbsen());
      }
      await Promise.all(refreshTasks);

    } catch (err) {
      console.error('[submitAbsen] Error:', err);
      showToast('Gagal mengirim absensi: ' + escapeHtml(err.message), 'error');
    } finally {
      state.isSubmitting = false;
      btn.innerHTML = originalHtml;
      updateSubmitButton();
    }
  }

  $('#submit-absen-btn')?.addEventListener('click', submitAbsen);

  // ============================================================
  // Input Nilai View (View 3)
  // ============================================================
  async function loadClassesForNilai() {
    await loadClassesForSelect('#kelas-select-nilai', '-- Pilih Kelas --');
  }

  async function onClassSelectNilai(selectEl) {
    var kelasId = selectEl.value;
    if (!kelasId) {
      state.selectedNilaiClassId = null;
      showSection('nilai-section', false);
      return;
    }

    var classChanged = String(state.selectedNilaiClassId || '') !== String(kelasId);
    state.selectedClassId = kelasId;
    state.selectedNilaiClassId = kelasId;
    state.unsavedChanges = false;
    state.nilaiData = [];

    var kelas = state.classes.find(function (c) { return c.id == kelasId; });
    if (!kelas) return;

    showSection('nilai-section', true);
    showSection('nilai-table-wrap', false);
    showLoading('nilai-students-state', 'Memuat daftar siswa dan riwayat nilai...');

    var mapelNilaiInput = $('#nilai-mapel');
    if (mapelNilaiInput && (classChanged || !mapelNilaiInput.value.trim()) && kelas.mata_pelajaran) {
      mapelNilaiInput.value = kelas.mata_pelajaran;
    }

    try {
      var results = await Promise.all([
        fetchClassStudents(kelasId),
        loadNilaiForClass(kelas.id),
      ]);
      var students = results[0];
      var existingNilai = results[1];
      state.students = students;
      renderNilaiTable(students, kelas, existingNilai);
    } catch (err) {
      console.error('[onClassSelectNilai] Error:', err);
      showEmpty('nilai-students-state', 'bi-exclamation-circle', 'Gagal memuat daftar siswa', err.message || 'Silakan coba lagi.');
      showToast('Gagal memuat daftar siswa', 'error');
    }
  }

  function formatNilaiScore(value) {
    return Number(value).toFixed(1).replace('.', ',');
  }

  function updateNilaiSummary() {
    var inputs = $$('#siswa-list-nilai .nilai-input');
    var total = inputs.length;
    var filled = 0;
    var sum = 0;

    inputs.forEach(function (input) {
      var raw = String(input.value || '').trim();
      if (!raw) return;
      var num = parseFloat(raw);
      if (isNaN(num) || num < 0 || num > 100) return;
      filled += 1;
      sum += num;
    });

    var changed = (state.nilaiData || []).filter(function (nd) {
      var raw = String(nd.nilai === null || nd.nilai === undefined ? '' : nd.nilai).trim();
      if (!raw) return false;
      var num = parseFloat(raw);
      return !isNaN(num) && num >= 0 && num <= 100;
    }).length;

    var filledEl = $('#nilai-stat-filled');
    var totalEl = $('#nilai-stat-total');
    var avgEl = $('#nilai-stat-average');
    var hintEl = $('#nilai-sheet-hint');
    var submitBtn = $('#btn-submit-nilai');

    if (filledEl) filledEl.textContent = String(filled);
    if (totalEl) totalEl.textContent = String(total);
    if (avgEl) avgEl.textContent = filled ? formatNilaiScore(sum / filled) : '-';

    if (hintEl) {
      if (total === 0) {
        hintEl.textContent = 'Pilih kelas untuk mulai mengisi nilai.';
      } else if (filled === 0) {
        hintEl.textContent = 'Belum ada nilai diisi. Masukkan nilai 0 sampai 100 pada kolom siswa.';
      } else if (changed === 0) {
        hintEl.textContent = 'Nilai tersimpan ditampilkan. Ubah atau isi nilai untuk menyimpan pembaruan.';
      } else {
        hintEl.textContent = filled + ' dari ' + total + ' siswa terisi. Nilai kosong tidak disimpan.';
      }
    }

    if (submitBtn) {
      submitBtn.disabled = changed === 0;
    }
  }

  function renderNilaiTable(students, kelas, existingNilai) {
    var container = $('#siswa-list-nilai');
    if (!container) return;

    var summaryEl = $('#nilai-fill-summary');
    if (summaryEl) {
      var mapelLabel = ($('#nilai-mapel')?.value || kelas.mata_pelajaran || '').trim();
      summaryEl.textContent = 'Kelas ' + (kelas.nama || '-') + (mapelLabel ? ' · ' + mapelLabel : '') + '.';
    }

    if (!students || students.length === 0) {
      showSection('nilai-table-wrap', false);
      showEmpty('nilai-students-state', 'bi-people', 'Belum ada siswa', 'Kelas ' + escapeHtml(kelas.nama || '-') + ' belum memiliki siswa terdaftar.', null);
      updateNilaiSummary();
      return;
    }

    var nilaiMap = {};
    (existingNilai || []).forEach(function (n) {
      // existingNilai urut terbaru -> terlama; simpan nilai terbaru per siswa
      if (nilaiMap[n.siswa_id] === undefined) {
        nilaiMap[n.siswa_id] = n.nilai;
      }
    });

    var html = students.map(function (s) {
      var existingValue = nilaiMap[s.id] !== undefined ? nilaiMap[s.id] : '';
      var initial = escapeHtml((s.nama || 'S').charAt(0).toUpperCase());
      return '<tr class="nilai-row">' +
        '<td class="nilai-student-cell">' +
          '<div class="nilai-student">' +
            '<span class="nilai-avatar" aria-hidden="true">' + initial + '</span>' +
            '<span class="nilai-student-text">' +
              '<strong>' + escapeHtml(s.nama) + '</strong>' +
              '<span>NIS ' + escapeHtml(s.nis || '-') + '</span>' +
            '</span>' +
          '</div>' +
        '</td>' +
        '<td class="nilai-score-cell">' +
          '<div class="nilai-score-field">' +
            '<input type="number" class="form-control form-control-sm nilai-input text-center" min="0" max="100" step="1" inputmode="numeric" value="' + escapeHtml(existingValue) + '" data-siswa="' + s.id + '" placeholder="0" autocomplete="off" aria-label="Nilai untuk ' + escapeHtml(s.nama) + '">' +
            '<span class="nilai-score-suffix" aria-hidden="true">/100</span>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }).join('');

    container.innerHTML = sanitizeTableRows(html);
    showSection('nilai-students-state', false);
    showSection('nilai-table-wrap', true);
    updateNilaiSummary();
  }

  async function loadNilaiForClass(kelasId) {
    try {
      if (!state.gradeHistoryLoaded) {
        var allNilai = await apiFetch('/riwayat-nilai');
        state.gradeHistoryData = Array.isArray(allNilai) ? allNilai : [];
        state.gradeHistoryLoaded = true;
      }
      return state.gradeHistoryData.filter(function (n) { return n.kelas_id == kelasId; });
    } catch (err) {
      console.error('[loadNilaiForClass] Error:', err);
      return [];
    }
  }

  function onNilaiChange(siswaId, value) {
    state.unsavedChanges = true;

    var existingIdx = state.nilaiData.findIndex(function (nd) { return nd.siswa_id == siswaId; });
    if (existingIdx >= 0) {
      state.nilaiData[existingIdx].nilai = value;
    } else {
      state.nilaiData.push({ siswa_id: siswaId, nilai: value });
    }

    var input = $('.nilai-input[data-siswa="' + siswaId + '"]');
    if (input) {
      var numVal = parseFloat(value);
      if (!isNaN(numVal) && (numVal < 0 || numVal > 100)) {
        input.classList.add('is-invalid');
        showToast('Nilai harus antara 0 dan 100', 'error');
      } else {
        input.classList.remove('is-invalid');
      }
    }

    updateNilaiSummary();
  }

  async function submitNilai() {
    if (state.isSubmitting) return;
    var targetKelasId = $('#kelas-select-nilai')?.value || state.selectedNilaiClassId;
    if (!targetKelasId) return;

    var mataPelajaran = $('#nilai-mapel').value.trim();
    var keterangan = $('#nilai-keterangan').value.trim();

    if (!mataPelajaran) {
      showToast('Mata pelajaran wajib diisi', 'error');
      $('#nilai-mapel').focus();
      return;
    }
    if (!keterangan) {
      showToast('Keterangan penilaian wajib diisi', 'error');
      $('#nilai-keterangan').focus();
      return;
    }

    var validEntries = state.nilaiData.filter(function (nd) {
      var num = parseFloat(nd.nilai);
      return !isNaN(num) && num >= 0 && num <= 100;
    });

    if (validEntries.length === 0) {
      showToast('Masih ada nilai yang tidak valid atau kosong', 'error');
      return;
    }

    state.isSubmitting = true;
    var btn = $('#btn-submit-nilai');
    var originalHtml = btn.innerHTML;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Menyimpan...';
    btn.disabled = true;

    try {
      await apiFetch('/nilai', {
        method: 'POST',
        body: JSON.stringify({
          kelas_id: targetKelasId,
          mata_pelajaran: mataPelajaran,
          keterangan: keterangan || 'Penilaian ' + mataPelajaran,
          nilai_list: validEntries.map(function (nd) {
            return { siswa_id: nd.siswa_id, nilai: parseFloat(nd.nilai), keterangan: keterangan || 'Penilaian ' + mataPelajaran };
          }),
        }),
      });

      showToast('Nilai berhasil disimpan', 'success');
      state.unsavedChanges = false;
      state.nilaiData = [];
      state.gradeHistoryLoaded = false;
      await Promise.all([loadRiwayatNilai(), loadWorkspace(true)]);

      var select = $('#kelas-select-nilai');
      if (select.value) {
        onClassSelectNilai(select);
      }

    } catch (err) {
      console.error('[submitNilai] Error:', err);
      showToast('Gagal menyimpan nilai: ' + escapeHtml(err.message), 'error');
    } finally {
      state.isSubmitting = false;
      btn.innerHTML = originalHtml;
      btn.disabled = false;
    }
  }

  $('#btn-submit-nilai')?.addEventListener('click', submitNilai);

  var nilaiListEl = $('#siswa-list-nilai');
  if (nilaiListEl) {
    nilaiListEl.addEventListener('input', function (event) {
      var input = event.target.closest('.nilai-input');
      if (!input) return;
      onNilaiChange(input.getAttribute('data-siswa'), input.value);
    });
  }

  window.addEventListener('beforeunload', function (e) {
    if (state.unsavedChanges) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // ============================================================
  // Siswa Berisiko AI View (View 4) & WhatsApp Gateway
  // ============================================================
  async function loadClassesForPola() {
    await loadClassesForSelect('#kelas-select-pola-guru', '-- Pilih kelas mengajar --');
  }

  function formatWaGatewayLabel(wa) {
    if (!wa) return 'Pesan masuk antrean WhatsApp resmi sekolah.';
    if (wa.ready) return 'WhatsApp Gateway aktif dan siap mengirim.';
    if (wa.status === 'QR_READY') return 'WhatsApp menunggu scan QR oleh Admin (pesan akan masuk antrean).';
    if (wa.status === 'INITIALIZING' || wa.status === 'AUTHENTICATED') return 'WhatsApp Gateway sedang menghubungkan (' + wa.status + ').';
    return 'WhatsApp Gateway belum terhubung (' + (wa.status || 'OFFLINE') + '). Hubungi Admin jika pesan tertunda.';
  }

  async function analisisPola(forceRefresh) {
    var select = $('#kelas-select-pola-guru');
    var weeksSelect = $('#filter-weeks-guru');
    var filterSelect = $('#filter-risiko-guru');

    if (!select || !select.value) {
      showToast('Pilih kelas terlebih dahulu', 'error');
      return;
    }

    var kelasId = select.value;
    var weeks = parseInt(weeksSelect ? weeksSelect.value : '4', 10) || 4;
    var filterRisiko = filterSelect ? filterSelect.value : 'BERISIKO';

    var btn = $('#btn-analisis-guru');
    var originalHtml = btn.innerHTML;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Menganalisis...';
    btn.disabled = true;

    showLoading('guru-pola-content', 'Memindai pola kehadiran siswa...');
    $('#stats-grid-pola-guru')?.classList.add('d-none');

    try {
      var qs = '?weeks=' + weeks + (forceRefresh ? '&force=true' : '');
      var result = await apiFetch('/kelas/' + kelasId + '/analisis' + qs, { method: 'GET' });
      var payload = (result && result.data) ? result.data : result;
      state.polaData = payload;
      renderPolaResults(payload, filterRisiko);
    } catch (err) {
      console.error('[analisisPola] Error:', err);
      state.polaData = null;
      showEmpty('guru-pola-content', 'bi-shield-exclamation', 'Gagal menganalisis kelas', err.message || 'Terjadi kesalahan saat menganalisis pola siswa.', {
        icon: 'bi-arrow-clockwise', label: 'Coba Lagi', attrs: 'onclick="window.adindaWorkspace.analisisPola(true)"'
      });
      showToast('Gagal menjalankan analisis: ' + escapeHtml(err.message), 'error');
    } finally {
      btn.innerHTML = originalHtml;
      btn.disabled = false;
    }
  }

  $('#btn-analisis-guru')?.addEventListener('click', function () {
    analisisPola(false);
  });

  $('#filter-risiko-guru')?.addEventListener('change', function () {
    if (state.polaData) {
      renderPolaResults(state.polaData, this.value);
    }
  });

  function renderPolaResults(data, filterRisiko) {
    var container = $('#guru-pola-content');
    var statsGrid = $('#stats-grid-pola-guru');
    if (!container || !statsGrid) return;

    if (!data || !data.siswa || data.siswa.length === 0) {
      showEmpty(container, 'bi-shield-check', 'Belum ada data siswa', 'Tidak ditemukan siswa aktif pada kelas dan rentang waktu yang dipilih.', null);
      statsGrid.classList.add('d-none');
      return;
    }

    var filtered = data.siswa;
    if (filterRisiko === 'TINGGI') filtered = filtered.filter(function (s) { return s.tingkat_risiko === 'TINGGI'; });
    else if (filterRisiko === 'SEDANG') filtered = filtered.filter(function (s) { return s.tingkat_risiko === 'SEDANG'; });
    else if (filterRisiko === 'RENDAH') filtered = filtered.filter(function (s) { return s.tingkat_risiko === 'RENDAH'; });
    else if (filterRisiko === 'AMAN') filtered = filtered.filter(function (s) { return s.tingkat_risiko === 'AMAN'; });
    else if (filterRisiko === 'BERISIKO') filtered = filtered.filter(function (s) { return s.tingkat_risiko === 'TINGGI' || s.tingkat_risiko === 'SEDANG'; });

    var ringkasan = data.ringkasan || {};
    var total = ringkasan.total_siswa !== undefined ? ringkasan.total_siswa : data.siswa.length;
    var tinggi = ringkasan.total_berisiko_tinggi !== undefined ? ringkasan.total_berisiko_tinggi : data.siswa.filter(function (s) { return s.tingkat_risiko === 'TINGGI'; }).length;
    var sedang = ringkasan.total_berisiko_sedang !== undefined ? ringkasan.total_berisiko_sedang : data.siswa.filter(function (s) { return s.tingkat_risiko === 'SEDANG'; }).length;
    var aman = ringkasan.total_aman !== undefined ? ringkasan.total_aman : data.siswa.filter(function (s) { return s.tingkat_risiko === 'AMAN' || s.tingkat_risiko === 'RENDAH'; }).length;

    $('#stat-guru-pola-total').textContent = total;
    $('#stat-guru-pola-tinggi').textContent = tinggi;
    $('#stat-guru-pola-sedang').textContent = sedang;
    $('#stat-guru-pola-aman').textContent = aman;
    statsGrid.classList.remove('d-none');

    var riskyWithPhone = data.siswa.filter(function (s) {
      return (s.tingkat_risiko === 'TINGGI' || s.tingkat_risiko === 'SEDANG') && s.no_hp_ortu;
    });

    var headerBar = '<div class="risk-results-head mb-3"><div><strong>' + escapeHtml(data.kelas ? data.kelas.nama : '-') + '</strong> \u00b7 <span class="text-muted small">Periode ' + (data.periode_minggu || 4) + ' minggu terakhir \u00b7 Menampilkan ' + filtered.length + ' dari ' + total + ' siswa</span></div><div class="d-flex flex-wrap gap-2">' + (riskyWithPhone.length > 0 ? '<button type="button" class="btn btn-success btn-sm" id="btn-kirim-wa-massal-pola" onclick="window.adindaWorkspace.kirimWaMassalBerisiko()"><i class="bi bi-whatsapp me-1" aria-hidden="true"></i>Kirim WA Berisiko (' + riskyWithPhone.length + ')</button>' : '') + '<button type="button" class="btn btn-outline btn-sm" onclick="window.adindaWorkspace.analisisPola(true)"><i class="bi bi-arrow-clockwise me-1" aria-hidden="true"></i>Perbarui Analisis</button></div></div>';

    if (filtered.length === 0) {
      container.innerHTML = DOMPurify.sanitize(headerBar + '<div class="risk-state"><div class="risk-state-icon"><i class="bi bi-check-circle text-success" aria-hidden="true"></i></div><h3>Tidak ada siswa pada kategori ini</h3><p>Ubah filter kategori di atas (misalnya ke "Semua siswa") untuk melihat seluruh siswa di kelas ini.</p></div>', { ADD_ATTR: ['onclick'] });
      showSection(container, true);
      return;
    }

    var html = filtered.map(function (s) {
      var riskClass = s.tingkat_risiko === 'TINGGI' ? 'tinggi' : s.tingkat_risiko === 'SEDANG' ? 'sedang' : s.tingkat_risiko === 'RENDAH' ? 'rendah' : 'aman';
      var riskLabel = s.tingkat_risiko === 'TINGGI' ? 'Risiko Tinggi' : s.tingkat_risiko === 'SEDANG' ? 'Risiko Sedang' : s.tingkat_risiko === 'RENDAH' ? 'Risiko Rendah' : 'Aman';
      var riskColor = s.tingkat_risiko === 'TINGGI' ? '#ef4444' : s.tingkat_risiko === 'SEDANG' ? '#f59e0b' : s.tingkat_risiko === 'RENDAH' ? '#0ea5e9' : '#10b981';

      var polaBadges = (s.pola_terdeteksi || []).map(function (p) {
        return '<span class="risk-tag muted">' + escapeHtml(p) + '</span>';
      }).join('');

      return '<div class="risk-card ' + riskClass + '" style="border-left-color: ' + riskColor + ';"><div class="risk-card-top"><div class="risk-who"><div class="risk-avatar" style="background: rgba(16, 185, 129, 0.1); color: ' + riskColor + ';">' + escapeHtml((s.nama || 'S').charAt(0).toUpperCase()) + '</div><div class="risk-identity"><h6>' + escapeHtml(s.nama) + '</h6><span>NIS: ' + escapeHtml(s.nis || '-') + ' \u00b7 ' + escapeHtml(data.kelas ? data.kelas.nama : '-') + '</span></div></div><div class="risk-pill ' + riskClass + '"><b>' + escapeHtml(riskLabel) + '</b><br><small>Skor: ' + (s.skor_risiko || 0) + '</small></div></div><div class="risk-metrics"><div class="risk-metric"><strong class="' + (s.persentase_hadir < 75 ? 'is-bad' : 'is-good') + '">' + (s.persentase_hadir || 0) + '%</strong><span>Kehadiran</span></div><div class="risk-metric"><strong class="' + (s.total_alpa > 0 ? 'is-bad' : 'is-good') + '">' + (s.total_alpa || 0) + '</strong><span>Alpa</span></div><div class="risk-metric"><strong class="' + (s.streak_alpa > 0 ? 'is-bad' : 'is-good') + '">' + (s.streak_alpa || 0) + '</strong><span>Streak Alpa</span></div></div>' + (polaBadges ? '<div class="risk-tags mt-2">' + polaBadges + '</div>' : '') + '<div class="risk-card-foot mt-2"><p class="risk-summary">' + escapeHtml(s.ringkasan_naratif || '-') + '</p><button type="button" class="btn btn-outline btn-sm risk-detail-btn" onclick="window.adindaWorkspace.viewPolaDetail(' + s.siswa_id + ')">Lihat Detail &amp; WA</button></div></div>';
    }).join('');

    container.innerHTML = DOMPurify.sanitize(headerBar + '<div class="risk-list">' + html + '</div>', { ADD_ATTR: ['onclick'] });
    showSection(container, true);
  }

  function viewPolaDetail(siswaId) {
    if (!state.polaData || !Array.isArray(state.polaData.siswa)) {
      showToast('Data analisis belum tersedia', 'error');
      return;
    }

    var siswa = state.polaData.siswa.find(function (s) { return Number(s.siswa_id) === Number(siswaId); });
    if (!siswa) {
      showToast('Data detail siswa tidak ditemukan', 'error');
      return;
    }

    state.selectedPolaSiswa = siswa;

    $('#modal-guru-pola-kelas').textContent = (state.polaData.kelas && state.polaData.kelas.nama) || '-';
    $('#modal-guru-pola-nama').textContent = siswa.nama || '-';
    $('#modal-guru-pola-nis').textContent = siswa.nis || '-';
    $('#modal-guru-pola-persen').textContent = (siswa.persentase_hadir !== undefined ? siswa.persentase_hadir : 0) + '%';
    $('#modal-guru-pola-alpa').textContent = (siswa.total_alpa || 0) + ' Sesi';
    $('#modal-guru-pola-streak').textContent = (siswa.streak_alpa || 0) + ' Sesi';

    var badgeEl = $('#modal-guru-pola-badge-risiko');
    if (badgeEl) {
      var skorText = siswa.skor_risiko !== undefined ? ' (Skor: ' + siswa.skor_risiko + ')' : '';
      if (siswa.tingkat_risiko === 'TINGGI') {
        badgeEl.className = 'badge bg-danger';
        badgeEl.textContent = 'RISIKO TINGGI' + skorText;
      } else if (siswa.tingkat_risiko === 'SEDANG') {
        badgeEl.className = 'badge bg-warning text-dark';
        badgeEl.textContent = 'RISIKO SEDANG' + skorText;
      } else if (siswa.tingkat_risiko === 'RENDAH') {
        badgeEl.className = 'badge bg-info text-dark';
        badgeEl.textContent = 'RISIKO RENDAH' + skorText;
      } else {
        badgeEl.className = 'badge bg-success';
        badgeEl.textContent = 'KONDISI AMAN' + skorText;
      }
    }

    var badgesContainer = $('#modal-guru-pola-list-badges');
    if (badgesContainer) {
      var polaList = siswa.pola_terdeteksi || [];
      badgesContainer.innerHTML = DOMPurify.sanitize(polaList.length > 0
        ? polaList.map(function (p) {
            return '<span class="badge bg-dark-subtle text-dark border px-3 py-2"><i class="bi bi-tag-fill me-1 text-primary" aria-hidden="true"></i>' + escapeHtml(p) + '</span>';
          }).join('')
        : '<span class="text-muted small">Tidak ada pola anomali kritis terdeteksi.</span>', { ADD_ATTR: ['onclick'] });
    }

    $('#modal-guru-pola-naratif').textContent = siswa.ringkasan_naratif || 'Analisis naratif belum tersedia.';

    var bkList = $('#modal-guru-pola-bk');
    if (bkList) {
      var bkItems = siswa.rekomendasi_bk || [];
      bkList.innerHTML = DOMPurify.sanitize(bkItems.length > 0
        ? bkItems.map(function (r) { return '<li class="mb-1">' + escapeHtml(r) + '</li>'; }).join('')
        : '<li>Tidak ada rekomendasi khusus.</li>', { ADD_ATTR: ['onclick'] });
    }

    var waliList = $('#modal-guru-pola-wali');
    if (waliList) {
      var waliItems = siswa.rekomendasi_wali_kelas || [];
      waliList.innerHTML = DOMPurify.sanitize(waliItems.length > 0
        ? waliItems.map(function (r) { return '<li class="mb-1">' + escapeHtml(r) + '</li>'; }).join('')
        : '<li>Tidak ada rekomendasi khusus.</li>', { ADD_ATTR: ['onclick'] });
    }

    $('#modal-guru-pola-hp').value = siswa.no_hp_ortu || '';
    $('#modal-guru-pola-draft-wa').value = siswa.draft_pesan_ortu || '';

    var waStatusEl = $('#modal-guru-pola-wa-status');
    if (waStatusEl) {
      waStatusEl.innerHTML = DOMPurify.sanitize('<i class="bi bi-info-circle me-1" aria-hidden="true"></i>Memeriksa status WhatsApp Gateway...', { ADD_ATTR: ['onclick'] });
      apiFetch('/whatsapp/status').then(function (wa) {
        waStatusEl.innerHTML = DOMPurify.sanitize('<i class="bi ' + (wa.ready ? 'bi-check-circle-fill text-success' : 'bi-exclamation-circle text-warning') + ' me-1" aria-hidden="true"></i>' + escapeHtml(formatWaGatewayLabel(wa)), { ADD_ATTR: ['onclick'] });
      }).catch(function () {
        waStatusEl.innerHTML = DOMPurify.sanitize('<i class="bi bi-info-circle me-1" aria-hidden="true"></i>Pesan masuk antrean WhatsApp resmi sekolah.', { ADD_ATTR: ['onclick'] });
      });
    }

    var modalEl = $('#modalDetailPolaGuru');
    showModalEl(modalEl);
  }

  async function kirimWaPolaGuru() {
    if (!state.selectedPolaSiswa) return;
    var hpInput = $('#modal-guru-pola-hp');
    var msgInput = $('#modal-guru-pola-draft-wa');
    var btn = $('#btn-kirim-wa-guru-pola');

    var hp = hpInput ? hpInput.value.trim() : '';
    var pesan = msgInput ? msgInput.value.trim() : '';

    if (!hp) {
      showToast('Masukkan nomor WhatsApp orang tua terlebih dahulu', 'error');
      hpInput?.focus();
      return;
    }
    if (!pesan) {
      showToast('Pesan WhatsApp tidak boleh kosong', 'error');
      msgInput?.focus();
      return;
    }

    var originalHtml = btn.innerHTML;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Mengirim...';
    btn.disabled = true;

    try {
      var res = await apiFetch('/pola-absen/kirim-wa', {
        method: 'POST',
        body: JSON.stringify({
          siswa_id: state.selectedPolaSiswa.siswa_id,
          no_hp_ortu: hp,
          pesan: pesan,
        }),
      });

      showToast(res.message || 'Pesan berhasil dimasukkan ke antrean WhatsApp', 'success');
      var modalEl = $('#modalDetailPolaGuru');
      hideModalEl(modalEl);
    } catch (err) {
      console.error('[kirimWaPolaGuru] Error:', err);
      showToast('Gagal mengirim WhatsApp: ' + escapeHtml(err.message), 'error');
    } finally {
      btn.innerHTML = originalHtml;
      btn.disabled = false;
    }
  }

  async function kirimWaMassalBerisiko() {
    if (!state.polaData || !state.polaData.kelas || !Array.isArray(state.polaData.siswa)) return;

    var targets = state.polaData.siswa.filter(function (s) {
      return (s.tingkat_risiko === 'TINGGI' || s.tingkat_risiko === 'SEDANG') && s.no_hp_ortu && s.draft_pesan_ortu;
    });

    if (targets.length === 0) {
      showToast('Tidak ada siswa berisiko dengan nomor WhatsApp orang tua terdaftar', 'info');
      return;
    }

    var btn = $('#btn-kirim-wa-massal-pola');
    var originalHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Mengantrekan...';
    }

    try {
      var res = await apiFetch('/kelas/' + state.polaData.kelas.id + '/kirim-wa-massal', {
        method: 'POST',
        body: JSON.stringify({
          items: targets.map(function (s) {
            return {
              siswa_id: s.siswa_id,
              no_hp_ortu: s.no_hp_ortu,
              pesan: s.draft_pesan_ortu,
            };
          }),
        }),
      });

      showToast(res.message || (res.queued_count + ' pesan masuk antrean WhatsApp'), 'success');
    } catch (err) {
      console.error('[kirimWaMassalBerisiko] Error:', err);
      showToast('Gagal mengirim WA massal: ' + escapeHtml(err.message), 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalHtml;
      }
    }
  }

  $('#btn-kirim-wa-guru-pola')?.addEventListener('click', kirimWaPolaGuru);

  // ============================================================
  // Navigation & Jump Actions
  // ============================================================
  async function openAbsen(kelasId) {
    setView('absen');
    await loadClassesForSelect('#kelas-select-absen');
    loadRiwayatAbsen();
    var select = $('#kelas-select-absen');
    if (select) {
      select.value = String(kelasId);
      await onClassSelectAbsen(select);
    }
  }

  async function openNilai(kelasId) {
    setView('nilai');
    await Promise.all([loadClassesForNilai(), loadRiwayatNilai()]);
    initExportControls();
    var select = $('#kelas-select-nilai');
    if (select) {
      select.value = String(kelasId);
      await onClassSelectNilai(select);
    }
  }

  function handleReminderAction(action) {
    if (action.type === 'open_absen') {
      openAbsen(action.kelas_id);
    } else if (action.type === 'open_jim') {
      openJIM(action.jurnal_id);
    }
  }

  function handleViewNavigation(view) {
    setView(view);
    if (view === 'absen') {
      loadClassesForSelect('#kelas-select-absen');
      loadRiwayatAbsen();
    } else if (view === 'nilai') {
      Promise.all([loadClassesForNilai(), loadRiwayatNilai()]).then(initExportControls);
    } else if (view === 'pola') {
      loadClassesForPola();
    }
  }

  $$('[data-jump-view]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var view = btn.getAttribute('data-jump-view');
      handleViewNavigation(view);
    });
  });

  $$('.nav-link[data-view]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      handleViewNavigation(btn.getAttribute('data-view'));
    });
  });

  $$('.guru-mobile-nav-btn[data-view]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      handleViewNavigation(btn.getAttribute('data-view'));
    });
  });

  $('#btn-refresh-workspace')?.addEventListener('click', function () {
    loadWorkspace(true);
  });

  $('#btn-refresh-ws-history')?.addEventListener('click', function () {
    loadWorkspace(true);
  });

  // ============================================================
  // Camera (existing functionality preserved)
  // ============================================================
  var cameraStream = null;

  $('#btn-start-camera')?.addEventListener('click', async function () {
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      var video = $('#camera-feed');
      video.srcObject = stream;
      video.classList.remove('d-none');
      video.play();
      cameraStream = stream;

      $('#camera-placeholder').classList.add('d-none');
      $('#btn-start-camera').classList.add('d-none');
      $('#btn-take-photo').classList.remove('d-none');
      $('#btn-retake').classList.remove('d-none');
    } catch (err) {
      console.error('[camera] Error:', err);
      showToast('Tidak dapat mengakses kamera', 'error');
    }
  });

  $('#btn-take-photo')?.addEventListener('click', function () {
    var video = $('#camera-feed');
    var canvas = $('#camera-canvas');
    var preview = $('#photo-preview');

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);

    preview.src = canvas.toDataURL('image/jpeg');
    preview.classList.remove('d-none');
    $('#camera-feed').classList.add('d-none');
    $('#btn-take-photo').classList.add('d-none');
    $('#btn-retake').classList.remove('d-none');
  });

  $('#btn-retake')?.addEventListener('click', function () {
    $('#camera-feed').classList.remove('d-none');
    $('#photo-preview').classList.add('d-none');
    $('#btn-take-photo').classList.remove('d-none');
    $('#btn-retake').classList.add('d-none');
  });

  // ============================================================
  // Jurnal Richness Preview
  // ============================================================
  $('#btn-preview-richness')?.addEventListener('click', async function () {
    var materi = $('#materi').value.trim();
    var mapel = $('#mata-pelajaran').value.trim();
    var catatan = $('#catatan-kelas').value.trim();

    if (!materi && !mapel && !catatan) {
      showToast('Isi minimal satu field untuk mengevaluasi', 'info');
      return;
    }

    var previewBtn = $('#btn-preview-richness');
    var originalHtml = previewBtn ? previewBtn.innerHTML : '';
    if (previewBtn) {
      previewBtn.disabled = true;
      previewBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Mengevaluasi...';
    }

    try {
      var result = await apiFetch('/jurnal/preview-analisis', {
        method: 'POST',
        body: JSON.stringify({ materi: materi, mata_pelajaran: mapel, catatan: catatan }),
      });

      var feedback = $('#richness-feedback');
      var levelText = result.richness && result.richness.level ? String(result.richness.level).toUpperCase() : '-';
      var skorText = result.richness && result.richness.skor !== undefined ? ' (' + result.richness.skor + '/10)' : '';
      feedback.classList.remove('d-none');
      feedback.innerHTML = DOMPurify.sanitize('<div class="alert alert-info border-0 mb-0 small"><strong>Evaluasi Jurnal:</strong> ' + escapeHtml(levelText + skorText) + '<br>' + escapeHtml(result.tips || '') + '</div>', { ADD_ATTR: ['onclick'] });
    } catch (err) {
      console.error('[preview-richness] Error:', err);
      showToast('Gagal mengevaluasi catatan: ' + escapeHtml(err.message), 'error');
    } finally {
      if (previewBtn) {
        previewBtn.disabled = false;
        previewBtn.innerHTML = originalHtml;
      }
    }
  });

  // ============================================================
  // Riwayat Absensi
  // ============================================================
  // DOMPurify drops tr/td from bare fragments, so sanitize inside a full table.
  function sanitizeTableRows(html) {
    var clean = DOMPurify.sanitize('<table><tbody>' + html + '</tbody></table>', { WHOLE_DOCUMENT: true, ADD_ATTR: ['onclick'] });
    var doc = new DOMParser().parseFromString(clean, 'text/html');
    var body = doc.querySelector('tbody');
    return body ? body.innerHTML : '';
  }

  function formatJamRange(jurnal) {
    function hhmm(value) {
      var text = String(value || '').trim();
      return text ? text.slice(0, 5) : '';
    }
    var mulai = hhmm(jurnal.jam_mulai);
    var selesai = hhmm(jurnal.jam_selesai);
    if (!mulai && !selesai) return '';
    if (mulai && selesai) return mulai + ' - ' + selesai + ' WIB';
    return (mulai || selesai) + ' WIB';
  }

  function setAbsenHistoryMeta(count) {
    var meta = $('#riwayat-absen-meta');
    if (!meta) return;
    if (!count) {
      meta.textContent = '';
      meta.classList.add('d-none');
      return;
    }
    meta.textContent = 'Menampilkan ' + count + ' catatan mengajar terbaru.';
    meta.classList.remove('d-none');
  }

  async function loadRiwayatAbsen() {
    if (state.attendanceHistoryLoaded) return;
    showLoading('riwayat-absen-state', 'Memuat riwayat absensi dan jurnal...');
    setAbsenHistoryMeta(0);
    showSection('riwayat-absen-table-wrap', false);

    try {
      var data = await apiFetch('/riwayat');
      state.attendanceHistoryData = Array.isArray(data) ? data : [];
      var tbody = $('#riwayat-absen-tbody');
      if (!tbody) return;

      if (state.attendanceHistoryData.length === 0) {
        tbody.innerHTML = '';
        showEmpty('riwayat-absen-state', 'bi-journal-text', 'Belum ada catatan mengajar', 'Kirim absensi dan jurnal pertama lewat formulir di atas. Riwayatnya akan muncul di sini.');
        state.attendanceHistoryLoaded = true;
        return;
      }

      var html = state.attendanceHistoryData.map(function (j) {
        var hadir, izin, alpha;
        if (j.absensi_summary) {
          hadir = j.absensi_summary.hadir || 0;
          izin = j.absensi_summary.izin || 0;
          alpha = j.absensi_summary.tanpa_ket || 0;
        } else {
          var absensis = j.Absensis || [];
          hadir = absensis.filter(function (a) { return a.status === 'hadir'; }).length;
          izin = absensis.filter(function (a) { return a.status === 'izin'; }).length;
          alpha = absensis.filter(function (a) { return a.status === 'tanpa_ket'; }).length;
        }

        var waktu = formatDatePartsWIB(j.tanggal || j.createdAt);
        var jam = formatJamRange(j) || waktu.time;
        var materi = (j.materi || '').trim();
        var kelasNama = j.Kelas && j.Kelas.nama ? j.Kelas.nama : '-';
        var isLate = j.status_masuk === 'terlambat';
        var menit = Number(j.menit_keterlambatan) || 0;
        var statusLabel = isLate ? ('Terlambat' + (menit > 0 ? ' ' + menit + ' mnt' : '')) : 'Tepat Waktu';

        return '<tr>' +
          '<td class="absen-col-when"><span class="absen-date"><strong>' + escapeHtml(waktu.date) + '</strong><span>' + escapeHtml(jam) + '</span></span></td>' +
          '<td class="absen-col-class"><span class="absen-class"><span class="absen-tag">' + escapeHtml(kelasNama) + '</span><span>' + escapeHtml(j.mata_pelajaran || '-') + '</span></span></td>' +
          '<td class="absen-col-materi"><span class="absen-materi' + (materi ? '' : ' absen-materi-empty') + '"' + (materi ? ' title="' + escapeHtml(materi) + '"' : '') + '>' + escapeHtml(materi || 'Belum diisi') + '</span></td>' +
          '<td class="absen-col-attendance"><span class="absen-attendance" aria-label="Hadir ' + hadir + ', izin ' + izin + ', alpha ' + alpha + '"><span class="absen-count absen-count-hadir"><strong>' + hadir + '</strong><span>H</span></span><span class="absen-count absen-count-izin"><strong>' + izin + '</strong><span>I</span></span><span class="absen-count absen-count-alpha"><strong>' + alpha + '</strong><span>A</span></span></span></td>' +
          '<td class="absen-col-status"><span class="absen-status ' + (isLate ? 'absen-status-late' : 'absen-status-ontime') + '"><span class="absen-status-dot" aria-hidden="true"></span>' + escapeHtml(statusLabel) + '</span></td>' +
          '<td class="absen-col-action"><button type="button" class="btn btn-outline btn-sm absen-analysis-btn" aria-label="Buka analisis jurnal ' + escapeHtml(materi || 'pertemuan ini') + '" title="Buka analisis jurnal" onclick="window.adindaWorkspace.openJIM(' + Number(j.id) + ')"><i class="bi bi-clipboard2-pulse" aria-hidden="true"></i><span>Analisis</span></button></td>' +
          '</tr>';
      }).join('');

      tbody.innerHTML = sanitizeTableRows(html);
      setAbsenHistoryMeta(state.attendanceHistoryData.length);
      showSection('riwayat-absen-state', false);
      showSection('riwayat-absen-table-wrap', true);
      state.attendanceHistoryLoaded = true;
    } catch (err) {
      console.error('[loadRiwayatAbsen] Error:', err);
      showEmpty('riwayat-absen-state', 'bi-exclamation-circle', 'Riwayat belum tersedia', 'Gagal memuat riwayat. Muat ulang untuk mencoba lagi.', {
        icon: 'bi-arrow-clockwise', label: 'Muat Ulang', attrs: 'onclick="window.adindaWorkspace.refreshAttendanceHistory()"'
      });
    }
  }

  function refreshAttendanceHistory() {
    state.attendanceHistoryLoaded = false;
    return loadRiwayatAbsen();
  }

  $('#btn-refresh-riwayat')?.addEventListener('click', refreshAttendanceHistory);

  function setJIMLoadingMarkup() {
    var loadingEl = $('#modal-jim-loading');
    if (!loadingEl) return;
    loadingEl.innerHTML = '<div class="spinner-border text-primary mb-3" role="status" style="width: 3rem; height: 3rem;"></div><h3 class="h5 fw-bold text-dark">Asisten Jurnal ADINDA sedang menganalisis...</h3><p class="guru-muted-strong small">Menilai kelengkapan catatan, mengekstrak dinamika kelas, dan menyusun umpan balik pembelajaran.</p>';
  }

  function openJIM(jurnalId, force) {
    state.currentJimJurnalId = jurnalId;
    var modalEl = $('#modalJournalAnalysis');
    if (!modalEl) return;
    showModalEl(modalEl);

    setJIMLoadingMarkup();
    $('#modal-jim-loading').classList.remove('d-none');
    $('#modal-jim-content').classList.add('d-none');

    // Pre-fill header dari riwayat lokal bila ada agar langsung informatif
    var localJurnal = (state.attendanceHistoryData || []).find(function (j) { return Number(j.id) === Number(jurnalId); });
    if (localJurnal) {
      $('#modal-jim-mapel').textContent = localJurnal.mata_pelajaran || 'Mata Pelajaran';
      $('#modal-jim-materi').textContent = localJurnal.materi || 'Materi Pembelajaran';
      $('#modal-jim-meta').textContent = 'Tanggal: ' + formatDateWIB(localJurnal.tanggal || localJurnal.createdAt) + ' | Kelas: ' + (localJurnal.Kelas ? localJurnal.Kelas.nama : '-');
    }

    var reanalyzeBtn = $('#btn-reanalyze-jim');
    if (reanalyzeBtn) reanalyzeBtn.disabled = true;

    var endpoint = '/jurnal/' + jurnalId + '/analisis' + (force ? '?force=true' : '');
    var method = force ? 'POST' : 'GET';

    apiFetch(endpoint, { method: method })
      .then(function (result) {
        $('#modal-jim-loading').classList.add('d-none');

        if (result.success && result.data) {
          renderJIMModal(result.data, result.jurnal_info || null);
          $('#modal-jim-content').classList.remove('d-none');
        } else {
          throw new Error(result.error || 'Format analisis tidak valid');
        }
      })
      .catch(function (err) {
        var loadingEl = $('#modal-jim-loading');
        if (loadingEl) {
          loadingEl.classList.remove('d-none');
          loadingEl.innerHTML = DOMPurify.sanitize('<div class="text-danger py-4"><i class="bi bi-exclamation-triangle fs-1 d-block mb-2" aria-hidden="true"></i><h3 class="h5 fw-bold">Gagal Menganalisis Jurnal</h3><p class="small text-muted mb-3">' + escapeHtml(err.message) + '</p><button type="button" class="btn btn-outline-primary btn-sm" onclick="window.adindaWorkspace.openJIM(' + Number(jurnalId) + ', true)"><i class="bi bi-arrow-repeat me-1" aria-hidden="true"></i>Coba Lagi</button></div>', { ADD_ATTR: ['onclick'] });
        }
        showToast('Gagal memuat analisis jurnal: ' + escapeHtml(err.message), 'error');
      })
      .finally(function () {
        if (reanalyzeBtn) reanalyzeBtn.disabled = false;
      });
  }

  function renderJIMModal(jimData, jurnalInfo) {
    if (!jimData) return;

    // Header: Metadata Jurnal (mapel, materi, tanggal, kelas, source)
    if (jurnalInfo) {
      $('#modal-jim-mapel').textContent = jurnalInfo.mapel || 'Mata Pelajaran';
      $('#modal-jim-materi').textContent = jurnalInfo.materi || 'Materi Pembelajaran';
      var tglText = jurnalInfo.tanggal ? formatDateWIB(jurnalInfo.tanggal) : '-';
      var jamText = (jurnalInfo.jam_mulai && jurnalInfo.jam_selesai && jurnalInfo.jam_mulai !== '-')
        ? ' (' + jurnalInfo.jam_mulai + '-' + jurnalInfo.jam_selesai + ' WIB)'
        : '';
      $('#modal-jim-meta').textContent = 'Tanggal: ' + tglText + jamText + ' | Kelas: ' + (jurnalInfo.kelas || '-');
    }

    var sourceBadge = $('#modal-jim-source');
    if (sourceBadge) {
      sourceBadge.textContent = jimData.source || 'ADINDA JIM';
    }

    // Header: Mode & Richness
    var mode = jimData.mode || 'pemandu_refleksi';
    var modeBadge = $('#modal-jim-badge-mode');
    if (modeBadge) {
      modeBadge.textContent = mode === 'pemandu_refleksi' ? 'MODE A: PEMANDU REFLEKSI' :
        mode === 'analisis_terbatas' ? 'MODE B: ANALISIS TERBATAS' : 'MODE C: ANALISIS SUBSTANTIF';

      var modeClass = mode === 'pemandu_refleksi' ? 'bg-success' :
        mode === 'analisis_terbatas' ? 'bg-warning text-dark' : 'bg-primary';
      modeBadge.className = 'badge ' + modeClass;
    }

    if (jimData.richness) {
      var skor = Number(jimData.richness.skor) || 1;
      var level = String(jimData.richness.level || 'rendah').toUpperCase();
      $('#modal-jim-score').textContent = 'Skor: ' + skor + '/10 (' + level + ')';
      var scoreBar = $('#modal-jim-score-bar');
      if (scoreBar) {
        scoreBar.style.width = Math.min(100, Math.max(10, skor * 10)) + '%';
        scoreBar.className = 'progress-bar ' + (skor >= 7 ? 'bg-primary' : skor >= 4 ? 'bg-warning' : 'bg-success');
      }
      var alasanText = jimData.richness.alasan || '-';
      if (jimData.richness.rincian_skor) {
        var r = jimData.richness.rincian_skor;
        alasanText += ' (Panjang: ' + (r.panjang_catatan || 0) + '/4, Kata Kunci: ' + (r.kata_kunci || 0) + '/3, Tindak Lanjut: ' + (r.tindak_lanjut || 0) + '/2, Respons: ' + (r.respons_siswa || 0) + '/1)';
      }
      $('#modal-jim-score-reason').textContent = alasanText;
    }

    // Ringkasan Jurnal
    $('#modal-jim-summary').textContent = jimData.ringkasan_jurnal || 'Tidak ada ringkasan.';

    // Mode A: Pemandu Refleksi
    if (mode === 'pemandu_refleksi') {
      $('#modal-jim-mode-a').classList.remove('d-none');
      $('#modal-jim-mode-bc').classList.add('d-none');

      var pr = jimData.pemandu_refleksi || {};
      var pertanyaan = pr.pertanyaan_pemandu || [];
      $('#modal-jim-guiding-questions').innerHTML = DOMPurify.sanitize(pertanyaan.map(function (p, idx) {
        return '<div class="p-3 bg-white border rounded small d-flex gap-2 align-items-start"><span class="badge bg-success-subtle text-success border border-success-subtle rounded-circle flex-shrink-0" style="width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;">' + (idx + 1) + '</span><span>' + escapeHtml(p) + '</span></div>';
      }).join('') || '<p class="text-muted small mb-0">Tidak ada pertanyaan pemandu.</p>', { ADD_ATTR: ['onclick'] });

      var saranSuasana = pr.saran_suasana_kelas || [];
      $('#modal-jim-fun-suggestions').innerHTML = DOMPurify.sanitize(saranSuasana.map(function (s) {
        return '<li>' + escapeHtml(s) + '</li>';
      }).join('') || '<li class="text-muted">Klik "Analisis Ulang" untuk memuat saran suasana kelas.</li>', { ADD_ATTR: ['onclick'] });

      var areaBelum = pr.area_belum_tercatat || [];
      $('#modal-jim-unrecorded-areas').innerHTML = DOMPurify.sanitize(areaBelum.map(function (a) {
        return '<li>' + escapeHtml(a) + '</li>';
      }).join('') || '<li class="text-muted">Semua area sudah tercatat.</li>', { ADD_ATTR: ['onclick'] });
    } else {
      // Mode B/C: Analisis
      $('#modal-jim-mode-a').classList.add('d-none');
      $('#modal-jim-mode-bc').classList.remove('d-none');

      var analisisObj = jimData.analisis || {};

      // Observasi Eksplisit
      var obsEksplisit = analisisObj.observasi_eksplisit || [];
      $('#modal-jim-observations').innerHTML = DOMPurify.sanitize(obsEksplisit.map(function (o) {
        return '<li class="mb-1">' + escapeHtml(o) + '</li>';
      }).join('') || '<li class="text-muted">Tidak ada observasi eksplisit.</li>', { ADD_ATTR: ['onclick'] });

      // Sinyal Tersirat
      var sinyalTersirat = analisisObj.sinyal_tersirat || [];
      $('#modal-jim-signals').innerHTML = DOMPurify.sanitize(sinyalTersirat.map(function (s) {
        var confClass = s.tingkat_keyakinan === 'tinggi' ? 'bg-success' :
          s.tingkat_keyakinan === 'sedang' ? 'bg-warning text-dark' : 'bg-secondary';
        return '<div class="p-2 border rounded bg-light small"><div class="d-flex justify-content-between gap-2 mb-1"><span class="fst-italic text-muted">"' + escapeHtml(s.kutipan || '') + '"</span><span class="badge ' + confClass + ' flex-shrink-0" style="font-size:0.65rem;">' + escapeHtml(s.tingkat_keyakinan || 'sedang') + '</span></div><div class="text-dark">' + escapeHtml(s.tafsiran || '') + '</div></div>';
      }).join('') || '<p class="text-muted small mb-0">Tidak ada sinyal tersirat spesifik.</p>', { ADD_ATTR: ['onclick'] });

      // Hipotesis
      var hipotesis = analisisObj.hipotesis || [];
      $('#modal-jim-hypotheses').innerHTML = DOMPurify.sanitize(hipotesis.map(function (h) {
        return '<div class="p-2 border rounded bg-light small"><div class="mb-1 text-dark">' + escapeHtml(h.pernyataan || '') + '</div><span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle" style="font-size:0.65rem;"><i class="bi bi-clock-history me-1" aria-hidden="true"></i>' + escapeHtml(h.status || 'perlu_validasi') + '</span></div>';
      }).join('') || '<p class="text-muted small mb-0">Tidak ada hipotesis spesifik.</p>', { ADD_ATTR: ['onclick'] });

      // Mode C Extras
      if (mode === 'analisis_substantif') {
        $('#modal-jim-mode-c-extras').classList.remove('d-none');

        // Topik Utama (beserta kutipan pendukung)
        if (analisisObj.topik_utama && analisisObj.topik_utama.length > 0) {
          $('#modal-jim-topics').innerHTML = DOMPurify.sanitize(analisisObj.topik_utama.map(function (t) {
            var catClass = t.kategori === 'materi' ? 'primary' : t.kategori === 'aktivitas' ? 'info' :
              t.kategori === 'hambatan' ? 'danger' : t.kategori === 'keberhasilan' ? 'success' : 'secondary';
            return '<span class="badge bg-' + catClass + '-subtle text-' + catClass + ' border border-' + catClass + '-subtle px-2 py-1" title="Kutipan: ' + escapeHtml(t.kutipan_pendukung || '-') + '">' + escapeHtml(t.label || '') + ' (' + escapeHtml(t.kategori || '-') + ')</span>';
          }).join(' '), { ADD_ATTR: ['onclick'] });
        } else {
          $('#modal-jim-topics').innerHTML = DOMPurify.sanitize('<span class="text-muted small">Tidak ada topik utama teridentifikasi.</span>', { ADD_ATTR: ['onclick'] });
        }

        // Sentimen (termasuk skor jika tersedia)
        if (analisisObj.sentimen) {
          var sent = analisisObj.sentimen;
          var sentColor = sent.label === 'positif' ? 'success' : sent.label === 'negatif' ? 'danger' : 'secondary';
          var skorSentimen = (sent.skor !== null && sent.skor !== undefined) ? ' (' + sent.skor + ')' : '';
          $('#modal-jim-sentiment').innerHTML = DOMPurify.sanitize('<div class="d-flex flex-wrap align-items-center gap-2 mb-2"><span class="badge bg-' + sentColor + '-subtle text-' + sentColor + '">' + escapeHtml((sent.label || '-').toUpperCase()) + escapeHtml(skorSentimen) + '</span><span class="badge bg-light text-dark border">Nada: ' + escapeHtml(sent.nada_reflektif || '-') + '</span></div><p class="small text-dark mb-0">' + escapeHtml(sent.justifikasi || '-') + '</p>', { ADD_ATTR: ['onclick'] });
        } else {
          $('#modal-jim-sentiment').innerHTML = DOMPurify.sanitize('<p class="text-muted small mb-0">Tidak dapat disimpulkan.</p>', { ADD_ATTR: ['onclick'] });
        }

        // Kekuatan
        if (analisisObj.kekuatan && analisisObj.kekuatan.length > 0) {
          $('#modal-jim-strengths').innerHTML = DOMPurify.sanitize(analisisObj.kekuatan.map(function (k) {
            return '<li class="mb-1">' + escapeHtml(k) + '</li>';
          }).join(''), { ADD_ATTR: ['onclick'] });
        } else {
          $('#modal-jim-strengths').innerHTML = DOMPurify.sanitize('<li class="text-muted">Belum teridentifikasi.</li>', { ADD_ATTR: ['onclick'] });
        }

        // Saran Konkret
        if (analisisObj.saran_konkret && analisisObj.saran_konkret.length > 0) {
          $('#modal-jim-suggestions').innerHTML = DOMPurify.sanitize(analisisObj.saran_konkret.map(function (s) {
            return '<li class="mb-1">' + escapeHtml(s) + '</li>';
          }).join(''), { ADD_ATTR: ['onclick'] });
        } else {
          $('#modal-jim-suggestions').innerHTML = DOMPurify.sanitize('<li class="text-muted">Tidak ada saran konkret.</li>', { ADD_ATTR: ['onclick'] });
        }
      } else {
        $('#modal-jim-mode-c-extras').classList.add('d-none');
      }
    }

    // Keterbatasan & Catatan Guru
    $('#modal-jim-limitations').textContent = jimData.keterbatasan_analisis || 'Tidak ada catatan keterbatasan.';
    $('#modal-jim-teacher-note').textContent = jimData.catatan_untuk_guru || 'Tidak ada catatan tambahan.';
  }

  $('#btn-reanalyze-jim')?.addEventListener('click', function () {
    if (state.currentJimJurnalId) {
      openJIM(state.currentJimJurnalId, true);
    }
  });

  // ============================================================
  // Riwayat Nilai (Client-side Filter) & Export Excel Bulanan
  // ============================================================
  function populateRiwayatNilaiFilterKelas() {
    var select = $('#filter-riwayat-nilai-kelas');
    if (!select) return;
    var currentVal = select.value;

    var kelasMap = {};
    (state.classes || []).forEach(function (c) {
      kelasMap[c.id] = c.nama;
    });
    (state.gradeHistoryData || []).forEach(function (n) {
      if (n.kelas_id && n.Kelas && n.Kelas.nama) {
        kelasMap[n.kelas_id] = n.Kelas.nama;
      }
    });

    select.innerHTML = '<option value="">Semua Kelas</option>';
    Object.keys(kelasMap)
      .sort(function (a, b) { return kelasMap[a].localeCompare(kelasMap[b]); })
      .forEach(function (kId) {
        var opt = document.createElement('option');
        opt.value = kId;
        opt.textContent = kelasMap[kId];
        select.appendChild(opt);
      });

    if (currentVal && kelasMap[currentVal]) {
      select.value = currentVal;
    }
  }

  function updateRiwayatNilaiMeta(shown, total) {
    var meta = $('#nilai-results-meta');
    if (!meta) return;
    if (!total) {
      meta.classList.add('d-none');
      meta.textContent = '';
      return;
    }
    meta.classList.remove('d-none');
    meta.textContent = 'Menampilkan ' + shown + ' dari ' + total + ' catatan nilai.';
  }

  function renderRiwayatNilaiFiltered() {
    var tbody = $('#riwayat-nilai-tbody');
    if (!tbody) return;

    var data = state.gradeHistoryData || [];
    if (data.length === 0) {
      updateRiwayatNilaiMeta(0, 0);
      showEmpty('riwayat-nilai-state', 'bi-journal-text', 'Belum ada riwayat nilai', 'Nilai yang Anda simpan akan muncul di sini.');
      showSection('riwayat-nilai-table-wrap', false);
      return;
    }

    var filterKelas = $('#filter-riwayat-nilai-kelas')?.value || '';
    var searchTerm = ($('#filter-riwayat-nilai-search')?.value || '').trim().toLowerCase();

    var filtered = data.filter(function (n) {
      if (filterKelas && String(n.kelas_id) !== String(filterKelas)) return false;
      if (searchTerm) {
        var siswaNama = (n.Siswa && n.Siswa.nama ? n.Siswa.nama : '').toLowerCase();
        var mapel = (n.mata_pelajaran || '').toLowerCase();
        var ket = (n.keterangan || '').toLowerCase();
        var kelasNama = (n.Kelas && n.Kelas.nama ? n.Kelas.nama : '').toLowerCase();
        if (
          siswaNama.indexOf(searchTerm) === -1 &&
          mapel.indexOf(searchTerm) === -1 &&
          ket.indexOf(searchTerm) === -1 &&
          kelasNama.indexOf(searchTerm) === -1
        ) {
          return false;
        }
      }
      return true;
    });

    if (filtered.length === 0) {
      updateRiwayatNilaiMeta(0, data.length);
      showEmpty('riwayat-nilai-state', 'bi-funnel', 'Tidak ada data cocok', 'Tidak ditemukan riwayat nilai sesuai filter kelas atau kata kunci yang dipilih.');
      showSection('riwayat-nilai-table-wrap', false);
      return;
    }

    var html = filtered.map(function (n) {
      var tanggal = formatDatePartsWIB(n.createdAt || n.tanggal);
      var nama = n.Siswa ? n.Siswa.nama : '-';
      var initial = escapeHtml((nama || 'S').charAt(0).toUpperCase());
      var score = (n.nilai === null || n.nilai === undefined || n.nilai === '') ? '-' : n.nilai;
      return '<tr>' +
        '<td><span class="nilai-history-date"><strong>' + escapeHtml(tanggal.date) + '</strong><span>' + escapeHtml(tanggal.time) + '</span></span></td>' +
        '<td><span class="nilai-history-student"><span class="nilai-avatar nilai-avatar-sm" aria-hidden="true">' + initial + '</span><strong>' + escapeHtml(nama) + '</strong></span></td>' +
        '<td><span class="nilai-tag">' + escapeHtml(n.Kelas ? n.Kelas.nama : '-') + '</span></td>' +
        '<td>' + escapeHtml(n.mata_pelajaran || '-') + '</td>' +
        '<td class="nilai-history-note">' + escapeHtml(n.keterangan || '-') + '</td>' +
        '<td class="text-end"><span class="nilai-score-chip">' + escapeHtml(String(score)) + '</span></td>' +
      '</tr>';
    }).join('');

    tbody.innerHTML = sanitizeTableRows(html);
    showSection('riwayat-nilai-state', false);
    showSection('riwayat-nilai-table-wrap', true);
    updateRiwayatNilaiMeta(filtered.length, data.length);
  }

  async function loadRiwayatNilai() {
    if (state.gradeHistoryLoaded) {
      populateRiwayatNilaiFilterKelas();
      renderRiwayatNilaiFiltered();
      return;
    }
    showLoading('riwayat-nilai-state', 'Memuat riwayat nilai...');
    showSection('riwayat-nilai-table-wrap', false);

    try {
      var data = await apiFetch('/riwayat-nilai');
      state.gradeHistoryData = Array.isArray(data) ? data : [];
      state.gradeHistoryLoaded = true;
      populateRiwayatNilaiFilterKelas();
      renderRiwayatNilaiFiltered();
    } catch (err) {
      console.error('[loadRiwayatNilai] Error:', err);
      showEmpty('riwayat-nilai-state', 'bi-exclamation-circle', 'Riwayat belum tersedia', 'Gagal memuat riwayat. Muat ulang untuk mencoba lagi.', {
        icon: 'bi-arrow-clockwise', label: 'Muat Ulang', attrs: 'onclick="window.adindaWorkspace.refreshGradeHistory()"'
      });
    }
  }

  function refreshGradeHistory() {
    state.gradeHistoryLoaded = false;
    return loadRiwayatNilai();
  }

  $('#btn-refresh-nilai')?.addEventListener('click', refreshGradeHistory);
  $('#filter-riwayat-nilai-kelas')?.addEventListener('change', renderRiwayatNilaiFiltered);

  var nilaiSearchTimer = null;
  $('#filter-riwayat-nilai-search')?.addEventListener('input', function () {
    clearTimeout(nilaiSearchTimer);
    nilaiSearchTimer = setTimeout(renderRiwayatNilaiFiltered, 180);
  });

  function initExportControls() {
    var kelasSelect = $('#export-kelas');
    var bulanInput = $('#export-bulan');
    var mapelSelect = $('#export-mapel');
    if (!kelasSelect || !bulanInput || !mapelSelect) return;

    if (!bulanInput.value) {
      var now = new Date();
      var yyyy = now.getFullYear();
      var mm = String(now.getMonth() + 1).padStart(2, '0');
      bulanInput.value = yyyy + '-' + mm;
    }

    var prevKelas = kelasSelect.value;
    kelasSelect.innerHTML = '<option value="">-- Pilih Kelas --</option>';
    (state.classes || []).forEach(function (cls) {
      var opt = document.createElement('option');
      opt.value = cls.id;
      opt.textContent = cls.nama;
      kelasSelect.appendChild(opt);
    });
    if (prevKelas) kelasSelect.value = prevKelas;
    else if (state.selectedClassId) kelasSelect.value = String(state.selectedClassId);

    var mapelSet = {};
    if (state.guru && state.guru.mapel) mapelSet[state.guru.mapel] = true;
    (state.classes || []).forEach(function (c) {
      if (c.mata_pelajaran) mapelSet[c.mata_pelajaran] = true;
    });
    (state.gradeHistoryData || []).forEach(function (n) {
      if (n.mata_pelajaran) mapelSet[n.mata_pelajaran] = true;
    });

    var prevMapel = mapelSelect.value;
    mapelSelect.innerHTML = '<option value="">Semua Mapel</option>';
    Object.keys(mapelSet).sort().forEach(function (m) {
      var opt = document.createElement('option');
      opt.value = m;
      opt.textContent = m;
      mapelSelect.appendChild(opt);
    });
    if (prevMapel && mapelSet[prevMapel]) mapelSelect.value = prevMapel;
  }

  async function exportNilaiExcel() {
    var kelasId = $('#export-kelas')?.value;
    var bulan = $('#export-bulan')?.value;
    var mapel = $('#export-mapel')?.value || '';
    var btn = $('#btn-export-nilai');

    if (!kelasId) {
      showToast('Pilih kelas yang akan diekspor', 'error');
      return;
    }
    if (!bulan) {
      showToast('Pilih bulan laporan terlebih dahulu', 'error');
      return;
    }

    var originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Mengunduh...';

    try {
      var url = API_BASE + '/export-nilai?jenis=bulanan&kelas_id=' + encodeURIComponent(kelasId) + '&bulan=' + encodeURIComponent(bulan);
      if (mapel) url += '&mata_pelajaran=' + encodeURIComponent(mapel);

      var res = await fetch(url, { credentials: 'same-origin' });

      if (!res.ok) {
        var errText = await res.text();
        throw new Error(errText || ('HTTP ' + res.status));
      }

      var blob = await res.blob();
      var downloadUrl = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = downloadUrl;
      a.download = 'Rekap_Nilai_' + String(bulan).replace(/[^0-9-]/g, '') + '.xlsx';
      a.click();
      URL.revokeObjectURL(downloadUrl);
      showToast('Rekap nilai berhasil diunduh', 'success');
    } catch (err) {
      console.error('[exportNilaiExcel] Error:', err);
      showToast('Gagal mengekspor nilai: ' + escapeHtml(err.message), 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
    }
  }

  $('#btn-export-nilai')?.addEventListener('click', exportNilaiExcel);

  function performLogout() {
    state.unsavedChanges = false;
    try {
      Object.keys(sessionStorage)
        .filter(function (key) { return key.indexOf('adinda_') === 0; })
        .forEach(function (key) { sessionStorage.removeItem(key); });
    } catch (e) {}
    // Selalu bersihkan storage lokal walau AuthUtils gagal dimuat
    if (window.AuthUtils && typeof window.AuthUtils.logout === 'function') {
      window.AuthUtils.logout('login.html');
    } else {
      try {
        localStorage.removeItem('token');
        localStorage.removeItem('userData');
      } catch (e) {}
      try {
        fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', keepalive: true }).catch(() => {});
      } catch (e) {}
      window.location.href = 'login.html';
    }
  }

  // Bind tombol logout segera saat script dieksekusi (tidak bergantung init()/auth),
  // agar tombol tetap berfungsi walau ada kegagalan pada inisialisasi lain.
  ['sidebar-logout-btn', 'modal-logout-btn', 'mobile-logout-btn'].forEach(function (id) {
    var btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', performLogout);
  });

  function initProfileControls() {
    const accountModalEl = $('#accountModal');
    const profileModalEl = $('#profileModal');
    const editProfileButton = $('#account-edit-profile-btn');
    const profileForm = $('#profileForm');
    const photoInput = $('#foto-input');
    const choosePhotoButton = $('#choose-profile-photo');
    const submitButton = profileForm?.querySelector('[type="submit"]');
    let selectedPhoto = null;
    let previewUrl = null;

    choosePhotoButton?.addEventListener('click', function () {
      photoInput?.click();
    });

    editProfileButton?.addEventListener('click', function () {
      const showProfile = function () {
        showModalEl(profileModalEl);
      };

      if (accountModalEl?.classList.contains('show')) {
        accountModalEl.addEventListener('hidden.bs.modal', showProfile, { once: true });
        hideModalEl(accountModalEl);
      } else {
        showProfile();
      }
    });

    photoInput?.addEventListener('change', function () {
      const file = photoInput.files && photoInput.files[0];
      if (!file) return;

      if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
        photoInput.value = '';
        selectedPhoto = null;
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = null;
        applyGuruProfile(state.guru);
        showToast(file.size > 2 * 1024 * 1024 ? 'Ukuran foto maksimal 2 MB' : 'Pilih berkas gambar untuk foto profil', 'error');
        return;
      }

      selectedPhoto = file;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(file);
      const image = $('#profile-preview-img');
      const initial = $('#profile-preview-initial');
      if (image) {
        image.src = previewUrl;
        image.classList.remove('d-none');
      }
      if (initial) initial.classList.add('d-none');
    });

    profileForm?.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!selectedPhoto || !submitButton) {
        showToast('Pilih foto profil terlebih dahulu', 'info');
        photoInput?.click();
        return;
      }

      const originalContent = submitButton.innerHTML;
      submitButton.disabled = true;
      submitButton.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Menyimpan';

      try {
        const formData = new FormData();
        formData.append('foto', selectedPhoto);
        const result = await apiFetch('/profile', { method: 'PUT', body: formData }, '/api/auth');
        if (!result.success) throw new Error(result.error || 'Profil tidak berhasil diperbarui');

        applyGuruProfile(result.user);
        let storedUser = {};
        try {
          storedUser = JSON.parse(localStorage.getItem('userData') || '{}');
        } catch (err) {
          storedUser = {};
        }
        localStorage.setItem('userData', JSON.stringify({ ...storedUser, ...result.user }));
        try {
          sessionStorage.removeItem('adinda_ws_v1_' + getGuruCacheSuffix());
        } catch (e) {}

        selectedPhoto = null;
        photoInput.value = '';
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = null;
        showToast('Foto profil berhasil diperbarui', 'success');
        hideModalEl(profileModalEl);
      } catch (err) {
        console.error('[profile] Failed to update photo:', err);
        showToast('Gagal memperbarui foto profil: ' + err.message, 'error');
      } finally {
        submitButton.disabled = false;
        submitButton.innerHTML = originalContent;
      }
    });

    profileModalEl?.addEventListener('hidden.bs.modal', function () {
      selectedPhoto = null;
      if (photoInput) photoInput.value = '';
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = null;
      applyGuruProfile(state.guru);
    });

    $('#sidebar .nav-link[data-bs-target="#profileModal"]')?.addEventListener('click', function () {
      if (isMobileLayout()) setMobileSidebar(false, false);
    });
  }

  // ============================================================
  // Initialization
  // ============================================================
  function init() {
    initWibClock();
    if (!initAuth()) return;
    initSidebarControls();
    initProfileControls();
    
    // Attach event listeners for dropdown changes
    var kelasSelectAbsen = $('#kelas-select-absen');
    if (kelasSelectAbsen) {
      kelasSelectAbsen.addEventListener('change', function (e) {
        onClassSelectAbsen(e.target);
      });
    }
    
    var kelasSelectNilai = $('#kelas-select-nilai');
    if (kelasSelectNilai) {
      kelasSelectNilai.addEventListener('change', function (e) {
        onClassSelectNilai(e.target);
      });
    }

    var searchAbsenInput = $('#absen-search-siswa');
    if (searchAbsenInput) {
      var absenSearchTimer = null;
      searchAbsenInput.addEventListener('input', function () {
        clearTimeout(absenSearchTimer);
        var q = searchAbsenInput.value.trim().toLowerCase();
        absenSearchTimer = setTimeout(function () {
          $$('#siswa-list-absen .siswa-card').forEach(function (card) {
            var text = (card.textContent || '').toLowerCase();
            card.classList.toggle('d-none', Boolean(q) && text.indexOf(q) === -1);
          });
        }, 150);
      });
    }

    loadWorkspace();
    // Hangatkan cache daftar kelas di background agar pindah menu langsung instan
    ensureClassesLoaded().catch(function () {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.adindaWorkspace = {
    refreshWorkspace: function () { return loadWorkspace(true); },
    logout: performLogout,
    openAbsen: openAbsen,
    openNilai: openNilai,
    setAttendanceStatus: setAttendanceStatus,
    handleReminderAction: handleReminderAction,
    viewPolaDetail: viewPolaDetail,
    kirimWaMassalBerisiko: kirimWaMassalBerisiko,
    openJIM: openJIM,
    analisisPola: analisisPola,
    refreshAttendanceHistory: refreshAttendanceHistory,
    refreshGradeHistory: refreshGradeHistory,
    loadClassesForSelect: function (id) { loadClassesForSelect(id); },
  };

})();
