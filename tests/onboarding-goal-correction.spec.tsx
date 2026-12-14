// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { OnboardingWizard } from '../src/components/OnboardingWizard';
import { correctDailyGoal, isValidDailyGoal } from '../src/lib/onboarding';

/**
 * كونان 6 — هدف يومي عشري في معالج الإعداد الأولي: كان 4.5 يبقى
 * بعد القصّ بين 1 و100 وتعلن رسالة التصحيح «فصُحّح إلى ٤.٥»،
 * ثم يشترط isValidDailyGoal عدداً صحيحاً فيُطبَّق الافتراضي 4
 * عند الإنهاء خلاف المعلن. الآن يُقرَّب لعدد صحيح قبل العرض
 * والحفظ، فتطابق الرسالة ما يُحفظ فعلاً.
 */
afterEach(() => cleanup());

describe('كونان 6 - correctDailyGoal', () => {
  it('rounds decimals to the nearest integer', () => {
    expect(correctDailyGoal(4.5)).toBe(5);
    expect(correctDailyGoal(4.4)).toBe(4);
    expect(correctDailyGoal(2.5)).toBe(3);
    expect(correctDailyGoal(10)).toBe(10);
  });

  it('clamps to 1..100 and maps non-finite input to 1', () => {
    expect(correctDailyGoal(0)).toBe(1);
    expect(correctDailyGoal(0.4)).toBe(1);
    expect(correctDailyGoal(-3)).toBe(1);
    expect(correctDailyGoal(100.6)).toBe(100);
    expect(correctDailyGoal(250)).toBe(100);
    expect(correctDailyGoal(NaN)).toBe(1);
    expect(correctDailyGoal(Infinity)).toBe(1);
  });

  it('always returns a valid daily goal', () => {
    for (const v of [4.5, 0, 0.9, 99.5, 100.4, NaN, -1, 101]) {
      expect(isValidDailyGoal(correctDailyGoal(v))).toBe(true);
    }
  });
});

describe('كونان 6 - OnboardingWizard decimal goal', () => {
  it('announces the rounded integer and saves exactly that on finish', () => {
    const onDone = vi.fn();
    render(
      <OnboardingWizard
        reciters={[{ id: 112, name: 'قارئ', moshaf: [] }]}
        recitersLoading={false}
        recitersError={null}
        onRetryReciters={vi.fn()}
        initialReciterId={112}
        initialTheme="light"
        initialDailyGoal={4}
        initialReminderTime="08:00"
        initialReminderEnabled={false}
        onDone={onDone}
        onSkip={vi.fn()}
      />
    );
    fireEvent.click(screen.getByText('التالي'));
    fireEvent.click(screen.getByText('التالي'));
    screen.getByText('الهدف اليومي');

    const input = screen.getByLabelText('عدد الصفحات يومياً') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '4.5' } });

    // الرسالة تعلن العدد الصحيح المقرَّب، والحقل يعرضه نفسه.
    screen.getByText(/فصُحّح إلى ٥/);
    expect(input.value).toBe('5');

    fireEvent.click(screen.getByText('إنهاء'));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0].dailyGoalPages).toBe(5);
  });
});
