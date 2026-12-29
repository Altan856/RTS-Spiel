/**
 * Erzeugt die kleinen Bilder der Generals-Einheiten, Hauptquartiere und Spezialeinheiten für die Länderauswahl. Nach neuen Modellen ausführen:
 * Entwicklungsserver starten, dann `node tools/previews.cjs http://localhost:5173/`.
 */
const { mkdirSync } = require('node:fs');
const { chromium } = require('playwright');
const sharp = require('sharp');

/** Als zweites Argument `karten` oder ein einzelnes Land, sonst alles. */
const ALL = ['usa', 'china', 'grf', 'tuerkei', 'russland', 'europa', 'arabien', 'indien', 'pakistan', 'japan', 'afrika', 'suedamerika'];
const LOOKS = ALL.filter((l) => !ALL.includes(process.argv[3]) || l === process.argv[3]);
const UNITS = ['koloss', 'adler', 'hagel', 'hq', 'spezial'];

(async () => {
  const out = `${__dirname}/../src/assets/vorschau/`;
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // Kartenbilder für die Gefechtsauswahl
  const maps = await browser.newPage();
  await maps.goto(process.argv[2]);
  const pictures = await maps.evaluate(async () => {
    const { MAP_TYPES } = await import('/src/data/map.ts');
    const { useMap } = await import('/src/map/terrain.ts');
    const { paintGround } = await import('/src/ui/minimap.ts');
    return MAP_TYPES.map((m) => {
      useMap(m);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 324;
      paintGround(canvas.getContext('2d'));
      return [m, canvas.toDataURL('image/png')];
    });
  });
  // Ein lange laufender Entwicklungsserver kann Module doppelt laden, dann malt er immer dieselbe Karte
  if (new Set(pictures.map(([, url]) => url)).size !== pictures.length) throw new Error('Kartenbilder sind gleich: Entwicklungsserver neu starten');
  for (const [m, url] of pictures) await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ quality: 80 }).toFile(`${out}karte-${m}.webp`);
  await maps.close();
  if (process.argv[3] === 'karten') {
    await browser.close();
    return;
  }
  for (const look of LOOKS) {
    const page = await browser.newPage();
    await page.goto(process.argv[2]);
    await page.waitForSelector('#menu:not(.loading)', { timeout: 60_000 });
    const images = await page.evaluate(async ([country, units]) => {
      const { game } = window;
      const choice = { mode: 'duell', slots: [], start: 0, victory: 'vernichten', happenings: false, daytime: 'tag', difficulty: 0, country, general: 'panzer', foeCountry: country, foe: 'panzer', colors: ['blau', 'rot'], money: 5000, speed: 1, map: 'rotfels' };
      game.start(choice);
      while (game.session.mode !== 'play') await new Promise((r) => setTimeout(r, 200));
      const { COUNTRIES } = await import('/src/data/countries.ts');
      return units.map((u) => game.pictures.of(country, u === 'spezial' ? COUNTRIES[country].special : u));
    }, [look, UNITS]);
    for (const [i, unit] of UNITS.entries()) {
      await sharp(Buffer.from(images[i].split(',')[1], 'base64')).webp({ quality: 82 }).toFile(`${out}${look}-${unit}.webp`);
    }
    await page.close();
  }
  await browser.close();
})();
