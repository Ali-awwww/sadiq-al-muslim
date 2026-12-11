import { toArabicDigits } from './arabic';

/**
 * وحدة المهلة الموحّدة (الجولة ٤، 4-11): كانت ثلاث نسخ متباعدة
 * (api/cache/audioSync) ونسخة التوقيتات تمسح المؤقّت عند
 * الترويسات فتترك قراءة الجسم بلا مهلة. هذه الوحدة ورقة بلا
 * استيرادات من api/cache (لا دورة) — يستخدمها api وaudioSync،
 * وينبغي أن يستخدمها cache بدل نسخته المحلية.
 *
 * المهلة مهلةُ تجمّد لا مهلة كلية (الجولة ٤، 2-9): المؤقّت
 * يُعاد ضبطه عند كل تقدم — وصول الترويسات، ثم كل جزء (chunk)
 * من الجسم أثناء قراءته — فجسم شرعي بطيء لكنه متقدم (تفسير
 * سورة طويلة على اتصال ضعيف) لا يُقتل عند ٣٠ ثانية، بينما
 * جسم متجمد بلا أي تقدم يُلغى بعد المهلة نفسها. إن لم يتوفر
 * قارئ أجزاء (جسم بلا stream) تبقى المهلة على القراءة كلها —
 * لا إشارة تقدم متاحة عندها.
 *
 * إشارة إلغاء خارجية في init تُحترم وتبقى AbortError كما هي
 * (لا تُلبس لبوس المهلة).
 */

export const FETCH_TIMEOUT_MS = 30000;

export async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs: number = FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const externalSignal = init?.signal;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);

  const armTimer = () => {
    if (timeoutId !== null) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  };
  const cleanup = () => {
    if (timeoutId !== null) clearTimeout(timeoutId);
    timeoutId = null;
    externalSignal?.removeEventListener('abort', onExternalAbort);
  };
  // أرقام عربية مشرقية كما في بقية الواجهة (الجولة ٤، 4-13).
  const timeoutError = () =>
    new Error(
      `انتهت مهلة الاتصال بالخادم (${toArabicDigits(Math.round(timeoutMs / 1000))} ثانية)`
    );
  const mapError = (err: unknown): unknown =>
    timedOut && (err as Error)?.name === 'AbortError' ? timeoutError() : err;

  if (externalSignal) {
    if (externalSignal.aborted) controller.abort(externalSignal.reason);
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  armTimer();
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    cleanup();
    throw mapError(err);
  }
  // وصول الترويسات تقدمٌ: تبدأ مهلة تجمّد جديدة لقراءة الجسم.
  armTimer();

  /**
   * قراءة الجسم جزءاً جزءاً مع إعادة ضبط المؤقّت عند كل جزء.
   * ترجع null إن لم يتوفر قارئ أجزاء (فيُستخدم أسلوب الرد
   * الأصلي والمهلة عليه كاملة).
   */
  const readBodyBytes = async (res: Response): Promise<Uint8Array | null> => {
    const body = res.body as ReadableStream<Uint8Array> | null;
    if (!body || typeof body.getReader !== 'function') return null;
    const reader = body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          chunks.push(value);
          total += value.byteLength;
          // تقدم فعلي: مهلة تجمّد جديدة من هذه اللحظة.
          armTimer();
        }
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // القارئ محرَّر أصلاً — لا شيء.
      }
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  };

  const wrapBodyReader = (res: Response): Response => {
    const decodeText = (bytes: Uint8Array): string =>
      new TextDecoder().decode(bytes);
    const readers: Record<string, (bytes: Uint8Array) => unknown> = {
      json: (bytes) => JSON.parse(decodeText(bytes)),
      text: (bytes) => decodeText(bytes),
      arrayBuffer: (bytes) =>
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        ),
      blob: (bytes) =>
        new Blob([bytes as BlobPart], {
          type: res.headers?.get?.('content-type') ?? '',
        }),
      formData: (bytes) =>
        new Response(bytes as BodyInit, {
          headers: {
            'content-type': res.headers?.get?.('content-type') ?? '',
          },
        }).formData(),
    };
    // إلغاء خارجي/مهلة أثناء قراءة الجسم يجب أن ينهي القراءة
    // فوراً حتى إن تجاهل قارئ الجسم الإشارة أو سُجّل مستمعه بعد
    // وقوع الإلغاء أصلاً — وإلا علّقت القراءة للأبد بدل
    // AbortError (إصلاح فشل CI الجولة ٤). سبب الإلغاء يُحفظ
    // كما هو، وmapError يلبس المهلة وحدها رسالتها العربية.
    const raceWithAbort = async <T>(work: Promise<T>): Promise<T> => {
      if (controller.signal.aborted) {
        throw controller.signal.reason;
      }
      let onAbort: (() => void) | null = null;
      const aborted = new Promise<never>((_resolve, reject) => {
        onAbort = () => reject(controller.signal.reason);
        controller.signal.addEventListener('abort', onAbort, { once: true });
      });
      try {
        return await Promise.race([work, aborted]);
      } finally {
        if (onAbort) controller.signal.removeEventListener('abort', onAbort);
      }
    };

    for (const method of Object.keys(readers)) {
      const original = (res as unknown as Record<string, unknown>)[method];
      if (typeof original !== 'function') continue;
      try {
        (res as unknown as Record<string, unknown>)[method] = async () => {
          try {
            const bytes = await raceWithAbort(readBodyBytes(res));
            if (bytes !== null) return await readers[method](bytes);
            return await raceWithAbort(
              (original as () => Promise<unknown>).call(res)
            );
          } catch (err) {
            throw mapError(err);
          } finally {
            cleanup();
          }
        };
      } catch {
        // ردّ غير قابل للتعديل — يبقى المؤقّت حياً حتى انتهاء
        // مهلة تجمّده فيلغي القراءة المتجمدة على أي حال.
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
