const express = require("express");
const { Op, col, fn } = require("sequelize");
const { authMiddleware, staffOnly } = require("../middleware/auth");
const {
  Kelas,
  Siswa,
  Jurnal,
  Absensi,
  GuruKelas,
  Guru,
  sequelize,
  Nilai,
} = require("../models");
const router = express.Router();
router.use(authMiddleware, staffOnly);
const { TTLCache } = require("../utils/aiClient");

const workspaceCache = new TTLCache(100);
const guruKelasListCache = new TTLCache(100);

function invalidateGuruCaches(guruId) {
  if (guruId) {
    workspaceCache.clearPrefix(`ws:${guruId}:`);
    guruKelasListCache.delete(`kelas:${guruId}`);
  }
}

function clearAllGuruCaches() {
  workspaceCache.clearPrefix("");
  guruKelasListCache.clearPrefix("");
}
const {
  analyzeClassAttendancePatterns,
  clearPatternAnalysisCache,
} = require("../utils/attendancePatternAI");
const {
  sendWhatsAppMessage,
  normalizePhoneNumber,
  getWaStatus,
} = require("../utils/whatsapp");
const { recordJurnalAnalysisLog } = require("../utils/jimAnalysisLogger");

/**
 * Helper untuk memeriksa apakah guru memiliki akses ke kelas tertentu.
 * Jika memiliki penugasan di GuruKelas, hanya kelas tersebut yang diizinkan.
 * Guru tanpa penugasan mendapat fallback semua kelas, sedangkan admin
 * yang mengajar wajib memiliki penugasan GuruKelas untuk membuka Panel Guru.
 */
async function canGuruAccessKelas(guruId, kelasId, userRole = "guru") {
  const totalAssigned = await GuruKelas.count({ where: { guru_id: guruId } });
  if (totalAssigned === 0) return userRole !== "admin";
  const match = await GuruKelas.findOne({
    where: { guru_id: guruId, kelas_id: kelasId },
    attributes: ["id"],
  });
  return Boolean(match);
}

function buildJurnalInfo(jurnal) {
  if (!jurnal) return null;
  return {
    id: jurnal.id,
    tanggal: jurnal.tanggal,
    jam_mulai: jurnal.jam_mulai ? String(jurnal.jam_mulai).slice(0, 5) : "-",
    jam_selesai: jurnal.jam_selesai ? String(jurnal.jam_selesai).slice(0, 5) : "-",
    guru: jurnal.Guru ? jurnal.Guru.nama : "-",
    mapel: jurnal.mata_pelajaran || "-",
    kelas: jurnal.Kelas ? jurnal.Kelas.nama : "-",
    materi: jurnal.materi || "-",
    catatan: jurnal.catatan || "",
    status_masuk: jurnal.status_masuk || "tepat_waktu",
  };
}

const getJakartaDateString = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const getJakartaTime = () =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());

const getMinutesSinceMidnight = (time) => {
  const [hours, minutes] = String(time).split(":").map(Number);
  return hours * 60 + minutes;
};

const isValidTime = (time) =>
  typeof time === "string" &&
  /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time);

