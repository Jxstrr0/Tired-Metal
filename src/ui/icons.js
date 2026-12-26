// The game's own little line drawings. Each is one path on a 24 by 24 grid, drawn with a 1.7 pen.
//   icon('wing')      the drawing, 22 px across      icon('go', 18)      a smaller one
// They take the colour of the words around them. The words say the same thing, so screen readers skip them.
export const PATHS = {
  // the parts of a plane
  seats:
    'M2 13c0-2.600 2-4 5-4h9c3 0 5 2 6 4-1 2-3 3-6 3H7c-3 0-5-.8-5-3zM8 12h.01M11 12h.01M14 12h.01M17.500 9.400l1 2.600h3',
  span: 'M12 5v14M12 9 2 13v2l10-2M12 9l10 4v2l-10-2M9 19h6',
  hp: 'M9.800 12a2.200 2.200 0 1 0 4.400 0a2.200 2.200 0 1 0-4.400 0M12 9.800C10.500 7 10.600 4 12 2c1.400 2 1.500 5 0 7.800M13.900 13.100c3.200.100 5.700 1.700 6.800 3.900-2.400.200-5.100-1.100-6.800-3.900M10.100 13.100c-1.700 2.800-4.400 4.100-6.800 3.900 1.100-2.200 3.600-3.800 6.800-3.900',
  fuel: 'M12 3c3.500 4.300 6 7.300 6 11a6 6 0 0 1-12 0c0-3.700 2.500-6.700 6-11zM9 14.500a3 3 0 0 0 3 3',
  frame:
    'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M6 12a6 6 0 1 0 12 0a6 6 0 1 0-12 0M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100',
  fat: 'M4 13a8 8 0 1 0 16 0a8 8 0 1 0-16 0M9 13a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 2v8',
  // running the airline
  plane:
    'M12 2.500c1 0 1.600 1.200 1.600 3V9L22 14v2l-8.400-2.500V18l2.400 2v1.500L12 20.500 8 21.500V20l2.400-2v-4.500L2 16v-2l8.400-5V5.500c0-1.800.6-3 1.600-3z',
  money:
    'M4 7c0-1.700 3.600-3 8-3s8 1.300 8 3-3.600 3-8 3-8-1.300-8-3zM4 7v5c0 1.700 3.600 3 8 3s8-1.300 8-3V7M4 12v5c0 1.700 3.600 3 8 3s8-1.300 8-3v-5',
  design: 'M12 4.500 5 20M12 4.500 19 20M10.200 4.500a1.800 1.800 0 1 0 3.600 0a1.800 1.800 0 1 0-3.600 0M6 15c3.500 2.300 8.500 2.300 12 0',
  bag: 'M5.200 8.500h13.600L20 20.500H4zM8.500 11.500V7a3.500 3.500 0 0 1 7 0v4.500',
  place: 'M12 21.500c4.500-5.200 6.500-8.600 6.500-12a6.500 6.500 0 0 0-13 0c0 3.400 2 6.800 6.500 12zM9.700 9.500a2.300 2.300 0 1 0 4.600 0a2.300 2.300 0 1 0-4.600 0',
  paper: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7',
  crack: 'M12 2l-2 5 3 3-3.500 4.500 3 2L10 22',
  // the page
  menu: 'M4 7h16M4 12h16M4 17h16',
  go: 'M9 5l7 7-7 7',
  fast: 'M4 6l7 6-7 6zM13 6l7 6-7 6z',
  flag: 'M6 21V4M6 5c4-2.500 7 2 12 0v8c-5 2-8-2.500-12 0',
  sound: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11',
  quiet: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5',
};

export const icon = (name, size = 22) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
