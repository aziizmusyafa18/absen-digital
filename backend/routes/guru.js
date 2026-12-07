const express = require("express");
const { Op, col, fn } = require("sequelize");
const { authMiddleware } = require("../middleware/auth");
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

// Get semua kelas (fallback to all if no GuruKelas relation exists)
router.get("/kelas", authMiddleware, async (req, res) => {
  try {
    const guruId = req.user.id;
    console.log(`[GET /api/guru/kelas] Fetching classes for guruId: ${guruId}`);

    // Get Guru info for default mata_pelajaran
    const guru = await Guru.findByPk(guruId);
    const defaultMapel = guru ? guru.mapel : null;

    // Get GuruKelas relations for this guru
    const guruKelas = await GuruKelas.findAll({
      where: { guru_id: guruId },
      include: [
        {
          model: Kelas,
          as: "Kelas",
          attributes: ["id", "nama", "tingkat", "tahun_ajaran"],
        },
      ],
    });

    console.log(
      `[GET /api/guru/kelas] Found ${guruKelas.length} specific class assignments`,
    );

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

    // Get ALL kelas
    const allKelas = await Kelas.findAll({
      order: [["nama", "ASC"]],
    });

    console.log(
      `[GET /api/guru/kelas] Total classes in database: ${allKelas.length}`,
    );

    // Format response - include mata_pelajaran from GuruKelas or default, prioritize assigned classes
    const kelasData = allKelas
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

    res.json(kelasData);
  } catch (error) {
    console.error("[GET /api/guru/kelas] Error:", error);
    res.status(500).json({ error: error.message });
  }
});

// Ringkasan workspace guru (jadwal/penugasan hari ini, progres, nilai, dan aktivitas terbaru)
router.get("/workspace", authMiddleware, async (req, res) => {
  try {
    const guruId = req.user.id;
    const jakartaDate = getJakartaDateString();
    const startOfToday = new Date(`${jakartaDate}T00:00:00+07:00`);
    const endOfToday = new Date(`${jakartaDate}T23:59:59.999+07:00`);
    const nowTime = getJakartaTime();
    const nowMinutes = getMinutesSinceMidnight(nowTime);

    const [guru, guruKelasList, todayJurnals, recentJurnals, recentNilai] = await Promise.all([
      Guru.findByPk(guruId, {
        attributes: ["id", "nama", "nip", "mapel", "jam_mulai", "role", "foto"],
      }),
      GuruKelas.findAll({
        where: { guru_id: guruId },
        include: [
          {
            model: Kelas,
            as: "Kelas",
            attributes: ["id", "nama", "tingkat", "tahun_ajaran"],
          },
        ],
        order: [["jam_mulai", "ASC"]],
      }),
      Jurnal.findAll({
        where: {
          guru_id: guruId,
          tanggal: { [Op.between]: [startOfToday, endOfToday] },
        },
        include: [
          { model: Kelas, as: "Kelas", attributes: ["id", "nama"] },
          { model: Absensi, attributes: ["id", "status"] },
        ],
        order: [["createdAt", "DESC"]],
      }),
      Jurnal.findAll({
        where: { guru_id: guruId },
        include: [{ model: Kelas, as: "Kelas", attributes: ["id", "nama"] }],
        order: [["createdAt", "DESC"]],
        limit: 8,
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
      }),
    ]);

    if (!guru) {
      return res.status(404).json({ error: "Data guru tidak ditemukan." });
    }

    const assignedKelasIds = [...new Set(guruKelasList.map((gk) => gk.kelas_id).filter(Boolean))];
    const studentCountByKelas = {};
    let gradeProgressRows = [];

    if (assignedKelasIds.length > 0) {
      const [activeStudents, gradeRows] = await Promise.all([
        Siswa.findAll({
          where: {
            kelas_id: { [Op.in]: assignedKelasIds },
            status: { [Op.ne]: "nonaktif" },
          },
          attributes: ["kelas_id", [fn("COUNT", col("id")), "student_count"]],
          group: ["kelas_id"],
          raw: true,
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
        }),
      ]);

      activeStudents.forEach((row) => {
        studentCountByKelas[row.kelas_id] = Number(row.student_count) || 0;
      });
      gradeProgressRows = gradeRows;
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
    todayJurnals.forEach((j) => {
      (j.Absensis || []).forEach((a) => {
        if (a.status === "hadir") attendanceToday.hadir++;
        else if (a.status === "izin") attendanceToday.izin++;
        else if (a.status === "tanpa_ket") attendanceToday.tanpa_ket++;
        attendanceToday.total++;
      });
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
          title: `Refleksi jurnal ${j.Kelas ? j.Kelas.nama : ""} masih singkat`,
          detail: `Materi "${j.materi}". Buka analisis AI untuk melihat panduan refleksi dan ide aktivitas kelas.`,
          action: { type: "open_jim", jurnal_id: j.id },
        });
      });

    const activityFromJurnal = recentJurnals.map((j) => ({
      id: `jurnal-${j.id}`,
      type: "absen_jurnal",
      title: `Absensi & jurnal ${j.Kelas ? j.Kelas.nama : "-"}`,
      detail: `${j.mata_pelajaran} · ${j.materi}`,
      timestamp: j.createdAt || j.tanggal,
      jurnal_id: j.id,
    }));

    const activityFromNilai = recentNilai.map((n) => ({
      id: `nilai-${n.id}`,
      type: "nilai",
      title: `Input nilai ${n.Kelas ? n.Kelas.nama : "-"}`,
      detail: `${n.Siswa ? n.Siswa.nama : "Siswa"} · ${n.mata_pelajaran} (${n.nilai})`,
      timestamp: n.createdAt || n.tanggal,
    }));

    const recentActivity = [...activityFromJurnal, ...activityFromNilai]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 8);

    res.json({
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
      schema_capabilities: {
        has_hari_jadwal: false,
        has_ruang_kelas: false,
        has_pengumuman: false,
      },
    });
  } catch (error) {
    console.error("[GET /api/guru/workspace] Error:", error);
    res.status(500).json({ error: error.message });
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
    res.status(500).json({ error: error.message });
  }
});

