import type {
  Ayah,
  Moshaf,
  MushafPageData,
  QuranMeta,
  Reciter,
  SearchMatch,
  SearchResponse,
  SurahData,
} from '../types/quran';
import { idbGet, idbSet } from './cache';

export const ALQURAN_BASE = 'https://api.alquran.cloud/v1';
export const MP3QURAN_RECITERS_URL = 'https://www.mp3quran.net/api/v3/reciters?language=ar';
export const QURAN_COM_TAFSIR_BASE = 'https://api.quran.com/api/v4/tafsirs';

export const AYAH_SAMPLE_AUDIO_BASES: Record<number, { url: string; name: string }> = {
  112: { url: 'https://cdn.islamic.network/quran/audio/128/ar.minshawi', name: 'محمد صديق المنشاوي' },
  109: { url: 'https://cdn.islamic.network/quran/audio/128/ar.muhammadayyoub', name: 'محمد أيوب' },
  // (1.4.17) الحصري والعفاسي — تحققنا حياً 2026-12-03: الآيتان 1 و2
  // تردان 206 audio/mpeg (والجلب الكامل 200) من cdn.islamic.network.
  118: { url: 'https://cdn.islamic.network/quran/audio/128/ar.husary', name: 'محمود خليل الحصري' },
  123: { url: 'https://cdn.islamic.network/quran/audio/128/ar.alafasy', name: 'مشاري العفاسي' },
};

export const DEFAULT_AYAH_SAMPLE_FALLBACK = {
  url: 'https://cdn.islamic.network/quran/audio/128/ar.minshawi',
  name: 'محمد صديق المنشاوي',
};

// القرّاء المعتمدون (1.4.16: 10 — الخمسة السابقون + الحصري والعفاسي
// وعبد الباسط والغامدي والسديس). كل قارئ تحقّقنا منه حياً:
// صوته (001.mp3 و002.mp3 من مصحفه المرتل) يرد 206 audio/mpeg،
// وتوقيتات آيات البقرة (286 آية) كاملة من mp3quran — تحققنا 2026-12-03.
// المستبعَدون: ماهر المعيقلي (توقيتات مصحفه المرتل 102 فارغة [] في
// السورتين 1 و2؛ توقيتات 133 تعود للمصحف المجود — تسجيل آخر، لا تُستخدم)،
// علي الحذيفي (توقيتات البقرة تنقصها الآية 286).
export const ALLOWED_RECITER_IDS = [112, 109, 92, 137, 81, 118, 123, 51, 30, 54] as const;

/** قائمة القرّاء المحفوظة مع طابعها الزمني (168). */
export interface ReciterCacheEntry {
  data: Reciter[];
  savedAt: number;
}

/** صلاحية قائمة القرّاء المحفوظة (جزئية كانت أو كاملة): 24 ساعة. */
export const RECITER_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface FetchResult<T> {
  data: T;
  fromCache: boolean;
}

const FETCH_TIMEOUT_MS = 30000;

/**
 * fetch بمهلة 30 ثانية تشمل قراءة الجسم (الجولة ٣، 3-6) — كانت
 * المهلة تنتهي عند وصول الترويسات، فجسم متجمد يعلّق التحميل بلا
 * نهاية. المؤقّت لا يُمسح عند حلّ fetch بل عند انتهاء قراءة
 * الجسم (json/text/blob/arrayBuffer/formData) أو فشلها، والإلغاء
 * بالمهلة أثناء القراءة يرمي خطأ المهلة العربي نفسه. إشارة إلغاء
 * خارجية في init تُحترم أيضاً وتبقى AbortError كما هي (لا تُلبس
 * لبوس المهلة). مُصدَّرة ليستخدمها فحص التحديث (updateCheck.ts).
 */
