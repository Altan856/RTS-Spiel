/** Zweite Zeichenfläche über dem 3D-Bild: Lebensbalken, Rangabzeichen, Auswahlrahmen, Zielmarken. */
import { clipToScreen, type Spot, traceGround } from './groundLine';
import { WALLS } from '../data/walls';
import { UNITS } from '../data/units';
import { TOWN_HOLD } from '../data/city';
import { missionOf, zoneOf } from '../sim/mission';
import { HUMAN } from '../core/player';
import { type World } from '../sim/types';
import { EVENT_RULES, ZONES } from '../data/variety';
import { crewOf } from '../sim/carrier';
import { at } from '../core/facing';
import type { Session } from '../app/session';
import { hullEnds } from '../core/hull';
import { clamp, lerp, lerpAngle } from '../core/math';
import { BUILDINGS } from '../data/buildings';
import { RAMP, SHIELDS } from '../data/missiles';
import { intrudersOf } from '../app/intruders';
import { POWERS, powerRadius, type PowerType } from '../data/powers';
import { GUARD } from '../data/rules';
import { AIRLIFT } from '../data/airlift';
import { TEAM_COLORS } from '../data/teamColors';
import { SUPERWEAPONS } from '../data/superweapons';
import { CELL, cellAt, GRID, heightAt } from '../map/terrain';
import type { Entity, House } from '../sim/types';
import { superweaponOf } from '../sim/superweapons';
import { capacityOf, loadOf } from '../sim/houses';
import { isVisibleAt, allied, isSeen, lowPower } from '../sim/world';
import { outage } from '../sim/power';
import { isCompact } from '../ui/compact';
import type { Stage } from './stage';
import { CAPTIVES } from '../data/captives';

const BAR_BACK = 'rgba(8,22,26,.85)';

