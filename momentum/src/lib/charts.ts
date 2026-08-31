/**
 * SVG chart primitives.
 *
 * All charts are pure SVG with a `viewBox`, so they scale to any container
 * width without a resize listener and stay crisp on phone screens. The only
 * chart with an intrinsic pixel width is the year heatmap, which is meant to
 * scroll horizontally inside its own container.
 */

import { svg } from '../utils/dom.js';
import { clamp01 } from '../utils/format.js';

/* ------------------------------------------------------------------ */
/* Progress ring                                                      */
/* ------------------------------------------------------------------ */

export interface RingOptions {
  /** 0–100 */
  value: number;
  size?: number;
  thickness?: number;
  /** Stroke colour of the progress arc. */
  color?: string;
  trackColor?: string;
  /** Skip the draw-in animation. */
  animate?: boolean;
}

export function progressRing(options: RingOptions): SVGSVGElement {
  const size = options.size ?? 180;
  const thickness = options.thickness ?? 12;
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const fraction = clamp01((options.value ?? 0) / 100);

  const root = svg('svg', {
    class: 'ring',
    attrs: {
      viewBox: `0 0 ${size} ${size}`,
      width: size,
      height: size,
      'aria-hidden': 'true',
      focusable: 'false',
    },
  });

  root.appendChild(
    svg('circle', {
      class: 'ring__track',
      attrs: {
        cx: size / 2,
        cy: size / 2,
        r: radius,
        fill: 'none',
        stroke: options.trackColor ?? 'var(--ring-track)',
        'stroke-width': thickness,
      },
    }),
  );

  const arc = svg('circle', {
    class: 'ring__value',
    attrs: {
      cx: size / 2,
      cy: size / 2,
      r: radius,
      fill: 'none',
      stroke: options.color ?? 'var(--accent)',
      'stroke-width': thickness,
      'stroke-linecap': 'round',
      'stroke-dasharray': `${circumference} ${circumference}`,
      'stroke-dashoffset':
        options.animate === false ? circumference * (1 - fraction) : circumference,
      transform: `rotate(-90 ${size / 2} ${size / 2})`,
    },
  });
  root.appendChild(arc);

  if (options.animate !== false) {
    requestAnimationFrame(() => {
      arc.setAttribute('stroke-dashoffset', String(circumference * (1 - fraction)));
    });
  }

  return root;
}

/* ------------------------------------------------------------------ */
/* Bar chart                                                          */
/* ------------------------------------------------------------------ */

export interface BarDatum {
  label: string;
  value: number;
  /** Optional per-bar colour override. */
  color?: string;
  highlight?: boolean;
}

export interface BarChartOptions {
  data: BarDatum[];
  /** Upper bound of the value axis. Defaults to the max of the data. */
  max?: number;
  /** Text drawn above each bar (e.g. "80%"). */
  valueLabel?: (datum: BarDatum) => string;
  showValues?: boolean;
  ariaLabel: string;
}

