import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

/**
 * 1.4.16 wiring guards (static): the new pieces are wired, the old
 * ones untouched, and the release workflow is hardened.
 */
describe('1.4.16 wiring guards', () => {
  it('ListenButton lives in the MushafReader top bar only, via the one play handler', () => {
    const reader = read('src/components/MushafReader.tsx');
    expect(reader).toContain("import { ListenButton } from './ListenButton'");
    expect(reader).toContain('<ListenButton');
    expect(reader).toContain('handlePlayPageSurah');
    // No duplicate listen button in the text-mode surah header:
    // the top bar stays available above text mode.
    const text = read('src/components/TextReader.tsx');
    expect(text).not.toContain("import { ListenButton } from './ListenButton'");
    expect(text).not.toContain('<ListenButton');
    // One handler, no second player: no playSurahFromReciter call in
    // either reader component (playback stays in AudioContext).
    expect(reader).not.toContain('playSurahFromReciter(');
    expect(text).not.toContain('playSurahFromReciter(');
  });

  it('the Reciters section is untouched: still rendered, still the tab', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('<RecitersView');
    expect(app).toContain("activeTab === 'reciters'");
    const reader = read('src/components/MushafReader.tsx');
    expect(reader).toContain('ReciterSheet');
    // RecitersView itself has no 1.4.16 diff (checked by git diff).
    expect(read('src/components/RecitersView.tsx')).toContain('المفضلة وقوائم التشغيل');
  });

  it("N2: the stop-sleep branch clears an exhausted repeat (N3, 1.4.18: 'loop' too)", () => {
    const ctx = read('src/context/AudioContext.tsx');
    expect(ctx).toContain(
      "if (repeatOutcome === 'exhausted' || repeatOutcome === 'loop') clearRepeat();"
    );
  });

  it('timings progress: isSyncLoading is exposed and shown in MiniPlayer', () => {
    const ctx = read('src/context/AudioContext.tsx');
    expect(ctx).toContain('isSyncLoading');
    expect(ctx).toContain('setIsSyncLoading(true)');
    const player = read('src/components/MiniPlayer.tsx');
    expect(player).toContain('isSyncLoading');
    expect(player).toContain('جارٍ تحميل توقيتات الآيات');
    // The 30s ceiling is NOT shortened.
    expect(read('src/lib/audioSync.ts')).toContain('TIMINGS_FETCH_TIMEOUT_MS = 30000');
  });

  it('F5: the spread row inserts the solo spacer from the layout helper', () => {
    const reader = read('src/components/MushafReader.tsx');
    expect(reader).toContain('spreadSoloSpacerWidthPx');
    expect(reader).toContain('spread-solo-spacer');
    expect(reader).toContain('spreadSoloSpacerPx');
    // Single-page cover scale is untouched.
    expect(read('src/lib/mushafLayout.ts')).toContain('Math.max(scaleX, scaleY)');
  });

  it('workflow: capacitor install is pinned exact + guarded, versions bumped', () => {
    const wf = read('.github/workflows/android-release.yml');
    expect(wf).toContain('@capacitor/core@8.6.3');
    expect(wf).toContain('@capacitor/cli@8.6.3');
    expect(wf).toContain('@capacitor/android@8.6.3');
    expect(wf).toContain('@capacitor/local-notifications@8.3.1');
    expect(wf).not.toContain('@capacitor/core@^8');
    expect(wf).not.toContain('@capacitor/cli@^8');
    expect(wf).not.toContain('@capacitor/android@^8');
    expect(wf).not.toContain('@capacitor/local-notifications@^8');
    expect(wf).toContain('--no-save');
    expect(wf).toContain('package-lock.json changed during the capacitor install');
    expect(wf).toContain('v1.5.10');
    expect(wf).not.toContain('v1.4.17');
    expect(read('RELEASE_NOTES.md')).toContain('versionCode 34');
    expect(wf).not.toContain('versionCode 23');
    expect(wf).not.toContain('versionCode 22');
  });

  it('no HIFZ anywhere in src (repeat is listening-review, not a test)', () => {
    for (const f of [
      'src/components/ListenButton.tsx',
      'src/components/MushafReader.tsx',
      'src/components/TextReader.tsx',
      'src/context/AudioContext.tsx',
      'src/lib/api.ts',
      'src/lib/audioPlayback.ts',
    ]) {
      expect(read(f).toLowerCase()).not.toContain('hifz');
    }
  });
});