export async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs: number = FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const externalSignal = init?.signal;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort(externalSignal.reason);
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const cleanup = () => {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  };
  const timeoutError = () =>
    new Error(`انتهت مهلة الاتصال بالخادم (${Math.round(timeoutMs / 1000)} ثانية)`);

  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    cleanup();
    if (timedOut && (err as Error)?.name === 'AbortError') throw timeoutError();
    throw err;
  }

  // لفّ طرق قراءة الجسم: المؤقّت يبقى حياً أثناء القراءة فيلغي
  // الجسم المتجمد، ويُمسح عند انتهائها. clone يُلفّ بدوره.
  const wrapBodyReader = (res: Response): Response => {
    const bodyMethods = ['json', 'text', 'blob', 'arrayBuffer', 'formData'] as const;
    for (const method of bodyMethods) {
      const original = res[method];
      if (typeof original !== 'function') continue;
      try {
        (res as unknown as Record<string, unknown>)[method] = async () => {
          try {
            return await original.call(res);
          } catch (err) {
            if (timedOut && (err as Error)?.name === 'AbortError') {
              throw timeoutError();
            }
            throw err;
          } finally {
            cleanup();
          }
        };
      } catch {
        // ردّ غير قابل للتعديل — يبقى المؤقّت حياً حتى انتهاء
        // مهلته فيلغي القراءة المتجمدة على أي حال.
      }
    }
    const originalClone = res.clone;
    if (typeof originalClone === 'function') {
      try {
        (res as unknown as Record<string, unknown>).clone = () =>
          wrapBodyReader(originalClone.call(res));
      } catch {
        // كما أعلاه.
      }
    }
    return res;
  };

  if (!response.body && typeof response.json !== 'function') cleanup();
  return wrapBodyReader(response);
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetchWithTimeout(url);
  if (!response.ok) {
    throw new Error(`فشل الاتصال بالخادم (${response.status})`);
  }
  return (await response.json()) as T;
}

/**
 * تحقق شكل البيانات (الجولة ٣، 3-5): كان مسار الشبكة يتحقق من
 * الشكل وإصابة الكاش ترجع أي قيمة كما هي، فإدخال ناقص الحقول
 * (شكل قديم/تالف) يُخدم للأبد ويُسقط المستهلكين عند كل فتح.
 * الآن التحقق نفسه على الكاش والشبكة معاً؛ كاش غير صالح يُتجاهل
 * ويُعاد الجلب (ويُكتب فوقه).
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isValidAyah(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.text === 'string' &&
    value.text.length > 0 &&
    typeof value.numberInSurah === 'number'
  );
}

function isValidAyahList(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0 && value.every(isValidAyah);
}

function isValidMeta(value: unknown): value is QuranMeta {
  if (!isRecord(value)) return false;
  const surahs = value.surahs;
  const juzs = value.juzs;
  const pages = value.pages;
  if (!isRecord(surahs) || !isRecord(juzs) || !isRecord(pages)) return false;
  const surahRefs = surahs.references;
  if (
    !Array.isArray(surahRefs) ||
    surahRefs.length === 0 ||
    !surahRefs.every(
      (r) => isRecord(r) && typeof r.number === 'number' && typeof r.name === 'string'
    )
  ) {
    return false;
  }
  const isRefList = (refs: unknown): boolean =>
    Array.isArray(refs) &&
    refs.length > 0 &&
    refs.every(
      (r) => isRecord(r) && typeof r.surah === 'number' && typeof r.ayah === 'number'
    );
  return isRefList(juzs.references) && isRefList(pages.references);
}

function isValidSurahData(value: unknown): value is SurahData {
  return isRecord(value) && isValidAyahList(value.ayahs);
}

function isValidMushafPage(value: unknown): value is MushafPageData {
  return isRecord(value) && isValidAyahList(value.ayahs);
}

function isValidJuzData(
  value: unknown
): value is { number: number; ayahs: Ayah[] } {
  return isRecord(value) && isValidAyahList(value.ayahs);
}

function isValidAyahData(value: unknown): value is Ayah {
  return isValidAyah(value);
}

function isValidReciterList(value: unknown): value is Reciter[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (r) =>
        isRecord(r) &&
        typeof r.id === 'number' &&
        typeof r.name === 'string' &&
        Array.isArray(r.moshaf)
    )
  );
}

export const TAFSIR_EDITIONS = [
  { id: '14', label: 'تفسير ابن كثير (Quran.com)', source: 'qurancom' },
  { id: 'ar.muyassar', label: 'التفسير الميسر', source: 'alquran' },
  { id: 'ar.qurtubi', label: 'تفسير القرطبي', source: 'alquran' },
  { id: 'ar.jalalayn', label: 'تفسير الجلالين', source: 'alquran' },
  { id: 'ar.baghawi', label: 'تفسير البغوي', source: 'alquran' },
  { id: 'ar.waseet', label: 'التفسير الوسيط', source: 'alquran' },
] as const;

/**
 * ترجمات إنجليزية كخيارات عرض (143، 1.4.18) — ليست تفاسير.
 * en.sahih (صحيح الدولية): تحققنا حياً 2026-12-09 أن
 * `GET /v1/surah/<n>/en.sahih` يردّ بالشكل نفسه تماماً
 * كالإصدارات العربية (data.ayahs + edition.type 'translation').
 */