export function barChart(options: BarChartOptions): SVGSVGElement {
  const { data } = options;
  const count = Math.max(data.length, 1);
  const slot = 44;
  const barWidth = 22;
  const width = count * slot;
  const plotHeight = 120;
  const labelHeight = 26;
  const valueHeight = options.showValues === false ? 6 : 20;
  const height = plotHeight + labelHeight + valueHeight;

  const maxValue = Math.max(options.max ?? 0, ...data.map((d) => d.value), 1);

  const root = svg('svg', {
    class: 'chart chart--bars',
    attrs: {
      viewBox: `0 0 ${width} ${height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label': options.ariaLabel,
    },
  });

  data.forEach((datum, index) => {
    const x = index * slot + (slot - barWidth) / 2;
    const ratio = clamp01(datum.value / maxValue);
    const barHeight = Math.max(ratio * plotHeight, datum.value > 0 ? 4 : 2);
    const y = valueHeight + plotHeight - barHeight;

    root.appendChild(
      svg('rect', {
        class: 'chart__track',
        attrs: {
          x,
          y: valueHeight,
          width: barWidth,
          height: plotHeight,
          rx: barWidth / 2,
        },
      }),
    );

    root.appendChild(
      svg('rect', {
        class: `chart__bar${datum.highlight ? ' chart__bar--highlight' : ''}`,
        attrs: {
          x,
          y,
          width: barWidth,
          height: barHeight,
          rx: barWidth / 2,
          ...(datum.color ? { fill: datum.color } : {}),
        },
      }),
    );

    if (options.showValues !== false) {
      const text = options.valueLabel
        ? options.valueLabel(datum)
        : String(Math.round(datum.value));
      root.appendChild(
        svg(
          'text',
          {
            class: 'chart__value',
            attrs: { x: x + barWidth / 2, y: valueHeight - 6, 'text-anchor': 'middle' },
          },
          text,
        ),
      );
    }

    root.appendChild(
      svg(
        'text',
        {
          class: 'chart__label',
          attrs: {
            x: x + barWidth / 2,
            y: valueHeight + plotHeight + 18,
            'text-anchor': 'middle',
          },
        },
        datum.label,
      ),
    );
  });

  return root;
}

/* ------------------------------------------------------------------ */
/* Line / area chart                                                  */
/* ------------------------------------------------------------------ */

export interface LinePoint {
  label: string;
  value: number;
}

export interface LineChartOptions {
  data: LinePoint[];
  max?: number;
  ariaLabel: string;
  /** Draw a filled area under the line. */
  area?: boolean;
  /** Indexes whose label should be printed on the x axis. */
  labelEvery?: number;
}

export function lineChart(options: LineChartOptions): SVGSVGElement {
  const data = options.data;
  const width = 320;
  const plotHeight = 120;
  const labelHeight = 22;
  const padX = 6;
  const height = plotHeight + labelHeight;
  const maxValue = Math.max(options.max ?? 0, ...data.map((d) => d.value), 1);

  const root = svg('svg', {
    class: 'chart chart--line',
    attrs: {
      viewBox: `0 0 ${width} ${height}`,
      preserveAspectRatio: 'none',
      role: 'img',
      'aria-label': options.ariaLabel,
    },
  });

  // Baseline + two guides.
  for (const fraction of [0, 0.5, 1]) {
    const y = plotHeight - fraction * plotHeight;
    root.appendChild(
      svg('line', {
        class: 'chart__grid',
        attrs: { x1: 0, y1: y, x2: width, y2: y },
      }),
    );
  }

  if (data.length === 0) return root;

  const stepX = data.length > 1 ? (width - padX * 2) / (data.length - 1) : 0;
  const pointAt = (index: number, value: number): [number, number] => [
    padX + index * stepX,
    plotHeight - clamp01(value / maxValue) * (plotHeight - 8) - 4,
  ];

  const coords = data.map((d, i) => pointAt(i, d.value));
  const linePath = coords
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ');

  if (options.area !== false) {
    const first = coords[0];
    const last = coords[coords.length - 1];
    if (first && last) {
      root.appendChild(
        svg('path', {
          class: 'chart__area',
          attrs: {
            d: `${linePath} L${last[0].toFixed(1)} ${plotHeight} L${first[0].toFixed(1)} ${plotHeight} Z`,
          },
        }),
      );
    }
  }

  root.appendChild(svg('path', { class: 'chart__line', attrs: { d: linePath } }));

  const lastCoord = coords[coords.length - 1];
  if (lastCoord) {
    root.appendChild(
      svg('circle', {
        class: 'chart__dot',
        attrs: { cx: lastCoord[0], cy: lastCoord[1], r: 3.5 },
      }),
    );
  }

  const every = options.labelEvery ?? Math.max(1, Math.ceil(data.length / 5));
  data.forEach((datum, index) => {
    if (index % every !== 0 && index !== data.length - 1) return;
    const coord = coords[index];
    if (!coord) return;
    root.appendChild(
      svg(
        'text',
        {
          class: 'chart__label',
          attrs: {
            x: coord[0],
            y: plotHeight + 16,
            'text-anchor':
              index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle',
          },
        },
        datum.label,
      ),
    );
  });

  return root;
}

/* ------------------------------------------------------------------ */
/* Year heatmap                                                       */
/* ------------------------------------------------------------------ */

export interface HeatmapCell {
  date: string;
  /** 0–1 completion fraction. Negative means "outside the tracked range". */
  value: number;
  future: boolean;
}

export interface HeatmapOptions {
  /** Chronological list of days, must start on the first day of a week. */
  cells: HeatmapCell[];
  /** Labels for the seven rows, top to bottom. */
  rowLabels: string[];
  monthLabelFor: (date: string) => string | null;
  onSelect?: (date: string) => void;
}

const HEAT_CELL = 13;
const HEAT_GAP = 3;

export function heatmap(options: HeatmapOptions): SVGSVGElement {
  const columns = Math.ceil(options.cells.length / 7);
  const labelWidth = 26;
  const monthRow = 16;
  const width = labelWidth + columns * (HEAT_CELL + HEAT_GAP);
  const height = monthRow + 7 * (HEAT_CELL + HEAT_GAP);

  const root = svg('svg', {
    class: 'heatmap',
    attrs: {
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      role: 'img',
      'aria-label': 'Completion heatmap for the last year',
    },
  });

  options.rowLabels.forEach((label, row) => {
    if (!label) return;
    root.appendChild(
      svg(
        'text',
        {
          class: 'heatmap__row-label',
          attrs: {
            x: 0,
            y: monthRow + row * (HEAT_CELL + HEAT_GAP) + HEAT_CELL - 2,
          },
        },
        label,
      ),
    );
  });

  let lastMonthLabel = '';
  options.cells.forEach((cell, index) => {
    const column = Math.floor(index / 7);
    const row = index % 7;
    const x = labelWidth + column * (HEAT_CELL + HEAT_GAP);
    const y = monthRow + row * (HEAT_CELL + HEAT_GAP);

    if (row === 0) {
      const monthLabel = options.monthLabelFor(cell.date);
      if (monthLabel && monthLabel !== lastMonthLabel) {
        lastMonthLabel = monthLabel;
        root.appendChild(
          svg('text', { class: 'heatmap__month', attrs: { x, y: 11 } }, monthLabel),
        );
      }
    }

    const level = cell.future ? -1 : heatLevel(cell.value);
    const rect = svg('rect', {
      class: `heatmap__cell heatmap__cell--l${level < 0 ? 'x' : level}`,
      attrs: {
        x,
        y,
        width: HEAT_CELL,
        height: HEAT_CELL,
        rx: 3,
        'data-date': cell.date,
      },
    });
    if (!cell.future && options.onSelect) {
      rect.setAttribute('tabindex', '0');
      rect.setAttribute('role', 'button');
      rect.setAttribute('aria-label', `${cell.date}: ${Math.round(cell.value * 100)}%`);
      rect.addEventListener('click', () => options.onSelect?.(cell.date));
      rect.addEventListener('keydown', (event) => {
        const key = (event as KeyboardEvent).key;
        if (key === 'Enter' || key === ' ') {
          event.preventDefault();
          options.onSelect?.(cell.date);
        }
      });
    }
    root.appendChild(rect);
  });

  return root;
}

/** Five discrete intensity buckets — the same ramp is used by the calendar. */
export function heatLevel(fraction: number): 0 | 1 | 2 | 3 | 4 {
  const value = clamp01(fraction);
  if (value <= 0) return 0;
  if (value < 0.4) return 1;
  if (value < 0.7) return 2;
  if (value < 1) return 3;
  return 4;
}