export class Overlay {
  readonly ctx: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(width: number, height: number): void {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}

export function drawOverlay(overlay: Overlay, stage: Stage, s: Session, dt: number, alpha: number): void {
  const { ctx } = overlay;
  ctx.clearRect(0, 0, stage.width, stage.height);
  if (s.mode !== 'play') return;
  const w = s.world;
  for (const u of w.units) if (isSeen(w, u)) drawStatus(ctx, stage, s, u, alpha);
  for (const b of w.buildings) if (isSeen(w, b)) drawStatus(ctx, stage, s, b, alpha);
  drawOutages(ctx, stage, w);
  for (const h of w.houses) drawHouse(ctx, stage, s, h);
  drawIntruders(ctx, stage, s, alpha);
  drawMarked(ctx, stage, s, alpha);
  drawVariety(ctx, stage, s);
  drawCaptives(ctx, stage, s, alpha);
  drawRallyPoints(ctx, stage, s);
  drawWatchHealth(ctx, stage, s);
  drawLoads(ctx, stage, s, alpha);
  drawNotes(ctx, stage, s, dt);
  drawMarkers(ctx, stage, s, dt);
  drawSite(ctx, stage, s);
  drawShields(ctx, stage, s);
  drawBeacon(ctx, stage, s);
  drawDragBox(ctx, s);
  drawPowerTarget(ctx, stage, s);
  drawGuards(ctx, stage, s);
  drawWarnings(ctx, stage, s);
}

function drawStatus(ctx: CanvasRenderingContext2D, stage: Stage, s: Session, e: Entity, alpha: number): void {
  const selected = s.selection.has(e);
  const unfinished = e.kind === 'building' && !e.done;
  const rank = e.kind === 'unit' ? e.rank : 0;
  const queue = e.kind === 'building' && e.team === HUMAN && e.queue.length > 0;
  const damaged = e.hp < e.maxHp * 0.995;
  const deck = e.kind === 'unit' && e.def.squadron !== undefined && e.team === HUMAN;
  if (!selected && !damaged && !unfinished && !rank && !queue && !deck) return;
  // Eine lange Mauer bekäme sonst dutzende Balken
  if (e.type === 'mauer' && !(damaged && !unfinished)) return;
  const ex = e.kind === 'unit' ? lerp(e.prevX, e.x, alpha) : e.x;
  const ez = e.kind === 'unit' ? lerp(e.prevZ, e.z, alpha) : e.z;
  const top = e.kind === 'building' ? e.def.height + 0.6 : e.def.armor === 'infantry' ? 2.9 : e.def.hauler ? 6.4 : 3.4;
  const [x, y] = stage.toScreen(ex, e.y + top, ez);
  if (x < -40 || x > stage.width + 40 || y < -20 || y > stage.height + 20) return;

  const building = e.kind === 'building';
  const ship = e.kind === 'unit' && e.def.armor === 'ship';
  const width = Math.max(building ? 44 : 18, (ship ? e.def.body.length * 0.5 : e.radius * 2 * (building ? 0.7 : 0.85)) * stage.pixelsPerUnit);
  const health = clamp(e.hp / e.maxHp, 0, 1);
  if (selected || damaged || unfinished) {
    ctx.fillStyle = BAR_BACK;
    ctx.fillRect(x - width / 2 - 1, y - 1, width + 2, 6);
    ctx.fillStyle = health > 0.6 ? '#7fd694' : health > 0.3 ? '#f2c14e' : '#ff5a45';
    ctx.fillRect(x - width / 2, y, width * health, 4);
  }
  if (queue) {
    ctx.fillStyle = BAR_BACK;
    ctx.fillRect(x - width / 2 - 1, y + 6, width + 2, 5);
    ctx.fillStyle = '#ffc093';
    ctx.fillRect(x - width / 2, y + 7, width * e.queueProgress, 3);
  }
  // Restliche Schüsse eines eigenen Jets
  if (selected && e.kind === 'unit' && e.flight && e.def.jet && e.team === HUMAN) {
    const all = e.def.jet.ammo;
    const step = Math.min(7, 44 / all);
    for (let i = 0; i < all; i++) {
      ctx.fillStyle = i < e.flight.ammo ? '#ffb347' : 'rgba(8,22,26,.8)';
      ctx.fillRect(x - (all * step) / 2 + i * step, y + 8, Math.max(2, step - 1.5), 5);
    }
  }
  // Bordjets: grün startklar, orange in der Luft, dunkel wird beladen oder ersetzt
  if (e.kind === 'unit' && e.def.squadron && e.team === HUMAN) {
    const jets = crewOf(s.world, e);
    for (let i = 0; i < e.def.squadron.count; i++) {
      const j = jets.find((o) => o.flight!.slot === i);
      const gap = e.def.squadron.count > 8 ? 10.5 : 13;
      const px = x - (e.def.squadron.count * gap) / 2 + i * gap + gap / 2;
      ctx.fillStyle = !j ? 'rgba(8,22,26,.8)' : j.flight!.phase !== 'parked' ? '#ffb347' : j.flight!.ammo >= j.def.jet!.ammo ? '#7fe0a0' : '#4d6a72';
      ctx.beginPath();
      ctx.moveTo(px, y + 8);
      ctx.lineTo(px + 5, y + 18);
      ctx.lineTo(px, y + 15.5);
      ctx.lineTo(px - 5, y + 18);
      ctx.fill();
    }
    if (selected && e.strike) {
      const [tx, ty] = stage.toScreen(e.strike.x, 0.3, e.strike.z);
      ctx.strokeStyle = 'rgba(255,179,71,.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      const cut = clipToScreen(x, y + 22, tx, ty, stage.width, stage.height);
      if (cut) {
        ctx.moveTo(cut[0], cut[1]);
        ctx.lineTo(cut[2], cut[3]);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(tx, ty, 11, 0, 7);
      ctx.stroke();
    }
  }
  for (let i = 0; i < rank; i++) {
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 4 - i * 4);
    ctx.lineTo(x, y - 8 - i * 4);
    ctx.lineTo(x + 5, y - 4 - i * 4);
    ctx.stroke();
  }
}

/** Ohne Strom: blinkender Blitz über jeder betroffenen eigenen Anlage. Was ganz steht, ist rot und beschriftet, was nur langsamer läuft, gelb. */
function drawOutages(ctx: CanvasRenderingContext2D, stage: Stage, w: World): void {
  if (!lowPower(w, HUMAN)) return;
  const bright = performance.now() % 900 < 560;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 13px "Saira Semi Condensed", sans-serif';
  for (const b of w.buildings) {
    const state = b.team === HUMAN ? outage(w, b) : null;
    if (!state) continue;
    const [x, y] = stage.toScreen(b.x, b.y + b.def.height * 0.62, b.z);
    if (x < -40 || x > stage.width + 40 || y < -40 || y > stage.height + 40) continue;
    const off = state === 'aus';
    const r = off ? 17 : 11;
    ctx.globalAlpha = bright ? 1 : 0.68;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = off ? '#d3200e' : '#3a2b06';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = off ? '#fff' : '#f2c14e';
    ctx.stroke();
    // Blitz
    const k = r / 17;
    ctx.beginPath();
    BOLT.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * k, y + py * k) : ctx.moveTo(x + px * k, y + py * k)));
    ctx.closePath();
    ctx.fillStyle = off ? '#fff' : '#f2c14e';
    ctx.fill();
    if (!off) continue;
    // Durchgestrichen, damit auch ohne Farbe klar ist: hier fließt nichts
    ctx.strokeStyle = '#d3200e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 11, y - 11);
    ctx.lineTo(x + 11, y + 11);
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Weit herausgezoomt reicht das Zeichen, sonst überlappen die Schriften
    if (stage.pixelsPerUnit < 7) continue;
    const width = ctx.measureText('Kein Strom').width + 14;
    ctx.fillStyle = 'rgba(70,8,2,.92)';
    ctx.fillRect(x - width / 2, y + r + 4, width, 19);
    ctx.fillStyle = '#fff';
    ctx.fillText('Kein Strom', x, y + r + 14);
  }
  ctx.restore();
}
const BOLT = [[2, -11], [-7, 2], [-1, 2], [-3, 11], [7, -3], [1, -3]] as const;

