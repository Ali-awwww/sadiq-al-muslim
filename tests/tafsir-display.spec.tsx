// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  TafsirBody,
  TafsirCopyButton,
  TafsirFontSizeControls,
} from '../src/components/TafsirBody';
import {
  copyTextToClipboard,
  formatTafsirHtml,
  normalizeArabicForCompare,
  resolveTafsirFontSize,
  TAFSIR_FONT_SIZE_MAX,
  TAFSIR_FONT_SIZE_MIN,
  tafsirPlainText,
} from '../src/lib/tafsirDisplay';
import { parseBackupJson } from '../src/lib/backup';

/**
 * تحسين عرض التفسير (أمر علي 2026-12-11 15:01): هيكلة العرض
 * فقط — النص المعروض مطابق للمصدر حرفاً (عدا علامتي اقتباس
 * ﴿﴾ وحذف فقرة الآية الافتتاحية المكررة وحدها)، حجم خط يُحفظ،
 * ونسخ يعمل بالنص الكامل.
 */

// عيّنات ببنية المصدر الحقيقية (Quran.com، تحققت حياً 2026-12-11).
const IBN_KATHIR_2_2 =
  '<p><span class="arabic qpc-hafs">( ذلك الكتاب لا ريب فيه هدى للمتقين)</span></p>' +
  '<p lang="ar" class="ar ">قال ابن جريج : قال ابن عباس : ذلك الكتاب : هذا الكتاب . وكذا قال مجاهد ،<span class="blue"> وابن جريج :</span> أن ذلك بمعنى هذا .</p>' +
  '<p lang="ar" class="ar ">و <span class="arabic qpc-hafs">( الكتاب )</span> القرآن .<span class="blue"> ومن قال :</span> إن المراد بذلك الكتاب الإشارة إلى التوراة والإنجيل .</p>';
const AYAH_2_2_UTHMANI =
  'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ';
const SAADI_1_2 =
  '<span class="arabic qpc-hafs brown">{ الْحَمْدُ لِلَّهِ }</span> <span class="arabic qpc-hafs">[هو]</span> الثناء على الله بصفات الكمال، وبأفعاله الدائرة بين الفضل والعدل. <span class="arabic qpc-hafs brown">{ رَبِّ الْعَالَمِينَ }</span> الرب هو المربي جميع العالمين.';
const MUYASSAR_2_2 =
  'ذلك القرآن هو الكتاب العظيم الذي لا شَكَّ أنه من عند الله، فلا يصح أن يرتاب فيه أحد لوضوحه، ينتفع به المتقون بالعلم النافع والعمل الصالح.';
// بنى الكتب الثلاثة المضافة (تحققت حياً 2026-12-11): القرطبي
// نص عارٍ بلا وسوم، البغوي فقرات وspans، الوسيط نص عارٍ
// باقتباسات { } داخل النص نفسه.
const QURTUBI_2_2 =
  'ذلك الكتاب قيل : المعنى هذا الكتاب . و ذلك قد تستعمل في الإشارة إلى حاضر ، وإن كان موضوعا للإشارة إلى غائب ; كما قال تعالى في الإخبار عن نفسه جل وعز : ذلك عالم الغيب والشهادة العزيز الرحيم .';
const BAGHAWI_2_2 =
  '<p>قوله تعالى: <span class="arabic qpc-hafs">{ذلك الكتاب}</span>: أي هذا الكتاب وهو القرآن،<span class="blue"> وقيل:</span> هذا فيه مضمر أي هذا ذلك الكتاب.</p>' +
  '<p lang="ar" class="ar ">قال الفراء: <span class="arabic qpc-hafs">"كان الله قد وعد نبيه صلى الله عليه وسلم أن ينزل عليه كتابا لا يمحوه الماء</span> ولا يخلق عن كثرة الرد.</p>';
const WASIT_1_1 =
  '{ بسم ٱلله الرَّحْمٰنِ الرَّحِيـمِ }الاسم: اللفظ الذى يدل على ذات أو معنى. وقد اختلف النحويون فى اشتقاقه على وجهين، فقال البصريون: هو مشتق من السمو، وهو العلو والرفعة.';

/**
 * نص HTML للمقارنة بعد الاستثناءين المعلنين فقط:
 * - علامتا الاقتباس: ( ) و{ } في المصدر تصيران ﴿﴾ في العرض،
 *   فتُوحَّد كلها هنا إلى ( ) — أي تغيير آخر في الحروف يفشل.
 * - حدود الفقرات فراغات عرض: textContent يلصق الفقرات المتجاورة
 *   بلا فاصل، فيُزرع فراغ بعد كل إغلاق كتلة قبل الاستخراج حتى
 *   لا يُحسب حدّ فقرة فقدَ حرفٍ ولا يختفي فراغ كان في المصدر.
 * حذف فقرة تكرار الآية الافتتاحية يطبّقه كل اختبار صراحة على
 * توقّعه، لا هذه الدالة.
 */