export const TRANSLATION_EDITIONS = [
  { id: 'en.sahih', label: 'ترجمة صحيح الدولية (إنجليزية)', source: 'alquran' },
] as const;

export interface QuranComTafsirAyahResult {
  text: string;
  resourceName: string;
}

export async function fetchIbnKathirByAyah(
  surahNumber: number,
  ayahNumber: number
): Promise<FetchResult<QuranComTafsirAyahResult>> {
  const safeSurah = Math.max(1, Math.min(114, surahNumber));
  const safeAyah = Math.max(1, ayahNumber);
  const cacheKey = `tafsir_qurancom_14_${safeSurah}_${safeAyah}`;

  const cached = await idbGet<QuranComTafsirAyahResult>(cacheKey);
  if (
    cached &&
    typeof cached.text === 'string' &&
    cached.text.length > 0 &&
    typeof cached.resourceName === 'string'
  ) {
    return { data: cached, fromCache: true };
  }

  const res = await fetchWithTimeout(`${QURAN_COM_TAFSIR_BASE}/14/by_ayah/${safeSurah}:${safeAyah}`);
  if (!res.ok) {
    throw new Error(`تعذر تحميل تفسير ابن كثير (${res.status})`);
  }
  const json = (await res.json()) as {
    tafsir?: {
      resource_id: number;
      resource_name: string;
      text: string;
    };
  };

  if (!json?.tafsir?.text) {
    throw new Error('لا يتوفر نص تفسير لهذه الآية');
  }

  const result: QuranComTafsirAyahResult = {
    text: json.tafsir.text,
    resourceName: json.tafsir.resource_name || 'ابن كثير',
  };

  await idbSet(cacheKey, result);
  return { data: result, fromCache: false };
}

export async function fetchQuranMeta(): Promise<FetchResult<QuranMeta>> {
  const cacheKey = 'meta_v1';
  const cached = await idbGet<QuranMeta>(cacheKey);
  if (isValidMeta(cached)) {
    return { data: cached, fromCache: true };
  }

  const json = await fetchJson<{ code: number; status: string; data: QuranMeta }>(
    `${ALQURAN_BASE}/meta`
  );
  if (!isValidMeta(json?.data)) {
    throw new Error('استجابة غير صالحة لبيانات الفهرس');
  }
  await idbSet(cacheKey, json.data);
  return { data: json.data, fromCache: false };
}

export async function fetchMushafPage(page: number): Promise<FetchResult<MushafPageData>> {
  const safePage = Math.max(1, Math.min(604, page));
  const cacheKey = `page_uthmani_${safePage}`;
  const cached = await idbGet<MushafPageData>(cacheKey);
  if (isValidMushafPage(cached)) {
    return { data: cached, fromCache: true };
  }

  const json = await fetchJson<{ code: number; data: MushafPageData }>(
    `${ALQURAN_BASE}/page/${safePage}/quran-uthmani`
  );
  if (!isValidMushafPage(json?.data)) {
    throw new Error(`تعذر تحميل الصفحة ${safePage}`);
  }
  await idbSet(cacheKey, json.data);
  return { data: json.data, fromCache: false };
}

export async function fetchSurahUthmani(surahNumber: number): Promise<FetchResult<SurahData>> {
  const safeSurah = Math.max(1, Math.min(114, surahNumber));
  const cacheKey = `surah_uthmani_${safeSurah}`;
  const cached = await idbGet<SurahData>(cacheKey);
  if (isValidSurahData(cached)) {
    return { data: cached, fromCache: true };
  }

  const json = await fetchJson<{ code: number; data: SurahData }>(
    `${ALQURAN_BASE}/surah/${safeSurah}/quran-uthmani`
  );
  if (!isValidSurahData(json?.data)) {
    throw new Error(`تعذر تحميل السورة رقم ${safeSurah}`);
  }
  await idbSet(cacheKey, json.data);
  return { data: json.data, fromCache: false };
}

