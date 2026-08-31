/**
 * Perfect Day celebration — deliberately restrained: a single ring pulse, one
 * line of type, gone in under two seconds. No confetti, no cartoons.
 * Fully skipped when reduced motion is active (a toast is shown instead).
 */
import { h } from '../utils/dom.js';
import { feedback, prefersReducedMotion } from '../utils/feedback.js';
import { showToast } from './toast.js';
export function celebratePerfectDay(bonusXp) {
    feedback('celebrate');
    if (prefersReducedMotion()) {
        showToast({
            text: bonusXp > 0 ? `Perfect Day · +${bonusXp} XP` : 'Perfect Day',
            tone: 'success',
        });
        return;
    }
    const overlay = h('div', { class: 'celebrate', attrs: { role: 'status', 'aria-live': 'polite' } }, h('div', { class: 'celebrate__inner' }, h('div', { class: 'celebrate__ring' }), h('p', { class: 'celebrate__kicker', text: 'ALL HABITS COMPLETE' }), h('h2', { class: 'celebrate__title', text: 'PERFECT DAY' }), bonusXp > 0 ? h('p', { class: 'celebrate__xp', text: `+${bonusXp} XP` }) : null));
    const dismiss = () => {
        if (!overlay.isConnected)
            return;
        overlay.classList.add('celebrate--out');
        window.setTimeout(() => overlay.remove(), 240);
    };
    overlay.addEventListener('pointerdown', dismiss);
    document.body.appendChild(overlay);
    window.setTimeout(dismiss, 1900);
}
/**
 * Small floating "+20 XP" that rises from a tapped element.
 * Takes a rect rather than the element because the element is usually replaced
 * by the re-render that the same interaction triggers.
 */
export function floatXp(rect, amount) {
    if (amount === 0 || prefersReducedMotion())
        return;
    const bubble = h('span', {
        class: 'xp-float',
        text: `${amount > 0 ? '+' : ''}${amount} XP`,
        style: {
            left: `${rect.left + rect.width / 2}px`,
            top: `${rect.top}px`,
        },
    });
    document.body.appendChild(bubble);
    window.setTimeout(() => bubble.remove(), 900);
}
//# sourceMappingURL=celebrate.js.map