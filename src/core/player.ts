import type { Team } from '../sim/types';

/** Seite, die an diesem Gerät gespielt wird. Allein immer 0, im Mehrspieler je nach Platz. */
export let HUMAN: Team = 0;
export function playAs(team: Team): void {
  HUMAN = team;
}
