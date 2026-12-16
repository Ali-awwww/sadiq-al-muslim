import { sanitizeTafsirHtml } from './sanitize';

/**
 * تحسين عرض التفسير (أمر علي 2026-12-11 15:01): هيكلة HTML
 * المصدر للقراءة — فقرات منفصلة، اقتباسات قرآنية مميزة،
 * تغليظ هادئ — دون مساس بنص التفسير حرفاً واحداً: لا حذف ولا
 * اختصار ولا إعادة صياغة. الاستثناء الوحيد المأمور به: فقرة
 * افتتاحية هي نص الآية نفسه مقتبساً وحده أعلى الورقة (الآية
 * معروضة بالرسم العثماني فوقها مباشرة) تُحذف من العرض،
 * والنسخ يبقى من النص الكامل كما في المصدر.
 */

/** حجم خط جسم التفسير (px) — يُحفظ في الإعدادات ويشمله النسخ
 *  الاحتياطي. الافتراضي أكبر من خط الواجهة لأن Amiri أصغر
 *  بصرياً ولأن التفسير نص قراءة طويل. */
export const TAFSIR_FONT_SIZE_DEFAULT = 19;
export const TAFSIR_FONT_SIZE_MIN = 16;
export const TAFSIR_FONT_SIZE_MAX = 26;

export function resolveTafsirFontSize(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return TAFSIR_FONT_SIZE_DEFAULT;
  }
  return Math.max(
    TAFSIR_FONT_SIZE_MIN,
    Math.min(TAFSIR_FONT_SIZE_MAX, Math.round(value))
  );
}

/** تطبيع للمقارنة فقط (لا يُعرض): نزع التشكيل وعلامات المصحف
 *  وتوحيد صور الألف والياء حتى يقارَن اقتباس إملائي بنص عثماني. */
