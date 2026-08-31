/**
 * Per-habit action sheet: day note, top priority, edit, archive, delete.
 * Opened from the "…" button on a habit card and from the Habits list.
 */
import { h } from '../utils/dom.js';
import { formatMedium, formatTime, relativeDayLabel, todayKey } from '../utils/date.js';
import { icon } from '../lib/icons.js';
import { DIFFICULTY_LABEL, frequencyLabel } from '../lib/calc/schedule.js';
import { useCategories, useHabits, useJournal, useProgress } from '../hooks/index.js';
import { confirmAction, openSheet } from './sheet.js';
import { showToast } from './toast.js';
import { openHabitForm } from './habitForm.js';
import { divider, statTile } from './ui.js';
export function openHabitDetails(habit, date = todayKey()) {
    const habits = useHabits();
    const categories = useCategories();
    const journal = useJournal();
    const progress = useProgress();
    const category = categories.byId(habit.categoryId);
    const streak = progress.engine.habitStreak(habit);
    const performance = progress.engine
        .habitPerformance(habit.startDate, progress.today)
        .find((row) => row.habit.id === habit.id);
    const entry = journal.entry(date);
    const isPriority = entry?.topPriorityHabitId === habit.id;
    openSheet({
        title: `${habit.icon} ${habit.name}`,
        subtitle: `${category?.name ?? 'No category'} · ${frequencyLabel(habit)}`,
        size: 'tall',
        build: (handle) => {
            const body = h('div', { class: 'form' });
            body.appendChild(h('div', { class: 'stat-grid stat-grid--3' }, statTile({
                label: 'STREAK',
                value: `${streak.current}`,
                hint: `Best ${streak.best}`,
                iconName: 'flame',
                tone: streak.current > 0 ? 'accent' : 'default',
            }), statTile({
                label: 'RATE',
                value: performance ? `${Math.round(performance.rate * 100)}%` : '—',
                hint: performance
                    ? `${performance.completed}/${performance.scheduled} days`
                    : 'No data',
                iconName: 'chart',
            }), statTile({
                label: 'XP',
                value: `${habit.xp}`,
                hint: DIFFICULTY_LABEL[habit.difficulty],
                iconName: 'bolt',
            })));
            /* Day note ------------------------------------------------- */
            const noteInput = h('textarea', {
                class: 'input input--area',
                attrs: {
                    rows: '2',
                    maxlength: '200',
                    placeholder: 'e.g. Great push session.',
                },
                props: { value: progress.engine.noteFor(habit.id, date) },
            });
            let noteTimer = null;
            const commitNote = () => {
                void habits.setDayNote(habit.id, date, noteInput.value.trim());
            };
            noteInput.addEventListener('input', () => {
                if (noteTimer !== null)
                    window.clearTimeout(noteTimer);
                noteTimer = window.setTimeout(commitNote, 600);
            });
            noteInput.addEventListener('blur', () => {
                if (noteTimer !== null)
                    window.clearTimeout(noteTimer);
                commitNote();
            });
            body.appendChild(h('div', { class: 'field' }, h('label', {
                class: 'field__label',
                text: `Note for ${relativeDayLabel(date, progress.today).toLowerCase()}`,
                attrs: { for: 'habit-day-note' },
            }), Object.assign(noteInput, { id: 'habit-day-note' })));
            /* Top priority --------------------------------------------- */
            if (date === progress.today) {
                body.appendChild(h('button', {
                    class: `row-action${isPriority ? ' is-active' : ''}`,
                    attrs: { type: 'button' },
                    on: {
                        click: () => {
                            void journal.setTopPriority(date, isPriority ? null : habit.id);
                            showToast({
                                text: isPriority
                                    ? 'Top priority cleared.'
                                    : `${habit.name} is today's top priority.`,
                                tone: 'success',
                            });
                            handle.close();
                        },
                    },
                }, icon('star', { size: 18, filled: isPriority }), h('span', {
                    text: isPriority ? 'Remove as top priority' : 'Set as top priority',
                })));
            }
            body.appendChild(divider());
            /* Details -------------------------------------------------- */
            const details = [
                ['Frequency', frequencyLabel(habit)],
                ['Difficulty', DIFFICULTY_LABEL[habit.difficulty]],
                ['Started', formatMedium(habit.startDate)],
            ];
            if (habit.reminder)
                details.push(['Reminder', formatTime(habit.reminder)]);
            if (habit.type !== 'boolean') {
                details.push(['Target', `${habit.target} ${habit.unit}`.trim()]);
            }
            if (habit.notes.trim() !== '')
                details.push(['Notes', habit.notes]);
            body.appendChild(h('dl', { class: 'detail-list' }, ...details.flatMap(([label, value]) => [
                h('dt', { text: label }),
                h('dd', { text: value }),
            ])));
            body.appendChild(divider());
            /* Management ----------------------------------------------- */
            body.appendChild(h('div', { class: 'action-stack' }, h('button', {
                class: 'row-action',
                attrs: { type: 'button' },
                on: {
                    click: () => {
                        handle.close();
                        openHabitForm({ habit });
                    },
                },
            }, icon('pencil', { size: 18 }), h('span', { text: 'Edit habit' })), habit.archived
                ? h('button', {
                    class: 'row-action',
                    attrs: { type: 'button' },
                    on: {
                        click: () => {
                            void habits.restore(habit.id);
                            showToast({ text: `${habit.name} restored.`, tone: 'success' });
                            handle.close();
                        },
                    },
                }, icon('undo', { size: 18 }), h('span', { text: 'Restore habit' }))
                : h('button', {
                    class: 'row-action',
                    attrs: { type: 'button' },
                    on: {
                        click: () => {
                            void habits.archive(habit.id);
                            showToast({
                                text: `${habit.name} archived. History is kept.`,
                                tone: 'success',
                            });
                            handle.close();
                        },
                    },
                }, icon('archive', { size: 18 }), h('span', { text: 'Archive habit (recommended)' })), h('button', {
                class: 'row-action row-action--danger',
                attrs: { type: 'button' },
                on: {
                    click: () => {
                        void (async () => {
                            const confirmed = await confirmAction({
                                title: 'Delete permanently?',
                                message: `"${habit.name}" and its entire history will be removed. Archiving keeps the history instead. This cannot be undone.`,
                                confirmLabel: 'Delete forever',
                                danger: true,
                            });
                            if (!confirmed)
                                return;
                            await habits.remove(habit.id);
                            showToast({ text: `${habit.name} deleted.`, tone: 'warning' });
                            handle.close();
                        })();
                    },
                },
            }, icon('trash', { size: 18 }), h('span', { text: 'Delete permanently' }))));
            return body;
        },
    });
}
//# sourceMappingURL=habitDetails.js.map