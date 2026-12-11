// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { UpdateInstallButton } from '../src/components/UpdateInstallButton';

const APK_URL = 'https://example.com/sadiq-al-muslim-v1.4.18.apk';

/**
 * 159 (1.4.18) — RED first: ONE shared update button used by both
 * App.tsx and SettingsView.tsx. Clicking it opens the APK, shows
 * short install guidance, and — if the download has not started
 * within seconds (or the open is blocked) — shows a fallback with
 * the showcase link and a retry button.
 */
describe('159 - shared update-install button', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function renderButton(openReturn: unknown = {}) {
    const openSpy = vi.fn(() => openReturn);
    vi.stubGlobal('open', openSpy);
    // jsdom window.open is the same global; stub it explicitly.
    Object.defineProperty(window, 'open', {
      value: openSpy,
      writable: true,
      configurable: true,
    });
    render(<UpdateInstallButton apkUrl={APK_URL} />);
    return openSpy;
  }

  it('opens the APK and shows install guidance on click', () => {
    const openSpy = renderButton();
    fireEvent.click(screen.getByRole('button', { name: 'تحديث التطبيق' }));
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledWith(APK_URL, '_blank', 'noopener,noreferrer');
    expect(
      screen.getByText(/سيُنزَّل ملف التثبيت \(APK\) — افتحه، واسمح عند الطلب بتثبيت/)
    ).toBeTruthy();
    // No fallback yet — the download may still be starting.
    expect(screen.queryByText('إعادة المحاولة')).toBeNull();
  });

  it('shows the fallback (showcase link + retry) after a few seconds', () => {
    const openSpy = renderButton();
    fireEvent.click(screen.getByRole('button', { name: 'تحديث التطبيق' }));
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    const link = screen.getByRole('link', { name: /معرض تطبيقاتنا/ });
    expect(link.getAttribute('href')).toBe('https://apps-showcase.pages.dev');
    fireEvent.click(screen.getByRole('button', { name: 'إعادة المحاولة' }));
    expect(openSpy).toHaveBeenCalledTimes(2);
  });

  it('shows the fallback immediately when window.open is blocked (returns null)', () => {
    renderButton(null);
    fireEvent.click(screen.getByRole('button', { name: 'تحديث التطبيق' }));
    expect(screen.getByRole('button', { name: 'إعادة المحاولة' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /معرض تطبيقاتنا/ })).toBeTruthy();
  });
});
