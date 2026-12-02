import { describe, expect, it } from 'vitest';
import {
  isOnboardingDone,
  isValidDailyGoal,
  isValidReminderTime,
  nextOnboardingStep,
  ONBOARDING_STEPS,
} from '../src/lib/onboarding';
import {
  eveningNudgeDateForToday,
  isValidTimeHHMM,
  shouldScheduleEveningNudge,
} from '../src/lib/nativeReminders';

describe('180 - first-run onboarding wizard (logic)', () => {
  it('shows once: not done until a value is stored', () => {
    expect(isOnboardingDone(null)).toBe(false);
    expect(isOnboardingDone(undefined)).toBe(false);
    expect(isOnboardingDone('')).toBe(false);
    expect(isOnboardingDone('1')).toBe(true);
    expect(isOnboardingDone('skipped')).toBe(true);
  });

  it('has exactly three steps in order: reciter, theme, goal', () => {
    expect([...ONBOARDING_STEPS]).toEqual(['reciter', 'theme', 'goal']);
    expect(nextOnboardingStep('reciter')).toBe('theme');
    expect(nextOnboardingStep('theme')).toBe('goal');
    expect(nextOnboardingStep('goal')).toBeNull();
  });

  it('validates the goal (1..100 pages) and the reminder time', () => {
    expect(isValidDailyGoal(1)).toBe(true);
    expect(isValidDailyGoal(4)).toBe(true);
    expect(isValidDailyGoal(100)).toBe(true);
    expect(isValidDailyGoal(0)).toBe(false);
    expect(isValidDailyGoal(101)).toBe(false);
    expect(isValidDailyGoal(NaN)).toBe(false);
    expect(isValidDailyGoal(2.5)).toBe(false);

    expect(isValidReminderTime('08:00')).toBe(true);
    expect(isValidReminderTime('21:30')).toBe(true);
    expect(isValidReminderTime('24:00')).toBe(false);
    expect(isValidReminderTime('8:00')).toBe(false);
    expect(isValidReminderTime('')).toBe(false);
  });
});

describe('181 - evening "you have not read your wird yet" nudge', () => {
  it('"read" = any page completed today: nudge only when zero pages', () => {
    expect(shouldScheduleEveningNudge(0)).toBe(true);
    expect(shouldScheduleEveningNudge(1)).toBe(false);
    expect(shouldScheduleEveningNudge(5)).toBe(false);
    expect(shouldScheduleEveningNudge(NaN)).toBe(true);
  });

  it('eveningNudgeDateForToday returns today at HH:MM when still ahead', () => {
    const morning = new Date(2026, 11, 2, 10, 0, 0);
    const at = eveningNudgeDateForToday('21:00', morning);
    expect(at).not.toBeNull();
    expect(at!.getFullYear()).toBe(2026);
    expect(at!.getMonth()).toBe(11);
    expect(at!.getDate()).toBe(2);
    expect(at!.getHours()).toBe(21);
    expect(at!.getMinutes()).toBe(0);
  });

  it('returns null when the time already passed today', () => {
    const late = new Date(2026, 11, 2, 22, 30, 0);
    expect(eveningNudgeDateForToday('21:00', late)).toBeNull();
    expect(eveningNudgeDateForToday('25:00', late)).toBeNull();
  });

  it('isValidTimeHHMM accepts 00:00..23:59 only', () => {
    expect(isValidTimeHHMM('00:00')).toBe(true);
    expect(isValidTimeHHMM('23:59')).toBe(true);
    expect(isValidTimeHHMM('24:00')).toBe(false);
    expect(isValidTimeHHMM('9:00')).toBe(false);
    expect(isValidTimeHHMM('')).toBe(false);
    expect(isValidTimeHHMM('21:60')).toBe(false);
  });
});
