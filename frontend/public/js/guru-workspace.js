/**
 * ADINDA Teacher Workspace - guru-workspace.js
 * All data comes from real API endpoints. No dummy data.
 */
(function () {
  'use strict';

  const API_BASE = '/api/guru';
  const TOKEN_KEY = 'token';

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
    workspaceData: null,
    classesLoaded: false,
    classesRequest: null,
    students: [],
    nilaiData: [],
    isSubmitting: false,
    unsavedChanges: false,
    attendanceMap: {},
    workspaceRequest: null,
    attendanceHistoryLoaded: false,
    gradeHistoryLoaded: false,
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

  function getToken() {
    const token = localStorage.getItem(TOKEN_KEY);
    return token && token !== 'null' && token !== 'undefined' ? token : null;
  }

  async function apiFetch(path, options = {}, baseUrl = API_BASE) {
    const token = getToken();
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    };
    if (token) headers.Authorization = 'Bearer ' + token;

    const res = await fetch(baseUrl + path, {
      ...options,
      headers,
    });

    if (res.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('userData');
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

    const bsToast = new bootstrap.Toast(toastEl, { autohide: true, delay: 5000 });
    bsToast.show();
  }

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

  function updateWibClock() {
    const now = state.wibClockBase
      ? new Date(state.wibClockBase + Date.now() - state.wibClockSyncedAt)
      : new Date();
    const dateEl = $('#current-date');
    const clockEl = $('#workspace-clock-pill');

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
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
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
    const avatarInitial = $('#user-avatar-initial');
    const avatarImage = $('#user-avatar-img');
    const previewInitial = $('#profile-preview-initial');
    const previewImage = $('#profile-preview-img');
    const imageUrl = guru.foto ? getProfileImageUrl(guru.foto) : '';

    if (userName) userName.textContent = name;
    if (userRole) userRole.textContent = role;
    if (teacherMeta) teacherMeta.textContent = name + ' · ' + role;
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
  }

  function getProfileImageUrl(photoPath) {
    if (/^(https?:|data:|blob:)/i.test(photoPath)) return photoPath;
    return '/' + String(photoPath).replace(/^\/+/, '');
  }

  function initAuth() {
    const auth = window.AuthUtils.requireAuth('guru', 'login.html');
    if (!auth) return false;
    state.guru = auth.userData || null;
    applyGuruProfile(state.guru);
    return true;
  }

  // ============================================================
  // Workspace View (View 1)
  // ============================================================
  async function loadWorkspace() {
    if (state.workspaceRequest) return state.workspaceRequest;

    showLoading('workspace-schedule-container', 'Memuat jadwal mengajar hari ini...');
    showLoading('workspace-progress-container', 'Menghitung progres kelas...');
    showLoading('workspace-reminders-container', 'Memeriksa tugas tertunda...');
    showLoading('workspace-activity-container', 'Memuat aktivitas terbaru...');

    const request = (async function () {
      try {
        const data = await apiFetch('/workspace');
        state.workspaceData = data;
        if (data.guru) applyGuruProfile(data.guru);

        syncWibClock(data.server_date_wib, data.server_time_wib);

        const stats = data.stats || {};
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

      } catch (err) {
        console.error('[loadWorkspace] Error:', err);
        showEmpty('workspace-schedule-container', 'bi-exclamation-circle', 'Gagal memuat jadwal', 'Periksa koneksi, lalu muat ulang ringkasan.', {
          icon: 'bi-arrow-clockwise', label: 'Muat Ulang', attrs: 'onclick="window.adindaWorkspace.refreshWorkspace()"'
        });
        showEmpty('workspace-progress-container', 'bi-exclamation-circle', 'Progres belum tersedia', 'Ringkasan progres gagal dimuat.');
        showEmpty('workspace-reminders-container', 'bi-exclamation-circle', 'Pengingat belum tersedia', 'Data pengingat gagal dimuat.');
        showEmpty('workspace-activity-container', 'bi-exclamation-circle', 'Aktivitas belum tersedia', 'Riwayat aktivitas gagal dimuat.');
        ['ws-stat-kelas', 'ws-stat-siswa', 'ws-stat-selesai', 'ws-stat-hadir'].forEach(function (id) {
          const value = $('#' + id);
          if (value) value.textContent = '-';
        });
        ['ws-stat-kelas-note', 'ws-stat-belum-note', 'ws-stat-hadir-note'].forEach(function (id) {
          const note = $('#' + id);
          if (note) note.textContent = 'Data belum tersedia';
        });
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
      showEmpty(container, 'bi-calendar2-week', 'Belum ada jadwal mengajar', 'Anda belum ditugaskan mengajar kelas mana pun. Hubungi admin sekolah untuk penugasan kelas.', {
        icon: 'bi-person-gear', label: 'Edit Profil', attrs: 'data-bs-toggle="modal" data-bs-target="#profileModal"'
      });
      return;
    }

    const html = assignedClasses.map(function (cls) {
      const jamMulai = cls.jam_mulai;
      const jamDisplay = jamMulai ? jamMulai.slice(0, 5) : '-';
      const studentInfo = cls.student_count > 0 ? cls.student_count + ' siswa' : 'Belum ada siswa';

      let statusClass, statusLabel, statusIcon, actionBtn;
      if (cls.status === 'selesai') {
        statusClass = 'bg-success text-success-subtle border border-success-subtle';
        statusLabel = 'Selesai';
        statusIcon = 'bi-check2-circle';
        actionBtn = '<button type="button" class="btn btn-outline btn-sm" onclick="window.adindaWorkspace.openAbsen(\'' + cls.kelas_id + '\')"><i class="bi bi-clipboard2-check me-1"></i>Lihat Absensi</button>';
      } else if (cls.status === 'berlangsung') {
        statusClass = 'bg-warning text-warning-subtle border border-warning-subtle';
        statusLabel = 'Sedang Berlangsung';
        statusIcon = 'bi-play-circle';
        actionBtn = '<button type="button" class="btn btn-outline btn-sm" onclick="window.adindaWorkspace.openAbsen(\'' + cls.kelas_id + '\')"><i class="bi bi-clipboard2-check me-1"></i>Mulai Absen</button>';
      } else if (cls.status === 'akan_berlangsung') {
        statusClass = 'bg-info text-info-subtle border border-info-subtle';
        statusLabel = 'Akan Berlangsung';
        statusIcon = 'bi-clock';
        actionBtn = '<button type="button" class="btn btn-outline btn-sm disabled" title="Belum waktunya"><i class="bi bi-clock me-1"></i>Belum Waktu</button>';
      } else {
        statusClass = 'bg-secondary text-secondary-subtle border border-secondary-subtle';
        statusLabel = 'Jam Belum Diatur';
        statusIcon = 'bi-dash-circle';
        actionBtn = '<button type="button" class="btn btn-outline btn-sm disabled" title="Jam wajib belum diatur"><i class="bi bi-dash me-1"></i>Tidak Dapat Absen</button>';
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

      return '<div class="progress-card"><div class="d-flex justify-content-between align-items-start mb-2"><div><h6 class="fw-bold mb-1 text-main">' + escapeHtml(cls.kelas_nama) + '</h6><span class="small text-muted">' + escapeHtml(cls.mata_pelajaran || '-') + '</span></div><span class="badge bg-primary">' + escapeHtml(cls.tingkat || '') + '</span></div><div class="d-flex gap-3 mb-2"><span class="small fw-semibold">' + absenBadge + '</span><span class="small fw-semibold">' + jurnalBadge + '</span><span class="small fw-semibold">' + nilaiBadge + '</span></div>' + (total > 0 ? '<div class="mb-2"><div class="d-flex justify-content-between mb-1"><span class="small text-muted">Nilai Terinput</span><span class="small fw-bold">' + graded + ' / ' + total + '</span></div><div class="progress workspace-progress-bar"><div class="progress-bar bg-primary" role="progressbar" style="width: ' + pct + '%" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"></div></div></div>' : '') + '<div class="d-flex gap-2"><button type="button" class="btn btn-outline btn-sm flex-grow-1" onclick="window.adindaWorkspace.openAbsen(\'' + cls.kelas_id + '\')"><i class="bi bi-clipboard2-check me-1"></i>Absensi</button><button type="button" class="btn btn-outline btn-sm flex-grow-1" onclick="window.adindaWorkspace.openNilai(\'' + cls.kelas_id + '\')"><i class="bi bi-journal-text me-1"></i>Nilai</button></div></div>';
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

  // ============================================================
  // Absensi & Jurnal View (View 2)
  // ============================================================
  async function loadClassesForSelect(selectElementId, emptyLabel) {
    emptyLabel = emptyLabel || '-- Pilih Kelas --';
    const select = $(selectElementId);
    if (!select) return;
    const selectedValue = select.value;

    try {
      if (!state.classesLoaded) {
        if (!state.classesRequest) {
          state.classesRequest = apiFetch('/kelas');
        }
        state.classes = await state.classesRequest;
        state.classesLoaded = true;
        state.classesRequest = null;
      }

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

  async function onClassSelectAbsen(selectEl) {
    const kelasId = selectEl.value;
    console.log('[onClassSelectAbsen] Selected kelasId:', kelasId);
    
    if (!kelasId) {
      showSection('absen-section', false);
      return;
    }

    state.selectedClassId = kelasId;
    const kelas = state.classes.find(function (c) { return c.id == kelasId; });
    console.log('[onClassSelectAbsen] Found kelas:', kelas);
    
    if (!kelas) {
      console.warn('[onClassSelectAbsen] Kelas not found in state.classes');
      showToast('Data kelas tidak ditemukan. Muat ulang halaman.', 'error');
      return;
    }

    showSection('absen-section', true);
    showLoading('absen-students-loading', 'Memuat daftar siswa dan pengaturan kelas...');

    try {
      console.log('[onClassSelectAbsen] Fetching students for kelasId:', kelasId);
      const students = await apiFetch('/kelas/' + kelasId + '/siswa');
      console.log('[onClassSelectAbsen] Received students:', students.length, 'students');
      
      state.students = students;
      renderAbsenStudents(students, kelas);

      $('#jam-wajib-info').innerHTML = '<strong>Jam Wajib Masuk:</strong> ' + (kelas.jam_mulai ? kelas.jam_mulai.slice(0, 5) + ' WIB' : 'Belum diatur') + ' \u00b7 <strong>Mata Pelajaran:</strong> ' + escapeHtml(kelas.mata_pelajaran || '-');

      showSection('absen-students-loading', false);
    } catch (err) {
      console.error('[onClassSelectAbsen] Error:', err);
      $('#absen-students-loading').classList.add('d-none');
      
      var errorMsg = 'Gagal memuat daftar siswa';
      if (err.message) {
        errorMsg += ': ' + err.message;
      }
      
      $('#absen-students-error').textContent = errorMsg;
      showSection('absen-students-error', true);
      showToast(errorMsg, 'error');
    }
  }

  function renderAbsenStudents(students, kelas) {
    console.log('[renderAbsenStudents] Called with:', students.length, 'students');
    const container = $('#siswa-list-absen');
    
    if (!container) {
      console.error('[renderAbsenStudents] Container #siswa-list-absen not found!');
      return;
    }

    if (!students || students.length === 0) {
      console.log('[renderAbsenStudents] No students found, showing empty state');
      showEmpty(container, 'bi-people', 'Belum ada siswa', 'Kelas ' + escapeHtml(kelas.nama || '-') + ' belum memiliki siswa terdaftar.', null);
      return;
    }

    $('#absen-live-summary').textContent = students.length + ' siswa';
    console.log('[renderAbsenStudents] Building HTML for', students.length, 'students');

    var html = students.map(function (s) {
      var statusBtns = ATTENDANCE_STATUSES.map(function (st) {
        var isActive = st.value === 'hadir';
        var statusColor = st.value === 'hadir' ? 'success' : st.value === 'izin' ? 'warning' : 'danger';
        return '<button type="button" class="btn btn-sm status-btn ' + (isActive ? 'btn-' : 'btn-outline-') + statusColor + '" data-siswa="' + s.id + '" data-status="' + st.value + '" aria-label="Tandai ' + st.label.toLowerCase() + '" title="' + st.label + '" aria-pressed="' + isActive + '" onclick="window.adindaWorkspace.setAttendanceStatus(' + s.id + ', \'' + st.value + '\', this)"><i class="bi ' + st.icon + '" aria-hidden="true"></i></button>';
      }).join('');

      return '<div class="siswa-card border rounded p-3 mb-2 d-flex align-items-center justify-content-between gap-2" style="background: #fff; border-color: var(--border-color);"><div class="flex-grow-1 min-w-0"><div class="d-flex align-items-center gap-2"><div class="risk-avatar" style="width:36px;height:36px;font-size:0.85rem;">' + s.nama.charAt(0).toUpperCase() + '</div><div class="flex-grow-1 min-w-0"><strong class="d-block text-main">' + escapeHtml(s.nama) + '</strong><span class="small text-muted">NIS: ' + escapeHtml(s.nis || '-') + '</span></div></div></div><div class="d-flex gap-1">' + statusBtns + '</div><input type="hidden" class="attendance-input" data-siswa="' + s.id + '" value="hadir"></div>';
    }).join('');

    console.log('[renderAbsenStudents] Setting innerHTML, length:', html.length, 'chars');
    container.innerHTML = html;

    state.attendanceMap = {};
    students.forEach(function (s) { state.attendanceMap[s.id] = 'hadir'; });
    
    console.log('[renderAbsenStudents] attendanceMap initialized with', Object.keys(state.attendanceMap).length, 'entries');
    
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
      var siswaId = btn.getAttribute('data-siswa');
      var status = state.attendanceMap[siswaId];
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-status') === status));
      var btnType = status === 'hadir' ? 'success' : status === 'izin' ? 'warning' : 'danger';
      if (status === 'hadir') {
        btn.classList.add('btn-success');
        btn.classList.remove('btn-outline-success');
      } else {
        var bStatus = btn.getAttribute('data-status');
        var bType = bStatus === 'hadir' ? 'success' : bStatus === 'izin' ? 'warning' : 'danger';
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
    if (!state.selectedClassId || !state.students || state.students.length === 0) return;

    var kelas = state.classes.find(function (c) { return c.id == state.selectedClassId; });
    if (!kelas) {
      showToast('Data kelas tidak ditemukan', 'error');
      return;
    }

    var mataPelajaran = $('#mata-pelajaran').value.trim();
    var jamSelesai = $('#jam-selesai').value;
    var materi = $('#materi').value.trim();
    var catatan = $('#catatan-kelas').value.trim();
    var fotoKegiatan = $('#photo-preview').src || null;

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
    btn.innerHTML = '<i class="bi bi-spinner bi-spin me-2"></i>Mengirim...';
    btn.disabled = true;

    try {
      await apiFetch('/absen', {
        method: 'POST',
        body: JSON.stringify({
          kelas_id: state.selectedClassId,
          siswa_list: siswaList,
          jurnal_data: jurnalData,
        }),
      });

      showToast('Absensi & jurnal berhasil dikirim', 'success');

      $('#mata-pelajaran').value = '';
      $('#jam-selesai').value = '';
      $('#materi').value = '';
      $('#catatan-kelas').value = '';
      $('#photo-preview').classList.add('d-none');
      $('#camera-placeholder').classList.remove('d-none');

      state.students.forEach(function (s) { state.attendanceMap[s.id] = 'hadir'; });
      updateSubmitButton();
      updateLiveSummary();

      if (state.attendanceHistoryLoaded) {
        state.attendanceHistoryLoaded = false;
        await loadRiwayatAbsen();
      }
      await loadWorkspace();

    } catch (err) {
      console.error('[submitAbsen] Error:', err);
      showToast('Gagal mengirim absensi: ' + escapeHtml(err.message), 'error');
    } finally {
      state.isSubmitting = false;
      btn.innerHTML = originalHtml;
      btn.disabled = false;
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
      showSection('nilai-section', false);
      return;
    }

    state.selectedClassId = kelasId;
    state.unsavedChanges = false;

    var kelas = state.classes.find(function (c) { return c.id == kelasId; });
    if (!kelas) return;

    showSection('nilai-section', true);
    $('#nilai-students-state').classList.add('d-none');

    try {
      var students = await apiFetch('/kelas/' + kelasId + '/siswa');
      state.students = students;
      renderNilaiTable(students, kelas);
    } catch (err) {
      console.error('[onClassSelectNilai] Error:', err);
      showToast('Gagal memuat daftar siswa', 'error');
    }
  }

  function renderNilaiTable(students, kelas) {
    var container = $('#siswa-list-nilai');
    if (!container) return;

    if (!students || students.length === 0) {
      showEmpty(container, 'bi-people', 'Belum ada siswa', 'Kelas ' + escapeHtml(kelas.nama || '-') + ' belum memiliki siswa terdaftar.', null);
      return;
    }

    loadNilaiForClass(kelas.id).then(function (existingNilai) {
      var nilaiMap = {};
      existingNilai.forEach(function (n) { nilaiMap[n.siswa_id] = n.nilai; });

      var html = students.map(function (s) {
        var existingValue = nilaiMap[s.id] !== undefined ? nilaiMap[s.id] : '';
        return '<tr><td><div class="d-flex align-items-center gap-2"><div class="risk-avatar" style="width:32px;height:32px;font-size:0.75rem;">' + s.nama.charAt(0).toUpperCase() + '</div><div><strong class="d-block text-main small">' + escapeHtml(s.nama) + '</strong><span class="text-muted small">NIS: ' + escapeHtml(s.nis || '-') + '</span></div></div></td><td class="text-muted small">' + escapeHtml(s.nis || '-') + '</td><td><input type="number" class="form-control form-control-sm nilai-input text-center" min="0" max="100" value="' + escapeHtml(existingValue) + '" data-siswa="' + s.id + '" oninput="window.adindaWorkspace.onNilaiChange(' + s.id + ', this.value)" placeholder="0-100"></td></tr>';
      }).join('');

      container.innerHTML = html;
      showSection('nilai-table-wrap', true);
    });
  }

  async function loadNilaiForClass(kelasId) {
    try {
      var allNilai = await apiFetch('/riwayat-nilai');
      return allNilai.filter(function (n) { return n.kelas_id == kelasId; });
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
  }

  async function submitNilai() {
    if (state.isSubmitting) return;
    if (!state.selectedClassId) return;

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
    btn.innerHTML = '<i class="bi bi-spinner bi-spin me-2"></i>Menyimpan...';
    btn.disabled = true;

    try {
      await apiFetch('/nilai', {
        method: 'POST',
        body: JSON.stringify({
          kelas_id: state.selectedClassId,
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
      await Promise.all([loadRiwayatNilai(), loadWorkspace()]);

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

  window.addEventListener('beforeunload', function (e) {
    if (state.unsavedChanges) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // ============================================================
  // Siswa Berisiko AI View (View 4)
  // ============================================================
  async function loadClassesForPola() {
    await loadClassesForSelect('#kelas-select-pola-guru', '-- Pilih kelas mengajar --');
  }

  async function analisisPola() {
    var select = $('#kelas-select-pola-guru');
    var weeksSelect = $('#filter-weeks-guru');
    var filterSelect = $('#filter-risiko-guru');

    if (!select.value) {
      showToast('Pilih kelas terlebih dahulu', 'error');
      return;
    }

    var kelasId = select.value;
    var weeks = parseInt(weeksSelect.value) || 4;
    var filterRisiko = filterSelect.value;

    var btn = $('#btn-analisis-guru');
    var originalHtml = btn.innerHTML;
    btn.innerHTML = '<i class="bi bi-spinner bi-spin me-2"></i>Menganalisis...';
    btn.disabled = true;

    showSection('guru-pola-content', true);
    $('#stats-grid-pola-guru').classList.add('d-none');

    try {
      try {
        var result = await apiFetch('/kelas/' + kelasId + '/analisis?weeks=' + weeks, { method: 'GET' });
        renderPolaResults(result, filterRisiko);
      } catch (err) {
        showEmpty('guru-pola-content', 'bi-shield-exclamation', 'Analisis belum tersedia', 'Endpoint analisis kelas belum tersedia di backend. Silakan hubungi admin untuk menambahkan fitur analisis pola kelas.', null);
      }
    } catch (err) {
      console.error('[analisisPola] Error:', err);
      showToast('Gagal menjalankan analisis: ' + escapeHtml(err.message), 'error');
    } finally {
      btn.innerHTML = originalHtml;
      btn.disabled = false;
    }
  }

  $('#btn-analisis-guru')?.addEventListener('click', analisisPola);

  function renderPolaResults(data, filterRisiko) {
    var container = $('#guru-pola-content');
    var statsGrid = $('#stats-grid-pola-guru');

    if (!data || !data.siswa || data.siswa.length === 0) {
      showEmpty(container, 'bi-shield-check', 'Belum ada data siswa', 'Tidak ditemukan siswa dalam rentang waktu yang dipilih.', null);
      statsGrid.classList.add('d-none');
      return;
    }

    var filtered = data.siswa;
    if (filterRisiko === 'TINGGI') filtered = filtered.filter(function (s) { return s.tingkat_risiko === 'TINGGI'; });
    else if (filterRisiko === 'SEDANG') filtered = filtered.filter(function (s) { return s.tingkat_risiko === 'SEDANG'; });
    else if (filterRisiko === 'AMAN') filtered = filtered.filter(function (s) { return s.tingkat_risiko === 'AMAN'; });
    else if (filterRisiko === 'BERISIKO') filtered = filtered.filter(function (s) { return s.tingkat_risiko === 'TINGGI' || s.tingkat_risiko === 'SEDANG'; });

    var total = data.siswa.length;
    var tinggi = data.siswa.filter(function (s) { return s.tingkat_risiko === 'TINGGI'; }).length;
    var sedang = data.siswa.filter(function (s) { return s.tingkat_risiko === 'SEDANG'; }).length;
    var aman = data.siswa.filter(function (s) { return s.tingkat_risiko === 'AMAN'; }).length;

    $('#stat-guru-pola-total').textContent = total;
    $('#stat-guru-pola-tinggi').textContent = tinggi;
    $('#stat-guru-pola-sedang').textContent = sedang;
    $('#stat-guru-pola-aman').textContent = aman;
    statsGrid.classList.remove('d-none');

    var html = filtered.map(function (s) {
      var riskClass = s.tingkat_risiko === 'TINGGI' ? 'tinggi' : s.tingkat_risiko === 'SEDANG' ? 'sedang' : 'aman';
      var riskLabel = s.tingkat_risiko === 'TINGGI' ? 'Risiko Tinggi' : s.tingkat_risiko === 'SEDANG' ? 'Risiko Sedang' : 'Aman';
      var riskColor = s.tingkat_risiko === 'TINGGI' ? '#ef4444' : s.tingkat_risiko === 'SEDANG' ? '#f59e0b' : '#10b981';

      var polaBadges = (s.pola_terdeteksi || []).map(function (p) {
        return '<span class="risk-tag muted">' + escapeHtml(p) + '</span>';
      }).join('');

      return '<div class="risk-card ' + riskClass + '" style="border-left-color: ' + riskColor + ';"><div class="risk-card-top"><div class="risk-who"><div class="risk-avatar" style="background: rgba(16, 185, 129, 0.1); color: ' + riskColor + ';">' + s.nama.charAt(0).toUpperCase() + '</div><div class="risk-identity"><h6>' + escapeHtml(s.nama) + '</h6><span>NIS: ' + escapeHtml(s.nis || '-') + ' \u00b7 ' + escapeHtml(data.kelas ? data.kelas.nama : '-') + '</span></div></div><div class="risk-pill ' + riskClass + '"><b>' + escapeHtml(riskLabel) + '</b><br><small>Skor: ' + (s.skor_risiko || 0) + '</small></div></div><div class="risk-metrics"><div class="risk-metric"><strong class="' + (s.persentase_hadir < 75 ? 'is-bad' : 'is-good') + '">' + (s.persentase_hadir || 0) + '%</strong><span>Kehadiran</span></div><div class="risk-metric"><strong class="' + (s.total_alpa > 0 ? 'is-bad' : 'is-good') + '">' + (s.total_alpa || 0) + '</strong><span>Alpa</span></div><div class="risk-metric"><strong class="' + (s.streak_alpa > 0 ? 'is-bad' : 'is-good') + '">' + (s.streak_alpa || 0) + '</strong><span>Streak Alpa</span></div></div>' + (polaBadges ? '<div class="risk-tags mt-2">' + polaBadges + '</div>' : '') + '<div class="risk-card-foot mt-2"><p class="risk-summary">' + escapeHtml(s.ringkasan_naratif || '-') + '</p><button type="button" class="btn btn-outline btn-sm risk-detail-btn" onclick="window.adindaWorkspace.viewPolaDetail(' + s.siswa_id + ')">Lihat Detail</button></div></div>';
    }).join('');

    container.innerHTML = html;
    showSection(container, true);
  }

  function viewPolaDetail(siswaId) {
    showToast('Fitur detail siswa akan segera tersedia', 'info');
  }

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
    await loadClassesForNilai();
    loadRiwayatNilai();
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
      loadClassesForNilai();
      loadRiwayatNilai();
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
    loadWorkspace();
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

    try {
      var result = await apiFetch('/jurnal/preview-analisis', {
        method: 'POST',
        body: JSON.stringify({ materi: materi, mata_pelajaran: mapel, catatan: catatan }),
      });

      var feedback = $('#richness-feedback');
      feedback.classList.remove('d-none');
      feedback.innerHTML = '<div class="alert alert-info border-0"><strong>Evaluasi Jurnal:</strong> ' + (result.richness && result.richness.level ? result.richness.level : '-') + '<br>' + (result.tips || '') + '</div>';
    } catch (err) {
      console.error('[preview-richness] Error:', err);
    }
  });

  // ============================================================
  // Riwayat Absensi
  // ============================================================
  async function loadRiwayatAbsen() {
    if (state.attendanceHistoryLoaded) return;
    showLoading('riwayat-absen-state', 'Memuat riwayat absensi dan jurnal...');
    showSection('riwayat-absen-table-wrap', false);

    try {
      var data = await apiFetch('/riwayat');
      var tbody = $('#riwayat-absen-tbody');
      if (!tbody) return;

      if (!data || data.length === 0) {
        showEmpty('riwayat-absen-state', 'bi-clock-history', 'Belum ada riwayat', 'Riwayat absensi dan jurnal akan muncul di sini.');
        state.attendanceHistoryLoaded = true;
        return;
      }

      var html = data.map(function (j) {
        var absensis = j.Absensis || [];
        var hadir = absensis.filter(function (a) { return a.status === 'hadir'; }).length;
        var izin = absensis.filter(function (a) { return a.status === 'izin'; }).length;
        var alpha = absensis.filter(function (a) { return a.status === 'tanpa_ket'; }).length;

        return '<tr><td>' + formatDateWIB(j.createdAt) + '</td><td>' + escapeHtml(j.Kelas ? j.Kelas.nama : '-') + '</td><td>' + escapeHtml(j.mata_pelajaran || '-') + '</td><td class="text-center"><span class="badge bg-success">' + hadir + '</span></td><td class="text-center"><span class="badge bg-warning">' + izin + '</span></td><td class="text-center"><span class="badge bg-danger">' + alpha + '</span></td><td><span class="badge ' + (j.status_masuk === 'terlambat' ? 'bg-warning' : 'bg-success') + '">' + (j.status_masuk === 'terlambat' ? 'Terlambat' : 'Tepat Waktu') + '</span></td><td class="text-center"><button type="button" class="btn btn-outline btn-sm" aria-label="Lihat analisis jurnal" title="Lihat analisis jurnal" onclick="window.adindaWorkspace.openJIM(' + j.id + ')"><i class="bi bi-cpu" aria-hidden="true"></i></button></td></tr>';
      }).join('');

      tbody.innerHTML = html;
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

  function openJIM(jurnalId) {
    var modal = new bootstrap.Modal($('#modalJournalAnalysis'));
    modal.show();
    $('#modal-jim-loading').classList.remove('d-none');
    $('#modal-jim-content').classList.add('d-none');

    apiFetch('/jurnal/' + jurnalId + '/analisis')
      .then(function (result) {
        $('#modal-jim-loading').classList.add('d-none');
        $('#modal-jim-content').classList.remove('d-none');
      })
      .catch(function (err) {
        $('#modal-jim-loading').classList.add('d-none');
        showToast('Gagal memuat analisis jurnal', 'error');
      });
  }

  // ============================================================
  // Riwayat Nilai
  // ============================================================
  async function loadRiwayatNilai() {
    if (state.gradeHistoryLoaded) return;
    showLoading('riwayat-nilai-state', 'Memuat riwayat nilai...');
    showSection('riwayat-nilai-table-wrap', false);

    try {
      var data = await apiFetch('/riwayat-nilai');
      var tbody = $('#riwayat-nilai-tbody');
      if (!tbody) return;

      if (!data || data.length === 0) {
        showEmpty('riwayat-nilai-state', 'bi-journal-text', 'Belum ada riwayat nilai', 'Nilai yang Anda simpan akan muncul di sini.');
        state.gradeHistoryLoaded = true;
        return;
      }

      var html = data.map(function (n) {
        return '<tr><td>' + formatDateWIB(n.createdAt) + '</td><td>' + escapeHtml(n.Siswa ? n.Siswa.nama : '-') + '</td><td>' + escapeHtml(n.Kelas ? n.Kelas.nama : '-') + '</td><td>' + escapeHtml(n.mata_pelajaran || '-') + '</td><td>' + escapeHtml(n.keterangan || '-') + '</td><td class="text-end"><strong>' + n.nilai + '</strong></td></tr>';
      }).join('');

      tbody.innerHTML = html;
      showSection('riwayat-nilai-state', false);
      showSection('riwayat-nilai-table-wrap', true);
      state.gradeHistoryLoaded = true;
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
        bootstrap.Modal.getOrCreateInstance(profileModalEl).show();
      };

      if (accountModalEl?.classList.contains('show')) {
        accountModalEl.addEventListener('hidden.bs.modal', showProfile, { once: true });
        bootstrap.Modal.getOrCreateInstance(accountModalEl).hide();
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

        selectedPhoto = null;
        photoInput.value = '';
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = null;
        showToast('Foto profil berhasil diperbarui', 'success');
        bootstrap.Modal.getOrCreateInstance(profileModalEl).hide();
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

    ['sidebar-logout-btn', 'modal-logout-btn'].forEach(function (id) {
      $('#' + id)?.addEventListener('click', function () {
        window.AuthUtils.redirectToLogin('login.html');
      });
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
    
    loadWorkspace();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.adindaWorkspace = {
    refreshWorkspace: loadWorkspace,
    openAbsen: openAbsen,
    openNilai: openNilai,
    setAttendanceStatus: setAttendanceStatus,
    handleReminderAction: handleReminderAction,
    viewPolaDetail: viewPolaDetail,
    openJIM: openJIM,
    analisisPola: analisisPola,
    refreshAttendanceHistory: refreshAttendanceHistory,
    refreshGradeHistory: refreshGradeHistory,
    loadClassesForSelect: function (id) { loadClassesForSelect(id); },
  };

})();
