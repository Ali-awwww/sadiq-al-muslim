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
import { discardResponseBody, fetchWithTimeout } from './fetchTimeout';

// مهلة الجلب موحّدة في fetchTimeout.ts (الجولة ٤، 4-11) بمهلة
// تجمّد تشمل الجسم (2-9)؛ إعادة التصدير تبقي واجهة الاستدعاء
// الحالية (updateCheck والاختبارات) كما هي.
export { fetchWithTimeout };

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

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetchWithTimeout(url);
  if (!response.ok) {
    await discardResponseBody(response);
    throw new Error(`فشل الاتصال بالخادم (${response.status})`);
  }
  return (await response.json()) as T;
}

/**
 * تحقق شكل البيانات (الجولة ٣، 3-5؛ قُوّي في الجولة ٤، 2-12):
 * كان مسار الشبكة يتحقق من الشكل وإصابة الكاش ترجع أي قيمة كما
 * هي، فإدخال ناقص الحقول (شكل قديم/تالف) يُخدم للأبد ويُسقط
 * المستهلكين عند كل فتح. التحقق نفسه على الكاش والشبكة معاً،
 * ويشترط الآن الحقول التي يستهلكها الكود فعلاً — لا النص وحده:
 * رقم السورة واسمها وعدد آياتها، ورقم الآية العالمي وصفحتها،
 * وenglishName وعدد الآيات في الفهرس (البحث يستدعي
 * englishName.toLowerCase() والحسابات تعتمد numberOfAyahs)،
 * وعناصر moshaf كاملة (الخادم والقائمة والعدد). كاش ناقص
 * يُتجاهل ويُعاد الجلب ويُكتب فوقه، فلا يُخدم ناقصاً للأبد.
 * وعند تمرير الرقم المطلوب يُتحقق من الهوية أيضاً: بيانات
 * سورة/صفحة/آية أخرى لا تُقبل تحت طلب هذه.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isValidAyah(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNonEmptyString(value.text) &&
    typeof value.numberInSurah === 'number' &&
    value.numberInSurah >= 1 &&
    // الرقم العالمي والصفحة يستهلكهما الوضع النصي والمزامنة.
    typeof value.number === 'number' &&
    value.number >= 1 &&
    typeof value.page === 'number' &&
    value.page >= 1 &&
    value.page <= 604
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
      (r) =>
        isRecord(r) &&
        typeof r.number === 'number' &&
        isNonEmptyString(r.name) &&
        // البحث في الشاشتين: s.englishName.toLowerCase()
        isNonEmptyString(r.englishName) &&
        // حسابات الآيات العالمية تعتمد numberOfAyahs.
        typeof r.numberOfAyahs === 'number' &&
        r.numberOfAyahs >= 1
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

function isValidSurahData(
  value: unknown,
  expectedSurah?: number
): value is SurahData {
  return (
    isRecord(value) &&
    typeof value.number === 'number' &&
    (expectedSurah === undefined || value.number === expectedSurah) &&
    isNonEmptyString(value.name) &&
    typeof value.numberOfAyahs === 'number' &&
    value.numberOfAyahs >= 1 &&
    isValidAyahList(value.ayahs)
  );
}

function isValidMushafPage(
  value: unknown,
  expectedPage?: number
): value is MushafPageData {
  return (
    isRecord(value) &&
    typeof value.number === 'number' &&
    (expectedPage === undefined || value.number === expectedPage) &&
    isValidAyahList(value.ayahs)
  );
}

function isValidAyahData(value: unknown, expectedGlobal?: number): value is Ayah {
  return (
    isValidAyah(value) &&
    (expectedGlobal === undefined ||
      (value as Record<string, unknown>).number === expectedGlobal)
  );
}

function isValidMoshaf(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    isNonEmptyString(value.name) &&
    // getSurahAudioUrl يستدعي server.endsWith — غيابه يُسقط التشغيل.
    isNonEmptyString(value.server) &&
    typeof value.surah_total === 'number' &&
    typeof value.surah_list === 'string'
  );
}

function isValidReciterList(value: unknown): value is Reciter[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (r) =>
        isRecord(r) &&
        typeof r.id === 'number' &&
        isNonEmptyString(r.name) &&
        Array.isArray(r.moshaf) &&
        r.moshaf.every(isValidMoshaf)
    )
  );
}

/**
 * مكتبة التفسير القابلة للاختيار (أمر علي 2026-12-11): ستة
 * كتب عربية من مصدر واحد Quran.com API v4 — ابن كثير 14،
 * التفسير الميسر 16، تفسير السعدي 91، تفسير القرطبي 90،
 * تفسير البغوي 94، التفسير الوسيط 93 (طنطاوي). تحققنا حياً
 * 2026-12-11 أن الستة ترد بالشكل نفسه (tafsir.resource_id +
 * text HTML) من `GET /tafsirs/<id>/by_ayah/<surah>:<ayah>`.
 * الجلالين غير موجود عربياً في المصدر فلا يُضاف.
 *
 * الاسم المعروض من تعريفنا لا من resource_name: المصدر يسمّي
 * الميسر «المیسر» بياء فارسية والسعدي «Arabic Saddi Tafseer»
 * والقرطبي والبغوي والوسيط بأسماء إنجليزية — المستخدم يرى
 * اسم الكتاب العربي الصحيح دائماً.
 */
