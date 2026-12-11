/**
 * خطوط آيات المصحف القابلة للاختيار (أمر علي 2026-12-11:
 * «قم باضافة خطوط اخرى الشكل لا يعجبني» — خط المجمع بدا له
 * رفيعاً باهتاً في الوضع النصي). ثلاثة عشر خطاً مضمّناً محلياً
 * كلها في public/fonts/ بلا أي CDN:
 *
 * - kfgqpc: خط مجمع الملك فهد العثماني (رسم مصحف المدينة)،
 *   ترخيص المجمع المضمّن فيه (KFGQPC-EULA.txt) — كان
 *   الافتراضي حتى v1.5.6 وبقي في القائمة لمن يريده.
 * - amiri-quran: Amiri Quran v1.003 من مشروع Amiri
 *   (aliftype)، SIL OFL 1.1 (AmiriQuran-OFL.txt)، مصمم
 *   لطباعة المصحف بالرسم العثماني.
 * - scheherazade: Scheherazade New v4.500 من SIL Global،
 *   SIL OFL 1.1 (ScheherazadeNew-OFL.txt)، نسخي عريض واضح
 *   مصمم للنصوص العربية المشكولة كاملة.
 * - lateef: Lateef v4.400 من SIL Global، SIL OFL 1.1
 *   (Lateef-OFL.txt)، نسخي انسيابي.
 * - توسيع 2026-12-11 بأمر علي «اضف اكبر عدد ممكن واجملها»:
 *   DigitalKhatt New/Old Madina من مستودعات DigitalKhatt
 *   الرسمية، وKitab من nuqayah/kitab-font، وHarmattan و
 *   Noto Naskh Arabic وMada وNoto Sans Arabic وIBM Plex
 *   Sans Arabic من google/fonts، وAmiri القائم — كلها
 *   SIL OFL 1.1 بنصوص تراخيصها بجانب ملفاتها، وفُحصت
 *   تغطيتها لعلامات الرسم العثماني قبل الاعتماد. الخطوط
 *   ذات الاسم المحفوظ (Harmattan وPlex) مضمّنة أصلية
 *   دون تقليص أو تحويل، وDigitalKhatt بصيغته الأصلية
 *   woff2، والبقية مقلَّصة woff2.
 *
 * مصدر خطوط Google مستودع google/fonts
 * الرسمي (ofl/<family>)، وتُحقق من جدول أسماء كل خط ومن
 * تغطيته لعلامات الرسم العثماني (الوقف والسجدة والألف
 * الخنجرية ونهاية الآية والأرقام العربية) قبل الاعتماد، ثم
 * قُلّصت محارفها على العربية وعلاماتها بصيغة woff2 (الترخيص
 * يجيز التعديل) فصارت 60–102KB للخط. Amiri Quran وحده
 * ينقصه U+FDF2 (ﷲ) وبعض محارف غير عثمانية، فيسندها بديل
 * Amiri في السلسلة.
 *
 * التفعيل: App ينشر عائلة الخط المختار في متغير CSS
 * --quran-font-family على الجذر، و.font-quran واقتباسات
 * التفسير تقرآن المتغير — فيسري الاختيار فوراً على كل مواضع
 * الآيات دون تمرير خاصية لكل مكوّن.
 */
