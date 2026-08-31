/**
 * Shared side-effects for logging a habit: haptics, sound, floating XP, the
 * Perfect Day celebration and the Undo toast. Used by Today and by the
 * calendar day detail so both behave identically.
 */

import type { BonusKind } from '../types/index.js';
import type { CompletionResult } from '../state/store.js';
import { BONUS_LABEL, BONUS_XP } from '../lib/calc/xp.js';
import { celebratePerfectDay, floatXp } from './celebrate.js';
import { showError, showToast } from './toast.js';
import { feedback } from '../utils/feedback.js';

export interface HabitActionOptions {
  habitName: string;
  /** Rect captured *before* the action, since the card is re-rendered. */
  rect: DOMRect | null;
  /** Whether the habit was already complete before the action ran. */
  wasCompleted: boolean;
  /** Suppress the undo toast (used by the stepper's intermediate taps). */
  quiet?: boolean;
}

function bonusXpTotal(bonuses: BonusKind[]): number {
  return bonuses.reduce((total, bonus) => total + BONUS_XP[bonus], 0);
}

export async function runHabitAction(
  action: () => Promise<CompletionResult>,
  options: HabitActionOptions,
): Promise<void> {
  let result: CompletionResult;
  try {
    result = await action();
  } catch (error) {
    showError(error instanceof Error ? error.message : 'That change could not be saved.');
    return;
  }

  const stateChanged = result.completed !== options.wasCompleted;
  feedback(result.completed && stateChanged ? 'success' : 'tap');

  if (options.rect && result.xpDelta !== 0) {
    floatXp(options.rect, result.xpDelta);
  }

  if (result.bonuses.includes('perfect_day')) {
    celebratePerfectDay(bonusXpTotal(result.bonuses));
    const extra = result.bonuses.filter((bonus) => bonus !== 'perfect_day');
    if (extra.length > 0) {
      window.setTimeout(() => {
        showToast({
          text: `${extra.map((bonus) => BONUS_LABEL[bonus]).join(' · ')} · +${bonusXpTotal(extra)} XP`,
          tone: 'success',
        });
      }, 2000);
    }
    return;
  }

  if (options.quiet === true || !stateChanged) return;

  showToast({
    text: result.completed
      ? `${options.habitName} done${result.xpDelta > 0 ? ` · +${result.xpDelta} XP` : ''}`
      : `${options.habitName} unchecked`,
    tone: result.completed ? 'success' : 'neutral',
    actionLabel: 'Undo',
    onAction: () => {
      void result.undo();
    },
  });
}
