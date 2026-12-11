/**
 * محرك تخطيط أسطر الوضع النصي بالكشيدة الحقيقية (أمر علي
 * 2026-12-11 20:01: «نفّذ الكل: كشيدة وحجم أكبر وترويسة
 * أغنى» — مرجعه أسطر تملأ العرض من الحافة إلى الحافة).
 *
 * الآلية: خط DigitalKhatt (الافتراضي) خط متغير بمحورين
 * LTAT/RTAT (-20..20) هما محورا تطويل الوصلات يساراً
 * ويميناً — الكشيدة نفسها داخل رسم الحرف المنحني، كما
 * يفعل الخطاط، لا تباعد كلمات (تمديد محاذاة CSS
 * ملغي بأمر علي ولا يعود) ولا إدخال حرف تطويل في النص
 * (نص الآيات لا يُمس حرفاً: لا U+0640 يُزرع في DOM).
 * تُقاس العروض فعلياً في WebView نفسه (canvas measureText
 * مع fontVariationSettings) فيحلّ المحرك قيمة المحور لكل
 * سطر حتى يبلغ عرضه عرض العمود — قياس حي لا افتراض، فإن
 * لم يدعم المحرك المحاور رجع العرض لفقرة متدفقة صادقة.
 *
 * محركان بحسب سلوك محرك التصيير المقاس وقت التشغيل:
 * - مستمر: قيمة محور كسرية واحدة للسطر كله (بحث ثنائي).
 * - متدرج: بعض المحركات (FreeType/CFF2 مثلاً) لا تستجيب
 *   إلا لقيم صحيحة — عندها توزَّع زيادات صحيحة على كلمات
 *   السطر بحسب مكسب كل كلمة المقاس.
 *
 * هذا الملف نقي بلا DOM: القياس يأتي من الخارج (MeasureFn)
 * فيُختبر بمقاييس وهمية مستمرة ومتدرجة معاً.
 */

export interface LayoutToken {
  kind: 'word' | 'marker';
  /** نص الكلمة كما هو من المصدر، أو أرقام علامة نهاية الآية. */
  text: string;
  ayahGlobal: number;
  ayahInSurah: number;
  /** العرض المقاس عند محور صفر (للعلامة: عرضها الكلي بالحشوة). */
  width: number;
}

export interface LayoutLine {
  tokens: LayoutToken[];
  /** عرض السطر الطبيعي عند محور صفر شاملاً المسافات. */
  naturalWidth: number;
  /** قيمة محور LTAT/RTAT للسطر كله (المحرك المستمر). */
  axis: number;
  /** قيم محور لكل رمز (المحرك المتدرج) — غيابه يعني axis. */
  tokenAxes?: number[];
  /** هل مُدّ السطر فعلاً ليملأ العرض؟ */
  justified: boolean;
}

export type MeasureFn = (text: string, axis: number) => number;
export type KashidaEngineKind = 'continuous' | 'stepped' | 'none';

/** أقصى قيمة محور نسمح بها — فوقها يتشوه الرسم. */
export const KASHIDA_MAX_AXIS = 4;
/** أقصى نسبة فراغ نمدّها؛ سطر أفرغ من ذلك يبقى طبيعياً
 *  بدل كشيدة مبالغ فيها (آخر سطر، سطر قبل ترويسة...). */
export const KASHIDA_MAX_SLACK_RATIO = 0.42;

/**
 * فحص سلوك محرك التصيير بمقياس حقيقي: نص عينة عند محور
 * صفر ونصف واثنين. لا تغيّر عند ٢ = لا دعم؛ تغيّر عند نصف
 * = مستمر؛ تغيّر عند ٢ فقط = متدرج.
 */