export interface QuranFont {
  id: string;
  /** الاسم المعروض في الإعدادات. */
  name: string;
  /** وصف قصير صادق لطابع الخط ومصدره. */
  description: string;
  /** سلسلة font-family كاملة مع بدائل محلية. */
  family: string;
  /**
   * معامل حجم نسبي: الخطوط تختلف في الحضور عند البكسل نفسه
   * (Lateef أصغر بكثير من غيره) — يُضرب به حجم الوضع النصي
   * وعينة الإعدادات حتى يبقى الحضور متقارباً بين الخيارات.
   */
  sizeScale: number;
  /** ارتفاع سطر الوضع النصي لهذا الخط حتى لا يُقصّ التشكيل. */
  lineHeight: number;
  /**
   * سماكة إضافية خفيفة (px) تُرسم حول الحرف بـ
   * -webkit-text-stroke لحضور أثقل يقارب مرجع علي —
   * الخطوط بلا محور وزن (DigitalKhatt محوراه LTAT/RTAT
   * للكشيدة لا للوزن) فهذه أصدق وسيلة وزن في WebView،
   * وقيمتها صغيرة حتى لا تنغلق عيون الحروف.
   */
  strokePx: number;
  /**
   * هل للخط محورا كشيدة LTAT/RTAT (DigitalKhatt وحده)؟
   * بهما تُضبط الأسطر على العرض الكامل بتطويل الوصلات.
   */
  kashidaAxes?: boolean;
}

export const QURAN_FONTS: readonly QuranFont[] = [
  {
    id: 'kfgqpc',
    name: 'خط مجمع الملك فهد',
    description: 'رسم مصحف المدينة العثماني',
    family: "'KFGQPC HAFS Uthmanic Script', 'Amiri Quran', 'Amiri', Georgia, serif",
    sizeScale: 1,
    lineHeight: 2.1,
    strokePx: 0.3,
  },
  {
    id: 'digitalkhatt-new',
    name: 'ديجيتال خط — المدينة الجديد',
    description: 'محاكاة رقمية دقيقة لمصحف المدينة الحديث — الافتراضي',
    family: "'DigitalKhatt New Madina', 'Amiri Quran', 'Amiri', serif",
    sizeScale: 1.28,
    lineHeight: 2.1,
    strokePx: 0.45,
    kashidaAxes: true,
  },
  {
    id: 'digitalkhatt-old',
    name: 'ديجيتال خط — المدينة القديم',
    description: 'طابع مصحف المدينة القديم برسم عثماني أصيل',
    family: "'DigitalKhatt Old Madina', 'Amiri Quran', 'Amiri', serif",
    sizeScale: 1.28,
    lineHeight: 2.1,
    strokePx: 0.45,
    kashidaAxes: true,
  },
  {
    id: 'scheherazade',
    name: 'شهرزاد الجديد',
    description: 'نسخي واضح ثقيل الحروف، من SIL',
    family: "'Scheherazade New', 'Amiri', Georgia, serif",
    sizeScale: 0.95,
    lineHeight: 2.2,
    strokePx: 0.15,
  },
  {
    id: 'amiri-quran',
    name: 'أميري قرآن',
    description: 'نسخي عريض مصمم لطباعة المصحف بالرسم العثماني',
    family: "'Amiri Quran', 'Amiri', Georgia, serif",
    sizeScale: 1,
    lineHeight: 2.2,
    strokePx: 0.15,
  },
  {
    id: 'kitab',
    name: 'كتاب',
    description: 'نسخي كلاسيكي مصمم للنص القرآني',
    family: "'Kitab', 'Amiri', Georgia, serif",
    sizeScale: 0.95,
    lineHeight: 2.15,
    strokePx: 0.3,
  },
  {
    id: 'harmattan',
    name: 'هرمطان',
    description: 'نسخي واضح بأسلوب مغاربي، من SIL',
    family: "'Harmattan', 'Amiri', Georgia, serif",
    sizeScale: 1,
    lineHeight: 2.1,
    strokePx: 0.3,
  },
  {
    id: 'noto-naskh',
    name: 'نوتو نسخ عربي',
    description: 'نسخي حديث نظيف وواضح على الشاشة',
    family: "'Noto Naskh Arabic', 'Amiri', Georgia, serif",
    sizeScale: 0.95,
    lineHeight: 2.1,
    strokePx: 0.3,
  },
  {
    id: 'amiri',
    name: 'أميري',
    description: 'نسخي كلاسيكي أنيق للنصوص المشكولة',
    family: "'Amiri', Georgia, serif",
    sizeScale: 1,
    lineHeight: 2.2,
    strokePx: 0.15,
  },
  {
    id: 'mada',
    name: 'مدى',
    description: 'عربي حديث بسيط وواضح',
    family: "'Mada', 'Amiri', Georgia, serif",
    sizeScale: 0.9,
    lineHeight: 2.1,
    strokePx: 0.3,
  },
  {
    id: 'noto-sans',
    name: 'نوتو سانس عربي',
    description: 'حديث بلا زوائد، شديد الوضوح على الشاشة',
    family: "'Noto Sans Arabic', 'Amiri', sans-serif",
    sizeScale: 0.9,
    lineHeight: 2.1,
    strokePx: 0.3,
  },
  {
    id: 'plex-sans',
    name: 'IBM Plex Sans Arabic',
    description: 'حديث متوازن وواضح، من IBM',
    family: "'IBM Plex Sans Arabic', 'Amiri', sans-serif",
    sizeScale: 0.9,
    lineHeight: 2.1,
    strokePx: 0.3,
  },
  {
    id: 'lateef',
    name: 'لطيف',
    description: 'نسخي انسيابي خفيف، من SIL',
    family: "'Lateef', 'Amiri', Georgia, serif",
    sizeScale: 1.3,
    lineHeight: 2.1,
    strokePx: 0.3,
  },
] as const;

