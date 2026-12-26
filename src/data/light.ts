/** Licht der Arena. Die Pflanzenbilder sind mit genau diesen Werten gerendert, nach Änderungen `npm run arena -- pflanzen`. */
export const CAMERA_PITCH = 0.98;

export const SUN = {
  /** Richtung zur Sonne. */
  from: [-46, 62, 26] as const,
  color: '#ffe2bd',
  intensity: 3.6,
  sky: '#b5cfe3',
  ground: '#a07a58',
  ambient: 1.15,
};
