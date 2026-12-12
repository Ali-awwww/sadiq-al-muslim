// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { UpdateInstallButton } from '../src/components/UpdateInstallButton';

const APK_URL = 'https://github.com/Ali-awwww/sadiq-al-muslim/releases/download/v1.5.10/app-release.apk';

/**
 * 159 (1.4.18) — RED first: ONE shared update button used by both
 * App.tsx and SettingsView.tsx. Clicking it opens the APK, shows
 * short install guidance, and — if the download has not started
 * within seconds — shows a fallback with the showcase link and a
 * retry button. A null return from window.open (noopener) must NOT
 * be reported as a blocked open: it happens on success too (2-7).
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
      screen.getByText(/افتح ملف التثبيت \(APK\) بعد تنزيله، واسمح عند الطلب بتثبيت/)
    ).toBeTruthy();
    // No fallback yet — the download may still be starting.
    expect(screen.queryByText('إعادة المحاولة')).toBeNull();
    // Main button disabled while waiting: no accidental second download.
    expect(
      (screen.getByRole('button', { name: 'تحديث التطبيق' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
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

  it('does not claim a blocked open when window.open returns null (noopener)', () => {
    const openSpy = renderButton(null);
    fireEvent.click(screen.getByRole('button', { name: 'تحديث التطبيق' }));
    // null is the spec result with noopener even on success: no
    // blocked claim, no immediate fallback — guidance only.
    expect(screen.queryByText(/مُنع/)).toBeNull();
    expect(screen.queryByText('إعادة المحاولة')).toBeNull();
    expect(
      screen.getByText(/افتح ملف التثبيت \(APK\) بعد تنزيله/)
    ).toBeTruthy();
    // After the delay the conditional fallback appears, with the
    // showcase link and a user-initiated retry.
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByText(/إن لم يبدأ التنزيل/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /معرض تطبيقاتنا/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'إعادة المحاولة' }));
    expect(openSpy).toHaveBeenCalledTimes(2);
  });
});