/**
 * الافتراضي لمن لم يختر خطاً بنفسه (توصية المقارنة المرجعية
 * 2026-12-11، أمر علي): DigitalKhatt New Madina — الأقرب
 * لصفحة المدينة والأثقل على الشاشة، وهو ما يعالج رفض علي
 * خط المجمع الرفيع بصرياً. من اختار خطاً صراحة لا يُمس.
 */
export const DEFAULT_QURAN_FONT_ID = 'digitalkhatt-new';

/** الافتراضي السابق حتى v1.5.6 — كان يُكتب تلقائياً في
 * الإعدادات مع أي حفظ، فلا يعني وحده اختياراً صريحاً. */
export const LEGACY_DEFAULT_QURAN_FONT_ID = 'kfgqpc';

/** الخط لمعرّف محفوظ — مجهول/غائب يرجع للافتراضي الحالي،
 * والواجهة تعرض الخط المحلول نفسه فلا ادعاء كاذب
 * (كمنهج resolveTafsirBook). */
export function resolveQuranFont(
  id: string | undefined | null
): QuranFont {
  return (
    QURAN_FONTS.find((f) => f.id === id) ??
    QURAN_FONTS.find((f) => f.id === DEFAULT_QURAN_FONT_ID) ??
    QURAN_FONTS[0]
  );
}

/**
 * الخط الفعلي من إعدادات المستخدم: اختيار صريح
 * (quranFontChosen) يُحترم كما هو ولو كان خط المجمع؛
 * واختيار قديم لخط غير الافتراضي السابق يُحترم أيضاً؛
 * أما غياب الاختيار — أو قيمة الافتراضي السابق المكتوبة
 * تلقائياً بلا علم اختيار — فيعني «لم يختر بنفسه» فيسري
 * الافتراضي الجديد. ملاحظة أمانة: من اختار خط المجمع
 * صراحة في v1.5.5–v1.5.6 قبل وجود علم الاختيار لا يمكن
 * تمييزه من القيمة التلقائية، فيسري عليه الافتراضي الجديد
 * مرة، وخط المجمع باقٍ في القائمة يعيد اختياره بنقرة
 * فيثبت بعلم الاختيار.
 */
export function resolveSettingsQuranFont(settings: {
  quranFontId?: string;
  quranFontChosen?: boolean;
}): QuranFont {
  if (settings.quranFontChosen) {
    return resolveQuranFont(settings.quranFontId);
  }
  if (
    settings.quranFontId &&
    settings.quranFontId !== LEGACY_DEFAULT_QURAN_FONT_ID
  ) {
    return resolveQuranFont(settings.quranFontId);
  }
  return resolveQuranFont(DEFAULT_QURAN_FONT_ID);
}