function comparableText(html: string): string {
  const spaced = html.replace(
    /<\/(p|li|blockquote|h[1-6])>/gi,
    '</$1> '
  );
  const doc = new DOMParser().parseFromString(spaced, 'text/html');
  return (doc.body.textContent ?? '')
    .replace(/[﴿{]/g, '(')
    .replace(/[﴾}]/g, ')')
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('tafsir display - formatting preserves the source text', () => {
  it('Ibn Kathir: text identical, leading ayah repeat removed only', () => {
    const out = formatTafsirHtml(IBN_KATHIR_2_2, AYAH_2_2_UTHMANI);
    // الفقرة الافتتاحية المكررة وحدها محذوفة، والباقي حرفياً.
    expect(comparableText(out)).toBe(
      comparableText(IBN_KATHIR_2_2).replace(
        '(ذلك الكتاب لا ريب فيه هدى للمتقين) ',
        ''
      )
    );
    expect(out).not.toContain('هدى للمتقين)</span></p>');
  });

  it('without the displayed ayah, nothing is removed', () => {
    const out = formatTafsirHtml(IBN_KATHIR_2_2);
    expect(comparableText(out)).toBe(comparableText(IBN_KATHIR_2_2));
  });

  it('a leading quote that is not the displayed ayah stays', () => {
    const out = formatTafsirHtml(
      IBN_KATHIR_2_2,
      'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ'
    );
    expect(comparableText(out)).toBe(comparableText(IBN_KATHIR_2_2));
  });

  it('Quran quotes get the mushaf class and ornate brackets', () => {
    const out = formatTafsirHtml(IBN_KATHIR_2_2, AYAH_2_2_UTHMANI);
    expect(out).toContain('class="tafsir-quote"');
    expect(out).toContain('﴿');
    expect(out).toContain('﴾');
    // تغليظ المصدر الأزرق صار وزناً هادئاً بلا صنف لوني.
    expect(out).toContain('class="tafsir-emph"');
    expect(out).not.toContain('blue');
  });

  it('Saadi bare text is wrapped in paragraphs, text identical', () => {
    const out = formatTafsirHtml(SAADI_1_2);
    expect(out.startsWith('<p>')).toBe(true);
    expect(comparableText(out)).toBe(comparableText(SAADI_1_2));
    // { } صارتا ﴿﴾، وكلمة [هو] المدرجة ليست اقتباساً قرآنياً.
    expect(out).toContain('﴿ الْحَمْدُ لِلَّهِ ﴾');
    expect(out).toContain('class="tafsir-insert">[هو]</span>');
  });

  it('Muyassar plain text is wrapped, text identical', () => {
    const out = formatTafsirHtml(MUYASSAR_2_2);
    expect(out.startsWith('<p>')).toBe(true);
    expect(comparableText(out)).toBe(comparableText(MUYASSAR_2_2));
  });

  it('Qurtubi bare text is wrapped, text identical', () => {
    const out = formatTafsirHtml(QURTUBI_2_2);
    expect(out.startsWith('<p>')).toBe(true);
    expect(comparableText(out)).toBe(comparableText(QURTUBI_2_2));
  });

  it('Baghawi paragraphs and spans are structured, text identical', () => {
    const out = formatTafsirHtml(BAGHAWI_2_2);
    expect(comparableText(out)).toBe(comparableText(BAGHAWI_2_2));
    // {ذلك الكتاب} اقتباس واثق من بنية المصدر → خط المصحف و﴿﴾.
    expect(out).toContain('class="tafsir-quote"');
    expect(out).toContain('﴿ذلك الكتاب﴾');
    // تغليظ المصدر الأزرق وزن هادئ، والنص العربي غير المقتبس
    // بين علامتي تنصيص لا يُخمَّن قرآناً.
    expect(out).toContain('class="tafsir-emph"');
    expect(out).toContain('class="tafsir-insert"');
    expect(out).not.toContain('blue');
    expect(out).not.toContain('qpc-hafs');
  });

  it('Wasit bare text keeps its braces, text identical, nothing guessed', () => {
    const out = formatTafsirHtml(WASIT_1_1);
    expect(out.startsWith('<p>')).toBe(true);
    expect(comparableText(out)).toBe(comparableText(WASIT_1_1));
    // الاقتباس داخل نص عارٍ بلا بنية مصدر تميّزه — يبقى كما هو
    // ولا يُعاد تنسيقه تخميناً.
    expect(out).toContain('{ بسم');
    expect(out).not.toContain('tafsir-quote');
  });

  it('a long paragraph splits at sentence ends without losing a letter', () => {
    const sentence =
      'هذا شرح طويل للآية الكريمة يبين معناها ودلالتها على الهدى والحق المبين للناس أجمعين. ';
    const long = sentence.repeat(12).trim();
    const out = formatTafsirHtml(long);
    const paragraphs = out.match(/<p>/g) ?? [];
    expect(paragraphs.length).toBeGreaterThan(1);
    expect(comparableText(out)).toBe(comparableText(long));
  });

  it('dangerous markup is still sanitized before structuring', () => {
    const out = formatTafsirHtml(
      '<p onclick="x()">نص<script>alert(1)</script> التفسير</p>'
    );
    expect(out).not.toContain('script');
    expect(out).not.toContain('onclick');
    expect(comparableText(out)).toBe('نص التفسير');
  });
});

describe('tafsir display - plain text for copy', () => {
  it('copy text is the full source text, leading quote included', () => {
    const plain = tafsirPlainText(IBN_KATHIR_2_2);
    expect(plain).toContain('( ذلك الكتاب لا ريب فيه هدى للمتقين)');
    expect(plain).toContain('قال ابن جريج');
    expect(plain.split('\n\n')).toHaveLength(3);
  });

  it('copyTextToClipboard writes and reports honestly', async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(copyTextToClipboard('نص التفسير')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('نص التفسير');
    await expect(copyTextToClipboard('')).resolves.toBe(false);
  });

  it('copy button copies the full text and reports the result', async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const feedback: string[] = [];
    render(
      <TafsirCopyButton
        getText={() => tafsirPlainText(IBN_KATHIR_2_2)}
        onFeedback={(m) => feedback.push(m)}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'نسخ التفسير' }));
    await vi.waitFor(() => expect(feedback).toHaveLength(1));
    expect(feedback[0]).toContain('نُسخ');
    expect(writeText.mock.calls[0][0]).toContain('ذلك الكتاب لا ريب فيه');
  });
});

