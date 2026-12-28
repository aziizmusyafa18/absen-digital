const { JurnalAnalisisLog } = require('../models');

async function recordJurnalAnalysisLog({ jurnalId, analysisResult, pemicu, userId, userRole }) {
  const meta = analysisResult && analysisResult.__jimMeta;
  if (!jurnalId || !meta) return null;

  try {
    return await JurnalAnalisisLog.create({
      jurnal_id: jurnalId,
      skor_kekayaan: meta.skor_kekayaan,
      level_kekayaan: meta.level_kekayaan,
      mode: meta.mode,
      is_fallback: meta.is_fallback,
      fallback_reason: meta.fallback_reason,
      sumber: meta.sumber,
      model_ai: meta.model_ai,
      waktu_pemrosesan_ms: meta.waktu_pemrosesan_ms,
      pemicu: pemicu || 'guru_analisis',
      user_id: userId || null,
      user_role: userRole || null
    });
  } catch (err) {
    console.warn('[JIM Log] Gagal mencatat log analisis:', err.message);
    return null;
  }
}

module.exports = { recordJurnalAnalysisLog };
