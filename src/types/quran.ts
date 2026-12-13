export type AppTab =
  | 'mushaf'
  | 'daily'
  | 'reciters'
  | 'understanding'
  | 'khatma'
  | 'settings';

export type ThemeMode = 'light' | 'sepia' | 'dark' | 'system';

export interface SurahReference {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: 'Meccan' | 'Medinan' | string;
}

export interface PageOrJuzRef {
  surah: number;
  ayah: number;
}

export interface QuranMeta {
  surahs: {
    count: number;
    references: SurahReference[];
  };
  juzs: {
    count: number;
    references: PageOrJuzRef[];
  };
  pages: {
    count: number;
    references: PageOrJuzRef[];
  };
}

export interface Ayah {
  number: number; // global 1..6236
  text: string;
  numberInSurah: number;
  juz: number;
  page: number;
  hizbQuarter?: number;
  sajda?: boolean | { id: number; recommended: boolean; obligatory: boolean };
  surah?: SurahReference;
}

export interface MushafPageData {
  number: number;
  ayahs: Ayah[];
  surahs?: Record<string, SurahReference>;
}

export interface SurahData {
  number: number;
  name: string;
  englishName: string;
  revelationType: string;
  numberOfAyahs: number;
  ayahs: Ayah[];
}

export interface SearchMatch {
  number: number;
  text: string;
  numberInSurah: number;
  surah: SurahReference;
  page?: number;
}

export interface SearchResponse {
  count: number;
  matches: SearchMatch[];
}

export interface Moshaf {
  id: number;
  name: string;
  server: string;
  surah_total: number;
  moshaf_type: number;
  surah_list: string;
}

export interface Reciter {
  id: number;
  name: string;
  letter?: string;
  moshaf: Moshaf[];
}

export interface BookmarkItem {
  id: string; // `${page}` or `${surah}:${ayah}`
  type: 'page' | 'ayah';
  page: number;
  surahNumber?: number;
  surahName?: string;
  ayahNumber?: number;
  ayahText?: string;
  createdAt: number;
}

export interface LastReadPosition {
  page: number;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  updatedAt: number;
}

export interface KhatmaState {
  dailyGoalPages: number;
  completedPages: number[]; // unique pages 1..604 marked read
  todayDate: string; // YYYY-MM-DD
  pagesReadToday: number;
  reminderEnabled: boolean;
  reminderTime: string; // HH:MM
  /** وقت تذكير ثانٍ اختياري (181). */
  reminderEnabled2?: boolean;
  reminderTime2?: string; // HH:MM
  /** تذكير الفوات المسائي «لم تقرأ وردك بعد» (181). */
  eveningNudgeEnabled?: boolean;
  eveningNudgeTime?: string; // HH:MM
  /** سجل صفحات بترتيب الإضافة (162) — يحدد أي صفحة يحذفها −1. */
  pageLog?: Array<{ page: number; date: string }>;
  /** خطة ختمة بالمدة (138): عدد أيام الخطة المختارة (30/60/90/180/365). */
  khatmaPlanDays?: number;
  /** تاريخ بدء الخطة YYYY-MM-DD. */
  khatmaPlanStartedOn?: string;
  /** الصفحات المنجزة عند بدء الخطة — أساس «المتوقع حتى اليوم». */
  khatmaPlanStartCompleted?: number;
}

export interface AppSettings {
  theme: ThemeMode;
  fontSize: number; // 18..38 px
  defaultReciterId: number; // one of 112, 109, 92, 137, 81, 118, 123, 51, 30, 54
  tajweedEnabled: boolean;
  /** إبقاء الشاشة مضيئة أثناء القراءة (177، Wake Lock) — افتراضياً مغلق. */
  keepAwake?: boolean;
  /** تمرير تلقائي صامت في الوضع النصي (177) — افتراضياً مغلق. */
  autoScrollEnabled?: boolean;
  /** سرعة التمرير التلقائي 1..5 — الافتراضي 2. */
  autoScrollSpeed?: number;
  /** عرض صفحتين متجاورتين في الوضع الأفقي (183) — افتراضياً مغلق. */
  spreadEnabled?: boolean;
  /** كتاب التفسير المختار من المكتبة (معرّف Quran.com: 14 ابن
   * كثير، 16 الميسر، 91 السعدي، 90 القرطبي، 94 البغوي،
   * 93 الوسيط) — غيابه يعني الافتراضي 14،
   * فيبقى إعداد/نسخة قديمة صالحة كما هي. */
  tafsirBookId?: number;
  /** حجم خط جسم التفسير px (16..26) — غيابه يعني الافتراضي 19،
   *  فيبقى إعداد/نسخة قديمة صالحة كما هي. */
  tafsirFontSize?: number;
  /** خط آيات المصحف المختار (معرّف من QURAN_FONTS) — غيابه
   *  يعني أن المستخدم لم يختر بنفسه فيسري الافتراضي
   *  (DigitalKhatt New Madina)، فيبقى إعداد/نسخة قديمة
   *  صالحة كما هي. */
  quranFontId?: string;
  /** علم اختيار صريح للخط: يُضبط عند اختيار المستخدم خطاً
   *  بنفسه (إعدادات أو وصول سريع) فلا يغيّره أي افتراضي
   *  لاحق — ولو اختار خط المجمع نفسه. */
  quranFontChosen?: boolean;
  /** وضع الصفحة النصية: أسطر الوضع النصي مجمعة صفحاتٍ من
   *  ١٥ سطراً بإطار كالمصحف المطبوع (أمر علي 2026-12-11)
   *  — افتراضياً مغلق، وغيابه يعني مغلقاً فيبقى إعداد/نسخة
   *  قديمة صالحة كما هي. */
  textPageMode?: boolean;
}
