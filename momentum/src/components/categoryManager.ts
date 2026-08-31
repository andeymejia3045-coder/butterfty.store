/**
 * Category manager: rename, recolour, adjust Life Score weight, add and remove.
 * Built-in categories can be edited but not deleted, and no category can be
 * deleted while habits still point at it.
 */

import type { Category } from '../types/index.js';
import { h } from '../utils/dom.js';
import { clamp } from '../utils/format.js';
import { CATEGORY_COLORS, CATEGORY_EMOJI } from '../data/emoji.js';
import { useCategories } from '../hooks/index.js';
import { confirmAction, openSheet } from './sheet.js';
import { showError, showToast } from './toast.js';
import { divider } from './ui.js';
import { icon } from '../lib/icons.js';

export function openCategoryManager(): void {
  openSheet({
    title: 'Categories',
    subtitle: 'Weight controls how much a category moves the Life Score.',
    size: 'tall',
    build: (handle) => {
      const body = h('div', { class: 'form' });
      const list = h('div', { class: 'action-stack' });

      const renderList = (): void => {
        const categories = useCategories();
        list.replaceChildren(
          ...categories.all.map((category) =>
            buildRow(category, categories.usageCount(category.id), renderList),
          ),
        );
      };
      renderList();
      body.appendChild(list);
      body.appendChild(divider());
      body.appendChild(buildCreate(renderList, handle.close));
      return body;
    },
  });
}

function buildRow(category: Category, usage: number, refresh: () => void): HTMLElement {
  const categories = useCategories();

  const nameInput = h('input', {
    class: 'input',
    attrs: { type: 'text', maxlength: '24', 'aria-label': `${category.name} name` },
    props: { value: category.name },
    on: {
      change: (event) => {
        const value = (event.currentTarget as HTMLInputElement).value.trim();
        if (value === '') {
          showError('A category needs a name.');
          (event.currentTarget as HTMLInputElement).value = category.name;
          return;
        }
        void categories.update(category.id, { name: value });
      },
    },
  });

  const weightLabel = h('span', {
    class: 'range__value',
    text: `×${category.weight.toFixed(2)}`,
  });
  const weightRange = h('input', {
    class: 'range',
    attrs: {
      type: 'range',
      min: '0.25',
      max: '3',
      step: '0.25',
      'aria-label': `${category.name} weight`,
    },
    props: { value: String(category.weight) },
    on: {
      input: (event) => {
        const parsed = Number((event.currentTarget as HTMLInputElement).value);
        const weight = clamp(parsed, 0.25, 3);
        weightLabel.textContent = `×${weight.toFixed(2)}`;
        void categories.update(category.id, { weight });
      },
    },
  });

  const colorRow = h(
    'div',
    { class: 'color-row' },
    ...CATEGORY_COLORS.map((color) =>
      h('button', {
        class: `color-dot${color === category.color ? ' is-active' : ''}`,
        style: { background: color },
        attrs: { type: 'button', 'aria-label': `Colour ${color}` },
        on: {
          click: () => {
            void categories.update(category.id, { color });
            refresh();
          },
        },
      }),
    ),
  );

  const emojiRow = h(
    'div',
    { class: 'icon-picker__grid icon-picker__grid--compact' },
    ...CATEGORY_EMOJI.map((glyph) =>
      h(
        'button',
        {
          class: `icon-picker__option${glyph === category.icon ? ' is-active' : ''}`,
          attrs: { type: 'button', 'aria-label': `Icon ${glyph}` },
          on: {
            click: () => {
              void categories.update(category.id, { icon: glyph });
              refresh();
            },
          },
        },
        glyph,
      ),
    ),
  );

  return h(
    'div',
    { class: 'category-row' },
    h(
      'div',
      { class: 'category-row__head' },
      h('span', {
        class: 'category-row__swatch',
        style: { background: category.color },
        aria: { hidden: 'true' },
      }),
      nameInput,
      category.builtin || usage > 0
        ? h('span', {
            class: 'tag tag--muted',
            text: usage > 0 ? `${usage} habit${usage === 1 ? '' : 's'}` : 'Built-in',
          })
        : h(
            'button',
            {
              class: 'icon-btn icon-btn--danger',
              attrs: { type: 'button', 'aria-label': `Delete ${category.name}` },
              on: {
                click: () => {
                  void (async () => {
                    const confirmed = await confirmAction({
                      title: 'Delete category?',
                      message: `"${category.name}" will be removed. No habits use it, so no history is lost.`,
                      confirmLabel: 'Delete',
                      danger: true,
                    });
                    if (!confirmed) return;
                    const removed = await categories.remove(category.id);
                    if (!removed) {
                      showError('That category is still used by a habit.');
                      return;
                    }
                    showToast({ text: 'Category deleted.', tone: 'warning' });
                    refresh();
                  })();
                },
              },
            },
            icon('trash', { size: 17 }),
          ),
    ),
    emojiRow,
    colorRow,
    h(
      'div',
      { class: 'category-row__weight' },
      h('span', { class: 'field__label', text: 'Life Score weight' }),
      weightLabel,
      weightRange,
    ),
  );
}

function buildCreate(refresh: () => void, close: () => void): HTMLElement {
  void close;
  const categories = useCategories();
  let icon_ = CATEGORY_EMOJI[0] ?? '🎯';
  let color = CATEGORY_COLORS[0] ?? '#FF7A2F';

  const nameInput = h('input', {
    class: 'input',
    attrs: { type: 'text', maxlength: '24', placeholder: 'New category name' },
  });

  const emojiRow = h(
    'div',
    { class: 'icon-picker__grid icon-picker__grid--compact' },
    ...CATEGORY_EMOJI.map((glyph) =>
      h(
        'button',
        {
          class: `icon-picker__option${glyph === icon_ ? ' is-active' : ''}`,
          attrs: { type: 'button', 'aria-label': `Icon ${glyph}` },
          on: {
            click: (event) => {
              icon_ = glyph;
              for (const node of emojiRow.querySelectorAll('.icon-picker__option')) {
                node.classList.remove('is-active');
              }
              (event.currentTarget as HTMLElement).classList.add('is-active');
            },
          },
        },
        glyph,
      ),
    ),
  );

  const colorRow = h(
    'div',
    { class: 'color-row' },
    ...CATEGORY_COLORS.map((option) =>
      h('button', {
        class: `color-dot${option === color ? ' is-active' : ''}`,
        style: { background: option },
        attrs: { type: 'button', 'aria-label': `Colour ${option}` },
        on: {
          click: (event) => {
            color = option;
            for (const node of colorRow.querySelectorAll('.color-dot')) {
              node.classList.remove('is-active');
            }
            (event.currentTarget as HTMLElement).classList.add('is-active');
          },
        },
      }),
    ),
  );

  return h(
    'div',
    { class: 'field' },
    h('span', { class: 'field__label', text: 'Add a category' }),
    nameInput,
    emojiRow,
    colorRow,
    h(
      'button',
      {
        class: 'btn btn--primary btn--block',
        attrs: { type: 'button' },
        on: {
          click: () => {
            const name = nameInput.value.trim();
            if (name === '') {
              showError('Give the category a name.');
              return;
            }
            void categories.create(name, icon_, color).then(() => {
              nameInput.value = '';
              showToast({ text: `${name} added.`, tone: 'success' });
              refresh();
            });
          },
        },
      },
      'Add category',
    ),
  );
}