export interface TafsirBook {
  /** معرّف المصدر في Quran.com API v4. */
  id: number;
  name: string;
  author: string;
  source: string;
}

export const TAFSIR_BOOKS: readonly TafsirBook[] = [
  { id: 14, name: 'تفسير ابن كثير', author: 'الحافظ ابن كثير', source: 'Quran.com' },
  {
    id: 16,
    name: 'التفسير الميسر',
    author: 'نخبة من العلماء بإشراف مجمع الملك فهد لطباعة المصحف الشريف',
    source: 'Quran.com',
  },
  {
    id: 91,
    name: 'تفسير السعدي',
    author: 'عبد الرحمن بن ناصر السعدي',
    source: 'Quran.com',
  },
  {
    id: 90,
    name: 'تفسير القرطبي',
    author: 'أبو عبد الله محمد بن أحمد القرطبي',
    source: 'Quran.com',
  },
  {
    id: 94,
    name: 'تفسير البغوي',
    author: 'أبو محمد الحسين بن مسعود البغوي',
    source: 'Quran.com',
  },
  {
    id: 93,
    name: 'التفسير الوسيط',
    author: 'محمد سيد طنطاوي',
    source: 'Quran.com',
  },
] as const;

export const DEFAULT_TAFSIR_BOOK_ID = 14;

/** الكتاب لمعرّف محفوظ — مجهول/غائب يرجع لابن كثير الافتراضي،
 * والواجهة تعرض الكتاب المحلول نفسه فلا ادعاء كاذب. */
export function resolveTafsirBook(id: number | undefined | null): TafsirBook {
  return TAFSIR_BOOKS.find((b) => b.id === id) ?? TAFSIR_BOOKS[0];
}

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
  /** اسم الكتاب من تعريفنا (TAFSIR_BOOKS) لا resource_name. */
  resourceName: string;
  /** هوية الآية التي جُلب لها النص (الجولة ٤، 2-8) — تُختم في
   * الكاش ويتحقق منها العارض قبل العرض، كما في فرعي
   * الترجمة/التفسير. إدخالات كاش قديمة بلا ختم تُعاد جلبها. */
  surah: number;
  ayah: number;
  /** كتاب التفسير الذي جُلب منه النص — ختم هوية ثانٍ: نص كتاب
   * لا يُعرض تحت اسم كتاب آخر. إدخالات كاش ابن كثير القديمة
   * بلا هذا الحقل تُعامل كتابَ 14 (هي منه فعلاً) وتبقى صالحة. */
  bookId: number;
}

/**
 * يجلب تفسير آية من كتاب مختار في مكتبة التفسير. لكل كتاب
 * مفتاح كاش مستقل (مفتاح ابن كثير القديم نفسه فيبقى كاشه
 * صالحاً)، والتحقق من هوية الرد (verse_key وresource_id)
 * يطابق الكتاب والآية المطلوبين. الفشل أو غياب النص خطأ
 * عربي يسمّي الكتاب — لا تبديل صامت لكتاب آخر أبداً.
 */
export async function fetchTafsirByAyah(
  bookId: number,
  surahNumber: number,
  ayahNumber: number
): Promise<FetchResult<QuranComTafsirAyahResult>> {
  const book = resolveTafsirBook(bookId);
  const safeSurah = Math.max(1, Math.min(114, surahNumber));
  const safeAyah = Math.max(1, ayahNumber);
  const cacheKey = `tafsir_qurancom_${book.id}_${safeSurah}_${safeAyah}`;

  const cached = await idbGet<QuranComTafsirAyahResult>(cacheKey);
  if (
    cached &&
    typeof cached.text === 'string' &&
    cached.text.length > 0 &&
    typeof cached.resourceName === 'string' &&
    // تحقق هوية (2-8): إدخال لآية أخرى (أو قديم بلا ختم) لا
    // يُعرض تحت عنوان الآية المطلوبة — يُعاد الجلب ويُكتب فوقه.
    cached.surah === safeSurah &&
    cached.ayah === safeAyah &&
    // ختم الكتاب: إدخال قديم بلا bookId هو ابن كثير حصراً.
    (cached.bookId ?? DEFAULT_TAFSIR_BOOK_ID) === book.id
  ) {
    return {
      data: { ...cached, resourceName: book.name, bookId: book.id },
      fromCache: true,
    };
  }

  const res = await fetchWithTimeout(
    `${QURAN_COM_TAFSIR_BASE}/${book.id}/by_ayah/${safeSurah}:${safeAyah}`
  );
  if (!res.ok) {
    await discardResponseBody(res);
    throw new Error(`تعذر تحميل ${book.name} (${res.status})`);
  }
  const json = (await res.json()) as {
    tafsir?: {
      resource_id?: number;
      resource_name?: string;
      text?: string;
      verse_key?: string;
    };
  };

  if (!json?.tafsir?.text) {
    throw new Error(`لا يتوفر نص تفسير لهذه الآية في ${book.name}`);
  }
  // تحقق هوية الرد (2-8): إن حمل الرد verse_key أو resource_id
  // وجب أن يطابقا الطلب (سورة:آية، الكتاب المختار) — رد لآية
  // أو كتاب آخر لا يُختم باسم المطلوب ولا يُعرض.
  if (
    json.tafsir.verse_key !== undefined &&
    json.tafsir.verse_key !== `${safeSurah}:${safeAyah}`
  ) {
    throw new Error(`لا يتوفر نص تفسير لهذه الآية في ${book.name}`);
  }
  if (
    json.tafsir.resource_id !== undefined &&
    json.tafsir.resource_id !== book.id
  ) {
    throw new Error(`لا يتوفر نص تفسير لهذه الآية في ${book.name}`);
  }

  const result: QuranComTafsirAyahResult = {
    text: json.tafsir.text,
    resourceName: book.name,
    surah: safeSurah,
    ayah: safeAyah,
    bookId: book.id,
  };

  await idbSet(cacheKey, result);
  return { data: result, fromCache: false };
}

