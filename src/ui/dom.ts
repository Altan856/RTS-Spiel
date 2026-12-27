/** Element mit fester Kennung aus index.html. */
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Element #${id} fehlt`);
  return e as T;
}

/** Setzt Text nur bei Änderung, damit der Browser nicht unnötig neu zeichnet. */
export function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

/** Markiert in einer Knopfreihe die gewählten Knöpfe. */
export function press(rowId: string, active: (b: HTMLElement) => boolean): void {
  for (const b of byId(rowId).querySelectorAll('button')) b.setAttribute('aria-pressed', String(active(b)));
}
