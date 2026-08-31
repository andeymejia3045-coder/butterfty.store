/** Small display formatters shared by every page. */
/** 1234 → "1,234" */
export function formatNumber(value) {
    const rounded = Math.round(value);
    const negative = rounded < 0;
    const digits = Math.abs(rounded).toString();
    let out = '';
    for (let i = 0; i < digits.length; i += 1) {
        if (i > 0 && (digits.length - i) % 3 === 0)
            out += ',';
        out += digits[i];
    }
    return negative ? `-${out}` : out;
}
/** 0.837 → "84%" */
export function formatPercent(fraction) {
    return `${Math.round(clamp01(fraction) * 100)}%`;
}
/** Clamp to the 0–1 range. */
export function clamp01(value) {
    if (!Number.isFinite(value))
        return 0;
    if (value < 0)
        return 0;
    if (value > 1)
        return 1;
    return value;
}
export function clamp(value, min, max) {
    if (!Number.isFinite(value))
        return min;
    if (value < min)
        return min;
    if (value > max)
        return max;
    return value;
}
/** Drop trailing ".0" so "20 min" never renders as "20.0 min". */
export function formatValue(value) {
    if (Number.isInteger(value))
        return formatNumber(value);
    return String(Math.round(value * 10) / 10);
}
/** "20 / 30 min" */
export function formatProgressLabel(value, target, unit) {
    const base = `${formatValue(value)} / ${formatValue(target)}`;
    return unit ? `${base} ${unit}` : base;
}
/** "+140 XP" */
export function formatXp(amount) {
    const sign = amount > 0 ? '+' : '';
    return `${sign}${formatNumber(amount)} XP`;
}
export function pluralize(count, one, many) {
    return count === 1 ? one : many;
}
/** Collapse whitespace and hard-limit length (used for notes / titles). */
export function tidyText(input, maxLength) {
    const collapsed = input.replace(/\s+/g, ' ').trim();
    return collapsed.length > maxLength ? collapsed.slice(0, maxLength) : collapsed;
}
/** Case/diacritic-insensitive search normalisation. */
export function normalizeForSearch(input) {
    return input
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}
//# sourceMappingURL=format.js.map