/** Roter Pfeil über jedem Feind in der eigenen Basis, bis er weg ist. Am Bildrand zeigt er in dessen Richtung. */
function drawIntruders(ctx: CanvasRenderingContext2D, stage: Stage, s: Session, alpha: number): void {
  const bob = Math.abs(Math.sin(performance.now() / 260)) * 5;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  for (const u of intrudersOf(s.world)) {
    const [x, y] = stage.toScreen(lerp(u.prevX, u.x, alpha), u.y + (u.def.armor === 'infantry' ? 3.2 : 4.4), lerp(u.prevZ, u.z, alpha));
    if (x < -20 || x > stage.width + 20 || y < -20 || y > stage.height + 20) continue;
    const top = y - 12 - bob;
    ctx.beginPath();
    ctx.moveTo(x, top + 11);
    ctx.lineTo(x + 9, top - 3);
    ctx.lineTo(x - 9, top - 3);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,.92)';
    ctx.fillStyle = '#ff2a1a';
    ctx.stroke();
    ctx.fill();
  }
}

/** Von der eigenen Aufklärungsdrohne markierte Feinde: vier Ecken um das Ziel. */
function drawMarked(ctx: CanvasRenderingContext2D, stage: Stage, s: Session, alpha: number): void {
  const w = s.world;
  ctx.strokeStyle = 'rgba(255,196,64,.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const u of w.units) {
    if (!u.marked || u.dead || w.time > u.marked.until || u.marked.side !== w.sides[HUMAN] || !isSeen(w, u)) continue;
    const [x, y] = stage.toScreen(lerp(u.prevX, u.x, alpha), u.y + 0.8, lerp(u.prevZ, u.z, alpha));
    if (x < -20 || x > stage.width + 20 || y < -20 || y > stage.height + 20) continue;
    // Um ein Schiff passt die Klammer vom Bug bis zum Heck
    let [w2, h2, cx, cy] = [0, 0, x, y].map((v, i) => (i < 2 ? Math.max(9, u.radius * 1.3 * stage.pixelsPerUnit) : v)) as [number, number, number, number];
    if (u.def.armor === 'ship') {
      const ends = hullEnds(u, lerp(u.prevX, u.x, alpha), lerp(u.prevZ, u.z, alpha), lerpAngle(u.prevHeading, u.heading, alpha)).map(([ex, ez]) => stage.toScreen(ex, u.y + 1.5, ez));
      const [bow, stern] = ends as [[number, number], [number, number]];
      const rim = u.def.body.width * 0.62 * stage.pixelsPerUnit;
      [w2, h2, cx, cy] = [Math.abs(bow[0] - stern[0]) / 2 + rim, Math.abs(bow[1] - stern[1]) / 2 + rim, (bow[0] + stern[0]) / 2, (bow[1] + stern[1]) / 2];
    }
    const arm = Math.min(w2, h2) * 0.5;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      ctx.moveTo(cx + a * w2, cy + b * (h2 - arm));
      ctx.lineTo(cx + a * w2, cy + b * h2);
      ctx.lineTo(cx + a * (w2 - arm), cy + b * h2);
    }
  }
  ctx.stroke();
}