export function probeKashidaEngine(measure: MeasureFn): KashidaEngineKind {
  const sample = 'ٱلْكِتَٰبُ لِلْمُتَّقِينَ';
  const w0 = measure(sample, 0);
  if (!Number.isFinite(w0) || w0 <= 0) return 'none';
  const w2 = measure(sample, 2);
  if (!Number.isFinite(w2) || w2 <= w0 + 1) return 'none';
  const wHalf = measure(sample, 0.5);
  return wHalf > w0 + 0.5 ? 'continuous' : 'stepped';
}

/**
 * كسر الأسطر جشعاً: كل سطر يأخذ أكبر عدد من الرموز يبقى
 * عرضه الطبيعي ضمن عرض العمود. علامة نهاية الآية تلتصق
 * بآخر كلمة من آيتها فلا تبدأ سطراً وحدها إن أمكن — إن لم
 * تتسع مع كلمتها انتقلت معها للسطر التالي.
 */
export function breakLines(
  tokens: LayoutToken[],
  lineWidth: number,
  spaceWidth: number
): LayoutLine[] {
  const lines: LayoutLine[] = [];
  let current: LayoutToken[] = [];
  let currentWidth = 0;

  const flush = () => {
    if (current.length === 0) return;
    lines.push({
      tokens: current,
      naturalWidth: currentWidth,
      axis: 0,
      justified: false,
    });
    current = [];
    currentWidth = 0;
  };

  for (const token of tokens) {
    const added =
      current.length === 0 ? token.width : spaceWidth + token.width;
    if (current.length > 0 && currentWidth + added > lineWidth) {
      // علامة نهاية آية لا تفتح سطراً: إن كانت العلامة وحدها
      // الفائضة، اسحب آخر كلمة معها إلى السطر التالي.
      if (token.kind === 'marker' && current.length === 1) {
        // كلمة وحيدة ثم علامة فائضة: تبقى العلامة مع كلمتها
        // ولو تجاوز السطر العرض قليلاً — لا تفتح سطراً وحدها أبداً.
        current.push(token);
        currentWidth += added;
        continue;
      }
      if (token.kind === 'marker' && current.length > 1) {
        const lastWord = current[current.length - 1];
        const rest = current.slice(0, -1);
        const restWidth =
          rest.reduce((sum, t) => sum + t.width, 0) +
          spaceWidth * Math.max(0, rest.length - 1);
        lines.push({
          tokens: rest,
          naturalWidth: restWidth,
          axis: 0,
          justified: false,
        });
        current = [lastWord, token];
        currentWidth = lastWord.width + spaceWidth + token.width;
        continue;
      }
      flush();
      current = [token];
      currentWidth = token.width;
    } else {
      current.push(token);
      currentWidth += added;
    }
  }
  flush();
  return lines;
}

/** نص كلمات السطر للقياس (العلامات عرض ثابت لا يتمدد). */
function lineWordsText(line: LayoutLine): string {
  return line.tokens
    .filter((t) => t.kind === 'word')
    .map((t) => t.text)
    .join(' ');
}

function markersWidth(line: LayoutLine, spaceWidth: number): number {
  return line.tokens
    .filter((t) => t.kind === 'marker')
    .reduce((sum, t) => sum + t.width + spaceWidth, 0);
}

/**
 * حل قيمة محور السطر (محرك مستمر): بحث ثنائي على قياس
 * حي حتى يبلغ عرض الكلمات الممدودة الهدف (عرض العمود
 * ناقص عرض العلامات الثابت). لا تمديد إن كان الفراغ
 * أكبر من النسبة القصوى أو السطر آخر أسطر السورة.
 */
