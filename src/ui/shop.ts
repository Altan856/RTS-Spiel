/** Ausrüstungskammer: ansehen, freischalten, anziehen. Nur Aussehen, kein Vorteil. */
import { grant, medals, moneyStore, owns, unlock, wear, worn } from '../app/wardrobe';
import { SHOP, SHOP_SLOTS, type ShopItem, type ShopSlot } from '../data/shop';
import { byId, setText } from './dom';

export class ShopPage {
  constructor(private readonly changed: () => void) {
    byId('shopList').onclick = (e) => void this.press((e.target as HTMLElement).closest('button'));
  }

  show(): void {
    setText(byId('medals'), String(medals()));
    const store = moneyStore();
    byId('shopList').innerHTML = (Object.keys(SHOP_SLOTS) as ShopSlot[]).map((slot) => {
      const cards = Object.entries(SHOP).filter(([, i]) => i.slot === slot).map(([id, item]) => this.card(id, item, store?.price(id) ?? null)).join('');
      return `<h2>${SHOP_SLOTS[slot]}</h2><div class="wares">${cards}</div>`;
    }).join('');
  }

  private card(id: string, item: ShopItem, money: string | null): string {
    const mine = owns(id);
    const on = worn(item.slot) === id;
    const action = on ? 'Angelegt' : mine ? 'Anlegen' : `${item.price} Orden`;
    const short = !mine && medals() < item.price;
    return `<article class="${on ? 'on' : ''}"><i class="${id}" style="--a:${item.look[0]};--b:${item.look[1]}"></i><b>${item.name}</b><p>${item.text}</p>` +
      `<button data-id="${id}"${on ? ' disabled' : ''} class="${short ? 'short' : ''}">${action}</button>${!mine && money ? `<button data-buy="${id}">${money}</button>` : ''}</article>`;
  }

  private async press(b: HTMLButtonElement | null): Promise<void> {
    if (!b) return;
    const { id, buy } = b.dataset;
    if (buy) {
      if (await moneyStore()?.buy(buy)) grant(buy);
    } else if (id && owns(id)) wear(id);
    else if (id && !unlock(id)) {
      setText(byId('shopNote'), `Dafür fehlen dir noch ${SHOP[id]!.price - medals()} Orden. Es gibt sie für jede beendete Partie.`);
      return;
    }
    setText(byId('shopNote'), '');
    this.show();
    this.changed();
  }
}
