/**
 * Erzeugt die kleinen Bilder der Generals-Einheiten für die Länderauswahl. Nach neuen Modellen ausführen:
 * Entwicklungsserver starten, dann `node tools/previews.cjs http://localhost:5173/`.
 */
const { mkdirSync } = require('node:fs');
const { chromium } = require('playwright');
const sharp = require('sharp');

const LOOKS = ['usa', 'china'];
const UNITS = ['koloss', 'adler', 'hagel'];

(async () => {
  const out = `${__dirname}/../src/assets/vorschau/`;
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const look of LOOKS) {
    const page = await browser.newPage();
    await page.goto(process.argv[2]);
    await page.waitForSelector('#menu:not(.loading)', { timeout: 60_000 });
    const images = await page.evaluate(async ([country, units]) => {
      const { game } = window;
      const choice = { difficulty: 0, country, general: 'panzer', foeCountry: country, foe: 'panzer', colors: ['blau', 'rot'], money: 5000, speed: 1 };
      game.start(choice);
      while (game.session.mode !== 'play') await new Promise((r) => setTimeout(r, 200));
      return units.map((u) => game.pictures.of(country, u));
    }, [look, UNITS]);
    for (const [i, unit] of UNITS.entries()) {
      await sharp(Buffer.from(images[i].split(',')[1], 'base64')).webp({ quality: 82 }).toFile(`${out}${look}-${unit}.webp`);
    }
    await page.close();
  }
  await browser.close();
})();
