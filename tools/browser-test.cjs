/**
 * Spielt den fertigen Bau in einem Headless-Browser an und macht Bildschirmfotos.
 * Vorher `npm run build`. Aufruf: node tools/browser-test.cjs <Ordner für Bilder> [Szenario ...]
 * Szenarien: laptop, gefecht, leistungstest, animation, handy, quer. Ohne Angabe laufen alle gleichzeitig.
 */
const { spawn } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const [out = 'screenshots', ...wanted] = process.argv.slice(2);
const PORT = 4300 + (process.pid % 500);
const URL = `http://localhost:${PORT}/`;
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

const expect = (ok, text) => {
  if (!ok) throw new Error(`Erwartung verfehlt: ${text}`);
};
const ready = (page) => page.waitForSelector('#menu:not(.loading)');
/** Wie ein Mensch durchs Menü: Einzelspieler, Gefecht. Danach ist der Startknopf zu sehen. */
const openSkirmish = async (page, press = 'click') => {
  await page[press]('.page:not([hidden]) [data-go="solo"]');
  await page[press]('.page:not([hidden]) [data-go="skirmish"]');
};
/** Startet das Gefecht und wartet, bis die Modelle der Länder geladen sind. */
const startMatch = async (page, press = 'click') => {
  // Fester Zufall beim Start, sonst wechseln Startplatz und Siegziel von Lauf zu Lauf
  await page.evaluate(() => {
    window.real = [Date.now, Math.random];
    Date.now = () => 1;
    Math.random = () => 0.1;
  });
  await page[press]('#go');
  await page.waitForFunction(() => window.game.session.mode === 'play', null, { timeout: 120_000 });
  await page.evaluate(() => ([Date.now, Math.random] = window.real));
};
const shot = (page, name) => page.screenshot({ path: path.join(out, `${name}.png`) });
/** Bildschirmposition des ersten passenden Objekts, relativ zur Seite. */
const locate = (page, type, team = 0) =>
  page.evaluate(([t, m]) => {
    const { session, view } = window.game;
    const e = [...session.world.units, ...session.world.buildings].find((q) => q.type === t && q.team === m);
    if (!e) return null;
    const [x, y] = view.stage.toScreen(e.x, e.y + 0.9, e.z);
    const r = document.getElementById('gl').getBoundingClientRect();
    return [r.left + x, r.top + y];
  }, [type, team]);
const state = (page) =>
  page.evaluate(() => {
    const { session } = window.game;
    const w = session.world;
    return {
      mode: session.mode, paused: session.paused, time: w.time, money: w.money[0], selected: session.selection.size,
      orders: session.selectedUnits().map((u) => u.order), buildings: w.buildings.filter((b) => b.team === 0).map((b) => b.type),
      units: w.units.length,
    };
  });

/** Hier geht es um die Bedienung. Ohne Grafikkarte dauert jede höhere Stufe unnötig lange. */
const lowQuality = (page) => page.addInitScript(() => {
  localStorage.getItem('rts-quality') ?? localStorage.setItem('rts-quality', 'niedrig');
  // Immer Startplatz 1, damit die Tipps an festen Stellen dasselbe treffen
  localStorage.getItem('rts-gefecht') ?? localStorage.setItem('rts-gefecht', '{"start":0}');
});

