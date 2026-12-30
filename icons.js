const shapes = {
  search:'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
  filter:'M3 6h6m4 0h8M3 17h12m4 0h2M13 6a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0M19 17a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0',
  check:'M4 12l5 5L20 6',
  star:'m12 3 3 6 6.5 1-4.7 4.6 1.1 6.4L12 18l-5.9 3 1.1-6.4L2.5 10 9 9Z',
  copy:'M8 8h12v13H8zM4 16H3V3h12v1',
  download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',
  note:'M3.5 7.5h17v13h-17zM7 3v7m10-7v7M4 12h16',
  refresh:'M21 4v6h-6M3 20v-6h6M20.5 10A8.5 8.5 0 0 0 5 7M3.5 14A8.5 8.5 0 0 0 19 17',
  play:'M7 4l13 8-13 8z',stop:'M6 6h12v12H6z',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5',
  book:'M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14',
  rss:'M4 5a15 15 0 0 1 15 15M4 11a9 9 0 0 1 9 9M7 19a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  plus:'M12 4v16M4 12h16',
  left: 'm15 5-7 7 7 7', right: 'm9 6 6 6-6 6', down: 'm6 9 6 6 6-6',
  up: 'M12 20V4m-7 7 7-7 7 7',
  close: 'm6 6 12 12M6 18 18 6',
  share: 'M8 11 16 6M8 13l8 5M8 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M21 5a2.8 2.8 0 1 1-5.6 0A2.8 2.8 0 1 1 21 5M21 19a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 1 1 5.6 0',
  external: 'M7 17 17 7M7 7h10v10',
  flash: 'M13 2 4.5 14H11l-1 8 9.5-12H13z',
  list: 'M9 6h12M9 12h12M9 18h12M5 6a1.3 1.3 0 1 1-2.6 0A1.3 1.3 0 0 1 5 6M5 12a1.3 1.3 0 1 1-2.6 0A1.3 1.3 0 0 1 5 12M5 18a1.3 1.3 0 1 1-2.6 0A1.3 1.3 0 0 1 5 18',
  fire: 'M8 2c0 6-4 7-4 12a7.6 7.6 0 0 0 15.2 0c0-3.2-1.6-5.6-4.3-8.2a5 5 0 0 1-2 4C12 6 11 4.6 8 2Z',
  daily: 'M7 3h10q2 0 2 2v14q0 2-2 2H7q-2 0-2-2V5q0-2 2-2ZM8.5 7.5h7M8.5 12h7M8.5 16h4',
  topics: 'M4 3.5h6v7H3.5v-7ZM14 3.5h6.5v7H14zM3.5 14H10v6.5H3.5ZM14 14h6.5v6.5H14z',
  bookmark: 'M6 3.5h12v17L12 17l-6 3.5z',
  ranking: 'M2 20h20M5 20V10M11 20V4M18 20v-6',
  reset: 'M4.5 8A8.2 8.2 0 1 1 3.8 12M3 3v5h5M12 7v5l3 2',
  gift: 'M3.5 11h17v9h-17zM3 7h18v4H3zM12 7v13M12 7C12-1 2 3 7 7M12 7c0-8 10-4 5 0',
  prompt: 'M9 4H5v16h4M15 4h4v16h-4M12 8v8',
  plug: 'M9 3v5m6-5v5M7 8h10v4a5 5 0 0 1-10 0zM12 17v4',
  heart: 'M12 20C-4 10 8 1 12 7c5-6 16 3 0 13Z',
  spark: 'm11 3 1.6 5.4L18 10l-5.4 1.6L11 17l-1.6-5.4L4 10l5.4-1.6ZM18 15v6m-3-3h6',
  message: 'M4 5h16v11H9l-5 4Z',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 20a7 6 0 0 1 14 0',
  github: 'M9 21v-3c0-1 .2-1.8 1-2.3-4-.4-6-2-6-6q0-2 1.5-3.6L5.2 3Q7 3 9 4a12 12 0 0 1 6 0q2-1 3.8-1l-.3 3.1Q20 7.7 20 10c0 3.6-2 5.2-6 5.7.8.5 1 1.3 1 2.3v3M9 19c-4 1-3-3-6-3'
};

export function icon(name, size = 17) {
  const stroke = size === 25 ? 2.1 : 1.7;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="${stroke}" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${shapes[name]}"/></svg>`;
}