export async function fetchJuzUthmani(juzNumber: number): Promise<FetchResult<{ number: number; ayahs: Ayah[] }>> {
  const safeJuz = Math.max(1, Math.min(30, juzNumber));
  const cacheKey = `juz_uthmani_${safeJuz}`;
  const cached = await idbGet<{ number: number; ayahs: Ayah[] }>(cacheKey);
  if (isValidJuzData(cached)) {
    return { data: cached, fromCache: true };
  }

  const json = await fetchJson<{ code: number; data: { number: number; ayahs: Ayah[] } }>(
    `${ALQURAN_BASE}/juz/${safeJuz}/quran-uthmani`
  );
  if (!isValidJuzData(json?.data)) {
    throw new Error(`تعذر تحميل الجزء رقم ${safeJuz}`);
  }
  await idbSet(cacheKey, json.data);
  return { data: json.data, fromCache: false };
}


export async function fetchTafsir(
  surahNumber: number,
  editionId = 'ar.muyassar'
): Promise<FetchResult<SurahData & { editionName?: string }>> {
  const safeSurah = Math.max(1, Math.min(114, surahNumber));
  const cacheKey = `tafsir_${editionId}_${safeSurah}_v2`;
  const cached = await idbGet<SurahData & { editionName?: string }>(cacheKey);
  if (isValidSurahData(cached)) {
    return { data: cached, fromCache: true };
  }

  const requestEdition = async (ed: string) => {
    const json = await fetchJson<{
      code: number;
      data: SurahData & { edition?: { identifier: string; name: string; type: string } };
    }>(`${ALQURAN_BASE}/surah/${safeSurah}/${ed}`);
    return json?.data;
  };

  let data = await requestEdition(editionId);

  if (!isValidAyahList(data?.ayahs) || data?.edition?.type !== 'tafsir') {
    data = await requestEdition('ar.muyassar');
  }

  if (!isValidAyahList(data?.ayahs)) {
    throw new Error(`تعذر تحميل التفسير للسورة ${safeSurah}`);
  }

  const result: SurahData & { editionName?: string } = {
    ...data,
    editionName: data.edition?.name ?? 'التفسير الميسر',
  };

  await idbSet(cacheKey, result);
  return { data: result, fromCache: false };
}

/**
 * يجلب ترجمة إنجليزية لسورة كاملة (143، 1.4.18) — عرض نص عادي
 * فقط، بلا ميزات التفسير. يرفض أي إصدار ليس نوعه 'translation'
 * (فلا يُعرض تفسيرٌ أبداً على أنه ترجمة)، ولا يرجع إلى الميسر
 * كما يفعل fetchTafsir — الترجمة إما صحيحة أو خطأ واضح.
 */
export async function fetchTranslation(
  surahNumber: number,
  editionId = 'en.sahih'
): Promise<FetchResult<SurahData & { editionName?: string }>> {
  const safeSurah = Math.max(1, Math.min(114, surahNumber));
  const cacheKey = `translation_${editionId}_${safeSurah}_v1`;
  const cached = await idbGet<SurahData & { editionName?: string }>(cacheKey);
  if (isValidSurahData(cached)) {
    return { data: cached, fromCache: true };
  }

  const json = await fetchJson<{
    code: number;
    data: SurahData & { edition?: { identifier: string; name: string; type: string } };
  }>(`${ALQURAN_BASE}/surah/${safeSurah}/${editionId}`);
  const data = json?.data;

  if (!isValidAyahList(data?.ayahs) || data?.edition?.type !== 'translation') {
    throw new Error(`تعذر تحميل الترجمة للسورة ${safeSurah}`);
  }

  const result: SurahData & { editionName?: string } = {
    ...data,
    editionName: data.edition?.name ?? 'Saheeh International',
  };

  await idbSet(cacheKey, result);
  return { data: result, fromCache: false };
}

export async function fetchAyahByNumber(globalAyahNumber: number): Promise<FetchResult<Ayah>> {
  const safeNum = Math.max(1, Math.min(6236, globalAyahNumber));
  const cacheKey = `ayah_uthmani_${safeNum}`;
  const cached = await idbGet<Ayah>(cacheKey);
  if (isValidAyahData(cached)) {
    return { data: cached, fromCache: true };
  }

  const json = await fetchJson<{ code: number; data: Ayah }>(
    `${ALQURAN_BASE}/ayah/${safeNum}/quran-uthmani`
  );
  if (!isValidAyahData(json?.data)) {
    throw new Error('تعذر جلب الآية من الخادم');
  }
  await idbSet(cacheKey, json.data);
  return { data: json.data, fromCache: false };
}

