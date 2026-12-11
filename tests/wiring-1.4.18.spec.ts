import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

/**
 * 1.4.18 wiring guards (static): the six items are wired where the
 * spec says, the standing guards (no HIFZ, cover scale intact) hold,
 * and the release notes have a single source: RELEASE_NOTES.md,
 * which the workflow reads instead of duplicating the bullets.
 */
describe('1.4.18 wiring guards', () => {
  it('159: ONE shared update button serves both App.tsx and SettingsView.tsx', () => {
    const btn = read('src/components/UpdateInstallButton.tsx');
    expect(btn).toContain('UpdateInstallButton');
    expect(btn).toContain('سيُنزَّل ملف التثبيت (APK)');
    expect(btn).toContain('https://apps-showcase.pages.dev');
    expect(btn).toContain('إعادة المحاولة');
    const app = read('src/App.tsx');
    expect(app).toContain('UpdateInstallButton');
    expect(app).not.toContain('window.open(updateInfo.apkUrl');
    const settings = read('src/components/SettingsView.tsx');
    expect(settings).toContain('UpdateInstallButton');
    expect(settings).not.toContain('window.open(latestUpdate.apkUrl');
  });

  it('N2: applyKhatmaPlan keeps the goal on a completed khatma', () => {
    expect(read('src/lib/khatmaPlan.ts')).toContain('remaining <= 0 ? prev.dailyGoalPages');
  });

  it("N3: the stop-sleep branch clears 'loop' as well as 'exhausted'", () => {
    const ctx = read('src/context/AudioContext.tsx');
    expect(ctx).toContain(
      "if (repeatOutcome === 'exhausted' || repeatOutcome === 'loop') clearRepeat();"
    );
  });

  it('6 remainder: no new sample slug was added (none proven live 2026-12-09)', () => {
    const api = read('src/lib/api.ts');
    // The AYAH_SAMPLE_AUDIO_BASES block only: the probe log in the
    // comment below it names the 403 slugs as documentation, not code.
    const bases = api.slice(
      api.indexOf('AYAH_SAMPLE_AUDIO_BASES'),
      api.indexOf('DEFAULT_AYAH_SAMPLE_FALLBACK')
    );
    expect(bases).not.toContain('ar.abdurrahmaansudais');
    expect(bases).not.toContain('ar.abdulbasitmurattal');
    expect(bases).not.toContain('ar.yasseraldossari');
    expect(bases).not.toContain('ar.faresabbad');
    expect(bases).toContain('ar.husary');
    expect(bases).toContain('ar.alafasy');
  });

  it('132: per-surah delete exists (cache helper + RecitersView button with confirm)', () => {
    expect(read('src/lib/cache.ts')).toContain('deleteCachedAudio');
    expect(read('src/lib/cache.ts')).toContain("caches.open(AUDIO_CACHE_NAME)");
    const view = read('src/components/RecitersView.tsx');
    expect(view).toContain('deleteCachedAudio');
    expect(view).toContain('حذف النسخة المحفوظة من سورة');
    expect(view).toContain('تأكيد حذف النسخة المحفوظة من سورة');
    expect(view).toContain('confirmDeleteUrl');
  });

  it('143: en.sahih is a translation option, labelled «ترجمة» not «تفسير»', () => {
    const api = read('src/lib/api.ts');
    expect(api).toContain('TRANSLATION_EDITIONS');
    expect(api).toContain('en.sahih');
    expect(api).toContain('fetchTranslation');
    const view = read('src/components/UnderstandingView.tsx');
    expect(view).toContain('fetchTranslation');
    expect(view).toContain('<optgroup label="ترجمة">');
    expect(view).toContain('ترجمة صحيح الدولية');
  });

  it('no HIFZ anywhere in the new/changed src files', () => {
    for (const f of [
      'src/components/UpdateInstallButton.tsx',
      'src/components/RecitersView.tsx',
      'src/components/UnderstandingView.tsx',
      'src/components/SettingsView.tsx',
      'src/App.tsx',
      'src/lib/api.ts',
      'src/lib/cache.ts',
      'src/lib/khatmaPlan.ts',
      'src/context/AudioContext.tsx',
    ]) {
      expect(read(f).toLowerCase()).not.toContain('hifz');
    }
  });

  it('mushafLayout cover scale (item 22, sacred) is untouched', () => {
    expect(read('src/lib/mushafLayout.ts')).toContain('Math.max(scaleX, scaleY)');
  });

  it('release notes: RELEASE_NOTES.md is the single source the workflow reads', () => {
    const notes = read('RELEASE_NOTES.md');
    expect(notes).toContain('الجديد في هذا الإصدار:');
    expect(notes).toContain('__TAG__');
    expect(notes).toContain('__SHA256__');
    const bullets = notes
      .split('\n')
      .filter((l) => l.startsWith('- '))
      .map((l) => l.slice(2));
    // Six "what's new" bullets + seven standing feature bullets.
    expect(bullets).toHaveLength(13);
    const wf = read('.github/workflows/android-release.yml');
    expect(wf).toContain('RELEASE_NOTES.md');
    expect(wf).toContain('--notes-file release-notes.md');
    // No duplicated bullet text in the workflow heredoc any more.
    for (const b of bullets) {
      expect(wf).not.toContain(b);
    }
  });
});
