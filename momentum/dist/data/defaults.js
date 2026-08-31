/**
 * First-run data: the seven built-in categories, the demo habits described in
 * the product spec, and the default profile / settings rows.
 *
 * This only runs once, on an empty database. Everything created here is fully
 * editable and deletable afterwards.
 */
import { nowTimestamp, todayKey } from '../utils/date.js';
import { createId } from '../utils/id.js';
import { suggestedXp } from '../lib/calc/schedule.js';
export const CATEGORY_IDS = {
    discipline: 'cat_discipline',
    body: 'cat_body',
    mind: 'cat_mind',
    money: 'cat_money',
    work: 'cat_work',
    learning: 'cat_learning',
    recovery: 'cat_recovery',
};
export function defaultCategories() {
    return [
        {
            id: CATEGORY_IDS.discipline,
            name: 'Discipline',
            icon: '🔥',
            color: '#FF7A2F',
            weight: 1,
            order: 0,
            builtin: true,
        },
        {
            id: CATEGORY_IDS.body,
            name: 'Body',
            icon: '🏋️',
            color: '#F2545B',
            weight: 1,
            order: 1,
            builtin: true,
        },
        {
            id: CATEGORY_IDS.mind,
            name: 'Mind',
            icon: '🧠',
            color: '#8B7DF7',
            weight: 1,
            order: 2,
            builtin: true,
        },
        {
            id: CATEGORY_IDS.money,
            name: 'Money',
            icon: '💰',
            color: '#34C77B',
            weight: 1,
            order: 3,
            builtin: true,
        },
        {
            id: CATEGORY_IDS.work,
            name: 'Work',
            icon: '⚡',
            color: '#4A9DFF',
            weight: 1,
            order: 4,
            builtin: true,
        },
        {
            id: CATEGORY_IDS.learning,
            name: 'Learning',
            icon: '📚',
            color: '#E8B44A',
            weight: 1,
            order: 5,
            builtin: true,
        },
        {
            id: CATEGORY_IDS.recovery,
            name: 'Recovery',
            icon: '😴',
            color: '#4CC8D4',
            weight: 1,
            order: 6,
            builtin: true,
        },
    ];
}
const SEED_SPECS = [
    {
        name: 'Workout',
        icon: '🏋️',
        categoryId: CATEGORY_IDS.body,
        type: 'boolean',
        target: 1,
        unit: '',
        difficulty: 'normal',
        frequency: { kind: 'daily', days: [], timesPerWeek: 7 },
        reminder: '07:00',
    },
    {
        name: 'Drink 2L Water',
        icon: '💧',
        categoryId: CATEGORY_IDS.body,
        type: 'count',
        target: 8,
        unit: 'glasses',
        difficulty: 'easy',
        frequency: { kind: 'daily', days: [], timesPerWeek: 7 },
        reminder: null,
    },
    {
        name: 'Read 20 Minutes',
        icon: '📚',
        categoryId: CATEGORY_IDS.learning,
        type: 'duration',
        target: 20,
        unit: 'min',
        difficulty: 'normal',
        frequency: { kind: 'daily', days: [], timesPerWeek: 7 },
        reminder: '21:00',
    },
    {
        name: 'Meditate 10 Minutes',
        icon: '🧠',
        categoryId: CATEGORY_IDS.mind,
        type: 'duration',
        target: 10,
        unit: 'min',
        difficulty: 'normal',
        frequency: { kind: 'daily', days: [], timesPerWeek: 7 },
        reminder: '06:45',
    },
    {
        name: 'Track Expenses',
        icon: '💰',
        categoryId: CATEGORY_IDS.money,
        type: 'boolean',
        target: 1,
        unit: '',
        difficulty: 'easy',
        frequency: { kind: 'daily', days: [], timesPerWeek: 7 },
        reminder: '22:00',
    },
    {
        name: 'Deep Work',
        icon: '⚡',
        categoryId: CATEGORY_IDS.work,
        type: 'duration',
        target: 90,
        unit: 'min',
        difficulty: 'hard',
        frequency: { kind: 'days', days: [1, 2, 3, 4, 5], timesPerWeek: 5 },
        reminder: '09:00',
    },
    {
        name: 'Sleep Before 11 PM',
        icon: '😴',
        categoryId: CATEGORY_IDS.recovery,
        type: 'boolean',
        target: 1,
        unit: '',
        difficulty: 'normal',
        frequency: { kind: 'daily', days: [], timesPerWeek: 7 },
        reminder: '22:30',
    },
];
export function defaultHabits(startDate = todayKey()) {
    const now = nowTimestamp();
    return SEED_SPECS.map((spec, index) => ({
        id: createId('habit'),
        name: spec.name,
        icon: spec.icon,
        categoryId: spec.categoryId,
        type: spec.type,
        target: spec.target,
        unit: spec.unit,
        difficulty: spec.difficulty,
        xp: suggestedXp(spec.difficulty),
        frequency: spec.frequency,
        reminder: spec.reminder,
        startDate,
        notes: '',
        archived: false,
        archivedAt: null,
        order: index,
        createdAt: now,
        updatedAt: now,
    }));
}
export function defaultProfile() {
    const now = nowTimestamp();
    return {
        id: 'profile',
        name: '',
        identity: '',
        focusAreas: [],
        onboarded: false,
        createdAt: now,
        updatedAt: now,
    };
}
export function defaultSettings() {
    return {
        id: 'settings',
        theme: 'dark',
        weekStart: 1,
        successThreshold: 0.8,
        defaultReminder: null,
        motion: 'system',
        sound: false,
        haptics: true,
        updatedAt: nowTimestamp(),
    };
}
//# sourceMappingURL=defaults.js.map