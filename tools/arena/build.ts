/**
 * Erzeugt Boden, Felsen, Kupfererz und Pflanzenbilder der Arena aus Fotoscans: `npm run arena`.
 * Einzelne Teile: `npm run arena -- boden felsen pflanzen explosion`
 */
import { buildBlast } from './blast.ts';
import { buildGround } from './ground.ts';
import { buildRocks } from './rocks.ts';
import { buildPlants } from './plants.ts';
import { download } from './sources.ts';

const steps = { boden: buildGround, felsen: buildRocks, pflanzen: buildPlants, explosion: buildBlast };
const wanted = process.argv.slice(2);
await download();
for (const [name, step] of Object.entries(steps)) if (!wanted.length || wanted.includes(name)) await step();