export function solveLineAxis(
  line: LayoutLine,
  lineWidth: number,
  spaceWidth: number,
  measure: MeasureFn,
  isLastLine: boolean
): LayoutLine {
  if (isLastLine) return line;
  const slack = lineWidth - line.naturalWidth;
  if (slack <= 1 || slack / lineWidth > KASHIDA_MAX_SLACK_RATIO) {
    return line;
  }
  const text = lineWordsText(line);
  if (!text) return line;
  const target = lineWidth - markersWidth(line, spaceWidth);
  const atMax = measure(text, KASHIDA_MAX_AXIS);
  if (!Number.isFinite(atMax) || atMax <= measure(text, 0) + 1) {
    return line;
  }
  if (atMax <= target) {
    return { ...line, axis: KASHIDA_MAX_AXIS, justified: atMax > line.naturalWidth };
  }
  let lo = 0;
  let hi = KASHIDA_MAX_AXIS;
  for (let i = 0; i < 10; i += 1) {
    const mid = (lo + hi) / 2;
    if (measure(text, mid) < target) lo = mid;
    else hi = mid;
  }
  // القيمة الدنيا من القوس حتى لا يتجاوز السطر العرض.
  return { ...line, axis: lo, justified: lo > 0.01 };
}

/**
 * توزيع زيادات صحيحة على كلمات السطر (محرك متدرج لا
 * يستجيب للكسور): كل خطوة تختار الكلمة ذات أكبر مكسب
 * عرض مقاس للزيادة التالية ما دام المجموع لا يتجاوز
 * الهدف، حتى يمتلئ السطر أو تنفد الخطوات المعقولة.
 */
export function distributeSteppedAxes(
  line: LayoutLine,
  lineWidth: number,
  spaceWidth: number,
  measure: MeasureFn,
  isLastLine: boolean
): LayoutLine {
  if (isLastLine) return line;
  const slack = lineWidth - line.naturalWidth;
  if (slack <= 1 || slack / lineWidth > KASHIDA_MAX_SLACK_RATIO) {
    return line;
  }
  const axes = line.tokens.map(() => 0);
  const widths = line.tokens.map((t) => t.width);
  let total = line.naturalWidth;
  const maxSteps = line.tokens.length * KASHIDA_MAX_AXIS;
  for (let step = 0; step < maxSteps; step += 1) {
    let bestIndex = -1;
    let bestGain = 0;
    let bestWidth = 0;
    for (let i = 0; i < line.tokens.length; i += 1) {
      const token = line.tokens[i];
      if (token.kind !== 'word' || axes[i] >= KASHIDA_MAX_AXIS) continue;
      const nextWidth = measure(token.text, axes[i] + 1);
      const gain = nextWidth - widths[i];
      if (gain > bestGain && total + gain <= lineWidth) {
        bestIndex = i;
        bestGain = gain;
        bestWidth = nextWidth;
      }
    }
    if (bestIndex < 0) break;
    axes[bestIndex] += 1;
    total += bestGain;
    widths[bestIndex] = bestWidth;
    if (lineWidth - total <= 1) break;
  }
  void spaceWidth;
  const justified = axes.some((a) => a > 0);
  return { ...line, axis: 0, tokenAxes: axes, justified };
}

/** تخطيط كامل: كسر أسطر ثم مدّ كل سطر عدا الأخير. */
export function layoutKashidaLines(
  tokens: LayoutToken[],
  lineWidth: number,
  spaceWidth: number,
  measure: MeasureFn,
  engine: KashidaEngineKind
): LayoutLine[] {
  const broken = breakLines(tokens, lineWidth, spaceWidth);
  if (engine === 'none') return broken;
  return broken.map((line, index) => {
    const isLast = index === broken.length - 1;
    return engine === 'continuous'
      ? solveLineAxis(line, lineWidth, spaceWidth, measure, isLast)
      : distributeSteppedAxes(line, lineWidth, spaceWidth, measure, isLast);
  });
}

/** تجميع الأسطر صفحاتٍ من ١٥ سطراً كالمصحف المطبوع. */
export const TEXT_PAGE_LINES = 15;
export function groupTextPages(lines: LayoutLine[]): LayoutLine[][] {
  const pages: LayoutLine[][] = [];
  for (let i = 0; i < lines.length; i += TEXT_PAGE_LINES) {
    pages.push(lines.slice(i, i + TEXT_PAGE_LINES));
  }
  return pages;
}