export function normalizeArabicForCompare(text: string): string {
  return text
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
    .replace(/[ٱإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[﴿﴾(){}\[\]«»"“”'‘’.,،؛:!?؟\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordSimilarity(a: string, b: string): number {
  const wa = normalizeArabicForCompare(a).split(' ').filter(Boolean);
  const wb = normalizeArabicForCompare(b).split(' ').filter(Boolean);
  if (wa.length === 0 || wb.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const w of wb) counts.set(w, (counts.get(w) ?? 0) + 1);
  let common = 0;
  for (const w of wa) {
    const left = counts.get(w) ?? 0;
    if (left > 0) {
      common += 1;
      counts.set(w, left - 1);
    }
  }
  return common / Math.max(wa.length, wb.length);
}

const BLOCK_TAGS = new Set([
  'P',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
]);

/** استبدال قوسي الاقتباس في أول/آخر حرف غير فراغي داخل العنصر
 *  بـ﴿﴾ — تغيير علامتي اقتباس فقط، لا حرف من النص. */
function ornateQuoteBrackets(el: Element): void {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) textNodes.push(node as Text);
  if (textNodes.length === 0) return;
  const first = textNodes[0];
  const last = textNodes[textNodes.length - 1];
  first.data = first.data.replace(/^(\s*)[({]/, '$1﴿');
  last.data = last.data.replace(/[)}](\s*)$/, '﴾$1');
}

/**
 * تحويل أصناف المصدر إلى أصناف عرضنا:
 * - span.arabic المقتبس (brown أو محاط بقوسين/حاصرتين): اقتباس
 *   قرآني واثق من بنية المصدر → tafsir-quote بخط المصحف.
 * - span.arabic غير المقتبس (كلمة مفسِّرة مدرجة كـ[هو] عند
 *   السعدي): tafsir-insert هادئ — لا يُخمَّن أنه قرآن.
 * - blue/green (تغليظ المصدر العشوائي): tafsir-emph وزن هادئ.
 * - red (اقتباس حديث عند ابن كثير): tafsir-hadith مميز بهدوء.
 * - reference: tafsir-ref أصغر وأخف.
 * - b/strong: tafsir-strong.
 * بقية الأصناف تُزال حتى لا يتسرب تنسيق مصدر غير مقصود.
 */
function restyleSourceClasses(root: Element): void {
  const elements = root.querySelectorAll('*');
  elements.forEach((el) => {
    const tag = el.tagName.toUpperCase();
    const classes = new Set(
      (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean)
    );
    let next: string | null = null;
    if (classes.has('arabic')) {
      const text = (el.textContent ?? '').trim();
      const quoted =
        classes.has('brown') ||
        ((text.startsWith('(') && text.endsWith(')')) ||
          (text.startsWith('{') && text.endsWith('}')));
      if (quoted) {
        next = 'tafsir-quote';
        ornateQuoteBrackets(el);
      } else {
        next = 'tafsir-insert';
      }
    } else if (classes.has('blue') || classes.has('green')) {
      next = 'tafsir-emph';
    } else if (classes.has('red')) {
      next = 'tafsir-hadith';
    } else if (classes.has('reference')) {
      next = 'tafsir-ref';
    } else if (tag === 'B' || tag === 'STRONG') {
      next = 'tafsir-strong';
    }
    if (next) el.setAttribute('class', next);
    else el.removeAttribute('class');
    el.removeAttribute('lang');
  });
}

/** لفّ المحتوى السطري العاري (السعدي/الميسر بلا <p>) في فقرات. */
function wrapBareInlineRuns(body: HTMLElement): void {
  const doc = body.ownerDocument;
  let run: Node[] = [];
  const flush = () => {
    const meaningful = run.some(
      (n) =>
        n.nodeType !== Node.TEXT_NODE || (n.textContent ?? '').trim() !== ''
    );
    if (meaningful) {
      const p = doc.createElement('p');
      body.insertBefore(p, run[0]);
      for (const n of run) p.appendChild(n);
    } else {
      for (const n of run) {
        if (n.parentNode === body) body.removeChild(n);
      }
    }
    run = [];
  };
  for (const child of Array.from(body.childNodes)) {
    const isBlock =
      child.nodeType === Node.ELEMENT_NODE &&
      BLOCK_TAGS.has((child as Element).tagName.toUpperCase());
    if (isBlock) {
      flush();
    } else {
      run.push(child);
    }
  }
  flush();
}

const LONG_PARAGRAPH_CHARS = 700;
const SPLIT_TARGET_CHARS = 450;
const SENTENCE_END = /[.!؟۔]\s*$/;

/**
 * تقسيم فقرة طويلة عند حدود الجمل إلى فقرات أقصر — نقل عقد
 * كما هي دون تغيير حرف؛ الفراغات عند حدود الفقرات وحدها
 * تُقصّ. لا تقسيم إن لم توجد حدود جمل كافية.
 */
function splitLongParagraph(p: HTMLParagraphElement): void {
  if ((p.textContent ?? '').length <= LONG_PARAGRAPH_CHARS) return;
  const doc = p.ownerDocument;

  // قطع: عقد كاملة، ونصوص مقسمة عند نهايات الجمل مع إبقاء
  // علامة النهاية ملتصقة بجملتها.
  const items: Node[] = [];
  for (const child of Array.from(p.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      // تقسيم عند نهايات الجمل بلا lookbehind (متصفحات قديمة
      // ترمي عند تحليل الحزمة كلها لو وُجد).
      const text = child.textContent ?? '';
      const parts: string[] = [];
      let start = 0;
      for (let i = 0; i < text.length; i += 1) {
        if ('.!؟۔'.includes(text[i]) && /\s/.test(text[i + 1] ?? '')) {
          parts.push(text.slice(start, i + 1));
          start = i + 1;
          while (start < text.length && /\s/.test(text[start])) start += 1;
        }
      }
      if (start < text.length) parts.push(text.slice(start));
      parts.forEach((part, i) => {
        if (part === '') return;
        items.push(
          doc.createTextNode(i < parts.length - 1 ? `${part} ` : part)
        );
      });
    } else {
      items.push(child);
    }
  }

  const groups: Node[][] = [];
  let current: Node[] = [];
  let currentLen = 0;
  for (const item of items) {
    current.push(item);
    currentLen += (item.textContent ?? '').length;
    const tail = (item.textContent ?? '').trimEnd();
    if (currentLen >= SPLIT_TARGET_CHARS && SENTENCE_END.test(tail)) {
      groups.push(current);
      current = [];
      currentLen = 0;
    }
  }
  if (current.length > 0) groups.push(current);
  if (groups.length < 2) return;

  const parent = p.parentNode;
  if (!parent) return;
  for (const group of groups) {
    const next = doc.createElement('p');
    for (const item of group) next.appendChild(item);
    // قصّ فراغات طرفي الفقرة الناتجة وحدها.
    if (next.firstChild?.nodeType === Node.TEXT_NODE) {
      next.firstChild.textContent = (
        next.firstChild.textContent ?? ''
      ).replace(/^\s+/, '');
    }
    if (next.lastChild?.nodeType === Node.TEXT_NODE) {
      next.lastChild.textContent = (next.lastChild.textContent ?? '').replace(
        /\s+$/,
        ''
      );
    }
    parent.insertBefore(next, p);
  }
  parent.removeChild(p);
}

/**
 * حذف فقرة افتتاحية هي نص الآية المعروضة نفسه مقتبساً وحده
 * (ابن كثير يبدأ بها) — الآية فوقها بالرسم العثماني فتكرارها
 * إملائياً زائد. شرط صارم: أول فقرة، محتواها عنصر اقتباس
 * واحد، وتشابه كلماته مع الآية المعروضة ≥ ٠٫٧. غير ذلك يبقى
 * النص كاملاً كما في المصدر.
 */
function stripLeadingAyahQuote(body: HTMLElement, ayahText?: string): void {
  if (!ayahText) return;
  const first = body.querySelector(':scope > p');
  if (!first) return;
  const elements = Array.from(first.children);
  if (elements.length !== 1) return;
  const only = elements[0];
  if (!only.classList.contains('tafsir-quote')) return;
  const restText = Array.from(first.childNodes)
    .filter((n) => n !== only)
    .map((n) => n.textContent ?? '')
    .join('')
    .trim();
  if (restText !== '') return;
  if (wordSimilarity(only.textContent ?? '', ayahText) < 0.7) return;
  first.remove();
}

/**
 * هيكلة HTML التفسير للعرض. المدخل خام من المصدر؛ يُعقَّم أولاً
 * بالمُعقِّم القائم ثم يُهيكل. ayahText نص الآية المعروضة
 * (عثماني) لحذف تكرارها الافتتاحي وحده.
 */
export function formatTafsirHtml(rawHtml: string, ayahText?: string): string {
  if (!rawHtml) return '';
  const sanitized = sanitizeTafsirHtml(rawHtml);
  if (typeof DOMParser === 'undefined') return sanitized;
  try {
    const doc = new DOMParser().parseFromString(sanitized, 'text/html');
    restyleSourceClasses(doc.body);
    wrapBareInlineRuns(doc.body);
    stripLeadingAyahQuote(doc.body, ayahText);
    for (const p of Array.from(doc.body.querySelectorAll(':scope > p'))) {
      splitLongParagraph(p as HTMLParagraphElement);
    }
    return doc.body.innerHTML;
  } catch {
    return sanitized;
  }
}

/**
 * النص الكامل للنسخ: من المصدر المعقَّم كما هو (بما فيه فقرة
 * الآية الافتتاحية المحذوفة من العرض) — فقرات مفصولة بسطر
 * فارغ، بلا أي حذف أو اختصار.
 */
export function tafsirPlainText(rawHtml: string): string {
  if (!rawHtml) return '';
  const sanitized = sanitizeTafsirHtml(rawHtml);
  if (typeof DOMParser === 'undefined') {
    return sanitized.replace(/<[^>]+>/g, '').trim();
  }
  try {
    const doc = new DOMParser().parseFromString(sanitized, 'text/html');
    // (كونان 1.6.2) كتل ورقية فقط بترتيب المستند مع النص العاري
    // بينها: blockquote>p كان يُنسخ مرتين، والنص خارج الكتل
    // كان يُسقط إن وُجدت كتلة واحدة.
    const BLOCK = new Set([
      'P', 'LI', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    ]);
    const parts: string[] = [];
    let bare = '';
    const flushBare = () => {
      const t = bare.replace(/\s+/g, ' ').trim();
      if (t) parts.push(t);
      bare = '';
    };
    const walk = (node: Node): void => {
      if (node.nodeType === Node.TEXT_NODE) {
        bare += node.textContent ?? '';
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      const tag = el.tagName.toUpperCase();
      if (tag === 'BR') {
        bare += ' ';
        return;
      }
      if (BLOCK.has(tag)) {
        const hasBlockChild = Array.from(el.querySelectorAll('*')).some(
          (c) => BLOCK.has(c.tagName.toUpperCase())
        );
        if (!hasBlockChild) {
          flushBare();
          const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
          if (t) parts.push(t);
          return;
        }
        // كتلة حاوية: نصها العاري قبل/بين الكتل الداخلية يُحفظ
        // عبر المشي في أبنائها، لا تُنسخ هي نفسها.
        for (const child of Array.from(el.childNodes)) walk(child);
        flushBare();
        return;
      }
      for (const child of Array.from(el.childNodes)) walk(child);
    };
    for (const child of Array.from(doc.body.childNodes)) walk(child);
    flushBare();
    if (parts.length > 0) return parts.join('\n\n');
    return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
  } catch {
    return sanitized.replace(/<[^>]+>/g, '').trim();
  }
}

/** نسخ نص إلى الحافظة بصدق: true عند النجاح الفعلي فقط. */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // يقع للبديل أدناه — WebView قد يرفض واجهة الحافظة الحديثة.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
