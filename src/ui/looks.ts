/** Aussehen der Oberfläche wählen und merken. Die Auswahl steht in den Optionen und beim General, beide zeigen dasselbe. */
import { loadText, saveText } from '../app/storage';
import { DEFAULT_LOOK, LOOK_TYPES, LOOKS, type LookType } from '../data/looks';
import { byId } from './dom';

const KEY = 'rts-oberflaeche';

function show(look: LookType): void {
  byId('app').dataset.look = look;
  for (const b of document.querySelectorAll<HTMLElement>('.looks button')) b.setAttribute('aria-pressed', String(b.dataset.v === look));
  for (const p of document.querySelectorAll('.looksText')) p.textContent = LOOKS[look].text;
}

export function mountLooks(): void {
  for (const box of document.querySelectorAll<HTMLElement>('.looks')) {
    box.innerHTML = LOOK_TYPES.map((t) => `<button data-v="${t}"><i></i>${LOOKS[t].name}</button>`).join('');
    box.onclick = (e) => {
      const look = (e.target as HTMLElement).closest('button')?.dataset.v as LookType | undefined;
      if (!look) return;
      saveText(KEY, look);
      show(look);
    };
  }
  const saved = loadText(KEY);
  show(saved !== null && saved in LOOKS ? (saved as LookType) : DEFAULT_LOOK);
}