async function laptop(browser, watch) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await lowQuality(page);
  watch(page, 'laptop');
  await page.goto(URL);
  await ready(page);
  await page.waitForTimeout(1200);
  await shot(page, 'laptop-1-start');
  await page.click('[data-go="multi"]');
  await page.fill('#netCode', 'AB');
  await page.click('#netJoin');
  expect((await page.textContent('#netNote')).includes('5 Zeichen'), 'Mehrspieler prüft den Raumcode');
  await page.keyboard.press('Escape');
  await openSkirmish(page);
  await page.click('#lands [data-v="usa"]');
  await page.click('#gens [data-v="luft"]');
  await page.click('#color [data-v="gruen"]');
  await page.click('#foeLand [data-v="china"]');
  await page.click('#foe [data-v="panzer"]');
  await page.click('#diff [data-d="0"]');
  await page.click('#money [data-v="20000"]');
  await page.click('#speed [data-v="2"]');
  await page.waitForTimeout(400);
  await shot(page, 'laptop-1b-gefecht');
  await startMatch(page);
  await page.waitForTimeout(1500);
  const generals = await page.evaluate(() => window.game.session.world.generals);
  expect(generals.join() === 'luft,panzer', `Gewählte Generäle: ${generals}`);
  const countries = await page.evaluate(() => window.game.session.world.countries);
  expect(countries.join() === 'usa,china', `Gewählte Länder: ${countries}`);
  const setup = await page.evaluate(() => {
    const { colors, speed, money } = window.game.session.world;
    return `${colors} ${speed} ${money[1] >= 15000}`;
  });
  expect(setup === 'gruen,rot 1.4 true', `Farben, Tempo und Startgeld: ${setup}`);
  await page.keyboard.press('j');

  // Einheit anklicken, Rechtsklick schickt sie los.
  await page.mouse.click(...(await locate(page, 'fuchs')));
  let s = await state(page);
  expect(s.selected === 1, 'Fuchs ist ausgewählt');
  await page.mouse.click(700, 330, { button: 'right' });
  s = await state(page);
  expect(s.orders[0] === 'move', `Fuchs fährt, Auftrag ist ${s.orders[0]}`);

  // Rahmen ziehen wählt mehrere aus.
  await page.mouse.move(420, 40);
  await page.mouse.down();
  await page.mouse.move(1000, 420, { steps: 5 });
  await page.mouse.up();
  s = await state(page);
  expect(s.selected >= 4, `Rahmen wählt Gruppe aus, ausgewählt: ${s.selected}`);
  await page.waitForTimeout(400);
  await shot(page, 'laptop-2-auswahl');

  // Taste wählt die Armee, der Mauszeiger zeigt danach „Bewegen“ statt „Normal“. Startplätze werden gelost, deshalb mehrere Stellen.
  const cursor = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--zeiger'));
  let changed = false;
  for (const [x, y] of [[640, 300], [250, 300], [1000, 250], [300, 180]]) {
    await page.keyboard.press('Escape');
    await page.mouse.move(x, y);
    await page.waitForTimeout(600);
    const before = await cursor();
    await page.keyboard.press('q');
    await page.waitForTimeout(900);
    s = await state(page);
    expect(s.selected >= 5, `Taste Q wählt die Armee, ausgewählt: ${s.selected}`);
    changed = (await cursor()) !== before;
    if (changed) break;
  }
  expect(changed, 'Mauszeiger wechselt mit der Aktion');

  // Schild-Knopf und Klick auf die Karte: Die Armee sichert den Bereich.
  await page.click('#cGuard');
  await page.mouse.click(720, 250);
  await page.waitForTimeout(700);
  s = await state(page);
  expect(s.orders.includes('guard'), `Truppen sichern den Bereich, Aufträge: ${s.orders}`);
  await shot(page, 'laptop-2b-bereich');

  // Kraftwerk über die Karte bauen. Solange Truppen gewählt sind, zeigt die Leiste deren Bilder
  expect(await page.locator('.card.mine').count(), 'Die Leiste zeigt die Gattung der gewählten Truppen und hebt sie hervor');
  await page.click('[data-t="b"]');
  await page.click('[data-card="kraftwerk"]');
  await page.waitForTimeout(500);
  await shot(page, 'laptop-3-bauen');
  await page.click('#pOk');
  s = await state(page);
  expect(s.buildings.includes('kraftwerk'), 'Kraftwerk ist im Bau');
  // Der Bulldozer fährt hin und baut.
  await page.evaluate(() => window.game.fastForward(7));
  const site = await page.evaluate(() => {
    const w = window.game.session.world;
    return { order: w.units.find((u) => u.type === 'bulldozer' && u.team === 0).order, progress: w.buildings.find((b) => b.type === 'kraftwerk').progress };
  });
  expect(site.order === 'build' && site.progress > 0, `Bulldozer baut: ${JSON.stringify(site)}`);
  await page.waitForTimeout(1500);
  await shot(page, 'laptop-3b-bulldozer');

  // Pause, neu laden, weiterspielen.
  await page.click('#bPause');
  expect((await state(page)).paused, 'Spiel ist pausiert');
  await shot(page, 'laptop-4-pause');
  await page.reload();
  await page.waitForSelector('#cont:not([hidden])');
  await page.click('#cont');
  await page.waitForFunction(() => window.game.session.mode === 'play', null, { timeout: 120_000 });
  await page.waitForTimeout(800);
  s = await state(page);
  expect(s.mode === 'play' && s.buildings.includes('kraftwerk'), 'Spielstand ist wieder da');

  // Soldaten besetzen das nächste Haus, danach lässt es sich räumen.
  await page.evaluate(() => {
    const { game } = window;
    const w = game.session.world;
    const men = w.units.filter((u) => u.team === 0 && u.def.armor === 'infantry');
    const [house] = [...w.houses].sort((a, b) => Math.hypot(a.x - men[0].x, a.z - men[0].z) - Math.hypot(b.x - men[0].x, b.z - men[0].z));
    game.actions.command({ type: 'garrison', units: men.map((u) => u.id), house: house.id });
    // Je nach Karte ist der Weg weit
    for (let i = 0; i < 12 && house.occupants.length < 3; i++) game.fastForward(6);
    game.actions.select([house]);
    game.view.stage.look.x = house.x;
    game.view.stage.look.z = house.z + 2;
  });
  await page.waitForTimeout(900);
  await shot(page, 'laptop-4b-haus');
  expect((await page.evaluate(() => window.game.session.selectedHouse().occupants.length)) >= 3, 'Soldaten sind im Haus');
  await page.click('#cEvac');
  expect((await page.evaluate(() => window.game.session.selectedHouse().occupants.length)) === 0, 'Haus ist geräumt');
  await page.click('#cBase');

  // Vorspulen zu einer großen Basis mit Gefecht.
  await page.evaluate(() => {
    const { session } = window.game;
    session.world.money[0] = 99999;
  });
  await page.click('[data-t="u"]');
  await page.waitForTimeout(300);
  await shot(page, 'laptop-5-truppen');
  await page.click('[data-t="g"]');
  await page.waitForTimeout(300);
  // Auf der Rangtafel schaltet ein Generalspunkt die Luftlandung frei, Escape schließt nur die Tafel.
  await page.click('[data-card="rangtafel"]');
  await page.click('#skills .step.open[data-p="drop"]');
  await page.waitForTimeout(300);
  await shot(page, 'laptop-6b-rangtafel');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.getElementById('skills').hidden && !window.game.session.paused), 'Escape schließt die Rangtafel, ohne zu pausieren');
  await shot(page, 'laptop-6-general');
  const career = await page.evaluate(() => window.game.session.world.careers[0]);
  expect(career.levels.drop === 1 && career.points === 0, `Luftlandung freigeschaltet: ${JSON.stringify(career)}`);

  // Voreingestellt ist Friedenszeit: Sie steht oben, und so lange ist die Superwaffe gesperrt.
  expect((await page.textContent('#goal')).includes('Frieden, noch'), 'Restliche Friedenszeit wird gezeigt');
  const refused = await page.evaluate(() => window.game.session.world.truce > window.game.session.world.time);
  expect(refused, 'Friedenszeit läuft');
  await page.evaluate(() => { window.game.session.world.truce = 0; });

  // Superwaffe laden und auslösen.
  await page.evaluate(() => {
    const w = window.game.session.world;
    const hq = w.buildings.find((b) => b.type === 'hq' && b.team === 0);
    // Nächste erlaubte Stelle rund um das Hauptquartier, dort steht das Gebäude sofort fertig.
    const place = (type) => {
      for (let i = 0; i < 400; i++) {
        const r = 12 + i * 0.09;
        if (!window.game.actions.command({ type: 'build', building: type, x: hq.x + Math.cos(i) * r, z: hq.z + Math.sin(i) * r })) continue;
        const b = w.buildings.at(-1);
        Object.assign(b, { done: true, progress: 1, hp: b.maxHp });
        return;
      }
      throw new Error(`Kein Platz für ${type}`);
    };
    for (const type of ['raffinerie', 'kaserne', 'fabrik', 'labor', 'waffe']) place(type);
    w.buildings.find((b) => b.type === 'waffe').charge = 1e3;
    window.game.hud.showTab('g');
  });
  await page.waitForTimeout(400);
  await page.click('.card.super');
  await page.mouse.click(760, 200);
  await page.waitForTimeout(2500);
  await shot(page, 'laptop-7-superwaffe');
  expect(await page.evaluate(() => window.game.session.world.superStrikes.length === 1), 'Superwaffe ist unterwegs');

  // Zurück ins Hauptmenü, der Spielstand bleibt.
  await page.click('#bPause');
  await page.click('.page:not([hidden]) [data-home]');
  await page.waitForTimeout(500);
  expect((await state(page)).mode === 'menu' && (await page.isVisible('#cont')), 'Hauptmenü mit „Weiterspielen“');
  await page.close();
}

