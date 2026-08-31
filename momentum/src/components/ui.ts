/**
 * Shared presentational building blocks. Everything here is stateless: it takes
 * data, returns DOM. Pages compose these instead of repeating markup.
 */

import type { Child } from '../utils/dom.js';
import { h } from '../utils/dom.js';
import type { IconName } from '../lib/icons.js';
import { icon } from '../lib/icons.js';
import { clamp01, formatPercent } from '../utils/format.js';

export function card(className: string | null, ...children: Child[]): HTMLElement {
  return h('section', { class: `card${className ? ` ${className}` : ''}` }, ...children);
}

export function sectionHeader(label: string, action?: Node | null): HTMLElement {
  return h(
    'div',
    { class: 'section-header' },
    h('h2', { class: 'section-header__label', text: label }),
    action ?? null,
  );
}

export function textButton(
  label: string,
  onClick: () => void,
  options: { iconName?: IconName; class?: string } = {},
): HTMLButtonElement {
  return h(
    'button',
    {
      class: `text-btn${options.class ? ` ${options.class}` : ''}`,
      attrs: { type: 'button' },
      on: { click: onClick },
    },
    options.iconName ? icon(options.iconName, { size: 16 }) : null,
    h('span', { text: label }),
  );
}

export function iconButton(
  name: IconName,
  label: string,
  onClick: () => void,
  options: { class?: string; size?: number } = {},
): HTMLButtonElement {
  return h(
    'button',
    {
      class: `icon-btn${options.class ? ` ${options.class}` : ''}`,
      attrs: { type: 'button', 'aria-label': label, title: label },
      on: { click: onClick },
    },
    icon(name, { size: options.size ?? 20 }),
  );
}

export interface StatTileOptions {
  label: string;
  value: string;
  hint?: string;
  iconName?: IconName;
  tone?: 'default' | 'accent' | 'positive' | 'warning';
}

export function statTile(options: StatTileOptions): HTMLElement {
  return h(
    'div',
    { class: `stat stat--${options.tone ?? 'default'}` },
    h(
      'div',
      { class: 'stat__top' },
      options.iconName ? icon(options.iconName, { size: 15 }) : null,
      h('span', { class: 'stat__label', text: options.label }),
    ),
    h('div', { class: 'stat__value', text: options.value }),
    options.hint ? h('div', { class: 'stat__hint', text: options.hint }) : null,
  );
}

export function pill(text: string, color?: string): HTMLElement {
  return h('span', {
    class: 'pill',
    text,
    style: color ? { color, borderColor: `${color}44`, background: `${color}1a` } : {},
  });
}

export function progressBar(
  fraction: number,
  options: { color?: string; height?: number; class?: string } = {},
): HTMLElement {
  const value = clamp01(fraction);
  return h(
    'div',
    {
      class: `bar${options.class ? ` ${options.class}` : ''}`,
      style: options.height ? { height: `${options.height}px` } : {},
      attrs: {
        role: 'progressbar',
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': String(Math.round(value * 100)),
      },
    },
    h('div', {
      class: 'bar__fill',
      style: {
        width: `${value * 100}%`,
        ...(options.color ? { background: options.color } : {}),
      },
    }),
  );
}

export interface BarRow {
  label: string;
  /** 0–1 */
  value: number;
  color?: string;
  meta?: string;
  onClick?: () => void;
}

export function barList(rows: BarRow[]): HTMLElement {
  return h(
    'ul',
    { class: 'bar-list' },
    ...rows.map((row) => {
      const content: Child[] = [
        h(
          'div',
          { class: 'bar-list__top' },
          h('span', { class: 'bar-list__label', text: row.label }),
          h('span', {
            class: 'bar-list__value',
            text: row.meta ?? formatPercent(row.value),
          }),
        ),
        progressBar(row.value, row.color ? { color: row.color } : {}),
      ];
      return h(
        'li',
        { class: 'bar-list__item' },
        row.onClick
          ? h(
              'button',
              {
                class: 'bar-list__button',
                attrs: { type: 'button' },
                on: { click: row.onClick },
              },
              ...content,
            )
          : h('div', { class: 'bar-list__button bar-list__button--static' }, ...content),
      );
    }),
  );
}

