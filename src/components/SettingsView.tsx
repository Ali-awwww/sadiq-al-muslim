import { Check, ExternalLink, Loader2, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { UpdateInstallButton } from './UpdateInstallButton';
import {
  DEFAULT_AYAH_SAMPLE_FALLBACK,
  ALQURAN_BASE,
  MP3QURAN_RECITERS_URL,
  resolveTafsirBook,
  TAFSIR_BOOKS,
} from '../lib/api';
import { toArabicDigits, userErrorMessage } from '../lib/arabic';
import { QURAN_FONTS, resolveSettingsQuranFont } from '../lib/quranFonts';
import {
  buildBackupJson,
  parseBackupJson,
  shareBackupFile,
  writeBackupDataToStorage,
} from '../lib/backup';
import {
  ALFURQAN_SVG_PAGE_BASE,
  clearAllCaches,
  getCacheStats,
} from '../lib/cache';
import { syncWirdReminderFromStorage } from '../lib/nativeReminders';
import {
  CURRENT_VERSION,
  fetchLatestRelease,
  getUpdateSummary,
  isNewerVersion,
} from '../lib/updateCheck';
import type { AppSettings, Reciter, ThemeMode } from '../types/quran';
import type { UpdateInfo } from '../lib/updateCheck';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  reciters: Reciter[];
}

