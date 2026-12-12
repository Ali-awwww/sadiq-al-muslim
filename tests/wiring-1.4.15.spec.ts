import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('1.4.15 wiring guards (static)', () => {
  it('156: Tajweed tab renders the full surah (no 40-ayah cap, no misleading text)', () => {
    const view = read('src/components/UnderstandingView.tsx');
    expect(view).not.toContain('slice(0, 40)');
    expect(view).not.toContain('أول ٤٠ آية');
    // أمر علي 2026-12-11: لا تلوين تجويد في الوضع النصي إطلاقاً —
    // النص العثماني بلون واحد؛ التلوين باقٍ في تبويب التفسير وحده.
    const reader = read('src/components/TextReader.tsx');
    expect(reader).not.toContain('TajweedText');
    expect(reader).not.toContain('tajweedEnabled');
  });

  it('165: dark mode darkens the Mushaf page image', () => {
    const reader = read('src/components/MushafReader.tsx');
    expect(reader).toContain('brightness(0.85)');
    expect(reader).toContain('contrast(0.95)');
  });

  it('167: no 36px panel buttons remain in the four touched views', () => {
    for (const f of [
      'src/components/MiniPlayer.tsx',
      'src/components/KhatmaView.tsx',
      'src/components/UnderstandingView.tsx',
      'src/components/TextReader.tsx',
    ]) {
      expect(read(f)).not.toContain('min-h-[36px]');
    }
    // The KhatmaView +1/-1 log buttons were h-9 (36px) too.
    expect(read('src/components/KhatmaView.tsx')).not.toContain('h-9 w-9');
    expect(read('src/components/MiniPlayer.tsx')).toContain('min-h-[44px]');
  });

  it('170: the reader clears a finished surah resume position', () => {
    expect(read('src/components/MushafReader.tsx')).toContain(
      'withResumeUpdatedOrCleared'
    );
  });

  it('174/175/176: repeat-forever, end-of-surah sleep and queue repeat are wired', () => {
    const player = read('src/components/MiniPlayer.tsx');
    expect(player).toContain('مستمر حتى الإيقاف');
    expect(player).not.toContain('∞');
    expect(player).toContain('عند نهاية السورة');
    expect(player).toContain('repeatQueue');
    const ctx = read('src/context/AudioContext.tsx');
    expect(ctx).toContain('repeatQueue');
    expect(ctx).toContain('sleepEndOfSurah');
    expect(ctx).toContain('parseSleepMode');
  });

  it('179: favourites + playlists live in the reciters view', () => {
    const view = read('src/components/RecitersView.tsx');
    expect(view).toContain('المفضلة وقوائم التشغيل');
    expect(view).toContain('toggleFavouriteSurah');
    expect(view).toContain('createSurahPlaylist');
  });

  it('180: onboarding wizard renders once from App', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('<OnboardingWizard');
    expect(app).toContain('ONBOARDING_DONE_KEY');
    expect(read('src/components/OnboardingWizard.tsx')).toContain('تخطي');
  });

  it('181: extra reminders section exists in KhatmaView', () => {
    const view = read('src/components/KhatmaView.tsx');
    expect(view).toContain('تذكيرات إضافية');
    expect(view).toContain('scheduleEveningNudge');
    expect(view).toContain('syncSecondReminder');
  });

  it('182: share-as-image buttons exist in TextReader and UnderstandingView', () => {
    expect(read('src/components/TextReader.tsx')).toContain('مشاركة كصورة');
    expect(read('src/components/UnderstandingView.tsx')).toContain('مشاركة كصورة');
  });

  it('183: spread is an additive branch gated on spreadEnabled; cover scale untouched', () => {
    const reader = read('src/components/MushafReader.tsx');
    expect(reader).toContain('spreadEnabled');
    expect(reader).toContain('calculateSpreadScale');
    expect(reader).toContain('getSpreadPair');
    const layout = read('src/lib/mushafLayout.ts');
    // Cover scale still uses Math.max (line 39) and the spread branch
    // uses Math.min — the two formulas live in separate functions.
    expect(layout).toContain('const scale = Math.max(scaleX, scaleY);');
    expect(layout).toContain('const scale = Math.min(');
  });

  it('184: pinch-to-zoom is wired in the reader', () => {
    const reader = read('src/components/MushafReader.tsx');
    expect(reader).toContain('computePinchZoom');
    expect(reader).toContain('pinchRef');
  });

  it('186: TalkBack labels exist in the reader and text mode', () => {
    const text = read('src/components/TextReader.tsx');
    expect(text).toContain('aria-label={`الآية');
    expect(text).toContain('aria-live="polite"');
    const reader = read('src/components/MushafReader.tsx');
    // تسمية الصفحة (الجولة ٣، 4-11): alt وحده بلا aria-label مكرر
    // على الصورة، وزر الصفحة الحالية موسوم برقمها من ٦٠٤.
    expect(reader).toContain('alt={`صفحة');
    expect(reader).toContain('aria-label={`الصفحة الحالية:');
  });

  it('187: backup export/import lives in Settings (via navigator.share, never <a download>)', () => {
    const settings = read('src/components/SettingsView.tsx');
    expect(settings).toContain('نسخة احتياطية');
    expect(settings).toContain('shareBackupFile');
    const backup = read('src/lib/backup.ts');
    expect(backup).toContain('navigator.share');
    // No programmatic <a download> anywhere in the export path.
    expect(backup).not.toContain('createElement');
    expect(settings).not.toContain('createElement');
  });

  it('N3: MediaSession onPlay routes through togglePlayPause, not audio.play() directly', () => {
    const ctx = read('src/context/AudioContext.tsx');
    const handlers = ctx.slice(ctx.indexOf('setMediaSessionHandlers({'));
    expect(handlers.length).toBeGreaterThan(0);
    expect(handlers).toContain('togglePlayPause()');
    expect(handlers).not.toContain('audioRef.current?.play()');
    expect(handlers).not.toContain('audioRef.current?.pause()');
  });

  it('178: no Android Auto code was added (deferred, not faked)', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml');
    expect(manifest).not.toContain('MediaBrowserService');
    expect(manifest).not.toContain('automotive');
  });

  it('173: workflow_dispatch defaults stay static strings (derivation closed-as-partial)', () => {
    const wf = read('.github/workflows/android-release.yml');
    expect(wf).toContain('default: v1.5.10');
    // The version guard is the compensating control and still exists.
    expect(wf).toContain('Verify version consistency');
  });
});