export interface EmptyStateOptions {
  iconName: IconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function emptyState(options: EmptyStateOptions): HTMLElement {
  return h(
    'div',
    { class: 'empty' },
    h('div', { class: 'empty__icon' }, icon(options.iconName, { size: 26 })),
    h('h3', { class: 'empty__title', text: options.title }),
    h('p', { class: 'empty__message', text: options.message }),
    options.actionLabel && options.onAction
      ? h(
          'button',
          {
            class: 'btn btn--primary',
            attrs: { type: 'button' },
            on: { click: options.onAction },
          },
          options.actionLabel,
        )
      : null,
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function segmented<T extends string>(
  options: SegmentedOption<T>[],
  current: T,
  onChange: (value: T) => void,
  ariaLabel: string,
): HTMLElement {
  return h(
    'div',
    { class: 'segmented', attrs: { role: 'tablist', 'aria-label': ariaLabel } },
    ...options.map((option) =>
      h(
        'button',
        {
          class: `segmented__item${option.value === current ? ' is-active' : ''}`,
          attrs: {
            type: 'button',
            role: 'tab',
            'aria-selected': option.value === current ? 'true' : 'false',
          },
          on: { click: () => onChange(option.value) },
        },
        option.label,
      ),
    ),
  );
}

export function field(label: string, control: Node, hint?: string): HTMLElement {
  return h(
    'div',
    { class: 'field' },
    h('label', { class: 'field__label', text: label }),
    control,
    hint ? h('p', { class: 'field__hint', text: hint }) : null,
  );
}

/** Field wrapper that connects a real <label for> to its control. */
export function labeledInput(
  id: string,
  label: string,
  control: HTMLElement,
  hint?: string,
): HTMLElement {
  control.id = id;
  return h(
    'div',
    { class: 'field' },
    h('label', { class: 'field__label', text: label, attrs: { for: id } }),
    control,
    hint ? h('p', { class: 'field__hint', text: hint }) : null,
  );
}

export function divider(): HTMLElement {
  return h('div', { class: 'divider' });
}

export function skeleton(lines = 3): HTMLElement {
  return h(
    'div',
    { class: 'skeleton' },
    ...Array.from({ length: lines }, () => h('div', { class: 'skeleton__line' })),
  );
}

export function metaRow(...children: Child[]): HTMLElement {
  return h('div', { class: 'meta-row' }, ...children);
}

export interface ToggleRowOptions {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Accessible switch built on a real checkbox input. */
export function toggleRow(options: ToggleRowOptions): HTMLElement {
  const input = h('input', {
    class: 'switch__input',
    attrs: { type: 'checkbox', role: 'switch' },
    props: { checked: options.checked },
    on: {
      change: (event) => {
        options.onChange((event.currentTarget as HTMLInputElement).checked);
      },
    },
  });

  return h(
    'label',
    { class: 'setting-row' },
    h(
      'span',
      { class: 'setting-row__text' },
      h('span', { class: 'setting-row__label', text: options.label }),
      options.description
        ? h('span', { class: 'setting-row__desc', text: options.description })
        : null,
    ),
    h('span', { class: 'switch' }, input, h('span', { class: 'switch__track' })),
  );
}

export interface RowLinkOptions {
  label: string;
  description?: string;
  iconName: IconName;
  onClick: () => void;
  tone?: 'default' | 'danger';
}

export function rowLink(options: RowLinkOptions): HTMLElement {
  return h(
    'button',
    {
      class: `row-action row-action--large${options.tone === 'danger' ? ' row-action--danger' : ''}`,
      attrs: { type: 'button' },
      on: { click: options.onClick },
    },
    h('span', { class: 'row-action__icon' }, icon(options.iconName, { size: 20 })),
    h(
      'span',
      { class: 'row-action__text' },
      h('span', { class: 'row-action__label', text: options.label }),
      options.description
        ? h('span', { class: 'row-action__desc', text: options.description })
        : null,
    ),
    icon('chevronRight', { size: 18 }),
  );
}
