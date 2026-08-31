/**
 * TODAY'S MISSION — a short line chosen by rules, never by an API.
 *
 * Selection is deterministic for a given day + situation so the line does not
 * flicker on every re-render, but it changes as the day progresses.
 */
/** Stable pseudo-random index derived from the date + rule id. */
function pick(lines, seed) {
    if (lines.length === 0)
        return '';
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
        hash ^= seed.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    const index = Math.abs(hash) % lines.length;
    return lines[index] ?? lines[0] ?? '';
}
const RULES = [
    {
        id: 'no-habits',
        priority: 100,
        when: (i) => i.progress.scheduled === 0,
        lines: [
            'Nothing scheduled. Build the system first.',
            'An empty day is a decision. Add one habit.',
        ],
    },
    {
        id: 'perfect-done',
        priority: 95,
        when: (i) => i.progress.perfect,
        lines: [
            'Perfect day. Remember how this feels.',
            'Everything done. That is the standard now.',
            'Closed the day clean. Do it again tomorrow.',
        ],
    },
    {
        id: 'one-away',
        priority: 90,
        when: (i) => i.progress.scheduled - i.progress.completed === 1,
        lines: [
            'One habit away from a perfect day.',
            'One left. Finish what you started.',
            'Do not stop on the last one.',
        ],
    },
    {
        id: 'protect-streak',
        priority: 80,
        when: (i) => i.streak >= 7 && !i.progress.successful && i.part !== 'morning',
        lines: [
            'Protect the streak.',
            `Do not break the chain today.`,
            'The streak is an asset. Defend it.',
        ],
    },
    {
        id: 'reset',
        priority: 78,
        when: (i) => i.brokenRecently && i.streak <= 1,
        lines: [
            'Reset, not quit. Day one again.',
            'The streak is gone. The habit is not.',
            'Start the new streak right now.',
        ],
    },
    {
        id: 'beat-yesterday',
        priority: 70,
        when: (i) => i.yesterday !== null &&
            i.yesterday.scheduled > 0 &&
            i.yesterday.rate >= 0.8 &&
            i.progress.rate < i.yesterday.rate,
        lines: ['Yesterday was good. Beat it.', 'Match yesterday, then pass it.'],
    },
    {
        id: 'falling',
        priority: 68,
        when: (i) => i.momentum.state === 'falling',
        lines: [
            'The trend is down. Turn it today.',
            'Slipping is a choice too. Choose again.',
        ],
    },
    {
        id: 'morning-open',
        priority: 50,
        when: (i) => i.part === 'morning' && i.progress.completed === 0,
        lines: [
            'Win the first hour.',
            'Start with the hardest one.',
            'No negotiation before breakfast.',
        ],
    },
    {
        id: 'afternoon-remaining',
        priority: 48,
        when: (i) => i.part === 'afternoon' && i.progress.completed < i.progress.scheduled,
        lines: [
            'Half the day is gone. The list is not.',
            'Close the gaps before the evening.',
            'Momentum now, not later.',
        ],
    },
    {
        id: 'evening-remaining',
        priority: 46,
        when: (i) => i.part === 'evening' && i.progress.completed < i.progress.scheduled,
        lines: [
            'Finish what you started.',
            'Late is still done.',
            'Clean the day before you sleep.',
        ],
    },
    {
        id: 'unstoppable',
        priority: 40,
        when: (i) => i.momentum.state === 'unstoppable',
        lines: ['This is what consistency looks like.', 'Keep the pressure on.'],
    },
    {
        id: 'default',
        priority: 0,
        when: () => true,
        lines: [
            'Do the work. Count it later.',
            'Discipline over motivation.',
            'Small day. Same standard.',
        ],
    },
];
export function missionForDay(input) {
    const remaining = input.progress.scheduled - input.progress.completed;
    let best = null;
    for (const rule of RULES) {
        if (!rule.when(input))
            continue;
        if (!best || rule.priority > best.priority)
            best = rule;
    }
    const rule = best ?? RULES[RULES.length - 1];
    if (!rule)
        return 'Do the work.';
    // A couple of rules read better with the live numbers baked in.
    if (rule.id === 'afternoon-remaining' && remaining > 1) {
        return `${remaining} habits left. No excuses.`;
    }
    if (rule.id === 'morning-open' && input.progress.scheduled > 0) {
        const seeded = pick(rule.lines, `${input.date}:${rule.id}`);
        return seeded;
    }
    return pick(rule.lines, `${input.date}:${rule.id}:${input.part}`);
}
//# sourceMappingURL=missions.js.map