async function benchmark(browser, watch) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'leistungstest');
  await page.goto(URL);
  await ready(page);
  await page.click('[data-go="options"]');
  await page.click('[data-go="perftest"]');
  await page.waitForTimeout(300);
  await shot(page, 'test-1-menue');
  await page.click('#bench');
  await page.waitForTimeout(9000);
  await shot(page, 'test-2-gefecht');
  const s = await state(page);
  // Gefallene werden erst zu Beginn des nächsten Schritts ersetzt.
  expect(s.units > 140 && s.units <= 150, `Rund 150 Einheiten im Test, es sind ${s.units}`);
  console.log('Leistungstest:', (await page.textContent('#perf')).replaceAll('\n', ' | '));
  await page.waitForFunction(() => window.game.session.mode === 'end', null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  await shot(page, 'test-3-ergebnis');
  await page.close();
}

/** Zwei Computergegner spielen, bis eine Seite gewinnt. */
async function battle(browser, watch) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'gefecht');
  await page.goto(URL);
  await ready(page);
  await openSkirmish(page);
  await startMatch(page);
  await page.evaluate(() => {
    const { game } = window;
    const w = game.session.world;
    w.ai[0] = structuredClone(w.ai[1]);
    game.fastForward(280);
    w.revealAll = true;
    const fighting = w.units.find((u) => u.target) ?? w.units[0];
    game.view.stage.look.x = fighting.x;
    game.view.stage.look.z = fighting.z;
    w.cooldowns[0].luft = 0;
    w.careers[0].levels.luft = 3;
    game.actions.usePower('luft', fighting.x, fighting.z);
  });
  await page.waitForTimeout(4500);
  await shot(page, 'gefecht-1-luftschlag');
  await page.click('#cBase');
  await page.waitForTimeout(1200);
  await shot(page, 'gefecht-2-basis');
  await page.evaluate(() => window.game.fastForward(3000));
  if (await page.evaluate(() => window.game.session.world.result !== 0)) {
    await page.waitForFunction(() => window.game.session.mode === 'end', null, { timeout: 40_000 });
    await page.waitForTimeout(500);
    await shot(page, 'gefecht-3-ende');
  }
  await page.close();
}