export async function searchQuran(query: string): Promise<SearchResponse> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { count: 0, matches: [] };
  }

  const encoded = encodeURIComponent(trimmed);
  const response = await fetchWithTimeout(`${ALQURAN_BASE}/search/${encoded}/all/ar`);
  if (response.status === 404) {
    return { count: 0, matches: [] };
  }
  if (!response.ok) {
    throw new Error(`تعذر إجراء البحث (${response.status})`);
  }
  const json = (await response.json()) as {
    code: number;
    data?: {
      count: number;
      matches: Array<
        SearchMatch & { edition?: { identifier?: string; type?: string } }
      >;
    };
  };
  if (!json?.data || !Array.isArray(json.data.matches)) {
    return { count: 0, matches: [] };
  }

  // Keep only Quran matches (exclude tafsir matches) and deduplicate by surah:ayah
  const seen = new Set<string>();
  const quranMatches = json.data.matches.filter((m) => !m.edition || m.edition.type === 'quran');
  // Prefer quran-uthmani / quran-simple first
  quranMatches.sort((a, b) => {
    const score = (id?: string) =>
      id === 'quran-uthmani' ? 0 : id === 'quran-simple' ? 1 : 2;
    return score(a.edition?.identifier) - score(b.edition?.identifier);
  });

  const unique: SearchMatch[] = [];
  for (const m of quranMatches) {
    const key = `${m.surah.number}:${m.numberInSurah}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push({
        ...m,
        text: m.text.replace(/^\uFEFF+/, '').trim(),
      });
    }
  }

  return {
    count: unique.length,
    matches: unique,
  };
}

interface RawMp3Reciter {
  id: number;
  name: string;
  letter?: string;
  moshaf?: Moshaf[];
  moshef?: Moshaf[];
}

/**
 * ترتيب مصاحف القارئ (1.4.16): المرتل الحفصي الكامل أولاً.
 * مطابقة الـ id وحدها كانت تخدع: مصحف عبد الباسط رقم 51 (مطابق
 * لرقم القارئ) هو «المصحف المجود» لا المرتل — المرتل مصحف 53
 * (r3). مطابقة الـ id الآن كسر تعادل فقط (100 نقطة).
 * النقاط: مرتل 1000، حفص عن عاصم 500، اكتمال 114 سورة 200.
 */
export function scoreMoshafForReciter(moshaf: Moshaf, reciterId: number): number {
  const name = moshaf.name ?? '';
  return (
    (name.includes('مرتل') ? 1000 : 0) +
    (name.includes('حفص عن عاصم') ? 500 : 0) +
    (moshaf.surah_total === 114 ? 200 : moshaf.surah_total || 0) +
    (moshaf.id === reciterId ? 100 : 0)
  );
}

export async function fetchAllowedReciters(): Promise<FetchResult<Reciter[]>> {
  const cacheKey = 'reciters_allowed_v5_partial';
  const cached = await idbGet<ReciterCacheEntry>(cacheKey);
  // القائمة الجزئية محفوظة مع طابع زمني (168): تُستخدم 24 ساعة
  // حتى لو غاب قارئ — لا إعادة جلب عند كل تشغيل.
  if (cached && isValidReciterList(cached.data)) {
    const ageMs = Date.now() - (cached.savedAt ?? 0);
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < RECITER_CACHE_TTL_MS) {
      return { data: cached.data, fromCache: true };
    }
  }

  const json = await fetchJson<{ reciters?: RawMp3Reciter[] }>(MP3QURAN_RECITERS_URL);
  const all = json?.reciters ?? [];
  const allowedSet = new Set<number>(ALLOWED_RECITER_IDS);

  const filtered: Reciter[] = [];
  for (const id of ALLOWED_RECITER_IDS) {
    const match = all.find((r) => Number(r.id) === id);
    if (match && allowedSet.has(Number(match.id))) {
      const moshafs = (match.moshaf ?? match.moshef ?? []).map((m) => ({
        ...m,
        server: m.server.endsWith('/') ? m.server : `${m.server}/`,
      }));
      // المصحف المرتل الحفصي الكامل أولاً (scoreMoshafForReciter) —
      // لا مطابقة id وحدها (فخ عبد الباسط: 51 مجوَّد، 53 مرتل).
      moshafs.sort((a, b) => scoreMoshafForReciter(b, Number(match.id)) - scoreMoshafForReciter(a, Number(match.id)));

      filtered.push({
        id: Number(match.id),
        name: match.name,
        letter: match.letter,
        moshaf: moshafs,
      });
    }
  }

  if (filtered.length === 0) {
    throw new Error('لم يتم العثور على بيانات القرّاء المعتمدين من الخادم');
  }

  // تُحفَظ القائمة الجزئية أيضاً (مع طابعها الزمني) — لا تُرفَض
  // لمجرد غياب قارئ؛ الغائب يُعرض باسمه «غير متاح حالياً» (168).
  await idbSet(cacheKey, {
    data: filtered,
    savedAt: Date.now(),
  } satisfies ReciterCacheEntry);
  return { data: filtered, fromCache: false };
}

/** أسماء القرّاء المعتمدين (من mp3quran — تحققنا 2026-12-02/03). */
export const RECITER_NAMES: Record<number, string> = {
  112: 'محمد صديق المنشاوي',
  109: 'محمد أيوب',
  92: 'ياسر الدوسري',
  137: 'أحمد بن حميد بن طالب',
  81: 'فارس عباد',
  118: 'محمود خليل الحصري',
  123: 'مشاري العفاسي',
  51: 'عبدالباسط عبدالصمد',
  30: 'سعد الغامدي',
  54: 'عبدالرحمن السديس',
};

/** أسماء القرّاء المعتمدين الغائبين عن القائمة المجلوبة (168). */
export function getUnavailableReciterNames(reciters: Reciter[]): string[] {
  const present = new Set(reciters.map((r) => r.id));
  const missing: string[] = [];
  for (const id of ALLOWED_RECITER_IDS) {
    if (!present.has(id)) missing.push(RECITER_NAMES[id] ?? `القارئ رقم ${id}`);
  }
  return missing;
}

export function getSurahAudioUrl(moshaf: Moshaf, surahNumber: number): string {
  const server = moshaf.server.endsWith('/') ? moshaf.server : `${moshaf.server}/`;
  const padded = String(surahNumber).padStart(3, '0');
  return `${server}${padded}.mp3`;
}

/**
 * عينة صوتية للآية من cdn.islamic.network.
 * تتوفر العينات لأربعة قرّاء (112 المنشاوي، 109 محمد أيوب، 118
 * الحصري، 123 العفاسي)؛ لبقية القرّاء يُرجَع صوت المنشاوي كبديل
 * مع `isFallback: true` حتى يعرض المشغّل بصراحة أنها عينة بديلة،
 * بدل إيهام المستخدم بأنه يسمع قارئه المختار.
 * (تحقّقنا 2026-12-03: ياسر الدوسري وفارس عباد وعبد الباسط
 * والسديس أرجعوا 403 على cdn.islamic.network — حتى برأس عادي
 * بلا Range — فلا عينة لهم هناك؛ وأحمد بن حميد بن طالب وسعد
 * الغامدي لا إصدار صوتي لهما أصلاً في alquran.cloud، فلا معرّف
 * يُفحص. لا عينة مُدّعاة لأيٍّ من الستة.)
 * (1.4.18) أُعيد الفحص حياً 2026-12-09: السديس
 * (ar.abdurrahmaansudais) وعبد الباسط (ar.abdulbasitmurattal
 * وar.abdulsamad) والدوسري (ar.yasseraldossari) وفارس عباد
 * (ar.faresabbad وar.farisabbad) — الآيتان 1 و2، Range + GET
 * كامل — كلها 403؛ والضوابط ar.husary/ar.alafasy/ar.minshawi
 * ترد 206 في الجولة نفسها. فأُغلق البند «لا شيء مثبت» بلا إضافة.
 */
export function getAyahSampleAudio(reciterId: number, globalAyahNumber: number): { url: string; reciterName: string; isFallback: boolean } {
  const info = AYAH_SAMPLE_AUDIO_BASES[reciterId];
  if (info) {
    return {
      url: `${info.url}/${globalAyahNumber}.mp3`,
      reciterName: info.name,
      isFallback: false,
    };
  }
  return {
    url: `${DEFAULT_AYAH_SAMPLE_FALLBACK.url}/${globalAyahNumber}.mp3`,
    reciterName: DEFAULT_AYAH_SAMPLE_FALLBACK.name,
    isFallback: true,
  };
}

export function getAvailableSurahsForMoshaf(moshaf?: Moshaf): Set<number> {
  if (!moshaf?.surah_list) return new Set();
  const nums = moshaf.surah_list
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 114);
  return new Set(nums);
}
