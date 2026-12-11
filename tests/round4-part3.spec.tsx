// @vitest-environment jsdom
/**
 * الجولة ٤ — الجزء ٣: عزل زمن التلاوة عن سياق الصوت الرئيسي
 * (3-1)، التفاف صف أزرار المشغّل (3-5)، متغيرات ارتفاع
 * الشريطين (3-7)، منتصف الليل/الظهور (3-8)، أحجام rem
 * (3-14)، وميض الفتح (4-1)، مؤشر التركيز (4-2)، معلم main
 * ورابط التخطي (4-3)، aria-valuetext (4-4)، حقول التكرار
 * (4-6).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';

vi.mock('../src/lib/cache', () => ({
  getCachedAudioObjectUrl: async () => null,
  idbGet: async () => null,
  idbSet: async () => {},
}));

import { MiniPlayer } from '../src/components/MiniPlayer';
import { useAudio } from '../src/context/AudioContext';
import {
  FakeAudio,
  flush,
  installAudioFetch,
  makeProbe,
  renderProvider,
  startSurah2,
} from './audio-harness';

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

beforeEach(() => {
  FakeAudio.instances.length = 0;
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('fetch', installAudioFetch());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  document.documentElement.style.removeProperty('--sadiq-player-height');
});

describe('3-1 - currentTime isolated from the main audio context', () => {
  it('timeupdate ticks do not re-render main-context consumers, slider still updates', async () => {
    const { holder, Probe } = makeProbe();
    let mainRenders = 0;
    function MainConsumer() {
      useAudio();
      mainRenders += 1;
      return null;
    }
    renderProvider(
      <>
        <Probe />
        <MainConsumer />
        <MiniPlayer />
      </>
    );
    const audio = await startSurah2(holder);
    const rendersBeforeTicks = mainRenders;

    // ثلاث نبضات داخل الآية نفسها (٠–١٠ ثوانٍ في بيانات الاختبار):
    // لا تغيّر حقيقي في السياق الرئيسي، فلا إعادة رندر لمستهلكيه.
    for (const t of [1, 2, 3]) {
      await act(async () => {
        audio.currentTime = t;
        audio.dispatch('timeupdate');
      });
    }
    await flush();
    expect(mainRenders).toBe(rendersBeforeTicks);

    // وشريط التقدم (مستهلك سياق الزمن) تحدّث فعلاً، بزمن مقروء (4-4).
    const slider = screen.getByLabelText('شريط تقدم التلاوة');
    expect(slider.getAttribute('aria-valuetext')).toBe(
      'الموضع ٣ ثوانٍ من دقيقة واحدة'
    );
  });

  it('AppShell no longer subscribes to the audio context at all', () => {
    const app = read('src/App.tsx');
    expect(app).not.toContain('useAudio');
    const ctx = read('src/context/AudioContext.tsx');
    expect(ctx).toContain('AudioTimeContext');
    expect(ctx).toContain('export function useAudioTime');
  });
});

describe('3-5 + 4-6 - player controls wrap; repeat fields are tall enough', () => {
  it('controls row wraps instead of overflowing a 360px phone', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(
      <>
        <Probe />
        <MiniPlayer />
      </>
    );
    await startSurah2(holder);
    const stopButton = screen.getByLabelText('إيقاف التلاوة');
    expect(stopButton.parentElement?.className).toContain('flex-wrap');
    expect(stopButton.parentElement?.className).toContain('max-w-full');
  });

  it('repeat from/to fields are at least 44px tall', async () => {
    const { holder, Probe } = makeProbe();
    renderProvider(
      <>
        <Probe />
        <MiniPlayer />
      </>
    );
    await startSurah2(holder);
    fireEvent.click(screen.getByLabelText('تكرار الآيات'));
    expect(screen.getByLabelText('تكرار من الآية').className).toContain(
      'min-h-[44px]'
    );
    expect(screen.getByLabelText('تكرار إلى الآية').className).toContain(
      'min-h-[44px]'
    );
  });
});

describe('3-7 + 3-8 + 3-14 + 4-1..4-3 - wiring', () => {
  it('3-7: shared height variables drive App offsets; bars publish measured heights', () => {
    const css = read('src/index.css');
    expect(css).toContain('--sadiq-player-height');
    expect(css).toContain('--sadiq-tabbar-height');
    expect(css).toContain('--sadiq-bottom-chrome-height');
    expect(css).toContain('.px-safe-inline');
    expect(css).toContain('safe-area-inset-left');
    const app = read('src/App.tsx');
    expect(app).toContain('var(--sadiq-bottom-chrome-height)');
    expect(app).not.toContain('pb-36');
    expect(app).not.toContain('bottom-44');
    expect(read('src/components/MiniPlayer.tsx')).toContain(
      "setProperty('--sadiq-player-height'"
    );
    expect(read('src/components/BottomTabBar.tsx')).toContain(
      "setProperty(\n        '--sadiq-tabbar-height'"
    );
  });

  it('3-8: visibility/focus/midnight refresh day, permission and update check', () => {
    const app = read('src/App.tsx');
    expect(app).toContain("addEventListener('visibilitychange'");
    expect(app).toContain('setTodayKey');
    expect(app).toContain('setNotificationPermission(Notification.permission)');
    expect(app).toContain('lastUpdateCheckDayRef');
    expect(app).toContain('nextMidnight');
  });

  it('3-14: owned files use rem text sizes; tab labels are not truncated', () => {
    for (const rel of [
      'src/App.tsx',
      'src/components/MiniPlayer.tsx',
      'src/components/BottomTabBar.tsx',
    ]) {
      expect(read(rel)).not.toMatch(/text-\[\d+px\]/);
    }
    const tabBar = read('src/components/BottomTabBar.tsx');
    expect(tabBar).toContain('text-[0.625rem]');
    expect(tabBar).not.toContain('truncate');
  });

  it('4-1: pre-paint theme script runs before the app module; colors unified', () => {
    const html = read('index.html');
    expect(html).toContain("localStorage.getItem('sadiq_settings_v1')");
    expect(html).toContain("classList.add('dark')");
    expect(html.indexOf('sadiq_settings_v1')).toBeLessThan(
      html.indexOf('/src/main.tsx')
    );
    const config = JSON.parse(read('capacitor.config.json')) as {
      backgroundColor: string;
      plugins: { SplashScreen: { backgroundColor: string } };
    };
    // خلفية WebView تطابق المظهر الفاتح الافتراضي وtheme-color،
    // وخلفية شاشة البداية تطابق صورة البداية نفسها (هوية خضراء).
    expect(config.backgroundColor).toBe('#ffffff');
    expect(config.plugins.SplashScreen.backgroundColor).toBe('#0f766e');
  });

  it('4-2 + 4-3: global focus-visible, main landmark and skip link', () => {
    const css = read('src/index.css');
    expect(css).toContain(':focus-visible');
    expect(css).toContain('html.dark :focus-visible');
    const app = read('src/App.tsx');
    expect(app).toContain('<main');
    expect(app).toContain('id="sadiq-main"');
    expect(app).toContain('sadiq-skip-link');
    expect(app).toContain('تخطَّ إلى المحتوى');
  });
});