/** Animationsprobe: neue Modelle im Dauergefecht, blaue Einheiten sind steuerbar. */
async function showcase(browser, watch) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'animation');
  await page.goto(URL);
  await ready(page);
  await page.click('[data-go="solo"]');
  await page.click('#show');
  await page.evaluate(() => {
    const { game } = window;
    for (let i = 0; i < 30 * 7; i++) {
      game.showcase.beforeStep();
      game.fastForward(1 / 30);
    }
  });
  await page.waitForTimeout(3000);
  await shot(page, 'animation-1-gefecht');
  await page.click('#squads [data-k=alle]');
  const s = await state(page);
  expect(s.selected > 0, 'Eigene Einheiten sind auswählbar');
  await page.click('#bPause');
  expect((await state(page)).mode === 'end', 'Pause beendet die Animationsprobe');
  await page.close();
}

async function phone(browser, watch, name, device) {
  const context = await browser.newContext({ ...device });
  const page = await context.newPage();
  await lowQuality(page);
  watch(page, name);
  await page.goto(URL);
  await ready(page);
  await page.waitForTimeout(800);
  await shot(page, `${name}-1-start`);
  await openSkirmish(page, 'tap');
  await page.waitForTimeout(400);
  await shot(page, `${name}-1b-gefecht`);
  await page.tap('#steps [data-step="map"]');
  await page.waitForTimeout(400);
  await shot(page, `${name}-1e-karten`);
  expect((await page.locator('#maps button').count()) >= 14, 'Alle Karten stehen zur Wahl');
  await page.tap('#steps [data-step="foe"]');
  await page.waitForTimeout(400);
  await shot(page, `${name}-1c-gegner`);
  await page.tap('#steps [data-step="rules"]');
  await page.waitForTimeout(400);
  await shot(page, `${name}-1d-regeln`);
  await startMatch(page, 'tap');
  await page.waitForTimeout(1500);
  await page.tap('#bPerf');
  await page.touchscreen.tap(...(await locate(page, 'fuchs')));
  let s = await state(page);
  expect(s.selected === 1, 'Antippen wählt aus');
  const box = await page.locator('#gl').boundingBox();
  await page.touchscreen.tap(box.x + box.width * 0.12, box.y + box.height * 0.5);
  s = await state(page);
  expect(s.orders[0] === 'move', `Antippen schickt los, Auftrag ist ${s.orders[0]}`);
  await page.waitForTimeout(500);
  await shot(page, `${name}-2-spiel`);
  expect(await page.locator('.card.mine').count(), 'Die Leiste zeigt die Gattung der gewählten Truppen und hebt sie hervor');
  await page.tap('[data-t="b"]');
  await page.tap('[data-card="kraftwerk"]');
  await page.waitForTimeout(500);
  await shot(page, `${name}-3-bauen`);
  await page.tap('#pOk');
  expect((await state(page)).buildings.includes('kraftwerk'), 'Kraftwerk ist im Bau');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(!wide, 'Nichts ragt seitlich aus dem Bild');
  await context.close();
}