/** ابن كثير تحديداً — غلاف رفيع فوق fetchTafsirByAyah يبقي
 * واجهة الاستدعاء والاختبارات القائمة كما هي. */
export async function fetchIbnKathirByAyah(
  surahNumber: number,
  ayahNumber: number
): Promise<FetchResult<QuranComTafsirAyahResult>> {
  return fetchTafsirByAyah(DEFAULT_TAFSIR_BOOK_ID, surahNumber, ayahNumber);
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
  if (isValidMushafPage(cached, safePage)) {
    return { data: cached, fromCache: true };
  }

  const json = await fetchJson<{ code: number; data: MushafPageData }>(
    `${ALQURAN_BASE}/page/${safePage}/quran-uthmani`
  );
  if (!isValidMushafPage(json?.data, safePage)) {
    throw new Error(`تعذر تحميل الصفحة ${safePage}`);
  }
  await idbSet(cacheKey, json.data);
  return { data: json.data, fromCache: false };
}

export async function fetchSurahUthmani(surahNumber: number): Promise<FetchResult<SurahData>> {
  const safeSurah = Math.max(1, Math.min(114, surahNumber));
  const cacheKey = `surah_uthmani_${safeSurah}`;
  const cached = await idbGet<SurahData>(cacheKey);
  if (isValidSurahData(cached, safeSurah)) {
    return { data: cached, fromCache: true };
  }

  const json = await fetchJson<{ code: number; data: SurahData }>(
    `${ALQURAN_BASE}/surah/${safeSurah}/quran-uthmani`
  );
  if (!isValidSurahData(json?.data, safeSurah)) {
    throw new Error(`تعذر تحميل السورة رقم ${safeSurah}`);
  }
  await idbSet(cacheKey, json.data);
  return { data: json.data, fromCache: false };
}

/**
 * يجلب ترجمة إنجليزية لسورة كاملة (143، 1.4.18) — عرض نص عادي
 * فقط، بلا ميزات التفسير. يرفض أي إصدار ليس نوعه 'translation'
 * (فلا يُعرض تفسيرٌ أبداً على أنه ترجمة)، ولا تبديل صامت
 * لغيرها — الترجمة إما صحيحة أو خطأ واضح.
 */
export async function fetchTranslation(
  surahNumber: number,
  editionId = 'en.sahih'
): Promise<FetchResult<SurahData & { editionName?: string }>> {
  const safeSurah = Math.max(1, Math.min(114, surahNumber));
  const cacheKey = `translation_${editionId}_${safeSurah}_v1`;
  const cached = await idbGet<SurahData & { editionName?: string }>(cacheKey);
  if (isValidSurahData(cached, safeSurah)) {
    return { data: cached, fromCache: true };
  }

  const json = await fetchJson<{
    code: number;
    data: SurahData & { edition?: { identifier: string; name: string; type: string } };
  }>(`${ALQURAN_BASE}/surah/${safeSurah}/${editionId}`);
  const data = json?.data;

  if (!isValidSurahData(data, safeSurah) || data?.edition?.type !== 'translation') {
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
  if (isValidAyahData(cached, safeNum)) {
    return { data: cached, fromCache: true };
  }

  const json = await fetchJson<{ code: number; data: Ayah }>(
    `${ALQURAN_BASE}/ayah/${safeNum}/quran-uthmani`
  );
  if (!isValidAyahData(json?.data, safeNum)) {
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
  if (!response.ok) {
    await discardResponseBody(response);
    if (response.status === 404) {
      return { count: 0, matches: [] };
    }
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
      const moshafs = (match.moshaf ?? match.moshef ?? [])
        // عناصر ناقصة (بلا خادم مثلاً) تُسقَط بدل إسقاط الجلب
        // كله عند m.server.endsWith (الجولة ٤، 2-12).
        .filter(isValidMoshaf)
        .map((m) => ({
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
