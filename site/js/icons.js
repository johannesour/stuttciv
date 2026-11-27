// Inline-SVG-Icons (eigene, einfache Formen)
const s = (body, vb = "0 0 20 20") => `<svg viewBox="${vb}" aria-hidden="true">${body}</svg>`;
export const ICONS = {
  pop: s('<circle cx="7" cy="6" r="3" fill="currentColor"/><circle cx="14" cy="7" r="2.4" fill="currentColor" opacity=".7"/><path d="M1.5 17c.5-4 2.8-6 5.5-6s5 2 5.5 6z" fill="currentColor"/><path d="M12.5 11.5c3 0 5.4 1.6 6 5.5h-5" fill="currentColor" opacity=".7"/>'),
  food: s('<path d="M10 18V7" stroke="currentColor" stroke-width="1.6"/><g fill="currentColor"><ellipse cx="7.5" cy="9" rx="1.8" ry="3" transform="rotate(-30 7.5 9)"/><ellipse cx="12.5" cy="9" rx="1.8" ry="3" transform="rotate(30 12.5 9)"/><ellipse cx="7.5" cy="13" rx="1.8" ry="3" transform="rotate(-30 7.5 13)"/><ellipse cx="12.5" cy="13" rx="1.8" ry="3" transform="rotate(30 12.5 13)"/><ellipse cx="10" cy="4.5" rx="1.6" ry="2.8"/></g>'),
  prod: s('<g fill="currentColor"><path d="M10 2.5l1.6 2.6 3-.6.4 3 2.7 1.4-1.4 2.7 1.4 2.7-2.7 1.4-.4 3-3-.6L10 17.5l-1.6-2.6-3 .6-.4-3-2.7-1.4L3.7 8.5 2.3 5.8 5 4.4l.4-3 3 .6z"/></g><circle cx="10" cy="10" r="3" fill="#101416"/>'),
  gold: s('<g fill="currentColor"><ellipse cx="10" cy="15" rx="7" ry="2.5"/><rect x="3" y="11" width="14" height="4"/><ellipse cx="10" cy="11" rx="7" ry="2.5" fill="#fff3b0"/><ellipse cx="10" cy="7" rx="7" ry="2.5"/><rect x="3" y="4" width="14" height="3"/><ellipse cx="10" cy="4" rx="7" ry="2.5" fill="#fff3b0"/></g>'),
  sci: s('<path d="M7.5 2.5h5M8.5 2.5v5L3.5 16a1.5 1.5 0 0 0 1.3 2h10.4a1.5 1.5 0 0 0 1.3-2l-5-8.5v-5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 13h9l1.6 3.3a.8.8 0 0 1-.7 1.2H4.6a.8.8 0 0 1-.7-1.2z" fill="currentColor"/>'),
  cul: s('<path d="M10 2l2.3 4.8 5.2.7-3.8 3.6.9 5.2L10 13.8l-4.6 2.5.9-5.2L2.5 7.5l5.2-.7z" fill="currentColor"/>'),
  jobs: s('<rect x="2.5" y="6" width="15" height="10.5" rx="1.5" fill="currentColor"/><path d="M7 6V4.5A1.5 1.5 0 0 1 8.5 3h3A1.5 1.5 0 0 1 13 4.5V6" fill="none" stroke="currentColor" stroke-width="1.6"/>'),
  car: s('<path d="M3 12l1.6-4.5A2 2 0 0 1 6.5 6h7a2 2 0 0 1 1.9 1.5L17 12v3.5h-2V14H5v1.5H3z" fill="currentColor"/><circle cx="6" cy="12" r="1.2" fill="#101416"/><circle cx="14" cy="12" r="1.2" fill="#101416"/>'),
  share: s('<circle cx="15" cy="4.5" r="2.5" fill="currentColor"/><circle cx="5" cy="10" r="2.5" fill="currentColor"/><circle cx="15" cy="15.5" r="2.5" fill="currentColor"/><path d="M7 9l6-3.5M7 11l6 3.5" stroke="currentColor" stroke-width="1.6"/>'),
  help: s('<circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 7.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.7" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="14.6" r="1" fill="currentColor"/>'),
  book: s('<path d="M2.5 4c2.5-1 5-1 7.5.5v12c-2.5-1.5-5-1.5-7.5-.5zM17.5 4c-2.5-1-5-1-7.5.5v12c2.5-1.5 5-1.5 7.5-.5z" fill="currentColor"/>'),
  hall: s('<path d="M10 2l8 4H2z" fill="currentColor"/><path d="M4 8v7M8 8v7M12 8v7M16 8v7" stroke="currentColor" stroke-width="1.8"/><rect x="2" y="15.5" width="16" height="2.5" fill="currentColor"/>'),
  gem: s('<path d="M5 3h10l3 5-8 10L2 8z" fill="currentColor"/><path d="M2 8h16M7 3l3 15 3-15" stroke="#101416" stroke-width=".8" fill="none"/>'),
  map: s('<path d="M2 4.5l5-2 6 2 5-2v13l-5 2-6-2-5 2z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7 2.5v13M13 4.5v13" stroke="currentColor" stroke-width="1.6"/>'),
  mountain: s('<path d="M1.5 17l6-11 3.5 6 2-3 5.5 8z" fill="currentColor"/><path d="M7.5 6l1.8 3.3-1.8-.8-1.6 1z" fill="#fff" opacity=".7"/>'),
  route: s('<circle cx="4.5" cy="15.5" r="2.3" fill="currentColor"/><circle cx="15.5" cy="4.5" r="2.3" fill="currentColor"/><path d="M5.5 13.5C8 6 12 14 14.5 6.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2 2"/>'),
  star: s('<path d="M10 2l2.3 4.8 5.2.7-3.8 3.6.9 5.2L10 13.8l-4.6 2.5.9-5.2L2.5 7.5l5.2-.7z" fill="currentColor"/>'),
  layers: s('<path d="M10 2l8 4-8 4-8-4z" fill="currentColor"/><path d="M2 10l8 4 8-4M2 14l8 4 8-4" fill="none" stroke="currentColor" stroke-width="1.6"/>'),
  shield: s('<path d="M10 2l7 3v5c0 4-3 7-7 8-4-1-7-4-7-8V5z" fill="currentColor"/>'),
  train: s('<rect x="4.5" y="2.5" width="11" height="12" rx="3" fill="currentColor"/><rect x="6.5" y="5" width="7" height="4" rx="1" fill="#101416"/><path d="M6 18l2-3.5M14 18l-2-3.5" stroke="currentColor" stroke-width="1.6"/>'),
};
export const icon = (k) => ICONS[k] ?? "";
