/** Uniformen der Soldaten je Land: Tarnmuster, Weste, Kopfbedeckung und der Rock des Commanders. */
import type { Camo } from './surface.ts';

export interface Uniform {
  camo: Camo;
  /** Weste und Taschen: `H` wie die Uniform, sonst eine Farbe. */
  vest: string;
  mask: string;
  skin: string;
  scarf?: string;
  /** Schutzbrille auf dem Helm oder vor den Augen. */
  goggles?: 'helm' | 'augen';
  /** Der Schütze trägt Barett statt Helm. */
  beret?: string;
  ghillie: [string, string, string];
  chief: {
    hat: 'schirm' | 'barett';
    color: string;
    band?: string;
    /** `feld`: Kampfanzug mit Weste, `rock`: Ausgehuniform, `jacke`: kurzer Mantel mit Pelz, `mantel`: langer offener Mantel. */
    coat: 'feld' | 'rock' | 'jacke' | 'mantel';
    cloth?: string;
    shades?: true;
  };
}

const GREEN: Uniform['ghillie'] = ['#6d7245', '#4d5531', '#858254'];
const SAND: Uniform['ghillie'] = ['#a8916a', '#806a48', '#c0aa80'];

export const UNIFORMS: Record<string, Uniform> = {
  usa: {
    camo: { pattern: 'wald', colors: ['#a3946c', '#666c48', '#735c3f', '#bfb088'] }, vest: '#93815c', mask: '#7a6c4c', skin: '#b98a68', ghillie: SAND,
    chief: { hat: 'schirm', color: '#2b3040', band: '#c8a24a', coat: 'rock', cloth: '#343a4a' },
  },
  china: {
    camo: { pattern: 'pixel', colors: ['#5f6d50', '#374535', '#86805f', '#4c5a45'] }, vest: 'H', mask: '#39443a', skin: '#c19a75', ghillie: ['#66704a', '#465235', '#7d7f58'],
    chief: { hat: 'schirm', color: '#33402f', band: '#a82c24', coat: 'rock', cloth: '#3f4c38' },
  },
  russland: {
    camo: { pattern: 'pixel', colors: ['#5f6539', '#373d22', '#7d7844', '#4b5230'] }, vest: 'H', mask: '#3c4229', skin: '#bd9070', ghillie: GREEN,
    chief: { hat: 'schirm', color: '#4a5236', band: '#a82c24', coat: 'jacke', cloth: '#4a5238' },
  },
  europa: {
    camo: { pattern: 'fleck', colors: ['#6f7044', '#30362a', '#80573a', '#918857'] }, vest: 'H', mask: '#4a4d36', skin: '#bd9070', ghillie: ['#737349', '#525233', '#8b8359'],
    chief: { hat: 'barett', color: '#2b4a86', coat: 'feld' },
  },
  arabien: {
    camo: { pattern: 'wald', colors: ['#b3966c', '#8a6b47', '#cbb188', '#a08158'] }, vest: '#a88a60', mask: '#c9b795', skin: '#a57a55', scarf: '#c2b190', goggles: 'helm', ghillie: ['#c2a67c', '#9c8058', '#d6bf98'],
    chief: { hat: 'barett', color: '#a32433', coat: 'feld' },
  },
  indien: {
    camo: { pattern: 'welle', colors: ['#647048', '#36442f', '#946f49', '#b89c70'] }, vest: '#66663f', mask: '#59603f', skin: '#95694a', scarf: '#626a48', ghillie: ['#8a7a52', '#665a3a', '#a29166'],
    chief: { hat: 'barett', color: '#74223a', coat: 'feld' },
  },
  pakistan: {
    camo: { pattern: 'fleck', colors: ['#93835a', '#5e5a38', '#75603a', '#af9f74'] }, vest: '#716845', mask: '#77704c', skin: '#a67a55', scarf: '#80784f', ghillie: ['#82804f', '#5f6039', '#9b9565'],
    chief: { hat: 'barett', color: '#1f6446', coat: 'feld' },
  },
  japan: {
    camo: { pattern: 'punkt', colors: ['#727a48', '#3b452b', '#80593a', '#99955f'] }, vest: 'H', mask: '#565d3a', skin: '#c49c78', ghillie: GREEN,
    chief: { hat: 'schirm', color: '#3b4632', band: '#c8a24a', coat: 'feld' },
  },
  afrika: {
    camo: { pattern: 'wald', colors: ['#807245', '#444c2a', '#664c2d', '#a28d59'] }, vest: '#62603c', mask: '#5b6038', skin: '#5a3c28', scarf: '#6a7042', ghillie: ['#7f7f4a', '#5c6036', '#99935c'],
    chief: { hat: 'barett', color: '#1f7a45', coat: 'feld' },
  },
  suedamerika: {
    camo: { pattern: 'fleck', colors: ['#4d7040', '#29422a', '#6e5f39', '#82905a'] }, vest: '#46543a', mask: '#3f5532', skin: '#a87b58', scarf: '#5f7040', ghillie: ['#66753f', '#48552d', '#828a52'],
    chief: { hat: 'barett', color: '#24342e', coat: 'feld' },
  },
  '': {
    camo: { pattern: 'glatt', colors: ['#5a5c62', '#484a50', '#686a70', '#515358'] }, vest: '#414348', mask: '#303237', skin: '#b98a68', goggles: 'augen', ghillie: ['#5c5c5e', '#454547', '#6d6c6b'],
    chief: { hat: 'barett', color: '#38393e', coat: 'mantel', cloth: '#494a50', shades: true },
  },
  grf: {
    camo: { pattern: 'glatt', colors: ['#756c60', '#574e43', '#857b6d', '#665c50'] }, vest: '#5f5040', mask: '#4a4744', skin: '#a87f5f', scarf: '#6d6a66', goggles: 'helm', ghillie: ['#7f766a', '#5e564b', '#979084'],
    chief: { hat: 'barett', color: '#6f7277', coat: 'mantel', cloth: '#5f564b' },
  },
  tuerkei: {
    camo: { pattern: 'pixel', colors: ['#7e7750', '#4c5034', '#675338', '#9b9064'] }, vest: '#5b5b3d', mask: '#4f5138', skin: '#b58863', beret: '#84213a', ghillie: ['#7d7b52', '#5b5d3a', '#959069'],
    chief: { hat: 'barett', color: '#84213a', coat: 'feld' },
  },
};

const plain = (a: string, b: string, c: string, d: string): Uniform => ({ ...UNIFORMS['']!, camo: { pattern: 'glatt', colors: [a, b, c, d] }, vest: a, goggles: undefined });
/** Leute ohne Waffe: Arbeiter in Blau, Piloten im Fliegeranzug, Häftlinge in Orange. */
export const CIVILIAN = { arbeiter: plain('#4a5a72', '#3c4a5f', '#566881', '#435269'), pilot: plain('#6b7355', '#596148', '#79815f', '#626a4e'), decksmann: plain('#e0b322', '#caa01c', '#ecc23a', '#d5a920'), fahrer: plain('#3f443d', '#33382f', '#4a4f46', '#3a3f37'), haeftling: plain('#e2741c', '#c96112', '#ee862c', '#d56a16') };
