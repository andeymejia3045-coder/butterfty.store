/**
 * Shared presentational building blocks. Everything here is stateless: it takes
 * data, returns DOM. Pages compose these instead of repeating markup.
 */
import { h } from '../utils/dom.js';
import { icon } from '../lib/icons.js';
import { clamp01, formatPercent } from '../utils/format.js';
export function card(className, ...children) {
    return h('section', { class: `card${className ? ` ${className}` : ''}` }, ...children);
}
export function sectionHeader(label, action) {
    return h('div', { class: 'section-header' }, h('h2', { class: 'section-header__label', text: label }), action ?? null);
}
export function textButton(label, onClick, options = {}) {
    return h('button', {
        class: `text-btn${options.class ? ` ${options.class}` : ''}`,
        attrs: { type: 'button' },
        on: { click: onClick },
    }, options.iconName ? icon(options.iconName, { size: 16 }) : null, h('span', { text: label }));
}
export function iconButton(name, label, onClick, options = {}) {
    return h('button', {
        class: `icon-btn${options.class ? ` ${options.class}` : ''}`,
        attrs: { type: 'button', 'aria-label': label, title: label },
        on: { click: onClick },
    }, icon(name, { size: options.size ?? 20 }));
}
export function statTile(options) {
    return h('div', { class: `stat stat--${options.tone ?? 'default'}` }, h('div', { class: 'stat__top' }, options.iconName ? icon(options.iconName, { size: 15 }) : null, h('span', { class: 'stat__label', text: options.label })), h('div', { class: 'stat__value', text: options.value }), options.hint ? h('div', { class: 'stat__hint', text: options.hint }) : null);
}
export function pill(text, color) {
    return h('span', {
        class: 'pill',
        text,
        style: color ? { color, borderColor: `${color}44`, background: `${color}1a` } : {},
    });
}
export function progressBar(fraction, options = {}) {
    const value = clamp01(fraction);
    return h('div', {
        class: `bar${options.class ? ` ${options.class}` : ''}`,
        style: options.height ? { height: `${options.height}px` } : {},
        attrs: {
            role: 'progressbar',
            'aria-valuemin': '0',
            'aria-valuemax': '100',
            'aria-valuenow': String(Math.round(value * 100)),
        },
    }, h('div', {
        class: 'bar__fill',
        style: {
            width: `${value * 100}%`,
            ...(options.color ? { background: options.color } : {}),
        },
    }));
}
export function barList(rows) {
    return h('ul', { class: 'bar-list' }, ...rows.map((row) => {
        const content = [
            h('div', { class: 'bar-list__top' }, h('span', { class: 'bar-list__label', text: row.label }), h('span', {
                class: 'bar-list__value',
                text: row.meta ?? formatPercent(row.value),
            })),
            progressBar(row.value, row.color ? { color: row.color } : {}),
        ];
        return h('li', { class: 'bar-list__item' }, row.onClick
            ? h('button', {
                class: 'bar-list__button',
                attrs: { type: 'button' },
                on: { click: row.onClick },
            }, ...content)
            : h('div', { class: 'bar-list__button bar-list__button--static' }, ...content));
    }));
}
export function emptyState(options) {
    return h('div', { class: 'empty' }, h('div', { class: 'empty__icon' }, icon(options.iconName, { size: 26 })), h('h3', { class: 'empty__title', text: options.title }), h('p', { class: 'empty__message', text: options.message }), options.actionLabel && options.onAction
        ? h('button', {
            class: 'btn btn--primary',
            attrs: { type: 'button' },
            on: { click: options.onAction },
        }, options.actionLabel)
        : null);
}
export function segmented(options, current, onChange, ariaLabel) {
    return h('div', { class: 'segmented', attrs: { role: 'tablist', 'aria-label': ariaLabel } }, ...options.map((option) => h('button', {
        class: `segmented__item${option.value === current ? ' is-active' : ''}`,
        attrs: {
            type: 'button',
            role: 'tab',
            'aria-selected': option.value === current ? 'true' : 'false',
        },
        on: { click: () => onChange(option.value) },
    }, option.label)));
}
export function field(label, control, hint) {
    return h('div', { class: 'field' }, h('label', { class: 'field__label', text: label }), control, hint ? h('p', { class: 'field__hint', text: hint }) : null);
}
/** Field wrapper that connects a real <label for> to its control. */
export function labeledInput(id, label, control, hint) {
    control.id = id;
    return h('div', { class: 'field' }, h('label', { class: 'field__label', text: label, attrs: { for: id } }), control, hint ? h('p', { class: 'field__hint', text: hint }) : null);
}
export function divider() {
    return h('div', { class: 'divider' });
}
export function skeleton(lines = 3) {
    return h('div', { class: 'skeleton' }, ...Array.from({ length: lines }, () => h('div', { class: 'skeleton__line' })));
}
export function metaRow(...children) {
    return h('div', { class: 'meta-row' }, ...children);
}
/** Accessible switch built on a real checkbox input. */
export function toggleRow(options) {
    const input = h('input', {
        class: 'switch__input',
        attrs: { type: 'checkbox', role: 'switch' },
        props: { checked: options.checked },
        on: {
            change: (event) => {
                options.onChange(event.currentTarget.checked);
            },
        },
    });
    return h('label', { class: 'setting-row' }, h('span', { class: 'setting-row__text' }, h('span', { class: 'setting-row__label', text: options.label }), options.description
        ? h('span', { class: 'setting-row__desc', text: options.description })
        : null), h('span', { class: 'switch' }, input, h('span', { class: 'switch__track' })));
}
export function rowLink(options) {
    return h('button', {
        class: `row-action row-action--large${options.tone === 'danger' ? ' row-action--danger' : ''}`,
        attrs: { type: 'button' },
        on: { click: options.onClick },
    }, h('span', { class: 'row-action__icon' }, icon(options.iconName, { size: 20 })), h('span', { class: 'row-action__text' }, h('span', { class: 'row-action__label', text: options.label }), options.description
        ? h('span', { class: 'row-action__desc', text: options.description })
        : null), icon('chevronRight', { size: 18 }));
}
//# sourceMappingURL=ui.js.map