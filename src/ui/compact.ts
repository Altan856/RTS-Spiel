/** Handy, hochkant oder quer: Die Bauknöpfe sitzen dann unten in der Leiste statt im Spielfeld. Gleiche Grenzen wie in `style.css`. */
const small = typeof matchMedia === 'undefined' ? null : matchMedia('(max-width: 899px), (max-height: 500px)');
export const isCompact = (): boolean => small?.matches ?? false;