export function SettingsView({
  settings,
  onUpdateSettings,
  reciters,
}: SettingsViewProps) {
  const [cacheStats, setCacheStats] = useState<{
    textEntries: number;
    dataEntries: number;
    mushafPageEntries: number;
    audioEntries: number;
  } | null>(null);
  const [clearing, setClearing] = useState(false);
  const [clearedNotice, setClearedNotice] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<
    'idle' | 'checking' | 'latest' | 'available' | 'error'
  >('idle');
  const [latestUpdate, setLatestUpdate] = useState<UpdateInfo | null>(null);
  // نسخة احتياطية (187): تصدير/استيراد العلامات والتقدم والإعدادات.
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [pendingImport, setPendingImport] = useState<Record<
    string,
    unknown
  > | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  // تأكيد مدمّر (الجولة ٤، 2-2): التركيز الأولي على «إلغاء»
  // الموسوم data-dialog-safe لا على «نعم، استورد».
  const importDialogRef = useDialogFocus(
    pendingImport !== null,
    () => setPendingImport(null),
    { initialFocus: 'safe' }
  );

  const refreshStats = useCallback(async () => {
    const stats = await getCacheStats();
    setCacheStats(stats);
  }, []);

  useEffect(() => {
    void refreshStats();
  }, [refreshStats]);

  const handleClearCache = async () => {
    setClearing(true);
    setClearedNotice(null);
    try {
      // رسالة صادقة بحسب النتيجة الفعلية لا نجاح دائم (3-32).
      const { cleared, failed } = await clearAllCaches();
      await refreshStats();
      setClearedNotice(
        failed === 0
          ? 'تم مسح ذاكرة التخزين المؤقت بنجاح'
          : cleared > 0
            ? 'مُسح جزء من ذاكرة التخزين المؤقت، وتعذّر مسح الباقي — حاول مجدداً'
            : 'تعذّر مسح ذاكرة التخزين المؤقت — حاول مجدداً'
      );
      setTimeout(() => setClearedNotice(null), 4000);
    } finally {
      setClearing(false);
    }
  };

  const handleCheckUpdate = async () => {
    setUpdateStatus('checking');
    setLatestUpdate(null);
    const info = await fetchLatestRelease();
    if (!info) {
      setUpdateStatus('error');
      return;
    }
    if (isNewerVersion(info.version, CURRENT_VERSION)) {
      setLatestUpdate(info);
      setUpdateStatus('available');
    } else {
      setUpdateStatus('latest');
    }
  };

  // 187: تصدير النسخة الاحتياطية عبر مشاركة النظام (ملف) — أبداً
  // عبر <a download> (لا يحفظ شيئاً في WebView أندرويد).
  const handleExportBackup = async () => {
    setBackupNotice(null);
    setBackupError(null);
    setExportingBackup(true);
    try {
      const json = buildBackupJson(window.localStorage);
      const result = await shareBackupFile(json);
      if (result === 'shared') {
        setBackupNotice('تمت مشاركة النسخة الاحتياطية — احفظ الملف في مكان آمن.');
      } else if (result === 'cancelled') {
        // إلغاء المستخدم ليس «غير مدعومة» (3-33).
        setBackupNotice('أُلغيت مشاركة النسخة الاحتياطية — لم يُصدَّر شيء.');
      } else {
        setBackupError(
          'مشاركة الملفات غير مدعومة على هذا الجهاز، فلا يمكن تصدير النسخة الاحتياطية منه حالياً.'
        );
      }
    } catch {
      setBackupError('تعذّر تصدير النسخة الاحتياطية.');
    } finally {
      setExportingBackup(false);
    }
  };

  const handleImportFileSelected = async (file: File | null) => {
    setBackupNotice(null);
    setBackupError(null);
    if (!file) return;
    try {
      const text = await file.text();
      const data = parseBackupJson(text);
      setPendingImport(data);
    } catch (err) {
      setBackupError(
        userErrorMessage(err, 'تعذّر قراءة ملف النسخة الاحتياطية.')
      );
    }
  };

  // 187: الاستيراد بعد التأكيد — كتابة فوق بيانات قائمة، ثم إعادة
  // مزامنة التذكير، ثم إعادة تحميل التطبيق لقراءة البيانات الجديدة.
  const handleConfirmImport = () => {
    if (!pendingImport) return;
    try {
      // وضع النوم محفوظ نصاً خاماً — writeBackupDataToStorage
      // يكتبه كما كان فلا يضيع باقتباس مزدوج (2-1).
      writeBackupDataToStorage(pendingImport, window.localStorage);
    } catch {
      setBackupError('تعذّر إكمال كتابة البيانات المستوردة.');
      setPendingImport(null);
      return;
    }
    setPendingImport(null);
    setBackupNotice('تم الاستيراد — يُعاد تحميل التطبيق الآن.');
    // مهلة لمزامنة التذكير (3-16): وعد معلّق لا يعلّق إعادة
    // التحميل للأبد — بعد ٥ ثوانٍ يُعاد التحميل على أي حال،
    // ومرة واحدة فقط.
    let reloaded = false;
    const reloadOnce = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    const syncTimeout = new Promise<void>((resolve) =>
      setTimeout(resolve, 5000)
    );
    void Promise.race([syncWirdReminderFromStorage(), syncTimeout]).finally(
      reloadOnce
    );
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-5 pb-8 space-y-6">
      <header className="border-b border-neutral-200 dark:border-neutral-800 pb-4">
        <h1 className="text-xl sm:text-2xl font-bold text-black dark:text-white">
          الإعدادات
        </h1>
      </header>

      {/* Theme Selector */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3">
        <h2 className="text-sm font-bold text-black dark:text-white">المظهر</h2>
        <div className="grid grid-cols-4 gap-2">
          {(
            [
              { id: 'light', label: 'فاتح' },
              { id: 'sepia', label: 'ورقي' },
              { id: 'dark', label: 'داكن' },
              { id: 'system', label: 'النظام' },
            ] as Array<{ id: ThemeMode; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={settings.theme === opt.id}
              onClick={() =>
                onUpdateSettings((prev) => ({ ...prev, theme: opt.id }))
              }
              className={`min-h-[44px] rounded-xl text-xs font-bold transition-colors ${
                settings.theme === opt.id
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'border border-neutral-200 text-neutral-700 hover:border-black dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Font Size */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-black dark:text-white">حجم خط المصحف</h2>
          <span className="text-xs font-bold tabular-nums text-neutral-500 dark:text-neutral-400">
            {toArabicDigits(settings.fontSize)} بكسل
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings((prev) => ({
                ...prev,
                fontSize: Math.max(18, prev.fontSize - 2),
              }))
            }
            aria-label="تصغير حجم الخط"
            className="flex h-10 min-w-12 px-2 items-center justify-center rounded-xl border border-neutral-200 text-xs font-bold dark:border-neutral-800"
          >
            تصغير
          </button>
          <input
            type="range"
            aria-label="حجم خط المصحف"
            aria-valuetext={`${toArabicDigits(settings.fontSize)} بكسل`}
            min={18}
            max={38}
            step={1}
            value={settings.fontSize}
            onChange={(e) =>
              onUpdateSettings((prev) => ({
                ...prev,
                fontSize: Number(e.target.value),
              }))
            }
            className="flex-1 accent-black dark:accent-white"
          />
          <button
            type="button"
            onClick={() =>
              onUpdateSettings((prev) => ({
                ...prev,
                fontSize: Math.min(38, prev.fontSize + 2),
              }))
            }
            aria-label="تكبير حجم الخط"
            className="flex h-10 min-w-12 px-2 items-center justify-center rounded-xl border border-neutral-200 text-xs font-bold dark:border-neutral-800"
          >
            تكبير
          </button>
        </div>

        <div className="mushaf-page-surface rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 text-center">
          <p
            className="font-quran text-black dark:text-white leading-[2.1]"
            style={{ fontSize: `${settings.fontSize}px` }}
          >
            بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ﴿١﴾
          </p>
        </div>
      </section>

      {/* خط المصحف: خيارات مضمّنة محلياً، كل خط بعينة حية
          بخطه نفسه ليختار المستخدم بعينه (أمر علي 2026-12-11).
          الاختيار يُفعَّل فوراً في كل مواضع الآيات ويُحفظ. */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-black dark:text-white">
            خط المصحف
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            الخط المختار هو المعروض في الوضع النصي وورقة الآية
            وآية اليوم واقتباسات التفسير، ويُحفظ اختيارك على
            الجهاز.
          </p>
        </div>

        <div className="space-y-2" role="group" aria-label="اختيار خط المصحف">
          {QURAN_FONTS.map((font) => {
            const selected =
              resolveSettingsQuranFont(settings).id === font.id;
            return (
              <button
                key={font.id}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    quranFontId: font.id,
                    // اختيار صريح: لا يغيّره أي افتراضي لاحق.
                    quranFontChosen: true,
                  }))
                }
                className="flex w-full min-h-[48px] items-center justify-between gap-3 rounded-xl border border-neutral-200 px-4 py-3 text-start dark:border-neutral-800"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-black dark:text-white">
                    {font.name}
                  </span>
                  <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                    {font.description}
                  </span>
                  <span
                    aria-hidden="true"
                    className="mt-2 block text-black dark:text-white"
                    style={{
                      fontFamily: font.family,
                      fontSize: Math.round(26 * font.sizeScale),
                      lineHeight: font.lineHeight,
                    }}
                  >
                    ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًۭى
                    لِّلْمُتَّقِينَ
                  </span>
                </span>
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                    selected
                      ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                      : 'border-neutral-300 dark:border-neutral-700'
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Default Reciter & Tajweed (Understanding tab only —
          text mode shows plain Uthmani text, Ali 2026-12-11) */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
        <div>
          <label
            htmlFor="default-reciter-select"
            className="mb-2 block text-sm font-bold text-black dark:text-white"
          >
            القارئ الافتراضي
          </label>
          <select
            id="default-reciter-select"
            value={settings.defaultReciterId}
            onChange={(e) =>
              onUpdateSettings((prev) => ({
                ...prev,
                defaultReciterId: Number(e.target.value),
              }))
            }
            className="w-full min-h-[44px] rounded-xl border border-neutral-200 bg-white px-3 text-sm font-semibold text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:focus:border-white"
          >
            {reciters.length > 0 ? (
              reciters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))
            ) : (
              <option value={settings.defaultReciterId}>
                جارٍ تحميل قائمة القرّاء…
              </option>
            )}
          </select>
        </div>

        <button
          type="button"
          aria-pressed={settings.tajweedEnabled}
          onClick={() =>
            onUpdateSettings((prev) => ({
              ...prev,
              tajweedEnabled: !prev.tajweedEnabled,
            }))
          }
          className="flex w-full min-h-[48px] items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 text-sm font-semibold dark:border-neutral-800"
        >
          <span>ألوان التجويد في تبويب التفسير (إرشادية)</span>
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full border ${
              settings.tajweedEnabled
                ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                : 'border-neutral-300 dark:border-neutral-700'
            }`}
          >
            {settings.tajweedEnabled && <Check className="h-3.5 w-3.5" />}
          </span>
        </button>
      </section>

      {/* مكتبة التفسير: كتاب واحد مختار يُفعَّل فوراً في كل
          موضع يعرض تفسيراً ويُحفظ على الجهاز (أمر علي 2026-12-11) */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-black dark:text-white">
            كتاب التفسير
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            الكتاب المختار هو المعروض في تبويب التفسير وورقة تفسير
            الآية، ويُحفظ اختيارك على الجهاز.
          </p>
        </div>

        <div className="space-y-2" role="group" aria-label="اختيار كتاب التفسير">
          {TAFSIR_BOOKS.map((book) => {
            const selected =
              resolveTafsirBook(settings.tafsirBookId).id === book.id;
            return (
              <button
                key={book.id}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    tafsirBookId: book.id,
                  }))
                }
                className="flex w-full min-h-[48px] items-center justify-between gap-3 rounded-xl border border-neutral-200 px-4 py-3 text-start dark:border-neutral-800"
              >
                <span>
                  <span className="block text-sm font-semibold text-black dark:text-white">
                    {book.name}
                  </span>
                  <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                    {book.author} · المصدر: {book.source}
                  </span>
                </span>
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                    selected
                      ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                      : 'border-neutral-300 dark:border-neutral-700'
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* القراءة: إبقاء الشاشة مضيئة + تمرير تلقائي + صفحتان (177/183) */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
        <h2 className="text-sm font-bold text-black dark:text-white">القراءة</h2>

        <button
          type="button"
          onClick={() =>
            onUpdateSettings((prev) => ({
              ...prev,
              keepAwake: !prev.keepAwake,
            }))
          }
          aria-pressed={settings.keepAwake ?? false}
          className="flex w-full min-h-[48px] items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 text-sm font-semibold dark:border-neutral-800"
        >
          <span>إبقاء الشاشة مضيئة أثناء القراءة</span>
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full border ${
              settings.keepAwake
                ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                : 'border-neutral-300 dark:border-neutral-700'
            }`}
          >
            {settings.keepAwake && <Check className="h-3.5 w-3.5" />}
          </span>
        </button>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings((prev) => ({
                ...prev,
                autoScrollEnabled: !prev.autoScrollEnabled,
              }))
            }
            aria-pressed={settings.autoScrollEnabled ?? false}
            className="flex w-full min-h-[48px] items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 text-sm font-semibold dark:border-neutral-800"
          >
            <span>تمرير تلقائي في الوضع النصي (يتوقف أثناء التلاوة)</span>
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                settings.autoScrollEnabled
                  ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                  : 'border-neutral-300 dark:border-neutral-700'
              }`}
            >
              {settings.autoScrollEnabled && <Check className="h-3.5 w-3.5" />}
            </span>
          </button>
          {settings.autoScrollEnabled && (
            <div className="flex flex-wrap items-center gap-3 px-1">
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                سرعة التمرير
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">بطيء</span>
              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 4, 5].map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        autoScrollSpeed: speed,
                      }))
                    }
                    aria-pressed={(settings.autoScrollSpeed ?? 2) === speed}
                    className={`min-h-[44px] min-w-[44px] rounded-lg px-3 text-xs font-bold tabular-nums ${
                      (settings.autoScrollSpeed ?? 2) === speed
                        ? 'bg-black text-white dark:bg-white dark:text-black'
                        : 'border border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    {toArabicDigits(speed)}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">سريع</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            onUpdateSettings((prev) => ({
              ...prev,
              textPageMode: !prev.textPageMode,
            }))
          }
          aria-pressed={settings.textPageMode ?? false}
          className="flex w-full min-h-[48px] items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 text-sm font-semibold dark:border-neutral-800"
        >
          <span>وضع الصفحة النصية (١٥ سطراً في الصفحة كالمصحف المطبوع)</span>
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full border ${
              settings.textPageMode
                ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                : 'border-neutral-300 dark:border-neutral-700'
            }`}
          >
            {settings.textPageMode && <Check className="h-3.5 w-3.5" />}
          </span>
        </button>
        <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
          في الوضع النصي تُجمَع الأسطر صفحاتٍ مؤطرة من ١٥ سطراً،
          ومع خط ديجيتال خط تُضبط الأسطر بالكشيدة على عرض الصفحة.
        </p>

        <button
          type="button"
          onClick={() =>
            onUpdateSettings((prev) => ({
              ...prev,
              spreadEnabled: !prev.spreadEnabled,
            }))
          }
          aria-pressed={settings.spreadEnabled ?? false}
          className="flex w-full min-h-[48px] items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 text-sm font-semibold dark:border-neutral-800"
        >
          <span>العرض المزدوج (صفحتان) في الوضع الأفقي</span>
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full border ${
              settings.spreadEnabled
                ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                : 'border-neutral-300 dark:border-neutral-700'
            }`}
          >
            {settings.spreadEnabled && <Check className="h-3.5 w-3.5" />}
          </span>
        </button>
        <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
          للشاشات العريضة فقط، والفاتحة تبقى منفردة.
        </p>
      </section>

      {/* Offline Cache Management */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-black dark:text-white">
              ذاكرة التخزين المؤقت
            </h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
              {cacheStats
                ? `صفحات مصحف محفوظة: ${toArabicDigits(cacheStats.mushafPageEntries)} · بيانات ونصوص محفوظة (فهرس وتفسير وتوقيتات): ${toArabicDigits(cacheStats.dataEntries)} · صوتيات محفوظة: ${toArabicDigits(cacheStats.audioEntries)}`
                : 'جارٍ حساب المحفوظ…'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={clearing}
            onClick={() => void handleClearCache()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 text-xs font-bold text-black hover:bg-neutral-50 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-950 disabled:opacity-50"
          >
            {clearing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            <span>مسح ذاكرة التخزين المؤقت</span>
          </button>
          {clearedNotice && (
            <span
              role="status"
              className="text-xs font-semibold text-black dark:text-white"
            >
              {clearedNotice}
            </span>
          )}
        </div>
      </section>

      {/* نسخة احتياطية (187): العلامات والتقدم والإعدادات */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3">
        <h2 className="text-sm font-bold text-black dark:text-white">
          نسخة احتياطية
        </h2>
        <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
          تصدير العلامات والتقدم والإعدادات كملف لاستيراده لاحقاً،
          مثلاً على هاتف آخر.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingBackup}
            onClick={() => void handleExportBackup()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-black"
          >
            {exportingBackup && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>تصدير نسخة احتياطية</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-5 py-2.5 text-xs font-bold text-black hover:bg-neutral-50 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-950"
          >
            <span>استيراد نسخة احتياطية</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            aria-label="اختيار ملف نسخة احتياطية"
            className="hidden"
            onChange={(e) => {
              void handleImportFileSelected(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
        </div>
        {backupNotice && (
          <p
            role="status"
            className="text-xs font-semibold text-black dark:text-white"
          >
            {backupNotice}
          </p>
        )}
        {backupError && (
          <p
            role="alert"
            className="text-xs font-semibold text-neutral-600 dark:text-neutral-400"
          >
            {backupError}
          </p>
        )}
      </section>

      {/* حوار تأكيد الاستيراد: الكتابة فوق بيانات قائمة لا تحدث بنقرة واحدة. */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs"
          onClick={() => setPendingImport(null)}
        >
          <div
            ref={importDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="تأكيد استيراد النسخة الاحتياطية"
            className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-black shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-black dark:text-white">
              استيراد النسخة الاحتياطية؟
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
              ستُكتب بيانات النسخة (العلامات، التقدم، الإعدادات) فوق
              بياناتك الحالية — هل أنت متأكد؟
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmImport}
                className="min-h-[44px] flex-1 rounded-xl bg-black px-4 text-sm font-bold text-white dark:bg-white dark:text-black"
              >
                نعم، استورد
              </button>
              <button
                type="button"
                data-dialog-safe
                onClick={() => setPendingImport(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-neutral-300 px-4 text-sm font-bold text-black dark:border-neutral-700 dark:text-white"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Updates */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3">
        <h2 className="text-sm font-bold text-black dark:text-white">التحديثات</h2>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
            الإصدار الحالي
          </span>
          <span
            dir="ltr"
            className="text-xs font-bold tabular-nums text-black dark:text-white"
          >
            {CURRENT_VERSION}
          </span>
        </div>
        <div>
          <button
            type="button"
            disabled={updateStatus === 'checking'}
            onClick={() => void handleCheckUpdate()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-black"
          >
            {updateStatus === 'checking' && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            <span>التحقق من وجود تحديث</span>
          </button>
        </div>
        {updateStatus === 'latest' && (
          <p
            role="status"
            className="text-xs font-semibold text-black dark:text-white"
          >
            إصدارك هو الأحدث
          </p>
        )}
        {updateStatus === 'error' && (
          <p
            role="alert"
            className="text-xs font-semibold text-neutral-600 dark:text-neutral-400"
          >
            تعذّر التحقق من وجود تحديث، تحقق من اتصالك بالإنترنت وحاول مجدداً
          </p>
        )}
        {updateStatus === 'available' && latestUpdate && (
          <div
            role="status"
            className="space-y-2 rounded-xl border border-neutral-200 dark:border-neutral-800 p-3"
          >
            <p className="text-xs font-bold text-black dark:text-white">
              يوجد تحديث جديد{' '}
              <span dir="ltr" className="tabular-nums">
                {latestUpdate.version}
              </span>
            </p>
            {getUpdateSummary(latestUpdate.body) && (
              <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                {getUpdateSummary(latestUpdate.body)}
              </p>
            )}
            <div>
              <UpdateInstallButton
                apkUrl={latestUpdate.apkUrl}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-bold text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-black"
              >
                <span>
                  تحديث التطبيق إلى{' '}
                  <span dir="ltr" className="tabular-nums">
                    {latestUpdate.version}
                  </span>
                </span>
                <ExternalLink className="h-4 w-4 shrink-0" />
              </UpdateInstallButton>
            </div>
          </div>
        )}
      </section>

      {/* About & Real API Data Sources */}
      <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3">
        <h2 className="text-sm font-bold text-black dark:text-white">
          عن تطبيق صديق المسلم ومصادر البيانات
        </h2>
        <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
          يجلب التطبيق صفحات المصحف والنص القرآني العثماني والتفسير
          والتلاوات من المصادر التالية، ويحفظ بعضها على جهازك للقراءة
          والاستماع دون اتصال.
        </p>
        <div>
          <button
            type="button"
            onClick={() =>
              window.open('https://apps-showcase.pages.dev', '_blank', 'noopener,noreferrer')
            }
            className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-black px-5 py-2.5 text-xs font-bold text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-black"
          >
            <span>معرض تطبيقاتنا</span>
            <ExternalLink className="h-4 w-4 shrink-0" />
          </button>
        </div>
        <ul className="space-y-2 text-xs">
          <li className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
            <span className="font-semibold text-black dark:text-white">
              صفحات المصحف (SVG) — الفرقان (alfurqan.online)
            </span>
            <a
              href={ALFURQAN_SVG_PAGE_BASE}
              target="_blank"
              rel="noreferrer"
              dir="ltr"
              className="inline-flex min-h-[40px] items-center gap-1 py-1 text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white underline break-all"
            >
              <span>{ALFURQAN_SVG_PAGE_BASE}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </li>
          <li className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
            <span className="font-semibold text-black dark:text-white">
              كتب التفسير (ابن كثير، الميسر، السعدي، القرطبي، البغوي، الوسيط) — Quran.com
            </span>
            <a
              href="https://api.quran.com/api/v4/tafsirs"
              target="_blank"
              rel="noreferrer"
              dir="ltr"
              className="inline-flex min-h-[40px] items-center gap-1 py-1 text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white underline break-all"
            >
              <span>https://api.quran.com/api/v4/tafsirs</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </li>
          <li className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
            <span className="font-semibold text-black dark:text-white">
              النص العثماني والترجمة الإنجليزية والبحث — AlQuran Cloud
            </span>
            <a
              href={ALQURAN_BASE}
              target="_blank"
              rel="noreferrer"
              dir="ltr"
              className="inline-flex min-h-[40px] items-center gap-1 py-1 text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white underline break-all"
            >
              <span>{ALQURAN_BASE}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </li>
          <li className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
            <span className="font-semibold text-black dark:text-white">
              التلاوات الصوتية للقرّاء — MP3Quran
            </span>
            <a
              href={MP3QURAN_RECITERS_URL}
              target="_blank"
              rel="noreferrer"
              dir="ltr"
              className="inline-flex min-h-[40px] items-center gap-1 py-1 text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white underline break-all"
            >
              <span>{MP3QURAN_RECITERS_URL}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </li>
          <li className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
            <span className="font-semibold text-black dark:text-white">
              عينات تلاوة الآيات الفردية — Islamic Network CDN
            </span>
            <a
              href={DEFAULT_AYAH_SAMPLE_FALLBACK.url}
              target="_blank"
              rel="noreferrer"
              dir="ltr"
              className="inline-flex min-h-[40px] items-center gap-1 py-1 text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white underline break-all"
            >
              <span>{DEFAULT_AYAH_SAMPLE_FALLBACK.url}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}
