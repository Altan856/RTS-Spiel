/** Mauszeiger passend zur Aktion, als kleine Vektorbilder im Code. */
export type CursorKind =
  | 'normal' | 'select' | 'move' | 'attack' | 'attackMove' | 'no' | 'build' | 'harvest' | 'rally' | 'power' | 'box' | 'enter' | 'guard'
  | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

const [LINE, GOOD, BAD, GOLD] = ['#e9fbff', '#6dff9e', '#ff5a45', '#ffb347'];

/** Zeichnung mit dunklem Rand, damit sie auf Sand und Fels lesbar bleibt. */
function draw(shapes: string, hot: [number, number], fallback: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<g stroke="#04141a" stroke-width="5" opacity=".75">${shapes.replace(/stroke="#[0-9a-f]+"/g, '').replace(/fill="#[0-9a-f]+"/g, 'fill="#04141a"')}</g>` +
    `<g stroke-width="2">${shapes}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hot[0]} ${hot[1]}, ${fallback}`;
}

const arrow = (color: string): string => `<path d="M5 4l5 21 4.5-8 9-2z" fill="#0b2a33" stroke="${color}"/><path d="M14.5 17l6 7" stroke="${color}"/>`;
const brackets = (color: string): string => `<path d="M10 5H5v5M22 5h5v5M10 27H5v-5M22 27h5v-5" stroke="${color}"/>`;

/** Pfeil zum Verschieben der Karte, gedreht in Schritten von 45 Grad. */
const edge = (turn: number): string =>
  draw(`<g transform="rotate(${turn} 16 16)"><path d="M16 5l8 9H8z" fill="${GOLD}" stroke="${GOLD}"/><path d="M9 21l7-7 7 7" stroke="${GOLD}"/></g>`, [16, 16], 'move');

const CURSORS: Record<CursorKind, string> = {
  normal: draw(arrow(LINE), [5, 4], 'default'),
  select: draw(`${brackets(GOOD)}<circle cx="16" cy="16" r="2" fill="${GOOD}" stroke="${GOOD}"/>`, [16, 16], 'pointer'),
  move: draw(`<path d="M8 8l8 6 8-6M8 14l8 6 8-6M8 20l8 6 8-6" stroke="${GOOD}"/>`, [16, 16], 'pointer'),
  attack: draw(`<circle cx="16" cy="16" r="8.5" stroke="${BAD}"/><path d="M16 3v8M16 21v8M3 16h8M21 16h8" stroke="${BAD}"/><circle cx="16" cy="16" r="1.5" fill="${BAD}" stroke="${BAD}"/>`, [16, 16], 'crosshair'),
  attackMove: draw(`<circle cx="16" cy="16" r="6" stroke="${BAD}"/><path d="M16 4v6M16 22v6M4 16h6M22 16h6" stroke="${BAD}"/><path d="M22 22l6 6M28 23v5h-5" stroke="${GOLD}"/>`, [16, 16], 'crosshair'),
  no: draw(`<circle cx="16" cy="16" r="10" stroke="${BAD}"/><path d="M9 9l14 14" stroke="${BAD}"/>`, [16, 16], 'not-allowed'),
  build: draw(`<path d="M6 26l11-11M14 9l4-4 9 9-4 4z" stroke="${GOLD}"/><path d="M14 9l9 9" stroke="${GOLD}"/>`, [6, 26], 'copy'),
  harvest: draw(`<path d="M16 4l8 7-3 13-5 4-5-4L8 11z" stroke="${GOLD}"/><path d="M16 4v24M8 11h16" stroke="${GOLD}"/>`, [16, 16], 'grab'),
  rally: draw(`<path d="M9 28V5" stroke="${LINE}"/><path d="M9 6h15l-4 5 4 5H9z" fill="${GOLD}" stroke="${GOLD}"/>`, [9, 28], 'cell'),
  enter: draw(`<path d="M14 5h12v22H14" stroke="${GOOD}"/><path d="M3 16h14M12 10l6 6-6 6" stroke="${GOOD}"/>`, [16, 16], 'pointer'),
  guard: draw(`<path d="M16 3l10 4v8c0 7-5 11-10 14C11 26 6 22 6 15V7z" stroke="${GOOD}"/><path d="M11 15l4 4 7-8" stroke="${GOOD}"/>`, [16, 16], 'crosshair'),
  power: draw(`<circle cx="16" cy="16" r="11" stroke="${GOLD}"/><path d="M16 9l6 11H10z" stroke="${BAD}"/><path d="M16 1v5M16 26v5M1 16h5M26 16h5" stroke="${GOLD}"/>`, [16, 16], 'crosshair'),
  box: draw(`${brackets(LINE)}<path d="M16 12v8M12 16h8" stroke="${LINE}"/>`, [16, 16], 'crosshair'),
  n: edge(0), ne: edge(45), e: edge(90), se: edge(135), s: edge(180), sw: edge(225), w: edge(270), nw: edge(315),
};

/** Zeiger für das Verschieben am Bildrand. */
export function edgeCursor(x: number, y: number): CursorKind | null {
  if (!x && !y) return null;
  return `${y < 0 ? 'n' : y > 0 ? 's' : ''}${x < 0 ? 'w' : x > 0 ? 'e' : ''}` as CursorKind;
}

let current = '';
export function setCursor(kind: CursorKind): void {
  if (kind === current) return;
  current = kind;
  document.documentElement.style.setProperty('--zeiger', CURSORS[kind]);
}
/** Für Knöpfe und Menüs. */
export function initCursors(): void {
  document.documentElement.style.setProperty('--zeiger-knopf', CURSORS.normal);
  setCursor('normal');
}