/** Einführung durchspielen, nur mit den Knöpfen, die sie zeigt. */
async function training(browser, watch, name, device) {
  const context = await browser.newContext(device ?? { viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const touch = Boolean(device);
  const press = (selector) => (touch ? page.tap(selector) : page.click(selector));
  await lowQuality(page);
  watch(page, name);
  await page.goto(URL);
  await ready(page);
  await press('#learn');
  await page.waitForFunction(() => window.game.session.mode === 'play', null, { timeout: 120_000 });
  const title = () => page.evaluate(() => (document.getElementById('coach').hidden ? '' : document.querySelector('#coach b').textContent));
  const reach = (t) => page.waitForFunction((x) => document.querySelector('#coach b').textContent === x, t, { timeout: 60_000 });
  // Schneller spielen, sonst dauert der Bau hier zu lange
  await page.evaluate(() => (window.game.session.world.speed = 4));
  expect((await title()) === 'Umsehen', 'Einführung beginnt mit dem Umsehen');
  await page.waitForTimeout(600);
  await shot(page, `${name}-1-umsehen`);
  await page.evaluate(() => {
    const { stage } = window.game.view;
    stage.look.x += 15;
    stage.distance += 6;
  });
  await reach('Strom');
  await page.evaluate(() => {
    window.game.actions.showBase();
    window.game.view.stage.distance = 80;
  });
  /** Tippt den gezeigten Knopf an und sucht dann eine erlaubte Stelle, von `goal` aus nach außen. */
  const build = async (goal) => {
    if (await page.locator('#tabs .zeig').count()) await press('#tabs .zeig');
    await press('.card.zeig');
    const box = await page.locator('#gl').boundingBox();
    const [gx, gy] = await page.evaluate((at) => {
      const { session, view } = window.game;
      const spot = at === 'pfeil' ? session.beacon : session.world.buildings.find((b) => b.team === 0 && b.type === 'hq');
      return view.stage.toScreen(spot.x, 0, spot.z);
    }, goal);
    for (let i = 0; i < 120; i++) {
      const [r, a] = [50 + i * 2.2, i * 2.4];
      const [x, y] = [gx + Math.cos(a) * r, gy + Math.sin(a) * r * 0.8];
      if (x < 20 || y < 190 || x > box.width - 20 || y > box.height - 110) continue;
      if (touch) await page.touchscreen.tap(box.x + x, box.y + y);
      else await page.mouse.move(box.x + x, box.y + y);
      await page.waitForTimeout(60);
      if ((await page.evaluate(() => window.game.session.ghostProblem)) !== '') continue;
      if (touch) await press('#pOk');
      else await page.mouse.click(box.x + x, box.y + y);
      return;
    }
    throw new Error(`Kein Bauplatz bei ${goal} gefunden`);
  };
  await page.waitForTimeout(400);
  await shot(page, `${name}-2-strom`);
  await build('hq');
  await reach('Geld');
  // Die Kamera gleitet von selbst zum Pfeil
  await page.waitForFunction(() => {
    const { session, view } = window.game;
    const { beacon } = session;
    return beacon && Math.hypot(view.stage.look.x - beacon.x, view.stage.look.z - beacon.z) < 8;
  }, null, { timeout: 20_000 });
  await page.waitForTimeout(400);
  await shot(page, `${name}-3-geld`);
  await build('pfeil');
  await reach('Soldaten');
  await page.waitForFunction(() => document.querySelector('.card.zeig, #tabs .zeig') && !document.querySelector('.card.zeig')?.classList.contains('off'), null, { timeout: 60_000 });
  await build('hq');
  await reach('Trupp');
  await page.waitForSelector('.zeig');
  if (await page.locator('#tabs .zeig').count()) await press('#tabs .zeig');
  await press('.card.zeig');
  await reach('Auswählen');
  await press('#squads .zeig');
  await reach('Formation');
  await page.waitForTimeout(400);
  await shot(page, `${name}-4-formation`);
  await press('#cForm.zeig');
  await press('#shapes .zeig');
  await reach('Angriff');
  await page.waitForTimeout(400);
  await shot(page, `${name}-5-angriff`);
  await page.evaluate(() => {
    const { session, view } = window.game;
    Object.assign(view.stage.look, session.beacon);
  });
  await page.waitForTimeout(300);
  const box = await page.locator('#gl').boundingBox();
  const [x, y] = await page.evaluate(() => window.game.view.stage.toScreen(window.game.session.beacon.x, 1.5, window.game.session.beacon.z));
  if (touch) await page.touchscreen.tap(box.x + x, box.y + y);
  else await page.mouse.click(box.x + x, box.y + y, { button: 'right' });
  await page.waitForFunction(() => window.game.session.mode === 'end', null, { timeout: 120_000 });
  await shot(page, `${name}-6-geschafft`);
  await context.close();
}

const SCENARIOS = {
  laptop,
  gefecht: battle,
  leistungstest: benchmark,
  animation: showcase,
  einfuehrung: (b, w) => training(b, w, 'einfuehrung'),
  einfuehrung_handy: (b, w) => training(b, w, 'einfuehrung_handy', devices['Pixel 7']),
  handy: (b, w) => phone(b, w, 'handy', devices['Pixel 7']),
  quer: (b, w) => phone(b, w, 'quer', devices['Pixel 7 landscape']),
};

(async () => {
  mkdirSync(out, { recursive: true });
  // Die Vorschau liest nur `dist`, deshalb dürfen mehrere Läufe nebeneinander arbeiten.
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore', detached: true });
  const browser = await chromium.launch({ args: ARGS });
  let failed = false;
  const watch = (page, name) => {
    const report = (text) => {
      failed = true;
      console.error(`FEHLER [${name}] ${text}`);
    };
    page.on('pageerror', (e) => report(e.stack ?? e.message));
    page.on('console', (m) => {
      // Der Software-Renderer meldet harmlose Leistungshinweise.
      if (['error', 'warning'].includes(m.type()) && !m.text().includes('GL Driver Message')) report(m.text());
    });
    page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('favicon.ico') && report(`${r.status()} ${r.url()}`));
  };
  try {
    for (let i = 0; i < 50 && !(await fetch(URL).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 200));
    const names = wanted.length ? wanted : Object.keys(SCENARIOS);
    const results = await Promise.allSettled(names.map((n) => SCENARIOS[n](browser, watch)));
    results.forEach((r, i) => {
      if (r.status === 'rejected') failed = true;
      console.log(`${names[i]}: ${r.status === 'rejected' ? `FEHLER ${r.reason.message}` : 'in Ordnung'}`);
    });
  } finally {
    await browser.close();
    process.kill(-server.pid);
  }
  process.exit(failed ? 1 : 0);
})();
