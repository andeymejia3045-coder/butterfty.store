/**
 * Fixed bottom navigation with the raised centre action.
 * Five slots: Today · Progress · + · Calendar · Profile.
 * The bar respects `env(safe-area-inset-bottom)` and the page reserves matching
 * padding, so it never covers content.
 */
import { h } from '../utils/dom.js';
import { icon } from '../lib/icons.js';
import { hrefFor } from '../app/router.js';
import { openSheet } from './sheet.js';
import { openHabitForm } from './habitForm.js';
import { openGoalForm } from './goalForm.js';
import { openJournalSheet } from './journalSheet.js';
import { feedback } from '../utils/feedback.js';
const ITEMS = [
    { route: 'today', label: 'Today', iconName: 'sun' },
    { route: 'progress', label: 'Progress', iconName: 'chart' },
    { route: 'calendar', label: 'Calendar', iconName: 'calendar' },
    { route: 'profile', label: 'Profile', iconName: 'user' },
];
export function bottomNav(active) {
    const link = (item) => {
        const isActive = item.route === active ||
            (item.route === 'profile' && active === 'settings') ||
            (item.route === 'today' && active === 'habits') ||
            (item.route === 'progress' && active === 'goals');
        return h('a', {
            class: `nav__item${isActive ? ' is-active' : ''}`,
            attrs: {
                href: hrefFor(item.route),
                'aria-current': isActive ? 'page' : 'false',
            },
            on: { click: () => feedback('tap') },
        }, icon(item.iconName, { size: 22 }), h('span', { class: 'nav__label', text: item.label }));
    };
    return h('nav', { class: 'nav', attrs: { 'aria-label': 'Main navigation' } }, link(ITEMS[0]), link(ITEMS[1]), h('button', {
        class: 'nav__fab',
        attrs: { type: 'button', 'aria-label': 'Quick add' },
        on: {
            click: () => {
                feedback('tap');
                openQuickAdd();
            },
        },
    }, icon('plus', { size: 26, strokeWidth: 2.4 })), link(ITEMS[2]), link(ITEMS[3]));
}
export function openQuickAdd() {
    openSheet({
        title: 'Quick add',
        build: (handle) => {
            const actions = [
                {
                    label: 'New habit',
                    description: 'Add something you will do repeatedly.',
                    iconName: 'checkCircle',
                    run: () => openHabitForm(),
                },
                {
                    label: 'New goal',
                    description: 'Set a long-term target.',
                    iconName: 'target',
                    run: () => openGoalForm(),
                },
                {
                    label: 'Journal entry',
                    description: 'Log your mood and one sentence.',
                    iconName: 'book',
                    run: () => openJournalSheet(),
                },
            ];
            return h('div', { class: 'action-stack' }, ...actions.map((action) => h('button', {
                class: 'row-action row-action--large',
                attrs: { type: 'button' },
                on: {
                    click: () => {
                        handle.close();
                        // Let the closing sheet finish before opening the next one.
                        window.setTimeout(action.run, 180);
                    },
                },
            }, h('span', { class: 'row-action__icon' }, icon(action.iconName, { size: 20 })), h('span', { class: 'row-action__text' }, h('span', { class: 'row-action__label', text: action.label }), h('span', { class: 'row-action__desc', text: action.description })))));
        },
    });
}
//# sourceMappingURL=nav.js.map