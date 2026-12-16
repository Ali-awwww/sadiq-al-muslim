/**
 * استئناف القراءة لكل سورة على حدة (البند 139).
 *
 * يخزن آخر موضع قُرئ في كل سورة (صفحة + آية) تحت مفتاح مستقل
 * `sadiq_resume_by_surah_v1` — لا يمس مفتاح آخر قراءة العام
 * (sadiq_last_read_v1) ولا تخزين الختمة (sadiq_khatma_v1).
 * عند إعادة فتح سورة من الفهرس يُستعاد موضعها المحفوظ، وتظهر
 * شارة «متابعة من حيث توقفت» للقفز إليه.
 *
 * دوال خالصة (pure) بلا اعتماد على React حتى تُختبر بوحدة vitest.
 */

export interface SurahResumePosition {
  page: number;
  ayahNumber: number;
  updatedAt: number;
}

export type ResumeBySurahMap = Record<string, SurahResumePosition>;

export const RESUME_BY_SURAH_KEY = 'sadiq_resume_by_surah_v1';

/** يقرأ الخريطة من قيمة مخزنة (JSON) ويعيد خريطة نظيفة صالحة. */
export function parseResumeBySurah(raw: string | null | undefined): ResumeBySurahMap {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: ResumeBySurahMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const surah = Number(key);
      if (!Number.isInteger(surah) || surah < 1 || surah > 114) continue;
      if (!value || typeof value !== 'object') continue;
      const rec = value as Record<string, unknown>;
      const page = Number(rec.page);
      const ayahNumber = Number(rec.ayahNumber);
      if (!Number.isInteger(page) || page < 1 || page > 604) continue;
      if (!Number.isInteger(ayahNumber) || ayahNumber < 1) continue;
      out[String(surah)] = {
        page,
        ayahNumber,
        updatedAt:
          typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt)
            ? rec.updatedAt
            : 0,
      };
    }
    return out;
  } catch {
    return {};
  }
}

/** موضع الاستئناف المحفوظ لسورة، أو null إن لم تُقرأ بعد. */
export function getResumeForSurah(
  map: ResumeBySurahMap,
  surahNumber: number
): SurahResumePosition | null {
  return map[String(Math.floor(surahNumber))] ?? null;
}

/** نسخة جديدة من الخريطة بعد تحديث موضع سورة (لا يعدّل الأصل). */
export function withResumeUpdated(
  map: ResumeBySurahMap,
  surahNumber: number,
  page: number,
  ayahNumber: number,
  nowMs: number = Date.now()
): ResumeBySurahMap {
  const safeSurah = Math.floor(surahNumber);
  const safePage = Math.floor(page);
  if (safeSurah < 1 || safeSurah > 114 || safePage < 1 || safePage > 604) return map;
  return {
    ...map,
    [String(safeSurah)]: {
      page: safePage,
      ayahNumber: Math.max(1, Math.floor(ayahNumber) || 1),
      updatedAt: nowMs,
    },
  };
}

/** الصفحة التي يُفتح عليها فهرس السورة: المحفوظة إن وُجدت وإلا صفحة البداية. */
export function resolveSurahOpenPage(
  map: ResumeBySurahMap,
  surahNumber: number,
  startPage: number,
  endPage: number = 604
): number {
  const saved = getResumeForSurah(map, surahNumber);
  // (كونان 1.6.2) صفحة محفوظة/مستوردة خارج نطاق السورة لا تُفتح.
  if (
    saved &&
    saved.page !== startPage &&
    saved.page >= startPage &&
    saved.page <= endPage
  ) {
    return saved.page;
  }
  return startPage;
}

/**
 * نسخة جديدة من الخريطة بعد مسح موضع استئناف سورة (170): تُستدعى
 * عند بلوغ آخر صفحة في السورة، فتُعاد فتحتها إلى صفحتها الأولى
 * بدل القفز إلى آخر صفحة. لا يعدّل الأصل، ويعيد الخريطة نفسها
 * إن لم يكن للسورة موضع محفوظ.
 */
export function withResumeCleared(
  map: ResumeBySurahMap,
  surahNumber: number
): ResumeBySurahMap {
  const safeSurah = Math.floor(surahNumber);
  if (safeSurah < 1 || safeSurah > 114) return map;
  if (!(String(safeSurah) in map)) return map;
  const next = { ...map };
  delete next[String(safeSurah)];
  return next;
}

/**
 * تحديث موضع الاستئناف مع تصفير الإتمام (170): إن كانت الصفحة
 * الحالية هي آخر صفحة في السورة (أو بعدها) يُمسح الموضع، وإلا
 * يُحدَّث كالمعتاد. `lastPageOfSurah` تُحسب من الفهرس (صفحة بداية
 * السورة التالية − 1، أو 604 لآخر سورة).
 */
export function withResumeUpdatedOrCleared(
  map: ResumeBySurahMap,
  surahNumber: number,
  page: number,
  ayahNumber: number,
  lastPageOfSurah: number,
  nowMs: number = Date.now()
): ResumeBySurahMap {
  if (page >= lastPageOfSurah) {
    return withResumeCleared(map, surahNumber);
  }
  return withResumeUpdated(map, surahNumber, page, ayahNumber, nowMs);
}