describe('tafsir display - font size setting', () => {
  it('resolve clamps to the control range and defaults safely', () => {
    expect(resolveTafsirFontSize(undefined)).toBe(19);
    expect(resolveTafsirFontSize('كبير')).toBe(19);
    expect(resolveTafsirFontSize(10)).toBe(TAFSIR_FONT_SIZE_MIN);
    expect(resolveTafsirFontSize(40)).toBe(TAFSIR_FONT_SIZE_MAX);
    expect(resolveTafsirFontSize(21.6)).toBe(22);
  });

  it('controls step the size and disable at the bounds', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <TafsirFontSizeControls value={19} onChange={onChange} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'تكبير خط التفسير' }));
    expect(onChange).toHaveBeenCalledWith(20);
    fireEvent.click(screen.getByRole('button', { name: 'تصغير خط التفسير' }));
    expect(onChange).toHaveBeenCalledWith(18);

    rerender(
      <TafsirFontSizeControls
        value={TAFSIR_FONT_SIZE_MAX}
        onChange={onChange}
      />
    );
    // لا jest-dom في هذا المشروع: خاصية disabled مباشرة كما في
    // بقية اختبارات المستودع.
    expect(
      (
        screen.getByRole('button', {
          name: 'تكبير خط التفسير',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    rerender(
      <TafsirFontSizeControls
        value={TAFSIR_FONT_SIZE_MIN}
        onChange={onChange}
      />
    );
    expect(
      (
        screen.getByRole('button', {
          name: 'تصغير خط التفسير',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
  });

  it('the size round-trips through backup; out-of-range is rejected', () => {
    const ok = JSON.stringify({
      formatVersion: 1,
      app: 'sadiq-al-muslim',
      exportedAt: '2026-12-11T00:00:00.000Z',
      data: {
        sadiq_settings_v1: { theme: 'dark', fontSize: 26, tafsirFontSize: 22 },
      },
    });
    const parsed = parseBackupJson(ok);
    expect(
      (parsed.sadiq_settings_v1 as { tafsirFontSize: number }).tafsirFontSize
    ).toBe(22);

    const bad = ok.replace('"tafsirFontSize":22', '"tafsirFontSize":60');
    expect(() => parseBackupJson(bad)).toThrow(/حجم خط تفسير/);
  });
});

describe('tafsir display - body component', () => {
  it('renders structured Arabic at the chosen size', () => {
    const { container } = render(
      <TafsirBody
        content={IBN_KATHIR_2_2}
        isHtml
        ayahText={AYAH_2_2_UTHMANI}
        fontSizePx={21}
      />
    );
    const body = container.querySelector('.tafsir-body');
    expect(body).not.toBeNull();
    expect((body as HTMLElement).style.fontSize).toBe('21px');
    expect(body?.getAttribute('dir')).toBe('rtl');
    expect(body?.textContent).toContain('قال ابن جريج');
    expect(body?.textContent).not.toContain(
      '( ذلك الكتاب لا ريب فيه هدى للمتقين)'
    );
  });

  it('renders the English translation LTR with its own styling', () => {
    const { container } = render(
      <TafsirBody
        content={'First paragraph.\n\nSecond paragraph.'}
        isHtml={false}
        fontSizePx={19}
      />
    );
    const body = container.querySelector('.tafsir-body-en');
    expect(body?.getAttribute('dir')).toBe('ltr');
    expect(body?.querySelectorAll('p')).toHaveLength(2);
  });

  it('normalizeArabicForCompare equates uthmani and imlaei spellings', () => {
    expect(normalizeArabicForCompare(AYAH_2_2_UTHMANI)).toContain('الكتب');
    expect(
      normalizeArabicForCompare('( ذلك الكتاب لا ريب فيه هدى للمتقين)')
    ).toBe('ذلك الكتاب لا ريب فيه هدي للمتقين');
  });
});