/** Schutzkreis der Raketenabwehr: beim Platzieren und bei ausgewählter Anlage, die übrigen eigenen dünn dazu, damit man Lücken sieht. */
function drawShields(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  const placing = s.ghost?.type === 'abfang' ? s.ghost : null;
  const ring = (x: number, z: number, reach: number, strong: boolean): void => {
    ctx.beginPath();
    traceGround(ctx, stage, circle(x, z, reach), true);
    ctx.strokeStyle = strong ? 'rgba(140,220,255,.95)' : 'rgba(140,220,255,.45)';
    ctx.lineWidth = strong ? 2.5 : 1.5;
    ctx.setLineDash(strong ? [] : [8, 7]);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const own: Entity[] = [...s.world.buildings.filter((b) => b.type === 'abfang'), ...s.world.units.filter((u) => u.type === 'kuppel')].filter((e) => e.team === HUMAN && !e.dead);
  const chosen = own.filter((e) => s.selection.has(e));
  if (!placing && !chosen.length) return;
  for (const e of own) if (placing ? e.type === 'abfang' : chosen.some((c) => c.type === e.type)) ring(e.x, e.z, SHIELDS[e.type as 'abfang' | 'kuppel'].covers, !placing && chosen.includes(e));
  if (placing) ring(placing.x, placing.z, SHIELDS.abfang.covers, true);
}

/** Zivilgebäude: Lebensbalken bei Schaden, darüber je Soldat ein Kästchen in der Farbe der Besatzung. */
function drawHouse(ctx: CanvasRenderingContext2D, stage: Stage, s: Session, h: House): void {
  const selected = s.selection.has(h);
  if (!selected && !h.occupants.length && h.hp > h.maxHp * 0.995) return;
  if (!s.world.revealAll && !s.world.vision[cellAt(h.x, h.z)]) return;
  const [x, y] = stage.toScreen(h.x, h.y + h.def.height + 1, h.z);
  if (x < -40 || x > stage.width + 40 || y < -20 || y > stage.height + 20) return;
  const width = Math.max(44, h.radius * 1.4 * stage.pixelsPerUnit);
  const health = clamp(h.hp / h.maxHp, 0, 1);
  ctx.fillStyle = BAR_BACK;
  ctx.fillRect(x - width / 2 - 1, y - 1, width + 2, 6);
  ctx.fillStyle = health > 0.6 ? '#7fd694' : health > 0.3 ? '#f2c14e' : '#ff5a45';
  ctx.fillRect(x - width / 2, y, width * health, 4);
  const places = h.def.civil!.capacity;
  for (let i = 0; i < places; i++) {
    const px = x - (places * 8) / 2 + i * 8;
    ctx.fillStyle = BAR_BACK;
    ctx.fillRect(px, y - 12, 7, 8);
    if (i >= h.occupants.length) continue;
    ctx.fillStyle = TEAM_COLORS[s.world.colors[h.team]].ui;
    ctx.fillRect(px + 1, y - 11, 5, 6);
  }
}

function drawRallyPoints(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  for (const b of s.selectedBuildings()) {
    if (!b.rally) continue;
    const to = stage.toScreen(b.rally[0], 0, b.rally[1]);
    ctx.strokeStyle = ctx.fillStyle = '#ffe2a6';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    traceGround(ctx, stage, [[b.x, 0, b.z], [b.rally[0], 0, b.rally[1]]]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(to[0], to[1], 5, 0, 7);
    ctx.fill();
    // Liegt der Sammelpunkt in einem Gebäude, umschließt ihn ein Ring
    if (b.rallyInto === null) continue;
    ctx.beginPath();
    ctx.arc(to[0], to[1], 12, 0, 7);
    ctx.stroke();
  }
}

/** Verletzte auf der Mauer: je Soldat ein kleiner Lebensbalken über dem Wehrgang. */
function drawWatchHealth(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  const w = s.world;
  for (const b of w.buildings) {
    if (b.type !== 'mauer' || b.dead || !b.occupants.length || !isSeen(w, b)) continue;
    const share = b.occupants.map((o) => o.hp / UNITS[o.type].hp);
    if (!share.some((v) => v < 0.99)) continue;
    const [x, y] = stage.toScreen(b.x, b.y + WALLS.walk + 2.1, b.z);
    if (x < -40 || x > stage.width + 40 || y < -20 || y > stage.height + 20) continue;
    share.forEach((v, i) => {
      const left = x + (i - share.length / 2) * 17 + 1;
      ctx.fillStyle = 'rgba(0,0,0,.7)';
      ctx.fillRect(left, y, 15, 4);
      ctx.fillStyle = v > 0.6 ? '#6fe08a' : v > 0.3 ? '#ffd257' : '#ff6a55';
      ctx.fillRect(left + 0.5, y + 0.5, 14 * Math.max(0, Math.min(1, v)), 3);
    });
  }
}

/** Wie viele drinsitzen: kleines Schild mit Helm über Fahrzeugen, Hubschraubern, Booten und Bunkern. */
function drawLoads(ctx: CanvasRenderingContext2D, stage: Stage, s: Session, alpha: number): void {
  const w = s.world;
  for (const e of [...w.units, ...w.buildings]) {
    // Auf der Mauer sieht man die Soldaten selbst
    if (e.dead || !e.occupants.length || e.type === 'mauer' || !allied(w, e.team, HUMAN)) continue;
    const [ex, ez] = e.kind === 'unit' ? [lerp(e.prevX, e.x, alpha), lerp(e.prevZ, e.z, alpha)] : [e.x, e.z];
    const [x, y] = stage.toScreen(ex, e.y + (e.kind === 'building' ? e.def.height + 0.6 : e.def.hauler ? 6.4 : 3.4), ez);
    if (x < -40 || x > stage.width + 40 || y < -20 || y > stage.height + 20) continue;
    const text = `${loadOf(e)}/${capacityOf(e)}`;
    ctx.font = "700 13px 'Saira Semi Condensed', sans-serif";
    ctx.textAlign = 'left';
    const width = ctx.measureText(text).width + 26;
    const [left, top] = [x - width / 2, y - 25];
    ctx.fillStyle = 'rgba(8,30,34,.86)';
    ctx.fillRect(left, top, width, 18);
    ctx.fillStyle = TEAM_COLORS[w.colors[e.team]].ui;
    ctx.fillRect(left, top, 3, 18);
    // Helm
    ctx.beginPath();
    ctx.arc(left + 12, top + 10, 5, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(left + 6, top + 10, 12, 2);
    ctx.fillStyle = '#eafdfa';
    ctx.fillText(text, left + 21, top + 14);
  }
}

/** Rufe wie „Kritisch!“ steigen auf und verblassen. */
function drawNotes(ctx: CanvasRenderingContext2D, stage: Stage, s: Session, dt: number): void {
  for (let i = s.notes.length; i--; ) {
    const n = s.notes[i]!;
    n.age += dt;
    const life = n.calm ? 2 : 1.1;
    if (n.age > life) {
      s.notes.splice(i, 1);
      continue;
    }
    const [x, y] = stage.toScreen(n.x, n.y + 1.5 + n.age * (n.calm ? 1.3 : 2.4), n.z);
    const grow = 1 + Math.max(0, 0.16 - n.age) * (n.calm ? 1.5 : 4);
    ctx.globalAlpha = clamp((life - n.age) * 2.2, 0, 1);
    ctx.font = `800 ${Math.round(16 * grow)}px 'Saira Semi Condensed', sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(30,8,4,.9)';
    ctx.strokeText(n.text, x, y);
    ctx.fillStyle = n.color;
    ctx.fillText(n.text, x, y);
    ctx.globalAlpha = 1;
  }
}

function drawMarkers(ctx: CanvasRenderingContext2D, stage: Stage, s: Session, dt: number): void {
  for (let i = s.markers.length; i--; ) {
    const m = s.markers[i]!;
    m.age += dt * 2.2;
    if (m.age > 1) {
      s.markers.splice(i, 1);
      continue;
    }
    const [x, y] = stage.toScreen(m.x, 0.1, m.z);
    const r = (1 - m.age) * 2.4 * stage.pixelsPerUnit + 4;
    ctx.globalAlpha = 1 - m.age * 0.6;
    groundCircle(ctx, x, y, r, m.color, 3);
    ctx.globalAlpha = 1;
  }
}

/** Hüpfender Pfeil über dem Ziel, am Bildrand zeigt er in dessen Richtung. */
function drawBeacon(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  if (!s.beacon) return;
  const [x, y] = stage.toScreen(s.beacon.x, 1, s.beacon.z);
  const t = performance.now() / 1000;
  const [px, py] = [clamp(x, 46, stage.width - 46), clamp(y, 150, stage.height - 90)];
  const outside = px !== x || py !== y;
  if (!outside) groundCircle(ctx, x, y, (3 + Math.sin(t * 4) * 0.4) * stage.pixelsPerUnit, '#ffb347', 3);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(outside ? Math.atan2(y - py, x - px) - Math.PI / 2 : 0);
  ctx.translate(0, outside ? Math.abs(Math.sin(t * 4)) * 10 : -34 - Math.abs(Math.sin(t * 4)) * 14);
  ctx.fillStyle = '#ffb347';
  ctx.strokeStyle = 'rgba(4,14,18,.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 22);
  ctx.lineTo(19, 0);
  ctx.lineTo(8, 0);
  ctx.lineTo(8, -20);
  ctx.lineTo(-8, -20);
  ctx.lineTo(-8, 0);
  ctx.lineTo(-19, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

/** Grundriss, freizuhaltende Ausfahrt und der Grund, falls hier nicht gebaut werden kann. */
function drawSite(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  if (!s.ghost) return;
  if (s.ghost.type === 'mauer') {
    drawWallPlan(ctx, stage, s);
    return;
  }
  const { type, x, z, facing } = s.ghost;
  const def = BUILDINGS[type];
  const half = (def.size * CELL) / 2;
  const color = s.ghostProblem ? '#ff6b57' : '#7fd694';
  /** Punkte ab der Gebäudemitte, drehen sich mit. */
  const line = (points: readonly (readonly [number, number])[], dash: number[]): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash(dash);
    ctx.beginPath();
    traceGround(ctx, stage, points.map(([side, ahead]): Spot => {
      const [px, pz] = at({ x, z, facing }, side, ahead);
      return [px, 0.1, pz];
    }), true);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  line([[-half, -half], [half, -half], [half, half], [-half, half]], []);
  if (def.apron) {
    const out = half + def.apron * CELL;
    line([[-half, half], [half, half], [half, out], [-half, out]], [7, 6]);
  }
  // Pfeil: Hier ist vorn
  line([[-0.5, half + 0.5], [0.5, half + 0.5], [0.5, half + 1.7], [1.1, half + 1.7], [0, half + 2.9], [-1.1, half + 1.7], [-0.5, half + 1.7]], []);
  if (!s.ghostProblem || isCompact()) return;
  const [tx, ty] = stage.toScreen(x, def.height + 1, z);
  ctx.font = "600 15px 'Saira Semi Condensed', sans-serif";
  ctx.textAlign = 'center';
  const width = ctx.measureText(s.ghostProblem).width + 20;
  ctx.fillStyle = 'rgba(74,18,12,.92)';
  ctx.fillRect(tx - width / 2, ty - 20, width, 26);
  ctx.fillStyle = '#ffd9d0';
  ctx.fillText(s.ghostProblem, tx, ty - 2);
}

/** Gezogene Mauer: jedes Stück als Quader, dazu Länge und Preis. Rot = hier geht es nicht, Lücken bleiben frei. */
function drawWallPlan(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  const wall = s.ghost?.wall;
  if (!wall?.plan) return;
  const { plan } = wall;
  const half = CELL / 2;
  for (const { cell, free } of plan.cells) {
    if (!free) continue;
    // Hier kommt ein Tor hin
    const color = plan.problem ? '255,107,87' : plan.gate.includes(cell) ? '242,193,78' : '127,214,148';
    const [x, z] = [((cell % GRID) + 0.5) * CELL, (Math.floor(cell / GRID) + 0.5) * CELL];
    const y = heightAt(x, z);
    const corners = [[-half, -half], [half, -half], [half, half], [-half, half]].map(([a, b]) => stage.toScreen(x + a!, y, z + b!));
    const top = [[-half, -half], [half, -half], [half, half], [-half, half]].map(([a, b]) => stage.toScreen(x + a! * 0.5, y + BUILDINGS.mauer.height, z + b! * 0.5));
    for (const [shape, alpha] of [[corners, 0.3], [top, 0.55]] as const) {
      ctx.beginPath();
      for (const p of shape) ctx.lineTo(...p);
      ctx.closePath();
      ctx.fillStyle = `rgba(${color},${alpha})`;
      ctx.fill();
      ctx.strokeStyle = `rgb(${color})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  // Auf dem Handy steht das oben am Rand, hier würde es den Bauplatz verdecken
  if (isCompact()) return;
  const last = plan.cells.at(-1)!.cell;
  const [lx, lz] = [((last % GRID) + 0.5) * CELL, (Math.floor(last / GRID) + 0.5) * CELL];
  const [tx, ty] = stage.toScreen(lx, heightAt(lx, lz) + 5, lz);
  const text = plan.problem || `${plan.count} Stück, ${plan.cost} Vorräte`;
  ctx.font = "600 15px 'Saira Semi Condensed', sans-serif";
  ctx.textAlign = 'center';
  const width = ctx.measureText(text).width + 20;
  // Nie über den Bildrand hinaus
  const at = clamp(tx, width / 2 + 6, stage.width - width / 2 - 6);
  ctx.fillStyle = plan.problem ? 'rgba(74,18,12,.92)' : 'rgba(8,30,34,.9)';
  ctx.fillRect(at - width / 2, ty - 20, width, 26);
  ctx.fillStyle = plan.problem ? '#ffd9d0' : '#d8f5e0';
  ctx.fillText(text, at, ty - 2);
}

function drawDragBox(ctx: CanvasRenderingContext2D, s: Session): void {
  if (!s.dragBox) return;
  const { x0, y0, x1, y1 } = s.dragBox;
  const rect = [Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)] as const;
  ctx.fillStyle = 'rgba(159,240,176,.16)';
  ctx.fillRect(...rect);
  ctx.strokeStyle = '#9ff0b0';
  ctx.lineWidth = 2;
  ctx.strokeRect(...rect);
}

function drawPowerTarget(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  if (!s.pointer) return;
  if (s.tool === 'airborne') {
    worldCircle(ctx, stage, stage.groundAt(s.pointer.x, s.pointer.y), AIRLIFT.formation.side * 2, '#ffe2a6', 2);
    return;
  }
  if (s.tool === 'missile') {
    worldCircle(ctx, stage, stage.groundAt(s.pointer.x, s.pointer.y), RAMP.splash, '#ff6b57', 2);
    return;
  }
  const superweapon = s.tool === 'super' ? (s.superKind ?? superweaponOf(s.world, 0)) : null;
  if (!superweapon && !(s.tool in POWERS)) return;
  const radius = superweapon ? SUPERWEAPONS[superweapon].radius : powerRadius(s.tool as PowerType, s.world.careers[0].levels[s.tool as PowerType]);
  worldCircle(ctx, stage, stage.groundAt(s.pointer.x, s.pointer.y), radius, superweapon ? '#ff6b57' : '#ffe2a6', 2);
}

/** Wege der gewählten Patrouillen: gestrichelte Runde mit Nummern, der nächste Punkt ist ausgefüllt. */
function drawPatrols(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  const ids = new Set(s.selectedUnits().map((u) => u.patrol));
  for (const p of s.world.patrols) {
    if (!ids.has(p.id)) continue;
    ctx.strokeStyle = 'rgba(255,214,122,.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([11, 8]);
    ctx.beginPath();
    traceGround(ctx, stage, p.points.map(([x, z]): Spot => [x, heightAt(x, z) + 0.2, z]), p.points.length > 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = "700 13px 'Saira Semi Condensed', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    p.points.forEach(([px, pz], i) => {
      const [x, y] = stage.toScreen(px, heightAt(px, pz) + 0.2, pz);
      if (x < -20 || x > stage.width + 20 || y < -20 || y > stage.height + 20) return;
      ctx.fillStyle = i === p.at ? '#ffd67a' : 'rgba(8,22,26,.88)';
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = i === p.at ? '#1d0d04' : '#ffd67a';
      ctx.fillText(String(i + 1), x, y + 1);
    });
    ctx.textBaseline = 'alphabetic';
  }
}

/** Gesicherte Bereiche der Auswahl, beim Zielen auch der neue. */
function drawGuards(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  const areas = new Map<string, { x: number; z: number; r: number }>();
  for (const u of s.selectedUnits()) if (u.guard) areas.set(`${u.guard.x}/${u.guard.z}/${u.guard.r}`, u.guard);
  drawPatrols(ctx, stage, s);
  for (const u of s.selectedUnits()) if (u.strike) areas.set(`jets${u.id}`, { x: u.strike.x, z: u.strike.z, r: u.strike.target ? 5 : GUARD.jetRadius });
  if (s.tool === 'sail' && s.pointer) areas.set('neu', { ...stage.groundAt(s.pointer.x, s.pointer.y), r: 6 });
  if (s.tool === 'guard' && s.pointer) {
    const { x, z } = stage.groundAt(s.pointer.x, s.pointer.y);
    const units = s.selectedUnits().filter((u) => u.def.weapon);
    areas.set('neu', { x, z, r: units.every((u) => u.flight) ? GUARD.jetRadius : units.every((u) => u.def.armor === 'air') ? GUARD.heliRadius : GUARD.radius });
  }
  for (const a of areas.values()) {
    worldCircle(ctx, stage, a, a.r, 'rgba(109,255,158,.8)', 2, [10, 7]);
    const [x, y] = stage.toScreen(a.x, 0.2, a.z);
    ctx.strokeStyle = '#6dff9e';
    ctx.fillStyle = 'rgba(8,40,26,.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 13);
    ctx.lineTo(x + 10, y - 9);
    ctx.lineTo(x + 10, y);
    ctx.quadraticCurveTo(x + 9, y + 9, x, y + 14);
    ctx.quadraticCurveTo(x - 9, y + 9, x - 10, y);
    ctx.lineTo(x - 10, y - 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/** Zielgebiet einer ausgelösten Superwaffe, für beide Seiten sichtbar, und aufgeklärte Gebiete. */
function drawWarnings(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  const w = s.world;
  for (const scan of w.scans) if (scan.team === HUMAN && !scan.strike) worldCircle(ctx, stage, scan, scan.radius, `rgba(99,226,232,${Math.min(0.7, scan.t * 0.3)})`, 1.5, [4, 8]);
  // Zielgebiet einer Mission
  if (w.mission) {
    missionOf(w.mission).goals.forEach((g, i) => {
      if (g.type !== 'erreichen' || w.mission!.done[i]) return;
      const [x, z] = zoneOf(w, g);
      worldCircle(ctx, stage, { x, z }, g.radius * CELL, 'rgba(127,224,160,.85)', 2.5, [10, 8]);
    });
  }
  for (let i = s.warnings.length; i--; ) {
    const h = s.warnings[i]!;
    if (w.time > h.until) {
      s.warnings.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(w.time * 11);
    worldCircle(ctx, stage, h, h.radius, '#ff7a45', 3);
    ctx.globalAlpha = 1;
    worldCircle(ctx, stage, h, (h.radius * (h.until - w.time)) / Math.max(0.1, h.until - h.from), '#ffd0b0', 2);
  }
  for (const strike of w.superStrikes) {
    const { radius, duration } = SUPERWEAPONS[strike.kind];
    if (strike.t > duration) continue;
    const beat = 0.55 + 0.45 * Math.sin(w.time * 9);
    ctx.globalAlpha = beat;
    worldCircle(ctx, stage, strike, radius, '#ff4a35', 4);
    ctx.globalAlpha = 1;
    // Ring, der sich bis zum Einschlag zusammenzieht
    if (strike.t < 0) worldCircle(ctx, stage, strike, radius * Math.min(1, -strike.t / SUPERWEAPONS[strike.kind].warning), '#ffb09f', 2);
  }
}

/** Städte: Kreis in der Farbe des Besitzers, darüber der Name. Gehört sie dir, steht dabei, wann das nächste Fahrzeug kommt. */
function drawTowns(ctx: CanvasRenderingContext2D, stage: Stage, w: World): void {
  for (const t of w.towns) {
    const color = t.team === null ? '#e9e2cf' : TEAM_COLORS[w.colors[t.team]].ui;
    worldCircle(ctx, stage, t, TOWN_HOLD.radius, color, 2.5, t.team === null ? [12, 9] : []);
    if (t.progress > 0 && t.claim !== null) worldCircle(ctx, stage, t, (TOWN_HOLD.radius * t.progress) / TOWN_HOLD.seconds, TEAM_COLORS[w.colors[t.claim]].ui, 3.5);
    const [x, y] = stage.toScreen(t.x, 9, t.z);
    const text = t.team === HUMAN ? `${t.name}  ${Math.max(0, Math.ceil(t.next - w.time))} s` : t.name;
    ctx.font = '700 15px "Saira Semi Condensed", sans-serif';
    const half = ctx.measureText(text).width / 2 + 11;
    ctx.fillStyle = 'rgba(8,22,26,.82)';
    ctx.fillRect(x - half, y - 12, half * 2, 24);
    ctx.fillStyle = color;
    ctx.fillRect(x - half, y + 10, half * 2, 2.5);
    ctx.fillText(text, x, y);
  }
}

/** Umkämpfte Stellungen und Kisten: Kreis am Boden, Schild mit Buchstabe oder Restzeit. */
/** Über Gefangenen: Handschellen für Gegner, ein Rettungsring für eigene Leute, der Ring füllt sich beim Festnehmen. */
function drawCaptives(ctx: CanvasRenderingContext2D, stage: Stage, s: Session, alpha: number): void {
  const w = s.world;
  for (const c of w.captives) {
    // Eigene Piloten sieht man immer, ihr Funkgerät verrät den Ort. Wer schon gerettet ist, braucht kein Zeichen mehr
    if (w.time < c.lands || c.to !== undefined || (!isVisibleAt(w, c.x, c.z) && !(c.kind === 'pilot' && allied(w, c.team, HUMAN)))) continue;
    const [x, y] = stage.toScreen(lerp(c.prevX, c.x, alpha), (c.jail === null && c.kind === 'verwundet' ? 1.6 : 3) + heightAt(c.x, c.z), lerp(c.prevZ, c.z, alpha));
    const own = allied(w, c.team, HUMAN);
    const stable = own && c.stable !== undefined && c.jail === null;
    const color = stable ? '#ffffff' : own ? '#7fd0ff' : '#ffd35a';
    ctx.globalAlpha = c.jail === null && !stable ? 0.75 + 0.25 * Math.sin(w.time * 5 + c.id) : 0.95;
    ctx.fillStyle = stable ? '#2f9a4a' : 'rgba(8,22,26,.85)';
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, 7);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Der Ring füllt sich beim Festnehmen und beim Verbinden
    const ring = c.grip > 0 ? c.grip / CAPTIVES.seconds : stable ? 0 : c.treated ?? 0;
    if (ring > 0) {
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, ring));
      ctx.stroke();
      ctx.lineWidth = 2;
    }
    if (own && c.jail === null) {
      ctx.fillStyle = color;
      ctx.fillRect(x - 1.6, y - 6, 3.2, 12);
      ctx.fillRect(x - 6, y - 1.6, 12, 3.2);
    } else {
      for (const k of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(x + k * 4, y + 1, 3.1, 0, 7);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(x - 1.2, y - 1);
      ctx.lineTo(x + 1.2, y - 1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function drawVariety(ctx: CanvasRenderingContext2D, stage: Stage, s: Session): void {
  const w = s.world;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTowns(ctx, stage, w);
  if (!w.variety) return;
  for (const z of w.variety.zones) {
    const color = sideColor(w, z.side) ?? '#e9e2cf';
    worldCircle(ctx, stage, z, ZONES.radius, color, 3, z.side === null ? [12, 9] : []);
    if (z.progress > 0 && z.claim !== null) worldCircle(ctx, stage, z, (ZONES.radius * z.progress) / ZONES.captureSeconds, sideColor(w, z.claim)!, 3);
    const [x, y] = stage.toScreen(z.x, 5, z.z);
    ctx.fillStyle = 'rgba(8,22,26,.85)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = '700 19px "Saira Semi Condensed", sans-serif';
    ctx.fillText(z.name, x, y + 1);
  }
  for (const c of w.variety.crates) {
    const beat = 0.6 + 0.4 * Math.sin(w.time * 5);
    ctx.globalAlpha = beat;
    worldCircle(ctx, stage, c, EVENT_RULES.reach, c.content === 'panzer' ? '#7fd0ff' : '#ffd060', 3);
    ctx.globalAlpha = 1;
    const [x, y] = stage.toScreen(c.x, 4.4, c.z);
    ctx.font = '700 14px "Saira Semi Condensed", sans-serif';
    ctx.fillStyle = 'rgba(8,22,26,.8)';
    ctx.fillRect(x - 33, y - 11, 66, 22);
    ctx.fillStyle = c.content === 'panzer' ? '#7fd0ff' : '#ffd060';
    ctx.fillText(c.content === 'panzer' ? 'Panzer' : 'Vorräte', x, y + 1);
  }
}

/** Farbe der ersten Seite eines Bündnisses. */
export const sideColor = (w: World, side: number | null): string | null => (side === null ? null : TEAM_COLORS[w.colors[w.teams.find((t) => w.sides[t] === side) ?? 0]].ui);

/** Kreis am Boden in Spieleinheiten, mit richtiger Perspektive. */
/** Punkte eines Kreises am Boden. */
const circle = (x: number, z: number, radius: number): Spot[] => Array.from({ length: 48 }, (_, i) => [x + Math.cos((i / 24) * Math.PI) * radius, 0.2, z + Math.sin((i / 24) * Math.PI) * radius]);

function worldCircle(
  ctx: CanvasRenderingContext2D, stage: Stage, at: { x: number; z: number }, radius: number, color: string, line: number, dash: number[] = [],
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = line;
  ctx.setLineDash(dash);
  ctx.beginPath();
  traceGround(ctx, stage, circle(at.x, at.z, radius), true);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Kreis am Boden, durch den Blickwinkel leicht gestaucht. */
function groundCircle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, line: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = line;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.8, 0, 0, 7);
  ctx.stroke();
}
