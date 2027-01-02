/**
 * Lädt Dateien auch bei schlechtem Netz: wenige zugleich, bei Abbruch oder Stillstand wird dieselbe Datei noch einmal geholt.
 * Was schon da ist, hebt der Browser auf und muss beim nächsten Versuch nicht wieder durchs Netz.
 */
import { LOADING } from '../data/loading';

/** Das Netz hat auch nach allen Versuchen nicht geliefert. */
export class NoNetwork extends Error {}

/** Zwei Schlangen: Klänge halten die Modelle nicht auf. */
interface Lane { most: number; busy: number; waiting: (() => void)[] }
const lanes: [Lane, Lane] = [{ most: LOADING.atOnce, busy: 0, waiting: [] }, { most: LOADING.aside, busy: 0, waiting: [] }];
async function turn(aside: boolean): Promise<() => void> {
  const lane = lanes[aside ? 1 : 0];
  if (lane.busy >= lane.most) await new Promise<void>((go) => lane.waiting.push(go));
  else lane.busy++;
  // Der Platz geht direkt an den Nächsten über
  return () => {
    const next = lane.waiting.shift();
    if (next) next();
    else lane.busy--;
  };
}

/** Wird gerufen, sobald eine Datei hakt und neu geholt wird, und wieder, wenn es läuft. */
let tell: (shaky: boolean) => void = () => {};
export function onShakyNetwork(f: (shaky: boolean) => void): void {
  tell = f;
}

const pause = (ms: number): Promise<void> => new Promise((done) => {
  const timer = setTimeout(go, ms);
  function go(): void {
    clearTimeout(timer);
    globalThis.removeEventListener?.('online', go);
    done();
  }
  // Ist das Netz wieder da, geht es sofort weiter
  globalThis.addEventListener?.('online', go);
});

/** Eine Datei holen. Kommt so lange nichts mehr an, gilt die Verbindung als hängen geblieben. */
async function once(url: string): Promise<Response> {
  const stop = new AbortController();
  let timer = setTimeout(() => stop.abort(), LOADING.stall);
  try {
    const response = await fetch(url, { signal: stop.signal });
    if (!response.body || !response.ok) return response;
    const reader = response.body.getReader();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), LOADING.stall);
    }
    return new Response(new Blob(parts, { type: response.headers.get('content-type') ?? '' }), { headers: response.headers });
  } finally {
    clearTimeout(timer);
  }
}

/** `aside`: nicht eilig, läuft neben den Modellen her. */
export async function load(url: string, aside = false): Promise<Response> {
  const done = await turn(aside);
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await once(url);
        // Fehler des Servers gehen vorbei, eine fehlende Datei nicht
        if (response.status < 500 && response.status !== 429) {
          if (attempt) tell(false);
          return response;
        }
      } catch {
        // Kein Netz oder hängen geblieben
      }
      if (attempt >= LOADING.waits.length) throw new NoNetwork(url);
      tell(true);
      await pause(LOADING.waits[attempt]!);
    }
  } finally {
    done();
  }
}