// Get siswa dalam kelas
router.get("/kelas/:kelasId/siswa", authMiddleware, async (req, res) => {
  try {
    const { kelasId } = req.params;
    const siswa = await Siswa.findAll({
      where: { kelas_id: kelasId },
      order: [["nama", "ASC"]],
    });
    res.json(siswa);
  } catch (error) {
    res.status(500).json({ error: error.message });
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
    res.status(500).json({ error: error.message });
  }
});

// Get riwayat absen guru
router.get("/riwayat", authMiddleware, async (req, res) => {
  try {
    const jurnal = await Jurnal.findAll({
      where: { guru_id: req.user.id },
      include: [
        {
          model: Kelas,
          as: "Kelas",
          attributes: ["nama"],
        },
        {
          model: Absensi,
          include: [
            {
              model: Siswa,
              attributes: ["nama", "nis"],
            },
          ],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit: 50,
    });

    res.json(jurnal);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Submit Nilai Siswa
router.post("/nilai", authMiddleware, async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { kelas_id, mata_pelajaran, nilai_list } = req.body;
    const guru_id = req.user.id;

    if (!kelas_id || !mata_pelajaran || !nilai_list || !nilai_list.length) {
      throw new Error(
        "Data tidak lengkap: kelas_id, mata_pelajaran, dan nilai_list wajib diisi.",
      );
    }

    const nilaiPromises = nilai_list.map((item) => {
      const parsedNilai = parseFloat(item.nilai);
      // Skip if value is null, empty, or not a valid number
      if (item.nilai === null || item.nilai === "" || isNaN(parsedNilai)) {
        return null;
      }

      // Optional: server-side range check, though model validation should also handle it
      if (parsedNilai < 0 || parsedNilai > 100) {
        // We can choose to throw an error or just skip this invalid entry
        console.warn(
          `Skipping invalid score value: ${item.nilai} for siswa_id: ${item.siswa_id}`,
        );
        return null;
      }

      return Nilai.create(
        {
          guru_id,
          kelas_id,
          siswa_id: item.siswa_id,
          mata_pelajaran,
          nilai: parsedNilai,
          keterangan: item.keterangan || `Penilaian ${mata_pelajaran}`,
          tanggal: new Date(),
        },
        { transaction: t },
      );
    });

    await Promise.all(nilaiPromises.filter((p) => p !== null));

    await t.commit();

    res
      .status(201)
      .json({ success: true, message: "Nilai berhasil disimpan." });
  } catch (error) {
    await t.rollback();
    console.error("Error submitting nilai:", error); // Log full error object
    res
      .status(500)
      .json({ success: false, error: error.message, details: error.name }); // Send error name to client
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
      include: [
        { model: Siswa, as: "Siswa", attributes: ["nama"] },
        { model: Kelas, as: "Kelas", attributes: ["nama"] },
      ],
      order: [["createdAt", "DESC"]],
    });
    console.log(
      "Data riwayat nilai yang diambil:",
      JSON.stringify(riwayatNilai, null, 2),
    );
    res.json(riwayatNilai);
  } catch (error) {
    console.error("Error fetching riwayat nilai:", error);
    res
      .status(500)
      .json({
        message: "Gagal memuat riwayat nilai",
        error: error.message,
        details: error,
      });
  }
});

// Export Nilai to Excel
router.get("/export-nilai", authMiddleware, async (req, res) => {
  try {
    const { jenis, tanggal, bulan, kelas_id } = req.query;
    const whereClause = { guru_id: req.user.id };

    if (!jenis || !kelas_id) {
      return res.status(400).send("Jenis laporan dan kelas harus dipilih.");
    }

    whereClause.kelas_id = kelas_id;

    if (jenis === "harian" && tanggal) {
      const startDate = new Date(tanggal);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(tanggal);
      endDate.setHours(23, 59, 59, 999);
      whereClause.tanggal = { [Op.between]: [startDate, endDate] };
    } else if (jenis === "bulanan" && bulan) {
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
    res.status(500).send("Gagal mengekspor data: " + error.message);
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
    res.status(500).json({ success: false, error: error.message });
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
        data: ensureModeASuggestions(jurnal.ai_analisis, jurnal)
      });
    }

    const studentNames = (jurnal.Absensis || []).map(a => a.Siswa ? a.Siswa.nama : null).filter(Boolean);
    const analysisResult = await analyzeJournalWithGemini(jurnal, { studentNames });

    try {
      jurnal.ai_analisis = analysisResult;
      await jurnal.save();
    } catch (saveErr) {
      console.warn("[JIM AI] Kolom ai_analisis belum ada di tabel atau gagal simpan:", saveErr.message);
    }

    res.json({
      success: true,
      cached: false,
      data: analysisResult
    });
  } catch (error) {
    console.error("[JIM Guru Analisis Error]:", error);
    res.status(500).json({ success: false, error: error.message });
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
    const analysisResult = await analyzeJournalWithGemini(jurnal, { studentNames });

    try {
      jurnal.ai_analisis = analysisResult;
      await jurnal.save();
    } catch (saveErr) {
      console.warn("[JIM AI] Gagal menyimpan ai_analisis ke DB:", saveErr.message);
    }

    res.json({
      success: true,
      data: analysisResult
    });
  } catch (error) {
    console.error("[JIM Guru Re-Analisis Error]:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