// Get semua kelas (fallback ke semua kelas untuk guru tanpa penugasan; admin hanya kelas yang ditugaskan)
router.get("/kelas", authMiddleware, async (req, res) => {
  try {
    const guruId = req.user.id;
    const force = req.query.refresh === "true" || req.query.force === "true";
    const cacheKey = `kelas:${guruId}`;
    if (!force) {
      const cached = guruKelasListCache.get(cacheKey);
      if (cached) return res.json(cached);
    }

    const [guru, guruKelas, allKelas] = await Promise.all([
      Guru.findByPk(guruId, { attributes: ["id", "mapel", "jam_mulai"], raw: true }),
      GuruKelas.findAll({
        where: { guru_id: guruId },
        attributes: ["kelas_id", "mata_pelajaran", "jam_mulai"],
        raw: true,
      }),
      Kelas.findAll({
        attributes: ["id", "nama", "tingkat", "tahun_ajaran"],
        order: [["nama", "ASC"]],
        raw: true,
      }),
    ]);

    const defaultMapel = guru ? guru.mapel : null;

    // Create maps of kelas_id -> per-class settings
    const mapelMap = {};
    const jamMulaiMap = {};
    const assignedSet = new Set();
    guruKelas.forEach((gk) => {
      assignedSet.add(gk.kelas_id);
      if (gk.mata_pelajaran) {
        mapelMap[gk.kelas_id] = gk.mata_pelajaran;
      }
      if (gk.jam_mulai) {
        jamMulaiMap[gk.kelas_id] = gk.jam_mulai;
      }
    });

    // Admin yang mengajar hanya melihat kelas dari penugasan GuruKelas miliknya.
    const visibleKelas = req.user.role === "admin"
      ? allKelas.filter((kelas) => assignedSet.has(kelas.id))
      : allKelas;

    // Format response - include mata_pelajaran from GuruKelas or default, prioritize assigned classes
    const kelasData = visibleKelas
      .map((kelas) => ({
        id: kelas.id,
        nama: kelas.nama,
        tingkat: kelas.tingkat,
        tahun_ajaran: kelas.tahun_ajaran,
        mata_pelajaran: mapelMap[kelas.id] || defaultMapel,
        jam_mulai: jamMulaiMap[kelas.id] || guru?.jam_mulai || null,
        is_assigned: assignedSet.has(kelas.id),
      }))
      .sort((a, b) => Number(b.is_assigned) - Number(a.is_assigned));

    guruKelasListCache.set(cacheKey, kelasData, 60 * 1000);
    res.json(kelasData);
  } catch (error) {
    console.error("[GET /api/guru/kelas] Error:", error);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// Ringkasan workspace guru (jadwal/penugasan hari ini, progres, nilai, dan aktivitas terbaru)
router.get("/workspace", authMiddleware, async (req, res) => {
  try {
    const guruId = req.user.id;
    const force = req.query.refresh === "true" || req.query.force === "true";
    const jakartaDate = getJakartaDateString();
    const nowTime = getJakartaTime();
    const cacheKey = `ws:${guruId}:${jakartaDate}`;

    if (!force) {
      const cachedWs = workspaceCache.get(cacheKey);
      if (cachedWs) {
        return res.json({
          ...cachedWs,
          server_time_wib: nowTime,
          server_date_wib: jakartaDate,
          cached: true,
        });
      }
    }

    const startOfToday = new Date(`${jakartaDate}T00:00:00+07:00`);
    const endOfToday = new Date(`${jakartaDate}T23:59:59.999+07:00`);
    const nowMinutes = getMinutesSinceMidnight(nowTime);

    const [guru, guruKelasList, todayJurnals, recentJurnals, recentNilai] = await Promise.all([
      Guru.findByPk(guruId, {
        attributes: ["id", "nama", "nip", "mapel", "jam_mulai", "role", "foto"],
        raw: true,
      }),
      GuruKelas.findAll({
        where: { guru_id: guruId },
        attributes: ["id", "kelas_id", "mata_pelajaran", "jam_mulai"],
        include: [
          {
            model: Kelas,
            as: "Kelas",
            attributes: ["id", "nama", "tingkat", "tahun_ajaran"],
          },
        ],
        order: [["jam_mulai", "ASC"]],
        raw: true,
        nest: true,
      }),
      // Penting: pilih attributes eksplisit agar tidak menarik kolom LONGTEXT foto_kegiatan & ai_analisis
      Jurnal.findAll({
        where: {
          guru_id: guruId,
          tanggal: { [Op.between]: [startOfToday, endOfToday] },
        },
        attributes: ["id", "kelas_id", "jam_mulai", "jam_selesai", "mata_pelajaran", "materi", "status_masuk", "catatan", "tanggal", "createdAt"],
        include: [
          { model: Kelas, as: "Kelas", attributes: ["id", "nama"] },
        ],
        order: [["createdAt", "DESC"]],
        raw: true,
        nest: true,
      }),
      Jurnal.findAll({
        where: { guru_id: guruId },
        attributes: [
          "id",
          "kelas_id",
          "mata_pelajaran",
          "materi",
          "tanggal",
          "jam_mulai",
          "jam_selesai",
          "status_masuk",
          "createdAt",
        ],
        include: [{ model: Kelas, as: "Kelas", attributes: ["id", "nama"] }],
        order: [["createdAt", "DESC"]],
        limit: 8,
        raw: true,
        nest: true,
      }),
      Nilai.findAll({
        where: { guru_id: guruId },
        attributes: ["id", "kelas_id", "siswa_id", "mata_pelajaran", "nilai", "tanggal", "createdAt"],
        include: [
          { model: Siswa, as: "Siswa", attributes: ["id", "nama"] },
          { model: Kelas, as: "Kelas", attributes: ["id", "nama"] },
        ],
        order: [["createdAt", "DESC"]],
        limit: 8,
        raw: true,
        nest: true,
      }),
    ]);

    if (!guru) {
      return res.status(404).json({ error: "Data guru tidak ditemukan." });
    }

    // Guru tanpa penugasan GuruKelas tetap harus melihat data: fallback ke seluruh kelas
    // (konsisten dengan endpoint /kelas) agar dashboard tidak tampil kosong.
    // Admin yang mengajar tidak memakai fallback agar akses mengikuti penugasan GuruKelas.
    let usingFallbackClasses = false;
    const isAdmin = req.user.role === "admin" || guru.role === "admin";
    if (guruKelasList.length === 0 && !isAdmin) {
      usingFallbackClasses = true;
      const allKelas = await Kelas.findAll({
        attributes: ["id", "nama", "tingkat", "tahun_ajaran"],
        order: [["nama", "ASC"]],
        raw: true,
      });
      guruKelasList = allKelas.map((kelas) => ({
        id: null,
        kelas_id: kelas.id,
        mata_pelajaran: guru.mapel || null,
        jam_mulai: guru.jam_mulai || null,
        Kelas: kelas,
      }));
    }

    const assignedKelasIds = [...new Set(guruKelasList.map((gk) => gk.kelas_id).filter(Boolean))];
    const todayJurnalIds = todayJurnals.map((j) => j.id);
    const recentJurnalIds = recentJurnals.map((j) => j.id);
    const recentSummaryMap = {};
    const studentCountByKelas = {};
    let gradeProgressRows = [];
    let todayStatusCounts = [];

    const secondaryQueries = [];
    if (assignedKelasIds.length > 0) {
      secondaryQueries.push(
        Siswa.findAll({
          where: {
            kelas_id: { [Op.in]: assignedKelasIds },
            status: { [Op.ne]: "nonaktif" },
          },
          attributes: ["kelas_id", [fn("COUNT", col("id")), "student_count"]],
          group: ["kelas_id"],
          raw: true,
        }).then((rows) => {
          rows.forEach((row) => {
            studentCountByKelas[row.kelas_id] = Number(row.student_count) || 0;
          });
        }),
        Nilai.findAll({
          where: {
            guru_id: guruId,
            kelas_id: { [Op.in]: assignedKelasIds },
          },
          attributes: [
            "kelas_id",
            "mata_pelajaran",
            [fn("COUNT", fn("DISTINCT", col("siswa_id"))), "graded_students"],
            [fn("COUNT", col("id")), "total_entries"],
          ],
          group: ["kelas_id", "mata_pelajaran"],
          raw: true,
        }).then((rows) => {
          gradeProgressRows = rows;
        }),
      );
    }
    if (todayJurnalIds.length > 0) {
      secondaryQueries.push(
        Absensi.findAll({
          where: { jurnal_id: { [Op.in]: todayJurnalIds } },
          attributes: ["status", [fn("COUNT", col("id")), "cnt"]],
          group: ["status"],
          raw: true,
        }).then((rows) => {
          todayStatusCounts = rows;
        }),
      );
    }
    if (recentJurnalIds.length > 0) {
      secondaryQueries.push(
        Absensi.findAll({
          where: { jurnal_id: { [Op.in]: recentJurnalIds } },
          attributes: ["jurnal_id", "status", [fn("COUNT", col("id")), "cnt"]],
          group: ["jurnal_id", "status"],
          raw: true,
        }).then((rows) => {
          rows.forEach((row) => {
            if (!recentSummaryMap[row.jurnal_id]) {
              recentSummaryMap[row.jurnal_id] = { hadir: 0, izin: 0, tanpa_ket: 0 };
            }
            const cnt = Number(row.cnt) || 0;
            if (row.status === "hadir") recentSummaryMap[row.jurnal_id].hadir = cnt;
            else if (row.status === "izin") recentSummaryMap[row.jurnal_id].izin = cnt;
            else if (row.status === "tanpa_ket") recentSummaryMap[row.jurnal_id].tanpa_ket = cnt;
          });
        }),
      );
    }
    if (secondaryQueries.length > 0) {
      await Promise.all(secondaryQueries);
    }

    const todayJurnalByKelas = {};
    todayJurnals.forEach((j) => {
      if (!todayJurnalByKelas[j.kelas_id]) {
        todayJurnalByKelas[j.kelas_id] = j;
      }
    });

    const nilaiProgressByKelasMapel = {};
    gradeProgressRows.forEach((row) => {
      const key = `${row.kelas_id}::${(row.mata_pelajaran || "").toLowerCase()}`;
      nilaiProgressByKelasMapel[key] = {
        graded_students: Number(row.graded_students) || 0,
        total_entries: Number(row.total_entries) || 0,
      };
    });

    const assignedClasses = guruKelasList.map((gk) => {
      const kelasObj = gk.Kelas || {};
      const kelasId = gk.kelas_id;
      const mapel = gk.mata_pelajaran || guru.mapel || "-";
      const jamMulai = gk.jam_mulai || guru.jam_mulai || null;
      const studentCount = studentCountByKelas[kelasId] || 0;
      const todayJurnal = todayJurnalByKelas[kelasId] || null;

      let scheduleStatus = "belum_diatur";
      let scheduleLabel = "Jam belum diatur";
      if (todayJurnal) {
        scheduleStatus = "selesai";
        scheduleLabel = "Selesai";
      } else if (jamMulai) {
        const startMins = getMinutesSinceMidnight(jamMulai);
        if (nowMinutes >= startMins) {
          scheduleStatus = "berlangsung";
          scheduleLabel = "Sedang berlangsung";
        } else {
          scheduleStatus = "akan_berlangsung";
          scheduleLabel = "Akan berlangsung";
        }
      }

      const gradeKey = `${kelasId}::${mapel.toLowerCase()}`;
      const gradeProgress = nilaiProgressByKelasMapel[gradeKey] || {};
      const gradedStudents = gradeProgress.graded_students || 0;

      return {
        kelas_id: kelasId,
        kelas_nama: kelasObj.nama || "-",
        tingkat: kelasObj.tingkat || "-",
        tahun_ajaran: kelasObj.tahun_ajaran || "-",
        mata_pelajaran: mapel,
        jam_mulai: jamMulai ? String(jamMulai).slice(0, 5) : null,
        student_count: studentCount,
        status: scheduleStatus,
        status_label: scheduleLabel,
        today_jurnal: todayJurnal
          ? {
              id: todayJurnal.id,
              jam_mulai: String(todayJurnal.jam_mulai || "").slice(0, 5),
              jam_selesai: String(todayJurnal.jam_selesai || "").slice(0, 5),
              materi: todayJurnal.materi,
              status_masuk: todayJurnal.status_masuk,
              has_catatan: Boolean(todayJurnal.catatan && todayJurnal.catatan.trim().length > 0),
            }
          : null,
        grade_progress: {
          graded_students: gradedStudents,
          total_students: studentCount,
          ungraded_students: Math.max(0, studentCount - gradedStudents),
          total_entries: gradeProgress.total_entries || 0,
        },
      };
    });

    // Hitung total siswa unik diampu
    const totalSiswaDiampu = assignedKelasIds.reduce(
      (sum, kId) => sum + (studentCountByKelas[kId] || 0),
      0,
    );

    const attendanceToday = { hadir: 0, izin: 0, tanpa_ket: 0, total: 0 };
    todayStatusCounts.forEach((row) => {
      const cnt = Number(row.cnt) || 0;
      if (row.status === "hadir") attendanceToday.hadir += cnt;
      else if (row.status === "izin") attendanceToday.izin += cnt;
      else if (row.status === "tanpa_ket") attendanceToday.tanpa_ket += cnt;
      attendanceToday.total += cnt;
    });

    const absenSelesai = assignedClasses.filter((c) => c.status === "selesai").length;
    const absenBelumSelesai = assignedClasses.length - absenSelesai;
    const jurnalPerluRefleksi = todayJurnals.filter(
      (j) => !j.catatan || j.catatan.trim().length < 20,
    ).length;

    const reminders = [];
    if (!guru.jam_mulai && assignedClasses.every((c) => !c.jam_mulai)) {
      reminders.push({
        type: "warning",
        title: "Jam wajib masuk belum diatur",
        detail: "Hubungi admin sekolah untuk mengatur jam wajib masuk sebelum mengirim absensi.",
        action: null,
      });
    }

    assignedClasses
      .filter((c) => c.status !== "selesai")
      .forEach((c) => {
        reminders.push({
          type: c.status === "berlangsung" ? "warning" : "info",
          title: `${c.kelas_nama} belum diabsen hari ini`,
          detail: `${c.mata_pelajaran}${c.jam_mulai ? ` · Jadwal mulai ${c.jam_mulai} WIB` : ""}`,
          action: { type: "open_absen", kelas_id: c.kelas_id },
        });
      });

    todayJurnals
      .filter((j) => !j.catatan || j.catatan.trim().length < 20)
      .forEach((j) => {
        reminders.push({
          type: "info",
          title: `Refleksi jurnal ${(j.Kelas && j.Kelas.nama) || ""} masih singkat`,
          detail: `Materi "${j.materi}". Buka analisis AI untuk melihat panduan refleksi dan ide aktivitas kelas.`,
          action: { type: "open_jim", jurnal_id: j.id },
        });
      });

    const activityFromJurnal = recentJurnals.map((j) => ({
      id: `jurnal-${j.id}`,
      type: "absen_jurnal",
      title: `Absensi & jurnal ${(j.Kelas && j.Kelas.nama) || "-"}`,
      detail: `${j.mata_pelajaran} · ${j.materi}`,
      timestamp: j.createdAt || j.tanggal,
      jurnal_id: j.id,
    }));

    const activityFromNilai = recentNilai.map((n) => ({
      id: `nilai-${n.id}`,
      type: "nilai",
      title: `Input nilai ${(n.Kelas && n.Kelas.nama) || "-"}`,
      detail: `${(n.Siswa && n.Siswa.nama) || "Siswa"} · ${n.mata_pelajaran} (${n.nilai})`,
      timestamp: n.createdAt || n.tanggal,
    }));

    const recentActivity = [...activityFromJurnal, ...activityFromNilai]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 8);

    // Riwayat absensi terakhir (untuk panel "Riwayat Absensi" di dashboard guru)
    const recentAttendance = recentJurnals.map((j) => ({
      id: j.id,
      tanggal: j.tanggal || j.createdAt,
      kelas_id: j.kelas_id,
      kelas_nama: (j.Kelas && j.Kelas.nama) || "-",
      mata_pelajaran: j.mata_pelajaran || "-",
      materi: j.materi || "-",
      jam_mulai: j.jam_mulai ? String(j.jam_mulai).slice(0, 5) : null,
      jam_selesai: j.jam_selesai ? String(j.jam_selesai).slice(0, 5) : null,
      status_masuk: j.status_masuk || "tepat_waktu",
      absensi_summary: recentSummaryMap[j.id] || { hadir: 0, izin: 0, tanpa_ket: 0 },
    }));

    const wsPayload = {
      success: true,
      server_time_wib: nowTime,
      server_date_wib: jakartaDate,
      guru,
      stats: {
        total_kelas_diampu: assignedClasses.length,
        total_siswa_diampu: totalSiswaDiampu,
        absen_selesai_hari_ini: absenSelesai,
        absen_belum_selesai: absenBelumSelesai,
        total_jurnal_hari_ini: todayJurnals.length,
        jurnal_perlu_refleksi: jurnalPerluRefleksi,
        kehadiran_hari_ini: attendanceToday,
      },
      assigned_classes: assignedClasses,
      reminders,
      recent_activity: recentActivity,
      recent_attendance: recentAttendance,
      using_fallback_classes: usingFallbackClasses,
      schema_capabilities: {
        has_hari_jadwal: false,
        has_ruang_kelas: false,
        has_pengumuman: false,
      },
    };

    workspaceCache.set(cacheKey, wsPayload, 15 * 1000);
    res.json({ ...wsPayload, cached: false });
  } catch (error) {
    console.error("[GET /api/guru/workspace] Error:", error);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// Get settings guru (jam_mulai)
router.get("/settings", authMiddleware, async (req, res) => {
  try {
    const { Guru } = require("../models");
    const guru = await Guru.findByPk(req.user.id, {
      attributes: ["id", "nama", "nip", "mapel", "jam_mulai"],
    });
    res.json(guru);
  } catch (error) {
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// Get siswa dalam kelas
router.get("/kelas/:kelasId/siswa", authMiddleware, async (req, res) => {
  try {
    const { kelasId } = req.params;
    const allowed = await canGuruAccessKelas(req.user.id, kelasId, req.user.role);
    if (!allowed) {
      return res.status(403).json({ error: "Anda tidak memiliki akses ke kelas ini." });
    }
    const siswa = await Siswa.findAll({
      where: {
        kelas_id: kelasId,
        status: { [Op.ne]: "nonaktif" },
      },
      attributes: ["id", "nis", "nama", "kelamin", "status", "kelas_id"],
      order: [["nama", "ASC"]],
      raw: true,
    });
    res.json(siswa);
  } catch (error) {
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// Submit absen + jurnal
router.post("/absen", authMiddleware, async (req, res) => {
  console.log("=== ABSEN SUBMISSION START ===");
  console.log("User:", req.user?.id, req.user?.nama);

  const t = await sequelize.transaction();

  try {
    const { kelas_id, siswa_list, jurnal_data } = req.body;
    console.log("Received data:", {
      kelas_id,
      siswa_count: siswa_list?.length,
      jurnal_data,
    });

    if (
      !kelas_id ||
      !Array.isArray(siswa_list) ||
      !siswa_list.length ||
      !isValidTime(jurnal_data?.jam_selesai) ||
      !jurnal_data?.mata_pelajaran ||
      !jurnal_data?.materi
    ) {
      await t.rollback();
      return res.status(400).json({
        error: "Data kelas, siswa, mata pelajaran, materi, dan jam selesai wajib diisi",
      });
    }

    // Create jurnal
    console.log("Creating jurnal...");

    const allowedKelas = await canGuruAccessKelas(req.user.id, kelas_id, req.user.role);
    if (!allowedKelas) {
      await t.rollback();
      return res.status(403).json({
        error: "Anda tidak memiliki akses untuk mengabsen kelas ini. Hubungi admin untuk penugasan kelas.",
      });
    }

    const allowedStatuses = new Set(["hadir", "izin", "sakit", "tanpa_ket"]);
    const absenSiswaIds = [];
    for (const item of siswa_list) {
      const sid = parseInt(item && item.siswa_id, 10);
      if (!sid || !item || !allowedStatuses.has(item.status)) {
        await t.rollback();
        return res.status(400).json({ error: "Data absensi siswa tidak valid." });
      }
      absenSiswaIds.push(sid);
    }
    const uniqueAbsenSiswaIds = [...new Set(absenSiswaIds)];
    if (uniqueAbsenSiswaIds.length !== absenSiswaIds.length) {
      await t.rollback();
      return res.status(400).json({ error: "Terdapat siswa duplikat dalam daftar absensi." });
    }
    const siswaDiKelas = await Siswa.findAll({
      where: { id: { [Op.in]: uniqueAbsenSiswaIds }, kelas_id },
      attributes: ["id"],
      raw: true,
    });
    if (siswaDiKelas.length !== uniqueAbsenSiswaIds.length) {
      await t.rollback();
      return res.status(403).json({ error: "Terdapat siswa yang bukan anggota kelas ini." });
    }

    const guru = await Guru.findByPk(req.user.id);
    const guruKelas = await GuruKelas.findOne({
      where: { guru_id: req.user.id, kelas_id },
    });
    const jamWajibMasuk = guruKelas?.jam_mulai || guru?.jam_mulai;
    if (!guru || !jamWajibMasuk) {
      await t.rollback();
      return res.status(400).json({
        error: "Jam wajib masuk Anda belum diatur admin. Hubungi admin sebelum mengabsen.",
      });
    }

    const jamMulaiAbsen = getJakartaTime();
    const menitLewatBatasToleransi = Math.max(
      0,
      getMinutesSinceMidnight(jamMulaiAbsen) -
        getMinutesSinceMidnight(jamWajibMasuk) -
        10,
    );
    const isTerlambat = menitLewatBatasToleransi > 0;

    const jurnal = await Jurnal.create(
      {
        guru_id: req.user.id,
        kelas_id,
        jam_mulai: `${jamMulaiAbsen}:00`,
        jam_selesai: jurnal_data.jam_selesai,
        mata_pelajaran: jurnal_data.mata_pelajaran,
        materi: jurnal_data.materi,
        foto_kegiatan: jurnal_data.foto_kegiatan,
        status_masuk: isTerlambat ? "terlambat" : "tepat_waktu",
        menit_keterlambatan: menitLewatBatasToleransi,
        catatan: jurnal_data.catatan || null,
      },
      { transaction: t },
    );
    console.log("Jurnal created with id:", jurnal.id);

    // Create absensi records
    console.log("Creating absensi records...");
    const absensiPromises = siswa_list.map((siswa) =>
      Absensi.create(
        {
          jurnal_id: jurnal.id,
          siswa_id: siswa.siswa_id,
          status: siswa.status,
          keterangan: siswa.keterangan || null,
        },
        { transaction: t },
      ),
    );

    await Promise.all(absensiPromises);
    console.log("Absensi records created");

    await t.commit();
    console.log("Transaction committed");
    clearPatternAnalysisCache(kelas_id);
    workspaceCache.clearPrefix(`ws:${req.user.id}:`);

    // Emit socket event untuk realtime notification
    if (req.io) {
      const totalHadir = siswa_list.filter((s) => s.status === "hadir").length;
      const totalIzin = siswa_list.filter((s) => s.status === "izin").length;
      const totalAlpha = siswa_list.filter(
        (s) => s.status === "tanpa_ket",
      ).length;

      const kelas = await Kelas.findByPk(kelas_id);

      const notificationData = {
        jurnal_id: jurnal.id,
        guru_id: req.user.id,
        guru_name: req.user.nama,
        kelas_id,
        kelas_name: kelas.nama,
        mata_pelajaran: jurnal_data.mata_pelajaran,
        jam_mulai: jurnal.jam_mulai,
        jam_selesai: jurnal.jam_selesai,
        total_hadir: totalHadir,
        total_izin: totalIzin,
        total_alpha: totalAlpha,
        timestamp: new Date(),
        foto_kegiatan: jurnal.foto_kegiatan,
        is_terlambat: isTerlambat,
        status_masuk: jurnal.status_masuk,
        menit_keterlambatan: jurnal.menit_keterlambatan,
        jam_wajib: jamWajibMasuk,
      };

      console.log("Emitting socket event to admin room:", notificationData);

      // Kirim ke admin room
      req.io.to("admin").emit("new-absen", notificationData);

      // Kirim ke orang tua room (akan difilter di client)
      req.io.emit("new-absen-all", notificationData);
    } else {
      console.warn("req.io is not available - socket events will not be sent");
    }

    console.log("=== ABSEN SUBMISSION SUCCESS ===");
    res.json({
      success: true,
      jurnal_id: jurnal.id,
      message: "Absen berhasil disubmit",
    });
  } catch (error) {
    if (!t.finished) {
      await t.rollback();
    }
    console.error("=== ABSEN SUBMISSION ERROR ===", error);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// Get riwayat absen guru (ringan: agregasi status absensi & exclude LONGTEXT blobs)
router.get("/riwayat", authMiddleware, async (req, res) => {
  try {
    const jurnals = await Jurnal.findAll({
      where: { guru_id: req.user.id },
      attributes: [
        "id",
        "kelas_id",
        "tanggal",
        "jam_mulai",
        "jam_selesai",
        "mata_pelajaran",
        "materi",
        "status_masuk",
        "menit_keterlambatan",
        "catatan",
        "createdAt",
      ],
      include: [
        {
          model: Kelas,
          as: "Kelas",
          attributes: ["nama"],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit: 50,
      raw: true,
      nest: true,
    });

    const jurnalIds = jurnals.map((j) => j.id);
    const summaryMap = {};
    if (jurnalIds.length > 0) {
      const counts = await Absensi.findAll({
        where: { jurnal_id: { [Op.in]: jurnalIds } },
        attributes: ["jurnal_id", "status", [fn("COUNT", col("id")), "cnt"]],
        group: ["jurnal_id", "status"],
        raw: true,
      });
      counts.forEach((row) => {
        if (!summaryMap[row.jurnal_id]) {
          summaryMap[row.jurnal_id] = { hadir: 0, izin: 0, tanpa_ket: 0 };
        }
        const cnt = Number(row.cnt) || 0;
        if (row.status === "hadir") summaryMap[row.jurnal_id].hadir = cnt;
        else if (row.status === "izin") summaryMap[row.jurnal_id].izin = cnt;
        else if (row.status === "tanpa_ket") summaryMap[row.jurnal_id].tanpa_ket = cnt;
      });
    }

    const result = jurnals.map((j) => ({
      ...j,
      absensi_summary: summaryMap[j.id] || { hadir: 0, izin: 0, tanpa_ket: 0 },
    }));

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// Submit Nilai Siswa
router.post("/nilai", authMiddleware, async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { kelas_id, mata_pelajaran, nilai_list } = req.body;
    const guru_id = req.user.id;

    if (
      !kelas_id ||
      typeof mata_pelajaran !== "string" ||
      !mata_pelajaran.trim() ||
      !Array.isArray(nilai_list) ||
      nilai_list.length === 0
    ) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        error: "Data tidak lengkap: kelas_id, mata_pelajaran, dan nilai_list wajib diisi.",
      });
    }

    const allowedKelas = await canGuruAccessKelas(req.user.id, kelas_id, req.user.role);
    if (!allowedKelas) {
      await t.rollback();
      return res.status(403).json({ success: false, error: "Anda tidak memiliki akses ke kelas ini." });
    }

    const validEntries = [];
    for (const item of nilai_list) {
      if (!item || typeof item !== "object") continue;
      const siswaId = parseInt(item.siswa_id, 10);
      const parsedNilai = parseFloat(item.nilai);
      if (!siswaId || item.nilai === null || item.nilai === "" || isNaN(parsedNilai)) continue;
      if (parsedNilai < 0 || parsedNilai > 100) {
        console.warn(
          `Skipping invalid score value: ${item.nilai} for siswa_id: ${item.siswa_id}`,
        );
        continue;
      }
      validEntries.push({ siswaId, parsedNilai, keterangan: item.keterangan });
    }

    if (validEntries.length === 0) {
      await t.rollback();
      return res.status(400).json({ success: false, error: "Tidak ada data nilai yang valid." });
    }

    const siswaIds = [...new Set(validEntries.map((entry) => entry.siswaId))];
    const siswaKelas = await Siswa.findAll({
      where: { id: { [Op.in]: siswaIds }, kelas_id },
      attributes: ["id"],
      raw: true,
    });
    const allowedSiswaIds = new Set(siswaKelas.map((s) => Number(s.id)));
    if (validEntries.some((entry) => !allowedSiswaIds.has(entry.siswaId))) {
      await t.rollback();
      return res.status(403).json({ success: false, error: "Terdapat siswa yang bukan anggota kelas ini." });
    }

    const nilaiPromises = validEntries.map((entry) =>
      Nilai.create(
        {
          guru_id,
          kelas_id,
          siswa_id: entry.siswaId,
          mata_pelajaran: mata_pelajaran.trim(),
          nilai: entry.parsedNilai,
          keterangan: entry.keterangan || `Penilaian ${mata_pelajaran.trim()}`,
          tanggal: new Date(),
        },
        { transaction: t },
      ),
    );

    await Promise.all(nilaiPromises);

    await t.commit();
    workspaceCache.clearPrefix(`ws:${guru_id}:`);

    res
      .status(201)
      .json({ success: true, message: "Nilai berhasil disimpan." });
  } catch (error) {
    await t.rollback();
    console.error("Error submitting nilai:", error); // Log full error object
    res
      .status(500)
      .json({ success: false, error: "Gagal menyimpan nilai." });
  }
});

const ExcelJS = require("exceljs");

// ... (existing router code)

// Get Riwayat Nilai
router.get("/riwayat-nilai", authMiddleware, async (req, res) => {
  try {
    const guruId = req.user.id;
    const riwayatNilai = await Nilai.findAll({
      where: { guru_id: guruId },
      attributes: ["id", "kelas_id", "siswa_id", "mata_pelajaran", "nilai", "keterangan", "tanggal", "createdAt"],
      include: [
        { model: Siswa, as: "Siswa", attributes: ["nama"] },
        { model: Kelas, as: "Kelas", attributes: ["nama"] },
      ],
      order: [["createdAt", "DESC"]],
      limit: 250,
      raw: true,
      nest: true,
    });
    res.json(riwayatNilai);
  } catch (error) {
    console.error("Error fetching riwayat nilai:", error);
    res
      .status(500)
      .json({
        message: "Gagal memuat riwayat nilai",
        error: "Terjadi kesalahan pada server",
      });
  }
});

// Export Nilai to Excel
router.get("/export-nilai", authMiddleware, async (req, res) => {
  try {
    const { jenis, tanggal, bulan, kelas_id, mata_pelajaran } = req.query;
    const whereClause = { guru_id: req.user.id };

    if (!jenis || !kelas_id) {
      return res.status(400).send("Jenis laporan dan kelas harus dipilih.");
    }

    whereClause.kelas_id = kelas_id;
    if (typeof mata_pelajaran === "string" && mata_pelajaran.trim()) {
      whereClause.mata_pelajaran = mata_pelajaran.trim();
    }

    if (jenis === "harian" && tanggal) {
      const startDate = new Date(String(tanggal));
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(String(tanggal));
      endDate.setHours(23, 59, 59, 999);
      whereClause.tanggal = { [Op.between]: [startDate, endDate] };
    } else if (jenis === "bulanan" && bulan) {
      if (typeof bulan !== "string") {
        return res.status(400).send("Format bulan tidak valid.");
      }
      const year = parseInt(bulan.split("-")[0]);
      const month = parseInt(bulan.split("-")[1]) - 1;
      const startDate = new Date(year, month, 1);
      const endDate = new Date(year, month + 1, 0, 23, 59, 59, 999);
      whereClause.tanggal = { [Op.between]: [startDate, endDate] };
    } else {
      return res
        .status(400)
        .send("Parameter tidak valid untuk jenis laporan yang dipilih.");
    }

    const nilaiData = await Nilai.findAll({
      where: whereClause,
      include: [
        { model: Siswa, as: "Siswa", attributes: ["nis", "nama"] },
        { model: Kelas, as: "Kelas", attributes: ["nama"] },
      ],
      order: [
        ["tanggal", "ASC"],
        [Siswa, "nama", "ASC"],
      ],
    });

    if (nilaiData.length === 0) {
      return res
        .status(404)
        .send(
          "Tidak ada data nilai yang ditemukan untuk kriteria yang dipilih.",
        );
    }

    const kelasNama = nilaiData[0].Kelas.nama;
    const reportDate = jenis === "harian" ? tanggal : bulan;
    const fileName = `Rekap_Nilai_${kelasNama}_${reportDate}.xlsx`;

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Rekap Nilai");

    // Add Headers
    worksheet.columns = [
      { header: "NIS", key: "nis", width: 15 },
      { header: "Nama Siswa", key: "nama_siswa", width: 30 },
      { header: "Mata Pelajaran", key: "mapel", width: 25 },
      { header: "Keterangan", key: "keterangan", width: 30 },
      { header: "Nilai", key: "nilai", width: 10 },
      { header: "Tanggal", key: "tanggal", width: 15 },
    ];

    // Add Rows
    nilaiData.forEach((n) => {
      worksheet.addRow({
        nis: n.Siswa.nis,
        nama_siswa: n.Siswa.nama,
        mapel: n.mata_pelajaran,
        keterangan: n.keterangan,
        nilai: n.nilai,
        tanggal: new Date(n.tanggal).toLocaleDateString("id-ID"),
      });
    });

    // Styling Headers
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE0E0E0" },
      };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    });

    // Add Borders to all cells
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        row.eachCell((cell) => {
          cell.border = {
            top: { style: "thin" },
            left: { style: "thin" },
            bottom: { style: "thin" },
            right: { style: "thin" },
          };
        });
      }
    });

    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error("Error exporting nilai:", error);
    res.status(500).send("Gagal mengekspor data");
  }
});

// ============================================================
// ADINDA JOURNAL INTELLIGENCE MODULE (JIM) - Guru Endpoints
// ============================================================
const {
  evaluateJournalRichness,
  analyzeJournalWithGemini,
  ensureModeASuggestions
} = require("../utils/journalAnalystAI");

// POST: Preview Kekayaan Input Jurnal (Realtime Guru Feedback)
router.post("/jurnal/preview-analisis", authMiddleware, async (req, res) => {
  try {
    const { materi, mata_pelajaran, catatan } = req.body;
    const richness = evaluateJournalRichness({ materi, mata_pelajaran, catatan });

    let tips = '';
    if (richness.level === 'rendah') {
      tips = 'Tips JIM: Tambahkan catatan singkat mengenai respons siswa (misal: antusias, aktif, atau kesulitan) agar cermin reflektif AI dapat membantu evaluasi pembelajaran Anda.';
    } else if (richness.level === 'sedang') {
      tips = 'Tips JIM: Tambahkan rencana tindak lanjut (misal: "untuk pertemuan berikutnya akan...") agar analisis substantif dapat mengidentifikasi saran tindak lanjut yang lebih kaya.';
    } else {
      tips = 'Luar biasa! Jurnal Anda sangat kaya dan memenuhi kriteria untuk Analisis Substantif komprehensif.';
    }

    res.json({
      success: true,
      richness,
      tips
    });
  } catch (error) {
    console.error("[JIM Preview Error]:", error);
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

// GET: Ambil Analisis Jurnal AI (atau generate jika belum ada)
router.get("/jurnal/:id/analisis", authMiddleware, async (req, res) => {
  try {
    const jurnalId = req.params.id;
    const force = req.query.force === 'true';

    const jurnal = await Jurnal.findOne({
      where: { id: jurnalId, guru_id: req.user.id },
      include: [
        { model: Kelas, as: "Kelas", attributes: ["nama"] },
        { model: Guru, as: "Guru", attributes: ["nama", "mapel"] },
        {
          model: Absensi,
          include: [{ model: Siswa, attributes: ["nama"] }]
        }
      ]
    });

    if (!jurnal) {
      return res.status(404).json({ success: false, error: "Jurnal tidak ditemukan atau Anda tidak memiliki akses." });
    }

    if (!force && jurnal.ai_analisis) {
      return res.json({
        success: true,
        cached: true,
        data: ensureModeASuggestions(jurnal.ai_analisis, jurnal),
        jurnal_info: buildJurnalInfo(jurnal),
      });
    }

    const studentNames = (jurnal.Absensis || []).map(a => a.Siswa ? a.Siswa.nama : null).filter(Boolean);
    const analysisResult = await analyzeJournalWithGemini(jurnal, { studentNames, force });

    try {
      jurnal.ai_analisis = analysisResult;
      await jurnal.save();
    } catch (saveErr) {
      console.warn("[JIM AI] Kolom ai_analisis belum ada di tabel atau gagal simpan:", saveErr.message);
    }

    await recordJurnalAnalysisLog({
      jurnalId: jurnal.id,
      analysisResult,
      pemicu: force ? 'guru_analisis_ulang' : 'guru_analisis',
      userId: req.user.id,
      userRole: req.user.role || 'guru'
    });

    res.json({
      success: true,
      cached: false,
      data: analysisResult,
      jurnal_info: buildJurnalInfo(jurnal),
    });
  } catch (error) {
    console.error("[JIM Guru Analisis Error]:", error);
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

// POST: Analisis Ulang Jurnal
router.post("/jurnal/:id/analisis", authMiddleware, async (req, res) => {
  try {
    const jurnalId = req.params.id;
    const jurnal = await Jurnal.findOne({
      where: { id: jurnalId, guru_id: req.user.id },
      include: [
        { model: Kelas, as: "Kelas", attributes: ["nama"] },
        { model: Guru, as: "Guru", attributes: ["nama", "mapel"] },
        {
          model: Absensi,
          include: [{ model: Siswa, attributes: ["nama"] }]
        }
      ]
    });

    if (!jurnal) {
      return res.status(404).json({ success: false, error: "Jurnal tidak ditemukan." });
    }

    const studentNames = (jurnal.Absensis || []).map(a => a.Siswa ? a.Siswa.nama : null).filter(Boolean);
    const analysisResult = await analyzeJournalWithGemini(jurnal, { studentNames, force: true });

    try {
      jurnal.ai_analisis = analysisResult;
      await jurnal.save();
    } catch (saveErr) {
      console.warn("[JIM AI] Gagal menyimpan ai_analisis ke DB:", saveErr.message);
    }

    await recordJurnalAnalysisLog({
      jurnalId: jurnal.id,
      analysisResult,
      pemicu: 'guru_analisis_ulang',
      userId: req.user.id,
      userRole: req.user.role || 'guru'
    });

    res.json({
      success: true,
      data: analysisResult,
      jurnal_info: buildJurnalInfo(jurnal),
    });
  } catch (error) {
    console.error("[JIM Guru Re-Analisis Error]:", error);
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

// ============================================================
// DETEKSI POLA KETIDAKHADIRAN SISWA BERISIKO (AI BK & Wali Kelas)
// ============================================================

// GET: Analisis Pola Ketidakhadiran Kelas
router.get("/kelas/:kelasId/analisis", authMiddleware, async (req, res) => {
  try {
    const { kelasId } = req.params;
    const weeks = parseInt(req.query.weeks, 10) || 4;
    const force = req.query.force === "true" || req.query.refresh === "true";
    const fullAi = req.query.ai === "full";

    console.log(`[GET /api/guru/kelas/${kelasId}/analisis] weeks=${weeks}, guruId=${req.user.id}, force=${force}`);

    const allowed = await canGuruAccessKelas(req.user.id, kelasId, req.user.role);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        error: "Anda tidak memiliki akses untuk menganalisis kelas ini. Hubungi admin untuk penugasan kelas.",
      });
    }

    const result = await analyzeClassAttendancePatterns(kelasId, weeks, { force, fullAi });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("[GET /api/guru/kelas/:kelasId/analisis] Error:", error);
    res.status(500).json({
      success: false,
      error: "Gagal menganalisis pola ketidakhadiran kelas",
    });
  }
});

// ============================================================
// WHATSAPP NOTIFICATION GATEWAY UNTUK SISWA BERISIKO (Panel Guru)
// ============================================================

// GET: Status WhatsApp Gateway (untuk indikator di panel guru)
router.get("/whatsapp/status", authMiddleware, async (req, res) => {
  try {
    const wa = getWaStatus();
    res.json({
      success: true,
      status: String(wa.status || "UNKNOWN"),
      ready: Boolean(wa.ready),
      error: wa.error ? "Gateway WhatsApp mengalami gangguan" : null,
    });
  } catch (error) {
    console.error("[GET /api/guru/whatsapp/status] Error:", error);
    res.status(500).json({ success: false, error: "Gagal mengambil status WhatsApp" });
  }
});

// POST: Kirim Notifikasi WhatsApp ke Orang Tua Siswa Berisiko (Single)
router.post("/pola-absen/kirim-wa", authMiddleware, async (req, res) => {
  try {
    const { siswa_id, pesan, no_hp_ortu } = req.body;
    if (!siswa_id) {
      return res.status(400).json({ success: false, error: "ID siswa wajib disertakan." });
    }
    if (!pesan || !String(pesan).trim()) {
      return res.status(400).json({ success: false, error: "Pesan WhatsApp tidak boleh kosong." });
    }

    const dataSiswa = await Siswa.findByPk(siswa_id);
    if (!dataSiswa) {
      return res.status(404).json({ success: false, error: "Data siswa tidak ditemukan." });
    }

    const allowed = await canGuruAccessKelas(req.user.id, dataSiswa.kelas_id, req.user.role);
    if (!allowed) {
      return res.status(403).json({ success: false, error: "Anda tidak memiliki akses ke kelas siswa ini." });
    }

    const rawPhone = no_hp_ortu || dataSiswa.no_hp_ortu;
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        error: "Nomor WhatsApp orang tua belum terdaftar atau formatnya tidak valid (contoh: 081234567890).",
      });
    }

    const queueResult = sendWhatsAppMessage(normalizedPhone, String(pesan).trim(), dataSiswa.id);
    if (!queueResult.queued) {
      return res.status(400).json({ success: false, error: queueResult.error || "Gagal memasukkan pesan ke antrean." });
    }

    const waNote = queueResult.ready
      ? `Pesan peringatan untuk orang tua ${dataSiswa.nama} (${normalizedPhone}) berhasil masuk antrean pengiriman WhatsApp.`
      : `Pesan untuk orang tua ${dataSiswa.nama} (${normalizedPhone}) telah dijadwalkan di antrean (status WA Gateway: ${queueResult.wa_status}).`;

    res.json({
      success: true,
      message: waNote,
      phone: normalizedPhone,
      wa_status: queueResult.wa_status,
      wa_ready: queueResult.ready,
    });
  } catch (error) {
    console.error("[POST /api/guru/pola-absen/kirim-wa] Error:", error);
    res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server' });
  }
});

// POST: Kirim Notifikasi WhatsApp Massal untuk Siswa Berisiko dalam 1 Kelas
router.post("/kelas/:kelasId/kirim-wa-massal", authMiddleware, async (req, res) => {
  try {
    const { kelasId } = req.params;
    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: "Daftar siswa penerima tidak boleh kosong." });
    }

    const allowed = await canGuruAccessKelas(req.user.id, kelasId, req.user.role);
    if (!allowed) {
      return res.status(403).json({ success: false, error: "Anda tidak memiliki akses untuk kelas ini." });
    }

    const siswaIds = items.map((i) => i.siswa_id).filter(Boolean);
    const siswaRecords = await Siswa.findAll({
      where: { id: { [Op.in]: siswaIds }, kelas_id: kelasId },
      attributes: ["id", "nama", "no_hp_ortu"],
    });
    const siswaMap = new Map(siswaRecords.map((s) => [s.id, s]));

    let queuedCount = 0;
    const skipped = [];

    for (const item of items) {
      const s = siswaMap.get(Number(item.siswa_id));
      if (!s) {
        skipped.push({ siswa_id: item.siswa_id, reason: "Siswa tidak ditemukan di kelas ini" });
        continue;
      }
      const phone = normalizePhoneNumber(item.no_hp_ortu || s.no_hp_ortu);
      const msg = String(item.pesan || "").trim();
      if (!phone || !msg) {
        skipped.push({ siswa_id: s.id, nama: s.nama, reason: !phone ? "Nomor WA tidak valid/kosong" : "Pesan kosong" });
        continue;
      }
      const qr = sendWhatsAppMessage(phone, msg, s.id);
      if (qr.queued) queuedCount++;
      else skipped.push({ siswa_id: s.id, nama: s.nama, reason: "Gagal antre" });
    }

    const wa = getWaStatus();
    res.json({
      success: true,
      queued_count: queuedCount,
      skipped_count: skipped.length,
      skipped,
      wa_status: String(wa.status || "UNKNOWN"),
      wa_ready: Boolean(wa.ready),
      message: `${queuedCount} pesan berhasil masuk antrean WhatsApp${skipped.length ? ` (${skipped.length} dilewati karena nomor/pesan belum lengkap)` : ""}.`,
    });
  } catch (error) {
    console.error("[POST /api/guru/kelas/:kelasId/kirim-wa-massal] Error:", error);
    res.status(500).json({ success: false, error: "Gagal mengirim notifikasi WhatsApp" });
  }
});

router.invalidateGuruCaches = invalidateGuruCaches;
router.clearAllGuruCaches = clearAllGuruCaches;

module.exports = router;
