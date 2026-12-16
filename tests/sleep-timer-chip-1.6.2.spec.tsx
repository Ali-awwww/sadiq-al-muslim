// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import {
  FakeAudio,
  MINSHAWI_MOSHAF,
  MINSHAWI_RECITER,
  installAudioFetch,
  makeProbe,
  microFlush,
  renderProvider,
} from './audio-harness';
import { MiniPlayer } from '../src/components/MiniPlayer';
import { parseBackupJson } from '../src/lib/backup';

/**
 * كونان 1.6.2 — شريحة مؤقت النوم كانت تُحسب من المتبقي لا من
 * المدة المختارة: اختيار ٣٠ دقيقة ثم مرور ١٥ كان يُطفئ شريحة
 * ٣٠ ويُضيء شريحة ١٥. الشريحة يجب أن تُظهر المدة المختارة
 * دائماً، والمتبقي يبقى معروضاً كما هو في نص الحالة.
 */
describe('konan 1.6.2 - sleep timer chip shows the chosen duration', () => {
  const TIMER_KEY = 'sadiq_sleep_timer_v1';
  const MINUTES_KEY = 'sadiq_sleep_timer_minutes_v1';

  beforeEach(() => {
    FakeAudio.instances.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('fetch', installAudioFetch());
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  async function startPlaying(
    holder: { current: import('../src/context/AudioContext').AudioContextValue | null }
  ) {
    await act(async () => {
      await holder.current!.playSurahFromReciter(
        MINSHAWI_RECITER,
        MINSHAWI_MOSHAF,
        2,
        'البقرة'
      );
    });
    await microFlush();
    const audio = FakeAudio.instances[FakeAudio.instances.length - 1];
    await act(async () => {
      audio.dispatch('loadedmetadata');
      audio.dispatch('canplay');
    });
    await microFlush();
    expect(holder.current!.isPlaying).toBe(true);
  }

  it('chosen 30 stays lit when only 15 remain, and remaining text stays 15', async () => {
    // مؤقت اختير ٣٠ دقيقة ومرّ نصفه: المتبقي ١٥.
    window.localStorage.setItem(TIMER_KEY, String(Date.now() + 15 * 60_000));
    window.localStorage.setItem(MINUTES_KEY, '30');
    const { holder, Probe } = makeProbe();
    renderProvider(
      <>
        <Probe />
        <MiniPlayer />
      </>
    );
    await startPlaying(holder);

    fireEvent.click(screen.getByRole('button', { name: 'مؤقت النوم' }));

    expect(
      screen.getByRole('button', { name: '٣٠ دقيقة' }).getAttribute('aria-pressed')
    ).toBe('true');
    expect(
      screen.getByRole('button', { name: '١٥ دقيقة' }).getAttribute('aria-pressed')
    ).toBe('false');
    // المتبقي صحيح حيث يُعرض.
    expect(screen.getAllByText(/متبقٍ ١٥ دقيقة/).length).toBeGreaterThan(0);
  });

  it('setSleepTimer records the chosen minutes and clearing removes them', () => {
    const { holder, Probe } = makeProbe();
    renderProvider(<Probe />);

    act(() => holder.current!.setSleepTimer(30));
    expect(holder.current!.sleepTimerMinutes).toBe(30);
    expect(window.localStorage.getItem(MINUTES_KEY)).toBe('30');

    act(() => holder.current!.setSleepTimer(null));
    expect(holder.current!.sleepTimerMinutes).toBeNull();
    expect(window.localStorage.getItem(MINUTES_KEY)).toBeNull();
    expect(window.localStorage.getItem(TIMER_KEY)).toBeNull();
  });

  it('backup keeps a valid chosen duration only with a live timer', () => {
    const backup = (data: Record<string, unknown>) =>
      JSON.stringify({
        formatVersion: 1,
        app: 'sadiq-al-muslim',
        exportedAt: new Date().toISOString(),
        data,
      });
    const live = parseBackupJson(
      backup({
        sadiq_sleep_timer_v1: Date.now() + 15 * 60_000,
        sadiq_sleep_timer_minutes_v1: 30,
      })
    );
    expect(live.sadiq_sleep_timer_minutes_v1).toBe(30);

    const endOfSurah = parseBackupJson(
      backup({
        sadiq_sleep_mode_v1: 'endOfSurah',
        sadiq_sleep_timer_v1: Date.now() + 15 * 60_000,
        sadiq_sleep_timer_minutes_v1: 30,
      })
    );
    expect(endOfSurah.sadiq_sleep_timer_minutes_v1).toBeUndefined();

    const invalid = parseBackupJson(
      backup({
        sadiq_sleep_timer_v1: Date.now() + 15 * 60_000,
        sadiq_sleep_timer_minutes_v1: 7,
      })
    );
    expect(invalid.sadiq_sleep_timer_minutes_v1).toBeUndefined();
  });
});
