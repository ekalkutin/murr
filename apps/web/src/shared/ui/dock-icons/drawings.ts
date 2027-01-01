import type React from 'react';

type ShapeProps = React.SVGAttributes<SVGElement> & { motion?: string };

export type IconShape = [tag: 'path' | 'rect' | 'circle', props: ShapeProps];

type IconDrawing = {
  shapes: IconShape[];
  /** Moves the whole icon instead of its parts. */
  motion?: string;
};

export const drawings = {
  ellipsis: {
    shapes: [
      [
        'circle',
        {
          motion: 'hop',
          cx: '4',
          cy: '10',
          r: '1.6',
          fill: 'currentColor',
          stroke: 'none',
        },
      ],
      [
        'circle',
        {
          motion: 'hop',
          cx: '10',
          cy: '10',
          r: '1.6',
          fill: 'currentColor',
          stroke: 'none',
        },
      ],
      [
        'circle',
        {
          motion: 'hop',
          cx: '16',
          cy: '10',
          r: '1.6',
          fill: 'currentColor',
          stroke: 'none',
        },
      ],
    ],
  },
  plus: {
    shapes: [
      ['path', { motion: 'grow', d: 'M3 10h14' }],
      ['path', { motion: 'grow', d: 'M10 3v14' }],
    ],
  },
  x: {
    shapes: [
      ['path', { motion: 'shrink', d: 'M4.5 4.5l11 11' }],
      ['path', { motion: 'shrink', d: 'M15.5 4.5l-11 11' }],
    ],
  },
  check: {
    shapes: [
      [
        'path',
        { motion: 'tick', pathLength: '1', d: 'M3 10.25 7.5 14.75 17 5.25' },
      ],
    ],
  },
  'arrow-up': {
    shapes: [['path', { motion: 'up', d: 'M10 17V3m-6 6 6-6 6 6' }]],
  },
  'chevron-down': {
    shapes: [['path', { motion: 'down', d: 'M4.5 7.25 10 12.75l5.5-5.5' }]],
  },
  search: {
    motion: 'search',
    shapes: [
      ['circle', { cx: '8.6', cy: '8.6', r: '6.1' }],
      ['path', { d: 'M13.25 13.25l4.25 4.25' }],
    ],
  },
  pencil: {
    shapes: [
      [
        'path',
        {
          motion: 'write',
          d: 'M3 12.75 13.2 2.6a2 2 0 0 1 2.8 0L17.4 4a2 2 0 0 1 0 2.8L7.25 17 2 18ZM11.5 4.5l4 4',
        },
      ],
    ],
  },
  pin: {
    shapes: [
      [
        'path',
        { motion: 'land', d: 'M8 5.5 13 2l5 5-3.5 5-1.5 4-9-9ZM8.5 11.5 2 18' },
      ],
    ],
  },
  'pin-off': {
    shapes: [
      ['path', { d: 'M5.5 5.5H8L13 2l5 5-3.5 5v2.5' }],
      ['path', { motion: 'hover-needle', d: 'M10 10 2 18' }],
      ['path', { d: 'M2 2l16 16' }],
    ],
  },
  'maximize-2': {
    shapes: [
      ['path', { motion: 'launch', d: 'M11 3h6v6m-6 0 6-6' }],
      ['path', { motion: 'land', d: 'M9 17H3v-6m6 0-6 6' }],
    ],
  },
  'message-square': {
    shapes: [
      [
        'path',
        {
          d: 'M5.5 3h9A3.5 3.5 0 0 1 18 6.5V12a3.5 3.5 0 0 1-3.5 3.5H7L2 18V6.5A3.5 3.5 0 0 1 5.5 3Z',
        },
      ],
      [
        'path',
        {
          motion: 'typing',
          d: 'M6 9.5h.01M10 9.5h.01M14 9.5h.01',
          opacity: '0',
          strokeWidth: '2.2',
        },
      ],
    ],
  },
  'message-square-text': {
    shapes: [
      [
        'path',
        {
          d: 'M5.5 3h9A3.5 3.5 0 0 1 18 6.5V12a3.5 3.5 0 0 1-3.5 3.5H7L2 18V6.5A3.5 3.5 0 0 1 5.5 3Z',
        },
      ],
      ['path', { motion: 'message', d: 'M6.5 7.5h7m-7 3.5h4' }],
    ],
  },
  'message-circle-plus': {
    shapes: [
      [
        'path',
        {
          d: 'M17 10a7.5 7.5 0 0 1-7.5 7.5A9 9 0 0 1 6 16.75L2 18l1.25-4A7.5 7.5 0 0 1 10 3',
        },
      ],
      ['path', { motion: 'grow', d: 'M15.5 1.5v6M12.5 4.5h6' }],
    ],
  },
  scan: {
    shapes: [
      [
        'path',
        {
          d: 'M2 7V5a3 3 0 0 1 3-3h2m6 0h2a3 3 0 0 1 3 3v2M2 13v2a3 3 0 0 0 3 3h2m6 0h2a3 3 0 0 0 3-3v-2',
        },
      ],
      ['path', { motion: 'scan', d: 'M3 10h14', opacity: '0' }],
    ],
  },
  settings: {
    motion: 'turn',
    shapes: [
      [
        'path',
        {
          d: 'M8.51 3.72L9.05 1.65 10.95 1.65 11.49 3.72A6.45 6.45 0 0 1 13.38 4.51L15.23 3.42 16.58 4.77 15.49 6.62A6.45 6.45 0 0 1 16.28 8.51L18.35 9.05 18.35 10.95 16.28 11.49A6.45 6.45 0 0 1 15.49 13.38L16.58 15.23 15.23 16.58 13.38 15.49A6.45 6.45 0 0 1 11.49 16.28L10.95 18.35 9.05 18.35 8.51 16.28A6.45 6.45 0 0 1 6.62 15.49L4.77 16.58 3.42 15.23 4.51 13.38A6.45 6.45 0 0 1 3.72 11.49L1.65 10.95 1.65 9.05 3.72 8.51A6.45 6.45 0 0 1 4.51 6.62L3.42 4.77 4.77 3.42 6.62 4.51A6.45 6.45 0 0 1 8.51 3.72Z',
        },
      ],
      ['circle', { cx: '10', cy: '10', r: '2.8' }],
    ],
  },
  'eye-off': {
    shapes: [
      [
        'path',
        {
          motion: 'hover-lid',
          d: 'M1.5 10s2.75-6.25 8.5-6.25S18.5 10 18.5 10 15.75 16.25 10 16.25 1.5 10 1.5 10Z',
        },
      ],
      ['circle', { motion: 'hover-iris', cx: '10', cy: '10', r: '2.75' }],
      ['path', { d: 'M2 2l16 16' }],
    ],
  },
  'app-window': {
    shapes: [
      ['rect', { x: '2', y: '3', width: '16', height: '14', rx: '3' }],
      ['path', { d: 'M2 7.75h16' }],
      ['path', { motion: 'indicator', d: 'M5 5.5h.1' }],
      ['path', { motion: 'indicator', d: 'M7.5 5.5h.1' }],
    ],
  },
  'panel-right': {
    shapes: [
      ['rect', { x: '2', y: '3', width: '16', height: '14', rx: '3' }],
      ['path', { motion: 'left', d: 'M12.5 3v14' }],
    ],
  },
  'message-circle-question-mark': {
    shapes: [
      [
        'path',
        {
          d: 'M18 9.6c0 4.5-3.25 7.75-8 7.75q-2.15 0-3.7-.7L2.4 18l1.1-4.1A7.4 7.4 0 0 1 2 9.6C2 5.3 5.3 2 10 2s8 3.3 8 7.6Z',
        },
      ],
      [
        'path',
        {
          motion: 'question',
          pathLength: '1',
          d: 'M7.4 7.3C7.62 6 8.66 5.3 10.1 5.3c1.58 0 2.67.9 2.67 2.27 0 2.16-2.77 2.04-2.77 3.63',
        },
      ],
      [
        'circle',
        {
          motion: 'point',
          cx: '10',
          cy: '14.35',
          r: '1.1',
          fill: 'currentColor',
          stroke: 'none',
        },
      ],
    ],
  },
  square: {
    shapes: [
      [
        'rect',
        {
          motion: 'hover-box',
          x: '2.5',
          y: '2.5',
          width: '15',
          height: '15',
          rx: '3.5',
        },
      ],
    ],
  },
  highlighter: {
    shapes: [
      [
        'path',
        {
          motion: 'write',
          d: 'M11 2 4.5 8.5v3L3 13l4 4 1.5-1.5h3L18 9M6 7l7 7M4.5 14.5 2 17h5',
        },
      ],
    ],
  },
  'undo-2': {
    shapes: [
      ['path', { motion: 'return', d: 'M7 3 2 8l5 5M2 8h10a5 5 0 0 1 5 5v3' }],
    ],
  },
  'redo-2': {
    shapes: [
      ['path', { motion: 'return', d: 'M13 3l5 5-5 5M18 8H8a5 5 0 0 0-5 5v3' }],
    ],
  },
  mic: {
    shapes: [
      [
        'rect',
        {
          motion: 'voice',
          x: '6.75',
          y: '2',
          width: '6.5',
          height: '10',
          rx: '3.25',
        },
      ],
      ['path', { d: 'M3.5 9a6.5 6.5 0 0 0 13 0M10 15.5V18' }],
      [
        'path',
        {
          motion: 'broadcast',
          opacity: '0',
          d: 'M3 3.5q-1 1.5 0 3M17 3.5q1 1.5 0 3',
        },
      ],
    ],
  },
} satisfies Record<string, IconDrawing>;

export type IconName = keyof typeof drawings;
