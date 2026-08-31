/**
 * Icon set — hand-authored 24×24 stroke icons.
 *
 * Kept as data rather than markup so icons can be rendered at any size with a
 * single code path, and so the whole set costs one small module instead of an
 * icon-font or an image sprite.
 */

import { svg } from '../utils/dom.js';

type Shape =
  { t: 'path'; d: string } | { t: 'circle'; cx: number; cy: number; r: number };

const p = (d: string): Shape => ({ t: 'path', d });
const c = (cx: number, cy: number, r: number): Shape => ({ t: 'circle', cx, cy, r });

const ICONS: Record<string, Shape[]> = {
  sun: [
    c(12, 12, 4),
    p(
      'M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M19.1 4.9l-1.5 1.5M6.4 17.6l-1.5 1.5',
    ),
  ],
  moon: [p('M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.6 6.6 0 0 0 11 11z')],
  chart: [p('M4 3v17h17'), p('M7.5 15l3.5-4.5 3 2.8L20 6')],
  plus: [p('M12 5v14M5 12h14')],
  minus: [p('M5 12h14')],
  check: [p('M20 6.5 9.2 17.3 4 12.1')],
  checkCircle: [c(12, 12, 9), p('M8.2 12.3l2.7 2.7 5-5.6')],
  x: [p('M18 6 6 18M6 6l12 12')],
  calendar: [
    p('M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z'),
    p('M8 2.5v4M16 2.5v4M3 10h18'),
  ],
  user: [c(12, 8, 4), p('M4.5 21v-1.5A4.5 4.5 0 0 1 9 15h6a4.5 4.5 0 0 1 4.5 4.5V21')],
  flame: [
    p('M12 22a6 6 0 0 0 6-6c0-4.2-3.2-6.7-6-10-2.8 3.3-6 5.8-6 10a6 6 0 0 0 6 6z'),
    p(
      'M12 18.2a2.4 2.4 0 0 0 2.4-2.4c0-1.7-1.2-2.6-2.4-4.1-1.2 1.5-2.4 2.4-2.4 4.1a2.4 2.4 0 0 0 2.4 2.4z',
    ),
  ],
  bolt: [p('M13.5 2 4.5 14h5.6l-1.1 8 9.5-12.4h-5.7L13.5 2z')],
  search: [c(11, 11, 7), p('M20.5 20.5 16 16')],
  sliders: [p('M4 7h16M4 12h16M4 17h16'), c(9, 7, 2), c(15, 12, 2), c(7, 17, 2)],
  archive: [p('M3 4h18v4H3z'), p('M5 8v12h14V8'), p('M10 12h4')],
  trash: [p('M4 7h16M9.5 7V4h5v3M6.5 7l1 14h9l1-14M10.5 11v6M13.5 11v6')],
  pencil: [p('M4 20.5h4.2L20 8.7l-4.2-4.2L4 16.3v4.2z'), p('M14.5 6l4.2 4.2')],
  target: [c(12, 12, 8.5), c(12, 12, 4.5), c(12, 12, 1)],
  book: [
    p('M4 4.5A1.5 1.5 0 0 1 5.5 3H20v18H5.5A1.5 1.5 0 0 1 4 19.5v-15z'),
    p('M8.5 3v18'),
  ],
  download: [p('M4 16.5V20h16v-3.5'), p('M12 3.5v11M7.8 10.4l4.2 4.2 4.2-4.2')],
  upload: [p('M4 16.5V20h16v-3.5'), p('M12 14.6v-11M7.8 7.7 12 3.5l4.2 4.2')],
  alert: [p('M12 3 2.2 20.5h19.6L12 3z'), p('M12 9.5v4.5M12 17.3h.01')],
  info: [c(12, 12, 9), p('M12 11v5.5M12 7.8h.01')],
  undo: [p('M3.5 12a8.5 8.5 0 1 0 2.9-6.4L3 8.5'), p('M3 3.5v5h5')],
  list: [p('M8.5 6h12M8.5 12h12M8.5 18h12M4 6h.01M4 12h.01M4 18h.01')],
  trophy: [
    p('M8 3.5h8V8a4 4 0 0 1-8 0V3.5z'),
    p('M8 5.5H5.2A3 3 0 0 0 8.5 9M16 5.5h2.8A3 3 0 0 1 15.5 9'),
    p('M12 12v3.5M9 20.5h6M10 17.5h4'),
  ],
  shield: [p('M12 3l8 3v6.2c0 4.8-3.4 7.8-8 9-4.6-1.2-8-4.2-8-9V6l8-3z')],
  clock: [c(12, 12, 9), p('M12 7.2V12l3.6 2.1')],
  flag: [p('M5.5 3v18'), p('M5.5 4h12.5l-2 4 2 4H5.5')],
  star: [
    p('M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.7l6.1-.9L12 3.2z'),
  ],
  lock: [p('M6 11h12v9.5H6z'), p('M9 11V8.2a3 3 0 0 1 6 0V11')],
  arrowUp: [p('M12 19.5V5M5.5 11.5 12 5l6.5 6.5')],
  arrowDown: [p('M12 4.5V19M5.5 12.5 12 19l6.5-6.5')],
  arrowRight: [p('M4.5 12h14M13 6l6 6-6 6')],
  chevronLeft: [p('M15 18.5 8.5 12 15 5.5')],
  chevronRight: [p('M9 5.5 15.5 12 9 18.5')],
  chevronDown: [p('M6 9.5 12 15.5 18 9.5')],
  chevronUp: [p('M6 14.5 12 8.5 18 14.5')],
  filter: [p('M3.5 5h17l-6.8 8v6.2l-3.4-1.8V13L3.5 5z')],
  pause: [p('M9.5 5v14M14.5 5v14')],
  play: [p('M8.5 4.8 19 12 8.5 19.2V4.8z')],
  refresh: [p('M20.5 12a8.5 8.5 0 1 1-2.9-6.4L21 8.5'), p('M21 3.5v5h-5')],
  more: [c(5.5, 12, 1.4), c(12, 12, 1.4), c(18.5, 12, 1.4)],
  edit: [p('M12 20.5H4v-8L16.5 0'), p('M4 20.5h16')],
  grid: [p('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z')],
};

export type IconName = keyof typeof ICONS;

export interface IconOptions {
  size?: number;
  /** Extra classes on the <svg> element. */
  class?: string;
  strokeWidth?: number;
  /** Filled instead of stroked (used by the flame). */
  filled?: boolean;
}

export function icon(name: IconName, options: IconOptions = {}): SVGSVGElement {
  const shapes = ICONS[name] ?? ICONS['info'] ?? [];
  const size = options.size ?? 20;
  const root = svg('svg', {
    class: `icon${options.class ? ` ${options.class}` : ''}`,
    attrs: {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: options.filled ? 'currentColor' : 'none',
      stroke: options.filled ? 'none' : 'currentColor',
      'stroke-width': options.strokeWidth ?? 1.9,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
  });

  for (const shape of shapes) {
    if (shape.t === 'path') {
      root.appendChild(svg('path', { attrs: { d: shape.d } }));
    } else {
      root.appendChild(
        svg('circle', { attrs: { cx: shape.cx, cy: shape.cy, r: shape.r } }),
      );
    }
  }
  return root;
}

export function hasIcon(name: string): name is IconName {
  return Object.prototype.hasOwnProperty.call(ICONS, name);
}
