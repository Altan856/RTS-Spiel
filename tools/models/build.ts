/** Erzeugt alle eigenen Modelle neu: `npm run models`. */
import { writeGlb } from './glb.ts';
import { plant } from './plant.ts';
import { lowestPoints, soldier } from './soldier.ts';
import { tank } from './tank.ts';

const OUT = new URL('../../src/assets/models/', import.meta.url).pathname;
console.log(await writeGlb(`${OUT}bulle.glb`, tank()));
const { parts, rig } = soldier();
console.log(await writeGlb(`${OUT}schuetze.glb`, parts, rig));
console.log('Tiefster Punkt:', lowestPoints(parts[0]!.mesh));
console.log(await writeGlb(`${OUT}kraftwerk.glb`, plant()));
