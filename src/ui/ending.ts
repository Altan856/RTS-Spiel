/** Schlussszene: Kinobalken, Flagge und großer Schriftzug, während die Kamera das Ende der Schlacht zeigt. Ein Tipp überspringt sie. */
import { COUNTRIES, type CountryType } from '../data/countries';
import { byId } from './dom';
import { mountFlags } from './waveFlags';

export function showEnding(won: boolean, country: CountryType, line: string, skip: () => void): void {
  const box = byId('ending');
  box.className = won ? 'won' : 'lost';
  box.innerHTML = `<i></i><div><canvas data-flag="${country}" data-still></canvas><h2>${won ? 'Sieg' : 'Niederlage'}</h2><p>${COUNTRIES[country].name}${line ? `: ${line}` : ''}</p></div><i></i>`;
  box.hidden = false;
  box.onclick = skip;
  mountFlags(box);
}

/** Schnitt zur Parade: kurzes Schwarz, danach ein schmales Banner oben, damit man die Kolonne ganz sieht. */
export function showParade(country: CountryType): void {
  const box = byId('ending');
  box.className = 'parade';
  box.innerHTML = `<header><canvas data-flag="${country}" data-still></canvas><div><h2>Wir haben gewonnen!</h2><p>Siegesparade: ${COUNTRIES[country].name}</p></div></header><b></b>`;
  mountFlags(box);
}

export function hideEnding(): void {
  const box = byId('ending');
  box.hidden = true;
  box.textContent = '';
}
