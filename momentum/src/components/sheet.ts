/**
 * Bottom sheet — the single modal primitive used for forms, day details and
 * quick actions. Sheets are rendered in their own overlay root, so a store
 * update never re-renders an open form and never steals focus from an input.
 */

import { focusFirst, h } from '../utils/dom.js';
import { icon } from '../lib/icons.js';
import { prefersReducedMotion } from '../utils/feedback.js';

export interface SheetHandle {
  close: () => void;
  /** The scrollable body element, in case the caller needs to update it. */
  body: HTMLElement;
}

export interface SheetOptions {
  title: string;
  subtitle?: string;
  /** Builds the sheet content. Receives the handle so it can close itself. */
  build: (handle: SheetHandle) => Node;
  /** Optional sticky footer (primary actions). */
  footer?: (handle: SheetHandle) => Node;
  /** Called after the sheet is removed from the DOM. */
  onClose?: () => void;
  /** Sheets used as pickers can be shorter. */
  size?: 'auto' | 'tall';
}

let openCount = 0;

export function openSheet(options: SheetOptions): SheetHandle {
  const previousFocus = document.activeElement as HTMLElement | null;

  const body = h('div', { class: 'sheet__body' });
  const panel = h('div', {
    class: `sheet__panel${options.size === 'tall' ? ' sheet__panel--tall' : ''}`,
    attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': options.title },
  });
  const backdrop = h('div', { class: 'sheet' });

  let closed = false;
  const handle: SheetHandle = {
    body,
    close: () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKeyDown);
      openCount = Math.max(0, openCount - 1);
      if (openCount === 0) document.body.classList.remove('is-locked');

      const remove = (): void => {
        backdrop.remove();
        options.onClose?.();
        previousFocus?.focus?.();
      };
      if (prefersReducedMotion()) remove();
      else {
        backdrop.classList.add('sheet--out');
        window.setTimeout(remove, 200);
      }
    },
  };

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      handle.close();
    }
  }

  const header = h(
    'header',
    { class: 'sheet__header' },
    h('div', { class: 'sheet__grabber' }),
    h(
      'div',
      { class: 'sheet__titles' },
      h('h2', { class: 'sheet__title', text: options.title }),
      options.subtitle
        ? h('p', { class: 'sheet__subtitle', text: options.subtitle })
        : null,
    ),
    h(
      'button',
      {
        class: 'icon-btn sheet__close',
        attrs: { type: 'button', 'aria-label': 'Close' },
        on: { click: () => handle.close() },
      },
      icon('x', { size: 20 }),
    ),
  );

  body.appendChild(options.build(handle));
  panel.appendChild(header);
  panel.appendChild(body);
  if (options.footer) {
    panel.appendChild(h('footer', { class: 'sheet__footer' }, options.footer(handle)));
  }
  backdrop.appendChild(panel);

  backdrop.addEventListener('pointerdown', (event) => {
    if (event.target === backdrop) handle.close();
  });
  document.addEventListener('keydown', onKeyDown);

  openCount += 1;
  document.body.classList.add('is-locked');
  document.body.appendChild(backdrop);
  focusFirst(panel);

  return handle;
}

/* ------------------------------------------------------------------ */
/* Confirmation dialog                                                */
/* ------------------------------------------------------------------ */

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

/** Resolves true when the user confirms. Used only for destructive actions. */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: boolean): void => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const handle = openSheet({
      title: options.title,
      build: () => h('p', { class: 'dialog__message', text: options.message }),
      footer: (sheet) =>
        h(
          'div',
          { class: 'dialog__actions' },
          h(
            'button',
            {
              class: 'btn btn--ghost',
              attrs: { type: 'button' },
              on: {
                click: () => {
                  finish(false);
                  sheet.close();
                },
              },
            },
            options.cancelLabel ?? 'Cancel',
          ),
          h(
            'button',
            {
              class: `btn ${options.danger ? 'btn--danger' : 'btn--primary'}`,
              attrs: { type: 'button' },
              on: {
                click: () => {
                  finish(true);
                  sheet.close();
                },
              },
            },
            options.confirmLabel ?? 'Confirm',
          ),
        ),
      onClose: () => finish(false),
    });

    void handle;
  });
}
