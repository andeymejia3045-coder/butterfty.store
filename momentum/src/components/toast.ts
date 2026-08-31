/**
 * Toasts. Used for confirmations, Undo and discreet error messages.
 * Only one toast is visible at a time — the newest replaces the previous one.
 */

import { h, clear } from '../utils/dom.js';
import { prefersReducedMotion } from '../utils/feedback.js';

export interface ToastOptions {
  text: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger';
  /** Label for the inline action button (e.g. "Undo"). */
  actionLabel?: string;
  onAction?: () => void;
  /** Milliseconds before auto-dismiss. Defaults to 4000, 6000 with an action. */
  duration?: number;
}

let host: HTMLElement | null = null;
let hideTimer: number | null = null;

function ensureHost(): HTMLElement {
  if (host && host.isConnected) return host;
  host = h('div', {
    class: 'toast-host',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  document.body.appendChild(host);
  return host;
}

export function showToast(options: ToastOptions): void {
  const container = ensureHost();
  clear(container);
  if (hideTimer !== null) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }

  const tone = options.tone ?? 'neutral';
  const duration = options.duration ?? (options.actionLabel ? 6000 : 4000);

  const dismiss = (): void => {
    if (!toast.isConnected) return;
    if (prefersReducedMotion()) {
      toast.remove();
      return;
    }
    toast.classList.add('toast--out');
    window.setTimeout(() => toast.remove(), 180);
  };

  const action = options.actionLabel
    ? h(
        'button',
        {
          class: 'toast__action',
          attrs: { type: 'button' },
          on: {
            click: () => {
              options.onAction?.();
              dismiss();
            },
          },
        },
        options.actionLabel,
      )
    : null;

  const toast = h(
    'div',
    { class: `toast toast--${tone}` },
    h('span', { class: 'toast__text', text: options.text }),
    action,
  );

  container.appendChild(toast);
  hideTimer = window.setTimeout(dismiss, duration);
}

export function showError(message: string): void {
  showToast({ text: message, tone: 'danger', duration: 5000 });
}
